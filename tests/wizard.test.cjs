const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const start = html.indexOf("  function render(){", html.indexOf("const box=$(\"hlQuestions\")"));
const end = html.indexOf("  function showPage(", start);
const renderCode = html.slice(start, end);

test("class feedback keeps important limitations without routine generation details", () => {
  const code = html.slice(html.indexOf("function classResultMessage("), html.indexOf("async function generateClass("));
  const {classResultMessage, playerEditNotice, updatePlayerDimension} = vm.runInNewContext(code + "\n({classResultMessage, playerEditNotice, updatePlayerDimension})");
  assert.equal(classResultMessage(0, false, ""), "");
  const warning = "Prior draft results could not be verified; previously drafted players may appear.";
  assert.equal(classResultMessage(3, true, warning),
    `3 fictional players added. Some appearances are estimates; please review them. ${warning}`);
  assert.equal(playerEditNotice(["Community-approved edits override the baseline.", "Hair style was not identified and is a placeholder."]), "");
  assert.equal(playerEditNotice(["Shared appearance lookup failed: timeout", "Shared attribute lookup failed: timeout"]),
    "Saved edits could not be loaded.");
  assert.equal(playerEditNotice(["Some shared attribute edits were incompatible with this player or era and were not applied.",
    "The imported appearance baseline is invalid and was not applied."]), "Some saved edits could not be applied.");
  assert.equal(playerEditNotice(["Some imported or shared attribute edits were incompatible with this player and were adjusted or not applied."]),
    "Some saved edits could not be applied.");
  assert.match(playerEditNotice(["Potential was raised to accommodate starting attributes and configured minimums."]),/Potential was raised/);
  assert.match(playerEditNotice(["Country-specific names are unavailable; using an approximate regional or US name pool."]),/Country-specific names/);
  assert.match(playerEditNotice(["Country names are a small approximate list and may repeat."]),/small approximate list/);
  assert.match(classResultMessage(0,false,"",2),/2 real players have estimated height or weight/);
  const player={ht:86,wt:200,estimatedDimensions:{ht:true,wt:true}};
  assert.equal(updatePlayerDimension(player,"ht","81"),true);
  assert.deepEqual(player,{ht:81,wt:200,estimatedDimensions:{ht:false,wt:true}});
  assert.equal(updatePlayerDimension(player,"wt",""),false);
  assert.equal(updatePlayerDimension(player,"wt","220.5"),false);
  assert.equal(player.wt,200);
});

test("rerendering setup preserves the class size input and its value", () => {
  class Element {
    constructor() {
      this.children = [];
      this.parent = null;
      this.style = {};
      this.dataset = {};
    }
    appendChild(child) {
      if (child.parent) child.parent.children.splice(child.parent.children.indexOf(child), 1);
      this.children.push(child);
      child.parent = this;
    }
    contains(child) {
      return this.children.some(item => item === child || item.contains(child));
    }
    before(child) { this.parent.appendChild(child); }
    set innerHTML(value) {
      for (const child of this.children) child.parent = null;
      this.children = [];
      if (value) {
        this.label = new Element();
        this.valueElement = new Element();
        this.arrows = [new Element(), new Element()];
        this.arrows.forEach((arrow, index) => { arrow.dataset.d = index ? "-1" : "1"; });
        [this.label, this.valueElement, ...this.arrows].forEach(child => this.appendChild(child));
      }
    }
    querySelector(selector) { return selector === ".hl-q-label" ? this.label : this.valueElement; }
    querySelectorAll() { return this.arrows; }
    addEventListener() {}
  }
  const root = new Element(), box = new Element(), home = new Element();
  const input = new Element(), plus = new Element(), next = new Element();
  input.value = "73";
  root.appendChild(box);
  root.appendChild(home);
  home.appendChild(input);
  home.appendChild(plus);
  const elements = { classSize: input, classSizePlus: plus };
  const context = vm.createContext({
    box, next, revealed: 5, window:{},
    document: { createElement: () => new Element() },
    $: id => root.contains(elements[id]) ? elements[id] : null,
    order: () => [
      ...Array.from({ length: 4 }, () => ({ label: "Option", text: () => "Value" })),
      { label: "Class Size", input: true }
    ]
  });
  vm.runInContext(renderCode + "\nrender(); render();", context);
  assert.ok(root.contains(input));
  assert.ok(box.contains(input));
  assert.equal(input.value, "73");
});

