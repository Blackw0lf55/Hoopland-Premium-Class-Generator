const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const section = (start, end) => html.slice(html.indexOf(start), html.indexOf(end));
const context = vm.createContext({});
const api = vm.runInContext(`
  ${section("const ATTRS = ", "const POS = ")}
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  let rng = Math.random;
  const randomInteger = (min, max) => min + Math.floor(rng() * (max - min + 1));
  const inputs = {};
  const document = { getElementById: id => inputs[id] || {dataset:{}} };
  let bounds = {};
  const pick = items => items[Math.floor(rng() * items.length)];
  const weightedPick = items => {let value=rng()*items.reduce((sum,item)=>sum+item[1],0);
    for(const [item,weight] of items){value-=weight;if(value<0)return item}return items[0][0]};
  function attributeBounds(code, type) { return bounds[code + type] || [2, 20]; }
  ${section("function fictionalCountryRatingAdjustment(", "const APPEARANCE_PALETTES")}
  ${section("function budgetForStars(", "function starText(")}
  ${section("function allocatePoints(", "const TIER_TARGETS = ")}
  ${section("const TIER_RULES = ", "function shuffle(")}
  ${section("function randomHalfStar(", "function generateRegressionAge(")}
  ${section("function validSharedRating(", "function makePlayer(")}
  ({ budgetForStars, starsForBudget, overallFillPercent, currentBudgetForStars, minimumPotentialStars, refreshPlayerRatingTotals, qualityForTier, ratingStatsProfile,
     makeAttributeRatings, isReportedWomanDunker, archetypeWeights, ARCHETYPES,
     validSharedRating, playerCurrentMinimum, applySharedRatings, applyEraRules, eraRestrictions, draftOverallCap, currentPositionCap,
     modernDraftQuality, makeModernDraftRatings, fictionalCountryRatingAdjustment,
     setRng(value) { rng = value; },
     setBounds(value) { bounds = value; },
     setDunkEdited(edited) {
       for (const [code] of ATTRS) for (const suffix of ["cmax","pmax"])
         inputs[code+suffix] = {dataset:{userModified:edited?"true":""}};
     },
     setModified(ids) {
       for (const id of Object.keys(inputs)) delete inputs[id];
       for (const id of ids) inputs[id]={dataset:{userModified:"true"}};
     },
     attributeBounds })
`, context);

const codes = ["LAY", "DNK", "INS", "MID", "TPT", "FTS", "DRB", "PAS", "ORE", "DRE", "STL", "BLK"];
const sum = (attrs, side) => codes.reduce((total, code) => total + attrs[code][side] - 2, 0);
const weights = codes.map(() => 1);
const quality = (potentialStars, currentStars = 5) => ({ potentialStars, currentStars });

test("positional current minimums apply across draft and freshman generation", () => {
  const expected=[
    {LAY:[4,3],DRB:[5,4],PAS:[4,3],STL:[3,2.5]},
    {LAY:[4,3],DRB:[4,3],PAS:[3,2.5],STL:[3,2.5]},
    {LAY:[4,3],DRB:[4,3],PAS:[3,2.5],STL:[3,2.5]},
    {LAY:[3.5,3],INS:[3,2.5],DRB:[3,2.5],PAS:[3,2.5],DRE:[3,2.5],STL:[2.5,2]},
    {LAY:[3.5,3],INS:[3,2.5],DRB:[3,2.5],PAS:[3,2.5],DRE:[3,2.5],STL:[2.5,2]},
    {LAY:[3,2.5],INS:[3.5,3],ORE:[3,2.5],DRE:[3.5,3],BLK:[2.5,2]},
    {LAY:[3,2.5],INS:[3.5,3],ORE:[3,2.5],DRE:[3.5,3],BLK:[2.5,2]},
    {LAY:[3,2.5],INS:[4,3],ORE:[3.5,2.5],DRE:[4,3],BLK:[3,2.5]},
    {LAY:[3,2.5],INS:[4,3],ORE:[3.5,2.5],DRE:[4,3],BLK:[3,2.5]}
  ];
  api.setRng(()=>0.4);
  for(let pos=0;pos<9;pos++) for(const gender of ["0","1"]) for(const classType of ["draft","freshman"]) {
    const result=api.makeAttributeRatings(pos,gender,null,quality(2.5,2.5),weights,"",null,{},classType);
    for(const code of codes) {
      const minimum=code==="DNK" && gender==="1" ? 1 : (expected[pos][code]?.[classType==="freshman"?1:0] ?? 2);
      assert.equal(api.playerCurrentMinimum({pos,gender,classType},code),minimum*2,`${pos} ${classType} ${code}`);
      assert.ok(result.attributes[code][0]>=minimum*2,`${pos} ${classType} ${gender} ${code}`);
    }
    if(classType==="draft"){
      const style=api.archetypeWeights(pos,null,quality(4),gender,false,false,true);
      const modern=api.makeModernDraftRatings(pos,{draftPick:20},style,null,gender);
      for(const code of codes) assert.ok(modern.attributes[code][0]>=api.playerCurrentMinimum({pos,gender,classType},code));
    }
  }
  assert.equal(api.playerCurrentMinimum({pos:0,gender:"0",classType:"freshman",eraRestrictions:{noDunk:true}},"DNK"),2);
  assert.equal(api.playerCurrentMinimum({pos:0,gender:"0",classType:"draft",eraRestrictions:{noThree:true}},"TPT"),2);
  api.setRng(Math.random);
});

test("potential caps and overall use the requested point scale", () => {
  for (const [stars, cap] of [[2,60], [2.5,74], [3,88], [3.5,102], [4,116], [4.5,130], [5,144]]) {
    assert.equal(api.budgetForStars(stars), cap);
    assert.equal(api.minimumPotentialStars(cap), stars);
    if (stars < 5) assert.equal(api.minimumPotentialStars(cap + 1), stars + 0.5);
  }
  for (let halfStars=1;halfStars<=10;halfStars++) {
    const threshold = Math.ceil(144 * halfStars / 10);
    assert.equal(api.currentBudgetForStars(halfStars/2),threshold);
    assert.ok(api.starsForBudget(threshold)>=halfStars/2);
    assert.ok(api.starsForBudget(threshold-1)<halfStars/2);
  }
  assert.equal(api.starsForBudget(53), 53*5/144);
  assert.equal(api.overallFillPercent(82),57);
  assert.equal(api.overallFillPercent(145),100);
  assert.equal(api.minimumPotentialStars(145),5);
});

test("custom attribute maximums override position caps and minimums raise both ratings", () => {
  api.setBounds({DRBc:[2,14],DRBp:[2,20]});
  api.setDunkEdited(true);
  assert.equal(api.currentPositionCap(8,"DRB",""),14);
  assert.deepEqual(Array.from(api.attributeBounds("DRB","c")),[2,14]);
  const weights=codes.map(code=>code==="DRB"?10000:1);
  const result=api.makeAttributeRatings(8,"0",null,quality(5,5),weights,"");
  assert.ok(result.attributes.DRB[0]>8);
  assert.ok(result.attributes.DRB[1]>10);
  const modern=api.makeModernDraftRatings(8,{draftPick:1},
    {arc:"Post Scorer",weights},null,"0");
  assert.ok(modern.attributes.DRB[0]>8);
  assert.ok(modern.attributes.DRB[1]>10);

  api.setBounds({DRBc:[12,14],DRBp:[12,20]});
  const raised=api.makeAttributeRatings(8,"0",null,quality(5,5),weights,"");
  assert.ok(raised.attributes.DRB[0]>=12);
  assert.ok(raised.attributes.DRB[1]>=12);
  api.setBounds({});
  api.setDunkEdited(false);
});

