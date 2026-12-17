const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const html=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");

test("generated hairstyles follow the class year without changing the modern pool", () => {
  const pools=html.slice(html.indexOf("const MEN_HAIRS="),html.indexOf("  /*\n  HOOP LAND HAIRSTYLE"));
  const selector=html.slice(html.indexOf("const HISTORICAL_HAIR_POOLS ="),html.indexOf("function shoeColorsEnabled("));
  const context=vm.createContext({picked:[],pick:items=>{context.picked=Array.from(items);return items[0];},
    weightedPick:items=>{context.picked=items.map(([id])=>id);return items[0][0];}});
  const choose=vm.runInContext(`${pools}\n${selector}\nchooseHairStyle`,context);
  const styles=(gender,year,group="light")=>{
    choose(gender,{group},"black",year);
    return context.picked;
  };
  assert.ok(!styles("0",1964,"dark").includes(121));
  assert.ok(styles("0",1964,"dark").includes(36));
  assert.ok(styles("0",1969,"dark").includes(121));
  assert.ok(styles("0",1975,"dark").includes(130));
  assert.ok(!styles("0",1975,"light").includes(130));
  assert.ok(!styles("0",1975,"medium").includes(130));
  assert.ok(styles("0",1975,"light").includes(5));
  assert.ok(!styles("0",1975,"dark").includes(5));
  assert.ok(styles("0",1975,"medium").includes(1));
  assert.ok(!styles("0",1975,"dark").includes(129));
  assert.ok(styles("1",1975).includes(130));
  const nineties=styles("0",1995,"dark");
  assert.ok(nineties.filter(id=>id===0).length>nineties.filter(id=>id===36).length);
  assert.ok(!styles("0",1997,"dark").includes(71));
  assert.ok(styles("0",1998,"dark").includes(71));
  assert.ok(!styles("0",1998,"light").includes(71));
  assert.ok(!styles("1",1950,"dark").includes(19));
  assert.ok(styles("0",2026).includes(170));
  assert.ok(styles("1",2026).includes(167));
  assert.ok(styles("0",2026).every(id=>Number.isInteger(id)&&id>=0&&id<=170));
  for (const year of [1950,1975,2026]) {
    choose("1",{group:"light"},"black",year,"ID");
    const indonesia=context.picked;
    choose("1",{group:"light"},"black",year,"US");
    assert.deepEqual(indonesia,context.picked);
  }
});

test("fictional Japanese appearances use the requested styles and color across eras", () => {
  const palettes=html.slice(html.indexOf("const APPEARANCE_PALETTES ="),html.indexOf("  /*\n  HOOP LAND HAIRSTYLE"));
  const selector=html.slice(html.indexOf("function chooseHairColor("),html.indexOf("function shoeColorsEnabled("));
  const appearance=html.slice(html.indexOf("function colorLum("),html.indexOf("function generateAutomaticTendencies("));
  const api=vm.runInNewContext(`${palettes}
    let seed=123456;
    const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
    function pick(items){return items[Math.floor(rng()*items.length)]}
    function weightedPick(items){return items[0][0]}
    const MEN_FACIAL_HAIR=[0,5,18,31];
    function padStyle(id){return String(id).padStart(4,"0")}
    function shoeColorsEnabled(){return false}
    function buildAccessories(){return []}
    ${selector}
    ${appearance}
    ({generate:generateAppearance})`);
  const men=new Set([2,5,8,10,11,13,14,16,30,41,44,94,96,97,132,134]);
  const women=new Set([128,127,80,65,53,18,19]);
  for (const gender of ["0","1"]) for (const year of [1950,1975,1995,2026]) {
    const seen=new Set(),facial=new Set();
    for (let i=0;i<1000;i++) {
      const a=api.generate(gender,false,year,"JP");
      assert.equal(a.hairC,"201B00");
      assert.equal(a.fHairC,"201B00");
      assert.ok((gender==="0"?men:women).has(Number(a.hair)));
      assert.ok((gender==="0"?[0,5,18]:[0]).includes(Number(a.fHair)));
      seen.add(Number(a.hair));
      facial.add(Number(a.fHair));
    }
    assert.equal(seen.size,(gender==="0"?men:women).size);
    if(gender==="0") assert.deepEqual([...facial].sort((a,b)=>a-b),[0,5,18]);
  }
  const real=api.generate("0",true,2026,"JP");
  assert.equal(real.hair,"0001");
  assert.equal(real.hairC,"202020");
  assert.equal(real.fHair,"0000");
});