test("export validation identifies null, non-finite, missing and sparse values", () => {
  const start = html.indexOf("  function invalidExportValue(value, path)");
  const end = html.indexOf("  const invalidPath =", start);
  const validate = vm.runInNewContext(html.slice(start, end) + "\ninvalidExportValue");
  assert.equal(validate({ players: [{ attributes: [2, 3] }] }, "class"), "");
  assert.equal(validate({ player: { height: null } }, "class"), "class.player.height");
  assert.equal(validate({ attr: [NaN] }, "class"), "class.attr.0");
  assert.equal(validate({ attr: [undefined] }, "class"), "class.attr.0");
  assert.equal(validate({ attr: new Array(1) }, "class"), "class.attr.0");
});

test("loading trivia always shows its answer immediately after the question", () => {
  const start = html.indexOf("  function createLoadingMessages(){");
  const end = html.indexOf("  async function withLoading(", start);
  const create = vm.runInNewContext(html.slice(start, end) + "\ncreateLoadingMessages");
  const next = create();
  const messages = Array.from({ length: 40 }, () => next());
  const question = "What team does Polan Stronk play for?";
  const answer = "Answer: LA Stars.";
  assert.ok(messages.includes(question));
  assert.ok(messages.includes("Giving KoalityGame a back rub..."));
  assert.ok(messages.includes("Browsing Hoop Land Discord..."));
  messages.forEach((message, index) => {
    if (message === question && index + 1 < messages.length) assert.equal(messages[index + 1], answer);
    if (message === answer && index > 0) assert.equal(messages[index - 1], question);
  });
});

test("team gender and level changes preserve roster name and size", () => {
  const start=html.indexOf("function syncClassDefaults(){");
  const end=html.indexOf('document.getElementById("classType").addEventListener',start);
  const elements={classType:{value:"freshman"},gender:{value:"1"},classSize:{value:"14"},className:{value:"My Team"}};
  const context={window:{hlFictionalTeam:true},document:{getElementById:id=>elements[id]},populateClassYears(){}};
  const sync=vm.runInNewContext(html.slice(start,end)+"\nsyncClassDefaults",context);
  sync();
  assert.equal(elements.classSize.value,"14");
  assert.equal(elements.className.value,"My Team");
  context.window.hlFictionalTeam=false;
  sync();
  assert.equal(elements.classSize.value,300);
  assert.equal(elements.className.value,"Women's Freshman Class");
});

