const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const script = fs.readFileSync(path.join(__dirname, "..", "team-preview.js"), "utf8");

function setup(fetch, savedLogos = {}) {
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
    "hlTeamBack", "hlTeamResultTitle", "hlTeamLogoButton", "hlTeamResultBack", "hlGenerateRoster",
    "hlTeamLogoStyle", "hlTeamLogoStatus", "hlTeamLogoCredit", "hlTeamCatalogStatus"];
  const elements = Object.fromEntries(ids.map(id => [id, new Element()]));
  const win = {pages:[], reviews:[], choices:[], loading:0,
    hlWithLoading(button, work) { this.loading++; return work(); },
    hlShowPage(page, back) { this.pages.push([page, back]); },
    hlChooseTeamLogo(choice) { this.choices.push(choice); },
    hlOpenTeamReview(...args) { this.reviews.push(args); }};
  elements.win = win;
  vm.runInNewContext(script, {
    window:win, document:{getElementById:id=>elements[id],createElement:tag=>new Element(tag)},
    fetch:(url,options)=>url.startsWith("/api/team-logo?") ? Promise.resolve(response({logos:savedLogos})) : fetch(url,options),
    URL, URLSearchParams, location:{origin:"https://example.test"}
  });
  return elements;
}

async function selectLeague(elements, name, year) {
  elements.hlTeamLeague.value = name;
  elements.hlTeamLeague.events.change();
  elements.hlTeamSeason.value = String(year);
  elements.hlTeamLogoStyle.value = "pixel";
  await elements.hlTeamSeason.events.change();
}

const logo = letter => `https://example.test/api/team-image/${letter.repeat(64)}`;
const response = body => Response.json({ok:true,...body});

test("lists imported teams from both season formats and generates the selected roster", async () => {
  const calls = [];
  const team = {city:"Chicago",name:"Bulls",logoURL:logo("a"),_hlLogoStyles:{pixel:{logoURL:logo("a")}},roster:[{fn:"Michael",ln:"Jordan"}]};
  const elements = setup(async request => {
    const params = new URL(request,"https://example.test").searchParams;
    calls.push(Object.fromEntries(params));
    if (params.has("team")) return response({team});
    return response({teams:params.get("collection").includes("-")
      ? [{city:"Chicago",name:"Bulls"},{city:"Boston",name:"Celtics"}] : [{city:"Chicago",name:"Bulls"}]});
  });
  await selectLeague(elements,"NBA",1995);
  assert.deepEqual(elements.hlTeamQuery.children.map(child=>child.textContent),
    ["Select a team","Boston Celtics (NBA 1995-1996)","Chicago Bulls (NBA 1995)","Chicago Bulls (NBA 1995-1996)"]);
  elements.hlTeamQuery.value = "1";
  await elements.hlTeamSearch.click();
  assert.deepEqual(calls, [{collection:"NBA 1995"},{collection:"NBA 1995-1996"},{collection:"NBA 1995",team:"Chicago Bulls"}]);
  assert.deepEqual(elements.win.pages,[[-4,false]]);
  assert.equal(elements.win.loading,1);
  assert.equal(elements.hlTeamLogoButton.children[0].src,logo("a"));
  elements.hlTeamLogoButton.click();
  assert.deepEqual(JSON.parse(JSON.stringify(elements.win.reviews)),[[team,"male","pro","CHICAGO BULLS"]]);
});

test("changing criteria clears old teams and ignores stale responses and errors", async () => {
  const pending = [];
  const elements = setup(() => new Promise(resolve=>pending.push(resolve)));
  const first = selectLeague(elements,"NBA",2020);
  elements.hlTeamSeason.value = "2021";
  const second = elements.hlTeamSeason.events.change();
  pending[2](response({teams:[{city:"New",name:"Team"}]}));
  pending[3](response({teams:[]}));
  await second;
  pending[0](Response.json({ok:false,error:"Old error"},{status:503}));
  pending[1](response({teams:[{city:"Old",name:"Team"}]}));
  await first;
  assert.deepEqual(elements.hlTeamQuery.children.map(item=>item.textContent),["Select a team","New Team"]);
  elements.hlTeamFemale.click();
  assert.equal(elements.hlTeamQuery.disabled,true);
  assert.equal(elements.hlTeamQuery.children.length,1);
});

test("empty catalog and failures are clearly reported", async () => {
  const empty = setup(async()=>response({teams:[]}));
  await selectLeague(empty,"NBA",2020);
  assert.equal(empty.hlTeamQuery.disabled,true);
  assert.match(empty.hlTeamCatalogStatus.textContent,/No teams have been imported/);
  const failing = setup(async()=>Response.json({ok:false,error:"Library unavailable"},{status:503}));
  await selectLeague(failing,"NBA",2020);
  assert.equal(failing.hlTeamQuery.disabled,true);
  assert.match(failing.hlTeamCatalogStatus.textContent,/Library unavailable/);
});

