const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"),"utf8");
const clientCode = html.slice(html.indexOf("function proNameKey("),html.indexOf("function qualityForTier("));
const dataset = rows => ({resultSets:[{name:"LeagueDashPlayerStats",
  headers:["PLAYER_ID","PLAYER_NAME","MIN","PIE"],rowSet:rows}]});
const leagueRows = (minutes=500) => Array.from({length:20},(_,i)=>[i+1,`Player ${i+1}`,minutes,i/100]);

test("professional PIE percentiles compare eligible players within each season", async () => {
  const {professionalSeasonRows,lastCompletedSeason} = await import("../pro-stats.js");
  const input = leagueRows();
  input.push([21,"Small Sample",30,0.99],[22,"Missing PIE",800,null]);
  const rows = professionalSeasonRows(dataset(input),"men");
  assert.equal(rows.length,21);
  assert.equal(rows[0].percentile,0);
  assert.equal(rows[19].percentile,1);
  assert.ok(rows[20].percentile < .2);
  assert.throws(()=>professionalSeasonRows(dataset([[1,"Bad",500,.2]]),"men"),/Insufficient/);
  assert.throws(()=>professionalSeasonRows({resultSets:[]},"men"),/Missing/);
  assert.equal(professionalSeasonRows(dataset([...leagueRows(),leagueRows()[0]]),"men").length,19);
  assert.equal(lastCompletedSeason("men",new Date("2026-03-01T00:00:00Z")),2025);
  assert.equal(lastCompletedSeason("men",new Date("2026-11-01T00:00:00Z")),2026);
  assert.equal(lastCompletedSeason("women",new Date("2026-09-01T00:00:00Z")),2025);
  assert.equal(lastCompletedSeason("women",new Date("2026-11-01T00:00:00Z")),2026);
});

test("traded players use the total row or combine distinct stints before applying minimum minutes", async () => {
  const {professionalSeasonRows} = await import("../pro-stats.js");
  const headers=["PLAYER_ID","PLAYER_NAME","MIN","PIE","TEAM_ID","TEAM_ABBREVIATION"];
  const data = leagueRows().map(row=>[...row,1,"AAA"]);
  data.push([21,"Traded Player",200,.1,1,"AAA"],[21,"Traded Player",300,.2,2,"BBB"]);
  data.push([22,"Total Player",300,.2,1,"AAA"],[22,"Total Player",300,.2,2,"BBB"],[22,"Total Player",600,.3,0,"TOT"]);
  const rows=professionalSeasonRows({resultSets:[{name:"LeagueDashPlayerStats",headers,rowSet:data}]},"men");
  const traded=rows.find(row=>row.id==="21");
  assert.equal(traded.minutes,500);
  assert.ok(Math.abs(traded.impact-.16)<1e-10);
  assert.deepEqual(traded.stints,[{team:"AAA",minutes:200},{team:"BBB",minutes:300}]);
  const total=rows.find(row=>row.id==="22");
  assert.equal(total.impact,.3);
  assert.deepEqual(total.stints,[{team:"AAA",minutes:300},{team:"BBB",minutes:300}]);
});

test("professional season ages are retained only when valid and consistent", async () => {
  const {professionalSeasonRows} = await import("../pro-stats.js");
  const headers=["PLAYER_ID","PLAYER_NAME","MIN","PIE","TEAM_ID","AGE"];
  const data=leagueRows().map(row=>[...row,1,25]);
  data.push([21,"Traded Player",200,.1,1,29],[21,"Traded Player",300,.2,2,30]);
  const rows=professionalSeasonRows({resultSets:[{name:"LeagueDashPlayerStats",headers,rowSet:data}]},"men");
  assert.equal(rows[0].age,25);
  assert.equal(rows.find(row=>row.id==="21").age,undefined);
});