test("actual defaults follow class type and preserve explicit overrides", () => {
    const code=html.slice(html.indexOf("function buildInputs()"),html.indexOf("function allocatePoints("));
    const minDefaults=html.slice(html.indexOf("const POSITION_CURRENT_MIN ="),html.indexOf("function currentPositionCap("));
    const elements={}, handlers={};
    let confirmed=false, prompts=0;
    const element=()=>({children:[],dataset:{},style:{values:{},setProperty(k,v){this.values[k]=v}},
      classList:{add(){}},appendChild(child){this.children.push(child);},addEventListener(type,fn){handlers[type]=fn},
      set innerHTML(text){this.children=[];for(const m of text.matchAll(/id="([^"]+)"[^>]*value="([^"]*)"/g))elements[m[1]]={value:m[2],dataset:{}};
        for(const m of text.matchAll(/id="([^"]+)(?:LimitBar|cmaxValue|pmaxValue|cminValue)"/g)){
          const id=m[0].slice(4,-1);elements[id]=element();
        }}});
    elements.attrGrid=element();
    elements.gender={value:"0",addEventListener(){}};
    elements.classType={value:"draft",addEventListener(type,fn){this[type]=fn;}};
    const context=vm.createContext({ATTRS:[["LAY","Layup"]],document:{getElementById:id=>elements[id],createElement:()=>element()},
      window:{confirm(message){prompts++;assert.match(message,/default attribute and overall limits/);return confirmed;}},
      numberValue:(id,fallback)=>elements[id]?Number(elements[id].value):fallback,
      clamp:(v,a,b)=>Math.max(a,Math.min(b,v))});
    vm.runInContext(minDefaults+"\n"+code+"\nbuildInputs()",context);
    const bounds=vm.runInContext("attributeBounds",context);
    const click=(side,delta)=>handlers.click({target:{closest:()=>({dataset:{code:"LAY",side,delta:String(delta)}})}});
    assert.equal(Number(elements.LAYcmax.value),14);
    assert.equal(Number(elements.LAYcmin.value),6);
    assert.equal(Number(elements.LAYpmin.value),6);
    assert.equal(elements.LAYcminValue.textContent,"3");
    assert.equal(bounds("LAY","c")[1],20);
    click("potential",1);
    assert.equal(prompts,0);
    click("minimum",-1);
    assert.equal(prompts,1);
    assert.equal(Number(elements.LAYcmin.value),6);
    assert.equal(elements.LAYcmin.dataset.userModified,undefined);
    confirmed=true;
    click("minimum",-1);
    assert.equal(prompts,2);
    assert.equal(Number(elements.LAYcmin.value),5);
    assert.equal(Number(elements.LAYpmin.value),5);
    click("minimum",1);
    assert.equal(Number(elements.LAYcmin.value),6);
    click("actual",-1);
    assert.equal(prompts,2);
    assert.equal(bounds("LAY","c")[1],13);
    assert.equal(elements.LAYcmaxValue.textContent,"6.5");
    elements.classType.value="freshman";elements.classType.change();
    assert.equal(Number(elements.LAYcmax.value),13);
    assert.equal(Number(elements.LAYcmin.value),5);
    click("actual",-1);click("actual",-1);
    assert.equal(prompts,2);
    assert.equal(Number(elements.LAYcmax.value),11);
    assert.equal(bounds("LAY","c")[1],20);
    elements.classType.value="draft";elements.classType.change();
    assert.equal(Number(elements.LAYcmax.value),14);
    assert.equal(Number(elements.LAYcmin.value),6);
    assert.deepEqual(elements.LAYLimitBar.children[6].style.values,{"--limit-left":"#09bf60","--limit-right":"#09bf60"});
    click("potential",-1);
    assert.equal(prompts,2);
    assert.equal(Number(elements.LAYpmax.value),19);
    assert.deepEqual(elements.LAYLimitBar.children[9].style.values,{"--limit-left":"#030712","--limit-right":"transparent"});
});