test("modern hairstyle choices vary by appearance and Hong Kong for both genders", () => {
  const pools=html.slice(html.indexOf("const MEN_HAIRS="),html.indexOf("  /*\n  HOOP LAND HAIRSTYLE"));
  const selector=html.slice(html.indexOf("const HISTORICAL_HAIR_POOLS ="),html.indexOf("function shoeColorsEnabled("));
  const context=vm.createContext({picked:[],pick:items=>{context.picked=Array.from(items);return items[0];},
    weightedPick:items=>{context.picked=items.flatMap(([id,weight])=>Array(weight).fill(id));return items[0][0];}});
  const choose=vm.runInContext(`${pools}\n${selector}\nchooseHairStyle`,context);
  for(const gender of ["0","1"]){
    choose(gender,{group:"light"},"black",2026,"HK");
    const hk=context.picked;
    choose(gender,{group:"light"},"black",2026,"FR");
    const other=context.picked;
    assert.ok(hk.length>other.length);
    choose(gender,{group:"dark"},"black",2026,"NG");
    const textured=context.picked;
    choose(gender,{group:"light"},"black",2026,"NG");
    assert.ok(textured.length>context.picked.length);
    assert.ok(textured.every(id=>Number.isInteger(id)&&id>=0&&id<=170));
  }
});

test("fictional Japanese and European countries use varied country-weighted skin palettes", () => {
  const palettes=html.slice(html.indexOf("const APPEARANCE_PALETTES ="),html.indexOf("  /*\n  HOOP LAND HAIRSTYLE"));
  const appearance=html.slice(html.indexOf("function colorLum("),html.indexOf("function generateAutomaticTendencies("));
  const api=vm.runInNewContext(`${palettes}
    let seed=123456;
    const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
    function pick(items){return items[Math.floor(rng()*items.length)]}
    function weightedPick(items){let roll=rng()*items.reduce((sum,item)=>sum+item[1],0);
      for(const [value,weight] of items){roll-=weight;if(roll<0)return value}return items[0][0]}
    const MEN_FACIAL_HAIR=[0,5,18];
    function chooseHairColor(){return {group:"black",color:"202020"}}
    function chooseHairStyle(){return 1}
    function padStyle(id){return String(id).padStart(4,"0")}
    function shoeColorsEnabled(){return false}
    function buildAccessories(){return []}
    ${appearance}
    ({generate:generateAppearance, palettes:APPEARANCE_PALETTES})`);
  const sample=(country,real=false)=>{
    const counts=[0,0,0,0];
    for(let i=0;i<10000;i++){
      const generated=api.generate("0",real,2026,country);
      const index=api.palettes.findIndex(group=>group.skins.includes(generated.skinC));
      assert.notEqual(index,-1);
      counts[index]++;
    }
    return counts;
  };
  const japan=sample("JP"), europe=sample("FR"), real=sample("JP",true), unspecified=sample("US");
  assert.ok(japan[0]>8100 && japan[0]<8900);
  assert.ok(japan[1]>1000 && japan[1]<1800 && japan[2]>0);
  assert.ok(europe[0]>8600 && europe[0]<9400);
  assert.ok(europe[1]>0 && europe[2]>0 && europe[3]>0);
  assert.deepEqual(real,[0,10000,0,0]);
  assert.ok(unspecified[0]>3600 && unspecified[0]<4400);
  assert.ok(unspecified.slice(1).every(count=>count>1600 && count<2400));
});

