const {test}=require("node:test");
const assert=require("node:assert/strict");

test("ESPN team rosters use allowlisted leagues and reject mismatched team or season",async()=>{
  const {default:worker}=await import("../location-worker.js");
  const previous=global.fetch;
  const calls=[];
  global.fetch=async url=>{
    calls.push(String(url));
    if(String(url).includes("/roster")) return Response.json({
      team:{id:"12",displayName:"Example"},
      season:{year:2026},
      athletes:[{items:[{displayName:"Example Player",jersey:0,position:{abbreviation:"G"},displayHeight:"6' 2\"",displayWeight:"160 lbs"}]}]
    });
    return Response.json({sports:[{leagues:[{season:{year:2026},teams:[{team:{id:"12",displayName:"Example"}}]}]}]});
  };
  try {
    const get=query=>worker.fetch(new Request("https://example.test/api/espn-team-rosters?"+query),{});
    assert.equal((await get("league=../../invalid&year=2026")).status,400);
    assert.equal((await get("league=nba&year=2026&team=12/roster")).status,400);
    assert.deepEqual((await (await get("league=nba")).json()).years,[2026]);
    assert.equal((await get("league=nba&team=12")).status,400);
    assert.equal((await get("league=nba&year=2026&team=12")).status,200);
    assert.equal((await get("league=nbl&year=2026&team=12")).status,200);
    assert.equal((await get("league=nba-development&year=2026&team=12")).status,200);
    const data=await (await get("league=wnba&year=2026&team=12")).json();
    assert.deepEqual(data.players,[{name:"Example Player",jersey:"0",position:"G",grade:"",country:"",height:74,weight:160}]);
    assert.equal((await get("league=nba&year=2025&team=12")).status,404);
    assert.equal((await get("league=nba&year=2026&team=13")).status,404);
    assert.deepEqual((await (await get("league=mens-college-basketball&year=2026")).json()).teams,[{id:"12",name:"Example",city:"",shortName:"",aliases:["Example"]}]);
    assert.equal((await get("league=nba&year=1995")).status,404);
    assert.ok(calls.every(url=>url.startsWith("https://site.api.espn.com/apis/site/v2/sports/basketball/")));
    assert.equal((await worker.fetch(new Request("https://example.test/api/espn-team-rosters",{method:"POST"}),{})).status,405);
  } finally {global.fetch=previous;}
});

test("historical ESPN team lists require season verification",async()=>{
  const {handleEspnTeamRosters}=await import("../team-rosters.js");
  const previous=global.fetch;
  global.fetch=async url=>Response.json(String(url).includes("/scoreboard")
    ? {season:{year:2026}}
    : {sports:[{leagues:[{teams:[{team:{id:"12",displayName:"Example"}}]}]}]});
  try {
    const get=year=>handleEspnTeamRosters(new Request(`https://example.test/?league=nba&year=${year}`));
    assert.equal((await get(2025)).status,404);
    assert.equal((await get(2026)).status,200);
  } finally {global.fetch=previous;}
});

test("historical rosters use season-end age and exclude present-day experience",async()=>{
  const {handleEspnTeamRosters}=await import("../team-rosters.js");
  const previous=global.fetch;
  global.fetch=async()=>Response.json({season:{year:2018},athletes:[
    {id:"123",displayName:"Example Player",dateOfBirth:"1990-12-30T00:00Z",age:36,experience:{years:12,displayValue:"Senior"}},
    {id:"bad",displayName:"Missing Birthdate",age:36,experience:{years:12}},
    {displayName:"Invalid Birthdate",dateOfBirth:"1990-02-31",age:36}
  ]});
  const get=async league=>(await (await handleEspnTeamRosters(
    new Request(`https://example.test/?league=${league}&year=2018&team=12`))).json()).players;
  try {
    const nba=await get("nba"), wnba=await get("wnba");
    assert.equal(nba[0].espnId,"123");
    assert.equal(nba[0].age,27);
    assert.equal(nba[0].ageReference,"season-end estimate");
    assert.equal(wnba[0].age,28);
    assert.equal(nba[0].experienceYears,undefined);
    assert.equal(nba[0].grade,"");
    assert.equal(nba[1].age,undefined);
    assert.equal(nba[1].espnId,undefined);
    assert.equal(nba[2].age,undefined);
    global.fetch=async()=>Response.json({season:{year:1998},athletes:[
      {displayName:"NBL Player",dateOfBirth:"1970-09-01"}
    ]});
    const historical=await handleEspnTeamRosters(new Request("https://example.test/?league=nbl&year=1998&team=12"));
    assert.equal((await historical.json()).players[0].age,28);
  } finally {global.fetch=previous;}
});

