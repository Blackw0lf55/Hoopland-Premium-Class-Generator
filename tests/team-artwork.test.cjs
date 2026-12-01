const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const script=fs.readFileSync(path.join(__dirname,"..","team-artwork.js"),"utf8");

function setup() {
  class Element {
    constructor() { this.events={}; this.value=""; this.files=[]; }
    addEventListener(name,fn) { this.events[name]=fn; }
    removeAttribute(name) { delete this[name]; }
    click() { return this.events.click(); }
  }
  const ids=["hlImportType","hlArtworkFile","hlArtworkPreview","hlImportStatus","hlArtworkSubmit","hlImportBack",
    "hlRosterImport","hlArtworkImport","hlImportSubmit",
    "hlArtworkLeague","hlArtworkYear","hlArtworkTeam","hlArtworkGender","hlArtworkLevel","hlArtworkStyle",
    "hlArtworkCredit","hlArtworkRights"];
  const el=Object.fromEntries(ids.map(id=>[id,new Element()]));
  Object.assign(el.hlImportType,{value:"roster"});
  Object.assign(el.hlArtworkLeague,{value:"NBA"});
  Object.assign(el.hlArtworkYear,{value:"1995-96"});
  Object.assign(el.hlArtworkTeam,{value:"Chicago Bulls"});
  Object.assign(el.hlArtworkGender,{value:"male"});
  Object.assign(el.hlArtworkLevel,{value:"pro"});
  Object.assign(el.hlArtworkStyle,{value:"pixel"});
  Object.assign(el.hlArtworkCredit,{value:"Artist"});
  el.hlArtworkFile.files=[{type:"image/png",size:100}];
  const requests=[];
  let dimensions=[256,256],existing=null;
  const URLMock=class extends URL {};
  URLMock.createObjectURL=()=>"blob:image";
  URLMock.revokeObjectURL=()=>{};
  class ImageMock {
    set src(value) {
      [this.naturalWidth,this.naturalHeight]=dimensions;
      queueMicrotask(()=>this.onload());
    }
  }
  vm.runInNewContext(script,{document:{getElementById:id=>el[id],createElement:()=>({
    getContext:()=>({drawImage:()=>{}}),toBlob:callback=>callback(new Blob(["png"],{type:"image/png"}))
  })},URL:URLMock,URLSearchParams,Image:ImageMock,fetch:async(url,options={})=>{
    requests.push({url,options});
    if (url.startsWith("/api/team-image")) return Response.json({ok:true,url:"https://example.test/api/team-image/"+"a".repeat(64)});
    if (options.method==="PUT") return Response.json({ok:true,created:true});
    return Response.json({ok:true,logos:existing || {}});
  }});
  return {el,requests,dimensions:value=>dimensions=value,existing:value=>existing=value};
}

test("import menu preserves roster import and requires approval before uploading a logo",async()=>{
  const s=setup();
  assert.equal(s.el.hlRosterImport.hidden,false);
  assert.equal(s.el.hlArtworkImport.hidden,true);
  s.el.hlImportType.value="logo";
  s.el.hlImportType.events.change();
  assert.equal(s.el.hlRosterImport.hidden,true);
  await s.el.hlArtworkSubmit.click();
  assert.match(s.el.hlImportStatus.textContent,/permission/);
  assert.equal(s.requests.length,0);
  s.el.hlArtworkRights.checked=true;
  s.dimensions([255,256]);
  await s.el.hlArtworkSubmit.click();
  assert.match(s.el.hlImportStatus.textContent,/256×256/);
  assert.equal(s.requests.length,0);
  s.dimensions([256,256]);
  await s.el.hlArtworkSubmit.click();
  assert.equal(s.requests.length,3);
  assert.match(s.requests[0].url,/collection=NBA\+1995-96/);
  assert.match(s.requests[0].url,/team=Chicago\+Bulls/);
  assert.equal(s.requests[1].url,"/api/team-image");
  assert.equal(JSON.parse(s.requests[2].options.body).style,"pixel");
  assert.match(s.el.hlImportStatus.textContent,/Saved pixel logo/);
});

test("logo imports retain existing images and validate the season",async()=>{
  const s=setup();
  s.el.hlImportType.value="logo";
  s.el.hlImportType.events.change();
  s.el.hlArtworkRights.checked=true;
  s.el.hlArtworkYear.value="1995-97";
  await s.el.hlArtworkSubmit.click();
  assert.equal(s.requests.length,0);
  assert.match(s.el.hlImportStatus.textContent,/valid year or season/);
  s.el.hlArtworkYear.value="1995-96";
  s.existing({pixel:{logoURL:"already saved"}});
  await s.el.hlArtworkSubmit.click();
  assert.equal(s.requests.length,1);
  assert.match(s.el.hlImportStatus.textContent,/already saved/);
  s.existing(null);
  await s.el.hlArtworkSubmit.click();
  assert.equal(s.requests[2].url,"/api/team-image");
  assert.equal(JSON.parse(s.requests[3].options.body).attribution,"Artist");
  assert.match(s.el.hlImportStatus.textContent,/Saved pixel logo/);
});