test("all selectable countries produce varied fictional appearances for both genders", () => {
  const countries=html.slice(html.indexOf("const NBA_COUNTRY_COUNTS = {"),html.indexOf("const NAMES = {"));
  const palettes=html.slice(html.indexOf("const APPEARANCE_PALETTES ="),html.indexOf("  /*\n  HOOP LAND HAIRSTYLE"));
  const selector=html.slice(html.indexOf("function chooseHairColor("),html.indexOf("function shoeColorsEnabled("));
  const appearance=html.slice(html.indexOf("function colorLum("),html.indexOf("function generateAutomaticTendencies("));
  const api=vm.runInNewContext(`${countries}\n${palettes}
    let seed=87346;
    const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
    function pick(items){return items[Math.floor(rng()*items.length)]}
    function weightedPick(items){let roll=rng()*items.reduce((sum,item)=>sum+item[1],0);
      for(const [value,weight] of items){roll-=weight;if(roll<0)return value}return items[0][0]}
    const MEN_FACIAL_HAIR=[0,5,18];
    function padStyle(id){return String(id).padStart(4,"0")}
    function shoeColorsEnabled(){return false}
    function buildAccessories(){return []}
    ${selector}\n${appearance}
    ({countries:COUNTRIES.map(([code])=>code),generate:generateAppearance})`);
  const phSkins=new Set(["7A444A","A05B53","BF7958"]);
  const phHair=new Set([0,1,2,4,5,7,8,9,10,11,12,13,14,15,16,18,19,30,33,36,41,42,46,47,51,56,59,60,61,65,83,84,86,88,90,92,93,94,95,96,97,98,99,100,101,102,103,104,105,132,133,134,136,138]);
  const phFacial=new Set([0,1,2,5,7,10,15,16,25,26,27,28,29]);
  const idSkins=new Set(["EEA160","BF7958","F4CCA1"]);
  const idHair=new Set([1,2,4,5,6,7,8,9,10,11,12,13,14,15,16,33,36,41,56,59,60,65,84,86,88,90,92,93,94,95,96,97,98,99,100,101,102,103,104,105,132,133,134,136]);
  const idFacial=new Set([0,1,2,5,7,10,15,16,25,26,27,28,29]);
  for(const country of api.countries) for(const gender of ["0","1"]){
    const skins=new Set(),styles=new Set();
    for(let i=0;i<80;i++){
      const a=api.generate(gender,false,2026,country);
      skins.add(a.skinC);styles.add(a.hair);
      assert.match(a.hair,/^\d{4}$/);
      assert.ok(Number(a.hair)<=170);
      if(country==="PH"){
        assert.ok(phSkins.has(a.skinC),a.skinC);
        assert.ok(["141020","262539"].includes(a.hairC),a.hairC);
        assert.ok(gender==="1" ? Number(a.fHair)===0 : phHair.has(Number(a.hair)) && phFacial.has(Number(a.fHair)));
      }
      if(country==="ID"){
        assert.ok(idSkins.has(a.skinC),a.skinC);
        assert.ok(["141020","262539"].includes(a.hairC),a.hairC);
        assert.equal(a.fHairC,a.hairC);
        assert.ok(gender==="1" ? Number(a.fHair)===0 : idHair.has(Number(a.hair)) && idFacial.has(Number(a.fHair)));
      }
    }
    assert.ok(skins.size>1,`${country} ${gender} skin variation`);
    assert.ok(styles.size>1,`${country} ${gender} hairstyle variation`);
  }
  for(let i=0;i<80;i++){
    const a=api.generate("0",false,1950,"PH");
    assert.ok(phHair.has(Number(a.hair)) && phFacial.has(Number(a.fHair)));
    const indo=api.generate("0",false,1950,"ID");
    assert.ok(idHair.has(Number(indo.hair)) && idFacial.has(Number(indo.fHair)));
  }
  const real=api.generate("0",true,2026,"ID");
  assert.equal(real.hair,"0001");
  assert.equal(real.hairC,"202020");
  assert.equal(real.fHair,"0000");
});

