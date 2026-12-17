const {test}=require("node:test");
const assert=require("node:assert/strict");

function row(name,team,year=2024) {
  const cells=Array(67).fill("0");
  cells[0]=`"${name.replaceAll('"','""')}"`;
  cells[1]=`"${team.replaceAll('"','""')}"`;
  cells[31]=String(year);
  return cells.join(",");
}

test("Bart Torvik checks a specific unambiguous team and caches validated CSV",async()=>{
  const {default:worker}=await import("../location-worker.js");
  const previous=global.fetch;
  let calls=0;
  global.fetch=async url=>{
    calls++;
    assert.match(String(url),/^https:\/\/barttorvik\.com\/getadvstats\.php\?year=2024&csv=1$/);
    return new Response([row("Alex \"Ace\" Example","Duke"),row("Sam Player","Duke"),
      row("Other Player","Other")].join("\r\n"),{status:200});
  };
  try {
    const get=query=>worker.fetch(new Request("https://example.test/api/bart-rosters?"+query),{});
    assert.equal((await get("year=2009&team=Duke")).status,400);
    const data=await (await get("year=2024&team=Duke")).json();
    assert.equal(data.team,"Duke");
    assert.deepEqual(data.players,['Alex "Ace" Example',"Sam Player"]);
    assert.equal((await get("year=2024&team=Other&team=Duke")).status,404);
    assert.equal(calls,1);
    assert.equal((await worker.fetch(new Request("https://example.test/api/bart-rosters",{method:"POST"}),{})).status,405);
  } finally {global.fetch=previous;}
});

test("women's and men's Bart Torvik seasons use separate endpoints and caches",async()=>{
  const {handleBartRosters}=await import("../bart-rosters.js");
  const previous=global.fetch;
  const urls=[];
  global.fetch=async url=>{
    urls.push(String(url));
    const women=String(url).includes("/ncaaw/");
    return new Response(row(women?"Woman Player":"Man Player","Example",2023));
  };
  try {
    const get=gender=>handleBartRosters(new Request(`https://example.test/?year=2023&team=Example&gender=${gender}`));
    assert.deepEqual((await (await get("women")).json()).players,["Woman Player"]);
    assert.deepEqual((await (await get("men")).json()).players,["Man Player"]);
    assert.equal(urls.length,2);
    assert.match(urls[0],/\/ncaaw\/getadvstats\.php/);
    assert.equal((await get("invalid")).status,400);
  } finally {global.fetch=previous;}
});

test("Bart Torvik accepts validated JSON player rows and rejects a different year",async()=>{
  const {handleBartRosters}=await import("../bart-rosters.js");
  const previous=global.fetch, previousError=console.error;
  const cells=Array(67).fill(0);
  cells[0]="Example Player";cells[1]="Duke";cells[31]=2021;
  global.fetch=async()=>new Response(JSON.stringify([cells]));
  console.error=()=>{};
  try {
    const get=year=>handleBartRosters(new Request(`https://example.test/?year=${year}&team=Duke&gender=women`));
    assert.equal((await get(2022)).status,502);
    assert.deepEqual((await (await get(2021)).json()).players,["Example Player"]);
  } finally {global.fetch=previous;console.error=previousError;}
});

test("Bart Torvik errors and malformed data are not treated as verified",async()=>{
  const {handleBartRosters}=await import("../bart-rosters.js");
  const previous=global.fetch, previousError=console.error;
  let text="not,player,data";
  global.fetch=async()=>new Response(text,{status:200});
  console.error=()=>{};
  try {
    const get=()=>handleBartRosters(new Request("https://example.test/?year=2025&team=Duke"));
    assert.equal((await get()).status,502);
    text=row("Example Player","Duke",2024);
    assert.equal((await get()).status,502);
    text=row("Example Player","Duke",2025);
    assert.equal((await get()).status,200);
  } finally {global.fetch=previous;console.error=previousError;}
});