test("country chances use NBA counts, retain a fallback and redistribute selected weights", () => {
  const countriesCode = html.slice(html.indexOf("const NBA_COUNTRY_COUNTS = {"), html.indexOf("const NAMES = {"));
  const choiceCode = html.slice(html.indexOf("function weightedChoice("), html.indexOf("function budgetForStars("));
  const api = vm.runInNewContext(`${countriesCode}
    let seed=12345;
    function rng(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
    ${choiceCode}
    ({countries:COUNTRIES, chances:countryChances, weights:selectedCountryWeights, choose:weightedChoice})`);
  const weights = new Map(api.countries);
  assert.equal(weights.get("US"), 394);
  assert.equal(weights.get("FR"), 17);
  assert.equal(weights.get("CA"), 16);
  assert.equal(weights.get("NG"), 6);
  assert.equal(weights.get("ES"), 5);
  assert.equal(weights.get("JP"), 1);
  assert.equal(weights.get("IN"), 0.1);
  const enabled = new Set(weights.keys());
  const full = api.chances(enabled);
  assert.ok(Math.abs([...full.values()].reduce((a,b)=>a+b,0)-1)<1e-12);
  assert.ok([...full.values()].every(chance=>chance>0));
  enabled.delete("US");
  enabled.delete("FR");
  const chances = api.chances(enabled);
  assert.equal(chances.get("US"), 0);
  assert.equal(chances.get("FR"), 0);
  assert.ok(Math.abs(chances.get("CA") / chances.get("IN") - 160)<1e-10);
  const counts = new Map();
  for(let i=0;i<50000;i++){
    const country=api.choose(api.weights(enabled));
    counts.set(country,(counts.get(country)||0)+1);
  }
  assert.equal(counts.has("US"),false);
  assert.equal(counts.has("FR"),false);
  assert.ok(Math.abs(counts.get("CA")/50000-chances.get("CA"))<0.01);
  const only = api.chances(new Set(["IN"]));
  assert.equal(only.get("IN"),1);
});

test("country editor replaces, adds and removes countries without discarding percentages", () => {
  const countriesCode = html.slice(html.indexOf("const NBA_COUNTRY_COUNTS = {"), html.indexOf("const NAMES = {"));
  const selectorCode = html.slice(html.indexOf("  const flag=code=>{"), html.indexOf("\n  let page=0;", html.indexOf("  const flag=code=>{")));
  function element(){
    return {
      children:[],attributes:{},
      set innerHTML(value){this.children=[];},
      appendChild(child){this.children.push(child);},
      append(...children){this.children.push(...children);},
      scrollIntoView(){},
      setAttribute(name,value){this.attributes[name]=value;},
      addEventListener(type,fn){this[type]=fn;}
    };
  }
  const box=element(), grid=element(), options=element(), attrContinue=element();
  const add=element(), cancel=element(), picker=element(), remaining=element();
  const mode=element();mode.value="fictional";
  const window = {};
  const document = {createElement:element};
  const api = vm.runInNewContext(`${countriesCode}\n${selectorCode}\n({countries:COUNTRIES,chances:countryChances,valid:validCountryPercentages})`,
    {window,document,setStatus(){},$:id=>({hlCountries:box,hlCountryOptions:options,hlAttrContinue:attrContinue,
      hlCountryPicker:picker,hlCountryGrid:grid,hlAddCountry:add,hlCountryCancel:cancel,hlCountryRemaining:remaining,mode})[id]});
  const container = code => box.children[[...window.ENABLED_COUNTRIES].indexOf(code)];
  const input = code => container(code).children[3];
  const choice = code => grid.children[api.countries.findIndex(([c])=>c===code)];
  assert.equal(window.ENABLED_COUNTRIES.size,10);
  assert.deepEqual([...window.ENABLED_COUNTRIES],["US","FR","CA","AU","DE","NG","RS","ES","BS","CM"]);
  assert.equal(api.valid(),true);
  const share=window.COUNTRY_PERCENTAGES.get("FR");
  container("FR").children[0].click();
  assert.equal(picker.hidden,false);
  assert.equal(choice("US").disabled,true);
  choice("PH").click();
  assert.equal(picker.hidden,true);
  assert.equal(window.COUNTRY_PERCENTAGES.get("PH"),share);
  assert.equal(window.ENABLED_COUNTRIES.has("FR"),false);
  assert.equal(api.valid(),true);
  add.click();choice("ID").click();
  assert.equal(window.COUNTRY_PERCENTAGES.get("ID"),0);
  assert.equal(window.ENABLED_COUNTRIES.has("ID"),true);
  container("ID").children[5].click();
  add.click();choice("FR").click();
  assert.equal(window.COUNTRY_PERCENTAGES.get("FR"),0);
  container("FR").children[4].click();
  assert.equal(window.COUNTRY_PERCENTAGES.get("FR"),1);
  assert.equal(api.valid(),false);
  assert.match(remaining.textContent,/-1.00%/);
  input("FR").value="";input("FR").input();
  assert.equal(api.valid(),false);
  container("FR").children[5].click();
  assert.equal(api.valid(),true);
  assert.equal(window.COUNTRY_PERCENTAGES.get("PH"),share);
  for(const code of [...window.ENABLED_COUNTRIES]) if(code!=="PH") container(code).children[5].click();
  assert.equal(container("PH").children[5].disabled,true);
  assert.equal(options.hidden,false);
  mode.value="real";
  mode.change();
  assert.equal(options.hidden,true);
  assert.equal(attrContinue.textContent,"SUBMIT CLASS");
  mode.value="fictional";
  mode.change();
  assert.equal(options.hidden,false);
  assert.equal(attrContinue.textContent,"CONTINUE ▶");
  assert.equal(window.ENABLED_COUNTRIES.has("PH"),true);
  assert.equal(window.ENABLED_COUNTRIES.has("CA"),false);
});

