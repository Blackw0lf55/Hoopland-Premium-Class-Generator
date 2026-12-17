const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");

function setup(fetch) {
  const elements={};
  for (const id of ["hlRosterLeague","hlRosterYear","hlRosterSchool","hlRosterStatus","hlRosterPlayers","hlRosterPage",
    "hlRosterGenerate","hlRosterGenerated","hlRosterExport","hlRosterTemplate","hlRosterConfirm",
    "hlRealRoster","hlFictionalRoster","hlFictionalRosterBack","hlRosterSetupNext","hlRosterType","hlRosterGender","hlRosterLevel","hlFictionalStart",
    "hlRosterVerify","hlRosterVerification"]) {
    elements[id]={
      value:"",children:[],handlers:{},disabled:false,textContent:"",
      addEventListener(type,handler){this.handlers[type]=handler;},
      replaceChildren(...children){this.children=children;},
      add(child){this.children.push(child);},
      appendChild(child){this.children.push(child);}
    };
  }
  elements.hlRosterLeague.value="bundled";
  elements.hlRosterLeague.options=["nba","wnba","nba-development","mens-college-basketball","womens-college-basketball","bundled","nbl","fictional"].map(value=>({value}));
  elements.hlRosterLeague.dispatchEvent=function(event){this.handlers[event.type]();};
  elements.hlFictionalStart.click=function(){this.clicked=true;};
  const document={
    getElementById:id=>elements[id],
    createElement:()=>({textContent:""})
  };
  function Option(text,value){this.text=text;this.value=value;}
  const script=fs.readFileSync(path.join(__dirname,"..","team-roster-browser.js"),"utf8");
  const window={hlShowPage(page){this.page=page;}};
  vm.runInNewContext(script,{document,Option,fetch,URLSearchParams,window,Event:function(type){this.type=type;}});
  elements.window=window;
  return elements;
}