test("custom limits override conflicting position floors and overall budgets", () => {
  try {
    api.setRng(()=>0.5);
    api.setModified(["DRBcmin"]);
    api.setBounds({DRBc:[4,20]});
    assert.equal(api.playerCurrentMinimum({pos:0,gender:"0",classType:"draft"},"DRB"),4);
    api.setModified(["DRBcmax"]);
    api.setBounds({DRBc:[2,6]});
    for (const type of ["draft","freshman"]) {
      const generated=api.makeAttributeRatings(0,"0",null,quality(3),weights,"",null,{},type);
      assert.ok(generated.attributes.DRB[0]<=6);
    }
    const modern=api.makeModernDraftRatings(0,{draftPick:20},{arc:"Floor General",weights},null,"0");
    assert.ok(modern.attributes.DRB[0]<=6);
    api.setModified(codes.map(code=>code+"cmin"));
    api.setBounds(Object.fromEntries(codes.flatMap(code=>[[code+"c",[15,20]],[code+"p",[15,20]]])));
    for (const type of ["draft","freshman"]) {
      const generated=api.makeAttributeRatings(0,"0",null,quality(2.5),weights,"",null,{},type);
      assert.ok(codes.every(code=>generated.attributes[code][0]>=15 && generated.attributes[code][1]>=15));
      assert.ok(generated.currentBudget>122 && generated.potentialBudget>144);
    }
    const raised=api.makeModernDraftRatings(0,{draftPick:50},{arc:"Floor General",weights},null,"0");
    assert.ok(codes.every(code=>raised.attributes[code][0]>=15 && raised.attributes[code][1]>=15));
    api.setModified(codes.flatMap(code=>[code+"cmax",code+"pmax"]));
    api.setBounds(Object.fromEntries(codes.flatMap(code=>[[code+"c",[2,4]],[code+"p",[2,4]]])));
    for (const type of ["draft","freshman"]) {
      const lowered=api.makeAttributeRatings(0,"0",null,quality(5),weights,"",null,{},type);
      assert.ok(codes.every(code=>lowered.attributes[code][0]<=4 && lowered.attributes[code][1]<=4));
      assert.ok(lowered.currentBudget<53);
    }
    const lowered=api.makeModernDraftRatings(0,{draftPick:1},{arc:"Floor General",weights},null,"0");
    assert.ok(codes.every(code=>lowered.attributes[code][0]<=4 && lowered.attributes[code][1]<=4));
    assert.ok(lowered.overallFloor<53);
  } finally {api.setBounds({});api.setModified([]);api.setRng(Math.random);}
});

test("custom settings override GOAT and historical automatic limits without changing five-star status", () => {
  try {
    api.setRng(()=>0.5);
    api.setModified(["DRBcmax","DRBpmax","TPTcmin"]);
    api.setBounds({DRBc:[2,6],DRBp:[2,6],TPTc:[6,20],TPTp:[6,20]});
    const era=api.eraRestrictions("draft","0",1960);
    assert.equal(era.noThree,false);
    const goat=api.makeAttributeRatings(0,"0",null,quality(5),weights,"GOAT",null,era,"draft");
    assert.ok(goat.attributes.DRB[0]<=6 && goat.attributes.DRB[1]<=6);
    assert.ok(goat.attributes.TPT[0]>=6);
    assert.ok(goat.potentialBudget>=131);
    const modern=api.makeModernDraftRatings(0,{draftPick:1},{arc:"GOAT",weights},null,"0");
    assert.ok(modern.attributes.DRB[0]<=6 && modern.attributes.DRB[1]<=6);
    assert.ok(modern.potentialBudget>=131);
  } finally {api.setBounds({});api.setModified([]);api.setRng(Math.random);}
});

test("fictional country rating adjustments average five points below the US with positive exceptions", () => {
  let total=0,positive=0;
  for(let i=0;i<1600;i++){
    api.setRng(()=>(i+0.5)/1600);
    const adjustment=api.fictionalCountryRatingAdjustment("JP");
    total+=adjustment;
    if(adjustment>0)positive++;
    assert.equal(api.fictionalCountryRatingAdjustment("US"),0);
  }
  assert.equal(total/1600,-5);
  assert.ok(positive>0);
  api.setRng(()=>0.5);
  const base=api.makeAttributeRatings(0,"0",null,quality(4.5,3),weights);
  const lower=api.makeAttributeRatings(0,"0",null,quality(4.5,3),weights,"",null,{},"freshman",115,-5);
  assert.equal(base.currentBudget-lower.currentBudget,5);
  assert.ok(codes.every(code=>lower.attributes[code][0]<=lower.attributes[code][1]));
  api.setRng(Math.random);
});

test("edited ratings recalculate actual stars and potential tiers independently", () => {
  const attributes = Object.fromEntries(codes.map(code=>[code,[2,2]]));
  const player = {attributes};
  const setPoints = (side, points) => {
    for (const code of codes) {
      const added=Math.min(points,18);
      attributes[code][side]=2+added;
      points-=added;
    }
    assert.equal(points,0);
  };
  setPoints(0,29);
  for (const [points,stars] of [[60,2],[61,2.5],[74,2.5],[75,3],[130,4.5],[131,5],[144,5]]) {
    setPoints(1,points);
    api.refreshPlayerRatingTotals(player);
    assert.equal(player.currentStars,29*5/144);
    assert.equal(player.potentialStars,stars);
    assert.equal(player.pot,stars*2);
  }
});

test("attribute editor updates star tiers and enforces the non-GOAT cap", () => {
  class Element {
    constructor(){this.children=[];this.handlers={};this.value="";this.textContent="";}
    replaceChildren(){this.children=[];}
    appendChild(child){this.children.push(child);}
    setAttribute(){}
    addEventListener(type,handler){this.handlers[type]=handler;}
  }
  const elements=Object.fromEntries(["hlPvRatings","hlPvRatingSummary","hlPvRatingError","hlPvArchetype"]
    .map(id=>[id,new Element()]));
  const attributes=Object.fromEntries(codes.map((code,index)=>[code,[2,index<7?20:index===7?6:2]]));
  attributes.LAY[0]=8;
  attributes.PAS[0]=6;
  const player={attributes,gender:"0",pos:2,arc:"Floor General",physical:{SPD:14,STR:12,STA:12}};
  api.refreshPlayerRatingTotals(player);
  assert.equal(player.potentialPoints,130);
  const source=section("  function showRatings(player){", '  $("hlPvArchetype").addEventListener');
  const context=vm.createContext({
    ATTRS:codes.map(code=>[code,code]),ARCHETYPES:api.ARCHETYPES,
    document:{createElement:()=>new Element(),getElementById:()=>null},$:id=>elements[id],generated:[player],idx:0,
    window:{hlRefreshPreviewList(){}},starText:stars=>stars+"★",
    validSharedRating:api.validSharedRating,refreshPlayerRatingTotals:api.refreshPlayerRatingTotals,
    minimumPotentialStars:api.minimumPotentialStars,currentPositionCap:api.currentPositionCap,
    playerCurrentMinimum:api.playerCurrentMinimum
  });
  const show=vm.runInContext(source+"\nshowRatings",context);
  show(player);
  assert.ok(!elements.hlPvArchetype.children.some(option=>option.value==="GOAT"));
  const change=(row,side,value)=>{
    const input=elements.hlPvRatings.children[row].children[side+1];
    input.value=String(value);
    input.handlers.change();
  };
  change(7,1,3.5);
  assert.equal(player.potentialPoints,131);
  assert.equal(player.potentialStars,5);
  assert.equal(player.pot,10);
  change(0,0,7);
  assert.equal(player.currentPoints,16);
  assert.equal(player.currentStars,16*5/144);
  change(0,0,7.5);
  assert.match(elements.hlPvRatingError.textContent,/position or gender limit/);
  for (const code of codes) player.attributes[code]=[2,14];
  player.attributes.LAY[0]=8;
  api.refreshPlayerRatingTotals(player);
  show(player);
  change(0,1,7.5);
  assert.equal(player.potentialPoints,144);
  assert.match(elements.hlPvRatingError.textContent,/144 points/);
  player.arc="GOAT";
  show(player);
  assert.ok(elements.hlPvArchetype.children.some(option=>option.value==="GOAT"));
  assert.equal(elements.hlPvArchetype.value,"GOAT");
  change(0,1,7.5);
  assert.equal(player.potentialPoints,145);
  assert.equal(player.pot,10);
  player.arc="Floor General";
  player.draftOverallCap=115;
  for (const [index,code] of codes.entries()) {
    player.attributes[code]=[index===11?7:12,20];
  }
  api.refreshPlayerRatingTotals(player);
  assert.equal(player.currentPoints,115);
  show(player);
  change(11,0,4);
  assert.equal(player.currentPoints,115);
  assert.match(elements.hlPvRatingError.textContent,/cannot exceed 80%/);
  player.draftOverallFloor=60;
  for (const [index,code] of codes.entries()) {
    player.attributes[code]=index<5?[14,20]:[2,20];
  }
  api.refreshPlayerRatingTotals(player);
  show(player);
  change(0,0,6.5);
  assert.equal(player.currentPoints,60);
  assert.match(elements.hlPvRatingError.textContent,/cannot fall below 42%/);
  player.classType="freshman";player.draftOverallFloor=36;player.draftOverallCap=93;
  for (const code of codes) player.attributes[code]=[8,14];
  api.refreshPlayerRatingTotals(player);
  show(player);
  assert.equal(elements.hlPvRatings.children[0].children[1].min,"3");
  assert.equal(elements.hlPvRatings.children[0].children[1].max,"5.5");
  change(0,0,1.5);
  assert.equal(player.attributes.LAY[0],8);
  change(0,0,6);
  assert.equal(player.attributes.LAY[0],8);
  player.arc="GOAT";
  show(player);
  assert.equal(elements.hlPvRatings.children[0].children[1].max,"6");
  change(0,0,6);
  assert.equal(player.attributes.LAY[0],12);
});

