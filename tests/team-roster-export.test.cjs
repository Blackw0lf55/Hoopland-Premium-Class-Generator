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
  assert.deepEqual(result.teams[0].roster.map(p=>[p.id,p.tid,p.league]),[[91,12,1],[92,12,1]]);
  assert.equal(result.teams[0].frontOffice.staff[0].league,1);
  assert.equal(result.teams[0].startingLineup.length,0);
  assert.equal(result.teams[0].scoringOptions.length,0);
  assert.equal(result.teams[0].logoURL,"");
  assert.equal(result.teams[0].court.overlayURL,"");
  assert.equal(input.teams[0].roster[0].id,90);
  assert.equal(input.teams[0].logoURL,"https://example.test/logo");
  assert.equal(inputPlayer.id,1);
  assert.equal(make(sample(),[player()],0).teams[0].roster[0].league,0);
});

test("team export rejects unsupported templates and incomplete players",()=>{
  assert.throws(()=>make({teams:[]},[player()],1),/exactly one team/);
  assert.throws(()=>make(sample(),[],1),/Generate players/);
  assert.throws(()=>make(sample(),[player()],2),/valid league/);
  assert.throws(()=>make(sample(),[{fn:"Incomplete"}],1),/incomplete/);
});