test("appearance generation receives the class year and keeps real-player placeholders neutral", () => {
  const code=html.slice(html.indexOf("function generateAppearance(gender,"),html.indexOf("function generateAutomaticTendencies("));
  const context=vm.createContext({
    APPEARANCE_PALETTES:[{group:"light",skins:["aaaaaa"],eyes:["111111"],tattoos:["222222"]},
      {group:"medium",skins:["bbbbbb","bbbbbb","bbbbbb"],eyes:["111111"],tattoos:["222222"]}],
    pick:items=>items[0],chooseHairColor:()=>({group:"black",color:"202020"}),
    chooseHairStyle:(gender,palette,hairGroup,year)=>year<1970?1:121,
    harmonizeFaceColors:a=>a,padStyle:id=>String(id).padStart(4,"0"),
    shoeColorsEnabled:()=>false,buildAccessories:()=>[],rng:()=>1,MEN_FACIAL_HAIR:[0]
  });
  const generate=vm.runInContext(code+"\ngenerateAppearance",context);
  assert.equal(generate("0",false,1964).hair,"0001");
  assert.equal(generate("0",false,1975).hair,"0121");
  assert.equal(generate("1",true,1950).hair,"0103");
  assert.equal(generate("1",true,2026).hair,"0018");
  assert.equal(generate("0",true,1975).hair,"0001");
});

test("generated jersey numbers favor popular numbers for every position", () => {
  const code=html.slice(html.indexOf("function generateJerseyNumber("),html.indexOf("function collectAppearanceImports("));
  const api=vm.runInNewContext(`
    let seed=123456;
    const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
    function randomInteger(min,max){return min+Math.floor(rng()*(max-min+1))}
    ${code}
    generateJerseyNumber`);
  const popular=[8,24,23,5,1,2,35,4,11,12,22,0,3,7,13,15];
  for (let position=0;position<=8;position++) {
    const [min,max]=position<=3?[0,30]:position<=7?[10,50]:[20,99];
    let outside=0;
    const counts=Array(100).fill(0);
    for(let i=0;i<100000;i++){
      const number=api(position);
      assert.ok(Number.isInteger(number)&&number>=0&&number<=99);
      if(number<min||number>max)outside++;
      counts[number]++;
    }
    const expectedOutside=0.5*popular.filter(n=>n<min||n>max).length/popular.length+0.025;
    assert.ok(Math.abs(outside/100000-expectedOutside)<0.01,`position ${position}: ${outside} outside range`);
    assert.ok(counts.every(count=>count>0),`position ${position} must allow all numbers`);
    const others=counts.filter((_,number)=>!popular.includes(number));
    for(const number of popular) {
      assert.ok(counts[number]>Math.max(...others),`position ${position}: ${number} not favored`);
    }
  }
  assert.throws(()=>api(9),/invalid position/);
});

test("draft starter skills reflect ability, exclude women's dunk skill and retain game export structure", async () => {
  const code=html.slice(html.indexOf("function starterSkills("),html.indexOf("function makePlayer("));
  const context=vm.createContext({rng:()=>0,weightedPick:items=>items[items.length-1][0]});
  const generate=vm.runInContext(code+"\nstarterSkills",context);
  const attrs={DNK:[12,12],PAS:[12,12],STL:[12,12],BLK:[12,12]};
  assert.deepEqual(JSON.parse(JSON.stringify(generate("draft","0",4,attrs))),[{id:"HIG",xp:0,level:1,equipped:true}]);
  assert.equal(generate("draft","1",4,attrs)[0].id,"DIM");
  assert.equal(generate("freshman","0",5,attrs).length,0);
  context.rng=()=>0.5;
  assert.equal(generate("draft","0",2,attrs).length,0);
  assert.equal(generate("draft","0",4,attrs).length,1);
  const {default:worker}=await import("../location-worker.js");
  const csv=fs.readFileSync(path.join(__dirname,"..","data/location-catalog.csv"),"utf8");
  const env={ASSETS:{fetch:async r=>new URL(r.url).pathname.endsWith(".csv")?new Response(csv):new Response(html)}};
  const page=await (await worker.fetch(new Request("https://example.test/"),env)).text();
  const exportCode=page.slice(page.indexOf("function makeHoopLandPlayer("),page.indexOf("function downloadHoopLand()"));
  const grayscale=html.slice(html.indexOf("function grayscalePlayerAppearance("),html.indexOf("function validSharedRating("));
  const exportPlayer=vm.runInNewContext(grayscale+"\n"+exportCode+"\nmakeHoopLandPlayer",{
    window:{__HOOPLAND_RESOLVE_LOCATION:()=>({home:"",loc:{x:1,y:2}})},
    generateJerseyNumber:position=>position===4?45:1,document:{getElementById:()=>({value:"0"})},makeEmptyStatLine:()=>({}),
    colorLum:hex=>.299*parseInt(hex.slice(0,2),16)+.587*parseInt(hex.slice(2,4),16)+.114*parseInt(hex.slice(4,6),16)
  });
  const skills=[{id:"CLA",xp:0,level:1,equipped:true}];
  const p={fn:"A",ln:"B",ctry:"US",age:20,ht:78,wt:200,year:1,pos:4,arc:"x",pot:8,regressionAge:32,
    appearance:{skinC:"AD795C",eyeC:"090502",browC:"202020",hair:"0001",hairC:"202020",fHair:"0000",fHairC:"202020",accessories:[]},
    attributes:{},physical:{STR:10,SPD:10,STA:10},tendencies:{},skills};
  assert.deepEqual(JSON.parse(JSON.stringify(exportPlayer(p,0).skills)),skills);
  assert.equal(exportPlayer(p,0).league,1);
  assert.equal(exportPlayer(p,0,0).league,0);
  assert.equal(exportPlayer(p,0,1).league,1);
  assert.throws(()=>exportPlayer(p,0,2),/Invalid player league/);
  assert.equal(exportPlayer(p,0).num,45);
  p.jersey="12";
  assert.equal(exportPlayer(p,0).num,12);
  p.jersey="00";
  assert.equal(exportPlayer(p,0).num,0);
  p.grayscale=true;
  p.appearance.accessories=[{headAccC:"PRI",shoeC:"FF5533",L_Elbow:"AD795C"}];
  const historical=exportPlayer(p,0);
  for(const [key,value] of Object.entries(historical.suits[0])) {
    if(key.endsWith("C") && value) assert.match(value,/^([0-9A-F]{2})\1\1$/i,key);
  }
  for(const value of Object.values(historical.accessories[0])) assert.match(value,/^([0-9A-F]{2})\1\1$/i);
  assert.deepEqual(Array.from(historical.attributes.SPD),[10,10]);
});

