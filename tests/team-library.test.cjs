const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const {webcrypto}=require("node:crypto");
const {deflateSync}=require("node:zlib");

function png(width,height,color=0) {
  const chunk=(type,data)=>{
    const name=Buffer.from(type), size=Buffer.alloc(4), checksum=Buffer.alloc(4);
    size.writeUInt32BE(data.length);
    let crc=0xffffffff;
    for (const byte of Buffer.concat([name,data])) {
      crc^=byte;
      for (let bit=0;bit<8;bit++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    checksum.writeUInt32BE((crc^0xffffffff)>>>0);
    return Buffer.concat([size,name,data,checksum]);
  };
  const header=Buffer.alloc(13);
  header.writeUInt32BE(width,0);header.writeUInt32BE(height,4);
  header[8]=8;header[9]=6;
  const pixels=Buffer.alloc((width*4+1)*height,color);
  for(let row=0;row<height;row++) pixels[row*(width*4+1)]=0;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",header),
    chunk("IDAT",deflateSync(pixels)),chunk("IEND",Buffer.alloc(0))]);
}

function namespace(Class) {
  const objects=new Map();
  return {idFromName:name=>name,get:id=>{
    if (!objects.has(id)) {
      const values=new Map();
      let lock=Promise.resolve();
      const storage={get:async key=>structuredClone(values.get(key)),put:async(key,value)=>values.set(key,structuredClone(value)),
        transaction:fn=>{const task=lock.then(()=>fn(storage));lock=task.catch(()=>{});return task;}};
      objects.set(id,new Class({storage}));
    }
    return {fetch:(url,init)=>objects.get(id).fetch(new Request(url,init))};
  }};
}

function bucket() {
  const values=new Map();
  let version=0;
  return {
    async head(key) { return values.get(key) || null; },
    async get(key) {
      const value=values.get(key);
      return value && {etag:value.etag,httpMetadata:value.httpMetadata,body:value.body,
        json:async()=>JSON.parse(new TextDecoder().decode(value.body))};
    },
    async put(key,body,options={}) {
      const existing=values.get(key);
      if (options.onlyIf?.etagMatches && existing?.etag!==options.onlyIf.etagMatches) return null;
      if (options.onlyIf instanceof Headers && options.onlyIf.get("if-none-match")==="*" && existing) return null;
      const bytes=typeof body==="string" ? new TextEncoder().encode(body) : new Uint8Array(body);
      const value={body:bytes,etag:String(++version),httpMetadata:options.httpMetadata};
      values.set(key,value);
      return value;
    }
  };
}

test("team records retain complete data, merge missing fields and minimize player ratings per season",async()=>{
  const {default:worker,TeamLibrary}=await import("../location-worker.js");
  const env={TEAM_LIBRARY:namespace(TeamLibrary),TEAM_IMAGES:{head:async()=>({})}};
  const url=collection=>"https://example.test/api/team-library?"+new URLSearchParams({collection,team:"Los Angeles Lakers"});
  const player=(lay,extra={})=>({fn:"LeBron",ln:"James",attributes:{TPT:lay},...extra});
  const logo=`https://example.test/api/team-image/${"a".repeat(64)}`;
  const court=`https://example.test/api/team-image/${"b".repeat(64)}`;
  const alternate=`https://example.test/api/team-image/${"c".repeat(64)}`;
  const first={city:"Los Angeles",name:"Lakers",logoURL:logo,court:{overlayURL:court},roster:[player([16,18],{age:30})],
    frontOffice:{staff:[{fn:"First",ln:"Coach",pos:1}]}};
  const second={city:"Los Angeles",name:"Lakers",logoURL:alternate,court:{overlayURL:alternate,outerWood:2},
    roster:[player([12,19],{age:31,appearance:{hair:"0001"}}),{fn:"New",ln:"Player"}],
    frontOffice:{staff:[{fn:"First",ln:"Coach",pos:2,age:40},{fn:"Second",ln:"Coach"}]}};
  const put=(collection,data,origin="https://example.test")=>worker.fetch(new Request(url(collection),{
    method:"PUT",headers:{origin,"content-type":"application/json"},body:JSON.stringify(data)}),env);
  assert.equal((await put("NBA 2026-27",first,"https://other.test")).status,403);
  assert.equal((await put("NBA 2026-2028",first)).status,400);
  assert.equal((await put("NBA 2026-27",first)).status,200);
  assert.equal((await put("NBA 2026-2027",second)).status,200);
  const result=await (await worker.fetch(new Request(url("NBA 2026-27")),env)).json();
  assert.equal(result.team.logoURL,logo);
  assert.deepEqual(result.team.court,{overlayURL:court,outerWood:2});
  assert.deepEqual(result.team.roster[0].attributes.TPT,[12,18]);
  assert.equal(result.team.roster[0].age,30);
  assert.equal(result.team.roster[0].appearance.hair,"0001");
  assert.equal(result.team.roster.length,2);
  assert.equal(result.team.frontOffice.staff[0].age,40);
  assert.equal(result.team.frontOffice.staff[0].pos,1);
  assert.equal(result.team.frontOffice.staff.length,2);
  const list=await (await worker.fetch(new Request("https://example.test/api/team-library?collection=NBA+2026-27"),env)).json();
  assert.deepEqual(list.teams,[{city:"Los Angeles",name:"Lakers"}]);
  assert.equal((await (await worker.fetch(new Request(url("NBA 2027-28")),env)).json()).team,null);
  assert.equal((await put("NBA 2026-27",{...first,roster:[player([2,4]),player([2,4])]})).status,400);
  assert.equal((await put("NBA 2026-27",{...first,logoURL:"https://evil.example/logo.png"})).status,400);
});

