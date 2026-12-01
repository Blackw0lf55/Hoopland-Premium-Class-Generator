(function () {
  const $ = id => document.getElementById(id);
  const league = $("hlTeamLeague"), customLeague = $("hlTeamCustomLeague");
  const season = $("hlTeamSeason"), query = $("hlTeamQuery");
  const logoStyle = $("hlTeamLogoStyle");
  const search = $("hlTeamSearch"), status = $("hlTeamStatus");
  const results = $("hlTeamResults");
  const genders = {male:$("hlTeamMale"), female:$("hlTeamFemale")};
  const levels = {pro:$("hlTeamPro"), college:$("hlTeamCollege")};
  const leagues = {
    male:{
      pro:[["NBA",1946], ["ABA",1967,1975], ["NBA G League",2001], ["EuroLeague",2000],
        ["EuroCup",2002], ["NBL",1979], ["Liga ACB",1983], ["B.League",2016]],
      college:[["NCAAM",1906], ["NAIA Men",1937], ["NJCAA Men",1947], ["U SPORTS Men",1962]]
    },
    female:{
      pro:[["WNBA",1997], ["EuroLeague Women",1958], ["EuroCup Women",2002],
        ["WNBL",1981], ["Liga Femenina Endesa",1964]],
      college:[["NCAAW",1981], ["NAIA Women",1980], ["NJCAA Women",1974], ["U SPORTS Women",1971]]
    }
  };
  // Leagues played within one calendar year; all other listed leagues span two.
  const SINGLE_YEAR = new Set(["WNBA"]);
  let gender = "male", level = "pro";
  let generation = 0, shown = null;

  function clear() {
    generation++;
    status.textContent = "";
    results.replaceChildren();
    shown = null;
  }

  function text(tag, value) {
    const element = document.createElement(tag);
    element.textContent = value;
    return element;
  }

  function updateLeagues() {
    league.replaceChildren();
    const placeholder = text("option", "Select a league");
    placeholder.value = "";
    league.append(placeholder);
    for (const [name] of leagues[gender][level]) {
      const option = text("option", name);
      option.value = name;
      league.append(option);
    }
    const other = text("option", "Other league");
    other.value = "__other__";
    league.append(other);
    league.value = "";
    $("hlTeamCustomLeagueSlot").hidden = true;
    updateYears();
    clear();
  }

  function updateYears() {
    season.replaceChildren();
    const placeholder = text("option", "Select a year");
    placeholder.value = "";
    season.append(placeholder);
    const selected = leagues[gender][level].find(([name]) => name === league.value);
    const currentYear = Math.min(new Date().getFullYear(), 2100);
    const range = selected || (league.value === "__other__" ? ["Other",1900] : null);
    season.disabled = !range;
    $("hlTeamYearHint").textContent = !range ? "Select a league first. Two-year seasons are labeled like 1995-96."
      : league.value === "__other__" ? "Years for other leagues are not verified. Enter the starting year of two-year seasons."
      : "Years follow league history, not roster availability. Two-year seasons are labeled like 1995-96.";
    if (range) {
      for (let year = Math.min(range[2] ?? currentYear, currentYear); year >= range[1]; year--) {
        // U SPORTS cancelled the 2020-21 national championships and most conference play.
        if (range[0].startsWith("U SPORTS") && year === 2020) continue;
        const spans = league.value !== "__other__" && !SINGLE_YEAR.has(range[0]);
        const option = text("option", spans ? `${year}-${String(year + 1).slice(-2)}` : String(year));
        option.value = String(year);
        season.append(option);
      }
    }
    season.value = "";
  }

  for (const [value, button] of Object.entries(genders)) {
    button.addEventListener("click", () => {
      if (gender === value) return;
      gender = value;
      for (const [name, item] of Object.entries(genders)) item.setAttribute("aria-pressed", String(name === gender));
      updateLeagues();
    });
  }
  for (const [value, button] of Object.entries(levels)) {
    button.addEventListener("click", () => {
      if (level === value) return;
      level = value;
      for (const [name, item] of Object.entries(levels)) item.setAttribute("aria-pressed", String(name === level));
      updateLeagues();
    });
  }
  league.addEventListener("change", () => {
    $("hlTeamCustomLeagueSlot").hidden = league.value !== "__other__";
    updateYears();
    clear();
  });
  updateLeagues();

  function hostedImage(source) {
    let url;
    try { url = new URL(source, location.origin); } catch { return ""; }
    return url.origin === location.origin && /^\/api\/team-image\/[a-f0-9]{64}$/.test(url.pathname) &&
      !url.search && !url.hash ? url.href : "";
  }

  function openReview() {
    if (shown) window.hlOpenTeamReview(shown.team, shown.gender, shown.level, shown.title);
  }

  async function getLibrary(params) {
    const response = await fetch("/api/team-library?" + new URLSearchParams(params), {cache:"no-store"});
    const body = await response.json();
    if (!response.ok || !body.ok) throw new Error(body.error || `HTTP ${response.status}`);
    return body;
  }

  async function showTeam(name, selectedCollection, selection) {
    const current = ++generation;
    const {team} = await getLibrary({collection:selectedCollection, team:name});
    if (current !== generation) return;
    if (!team || !Array.isArray(team.roster)) throw new Error("This team is no longer available.");
    const teamName = `${team.city} ${team.name}`.trim();
    const years = selectedCollection.match(/(\d{4}(?:-\d{4})?)$/);
    const resultTitle = $("hlTeamResultTitle");
    resultTitle.replaceChildren(text("div", years ? years[1] : selection.season),
      text("div", selection.league), text("div", teamName));
    const logo = hostedImage(team._hlLogoStyles?.[selection.logoStyle]?.logoURL);
    const selectedTeam = {...team,logoURL:logo};
    const button = $("hlTeamLogoButton");
    const logoStatus = $("hlTeamLogoStatus");
    logoStatus.textContent = logo ? "" : `No ${selection.logoStyle} logo is available for this team.`;
    button.replaceChildren();
    if (logo) {
      const img = document.createElement("img");
      img.alt = `${teamName} logo. View roster`;
      img.src = logo;
      img.style.width = "100%";
      img.style.maxWidth = "256px";
      img.addEventListener("error", () => {
        if (current !== generation) return;
        selectedTeam.logoURL = "";
        button.replaceChildren(text("span", "VIEW ROSTER"));
        logoStatus.textContent = `The ${selection.logoStyle} logo could not be loaded.`;
      });
      button.append(img);
    } else {
      button.append(text("span", "VIEW ROSTER"));
    }
    shown = {team:selectedTeam, gender:selection.gender, level:selection.level, title:teamName.toUpperCase()};
    window.hlShowPage(-4, false);
  }

  async function runSearch() {
    clear();
    const selectedLeague = league.value === "__other__" ? customLeague.value.trim() : league.value;
    const selectedSeason = season.value.trim();
    const term = query.value.normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
    if (!selectedLeague || !selectedSeason || !term) {
      status.textContent = "Enter a league, season and team name.";
      return;
    }
    if (!["pixel","realistic"].includes(logoStyle.value)) {
      status.textContent = "Select a logo style.";
      return;
    }
    const selection = {league:selectedLeague, season:selectedSeason, gender, level, logoStyle:logoStyle.value};
    const current = generation;
    try {
      const collections = [`${selectedLeague} ${selectedSeason}`,
        `${selectedLeague} ${selectedSeason}-${Number(selectedSeason) + 1}`];
      const found = await Promise.all(collections.map(selectedCollection =>
        getLibrary({collection:selectedCollection}).then(data => ({selectedCollection,data}))));
      if (current !== generation) return;
      const matches = found.flatMap(({selectedCollection,data}) => {
        if (!Array.isArray(data.teams)) throw new Error("Invalid team library response.");
        return data.teams.filter(team =>
          `${team.city} ${team.name}`.normalize("NFKC").toLowerCase().replace(/\s+/g," ").includes(term))
          .map(team => ({team,selectedCollection}));
      });
      if (!matches.length) {
        status.textContent = "No matching imported team found. External roster search is not available yet.";
        return;
      }
      if (matches.length === 1) {
        const [{team,selectedCollection}] = matches;
        await showTeam(`${team.city} ${team.name}`.trim(), selectedCollection, selection);
        return;
      }
      const showCollection = new Set(matches.map(match => match.selectedCollection)).size > 1;
      for (const {team,selectedCollection} of matches) {
        const name = `${team.city} ${team.name}`.trim();
        const button = text("button", showCollection ? `${name} (${selectedCollection})` : name);
        button.type = "button";
        button.className = "secondary";
        button.addEventListener("click", () => load(button, () => showTeam(name, selectedCollection, selection)));
        results.append(button);
      }
      status.textContent = `Found ${matches.length} imported teams. Select one.`;
    } catch (error) {
      if (current === generation) status.textContent = `Team search failed: ${error.message}`;
    }
  }

  async function load(button, work) {
    try {
      await window.hlWithLoading(button, work);
    } catch (error) {
      status.textContent = `Team lookup failed: ${error.message}`;
    }
  }

  search.addEventListener("click", () => load(search, runSearch));
  $("hlTeamLogoButton").addEventListener("click", openReview);
  $("hlTeamResultBack").addEventListener("click", () => window.hlShowPage(-3, true));
  customLeague.addEventListener("input", clear);
  season.addEventListener("change", clear);
  logoStyle.addEventListener("change", clear);
  query.addEventListener("input", clear);
  $("hlTeamBack").addEventListener("click", clear);
})();