test("ignores an obsolete team lookup failure after changing the selection", async () => {
  let rejectTeam;
  const elements = setup(async request => {
    const params = new URL(request,"https://example.test").searchParams;
    if (params.has("team")) return new Promise((resolve,reject) => { rejectTeam=reject; });
    return response({teams:params.get("collection").includes("-") ? [] : [{city:"Test",name:"Team"}]});
  });
  await selectLeague(elements,"NBA",2020);
  elements.hlTeamQuery.value = "0";
  const pending = elements.hlTeamSearch.click();
  elements.hlTeamFemale.click();
  rejectTeam(new Error("Lookup failed"));
  await pending;
  assert.equal(elements.hlTeamStatus.textContent,"");
  assert.deepEqual(elements.win.pages,[]);
});

test("selected logo style is used; other and unlabeled logos are not substituted", async () => {
  const team = {city:"Test",name:"Team",roster:[],logoURL:logo("a"),
    _hlLogoStyles:{pixel:{logoURL:logo("a")},realistic:{logoURL:logo("b")}}};
  const elements = setup(async request => {
    const params = new URL(request,"https://example.test").searchParams;
    return response(params.has("team") ? {team} : {teams:params.get("collection").includes("-") ? [] : [{city:"Test",name:"Team"}]});
  });

  await selectLeague(elements,"NBA",2020);
  elements.hlTeamQuery.value = "0";
  elements.hlTeamLogoStyle.value = "realistic";
  await elements.hlTeamSearch.click();
  assert.equal(elements.hlTeamLogoButton.children[0].src,logo("b"));
  elements.hlTeamLogoButton.click();
  assert.equal(elements.win.reviews[0][0].logoURL,logo("b"));
  delete team._hlLogoStyles.realistic;
  await elements.hlTeamSearch.click();
  assert.equal(elements.win.choices.length,1);
  assert.equal(elements.win.choices[0].selection.logoStyle,"realistic");
  elements.win.choices[0].onReady(team,"realistic","No logo was saved.");
  assert.match(elements.hlTeamLogoStatus.textContent,/No logo was saved/);
  elements.hlTeamLogoButton.click();
  assert.equal(elements.win.reviews[1][0].logoURL,"");
});

test("approved season logo takes precedence over an older imported logo", async () => {
  const team={city:"Test",name:"Team",roster:[],_hlLogoStyles:{pixel:{logoURL:logo("a")}}};
  const elements=setup(async request=>{
    const params=new URL(request,"https://example.test").searchParams;
    return response(params.has("team")?{team}:{teams:params.get("collection").includes("-")?[]:[{city:"Test",name:"Team"}]});
  },{pixel:{logoURL:logo("b"),attribution:"Creator"}});
  await selectLeague(elements,"NBA",2020);
  elements.hlTeamQuery.value="0";
  await elements.hlTeamSearch.click();
  assert.equal(elements.hlTeamLogoButton.children[0].src,logo("b"));
  assert.equal(elements.hlTeamLogoCredit.textContent,"Creator");
  assert.equal(elements.win.choices.length,0);
});

test("custom leagues reload after their name changes and require a team and logo style", async () => {
  const elements = setup(async()=>response({teams:[{city:"Test",name:"Team"}]}));
  await selectLeague(elements,"__other__",2020);
  elements.hlTeamCustomLeague.value = "League";
  elements.hlTeamCustomLeague.events.input();
  await elements.hlTeamCustomLeague.events.change();
  assert.equal(elements.hlTeamQuery.disabled,false);
  await elements.hlTeamSearch.click();
  assert.match(elements.hlTeamStatus.textContent,/Select a league, year and team/);
  elements.hlTeamQuery.value = "0";
  elements.hlTeamLogoStyle.value = "";
  await elements.hlTeamSearch.click();
  assert.match(elements.hlTeamStatus.textContent,/Select a logo style/);
  elements.hlTeamCustomLeague.events.input();
  assert.equal(elements.hlTeamQuery.disabled,true);
});

test("gender and level filter leagues and constrain year choices", async () => {
  const elements = setup(async()=>response({teams:[]}));
  const options = element => element.children.map(child=>child.value);
  assert.ok(options(elements.hlTeamLeague).includes("NBA"));
  await selectLeague(elements,"ABA",1975);
  assert.equal(elements.hlTeamSeason.children[1].textContent,"1975-76");
  assert.equal(elements.hlTeamSeason.children.at(-1).value,"1967");
  elements.hlTeamFemale.click();
  assert.equal(elements.hlTeamFemale.attributes["aria-pressed"],"true");
  assert.ok(options(elements.hlTeamLeague).includes("WNBA"));
  await selectLeague(elements,"WNBA",2020);
  assert.equal(elements.hlTeamSeason.children.at(-1).textContent,"1997");
  elements.hlTeamCollege.click();
  assert.ok(options(elements.hlTeamLeague).includes("NCAAW"));
  await selectLeague(elements,"U SPORTS Women",2021);
  assert.ok(!options(elements.hlTeamSeason).includes("2020"));
});