test("historical regression requires sustained peak and decline with reliable season ages", () => {
  const api=vm.runInNewContext(`${clientCode};historicalRegressionFromSeasons`);
  const seasons=[.12,.18,.19,.175,.13,.12].map((impact,index)=>({
    year:2001+index,age:23+index,impact,minutes:1200,metric:"PIE"
  }));
  const result=api(seasons,"0",2010,false);
  assert.equal(result.age,26);
  assert.equal(result.metric,"PIE");
  assert.equal(api(seasons,"0",2007,false),null);
  assert.equal(api(seasons,"0",2010,true),null);
  assert.equal(api(seasons,"0",2010,false,true),null);
  assert.equal(api(seasons,"0",2060,false,true).age,26);
  assert.equal(api(seasons.map(row=>({...row,age:undefined})),"0",2010,false),null);
  assert.equal(api(seasons.map((row,index)=>({...row,age:row.age+(index===4?4:0)})),"0",2010,false),null);
  assert.equal(api(seasons.map((row,index)=>({...row,impact:index===5?.20:row.impact})),"0",2010,false),null);
  assert.equal(api(seasons.map((row,index)=>({...row,metric:index<3?"box-score":"PIE"})),"0",2010,false),null);
  const isolatedBounce=[.19,.18,.12,.17,.12,.11].map((impact,index)=>({
    year:2001+index,age:23+index,impact,minutes:1200,metric:"PIE"
  }));
  assert.equal(api(isolatedBounce,"0",2010,false).age,24);
  const shortCareer=[.19,.18,.12,.11].map((impact,index)=>({
    year:2001+index,age:23+index,impact,minutes:1200,metric:"PIE"
  }));
  assert.equal(api(shortCareer,"0",2010,false).age,24);
  assert.equal(api(shortCareer,"1",2010,false).age,24);
  assert.equal(api(shortCareer.map((row,index)=>({...row,impact:[.19,.18,.17,.16][index]})),"0",2010,false),null);
  assert.equal(api(shortCareer.map(row=>({...row,age:row.age+10})),"1",2010,false),null);
  const fiveSeasons=[...shortCareer,{year:2005,age:27,impact:.1,minutes:40,metric:"PIE"}];
  assert.equal(api(fiveSeasons,"0",2010,false).age,24);
  assert.equal(api([...fiveSeasons,{year:2009,age:31,impact:.1,minutes:40,metric:"PIE"}],"0",2010,false),null);
});

test("professional season API requests correct league and season and retries failures", async () => {
  const {handleProSeason} = await import("../pro-stats.js");
  const original = global.fetch, oldWarn = console.warn;
  const urls = [];
  try {
    console.warn = () => {};
    global.fetch = async url => {
      const request = new URL(url); urls.push(request);
      if (urls.length === 1) return new Response("",{status:503});
      return Response.json(dataset(leagueRows(250)));
    };
    const request = () => new Request("https://example.test/api/pro-season?gender=women&year=2022");
    assert.equal((await handleProSeason(request())).status,502);
    const result = await (await handleProSeason(request())).json();
    assert.equal(result.rows.length,20);
    assert.equal(urls[1].searchParams.get("LeagueID"),"10");
    assert.equal(urls[1].searchParams.get("Season"),"2022");
    assert.equal(urls[1].searchParams.get("MeasureType"),"Advanced");
    await handleProSeason(request());
    assert.equal(urls.length,2);
    assert.equal((await handleProSeason(new Request("https://example.test/api/pro-season?gender=men&year=1900"))).status,400);
  } finally { global.fetch = original; console.warn = oldWarn; }
});

test("older NBA seasons use era-relative box score impact when PIE is unavailable", async () => {
  const {professionalSeasonRows} = await import("../pro-stats.js");
  const headers=["PLAYER_ID","PLAYER_NAME","MIN","PTS","FGM","FGA","FTM","FTA","REB","AST","PF","OREB","DREB","STL","BLK","TOV"];
  const rowSet=Array.from({length:20},(_,i)=>[i+1,`Player ${i+1}`,1000,300+i*20,100,300,100,120,200,100,100,null,null,null,null,null]);
  const rows=professionalSeasonRows({resultSets:[{name:"LeagueDashPlayerStats",headers,rowSet}]},"men",1968);
  assert.equal(rows.length,20);
  assert.equal(rows[19].percentile,1);
  assert.throws(()=>professionalSeasonRows({resultSets:[{name:"LeagueDashPlayerStats",headers,rowSet}]},"men",1980),/Insufficient/);
});