test("class preview paginates ten players and highlights GOAT rows", () => {
  const start=html.indexOf("  let page=0;",html.indexOf("  const flag=code=>{"));
  const end=html.indexOf("  function createLoadingMessages(){",start);
  const elements={};
  function element(){
    return {
      children:[],attributes:{},style:{},handlers:{},classes:new Set(),
      set innerHTML(text){
        this.children=[];
        if(text.includes('class="nm"')){
          this.children=Array.from({length:5},()=>element());
          this.children[4].children=[element(),element()];
        }
      },
      appendChild(child){this.children.push(child);},
      setAttribute(name,value){this.attributes[name]=value;},
      addEventListener(type,fn){this.handlers[type]=fn;},
      get classList(){return {toggle:(name,on)=>on?this.classes.add(name):this.classes.delete(name)};}
    };
  }
  for(const id of ["hlList","hlPageNum","hlPrev","hlNextPg","hlClassNotes","hlRecycleHint","hlRecyclePlayers","mode"]) elements[id]=element();
  elements.mode.value="real";
  const head=element(), window={addEventListener(type,fn){this[type]=fn;}};
  const generated=Array.from({length:25},(_,i)=>({fn:"Player",ln:String(i+1),pos:0,jersey:i,isReal:true,arc:i===0?"GOAT":"Floor General",potentialStars:5,currentPoints:80}));
  generated[1].isReal=false;
  const context={window,generated,recycleState:null,POS:[["0","PG"]],overallFillPercent:()=>56,
    document:{createElement:element,querySelector:()=>head},$:id=>elements[id]};
  vm.runInNewContext(html.slice(start,end),context);
  const rows=()=>elements.hlList.children.map(entry=>entry.children[0]);
  window.hlRefreshPreviewList();
  assert.equal(rows().length,10);
  assert.equal(elements.hlPageNum.textContent,"1/3");
  assert.ok(rows()[0].classes.has("hl-goat-row"));
  assert.ok(rows()[0].children[1].classes.has("hl-goat-name"));
  assert.equal(rows()[0].children[3].textContent,"GOAT");
  assert.ok(!rows()[1].classes.has("hl-goat-row"));
  assert.ok(rows()[1].classes.has("hl-fictional-fill"));
  assert.match(rows()[1].attributes["aria-label"],/fictional replacement/);
  elements.mode.value="fictional";
  window.hlRefreshPreviewList();
  assert.ok(!rows()[1].classes.has("hl-fictional-fill"));
  elements.mode.value="real";
  elements.hlNextPg.handlers.click();
  assert.equal(rows().length,10);
  assert.equal(rows()[0].children[1].textContent,"Player 11");
  context.recycleState={selected:new Set()};
  window.hlRefreshPreviewList();
  elements.hlList.children[0].children[1].handlers.click();
  assert.ok(context.recycleState.selected.has(10));
  assert.equal(elements.hlList.children[0].children[1].attributes["aria-pressed"],"true");
  window.resize();
  assert.equal(elements.hlPageNum.textContent,"2/3");
  elements.hlNextPg.handlers.click();
  assert.equal(rows().length,5);
  assert.equal(elements.hlNextPg.disabled,true);
  elements.hlPrev.handlers.click();
  assert.equal(rows()[0].children[1].textContent,"Player 11");
});

