const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");

function setup(fetch) {
  const elements={};
  for (const id of ["hlRosterLeague","hlRosterYear","hlRosterSchool","hlRosterStatus","hlRosterPlayers","hlRosterPage",
    "hlRosterGenerate","hlRosterGenerated","hlRosterExport","hlRosterTemplate","hlRosterConfirm",
    "hlRealRoster","hlFictionalRoster","hlFictionalRosterBack"]) {
    elements[id]={
      value:"",children:[],handlers:{},disabled:false,textContent:"",
      addEventListener(type,handler){this.handlers[type]=handler;},
      replaceChildren(...children){this.children=children;},
      add(child){this.children.push(child);},
      appendChild(child){this.children.push(child);}
    };
  }
  elements.hlRosterLeague.value="bundled";
  const document={
    getElementById:id=>elements[id],
    createElement:()=>({textContent:""})
  };
  function Option(text,value){this.text=text;this.value=value;}
  const script=fs.readFileSync(path.join(__dirname,"..","team-roster-browser.js"),"utf8");
  vm.runInNewContext(script,{document,Option,fetch,URLSearchParams});
  return elements;
}

test("team browser loads seasons, schools and safe text roster rows",async()=>{
  const urls=[];
  const elements=setup(async url=>{
    urls.push(url);
    const data=urls.length===1 ? {years:["2027"]} : urls.length===2 ? {schools:["Southern Cal"]} :
      {players:[{name:"<Example Player>",jersey:"00",position:"G",grade:"Senior"}]};
    return {ok:true,json:async()=>data};
  });
  await elements.hlRosterPage.handlers.click();
  assert.equal(elements.hlRosterYear.disabled,false);
  elements.hlRosterYear.value="2027";
  await elements.hlRosterYear.handlers.change();
  assert.equal(elements.hlRosterSchool.disabled,false);
  elements.hlRosterSchool.value="Southern Cal";
  await elements.hlRosterSchool.handlers.change();
  assert.equal(elements.hlRosterPlayers.children[0].textContent,"<Example Player> — #00 · G · Senior");
  assert.equal(elements.hlRosterStatus.textContent,"1 listed player.");
  assert.match(urls[2],/year=2027&school=Southern\+Cal/);
});

test("team browser reports errors and allows retry",async()=>{
  let attempts=0;
  const elements=setup(async()=>++attempts===1 ?
    {ok:false,status:503,json:async()=>({error:"Roster data unavailable."})} :
    {ok:true,json:async()=>({years:["2027"]})});
  await elements.hlRosterPage.handlers.click();
  assert.equal(elements.hlRosterStatus.textContent,"Roster data unavailable.");
  await elements.hlRosterPage.handlers.click();
  assert.equal(elements.hlRosterYear.disabled,false);
});

test("team browser discards a roster response after the selection changes",async()=>{
  let resolveRoster;
  const elements=setup(url=>{
    if(url.includes("school=")) return new Promise(resolve=>{resolveRoster=resolve;});
    return Promise.resolve({ok:true,json:async()=>url.includes("year=")?{schools:["One"]}:{years:["2027"]}});
  });
  await elements.hlRosterPage.handlers.click();
  elements.hlRosterYear.value="2027";
  await elements.hlRosterYear.handlers.change();
  elements.hlRosterSchool.value="One";
  const pending=elements.hlRosterSchool.handlers.change();
  elements.hlRosterSchool.value="";
  await elements.hlRosterSchool.handlers.change();
  resolveRoster({ok:true,json:async()=>({players:[{name:"Old Player"}]})});
  await pending;
  assert.equal(elements.hlRosterPlayers.children.length,0);
});

test("team browser switches between ESPN and bundled sources",async()=>{
  const urls=[];
  const elements=setup(async url=>{
    urls.push(url);
    const data=url.includes("league=nba") ?
      url.includes("team=") ? {players:[{name:"Pro Player"}]} : {teams:[{id:"12",name:"Pro Team"}]} :
      {years:["2027"]};
    return {ok:true,json:async()=>data};
  });
  await elements.hlRosterPage.handlers.click();
  elements.hlRosterLeague.value="nba";
  await elements.hlRosterLeague.handlers.change();
  elements.hlRosterYear.value="2026";
  await elements.hlRosterYear.handlers.change();
  assert.equal(elements.hlRosterSchool.children[1].value,"12");
  elements.hlRosterSchool.value="12";
  await elements.hlRosterSchool.handlers.change();
  assert.equal(elements.hlRosterPlayers.children[0].textContent,"Pro Player");
  assert.match(urls.at(-1),/team=12/);
  assert.match(urls.at(-1),/league=nba/);
  elements.hlRosterLeague.value="bundled";
  await elements.hlRosterLeague.handlers.change();
  assert.equal(elements.hlRosterPlayers.children.length,0);
  assert.equal(elements.hlRosterYear.disabled,false);
});