test("peak averages best available seasons, excludes future classes and rejects ambiguous names", async () => {
  const calls = [];
  const seasons = {
    2023:[
      {id:"1",name:"Elite Latepick",percentile:.98},
      {id:"2",name:"Early Bust",percentile:.20},
      {id:"3",name:"Same Name",percentile:.8}
    ],
    2024:[
      {id:"1",name:"Elite Latepick",percentile:1},
      {id:"2",name:"Early Bust",percentile:.25},
      {id:"4",name:"Same Name",percentile:.9}
    ]
  };
  const context = vm.createContext({AbortSignal,console:{warn(){}},fetch:async url=>{
    const query=new URL(url,"https://example.test").searchParams;
    const year=Number(query.get("year")); calls.push(year);
    return Response.json({ok:true,gender:"men",year,rows:seasons[year]});
  }});
  const api=vm.runInContext(`${clientCode};({prepareProfessionalPotential,proPotentialStars})`,context);
  const players=[
    {fn:"Elite",ln:"Latepick",draftPick:55,proId:"1"},
    {fn:"Early",ln:"Bust",draftPick:1},
    {fn:"Same",ln:"Name",draftPick:8},
    {fn:"No",ln:"Stats",draftPick:9}
  ];
  await api.prepareProfessionalPotential(players,"0",2022,new Date("2024-11-01T00:00:00Z"));
  assert.equal(players[0].proPotential.stars,5);
  assert.equal(players[1].proPotential.stars,2.5);
  assert.equal(players[2].proPotential,undefined);
  assert.match(players[3].proPotentialStatus,/unavailable/);
  assert.equal(players[0].proPotential.partial,false);
  assert.deepEqual(calls.sort(),[2023,2024]);
  const future = [{fn:"Future",ln:"Player",projectedPick:1}];
  await api.prepareProfessionalPotential(future,"0",2025,new Date("2024-11-01T00:00:00Z"));
  assert.equal(calls.length,2);
  assert.equal(future[0].proPotential,undefined);
  assert.equal(api.proPotentialStars(.30),3);
  assert.equal(api.proPotentialStars(.75),4);
});

test("historical freshmen use matching professional potential and decline while rejecting wrong ages", async () => {
  const impacts=[.12,.18,.19,.175,.13,.12];
  const context=vm.createContext({AbortSignal,console:{warn(){}},fetch:async url=>{
    const year=Number(new URL(url,"https://example.test").searchParams.get("year"));
    const index=year-1996;
    const rows=index>=0 && index<impacts.length ? [
      {id:"1",name:"Example Player",age:19+index,minutes:1200,impact:impacts[index],percentile:.8},
      {id:"2",name:"Wrong Age",age:35+index,minutes:1200,impact:impacts[index],percentile:.8}
    ] : [];
    return Response.json({ok:true,gender:"men",year,metric:"PIE",rows});
  }});
  const prepare=vm.runInContext(`${clientCode};prepareProfessionalPotential`,context);
  const players=[{fn:"Example",ln:"Player"},{fn:"Wrong",ln:"Age"}];
  await prepare(players,"0",1995,new Date("2005-11-01T00:00:00Z"),true);
  assert.equal(players[0].historicalRegression.age,22);
  assert.equal(players[0].proPotential.stars,4);
  assert.equal(players[1].proPotential,undefined);
  assert.equal(players[1].historicalRegression,undefined);
  assert.match(players[1].proPotentialStatus,/identity could not be verified/);
});

test("freshman and draft professional peaks use the same potential standards", async () => {
  const context=vm.createContext({AbortSignal,console:{warn(){}},fetch:async url=>{
    const year=Number(new URL(url,"https://example.test").searchParams.get("year"));
    const rows=year>=2018 && year<=2023
      ? [{id:"1",name:"Elite Player",age:year-1996,minutes:1200,impact:.2,percentile:year===2020?.99:.98}]
      : [];
    return Response.json({ok:true,gender:"women",year,metric:"PIE",rows});
  }});
  const prepare=vm.runInContext(`${clientCode};prepareProfessionalPotential`,context);
  const freshman={fn:"Elite",ln:"Player"}, draft={fn:"Elite",ln:"Player",draftPick:1};
  const now=new Date("2023-11-01T00:00:00Z");
  await prepare([freshman],"1",2014,now,true);
  await prepare([draft],"1",2018,now,false);
  assert.equal(freshman.proPotential.stars,5);
  assert.equal(freshman.proPotential.stars,draft.proPotential.stars);
  assert.deepEqual(Array.from(freshman.proPotential.seasons),Array.from(draft.proPotential.seasons));
});