test("fictional tattoos and sleeves are frequent and shoe parts use varied colors", () => {
  const constants=html.slice(html.indexOf("const SHOE_COLORS="),html.indexOf("function padStyle("));
  const functions=html.slice(html.indexOf("function padStyle("),html.indexOf("let rng = Math.random;"));
  const api=vm.runInNewContext(`${constants}
    let seed=12345; let rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
    function randomInteger(a,b){return a+Math.floor(rng()*(b-a+1))} function pick(a){return a[randomInteger(0,a.length-1)]}
    const PRIMARY_ACCESSORIES=[18,19],SECONDARY_ACCESSORIES=[5,6];
    const document={getElementById:()=>({checked:true})};
    ${functions}
    ({buildAccessories,SHOE_COLORS})`);
  let tattoos=0,sleeves=0;
  const shoes=new Set(),laces=new Set(),soles=new Set();
  for(let i=0;i<5000;i++){
    const shoe=api.SHOE_COLORS[i%api.SHOE_COLORS.length];
    const a=api.buildAccessories("AD795C","433029","0",shoe,true)[0];
    if(Object.entries(a).some(([k,v])=>/^[LR]_/.test(k)&&v==="433029"))tattoos++;
    if(["L_Shoulder","R_Shoulder","L_Elbow","R_Elbow","L_Wrist","R_Wrist","L_Knee","R_Knee"].some(k=>["PRI","SEC","TER"].includes(a[k])))sleeves++;
    assert.ok(["PRI","SEC","TER"].includes(a.headAccC));
    if(a.headAcc2!=="0000")assert.ok(["PRI","SEC","TER"].includes(a.headAcc2C));
    shoes.add(a.shoeC);laces.add(a.laceC);soles.add(a.soleC);
  }
  assert.ok(tattoos/5000>0.30 && tattoos/5000<0.36,tattoos);
  assert.ok(sleeves/5000>0.40,sleeves);
  assert.ok(shoes.size>=20&&laces.size>=20&&soles.size>=20);
  const real=api.buildAccessories("AD795C","433029","0","FFFFFF",false)[0];
  assert.ok(!Object.entries(real).some(([k,v])=>/^[LR]_/.test(k)&&v==="433029"));
});