test("rookie references influence ratings without violating caps or losing position differences", () => {
  const ref = vm.runInNewContext(
    fs.readFileSync(path.join(__dirname,"..","data/roster-reference.js"),"utf8") + "\nwindow.HOOPLAND_ROSTER_REFERENCE",
    {window:{}}
  );
  for (const [gender,key] of [["0","nba"],["1","wnba"],["1","ncaaw"]]) {
    let guardDribble=0,bigDribble=0,guardBlock=0,bigBlock=0;
    for (let i=0;i<100;i++) {
      const guard=api.makeAttributeRatings(1,gender,null,quality(3.5,3),weights,"",ref.calibration[key][0]);
      const big=api.makeAttributeRatings(7,gender,null,quality(3.5,3),weights,"",ref.calibration[key][2]);
      guardDribble+=guard.attributes.DRB[0]; bigDribble+=big.attributes.DRB[0];
      guardBlock+=guard.attributes.BLK[0]; bigBlock+=big.attributes.BLK[0];
      assert.ok(guard.attributes.DRB[1]-guard.attributes.DRB[0]>=Math.round(ref.calibration[key][0].dribbleGrowth));
      assert.ok(big.attributes.DRB[1]-big.attributes.DRB[0]>=Math.round(ref.calibration[key][2].dribbleGrowth));
      for (const result of [guard,big]) {
        assert.equal(sum(result.attributes,0),result.currentBudget);
        assert.equal(sum(result.attributes,1),result.potentialBudget);
        for(const code of codes) assert.ok(result.attributes[code][0]<=result.attributes[code][1]);
      }
    }
    assert.ok(guardDribble > bigDribble + 200, key);
    assert.ok(bigBlock > guardBlock + 200, key);
    assert.ok(bigDribble / 100 > 3.5, key);
  }
});

test("all positions and tiers honor budgets, growth, and women’s dunk default", () => {
  const caps = [20,18,16,14,12,10,10,10,10];
  for (const gender of ["0", "1"]) for (let position = 0; position < 9; position++) {
    for (const stars of [2, 2.5, 3, 3.5, 4, 4.5, 5]) {
      for (let i = 0; i < 10; i++) {
        const result = api.makeAttributeRatings(position, gender, null, quality(stars), weights);
        assert.equal(sum(result.attributes, 0), result.currentBudget);
        assert.equal(sum(result.attributes, 1), result.potentialBudget);
        assert.equal(result.potentialBudget, api.budgetForStars(stars));
        assert.ok(result.currentBudget <= result.potentialBudget);
        assert.ok(result.currentBudget >= 36 && result.currentBudget <= 93);
        assert.ok(result.attributes.DRB[1] <= caps[position]);
        assert.ok(result.attributes.DRB[1] >= result.attributes.DRB[0]);
        for (const code of codes) {
          const [current, potential] = result.attributes[code];
          assert.ok(current >= 2 && current <= potential && potential <= 20, code);
          assert.ok(current <= api.currentPositionCap(position,code,""),code);
        }
        if (gender === "1") assert.deepEqual(Array.from(result.attributes.DNK), [2, 2]);
        else {
          assert.ok(result.attributes.LAY[1] >= 10);
          assert.ok(result.attributes.DNK[1] >= 8);
        }
      }
    }
  }
});

test("both class types enforce the approved current caps across positions and eras", () => {
  const maxima = [
    [7,6,6,7,7,7,7,7,5,6,7,5], [7,7,6,7,7,7,7,7,5,6,7,5],
    [7,7,7,7,7,7,7,6,6,7,7,5], [7,7,7,7,7,7,6,6,6,7,7,6],
    [7,7,7,7,7,7,5,6,7,7,7,7], [7,7,7,7,7,7,4,6,7,7,6,7],
    [7,7,7,7,6,7,4,6,7,7,6,7], [7,7,7,6,6,7,4,5,7,7,6,7],
    [7,7,7,6,5,7,4,5,7,7,5,7]
  ];
  const source={bart:{attrs:Object.fromEntries(codes.map(code=>[code,20])),g:30,mpg:30,shotZones:true}};
  for (const type of ["draft","freshman"]) for (const gender of ["0","1"])
    for (let position=0;position<9;position++) for (const stars of (type==="draft"?[2.5,3,4,5]:[2,2.5,3,4,5]))
      for (const era of [{},{noThree:true},{noThree:true,noDunk:true}])
        for (const player of [null,source]) {
          const result=api.makeAttributeRatings(position,gender,player,quality(stars),weights,"",null,era,type);
          assert.ok(result.currentBudget >= (type==="freshman"?36:60) &&
            result.currentBudget <= (type==="freshman"?93:115),`${type} ${gender} ${position}`);
          codes.forEach((code,index)=>{
            const [current,potential]=result.attributes[code];
            assert.ok(current<=Math.min(maxima[position][index]*2,type==="freshman"?11:20),`${position} ${code}`);
            if(type==="freshman" && !(code==="DNK"&&(gender==="1"||era.noDunk)) && !(code==="TPT"&&era.noThree)) assert.ok(current>=4);
            assert.ok(current<=potential);
          });
          if (era.noThree) assert.deepEqual(Array.from(result.attributes.TPT),[2,2]);
          if (era.noDunk || gender==="1") assert.deepEqual(Array.from(result.attributes.DNK),[2,2]);
        }
  for (const type of ["draft","freshman"]) for (const gender of ["0","1"])
    for (let position=0;position<9;position++) {
      api.setRng(()=>0.99999);
      const result=api.makeAttributeRatings(position,gender,null,quality(5,5),weights,"GOAT",null,{},type);
      assert.ok(type==="freshman" ? result.currentBudget>=92 && result.currentBudget<=93 : result.currentBudget>=118 && result.currentBudget<=122);
      assert.ok(codes.every(code=>result.attributes[code][0]<=(type==="freshman"?12:16)));
    }
  api.setRng(Math.random);
});