test("Dropbox images are validated, content-addressed and subject to an atomic bucket quota",async()=>{
  const {default:worker}=await import("../location-worker.js");
  const originalFetch=global.fetch, originalCrypto=global.crypto;
  const bytes=new Uint8Array([137,80,78,71,13,10,26,10,1,2,3,4]);
  global.crypto=webcrypto;
  global.fetch=async url=>{
    assert.match(String(url),/^https:\/\/www\.dropbox\.com\//);
    return new Response(bytes);
  };
  try {
    const env={TEAM_IMAGES:bucket(),TEAM_IMAGE_LIMIT_BYTES:String(bytes.length)};
    const post=source=>worker.fetch(new Request("https://example.test/api/team-image",{method:"POST",
      headers:{origin:"https://example.test","content-type":"application/json"},body:JSON.stringify({url:source})}),env);
    const one=await (await post("https://www.dropbox.com/file")).json();
    assert.equal(one.ok,true);
    const image=await worker.fetch(new Request(one.url),env);
    assert.equal(image.headers.get("content-type"),"image/png");
    assert.deepEqual(new Uint8Array(await image.arrayBuffer()),bytes);
    assert.equal((await post("https://www.dropbox.com/again")).status,200);
    global.fetch=async()=>new Response(new Uint8Array([137,80,78,71,13,10,26,10,9]));
    assert.match((await (await post("https://www.dropbox.com/different")).json()).error,/limit reached/);
    assert.match((await (await post("https://example.com/image.png")).json()).error,/Dropbox/);
    global.fetch=async()=>new Response("not an image");
    assert.match((await (await post("https://www.dropbox.com/bad")).json()).error,/supported PNG/);
  } finally {global.fetch=originalFetch;global.crypto=originalCrypto;}
});

test("concurrent distinct images cannot exceed the shared bucket cap",async()=>{
  const {default:worker}=await import("../location-worker.js");
  const originalFetch=global.fetch, originalCrypto=global.crypto;
  global.crypto=webcrypto;
  global.fetch=async url=>new Response(new Uint8Array([137,80,78,71,13,10,26,10,String(url).includes("first")?1:2]));
  try {
    const env={TEAM_IMAGES:bucket(),TEAM_IMAGE_LIMIT_BYTES:"9"};
    const post=path=>worker.fetch(new Request("https://example.test/api/team-image",{method:"POST",
      headers:{origin:"https://example.test","content-type":"application/json"},
      body:JSON.stringify({url:`https://www.dropbox.com/${path}`})}),env);
    const results=await Promise.all([post("first"),post("second")]);
    assert.deepEqual(results.map(r=>r.status).sort(),[200,422]);
    assert.match((await results.find(r=>r.status===422).json()).error,/limit reached/);
  } finally {global.fetch=originalFetch;global.crypto=originalCrypto;}
});

test("direct logo uploads require a valid 256×256 PNG and retain the original pixels",async()=>{
  const {default:worker}=await import("../location-worker.js");
  const originalCrypto=global.crypto;
  global.crypto=webcrypto;
  try {
    const env={TEAM_IMAGES:bucket(),TEAM_IMAGE_LIMIT_BYTES:"1000000"};
    const post=(body,origin="https://example.test")=>worker.fetch(new Request("https://example.test/api/team-image",{
      method:"POST",headers:{origin,"content-type":"image/png"},body}),env);
    const valid=png(256,256);
    const uploaded=await (await post(valid)).json();
    assert.equal(uploaded.ok,true);
    const image=await worker.fetch(new Request(uploaded.url),env);
    assert.deepEqual(Buffer.from(await image.arrayBuffer()),valid);
    assert.match((await (await post(png(255,256))).json()).error,/256×256/);
    const corrupt=Buffer.from(valid);
    corrupt[corrupt.length-1]^=1;
    assert.match((await (await post(corrupt)).json()).error,/checksum/);
    assert.equal((await post(valid,"https://other.example")).status,403);
  } finally {global.crypto=originalCrypto;}
});

test("approved logos are first-writer wins, scoped by team, style, year, gender and level",async()=>{
  const {default:worker,TeamLibrary}=await import("../location-worker.js");
  const originalCrypto=global.crypto;
  global.crypto=webcrypto;
  try {
    const env={TEAM_LIBRARY:namespace(TeamLibrary),TEAM_IMAGES:bucket(),TEAM_IMAGE_LIMIT_BYTES:"1000000"};
    const base="https://example.test";
    const collection="NBA 1995-1996",team="Chicago Bulls";
    const teamURL=base+"/api/team-library?"+new URLSearchParams({collection,team});
    const teamResponse=await worker.fetch(new Request(teamURL,{method:"PUT",headers:{origin:base,"content-type":"application/json"},
      body:JSON.stringify({city:"Chicago",name:"Bulls",roster:[]})}),env);
    assert.equal(teamResponse.status,200);
    const upload=async bytes=>(await (await worker.fetch(new Request(base+"/api/team-image",{
      method:"POST",headers:{origin:base,"content-type":"image/png"},body:bytes}),env)).json()).url;
    const first=await upload(png(256,256)), second=await upload(png(256,256,1));
    const url=(season="NBA 1995",gender="male",level="pro")=>base+"/api/team-logo?"+
      new URLSearchParams({collection:season,team,gender,level});
    const put=(image,style="pixel")=>worker.fetch(new Request(url(collection),{
      method:"PUT",headers:{origin:base,"content-type":"application/json"},
      body:JSON.stringify({style,logoURL:image,attribution:"Creator"})}),env);
    const [one,two]=await Promise.all([put(first),put(second)]);
    const saved=await Promise.all([one.json(),two.json()]);
    assert.equal(saved.filter(item=>item.created).length,1);
    assert.equal(saved[0].logo.logoURL,saved[1].logo.logoURL);
    const get=async address=>(await (await worker.fetch(new Request(address),env)).json()).logos;
    assert.equal((await get(url())).pixel.logoURL,saved[0].logo.logoURL);
    assert.deepEqual(await get(url("NBA 1996","male","pro")),{});
    assert.deepEqual(await get(url("NBA 1995","female","pro")),{});
    assert.deepEqual(await get(url("NBA 1995","male","college")),{});
    assert.equal((await put(second,"realistic")).status,200);
    assert.equal((await get(url())).realistic.logoURL,second);
    const invalid=await put("https://other.example/logo.png");
    assert.equal(invalid.status,400);
  } finally {global.crypto=originalCrypto;}
});

test("logos can be registered before a roster and remain isolated by season and identity",async()=>{
  const {default:worker,TeamLibrary}=await import("../location-worker.js");
  const originalCrypto=global.crypto;
  global.crypto=webcrypto;
  try {
    const env={TEAM_LIBRARY:namespace(TeamLibrary),TEAM_IMAGES:bucket(),TEAM_IMAGE_LIMIT_BYTES:"10000000"};
    const base="https://example.test";
    const upload=async bytes=>worker.fetch(new Request(base+"/api/team-image",{
      method:"POST",headers:{origin:base,"content-type":"image/png"},body:bytes}),env);
    const logo=await (await upload(png(256,256))).json();
    const url=(collection="NBA 1995-96",gender="male",level="pro")=>base+"/api/team-logo?"+
      new URLSearchParams({collection,team:"Chicago Bulls",gender,level});
    const put=(data,origin=base)=>worker.fetch(new Request(url(),{
      method:"PUT",headers:{origin,"content-type":"application/json"},body:JSON.stringify(data)}),env);
    const data={logoURL:logo.url,style:"pixel",attribution:"Logo artist"};
    assert.equal((await put({...data,attribution:""})).status,400);
    assert.equal((await put(data,"https://other.example")).status,403);
    const saved=await (await put(data)).json();
    assert.equal(saved.created,true);
    const get=async address=>(await (await worker.fetch(new Request(address),env)).json());
    assert.equal((await get(url("NBA 1995"))).logos.pixel.logoURL,logo.url);
    assert.deepEqual((await get(url("NBA 1996"))).logos,{});
    assert.deepEqual((await get(url("NBA 1995","female"))).logos,{});
    assert.deepEqual((await get(url("NBA 1995","male","college"))).logos,{});
  } finally {global.crypto=originalCrypto;}
});

test("import interface sends complete team data and reports image failures",async()=>{
  const html=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");
  const start=html.indexOf("async function importTeamLibrary(");
  const end=html.indexOf("function rosterCalibration(",start);
  const requests=[];
  const context=vm.createContext({URLSearchParams,structuredClone,fetch:async(url,options={})=>{
    requests.push({url,options});
    if (url.startsWith("/api/team-image")) return Response.json({ok:false,error:"Image unavailable"},{status:422});
    if (options.method==="PUT") return Response.json({ok:true});
    return Response.json({ok:true,team:null});
  }});
  const importTeams=vm.runInContext(html.slice(start,end)+"\nimportTeamLibrary",context);
  const team={city:"Test",name:"Team",roster:[],court:{overlayURL:"https://www.dropbox.com/court"}};
  const result=await importTeams({teams:[team]},"NBA 2026",()=>{});
  assert.equal(result.failed,1);
  assert.match(result.errors[0],/Image unavailable/);
  assert.equal(requests.some(r=>r.options.method==="PUT"),false);
  assert.equal(team.court.overlayURL,"https://www.dropbox.com/court");
});

test("imports both logo styles independently without labeling an older logo",async()=>{
  const {default:worker,TeamLibrary}=await import("../location-worker.js");
  const env={TEAM_LIBRARY:namespace(TeamLibrary),TEAM_IMAGES:{head:async()=>({})}};
  const html=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");
  const code=html.slice(html.indexOf("async function importTeamLibrary("),html.indexOf("function rosterCalibration("));
  const logo=letter=>`https://example.test/api/team-image/${letter.repeat(64)}`;
  const collection="NBA 1995-96";
  const address="https://example.test/api/team-library?"+new URLSearchParams({collection,team:"Test Team"});
  const put=team=>worker.fetch(new Request(address,{method:"PUT",headers:{origin:"https://example.test","content-type":"application/json"},body:JSON.stringify(team)}),env);
  await put({city:"Test",name:"Team",roster:[],logoURL:logo("a")});
  const uploads=[];
  const context=vm.createContext({URLSearchParams,structuredClone,fetch:async(url,options={})=>{
    if(url==="/api/team-image"){
      const source=JSON.parse(options.body).url;
      uploads.push(source);
      return Response.json({ok:true,url:logo(source.endsWith("pixel")?"b":"c")});
    }
    return worker.fetch(new Request(new URL(url,"https://example.test"),{
      ...options,headers:{...options.headers,origin:"https://example.test"}
    }),env);
  }});
  const importTeams=vm.runInContext(code+"\nimportTeamLibrary",context);
  const file=style=>({teams:[{city:"Test",name:"Team",roster:[],logoURL:`https://www.dropbox.com/${style}`}]});
  for(const style of ["pixel","realistic","pixel"]){
    const result=await importTeams(file(style),collection,()=>{},style);
    assert.equal(result.failed,0);
  }
  assert.deepEqual(uploads,["https://www.dropbox.com/pixel","https://www.dropbox.com/realistic"]);
  const stored=(await (await worker.fetch(new Request(address),env)).json()).team;
  assert.equal(stored.logoURL,logo("a"));
  assert.deepEqual(stored._hlLogoStyles,{pixel:{logoURL:logo("b")},realistic:{logoURL:logo("c")}});
  assert.equal((await importTeams(file("pixel"),collection,()=>{},"")).failed,1);
});
