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
    "hlTeamResults", "hlTeamBack", "hlTeamResultTitle", "hlTeamLogoButton", "hlTeamResultBack"];
  const elements = Object.fromEntries(ids.map(id => [id, new Element()]));
  const win = {pages:[], reviews:[],
    hlWithLoading: (button, work) => work(),
    hlShowPage(page, back) { this.pages.push([page, back]); },
    hlOpenTeamReview(...args) { this.reviews.push(args); }};
  elements.win = win;
  vm.runInNewContext(script, {
    window: win,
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

test("loads a single match, shows year/league/team with a logo button, then opens the roster", async () => {
  const calls = [];
  const url = `https://example.test/api/team-image/${"a".repeat(64)}`;
  const team = {city:"Chicago", name:"Bulls", logoURL:url, court:{}, roster:[{fn:"Michael",ln:"Jordan"}]};
  const elements = setup(async request => {
    const params = new URL(request, "https://example.test").searchParams;
    calls.push(Object.fromEntries(params));
    return Response.json(params.has("team") ? {ok:true, team}
      : {ok:true, teams:params.get("collection").includes("-") ? [{city:"Chicago",name:"Bulls"},{city:"Boston",name:"Celtics"}] : []});
  });
  selectLeague(elements, "__other__", 1995);
  elements.hlTeamCustomLeague.value = "Any League";
  elements.hlTeamQuery.value = "BULLS";
  await elements.hlTeamSearch.click();
  assert.deepEqual(calls, [{collection:"Any League 1995"}, {collection:"Any League 1995-1996"},
    {collection:"Any League 1995-1996",team:"Chicago Bulls"}]);
  assert.deepEqual(elements.win.pages, [[-4, false]]);
  assert.deepEqual(elements.hlTeamResultTitle.children.map(child => child.textContent),
    ["1995-1996", "Any League", "Chicago Bulls"]);
  assert.equal(elements.hlTeamLogoButton.children[0].src, url);
  elements.hlTeamLogoButton.click();
  assert.deepEqual(elements.win.reviews, [[team, "male", "pro", "CHICAGO BULLS"]]);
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
  assert.equal(elements.hlTeamLogoButton.children[0].tag, "span");
});

test("gender and level filter leagues and constrain year choices", () => {
  const elements = setup(async () => { throw new Error("Unexpected request"); });
  const options = element => element.children.map(child => child.value);
  assert.ok(options(elements.hlTeamLeague).includes("NBA"));
  assert.ok(!options(elements.hlTeamLeague).includes("WNBA"));
  selectLeague(elements, "ABA", 1975);
  assert.equal(elements.hlTeamSeason.children[1].value, "1975");
  assert.equal(elements.hlTeamSeason.children[1].textContent, "1975-76");
  assert.equal(elements.hlTeamSeason.children.at(-1).value, "1967");
  elements.hlTeamFemale.click();
  assert.equal(elements.hlTeamFemale.attributes["aria-pressed"], "true");
  assert.equal(elements.hlTeamMale.attributes["aria-pressed"], "false");
  assert.equal(elements.hlTeamSeason.disabled, true);
  assert.ok(options(elements.hlTeamLeague).includes("WNBA"));
  assert.ok(!options(elements.hlTeamLeague).includes("NBA"));
  selectLeague(elements, "WNBA", 2020);
  assert.equal(elements.hlTeamSeason.children.at(-1).value, "1997");
  assert.equal(elements.hlTeamSeason.children.at(-1).textContent, "1997");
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
  assert.deepEqual(elements.win.pages, []);
});
