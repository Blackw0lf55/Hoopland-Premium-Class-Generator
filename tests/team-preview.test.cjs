const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const script = fs.readFileSync(path.join(__dirname, "..", "team-preview.js"), "utf8");

function setup(fetch) {
  class Element {
    constructor(tag = "") { this.tag = tag; this.children = []; this.events = {}; this.style = {}; this.value = ""; }
    addEventListener(type, handler) { this.events[type] = handler; }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    click() { return this.events.click(); }
  }
  const ids = ["hlTeamCollection", "hlTeamQuery", "hlTeamSearch", "hlTeamStatus", "hlTeamResults", "hlTeamPreview", "hlTeamBack"];
  const elements = Object.fromEntries(ids.map(id => [id, new Element()]));
  vm.runInNewContext(script, {
    document: {
      getElementById: id => elements[id],
      createElement: tag => new Element(tag),
      createTextNode: value => ({textContent:value})
    },
    fetch, URL, URLSearchParams, location:{origin:"https://example.test"}
  });
  return elements;
}

test("searches any league and previews imported players and hosted images", async () => {
  const calls = [];
  const url = `https://example.test/api/team-image/${"a".repeat(64)}`;
  const elements = setup(async request => {
    const params = new URL(request, "https://example.test").searchParams;
    calls.push(Object.fromEntries(params));
    return Response.json(params.has("team") ? {ok:true, team:{
      city:"Chicago", name:"Bulls", logoURL:url, court:{}, roster:[{fn:"Michael",ln:"Jordan"}]
    }} : {ok:true, teams:[{city:"Chicago",name:"Bulls"},{city:"Boston",name:"Celtics"}]});
  });
  elements.hlTeamCollection.value = "Any League 1995-1996";
  elements.hlTeamQuery.value = "BULLS";
  await elements.hlTeamSearch.click();
  assert.equal(elements.hlTeamResults.children.length, 1);
  await elements.hlTeamResults.children[0].click();
  assert.deepEqual(calls, [{collection:"Any League 1995-1996"}, {collection:"Any League 1995-1996",team:"Chicago Bulls"}]);
  const preview = elements.hlTeamPreview.children;
  assert.equal(preview[0].textContent, "Chicago Bulls");
  assert.equal(preview[2].src, url);
  assert.equal(preview[3].children[0].textContent, "Not in the library.");
  assert.equal(preview[5].children[0].textContent, "Michael Jordan");
  preview[2].naturalWidth = 100;
  preview[2].naturalHeight = 100;
  preview[2].events.load();
  assert.match(preview[1].children[0].textContent, /required 256×256/);
});

test("reports lookup failures and ignores stale searches after the input changes", async () => {
  let resolve;
  const elements = setup(() => new Promise(done => { resolve = done; }));
  elements.hlTeamCollection.value = "College 2020";
  elements.hlTeamQuery.value = "Team";
  const pending = elements.hlTeamSearch.click();
  elements.hlTeamQuery.events.input();
  resolve(Response.json({ok:true, teams:[{city:"Test",name:"Team"}]}));
  await pending;
  assert.equal(elements.hlTeamResults.children.length, 0);
  assert.equal(elements.hlTeamStatus.textContent, "");

  const failing = setup(async () => Response.json({ok:false,error:"Library unavailable"}, {status:503}));
  failing.hlTeamCollection.value = "College 2020";
  failing.hlTeamQuery.value = "Team";
  await failing.hlTeamSearch.click();
  assert.match(failing.hlTeamStatus.textContent, /Library unavailable/);
});

test("does not load an image outside the hosted team image API", async () => {
  const elements = setup(async request => Response.json(String(request).includes("team=")
    ? {ok:true,team:{city:"Test",name:"Team",roster:[],logoURL:"https://other.example/logo.png"}}
    : {ok:true,teams:[{city:"Test",name:"Team"}]}));
  elements.hlTeamCollection.value = "College 2020";
  elements.hlTeamQuery.value = "Team";
  await elements.hlTeamSearch.click();
  await elements.hlTeamResults.children[0].click();
  const preview = elements.hlTeamPreview.children;
  assert.equal(preview[1].children[0].textContent, "Invalid hosted image URL.");
  assert.equal(preview.some(element => element.tag === "img"), false);
});