test("archetypes define position-appropriate priorities and real statistics select a fitting style", () => {
  assert.equal(api.ARCHETYPES.length,13);
  assert.ok(api.ARCHETYPES.every(style=>style.pri>=1&&style.pri<=11&&style.sec>=1&&style.sec<=11));
  for(let i=0;i<300;i++){const w=api.archetypeWeights(6,null,quality(3),"1");assert.ok(![3].includes(w.pri)&&![3].includes(w.sec)&&w.arc!=="Rim Runner");}
  const stats = {attrs:{TPT:20,FTS:20,PAS:4,ORE:3,DRE:4,STL:4,BLK:3},g:30,mpg:30};
  assert.equal(api.archetypeWeights(2,{bart:stats},quality(4)).arc,"Sharpshooter");
  const floor = api.archetypeWeights(0,{arc:"Floor General"},quality(3));
  assert.ok(floor.weights[codes.indexOf("PAS")] > floor.weights[codes.indexOf("BLK")]);
  assert.equal(api.archetypeWeights(6,{arc:"Playmaking Big"},quality(3)).arc,"Playmaking Big");
  assert.throws(()=>api.archetypeWeights(0,{arc:"GOAT"},quality(3)),/5-star/);
});

test("shared archetypes respect position, gender and historical rules", () => {
  const makePlayer=(gender="0",pos=2)=>({
    gender,pos,arc:"Floor General",pri:6,sec:5,potentialStars:5,
    attributes:Object.fromEntries(codes.map(code=>[code,[10,14]])),
    physical:{SPD:14,STR:12,STA:12},appearanceWarnings:[],tendencies:{},skills:[]
  });
  const modern=makePlayer();
  api.applySharedRatings(modern,[{arc:"Sharpshooter"}]);
  assert.equal(modern.arc,"Sharpshooter");
  assert.equal(modern.pri,9);
  assert.equal(modern.sec,1);
  const past=makePlayer();
  api.applyEraRules(past,"draft","0",1965);
  api.applySharedRatings(past,[{arc:"Sharpshooter",TPT:[12,16]}]);
  assert.equal(past.arc,"Floor General");
  assert.deepEqual(Array.from(past.attributes.TPT),[2,2]);
  assert.match(past.appearanceWarnings[0],/not applied/);
  const women=makePlayer("1",6);
  api.applySharedRatings(women,[{arc:"Rim Runner"},{SPD:[20,20]}]);
  assert.equal(women.arc,"Floor General");
  assert.match(women.appearanceWarnings[0],/not applied/);
  const banned=makePlayer("0",5);
  api.applyEraRules(banned,"freshman","0",1970);
  api.applySharedRatings(banned,[{arc:"Rim Runner",DNK:[12,16]}]);
  assert.equal(banned.arc,"Floor General");
  assert.deepEqual(Array.from(banned.attributes.DNK),[2,2]);
  assert.match(banned.appearanceWarnings[0],/not applied/);
  for(const gender of ["0","1"]) for(let pos=0;pos<9;pos++) {
    const choice=api.archetypeWeights(pos,null,quality(3),gender,true,true);
    const style=api.ARCHETYPES.find(item=>item.name===choice.arc);
    assert.ok(style.pri!==9 && style.sec!==9 && !style.focus.includes("TPT") && !style.secondary.includes("TPT"));
    assert.ok(style.pri!==3 && style.sec!==3 && !style.focus.includes("DNK") && !style.secondary.includes("DNK"));
  }
});

test("shared edits enforce normal potential caps while allowing GOAT exceptions", () => {
  const player={
    gender:"0",pos:2,arc:"Floor General",pri:6,sec:5,potentialStars:5,pot:10,
    attributes:Object.fromEntries(codes.map(code=>[code,[2,14]])),
    physical:{SPD:14,STR:12,STA:12},appearanceWarnings:[]
  };
  api.refreshPlayerRatingTotals(player);
  api.applySharedRatings(player,[{LAY:[2,15]}]);
  assert.equal(player.potentialPoints,144);
  assert.match(player.appearanceWarnings[0],/not applied/);
  player.appearanceWarnings=[];
  player.arc="GOAT";player.pri=2;player.sec=1;
  api.applySharedRatings(player,[{LAY:[8,15]}]);
  assert.equal(player.potentialPoints,145);
  assert.equal(player.arc,"GOAT");
  assert.equal(player.pot,10);
  api.applySharedRatings(player,[{arc:"Sharpshooter"}]);
  assert.equal(player.arc,"GOAT");
  assert.match(player.appearanceWarnings[0],/not applied/);
  api.applySharedRatings(player,[{LAY:[2,14],arc:"Sharpshooter"}]);
  assert.equal(player.potentialPoints,144);
  assert.equal(player.arc,"Sharpshooter");
});

test("imported ratings take priority over community edits and obey draft limits", () => {
  const makePlayer=()=>({
    gender:"0",pos:2,arc:"Floor General",pri:6,sec:5,
    draftOverallCap:118,draftOverallFloor:72,
    attributes:Object.fromEntries(codes.map(code=>[code,[10,12]])),
    physical:{SPD:14,STR:12,STA:12},appearanceWarnings:[]
  });
  const blended=makePlayer();
  api.applySharedRatings(blended,[{LAY:[10,14]}],{LAY:[15,19]});
  assert.deepEqual(Array.from(blended.attributes.LAY),[13,17]);
  const high=makePlayer();
  api.applySharedRatings(high,[],Object.fromEntries(codes.map(code=>[code,[20,20]])));
  assert.equal(high.currentPoints,118);
  assert.equal(high.potentialPoints,144);
  const low=makePlayer();
  api.applySharedRatings(low,[],Object.fromEntries(codes.map(code=>[code,[2,2]])));
  assert.equal(low.currentPoints,72);
  assert.ok(codes.every(code=>low.attributes[code][0]<=low.attributes[code][1]));
});

test("real draft estimates are repeatable and current ratings do not use professional outcomes", () => {
  for (const gender of ["0","1"]) for (let position=0;position<9;position++) {
    const source={draftPick:12,bart:{g:30,mpg:30,attrs:Object.fromEntries(codes.map((code,index)=>[code,8+index]))}};
    const style=api.archetypeWeights(position,source,quality(5),gender,false,false,true);
    api.setRng(()=>0);
    const low=api.makeModernDraftRatings(position,{...source,proPotential:{stars:2.5}},style,null,gender);
    api.setRng(()=>0.99);
    const high=api.makeModernDraftRatings(position,{...source,proPotential:{stars:5}},style,null,gender);
    assert.deepEqual(codes.map(code=>low.attributes[code][0]),codes.map(code=>high.attributes[code][0]));
    assert.ok(high.potentialBudget>low.potentialBudget);
    for (const result of [low,high]) {
      assert.ok(result.currentBudget>=60 && result.currentBudget<=115);
      assert.ok(result.potentialBudget<=144);
      for (const code of codes) {
        assert.ok(result.attributes[code][0]<=api.currentPositionCap(position,code,style.arc),code);
        assert.ok(result.attributes[code][0]<=result.attributes[code][1],code);
      }
      if (gender==="1") assert.deepEqual(Array.from(result.attributes.DNK),[2,2]);
    }
  }
  api.setRng(Math.random);
});

test("real draft method blends uploads or estimates 75/25 with community medians", () => {
  const source={draftPick:10};
  const style=api.archetypeWeights(0,source,quality(5),"0",false,false,true);
  const estimate=api.makeModernDraftRatings(0,source,style,null);
  const shared=api.makeModernDraftRatings(0,{...source,sharedRatings:[{LAY:[6,14]},{LAY:[8,14]}]},style,null);
  assert.equal(shared.attributes.LAY[0],Math.round((3*estimate.attributes.LAY[0]+8)/4));
  const uploaded=api.makeModernDraftRatings(0,{
    ...source,importedRatings:{LAY:[10,16]},sharedRatings:[{LAY:[6,14]}]
  },style,null);
  assert.equal(uploaded.attributes.LAY[0],9);
  assert.equal(uploaded.attributes.LAY[1],16);
  const noCommunity=api.makeModernDraftRatings(0,{...source,importedRatings:{LAY:[10,16]}},style,null);
  assert.deepEqual(Array.from(noCommunity.attributes.LAY),[10,16]);
});