test("team browser loads seasons, schools and safe text roster rows",async()=>{
  const urls=[];
  const elements=setup(async url=>{
    urls.push(url);
    const data=urls.length===1 ? {years:["2027"]} : urls.length===2 ? {schools:["Southern Cal"]} :
      {players:[{name:"<Example Player>",jersey:"00",position:"G",grade:"Senior"}],seasonUnverified:true};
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
  assert.match(elements.hlRosterStatus.textContent,/1 listed player\. ESPN did not verify the roster's season/);
  assert.match(elements.hlRosterStatus.textContent,/Head coach not verified/);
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
      url.includes("team=") ? {players:[{name:"Pro Player"}]} :
        url.includes("year=") ? {teams:[{id:"12",name:"Pro Team"}]} : {years:[2026]} :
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

test("default NBA source initializes its reported available seasons",async()=>{
  const elements=setup(async url=>{
    assert.match(url,/league=nba/);
    return {ok:true,json:async()=>({years:[2026]})};
  });
  elements.hlRosterLeague.value="nba";
  await elements.hlRosterPage.handlers.click();
  assert.equal(elements.hlRosterYear.disabled,false);
  assert.ok(elements.hlRosterYear.children.length>1);
});

test("men's college Bart Torvik check reports unique name matches without claiming roster verification",async()=>{
  const elements=setup(async url=>({ok:true,json:async()=>{
    if(url.startsWith("/api/bart-rosters?")) {
      assert.match(url,/team=Duke/);
      return {year:2026,team:"Duke",players:["Alex Player","Another Player"]};
    }
    if(url.includes("team=")) return {players:[{name:"Alex Player"},{name:"Unknown Player"}]};
    if(url.includes("year=")) return {teams:[{id:"12",name:"Duke Blue Devils",aliases:["Duke","Duke Blue Devils"]}]};
    return {years:[2026]};
  }}));
  elements.hlRosterLeague.value="mens-college-basketball";
  await elements.hlRosterPage.handlers.click();
  elements.hlRosterYear.value="2026";
  await elements.hlRosterYear.handlers.change();
  elements.hlRosterSchool.value="12";
  await elements.hlRosterSchool.handlers.change();
  assert.equal(elements.hlRosterVerify.disabled,false);
  await elements.hlRosterVerify.handlers.click();
  assert.match(elements.hlRosterVerification.textContent,/1 of 2 names match/);
  assert.match(elements.hlRosterVerification.textContent,/do not establish identity/);
  assert.match(elements.hlRosterVerification.textContent,/Unconfirmed: Unknown Player/);
});

test("Bart Torvik check ignores stale results after the selected team changes",async()=>{
  let resolveBart;
  const elements=setup(url=>{
    if(url.startsWith("/api/bart-rosters?")) return new Promise(resolve=>{resolveBart=resolve;});
    return Promise.resolve({ok:true,json:async()=>url.includes("team=") ?
      {players:[{name:"Alex Player"}]} : url.includes("year=") ?
        {teams:[{id:"12",name:"Duke"}]} : {years:[2026]}});
  });
  elements.hlRosterLeague.value="mens-college-basketball";
  await elements.hlRosterPage.handlers.click();
  elements.hlRosterYear.value="2026";
  await elements.hlRosterYear.handlers.change();
  elements.hlRosterSchool.value="12";
  await elements.hlRosterSchool.handlers.change();
  const pending=elements.hlRosterVerify.handlers.click();
  elements.hlRosterSchool.value="";
  await elements.hlRosterSchool.handlers.change();
  resolveBart({ok:true,json:async()=>({year:2026,team:"Duke",players:["Alex Player"]})});
  await pending;
  assert.equal(elements.hlRosterVerification.textContent,"");
  assert.equal(elements.hlRosterVerify.disabled,true);
});

test("roster setup filters leagues by level and gender and routes fictional teams",()=>{
  const elements=setup(async()=>({ok:true,json:async()=>({years:[2026]})}));
  elements.hlRosterType.value="real";
  for (const [level,gender,expected] of [
    ["pro","0",["nba","nba-development","nbl"]],
    ["pro","1",["wnba"]],
    ["college","0",["mens-college-basketball"]],
    ["college","1",["womens-college-basketball","bundled"]]
  ]) {
    elements.hlRosterLevel.value=level;
    elements.hlRosterGender.value=gender;
    elements.hlRosterSetupNext.handlers.click();
    assert.deepEqual(elements.hlRosterLeague.options.filter(option=>!option.hidden).map(option=>option.value),expected);
    assert.equal(elements.hlRosterLeague.value,expected[0]);
    assert.equal(elements.window.page,-3);
  }
  elements.hlRosterType.value="fictional";
  elements.hlRosterSetupNext.handlers.click();
  assert.equal(elements.hlFictionalStart.clicked,true);
});

test("fictional selection hides real-roster controls and returns to them",async()=>{
  const elements=setup(async()=>({ok:true,json:async()=>({years:[2026]})}));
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
      setCustomValidity(message){this.validationMessage=message;},
      remove(){}
    };
  }
  for (const id of ["hlRosterLeague","hlRosterYear","hlRosterSchool","hlRosterStatus","hlRosterPlayers",
    "hlRosterPage","hlRosterGenerate","hlRosterGenerated","hlRosterExport","hlRosterTemplate","hlRosterConfirm",
    "hlRealRoster","hlFictionalRoster","hlFictionalRosterBack","hlRosterSetupNext","hlRosterVerify","hlRosterVerification"]) elements[id]=element();
  elements.hlRosterLeague.value="bundled";
  const controls=Object.fromEntries(["gender","classType","mode","draftYear"].map(id=>[id,element()]));
  controls.draftYear.options=[{value:"2027"}];
  let generatedPlayer;
  const app={
    document:{getElementById:id=>controls[id]},
    Event:function(){}, Option:function(text,value){this.text=text;this.value=value;},
    __HOOPLAND_RESOLVE_LOCATION:()=>({home:"",loc:{x:1,y:2}}),
    countryFromSource:()=>"US",
    attachRosterAppearances(){},
    makePlayer:(id,tier,source)=>({fn:source.fn,ln:source.ln,year:0}),
    makeHoopLandPlayer:(player,index,league)=>(generatedPlayer={...player,league,num:0,age:20,ht:70,wt:150,ctry:"US",
      attributes:{LAY:[8,12],STR:[10,10],SPD:[10,10],STM:[10,10]},
      appearance:{skinC:"123456",hairC:"123456",hair:"0001",fHair:"0000"},accessories:[]})
  };
  const document={
    getElementById:id=>elements[id],
    createElement:tag=>tag==="iframe"?Object.assign(element(),{contentWindow:app}):element(),
    body:{appendChild:frame=>frame.handlers.load()}
  };
  function Option(text,value){this.text=text;this.value=value;}
  const fetch=async url=>({ok:true,json:async()=>url.includes("school=")?
    {players:[{name:"Example Player",country:""}],headCoach:"Example Coach"}:url.includes("year=")?
      {schools:["One"]}:{years:["2027"]}});
  const script=fs.readFileSync(path.join(__dirname,"..","team-roster-browser.js"),"utf8");
  vm.runInNewContext(script,{document,Option,fetch,URLSearchParams,setTimeout,clearTimeout,
    ATTRS:[["LAY","Layup"]],minimumPotentialStars:()=>4,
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
  const coach=elements.hlRosterGenerated.children[1];
  assert.equal(coach.children[0].textContent,"Head coach");
  assert.match(coach.children[1].textContent,/^Example Coach — age (?:3[5-9]|[45]\d|60) \(generated\)/);
  const editor=elements.hlRosterGenerated.children[0];
  const countryLabel=editor.children[5], countryText=countryLabel.children[0], countrySelect=countryLabel.children[1];
  assert.match(countryText.textContent,/defaulted/);
  countrySelect.value="CA";
  countrySelect.handlers.change();
  assert.equal(countryText.textContent,"Country ");
  const ratings=editor.children.at(-1), layup=ratings.children[1];
  const actual=layup.children[1].children[0], potential=layup.children[2].children[0];
  actual.value="7";
  actual.handlers.input();
  assert.match(actual.validationMessage,/potential cannot be below actual/);
  potential.value="8";
  potential.handlers.input();
  assert.equal(actual.validationMessage,"");
  assert.equal(potential.validationMessage,"");
  assert.deepEqual(Array.from(generatedPlayer.attributes.LAY),[14,16]);
  assert.equal(generatedPlayer.pot,8);
  const strength=ratings.children[2].children[1].children[0];
  strength.value="6.5";
  strength.handlers.input();
  assert.equal(strength.validationMessage,"");
  assert.deepEqual(Array.from(generatedPlayer.attributes.STR),[13,13]);
});