test("physical ratings respect positional speed limits and rare elite exceptions", () => {
  const profileCode=html.slice(html.indexOf("const POS_PROFILE ="),html.indexOf("const NBA_COUNTRY_COUNTS ="));
  const code=html.slice(html.indexOf("function generatePhysicalRatings("),html.indexOf("function colorLum("));
  const api=vm.runInNewContext(`${profileCode}
    let seed=1234567;
    const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
    function normalRandom(){return (rng()+rng()+rng()+rng()+rng()+rng()-3)*1.414}
    function clamp(v,min,max){return Math.max(min,Math.min(max,v))}
    ${code}
    ({generate:generatePhysicalRatings,profiles:POS_PROFILE})`);
  const mins=[12,12,12,10,10,10,8,8,8], maxes=[20,19,18,17,16,15,14,13,12];
  for(let position=0;position<9;position++){
    let boost=0,eliteSpeed=0,eliteStrength=0;
    for(let i=0;i<120000;i++){
      const p=api.profiles[position];
      const result=api.generate(position,(p[0]+p[1])/2,(p[2]+p[3])/2,p);
      assert.ok(result.SPD>=mins[position]&&result.SPD<=Math.min(20,maxes[position]+(position===0||position===2?0:2)));
      assert.ok(result.STR>=8&&result.STR<=20&&result.STA>=8&&result.STA<=20);
      if(result.SPD>maxes[position])boost++;
      if(result.SPD===20)eliteSpeed++;
      if(result.STR===20)eliteStrength++;
    }
    if(position===0||position===2)assert.equal(boost,0);
    else assert.ok(boost>0&&boost<3000,`position ${position}: ${boost}`);
    if(position>1)assert.equal(eliteSpeed,0);
    else assert.ok(eliteSpeed>0&&eliteSpeed<600);
    if(position!==8)assert.equal(eliteStrength,0);
    else assert.ok(eliteStrength>0&&eliteStrength<600);
  }
});

test("generated stamina averages 8 across positions and dimensions", () => {
  const profileCode=html.slice(html.indexOf("const POS_PROFILE ="),html.indexOf("const NBA_COUNTRY_COUNTS ="));
  const normal=html.slice(html.indexOf("function normalRandom()"),html.indexOf("function weightedChoice("));
  const physical=html.slice(html.indexOf("function generatePhysicalRatings("),html.indexOf("function colorLum("));
  const api=vm.runInNewContext(`${profileCode}
    let seed=1234567;
    const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
    function clamp(v,min,max){return Math.max(min,Math.min(max,v))}
    ${normal}
    ${physical}
    ({generate:generatePhysicalRatings,profiles:POS_PROFILE})`);
  for(let position=0;position<9;position++){
    const p=api.profiles[position];
    for(const weight of [p[2],(p[2]+p[3])/2,p[3]]){
      let total=0;
      for(let i=0;i<20000;i++) total+=api.generate(position,(p[0]+p[1])/2,weight,p).STA/2;
      assert.ok(Math.abs(total/20000-8)<0.03,`position ${position}, weight ${weight}: ${total/20000}`);
    }
  }
});