test("wizard titles and progress reflect country selection and real-class skipping", () => {
  const start = html.indexOf("  function showPage(n,back){");
  const end = html.indexOf("  function exitFictionalTeam()",start);
  const pages = Array.from({length:6},(_,i)=>({dataset:{page:String(i)},classList:{toggle(){}}}));
  const items = Array.from({length:5},()=>({classList:{toggle(name,value){this[name]=value;}}}));
  const spec = items[2], country = items[3], elements = {
    wizardProgress:{style:{}},mode:{value:"fictional"},hlReviewProgress:{},hlScreenTitle:{}
  };
  const window = {scrollTo(){}};
  vm.runInNewContext(html.slice(start,end),{
    window,$:id=>elements[id],document:{
      querySelector:selector=>selector===".wizard-spec-step"?spec:country,
      querySelectorAll:selector=>selector.includes("#setupWizard")?pages:items
    }
  });
  window.hlShowPage(3,false);
  assert.equal(elements.hlScreenTitle.textContent,"SPEC LIMITS");
  assert.equal(items[2].classList.active,true);
  window.hlShowPage(4,false);
  assert.equal(elements.hlScreenTitle.textContent,"COUNTRY SELECTION");
  assert.equal(country.hidden,false);
  assert.equal(country.innerHTML,"4<br>Countries");
  assert.equal(items[3].classList.active,true);
  window.hlShowPage(5,false);
  assert.equal(elements.hlScreenTitle.textContent,"CLASS PREVIEW");
  assert.equal(items[4].classList.active,true);
  elements.mode.value="real";
  window.hlShowPage(5,false);
  assert.equal(country.hidden,true);
  assert.equal(spec.hidden,true);
  assert.equal(elements.hlReviewProgress.innerHTML,"3<br>Review");
  assert.equal(elements.wizardProgress.style.gridTemplateColumns,"repeat(3,1fr)");
  window.hlFictionalTeam=true;
  elements.mode.value="fictional";
  window.hlShowPage(4,false);
  assert.equal(elements.hlScreenTitle.textContent,"COUNTRY SELECTION");
  assert.equal(items[3].classList.active,true);
  window.hlShowPage(5,false);
  assert.equal(elements.hlScreenTitle.textContent,"TEAM PREVIEW");
  assert.equal(country.hidden,false);
  assert.equal(country.innerHTML,"3<br>Countries");
  assert.equal(spec.hidden,true);
  assert.equal(elements.wizardProgress.style.gridTemplateColumns,"repeat(4,1fr)");
  assert.equal(elements.hlReviewProgress.innerHTML,"4<br>Review");
});