test("team dropdown lists all teams for the selected season",async()=>{
  const elements=setup(async url=>({ok:true,json:async()=>url.includes("year=")?
    {schools:["Southern Cal","Arizona"]}:{years:["2027"]}}));
  await elements.hlRosterPage.handlers.click();
  elements.hlRosterYear.value="2027";
  await elements.hlRosterYear.handlers.change();
  assert.equal(elements.hlRosterSchool.children.length,3);
  assert.equal(elements.hlRosterSchool.children[1].value,"Southern Cal");
  assert.equal(elements.hlRosterSchool.children[2].value,"Arizona");
  assert.equal(elements.hlRosterSchool.disabled,false);
});

test("default NBA source initializes seasons without requesting bundled data",async()=>{
  const elements=setup(async()=>{throw new Error("Unexpected request");});
  elements.hlRosterLeague.value="nba";
  await elements.hlRosterPage.handlers.click();
  assert.equal(elements.hlRosterYear.disabled,false);
  assert.ok(elements.hlRosterYear.children.length>1);
});

test("fictional selection hides real-roster controls and returns to them",async()=>{
  const elements=setup(async()=>{throw new Error("Unexpected request");});
  elements.hlRosterLeague.value="fictional";
  await elements.hlRosterLeague.handlers.change();
  assert.equal(elements.hlRealRoster.hidden,true);
  assert.equal(elements.hlFictionalRoster.hidden,false);
  assert.equal(elements.hlFictionalRosterBack.hidden,false);
  elements.hlRosterLeague.value="nba";
  await elements.hlRosterLeague.handlers.change();
  assert.equal(elements.hlRealRoster.hidden,false);
  assert.equal(elements.hlFictionalRoster.hidden,true);
  assert.equal(elements.hlRosterYear.disabled,false);
});

test("team generation uses an isolated class generator and reports country fallbacks",async()=>{
  const elements={};
  function element() {
    return {
      value:"",children:[],handlers:{},disabled:false,textContent:"",
      addEventListener(type,handler){this.handlers[type]=handler;},
      replaceChildren(...children){this.children=children;},
      add(child){this.children.push(child);},
      appendChild(child){this.children.push(child);},
      dispatchEvent(){},
      remove(){}
    };
  }
  for (const id of ["hlRosterLeague","hlRosterYear","hlRosterSchool","hlRosterStatus","hlRosterPlayers",
    "hlRosterPage","hlRosterGenerate","hlRosterGenerated","hlRosterExport","hlRosterTemplate","hlRosterConfirm",
    "hlRealRoster","hlFictionalRoster","hlFictionalRosterBack"]) elements[id]=element();
  elements.hlRosterLeague.value="bundled";
  const controls=Object.fromEntries(["gender","classType","mode","draftYear"].map(id=>[id,element()]));
  controls.draftYear.options=[{value:"2027"}];
  const app={
    document:{getElementById:id=>controls[id]},
    Event:function(){}, Option:function(text,value){this.text=text;this.value=value;},
    __HOOPLAND_RESOLVE_LOCATION:()=>({home:"",loc:{x:1,y:2}}),
    countryFromSource:()=>"US",
    attachRosterAppearances(){},
    makePlayer:(id,tier,source)=>({fn:source.fn,ln:source.ln,year:0}),
    makeHoopLandPlayer:(player,index,league)=>({...player,league,num:0,age:20,ht:70,wt:150,ctry:"US",
      appearance:{skinC:"123456",hairC:"123456",hair:"0001",fHair:"0000"},accessories:[]})
  };
  const document={
    getElementById:id=>elements[id],
    createElement:tag=>tag==="iframe"?Object.assign(element(),{contentWindow:app}):element(),
    body:{appendChild:frame=>frame.handlers.load()}
  };
  function Option(text,value){this.text=text;this.value=value;}
  const fetch=async url=>({ok:true,json:async()=>url.includes("school=")?
    {players:[{name:"Example Player",country:""}]}:url.includes("year=")?
      {schools:["One"]}:{years:["2027"]}});
  const script=fs.readFileSync(path.join(__dirname,"..","team-roster-browser.js"),"utf8");
  vm.runInNewContext(script,{document,Option,fetch,URLSearchParams,setTimeout,clearTimeout,
    COUNTRIES:[["US"],["CA"]],window:{__HOOPLAND_RESOLVE_LOCATION:app.__HOOPLAND_RESOLVE_LOCATION}});
  await elements.hlRosterPage.handlers.click();
  elements.hlRosterYear.value="2027";
  await elements.hlRosterYear.handlers.change();
  elements.hlRosterSchool.value="One";
  await elements.hlRosterSchool.handlers.change();
  await elements.hlRosterGenerate.handlers.click();
  assert.equal(controls.gender.value,"1");
  assert.equal(controls.classType.value,"freshman");
  assert.equal(elements.hlRosterExport.disabled,false);
  assert.match(elements.hlRosterStatus.textContent,/defaulted to US for: Example Player/);
  const editor=elements.hlRosterGenerated.children[0];
  const countryLabel=editor.children[5], countryText=countryLabel.children[0], countrySelect=countryLabel.children[1];
  assert.match(countryText.textContent,/defaulted/);
  countrySelect.value="CA";
  countrySelect.handlers.change();
  assert.equal(countryText.textContent,"Country ");
});
