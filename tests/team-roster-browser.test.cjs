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
  vm.runInNewContext(script,{document,Option,fetch,URLSearchParams,window,SyntaxError,Event:function(type){this.type=type;}});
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
  assert.match(elements.hlRosterStatus.textContent,/1 listed player\..*ESPN did not verify the roster's season/);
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
  assert.equal(elements.hlRosterYear.disabled,false);
  assert.ok(elements.hlRosterYear.children.some(option=>option.value==="1893"));
  await elements.hlRosterPage.handlers.click();
  assert.equal(elements.hlRosterYear.disabled,false);
});

test("team browser reports invalid service responses without hiding historical seasons",async()=>{
  const elements=setup(async()=>({ok:false,json:async()=>{throw new SyntaxError("invalid JSON");}}));
  await elements.hlRosterPage.handlers.click();
  assert.match(elements.hlRosterStatus.textContent,/roster service returned an invalid response/i);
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

test("historical college team lists fall back to bundled season participants",async()=>{
  for (const [league,gender] of [["mens-college-basketball","men"],["womens-college-basketball","women"]]) {
    const calls=[];
    const elements=setup(async url=>{
      calls.push(url);
      if(url===`/data/college-${gender}.json`) return {ok:true,json:async()=>({
        2018:[{n:"Example Player",t:"Example Team",p:"G",g:10,m:20},{n:"Nonparticipant",t:"Other",g:0}]
      })};
      if(url.startsWith("/api/bart-rosters?")) return {ok:true,json:async()=>({year:2018,team:"Example Team",players:["Example Player"]})};
      if(url.includes("year=")) return {ok:false,status:404,json:async()=>({error:"Historical ESPN data unavailable."})};
      return {ok:true,json:async()=>({years:[2026]})};
    });
    elements.hlRosterLeague.value=league;
    await elements.hlRosterPage.handlers.click();
    elements.hlRosterYear.value="2018";
    await elements.hlRosterYear.handlers.change();
    assert.equal(elements.hlRosterSchool.children[1].value,"Example Team");
    assert.match(elements.hlRosterStatus.textContent,/nonparticipants may be missing/i);
    elements.hlRosterSchool.value="Example Team";
    await elements.hlRosterSchool.handlers.change();
    assert.equal(elements.hlRosterPlayers.children[0].textContent,"Example Player — G");
    assert.match(elements.hlRosterStatus.textContent,/not a complete roster/i);
    assert.equal(elements.hlRosterGenerate.disabled,false);
    assert.ok(calls.includes(`/data/college-${gender}.json`));
  }
});

test("women's college team and roster fall back to the bundled snapshot before participant statistics",async()=>{
  const calls=[];
  const elements=setup(async url=>{
    calls.push(url);
    if(url.startsWith("/api/womens-college-team-rosters?")) {
      return {ok:true,json:async()=>url.includes("school=")
        ? {players:[{name:"Nonparticipant Player",grade:"Senior"}]}
        : {schools:["Example Team"]}};
    }
    if(url.startsWith("/api/bart-rosters?")) return {ok:true,json:async()=>({year:2024,team:"Example Team",players:[]})};
    if(url.includes("year=")) return {ok:false,status:404,json:async()=>({error:"ESPN unavailable."})};
    return {ok:true,json:async()=>({years:[2024]})};
  });
  elements.hlRosterLeague.value="womens-college-basketball";
  await elements.hlRosterPage.handlers.click();
  elements.hlRosterYear.value="2024";
  await elements.hlRosterYear.handlers.change();
  assert.equal(elements.hlRosterSchool.children[1].value,"Example Team");
  assert.match(elements.hlRosterStatus.textContent,/bundled women's college roster snapshot/i);
  elements.hlRosterSchool.value="Example Team";
  await elements.hlRosterSchool.handlers.change();
  assert.match(elements.hlRosterPlayers.children[0].textContent,/Nonparticipant Player/);
  assert.match(elements.hlRosterStatus.textContent,/bundled women's roster snapshot/i);
  assert.ok(!calls.includes("/data/college-women.json"));
});

test("women's ESPN teams use the matching bundled snapshot when the ESPN roster is missing",async()=>{
  const elements=setup(async url=>{
    if(url.startsWith("/api/womens-college-team-rosters?")) return {ok:true,json:async()=>url.includes("school=")
      ? {players:[{name:"Snapshot Player"}]} : {schools:["Example Team"]}};
    if(url.startsWith("/api/bart-rosters?")) return {ok:true,json:async()=>({year:2024,team:"Example Team",players:[]})};
    if(url.includes("team=")) return {ok:false,status:404,json:async()=>({error:"Roster unavailable."})};
    return {ok:true,json:async()=>url.includes("year=")
      ? {teams:[{id:"12",name:"Example Team",aliases:["Example Team"]}]} : {years:[2024]}};
  });
  elements.hlRosterLeague.value="womens-college-basketball";
  await elements.hlRosterPage.handlers.click();
  elements.hlRosterYear.value="2024";
  await elements.hlRosterYear.handlers.change();
  elements.hlRosterSchool.value="12";
  await elements.hlRosterSchool.handlers.change();
  assert.equal(elements.hlRosterPlayers.children[0].textContent,"Snapshot Player");
  assert.match(elements.hlRosterStatus.textContent,/bundled women's roster snapshot/i);
});

test("college roster lookup falls back only to a uniquely matching season team",async()=>{
  const elements=setup(async url=>{
    if(url==="/data/college-men.json") return {ok:true,json:async()=>({
      2018:[{n:"Example Player",t:"Example Team",p:"G",g:10,m:20}]
    })};
    if(url.startsWith("/api/bart-rosters?")) return {ok:true,json:async()=>({year:2018,team:"Example Team",players:["Example Player"]})};
    if(url.includes("team=")) return {ok:false,status:404,json:async()=>({error:"Roster unavailable."})};
    if(url.includes("year=")) return {ok:true,json:async()=>({teams:[{id:"12",name:"Example Team",aliases:["Example Team"]}]})};
    return {ok:true,json:async()=>({years:[2026]})};
  });
  elements.hlRosterLeague.value="mens-college-basketball";
  await elements.hlRosterPage.handlers.click();
  elements.hlRosterYear.value="2018";
  await elements.hlRosterYear.handlers.change();
  elements.hlRosterSchool.value="12";
  await elements.hlRosterSchool.handlers.change();
  assert.equal(elements.hlRosterPlayers.children[0].textContent,"Example Player — G");
  assert.match(elements.hlRosterStatus.textContent,/not a complete roster/i);
});

test("NBA season selector includes league history without asserting data availability",async()=>{
  const elements=setup(async url=>{
    assert.match(url,/league=nba/);
    return {ok:true,json:async()=>({years:[2026]})};
  });
  elements.hlRosterLeague.value="nba";
  await elements.hlRosterPage.handlers.click();
  assert.equal(elements.hlRosterYear.disabled,false);
  assert.ok(elements.hlRosterYear.children.some(option=>option.value==="1947"));
  assert.ok(!elements.hlRosterYear.children.some(option=>option.value==="1946"));
});

test("offline season selectors include the current ending year",async()=>{
  const now=new Date();
  for(const league of ["nba","wnba","mens-college-basketball","nbl"]){
    const elements=setup(async()=>({ok:false,json:async()=>({error:"Source unavailable."})}));
    elements.hlRosterLeague.value=league;
    await elements.hlRosterPage.handlers.click();
    const ending=now.getUTCFullYear()+(league!=="wnba" && now.getUTCMonth()>=6?1:0);
    assert.ok(elements.hlRosterYear.children.some(option=>option.value===String(ending)),league);
  }
});

test("men's college Bart Torvik check runs automatically and reports unconfirmed names",async()=>{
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
  await new Promise(resolve=>setImmediate(resolve));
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
  assert.equal(typeof resolveBart,"function");
  elements.hlRosterSchool.value="";
  await elements.hlRosterSchool.handlers.change();
  resolveBart({ok:true,json:async()=>({year:2026,team:"Duke",players:["Alex Player"]})});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(elements.hlRosterVerification.textContent,"");
});

test("women's college Bart Torvik check runs in the background",async()=>{
  const urls=[];
  const elements=setup(async url=>{
    urls.push(url);
    if(url.startsWith("/api/bart-rosters?")) return {ok:true,json:async()=>({year:2026,team:"Duke",players:["Alex Player"]})};
    return {ok:true,json:async()=>url.includes("team=") ? {players:[{name:"Alex Player"}]} :
      url.includes("year=") ? {teams:[{id:"12",name:"Duke"}]} : {years:[2026]}};
  });
  elements.hlRosterLeague.value="womens-college-basketball";
  await elements.hlRosterPage.handlers.click();
  elements.hlRosterYear.value="2026";
  await elements.hlRosterYear.handlers.change();
  elements.hlRosterSchool.value="12";
  await elements.hlRosterSchool.handlers.change();
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(urls.some(url=>url.includes("/api/bart-rosters?") && url.includes("gender=women")));
  assert.match(elements.hlRosterVerification.textContent,/1 of 1 names match/);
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
  const app={
    document:{getElementById:id=>controls[id]},
    Event:function(){}, Option:function(text,value){this.text=text;this.value=value;},
    __HOOPLAND_RESOLVE_LOCATION:()=>({home:"",loc:{x:1,y:2}}),
    countryFromSource:()=>"US",
    async __HOOPLAND_PREPARE_REAL_PLAYERS(records,gender,options){
      assert.equal(gender,"1");
      assert.equal(options.roster,true);
      records[0].importedBaseline={skinC:"123456"};
    },
    attachRosterAppearances(){},
    makePlayer:(id,tier,source)=>({fn:source.fn,ln:source.ln,year:0,importedBaseline:source.importedBaseline}),
    makeHoopLandPlayer(){}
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
  let preview;
  const window={__HOOPLAND_RESOLVE_LOCATION:app.__HOOPLAND_RESOLVE_LOCATION,
    hlPresentRealTeam(...args){preview=args;}};
  vm.runInNewContext(script,{document,Option,fetch,URLSearchParams,setTimeout,clearTimeout,
    ATTRS:[["LAY","Layup"]],minimumPotentialStars:()=>4,
    COUNTRIES:[["US"],["CA"]],window});
  await elements.hlRosterPage.handlers.click();
  elements.hlRosterYear.value="2027";
  await elements.hlRosterYear.handlers.change();
  elements.hlRosterSchool.value="One";
  await elements.hlRosterSchool.handlers.change();
  await elements.hlRosterGenerate.handlers.click();
  assert.equal(controls.gender.value,"1");
  assert.equal(controls.classType.value,"freshman");
  assert.equal(preview[0][0].fn,"Example");
  assert.equal(preview[0][0].importedBaseline.skinC,"123456");
  assert.equal(preview[2],"Example Coach");
  assert.equal(preview[3],"1");
  assert.equal(preview[4],1);
  assert.match(preview[5],/Country defaulted to US for: Example Player/);
});

test("roster selection uses season minutes and refuses insufficient or ambiguous data",async()=>{
  const script=fs.readFileSync(path.join(__dirname,"..","team-roster-browser.js"),"utf8");
  const code=script.slice(script.indexOf("  async function selectRoster("),script.indexOf("  async function generatePlayers("));
  const players=Array.from({length:16},(_,i)=>({name:`Player ${i}`}));
  let rows=players.map((player,i)=>({name:player.name,minutes:100-i,stints:[{team:"AAA",minutes:i}]}));
  const context={fetch:async()=>({ok:true,json:async()=>({ok:true,year:2026,gender:"men",rows})})};
  const select=vm.runInNewContext(`${code}\nselectRoster`,context);
  const selected=await select(players,"2026","nba",[],"AAA");
  assert.equal(selected.players.length,13);
  assert.deepEqual(Array.from(selected.players,p=>p.name),players.slice(3).reverse().map(p=>p.name));
  rows[15].stints.push({team:"AAA",minutes:999});
  const ambiguous=await select(players,"2026","nba",[],"AAA");
  assert.ok(!ambiguous.players.some(player=>player.name==="Player 15"));
  assert.deepEqual(Array.from(ambiguous.unranked,p=>p.name),["Player 15"]);
  rows=rows.slice(0,12);
  await assert.rejects(select(players,"2026","nba",[],"AAA"),/Only 12 players/);
  await assert.rejects(select(players,"2026","nba",[],"BBB"),/Only 0 players/);
  await assert.rejects(select(players,"2026","nba",[],""),/abbreviation is unavailable/);
  await assert.rejects(select(players,"2026","nbl",[]),/statistics are unavailable/);
  assert.equal((await select(players.slice(0,10),"2026","nbl",[])).players.length,10);
});

test("college aliases require a unique team and use unique player matches to disambiguate prefixes",async()=>{
  const script=fs.readFileSync(path.join(__dirname,"..","team-roster-browser.js"),"utf8");
  const code=script.slice(script.indexOf("  async function resolveCollegeAliases("),script.indexOf("  async function selectRoster("));
  let rows=[
    {n:"Unique Player",t:"Alabama Crimson Tide"},
    {n:"Other Player",t:"Alabama State Hornets"},
    {n:"Unique Player",t:"Other School"}
  ];
  const context={console:{warn(){}},fetch:async()=>({ok:true,json:async()=>({"2024":rows})})};
  const resolve=vm.runInNewContext(`${code}\nresolveCollegeAliases`,context);
  const source=[{name:"Unique Player"}];
  const ambiguous=await resolve(source,"2024","womens-college-basketball",["Alabama"]);
  assert.match(ambiguous.note,/unambiguously/);
  assert.deepEqual(Array.from(ambiguous.aliases),[]);
  rows=rows.slice(0,2);
  const result=await resolve(source,"2024","womens-college-basketball",["Alabama"]);
  assert.deepEqual(Array.from(result.aliases),["Alabama Crimson Tide"]);
  assert.equal(result.note,"");
  rows.push({n:"Second Player",t:"Alabama State Hornets"});
  assert.match((await resolve([...source,{name:"Second Player"}],"2024","womens-college-basketball",["Alabama"])).note,/unambiguously/);
  const exact=await resolve(source,"2024","womens-college-basketball",["Alabama State Hornets","Alabama"]);
  assert.deepEqual(Array.from(exact.aliases),["Alabama State Hornets"]);
  const conflicting=await resolve(source,"2024","womens-college-basketball",["Alabama Crimson Tide","Alabama State Hornets"]);
  assert.deepEqual(Array.from(conflicting.aliases),["Alabama Crimson Tide"]);
  rows=[{n:"Player",t:"USC Trojans"}];
  assert.deepEqual(Array.from((await resolve(source,"2024","bundled",["Southern Cal"])).aliases),["USC Trojans"]);
  const missing=await resolve(source,"2020","bundled",["Southern Cal"]);
  assert.deepEqual(Array.from(missing.aliases),[]);
  assert.match(missing.note,/unavailable/);
});

test("bundled women's rosters use real season aliases without inventing missing minutes",async()=>{
  const script=fs.readFileSync(path.join(__dirname,"..","team-roster-browser.js"),"utf8");
  const code=script.slice(script.indexOf("  async function resolveCollegeAliases("),script.indexOf("  async function generatePlayers("));
  const stats=require("../data/college-women.json");
  const snapshots=require("../data/women-rosters.json");
  const context={console,fetch:async()=>({ok:true,json:async()=>stats})};
  const {resolve,select}=vm.runInNewContext(`${code}\n({resolve:resolveCollegeAliases,select:selectRoster})`,context);
  const roster=(year,school)=>snapshots[year].filter(row=>row[1]===school).map(row=>({name:row[0]}));
  const usc=roster("2027","Southern Cal");
  const uscMatch=await resolve(usc,"2027","bundled",["Southern Cal"]);
  assert.deepEqual(Array.from(uscMatch.aliases),["USC Trojans"]);
  assert.equal((await select(usc,"2027","bundled",uscMatch.aliases)).players.length,usc.length);
  const iowa=roster("2024","Iowa");
  const iowaMatch=await resolve(iowa,"2024","bundled",["Iowa"]);
  assert.deepEqual(Array.from(iowaMatch.aliases),["Iowa Hawkeyes"]);
  await assert.rejects(select(iowa,"2024","bundled",iowaMatch.aliases),/13 are required/);
});