test("real draft limits reconcile extreme inputs and raise low potential without reducing current", () => {
  for (const gender of ["0","1"]) {
    const source={draftPick:1,proPotential:{stars:2.5}};
    const style=api.archetypeWeights(4,source,quality(5),gender,false,false,true);
    const baseline=api.makeModernDraftRatings(4,source,style,null,gender);
    assert.equal(baseline.raisedPotential,true);
    const high=api.makeModernDraftRatings(4,{...source,importedRatings:
      Object.fromEntries(codes.map(code=>[code,[20,20]]))},style,null,gender);
    assert.equal(high.currentBudget,115);
    assert.ok(high.potentialBudget<=144);
    assert.equal(high.adjusted,true);
    const low=api.makeModernDraftRatings(4,{...source,importedRatings:
      Object.fromEntries(codes.map(code=>[code,[2,2]]))},style,null,gender);
    assert.equal(low.currentBudget,60);
    assert.ok(codes.every(code=>low.attributes[code][0]<=low.attributes[code][1]));
  }
  api.setBounds({LAYp:[2,8]});
  assert.throws(()=>api.makeModernDraftRatings(0,{draftPick:1},api.archetypeWeights(0,{},quality(5),"0",false,false,true),null),/limits/);
  api.setBounds({});
});

test("women's real draft estimates honor documented dunkers and gender-specific pick tiers", () => {
  const source={fn:"Brittney",ln:"Griner",school:"Baylor",draftPick:1};
  const style=api.archetypeWeights(8,source,quality(5),"1",false,false,true);
  const dunker=api.makeModernDraftRatings(8,source,style,null,"1");
  assert.equal(dunker.reportedDunk,true);
  assert.ok(dunker.attributes.DNK[1]<=10);
  const other=api.makeModernDraftRatings(8,{...source,school:"Stanford"},style,null,"1");
  assert.deepEqual(Array.from(other.attributes.DNK),[2,2]);
  assert.equal(api.modernDraftQuality({draftPick:9},"1").potentialStars,4);
  assert.equal(api.modernDraftQuality({draftPick:9},"0").potentialStars,4.5);
  const noStats=api.makeModernDraftRatings(8,{},style,null,"1");
  assert.ok(noStats.currentBudget>=60 && noStats.currentBudget<=115);
});

test("draft college profiles exclude later seasons and ambiguous same-name records", async () => {
  const {statProfiles}=await import("../college-stats.js?draft-rating-test");
  const row=(name,team,scale)=>({
    n:name,t:team,p:"G",g:30,m:30,z:0,
    s:[0,0,0,0,0,0,30,40,20,60,10,40,scale,3,10,20,120]
  });
  const data={
    2008:[row("Unique Prospect","One",40),row("Duplicate Name","Two",30),row("Duplicate Name","Three",80)],
    2009:[row("Future Prospect","Four",200)]
  };
  const env={ASSETS:{fetch:async()=>Response.json(data)}};
  const draft=await statProfiles(2008,["Unique Prospect","Duplicate Name"],env,"men",true);
  assert.deepEqual(draft.poolSeasons,[2008]);
  assert.ok(draft.players["Unique Prospect"]);
  assert.equal(draft.players["Duplicate Name"],undefined);
  assert.deepEqual(draft.ambiguousNames,["Duplicate Name"]);
  const legacy=await statProfiles(2008,["Duplicate Name"],env,"men");
  assert.deepEqual(legacy.poolSeasons,[2008,2009]);
  assert.ok(legacy.players["Duplicate Name"]);
});