test("historical freshman preparation requests professional history with age verification", async () => {
  const {default:worker}=await import("../location-worker.js");
  const csv=fs.readFileSync(path.join(__dirname,"..","data/location-catalog.csv"),"utf8");
  const env={ASSETS:{fetch:async r=>new URL(r.url).pathname.endsWith(".csv")?new Response(csv):new Response(html)}};
  const page=await (await worker.fetch(new Request("https://example.test/"),env)).text();
  const script=page.match(/<script>\nwindow\.__HOOPLAND_LOCATION_RECORDS[\s\S]*?<\/script>/)[0].slice(8,-9);
  const calls=[];
  const c=vm.createContext({
    window:{},URL,URLSearchParams,console:{warn(){}},lastCompletedProSeason:()=>2025,
    prepareProfessionalPotential:async (...args)=>calls.push(args),
    document:{getElementById:id=>({value:id==="classType"?"freshman":"1995"})},
    fetch:async url=>{
      if(String(url).startsWith("/api/imported-roster"))return Response.json({ok:true,player:null});
      if(String(url).startsWith("/api/shared-attributes"))return Response.json({ok:true,ratings:[]});
      if(String(url).startsWith("/api/shared-appearance"))return Response.json({ok:true,appearances:[]});
      if(String(url).startsWith("/api/hometown"))return Response.json({});
      throw new Error("Unexpected request "+url);
    }
  });
  vm.runInContext(script,c);
  await c.window.__HOOPLAND_PREPARE_REAL_PLAYERS([{fn:"Example",ln:"Player"}],"1");
  assert.equal(calls.length,1);
  assert.equal(calls[0][1],"1");
  assert.equal(calls[0][2],1995);
  assert.equal(calls[0][4],true);
});

test("partial season failures remain visible and old classes never borrow late-career namesakes", async () => {
  let requests=0;
  const context=vm.createContext({AbortSignal,console:{warn(){}},fetch:async url=>{
    requests++;
    const year=Number(new URL(url,"https://example.test").searchParams.get("year"));
    if(year===2024)return new Response("",{status:503});
    return Response.json({ok:true,gender:"men",year,rows:year===2023?[{id:"1",name:"Sample Player",percentile:.9}]:[]});
  }});
  const prepare=vm.runInContext(`${clientCode};prepareProfessionalPotential`,context);
  const player={fn:"Sample",ln:"Player",draftPick:5};
  await prepare([player],"0",2022,new Date("2024-11-01T00:00:00Z"));
  assert.equal(player.proPotential.partial,true);
  assert.equal(player.proPotential.stars,4.5);
  const old={fn:"Sample",ln:"Player",draftPick:5};
  await prepare([old],"0",1970,new Date("2024-11-01T00:00:00Z"));
  assert.equal(requests,34);
  assert.match(old.proPotentialStatus,/unavailable/);
});

test("transformed class preparation obtains NBA season data through the worker", async () => {
  const {default:worker} = await import("../location-worker.js");
  const csv = fs.readFileSync(path.join(__dirname,"..","data/location-catalog.csv"),"utf8");
  const env = {ASSETS:{fetch:async r=>new URL(r.url).pathname.endsWith(".csv")?new Response(csv):new Response(html)}};
  const transformed = await (await worker.fetch(new Request("https://example.test/"),env)).text();
  const script=transformed.match(/<script>\nwindow\.__HOOPLAND_LOCATION_RECORDS[\s\S]*?<\/script>/)[0].slice(8,-9);
  const original=global.fetch;
  const players=[{fn:"Player",ln:"20",draftPick:50,proId:"20"}];
  try {
    global.fetch=async url=>{
      assert.equal(new URL(url).hostname,"stats.nba.com");
      return Response.json(dataset(leagueRows()));
    };
    const c=vm.createContext({
      window:{},URL,URLSearchParams,AbortSignal,console:{warn(){}},
      REAL_PLAYER_APPEARANCE_PROFILES:{},REAL_PLAYER_DESCRIPTIONS:{},
      normalizeAppearancePlayerName:name=>name.toLowerCase().replace(/[^a-z0-9]/g,""),
      parseLookDescription:()=>({}),
      document:{getElementById:id=>({value:id==="classType"?"draft":"2025"})},
      fetch:async url=>{
        const request=new URL(String(url),"https://example.test");
        if(request.pathname==="/api/pro-season")return worker.fetch(new Request(request),env);
        if(request.pathname==="/api/stats")return Response.json({ok:true,players:{}});
        if(request.pathname==="/api/hometown")return Response.json({headshots:[]});
        throw new Error("Unexpected request "+url);
      }
    });
    vm.runInContext(clientCode,c);
    c.prepareForTest=c.prepareProfessionalPotential;
    c.prepareProfessionalPotential=(people,gender,year)=>c.prepareForTest(people,gender,year,new Date("2026-11-01T00:00:00Z"));
    vm.runInContext(script,c);
    await c.window.__HOOPLAND_PREPARE_REAL_PLAYERS(players,"0");
    assert.equal(players[0].proPotential.stars,5);
    assert.equal(players[0].proPotential.metric,"PIE");
    assert.equal(players[0].proPotential.seasons[0],2026);
  } finally { global.fetch=original; }
});
