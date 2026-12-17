const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");

const script=fs.readFileSync(path.join(__dirname,"..","team-roster-export.js"),"utf8");
const window={};
vm.runInNewContext(script,{window,structuredClone});
const make=window.HLTeamRosterExport.makeTeamFile;
const sample=()=>({teams:[{
  id:12,name:"Example",logoURL:"https://example.test/logo",logoSize:256,
  court:{overlayURL:"https://example.test/court",logoSize:128},
  frontOffice:{staff:[{id:80,tid:12,league:0}]},
  roster:[{id:90}],startingLineup:[90],scoringOptions:[90]
}]});
const player=()=>({id:1,tid:0,league:1,fn:"Example",ln:"Player",appearance:{hair:"0001"},attributes:{LAY:[2,4]}});

test("team export replaces players without mutating its template or reusing IDs",()=>{
  const input=sample(), inputPlayer=player();
  const result=make(input,[inputPlayer,player()],1);
  assert.deepEqual(result.roster.map(p=>[p.id,p.tid,p.league]),[[91,12,1],[92,12,1]]);
  assert.equal(result.frontOffice.staff[0].league,1);
  assert.equal(result.startingLineup.length,0);
  assert.equal(result.scoringOptions.length,0);
  assert.equal(result.logoURL,"");
  assert.equal(result.court.overlayURL,"");
  assert.equal(input.teams[0].roster[0].id,90);
  assert.equal(input.teams[0].logoURL,"https://example.test/logo");
  assert.equal(inputPlayer.id,1);
  assert.equal(make(sample(),[player()],0).roster[0].league,0);
});

test("team export rejects unsupported templates and incomplete players",()=>{
  assert.throws(()=>make({teams:[]},[player()],1),/exactly one team/);
  assert.throws(()=>make(sample(),[],1),/Generate 1–13 players/);
  assert.throws(()=>make(sample(),Array.from({length:14},player),1),/1–13/);
  assert.throws(()=>make(sample(),[player()],2),/valid league/);
  assert.throws(()=>make(sample(),[{fn:"Incomplete"}],1),/incomplete/);
});

test("the built-in template exports a complete team without an uploaded file",()=>{
  const template=JSON.parse(fs.readFileSync(path.join(__dirname,"..","data","team-template.json"),"utf8"));
  const coach=window.HLTeamRosterExport.makeCoachProfile("defense","Example","Coach",()=>0.5);
  const details={name:"Example Team",shortName:"EXM",city:"City",location:{x:1,y:2},coach};
  const team=make(template,Array.from({length:13},player),1,details);
  assert.equal(Object.hasOwn(team,"teams"),false);
  assert.equal(Object.hasOwn(team,"quickDefense"),false);
  assert.equal(team.roster.length,13);
  assert.equal(team.frontOffice.staff.find(person=>person.pos===1).fn,"Example");
  assert.ok(team.roster.every(person=>person.league===1 && person.tid===team.id));
  assert.equal(new Set([...team.roster,...team.frontOffice.staff].map(person=>person.id)).size,17);
  assert.equal(template.teams[0].roster.length,0);
});

test("team export omits the class-only tendency trend without changing the player",()=>{
  const input=player();
  input.tendencyTrend=[];
  const output=make(sample(),[input],0);
  assert.equal(Object.hasOwn(output.roster[0],"tendencyTrend"),false);
  assert.deepEqual(input.tendencyTrend,[]);
});

test("fictional team export applies name, short name and selected coordinates",()=>{
  const input=sample();
  const details={name:" Rockets ",shortName:"ROC",city:"Houston",location:{x:2976,y:-9537}};
  const team=make(input,[player()],0,details);
  assert.equal(team.name,"Rockets");
  assert.equal(team.shortName,"ROC");
  assert.equal(team.city,"Houston");
  assert.equal(team.location.x,2976);
  assert.equal(team.location.y,-9537);
  assert.equal(input.teams[0].name,"Example");
  assert.throws(()=>make(input,[player()],0,{...details,shortName:"no"}),/valid team name/);
});

test("fictional coach profile follows the selected identity and valid tendencies",()=>{
  const profile=window.HLTeamRosterExport.makeCoachProfile;
  for (const [identity,arc,focus] of [["balanced",0,0],["inside",1,1],["midrange",2,2],["outside",3,3],["defense",4,0]]) {
    const coach=profile(identity,"Alex","Smith",()=>0.5);
    assert.equal(coach.arc,arc);
    assert.equal(coach.tendencies.offFocus,focus);
    assert.notEqual(coach.pri,coach.sec);
    assert.ok(coach.pot<=10);
    assert.ok(coach.age>=35 && coach.age<=60);
    for (const [actual,potential] of Object.values(coach.attributes)) {
      assert.ok(actual>=2 && potential>=actual && potential<=20);
    }
    const input=sample();
    input.teams[0].frontOffice.staff[0].pos=1;
    Object.assign(input.teams[0].frontOffice.staff[0],{yrs:18,awards:[{name:"Champion"}],
      career:{season:{W:100},teamHistory:[{tid:99}]},retiring:true,yearRetired:2026});
    const details={name:"Team",shortName:"ABC",city:"City",location:{x:1,y:2},coach};
    const result=make(input,[player()],0,details);
    assert.equal(result.frontOffice.staff[0].arc,arc);
    assert.equal(result.frontOffice.staff[0].fn,"Alex");
    assert.equal(result.frontOffice.staff[0].yrs,0);
    assert.equal(result.frontOffice.staff[0].career.season.W,0);
    assert.equal(result.frontOffice.staff[0].career.teamHistory.length,0);
    assert.equal(result.frontOffice.staff[0].awards.length,0);
    assert.equal(result.frontOffice.staff[0].retiring,false);
    assert.equal(result.frontOffice.staff[0].yearRetired,0);
    assert.equal(input.teams[0].frontOffice.staff[0].career.season.W,100);
    assert.equal(input.teams[0].frontOffice.staff[0].fn,undefined);
  }
  assert.equal(profile("random","Alex","Smith",()=>0.99).arc,4);
  assert.equal(profile("balanced","Alex","Smith",()=>0).age,35);
  assert.equal(profile("balanced","Alex","Smith",()=>0.99999).age,60);
  assert.throws(()=>profile("unknown","Alex","Smith"),/valid team identity/);
});

test("real coach name replaces only the template head coach name",()=>{
  const input=sample();
  input.teams[0].frontOffice.staff[0].pos=1;
  input.teams[0].frontOffice.staff[0].arc=3;
  input.teams[0].frontOffice.staff.push({id:81,pos:2,age:72});
  const output=make(input,[player()],0,undefined,"Alex Coach Jr.",40);
  assert.equal(output.frontOffice.staff[0].fn,"Alex");
  assert.equal(output.frontOffice.staff[0].ln,"Coach Jr.");
  assert.equal(output.frontOffice.staff[0].arc,3);
  assert.equal(output.frontOffice.staff[0].age,40);
  assert.ok(output.frontOffice.staff[1].age>=35 && output.frontOffice.staff[1].age<=60);
  assert.equal(input.teams[0].frontOffice.staff[1].age,72);
  assert.throws(()=>make(input,[player()],0,undefined,"Alex Coach",61),/head coach/);
  assert.throws(()=>make(sample(),[player()],0,undefined,"Alex Coach"),/head coach/);
});