test("ESPN current season falls back to scoreboard metadata when teams omit it",async()=>{
  const {handleEspnTeamRosters}=await import("../team-rosters.js");
  const previous=global.fetch, previousError=console.error;
  let scoreboard={leagues:[{season:{year:2026}}]};
  global.fetch=async url=>Response.json(String(url).includes("/scoreboard") ?
    scoreboard : {sports:[{leagues:[{teams:[]}]}]});
  console.error=()=>{};
  try {
    const get=()=>handleEspnTeamRosters(new Request("https://example.test/?league=nba"));
    assert.deepEqual((await (await get()).json()).years,[2026]);
    scoreboard={leagues:[]};
    assert.equal((await get()).status,502);
  } finally {global.fetch=previous;console.error=previousError;}
});

test("ESPN roster without team metadata loads only for the reported season",async()=>{
  const {handleEspnTeamRosters}=await import("../team-rosters.js");
  const previous=global.fetch;
  let data={season:{year:2027},athletes:[{displayName:"Example Player",jersey:"12"}]};
  let scoreboard={leagues:[{season:{year:2027}}]};
  global.fetch=async url=>Response.json(String(url).includes("/scoreboard")?scoreboard:data);
  const get=year=>handleEspnTeamRosters(new Request(`https://example.test/?league=nba&year=${year}&team=13`));
  try {
    const response=await get(2027);
    assert.equal(response.status,200);
    assert.equal((await response.json()).players[0].name,"Example Player");
    const wrongYear=await get(2026);
    assert.equal(wrongYear.status,404);
    assert.match((await wrongYear.json()).error,/2027.*2026/);
    data={athletes:[{displayName:"Example Player"}]};
    const currentYear=await get(2027);
    assert.equal(currentYear.status,200);
    assert.equal((await currentYear.json()).seasonUnverified,true);
    assert.equal((await get(2026)).status,404);
    scoreboard={leagues:[]};
    assert.equal((await get(2027)).status,404);
    data={team:{id:"14"},season:{year:2027},athletes:[{displayName:"Example Player"}]};
    assert.equal((await get(2027)).status,404);
  } finally {global.fetch=previous;}
});

test("ESPN failures are reported rather than returned as rosters",async()=>{
  const {handleEspnTeamRosters}=await import("../team-rosters.js");
  const previousFetch=global.fetch, previousError=console.error;
  global.fetch=async()=>new Response("unavailable",{status:503});
  console.error=()=>{};
  try {
    const response=await handleEspnTeamRosters(new Request("https://example.test/?league=wnba&year=2026&team=1"));
    assert.equal(response.status,502);
    assert.match((await response.json()).error,/could not be loaded/);
  } finally {global.fetch=previousFetch;console.error=previousError;}
});

test("ESPN reports a head coach only when their role is explicit and unambiguous",async()=>{
  const {handleEspnTeamRosters}=await import("../team-rosters.js");
  const previous=global.fetch;
  let coach=[{displayName:"Example Coach",position:{displayName:"Head Coach"}},
    {displayName:"Assistant Coach",position:{displayName:"Assistant Coach"}}];
  global.fetch=async()=>Response.json({season:{year:2026},athletes:[{displayName:"Example Player"}],coach});
  const get=async()=>(await handleEspnTeamRosters(new Request("https://example.test/?league=wnba&year=2026&team=1"))).json();
  try {
    assert.equal((await get()).headCoach,"Example Coach");
    coach=[{displayName:"Unknown Coach"}];
    assert.equal((await get()).headCoach,undefined);
    coach=[{displayName:"First Coach",headCoach:true},{displayName:"Second Coach",headCoach:true}];
    assert.equal((await get()).headCoach,undefined);
  } finally {global.fetch=previous;}
});