test("historical appearance colors are grayscale and era rules follow league adoption", () => {
  const code=html.slice(html.indexOf("function grayscalePlayerAppearance("),html.indexOf("function makePlayer("));
  const api=vm.runInNewContext(`
    const ATTRS=["LAY","DNK","INS","MID","TPT","FTS","DRB","PAS","ORE","DRE","STL","BLK"].map(x=>[x,x]);
    const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
    const document={getElementById:()=>null};
    ${html.slice(html.indexOf("function budgetForStars("),html.indexOf("function starText("))}
    function colorLum(hex){const c=[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16));return .299*c[0]+.587*c[1]+.114*c[2]}
    ${code}
    ({gray:grayscalePlayerAppearance,era:applyEraRules,attrs:ATTRS})`);
  const appearance=api.gray({skinC:"A06030",eyeC:"132D44",browC:"141020",hairC:"602040",fHairC:"202020",
    accessories:[{L_Elbow:"PRI",R_Elbow:"E37033",headAcc:"0018",headAccC:"SEC",shoeC:"DBE0E7",laceC:"FFFFFF",soleC:"TER"}]});
  for(const field of ["skinC","eyeC","browC","hairC","fHairC"])
    assert.match(appearance[field],/^([0-9A-F]{2})\1\1$/);
  for(const field of ["L_Elbow","R_Elbow","headAccC","shoeC","laceC","soleC"])
    assert.match(appearance.accessories[0][field],/^([0-9A-F]{2})\1\1$/);
  assert.equal(appearance.accessories[0].headAcc,"0018");
  const make=()=>({attributes:Object.fromEntries(api.attrs.map(([code])=>[code,[10,14]])),tendencies:{},skills:[{id:"HIG"}]});
  const before=make();api.era(before,"draft","0",1978);
  assert.deepEqual(Array.from(before.attributes.TPT),[2,2]);assert.equal(before.tendencies.threePoint,-5);
  const after=make();api.era(after,"draft","0",1979);assert.deepEqual(after.attributes.TPT,[10,14]);
  const banned=make();api.era(banned,"freshman","0",1975);
  assert.deepEqual(Array.from(banned.attributes.DNK),[2,2]);assert.equal(banned.tendencies.dunk,-5);
  assert.equal(banned.skills.length,0);
  assert.equal(banned.currentPoints,api.attrs.length*8-16);
  const legal=make();api.era(legal,"freshman","0",1976);assert.deepEqual(legal.attributes.DNK,[10,14]);
  const women=make();api.era(women,"freshman","1",1986);assert.deepEqual(Array.from(women.attributes.TPT),[2,2]);
  const womenLater=make();api.era(womenLater,"freshman","1",1987);assert.deepEqual(womenLater.attributes.TPT,[10,14]);
});

test("historical roster reference preserves sample-derived tendencies and appearance", () => {
  const script=fs.readFileSync(path.join(__dirname,"..","data/historical-reference.js"),"utf8");
  const context={window:{}};
  vm.runInNewContext(script,context);
  const ref=context.window.HOOPLAND_HISTORICAL_REFERENCE;
  assert.equal(ref.season,"1965-66");
  assert.equal(ref.calibration.reduce((sum,g)=>sum+g.n,0),33);
  assert.equal(ref.appearances.billrussell.skinC,"5A5A5A");
  assert.equal(ref.calibration[0].tendencies.threePoint,-5);
});

test("archetype tendencies vary by player, favor the style and honor women's dunk limits", () => {
  const code=html.slice(html.indexOf("const ARCHETYPE_TENDENCY_BIAS"),html.indexOf("function calibratedTendencies("));
  const age=html.slice(html.indexOf("function generateRegressionAge("),html.indexOf("function generatePhysicalRatings("));
  const api=vm.runInNewContext(`
    let seed=99;
    const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
    const randomInteger=(min,max)=>min+Math.floor(rng()*(max-min+1));
    ${code}
    ${age}
    ({apply:applyArchetypeTendencies,age:generateRegressionAge})`);
  const base={dunk:0,floater:0,hook:0,post:0,twoPoint:0,threePoint:0,pumpFake:0,fades:0,pass:0,lob:0,cross:0,
    spin:0,step:0,offReb:0,runPlay:0,defReb:0,takeCharge:0,stealOnBall:0,stealOffBall:0,block:0};
  const average=(arc,key)=>Array.from({length:400},()=>api.apply(base,arc)[key]).reduce((a,b)=>a+b)/400;
  assert.ok(average("Sharpshooter","threePoint")>average("Post Scorer","threePoint")+2);
  assert.ok(average("Post Scorer","post")>average("Sharpshooter","post")+2);
  assert.ok(average("Rim Protector","block")>average("Floor General","block")+1);
  assert.ok(new Set(Array.from({length:100},()=>api.apply(base,"Sharpshooter").threePoint)).size>2);
  for(let i=0;i<500;i++){
    const values=Object.values(api.apply({...base,dunk:5,pass:5,threePoint:-5},"Sharpshooter"));
    assert.ok(values.every(value=>Number.isInteger(value)&&value>=-5&&value<=5));
    assert.equal(api.apply({...base,dunk:5},"Slasher","1",false).dunk,-5);
    assert.ok(api.apply({...base,dunk:5},"Slasher","1",true).dunk<=0);
    const regression=api.age();
    assert.ok(Number.isInteger(regression)&&regression>=25&&regression<=32);
  }
});
