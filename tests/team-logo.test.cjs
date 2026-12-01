const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const script = fs.readFileSync(path.join(__dirname,"..","team-logo.js"),"utf8");
const hosted = letter => `https://example.test/api/team-image/${letter.repeat(64)}`;

function setup(team) {
  const requests=[], canvases=[], ready=[], pages=[];
  class Element {
    constructor(tag="") { this.tag=tag;this.children=[];this.events={};this.value="";this.files=[]; }
    addEventListener(type,fn) { this.events[type]=fn; }
    append(...items) { this.children.push(...items); }
    replaceChildren(...items) { this.children=items; }
    click() { return this.events.click(); }
  }
  class Canvas extends Element {
    constructor() { super("canvas");this.context={imageSmoothingEnabled:true,drawImage:(...args)=>this.draw=args};canvases.push(this); }
    getContext() { return this.context; }
    toDataURL() { return "data:image/png;base64,test"; }
    toBlob(callback) { callback(new Blob(["encoded"],{type:"image/png"})); }
  }
  const ids=["hlLogoCandidates","hlLogoChoiceStatus","hlLogoRights","hlLogoOwn","hlLogoOwnFile","hlLogoOwnStyle",
    "hlLogoChoiceBack","hlLogoUseOwn","hlLogoOwnSave","hlLogoSkip","hlLogoChoiceTitle","hlLogoCredit"];
  const el=Object.fromEntries(ids.map(id=>[id,new Element()]));
  let fileDimensions=[256,256];
  const URLMock=class extends URL {};
  URLMock.createObjectURL=()=>"blob:file";
  URLMock.revokeObjectURL=()=>{};
  class ImageMock {
    set src(value) {
      [this.naturalWidth,this.naturalHeight]=value==="blob:file" ? fileDimensions : [300,200];
      queueMicrotask(()=>this.onload());
    }
  }
  const win={hlShowPage:(...args)=>pages.push(args)};
  vm.runInNewContext(script,{window:win,document:{getElementById:id=>el[id],
    createElement:tag=>tag==="canvas"?new Canvas():new Element(tag)},
    location:{origin:"https://example.test"},URL:URLMock,URLSearchParams,Image:ImageMock,
    fetch:async (url,options={})=>{
      requests.push({url,options});
      if (url==="/api/team-image") return Response.json({ok:true,url:hosted("b")});
      if (options.method==="PUT") {
        const {logoURL,attribution}=JSON.parse(options.body);
        return Response.json({ok:true,logo:{logoURL,attribution},created:true});
      }
      throw new Error("Unexpected request");
    }});
  const current={team,selectedCollection:"NBA 1995-1996",selection:{season:"1995",league:"NBA",logoStyle:"pixel",gender:"male",level:"pro"},
    isCurrent:()=>true,onReady:(...args)=>ready.push(args)};
  return {el,win,current,requests,canvases,ready,pages,setDimensions:value=>fileDimensions=value};
}

test("generates previews and saves only an approved logo with credit and permission", async () => {
  const team={city:"Chicago",name:"Bulls",logoURL:hosted("a"),roster:[]};
  const s=setup(team);
  s.win.hlChooseTeamLogo(s.current);
  await new Promise(setImmediate);
  assert.deepEqual(s.pages,[[-5,false]]);
  assert.equal(s.el.hlLogoCandidates.children.length,2);
  assert.deepEqual(s.canvases.map(c=>[c.width,c.height]),[[256,256],[32,32],[256,256]]);
  assert.equal(s.canvases[2].context.imageSmoothingEnabled,false);
  await s.el.hlLogoCandidates.children[1].click();
  assert.match(s.el.hlLogoChoiceStatus.textContent,/permission/);
  s.el.hlLogoRights.checked=true;
  await s.el.hlLogoCandidates.children[1].click();
  assert.match(s.el.hlLogoChoiceStatus.textContent,/source and creator/);
  assert.equal(s.requests.length,0);
  s.el.hlLogoCredit.value="Example creator, https://example.test";
  await s.el.hlLogoCandidates.children[1].click();
  assert.equal(s.requests.length,2);
  assert.equal(s.requests[0].options.headers["content-type"],"image/png");
  const body=JSON.parse(s.requests[1].options.body);
  assert.equal(body.style,"pixel");
  assert.equal(body.logoURL,hosted("b"));
  assert.equal(body.attribution,"Example creator, https://example.test");
  assert.equal(s.ready[0][1],"pixel");
  assert.equal(s.ready[0][0]._hlLogoStyles.pixel.logoURL,hosted("b"));
});

test("custom logos must be exactly 256×256 and are labeled with the chosen style", async () => {
  const s=setup({city:"Test",name:"Team",roster:[]});
  s.win.hlChooseTeamLogo(s.current);
  await new Promise(setImmediate);
  s.el.hlLogoRights.checked=true;
  s.el.hlLogoCredit.value="Original artwork by me";
  s.el.hlLogoOwnStyle.value="realistic";
  s.el.hlLogoOwnFile.files=[{type:"image/png",size:100}];
  s.setDimensions([255,256]);
  await s.el.hlLogoOwnSave.click();
  assert.match(s.el.hlLogoChoiceStatus.textContent,/exactly 256×256/);
  assert.equal(s.requests.length,0);
  s.setDimensions([256,256]);
  await s.el.hlLogoOwnSave.click();
  assert.equal(s.ready[0][1],"realistic");
  assert.equal(s.ready[0][0]._hlLogoStyles.realistic.logoURL,hosted("b"));
});

test("a saved pixel logo is not advertised as a realistic original", async () => {
  const team={city:"Test",name:"Team",roster:[],logoURL:hosted("a"),_hlLogoStyles:{pixel:{logoURL:hosted("a")}}};
  const s=setup(team);
  s.win.hlChooseTeamLogo(s.current);
  await new Promise(setImmediate);
  assert.equal(s.el.hlLogoCandidates.children.length,1);
  assert.match(s.el.hlLogoCandidates.children[0].children[1].textContent,/SAVED PIXEL/);
  s.el.hlLogoCandidates.children[0].click();
  assert.equal(s.ready[0][1],"pixel");
  assert.equal(s.requests.length,0);
});

test("custom uploads cannot replace a saved style", async () => {
  const team={city:"Test",name:"Team",roster:[],_hlLogoStyles:{pixel:{logoURL:hosted("a")}}};
  const s=setup(team);
  s.win.hlChooseTeamLogo(s.current);
  s.el.hlLogoOwnStyle.value="pixel";
  await s.el.hlLogoOwnSave.click();
  assert.match(s.el.hlLogoChoiceStatus.textContent,/already saved/);
  assert.equal(s.requests.length,0);
});