test("player generation applies the real draft method for men and women", () => {
  const c=vm.createContext({
    Math, window:{}, values:{gender:"0",classType:"draft",draftYear:"2025",mode:"real"},
    positionFromSource:value=>value==="PG"?0:null,
    rosterCalibration:()=>null,
    POS_PROFILE:Array.from({length:9},()=>[64,72,130,200,15,10]),
    generatePlayerDimensions:()=>({height:72,weight:180,giantOutlier:false}),
    countryFromSource:()=>"US",
    weightedChoice:items=>items[0][0], selectedCountryWeights:()=>[["US",1]],
    fictionalCountryRatingAdjustment:()=>0,
    surnameKey:name=>name.toLowerCase(),
    chooseClassSurname:names=>names[0],
    generatePhysicalRatings:()=>({SPD:14,STR:12,STA:12}),
    sourceDimension:(source,field)=>source?.[field] ?? null,
    generateJerseyNumber:()=>1,
    starterSkills:()=>[],
    generateRegressionAge:()=>32,
    calibratedTendencies:()=>({}),
    applyArchetypeTendencies:tendencies=>tendencies,
    appearanceSourceFor:()=>"",
    generateRealPlayerAppearance:()=>({}),
    generateAppearance:()=>({})
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","data/country-name-pools.js"),"utf8"),c);
  const make=vm.runInContext(`
    ${section("const ATTRS = ", "const POS = ")}
    ${section("const NAMES = {", "function fictionalCountryRatingAdjustment(")}
    const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
    let rng=Math.random;
    const randomInteger=(min,max)=>min+Math.floor(rng()*(max-min+1));
    const pick=items=>items[Math.floor(rng()*items.length)];
    const weightedPick=items=>items[0][0];
    const document={getElementById:id=>id==="DNKcmax" ? {dataset:{}} : {value:values[id]}};
    function attributeBounds(){return [2,20]}
    ${section("function budgetForStars(", "function starText(")}
    ${section("function allocatePoints(", "const TIER_TARGETS = ")}
    ${section("const TIER_RULES = ", "function shuffle(")}
    ${section("function randomHalfStar(", "function generateRegressionAge(")}
    ${section("function validSharedRating(", "function classResultMessage(")}
    makePlayer
  `,c);
  const source=stars=>({
    fn:"Test",ln:"Prospect",position:"PG",draftPick:5,
    proPotential:{stars,metric:"PIE",seasons:[2020]},appearanceWarnings:[],
    importedRatings:{LAY:[10,16]},sharedRatings:[{LAY:[6,14]}]
  });
  for(const [gender,year] of [["0","2025"],["1","2010"]]){
    c.values.gender=gender;c.values.draftYear=year;
    const low=make(1,"bad",source(2.5));
    const high=make(2,"hof",source(5));
    assert.deepEqual(codes.map(code=>low.attributes[code][0]),codes.map(code=>high.attributes[code][0]));
    assert.equal(low.attributes.LAY[0],9);
    assert.match(low.ratingSource,/Community ratings blended/);
    assert.ok(high.potentialPoints>low.potentialPoints);
    if(gender==="1")assert.deepEqual(Array.from(low.attributes.DNK),[2,2]);
  }
  c.values.classType="freshman";
  for(const [gender,year,name] of [["0","1981","Jordan"],["1","2014","Wilson"]]){
    c.values.gender=gender;c.values.draftYear=year;
    const player=make(3,"bad",{fn:"Example",ln:name,position:"PG",
      proPotential:{stars:5,metric:"PIE",seasons:[2020]},appearanceWarnings:[]});
    assert.ok(player.currentPoints>=92 && player.currentPoints<=93);
    assert.equal(player.potentialStars,5);
    assert.equal(player.potentialPoints,144);
    for(const code of codes){
      assert.ok(player.attributes[code][0]<=11,code);
      assert.ok(player.attributes[code][0]>=((gender==="1" && code==="DNK") ||
        (gender==="0" && code==="TPT" && Number(year)<1986) ? 2 : 4),code);
    }
    if(gender==="1")assert.equal(player.attributes.DNK[0],2);
  }
  for(const [gender,fn,ln,draftYear,freshmanYear] of [
    ["0","LeBron","James","2003","2002"],["0","Michael","Jordan","1984","1981"],["0","Kobe","Bryant","1996","1995"],
    ["1","A’ja","Wilson","2018","2014"],["1","Diana","Taurasi","2004","2000"]
  ]) for(const [classType,year] of [["draft",draftYear],["freshman",freshmanYear]]) {
    c.values.gender=gender;c.values.classType=classType;c.values.draftYear=year;
    const player=make(4,"bad",{fn,ln,position:"PG",draftPick:50,
      proPotential:{stars:2.5,metric:"PIE",seasons:[2020]},appearanceWarnings:[],
      sharedRatings:[{arc:"Floor General"}]});
    assert.equal(player.arc,"GOAT",`${fn} ${ln} ${classType}`);
    assert.equal(player.pri,2);
    assert.equal(player.sec,1);
    assert.equal(player.potentialStars,5);
    assert.ok(player.potentialPoints>130);
    assert.match(player.ratingSource,/Named GOAT potential/);
    if(classType==="freshman" && year==="1981") assert.deepEqual(Array.from(player.attributes.TPT),[2,2]);
  }
  for(const [gender,fn,ln] of [["0","Michael","Jordan"],["0","Kobe","Bryant"],["1","Aja","Wilson"],["1","Diana","Taurasi"],["1","Diana","Turassi"]]) {
    assert.equal(api.qualityForTier("bad",{fn,ln,proPotential:{stars:2.5}},gender).potentialStars,5);
    assert.equal(api.modernDraftQuality({fn,ln,proPotential:{stars:2.5}},gender).potentialStars,5);
    assert.equal(api.archetypeWeights(0,{fn,ln},quality(5),gender).arc,"GOAT");
    assert.notEqual(api.archetypeWeights(0,{fn,ln},quality(5),gender==="0"?"1":"0").arc,"GOAT");
  }
  c.values.mode="fictional";c.values.draftYear="2025";
  c.roll=()=>0.005;
  vm.runInContext("rng=roll",c);
  for(const gender of ["0","1"]) for(const classType of ["draft","freshman"]) {
    c.values.gender=gender;c.values.classType=classType;
    const player=make(5,"bad");
    assert.equal(player.arc,"GOAT");
    assert.equal(player.potentialStars,5);
    assert.equal(player.pot,10);
    assert.equal(player.tier,"hof");
    assert.equal(player.tierName,"Hall of Fame");
    assert.ok(player.potentialPoints>144);
    assert.ok(codes.some(code=>player.attributes[code][0]>
      api.currentPositionCap(player.pos,code,"",classType)),`${gender} ${classType} GOAT current caps`);
    for (const code of codes) {
      if (gender==="1" && code==="DNK") continue;
      assert.ok(player.attributes[code][1]>=16,`${gender} ${classType} ${code} potential`);
    }
  }
  c.roll=()=>0.5;
  vm.runInContext("rng=roll",c);
  const regular=make(6,"bad");
  assert.notEqual(regular.arc,"GOAT");
  assert.equal(regular.tier,"bad");
  assert.ok(regular.potentialStars<5);
});

test("playmaking bigs can develop more handles than the position cap", () => {
  let exceeds = false;
  for (let i=0;i<80;i++) {
    const style=api.archetypeWeights(8,{arc:"Playmaking Big"},quality(4));
    const result=api.makeAttributeRatings(8,"0",null,quality(4,3),style.weights,style.arc);
    assert.ok(result.attributes.DRB[1] <= 12);
    if (result.attributes.DRB[1] > 10) exceeds = true;
  }
  assert.ok(exceeds);
});

test("archetype priorities change current and potential ratings within the same tier", () => {
  const sample = arc => {
    let totalCurrent = 0, totalPotential = 0;
    for (let i=0;i<100;i++) {
      const style=api.archetypeWeights(5,{arc},quality(4));
      const ratings=api.makeAttributeRatings(5,"0",null,quality(4,3),style.weights,style.arc);
      totalCurrent += ratings.attributes.TPT[0];
      totalPotential += ratings.attributes.TPT[1];
      assert.equal(sum(ratings.attributes,1),116);
    }
    return [totalCurrent,totalPotential];
  };
  const shooter=sample("Sharpshooter"), interior=sample("Post Scorer");
  assert.ok(shooter[0]>interior[0]+100);
  assert.ok(shooter[1]>interior[1]+100);
});

test("fictional prospects at every position and tier have a 0.75% GOAT chance", () => {
  for (const classType of ["draft","freshman"]) for (const gender of ["0","1"]) {
    for (let position=0;position<9;position++) for (const stars of [2,3,4.5,5]) {
      let goats=0;
      for(let i=0;i<2000;i++) {
        api.setRng(()=>i/2000);
        if(api.archetypeWeights(position,null,quality(stars),gender,false,false,false,classType).arc==="GOAT") goats++;
      }
      assert.equal(goats,15,`${classType} ${gender} position ${position} stars ${stars}`);
      api.setRng(()=>0.007499);
      assert.equal(api.archetypeWeights(position,null,quality(stars),gender,false,false,false,classType).arc,"GOAT");
      api.setRng(()=>0.0075);
      assert.notEqual(api.archetypeWeights(position,null,quality(stars),gender,false,false,false,classType).arc,"GOAT");
    }
  }
  api.setRng(Math.random);
});

test("GOATs are rare, have variable over-cap potential and respect women's dunk rules", () => {
  api.setRng(()=>0.0005);
  assert.equal(api.archetypeWeights(4,null,quality(5)).arc,"GOAT");
  assert.equal(api.archetypeWeights(4,null,quality(4.5)).arc,"GOAT");
  assert.notEqual(api.archetypeWeights(4,{fn:"Real",ln:"Player"},quality(5)).arc,"GOAT");
  api.setBounds({ TPTp:[2,12] });
  assert.notEqual(api.archetypeWeights(4,null,quality(5)).arc,"GOAT");
  api.setBounds({});
  api.setRng(Math.random);
  const budgets=new Set();
  for (const gender of ["0","1"]) for (let position=0;position<9;position++) for (let i=0;i<12;i++) {
    const style=api.archetypeWeights(position,{arc:"GOAT"},quality(5),gender);
    const result=api.makeAttributeRatings(position,gender,null,quality(5,4),style.weights,style.arc);
    assert.ok(result.potentialBudget>144 && result.potentialBudget<=192);
    budgets.add(result.potentialBudget);
    assert.equal(sum(result.attributes,1),result.potentialBudget);
    assert.equal(sum(result.attributes,0),result.currentBudget);
    for (const code of codes) {
      if (gender==="1" && code==="DNK") assert.deepEqual(Array.from(result.attributes[code]),[2,2]);
      else {
        assert.ok(result.attributes[code][1]>=16,code);
        assert.ok(result.attributes[code][0]>=4,code);
      }
    }
  }
  assert.ok(budgets.size>1);
  api.setBounds(Object.fromEntries(codes.map(code=>[code+"p",[2,17]])));
  api.setRng(()=>0.0005);
  const limitedStyle=api.archetypeWeights(4,null,quality(5,3.5));
  assert.equal(limitedStyle.arc,"GOAT");
  const limited=api.makeAttributeRatings(4,"0",null,quality(5,3.5),limitedStyle.weights,"GOAT");
  assert.ok(limited.potentialBudget>=168 && limited.potentialBudget<=180);
  api.setBounds({});
  api.setRng(Math.random);
});

test("GOATs can be generated in historical eras without banned attributes", () => {
  api.setRng(()=>0.0005);
  for (const classType of ["draft","freshman"]) for (const gender of ["0","1"])
    for (const era of [{noThree:true},{noDunk:true},{noThree:true,noDunk:true}])
      for (let position=0;position<9;position++) {
        const style=api.archetypeWeights(position,null,quality(5,5),gender,era.noThree,era.noDunk,false,classType);
        assert.equal(style.arc,"GOAT",`${classType} ${gender} ${position} ${JSON.stringify(era)}`);
        let result;
        try {
          result=api.makeAttributeRatings(position,gender,null,quality(5,5),style.weights,style.arc,null,era,classType,
            classType==="freshman"?93:122);
        } catch(error) {
          throw new Error(`${classType} ${gender} ${position} ${JSON.stringify(era)}: ${error.message}`);
        }
        assert.ok(result.potentialBudget>144);
        if(era.noThree) assert.deepEqual(Array.from(result.attributes.TPT),[2,2]);
        if(era.noDunk || gender==="1") assert.deepEqual(Array.from(result.attributes.DNK),[2,2]);
        for(const code of codes) {
          if((code==="TPT" && era.noThree) || (code==="DNK" && (era.noDunk || gender==="1"))) continue;
          assert.ok(result.attributes[code][1]>=16,code);
        }
      }
  api.setRng(()=>0.015);
  assert.notEqual(api.archetypeWeights(0,null,quality(5,5),"0",true,false,false,"freshman").arc,"GOAT");
  api.setRng(Math.random);
});

test("women dunk only with a sourced name and matching school, and stay below 5", () => {
  const watkins = { fn: "Ashlyn", ln: "Watkins", school: "South Carolina" };
  assert.equal(api.isReportedWomanDunker(watkins), true);
  assert.equal(api.isReportedWomanDunker({ ...watkins, school: "Stanford" }), false);
  assert.equal(api.isReportedWomanDunker({ fn: "Abby", ln: "Meyers", school: "Maryland", bart: { shotZones: true, dunksMade: 2 } }), false);
  for (let i = 0; i < 20; i++) {
    const result = api.makeAttributeRatings(6, "1", watkins, quality(4, 3), weights);
    assert.ok(result.attributes.DNK[1] <= 10);
  }
  api.setBounds({ DNKc: [2, 2], DNKp: [2, 2] });
  assert.ok(Array.from({ length: 20 }, () => api.makeAttributeRatings(6, "1", watkins, quality(4, 3), weights))
    .some(result => result.attributes.DNK[1] > 2));
  api.setDunkEdited(true);
  const limited = api.makeAttributeRatings(6, "1", watkins, quality(4, 3), weights);
  assert.deepEqual(Array.from(limited.attributes.DNK), [2, 2]);
  api.setDunkEdited(false);
  api.setBounds({});
});

test("real statistics change budgets with sample shrinkage and avoid unreliable zones", () => {
  const attrs = Object.fromEntries(codes.map(code => [code, 20]));
  const stats = { attrs, g: 30, mpg: 25, shotZones: false };
  const full = api.ratingStatsProfile(stats);
  const tiny = api.ratingStatsProfile({ ...stats, g: 1, mpg: 10 });
  assert.ok(full.score > tiny.score && tiny.score > 0.5);
  assert.ok(!full.codes.includes("DRB") && !full.codes.includes("DNK") && !full.codes.includes("LAY"));
  assert.equal(api.ratingStatsProfile(null), null);
  assert.equal(api.ratingStatsProfile({ ...stats, mpg: 0 }), null);
  const high = api.makeAttributeRatings(0, "0", { bart: stats }, quality(5), weights);
  assert.ok(high.currentBudget >= 92 && high.currentBudget <= 93);
  assert.equal(sum(high.attributes, 0), high.currentBudget);
  assert.equal(sum(high.attributes, 1), 144);
  const lowAttrs = Object.fromEntries(codes.map(code => [code, 2]));
  const low = api.makeAttributeRatings(0, "0", { bart: { ...stats, attrs: lowAttrs } }, quality(5), weights);
  assert.ok(low.currentBudget >= 92 && low.currentBudget <= 93);
});

test("draft rookies stay within the regular overall limits and potential", () => {
  const profiles = [
    null,
    {bart:{attrs:Object.fromEntries(codes.map(code=>[code,20])),g:30,mpg:30,shotZones:true}},
    {bart:{attrs:Object.fromEntries(codes.map(code=>[code,2])),g:30,mpg:30,shotZones:true}}
  ];
  for (const gender of ["0","1"]) for (let position=0;position<9;position++) {
    for (const stars of [2.5,3,3.5,4,4.5,5]) for (const source of profiles) {
      for (let i=0;i<8;i++) {
        const result=api.makeAttributeRatings(position,gender,source,quality(stars,5),weights,"",null,{},"draft");
        assert.ok(result.currentBudget<=115);
        assert.ok(result.currentBudget>=60);
        assert.ok(result.currentBudget<result.potentialBudget);
        if (stars===2.5) assert.ok(result.currentBudget<=73);
        else assert.ok(result.currentBudget<=result.potentialBudget-8);
        assert.equal(sum(result.attributes,0),result.currentBudget);
        assert.equal(sum(result.attributes,1),result.potentialBudget);
        if (stars>=3) assert.ok(result.currentBudget>=80);
      }
    }
  }
  let maxed=0;
  for (let i=0;i<1000;i++) {
    const result=api.makeAttributeRatings(0,"0",null,quality(5,5),weights,"",null,{},"draft");
    if(result.currentBudget===115) maxed++;
  }
  assert.ok(maxed<1000);
  const lowRef={current:79,dribbleGrowth:3,attrs:codes.map(()=>12)};
  api.setRng(()=>0.00001);
  assert.equal(api.makeAttributeRatings(6,"1",null,quality(2.5),weights,"",lowRef,{},"draft").currentBudget,60);
  api.setRng(()=>0.99999);
  assert.equal(api.makeAttributeRatings(6,"1",null,quality(2.5),weights,"",lowRef,{},"draft").currentBudget,72);
  for (const gender of ["0","1"]) {
    const ref={current:80,dribbleGrowth:3,attrs:codes.map(()=>12)};
    const elite=api.makeAttributeRatings(0,gender,null,quality(5,5),weights,"",ref,{},"draft");
    assert.ok(elite.currentBudget<=115);
  }
  api.setRng(Math.random);
});

test("shared edits respect positional limits and cannot fall below the floor", () => {
  const player={
    gender:"0",pos:2,arc:"Floor General",pri:6,sec:5,potentialStars:5,draftOverallCap:115,draftOverallFloor:60,
    attributes:Object.fromEntries(codes.map(code=>[code,[7,12]])),
    physical:{SPD:14,STR:12,STA:12},appearanceWarnings:[]
  };
  player.attributes.LAY[0]=8;
  player.attributes.DRB[0]=8;
  player.attributes.MID[0]=5;
  api.refreshPlayerRatingTotals(player);
  assert.equal(player.currentPoints,60);
  api.applySharedRatings(player,[{DRB:[18,18]}]);
  assert.equal(player.attributes.DRB[0],14);
  assert.match(player.appearanceWarnings[0],/not applied/);
  for (const code of codes) player.attributes[code]=[7,14];
  player.attributes.LAY[0]=8;
  player.attributes.DRB[0]=8;
  player.attributes.MID[0]=5;
  api.refreshPlayerRatingTotals(player);
  player.appearanceWarnings=[];
  api.applySharedRatings(player,[{LAY:[6,14],SPD:[16,16]}]);
  assert.equal(player.currentPoints,60);
  assert.equal(player.physical.SPD,16);
  assert.match(player.appearanceWarnings[0],/not applied/);
});

test("freshman shared ratings obey current minimums and the freshman cap", () => {
  const player={
    gender:"0",classType:"freshman",pos:2,arc:"Floor General",
    draftOverallCap:93,draftOverallFloor:36,potentialStars:5,
    attributes:Object.fromEntries(codes.map(code=>[code,[8,12]])),
    physical:{SPD:14,STR:12,STA:12},appearanceWarnings:[]
  };
  api.refreshPlayerRatingTotals(player);
  api.applySharedRatings(player,[{LAY:[20,20],MID:[2,16]}]);
  assert.equal(player.attributes.LAY[0],11);
  assert.equal(player.attributes.MID[0],4);
  assert.match(player.appearanceWarnings[0],/adjusted or not applied/);
});

test("shared ratings cannot drop a point guard's dribbling below the positional floor", () => {
  for(const classType of ["draft","freshman"]) {
    const result=api.makeAttributeRatings(0,"0",null,quality(5,5),weights,"",null,{},classType);
    const player={
      gender:"0",classType,pos:0,arc:"Floor General",
      draftOverallCap:classType==="draft"?115:93,draftOverallFloor:classType==="draft"?60:36,
      attributes:result.attributes,physical:{SPD:14,STR:12,STA:12},appearanceWarnings:[]
    };
    api.refreshPlayerRatingTotals(player);
    api.applySharedRatings(player,[{DRB:[2,16]}]);
    assert.equal(player.attributes.DRB[0],classType==="draft"?10:8);
    assert.match(player.appearanceWarnings[0],/adjusted or not applied/);
  }
});

test("imported ratings obey position and women's dunk limits", () => {
  const generated=api.makeAttributeRatings(8,"1",null,quality(5,4),weights);
  const player={
    gender:"1",pos:8,arc:"Playmaking Big",draftOverallCap:115,draftOverallFloor:60,
    attributes:generated.attributes,physical:{SPD:12,STR:12,STA:12},appearanceWarnings:[]
  };
  api.refreshPlayerRatingTotals(player);
  api.applySharedRatings(player,[],{DRB:[18,20],DNK:[10,10]});
  assert.ok(player.attributes.DRB[0]<=8);
  assert.deepEqual(Array.from(player.attributes.DNK),[2,2]);
  assert.ok(player.currentPoints>=60 && player.currentPoints<=115);
  assert.match(player.appearanceWarnings[0],/adjusted or not applied/);
});

test("shared archetype changes cannot bypass regular caps", () => {
  const player={
    gender:"0",pos:2,arc:"GOAT",draftOverallCap:122,draftOverallFloor:60,
    attributes:Object.fromEntries(codes.map(code=>[code,[12,14]])),
    physical:{SPD:14,STR:12,STA:12},appearanceWarnings:[]
  };
  api.refreshPlayerRatingTotals(player);
  api.applySharedRatings(player,[{arc:"Sharpshooter"}]);
  assert.equal(player.arc,"GOAT");
  assert.equal(player.draftOverallCap,122);
  assert.match(player.appearanceWarnings[0],/not applied/);
});

test("shared ratings cannot promote a regular player to GOAT", () => {
  const player={
    gender:"0",pos:2,arc:"Floor General",pri:6,sec:5,potentialStars:5,draftOverallCap:115,draftOverallFloor:60,
    attributes:Object.fromEntries(codes.map(code=>[code,[8,14]])),
    physical:{SPD:14,STR:12,STA:12},appearanceWarnings:[]
  };
  api.refreshPlayerRatingTotals(player);
  api.applySharedRatings(player,[{arc:"GOAT"}]);
  assert.equal(player.arc,"Floor General");
  assert.match(player.appearanceWarnings[0],/not applied/);
});

test("overall caps apply to all regular players and GOATs", () => {
  for (const [fn,ln,year] of [["Michael","Jordan",1984],["Kobe","Bryant",1996],["LeBron","James",2003]])
    assert.equal(api.draftOverallCap({fn,ln},"0",year,""),115);
  assert.equal(api.draftOverallCap({fn:"Michael",ln:"Jordan"},"0",1985,"GOAT"),122);
  assert.equal(api.draftOverallCap({fn:"LeBron",ln:"James"},"1",2003,"GOAT"),122);
  assert.equal(api.draftOverallCap({fn:"Other",ln:"Player"},"0",2003,"GOAT"),122);
  assert.equal(api.draftOverallCap(null,"0",2003,"GOAT"),122);
  assert.equal(api.draftOverallCap(null,"0",2003,"Sharpshooter"),115);
  api.setRng(()=>0.99999);
  const result=api.makeAttributeRatings(0,"0",null,quality(5,5),weights,"",null,{},"draft",115);
  assert.equal(result.currentBudget,115);
  assert.equal(sum(result.attributes,0),115);
  assert.ok(codes.every(code=>result.attributes[code][0]<=result.attributes[code][1]));
  api.setRng(Math.random);
});

test("draft position and professional peak determine potential, with a 2.5-star minimum", () => {
  assert.equal(api.qualityForTier("bad", {draftPick: 1}, "0").potentialStars, 5);
  assert.equal(api.qualityForTier("hof", {draftPick: 60}, "0").potentialStars, 2.5);
  assert.equal(api.qualityForTier("hof", {draftPick: 1, proPotential:{stars:2.5}}, "0").potentialStars, 2.5);
  assert.equal(api.qualityForTier("bad", {draftPick: 60, proPotential:{stars:5}}, "0").potentialStars, 5);
  for (const gender of ["0","1"]) {
    const stars = Array.from({length: 70}, (_, i) =>
      api.qualityForTier("bad", {projectedPick:i+1}, gender).potentialStars);
    for (let i=1;i<stars.length;i++) assert.ok(stars[i-1] >= stars[i]);
    assert.ok(stars.every(value => value >= 2.5));
  }
  for (let i=0;i<100;i++) assert.equal(api.qualityForTier("bad").potentialStars,2.5);
  api.setRng(()=>0);
  assert.equal(api.qualityForTier("bad",null,"0","freshman").potentialStars,2);
  assert.equal(api.qualityForTier("bad",{fn:"Real"},"0","freshman").potentialStars,2.5);
  assert.equal(api.qualityForTier("bad",null,"0","freshman",false).potentialStars,2.5);
  assert.equal(api.qualityForTier("bad",null,"0","draft").potentialStars,2.5);
  api.setRng(Math.random);
});

test("era-restricted attributes keep the selected potential budget", () => {
  for (const [gender,era] of [["0",{noThree:true,noDunk:true}],["1",{noThree:true,noDunk:false}]]) {
    for (const stars of [2.5,3,3.5,4,4.5,5]) {
      const result=api.makeAttributeRatings(6,gender,null,quality(stars,2),weights,"",null,era);
      assert.equal(sum(result.attributes,1),api.budgetForStars(stars));
      assert.equal(api.minimumPotentialStars(sum(result.attributes,1)),stars);
      assert.deepEqual(Array.from(result.attributes.TPT),[2,2]);
      if (era.noDunk) assert.deepEqual(Array.from(result.attributes.DNK),[2,2]);
    }
  }
});

test("conflicting limits fail explicitly", () => {
  api.setBounds({ LAYp: [2, 9] });
  assert.throws(() => api.makeAttributeRatings(0, "0", null, quality(3, 2), weights), /limits/);
  api.setBounds({ DNKp: [2, 7] });
  assert.throws(() => api.makeAttributeRatings(0, "0", null, quality(3, 2), weights), /limits/);
  api.setBounds({ DNKp: [3, 20] });
  assert.throws(() => api.makeAttributeRatings(0, "1", null, quality(3, 2), weights), /limits/);
  api.setBounds({ LAYc: [2, 2], DNKc: [2, 2], INSc: [2, 2], MIDc: [2, 2], TPTc: [2, 2], FTSc: [2, 2], DRBc: [2, 2], PASc: [2, 2], OREc: [2, 2], DREc: [2, 2], STLc: [2, 2], BLKc: [2, 2] });
  assert.throws(() => api.makeAttributeRatings(0, "0", null, quality(5, 4), weights), /limits/);
  api.setBounds({});
});
