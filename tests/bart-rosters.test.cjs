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
