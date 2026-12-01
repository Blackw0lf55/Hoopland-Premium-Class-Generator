const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const script = fs.readFileSync(path.join(__dirname, "..", "team-preview.js"), "utf8");

function setup(fetch) {
  class Element {
    constructor(tag = "") { this.tag = tag; this.children = []; this.events = {}; this.style = {}; this.value = ""; this.attributes = {}; }
    addEventListener(type, handler) { this.events[type] = handler; }
    setAttribute(name, value) { this.attributes[name] = value; }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    click() { return this.events.click(); }
  }
  const ids = ["hlTeamLeague", "hlTeamCustomLeague", "hlTeamCustomLeagueSlot", "hlTeamSeason", "hlTeamYearHint",
    "hlTeamMale", "hlTeamFemale", "hlTeamPro", "hlTeamCollege", "hlTeamQuery", "hlTeamSearch", "hlTeamStatus",
    "hlTeamResults", "hlTeamPreview", "hlTeamBack"];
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

function selectLeague(elements, name, year) {
  elements.hlTeamLeague.value = name;
  elements.hlTeamLeague.events.change();
  elements.hlTeamSeason.value = String(year);
}

test("searches any league and previews imported players and hosted images", async () => {
  const calls = [];
  const url = `https://example.test/api/team-image/${"a".repeat(64)}`;
  const elements = setup(async request => {
    const params = new URL(request, "https://example.test").searchParams;
    calls.push(Object.fromEntries(params));
    return Response.json(params.has("team") ? {ok:true, team:{
      city:"Chicago", name:"Bulls", logoURL:url, court:{}, roster:[{fn:"Michael",ln:"Jordan"}]
    }} : {ok:true, teams:params.get("collection").includes("-") ? [{city:"Chicago",name:"Bulls"},{city:"Boston",name:"Celtics"}] : []});
  });
  selectLeague(elements, "__other__", 1995);
  elements.hlTeamCustomLeague.value = "Any League";
  elements.hlTeamQuery.value = "BULLS";
  await elements.hlTeamSearch.click();
  assert.equal(elements.hlTeamResults.children.length, 1);
  await elements.hlTeamResults.children[0].click();
  assert.deepEqual(calls, [{collection:"Any League 1995"}, {collection:"Any League 1995-1996"},
    {collection:"Any League 1995-1996",team:"Chicago Bulls"}]);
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
  const resolvers = [];
  const elements = setup(() => new Promise(done => { resolvers.push(done); }));
  selectLeague(elements, "NBA", 2020);
  elements.hlTeamQuery.value = "Team";
  const pending = elements.hlTeamSearch.click();
  elements.hlTeamQuery.events.input();
  for (const resolve of resolvers) resolve(Response.json({ok:true, teams:[{city:"Test",name:"Team"}]}));
  await pending;
  assert.equal(elements.hlTeamResults.children.length, 0);
  assert.equal(elements.hlTeamStatus.textContent, "");

  const failing = setup(async () => Response.json({ok:false,error:"Library unavailable"}, {status:503}));
  selectLeague(failing, "NBA", 2020);
  failing.hlTeamQuery.value = "Team";
  await failing.hlTeamSearch.click();
  assert.match(failing.hlTeamStatus.textContent, /Library unavailable/);
});

test("does not load an image outside the hosted team image API", async () => {
  const elements = setup(async request => {
    const params = new URL(request, "https://example.test").searchParams;
    return Response.json(params.has("team")
      ? {ok:true,team:{city:"Test",name:"Team",roster:[],logoURL:"https://other.example/logo.png"}}
      : {ok:true,teams:params.get("collection").includes("-") ? [] : [{city:"Test",name:"Team"}]});
  });
  selectLeague(elements, "NBA", 2020);
  elements.hlTeamQuery.value = "Team";
  await elements.hlTeamSearch.click();
  await elements.hlTeamResults.children[0].click();
  const preview = elements.hlTeamPreview.children;
  assert.equal(preview[1].children[0].textContent, "Invalid hosted image URL.");
  assert.equal(preview.some(element => element.tag === "img"), false);
});

test("gender and level filter leagues and constrain year choices", () => {
  const elements = setup(async () => { throw new Error("Unexpected request"); });
  const options = element => element.children.map(child => child.value);
  assert.ok(options(elements.hlTeamLeague).includes("NBA"));
  assert.ok(!options(elements.hlTeamLeague).includes("WNBA"));
  selectLeague(elements, "ABA", 1975);
  assert.equal(elements.hlTeamSeason.children[1].value, "1975");
  assert.equal(elements.hlTeamSeason.children.at(-1).value, "1967");
  elements.hlTeamFemale.click();
  assert.equal(elements.hlTeamFemale.attributes["aria-pressed"], "true");
  assert.equal(elements.hlTeamMale.attributes["aria-pressed"], "false");
  assert.equal(elements.hlTeamSeason.disabled, true);
  assert.ok(options(elements.hlTeamLeague).includes("WNBA"));
  assert.ok(!options(elements.hlTeamLeague).includes("NBA"));
  selectLeague(elements, "WNBA", 2020);
  assert.equal(elements.hlTeamSeason.children.at(-1).value, "1997");
  elements.hlTeamCollege.click();
  assert.ok(options(elements.hlTeamLeague).includes("NCAAW"));
  assert.ok(!options(elements.hlTeamLeague).includes("WNBA"));
  selectLeague(elements, "NCAAW", 2020);
  assert.equal(elements.hlTeamSeason.children.at(-1).value, "1981");
  selectLeague(elements, "U SPORTS Women", 2021);
  assert.ok(!options(elements.hlTeamSeason).includes("2020"));
  selectLeague(elements, "__other__", 2020);
  assert.equal(elements.hlTeamCustomLeagueSlot.hidden, false);
  assert.equal(elements.hlTeamSeason.children.at(-1).value, "1900");
  assert.match(elements.hlTeamYearHint.textContent, /not verified/);
});

test("shows separately named collections when both year formats match", async () => {
  const elements = setup(async () => Response.json({ok:true,teams:[{city:"Test",name:"Team"}]}));
  selectLeague(elements, "NBA", 1995);
  elements.hlTeamQuery.value = "Team";
  await elements.hlTeamSearch.click();
  assert.equal(elements.hlTeamResults.children[0].textContent, "Test Team (NBA 1995)");
  assert.equal(elements.hlTeamResults.children[1].textContent, "Test Team (NBA 1995-1996)");
});