test("spec validation, submission errors and review back follow the selected mode", async () => {
  const start = html.indexOf("  function createLoadingMessages(){");
  const end = html.indexOf('  $("hlDownload").addEventListener',start);
  const elements = {};
  for (const id of ["hlSubmit","hlAttrContinue","hlSpecContinue","hlReviewBack","hlLoading","hlLoadingText","hlLoadingProgressFill","hlRecyclePlayers","hlDownload",
    "status","className","hlResultTitle","hlResultStatus","hlClassNotes","hlClassNotesText","mode",
    "gender","hlTeamCoachName","hlTeamCoachSummary"]) {
    elements[id]={style:{},classList:{add(){},remove(){},contains(name){return name==="error"&&elements.status.className.includes("error");}},
      addEventListener(type,fn){this[type]=fn;}};
  }
  elements.mode.value="fictional";
  let page=2, invalid=false, failed=false, generationCount=0, validCountries=false;
  const window={hlShowPage(n){page=n;},HLTeamRosterExport:{makeCoachProfile(){return {arc:0,age:40};}}};
  vm.runInNewContext(html.slice(start,end),{
    $:id=>elements[id],window,POS:[["0","PG"]],
    positionPhysicalLimits(){if(invalid)throw new Error("PG: invalid limits");},
    setStatus(text,cls){elements.status.textContent=text;elements.status.className=cls;},
    async generateClass(progress){generationCount++;progress(0.5);elements.status.textContent=failed?"Generation failed":"Ready";elements.status.className=failed?"error":"ok";},
    validCountryPercentages:()=>validCountries,
    NAMES:{US:{male:["Alex"],female:["Alex"],last:["Smith"]}},
    generated:[{}],drawList(){},setInterval:()=>1,clearInterval(){},setTimeout,Math
  });
  elements.hlAttrContinue.click();
  assert.equal(page,3);
  invalid=true;
  elements.hlSpecContinue.click();
  assert.equal(page,3);
  assert.match(elements.status.textContent,/PG: invalid/);
  invalid=false;
  elements.hlSpecContinue.click();
  assert.equal(page,4);
  assert.equal(generationCount,0);
  elements.hlSubmit.click();
  assert.match(elements.status.textContent,/total exactly 100%/);
  assert.equal(generationCount,0);
  validCountries=true;
  failed=true;
  await elements.hlSubmit.click();
  assert.equal(page,4);
  assert.equal(elements.status.textContent,"Generation failed");
  failed=false;
  await elements.hlSubmit.click();
  assert.equal(page,5);
  assert.equal(elements.hlClassNotesText.textContent,"Ready");
  assert.equal(elements.hlClassNotes.open,false);
  assert.equal(elements.hlResultStatus.textContent,"");
  elements.hlReviewBack.click();
  assert.equal(page,4);
  elements.mode.value="real";
  page=2;
  invalid=true;
  failed=true;
  elements.hlAttrContinue.click();
  await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(page,2);
  assert.equal(elements.status.textContent,"Generation failed");
  failed=false;
  elements.hlAttrContinue.click();
  await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(page,5);
  elements.hlReviewBack.click();
  assert.equal(page,2);
  window.hlFictionalTeam=true;
  window.hlFictionalTeamDetails={identity:"balanced"};
  elements.mode.value="fictional";
  validCountries=false;
  await elements.hlAttrContinue.click();
  assert.equal(page,4);
  await elements.hlSubmit.click();
  assert.match(elements.status.textContent,/total exactly 100%/);
  validCountries=true;
  await elements.hlSubmit.click();
  assert.equal(page,5);
  assert.match(elements.hlTeamCoachSummary.textContent,/Alex Smith/);
  elements.hlReviewBack.click();
  assert.equal(page,4);
});

test("fictional fill players in real classes ignore hidden country selections", () => {
  const countriesCode = html.slice(html.indexOf("const NBA_COUNTRY_COUNTS = {"), html.indexOf("const NAMES = {"));
  const start = html.indexOf("  const country =\n  sourcePlayer");
  const countryCode = html.slice(start, html.indexOf("\n  const {height, weight, giantOutlier}", start));
  const mode = {value:"fictional"};
  const context = vm.createContext({
    window:{ENABLED_COUNTRIES:new Set(["CA"])},
    document:{getElementById:()=>mode},
    weightedChoice:items=>items[0][0],
    countryFromSource:country=>country
  });
  const choose = vm.runInContext(`${countriesCode}\n(sourcePlayer)=>{${countryCode}\nreturn country}`,context);
  assert.equal(choose(null),"CA");
  context.window.hlFictionalTeam=true;
  assert.equal(choose(null),"CA");
  context.window.hlFictionalTeam=false;
  mode.value="real";
  assert.equal(choose(null),"US");
  assert.equal(choose({country:"FR"}),"FR");
});
