(function () {
  const $ = id => document.getElementById(id);
  const league = $("hlTeamLeague"), customLeague = $("hlTeamCustomLeague");
  const season = $("hlTeamSeason"), query = $("hlTeamQuery");
  const search = $("hlTeamSearch"), status = $("hlTeamStatus");
  const results = $("hlTeamResults"), preview = $("hlTeamPreview");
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
  let gender = "male", level = "pro";
  let generation = 0;

  function clear() {
    generation++;
    status.textContent = "";
    results.replaceChildren();
    preview.replaceChildren();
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
    $("hlTeamYearHint").textContent = !range ? "Select a league first. For seasons spanning two years, choose the starting year."
      : league.value === "__other__" ? "Years for other leagues are not verified. For a season spanning two years, choose its starting year."
      : "Years follow league history, not roster availability. For seasons spanning two years, choose the starting year.";
    if (range) {
      for (let year = Math.min(range[2] ?? currentYear, currentYear); year >= range[1]; year--) {
        // U SPORTS cancelled the 2020-21 national championships and most conference play.
        if (range[0].startsWith("U SPORTS") && year === 2020) continue;
        const option = text("option", String(year));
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

  function image(label, source, width, height) {
    const line = text("p", `${label}: `);
    if (!source) {
      line.append(document.createTextNode("Not in the library."));
      preview.append(line);
      return;
    }
    let url;
    try { url = new URL(source, location.origin); } catch { url = null; }
    if (!url || url.origin !== location.origin ||
        !/^\/api\/team-image\/[a-f0-9]{64}$/.test(url.pathname) || url.search || url.hash) {
      line.append(document.createTextNode("Invalid hosted image URL."));
      preview.append(line);
      return;
    }
    const img = document.createElement("img");
    img.alt = label;
    img.style.maxWidth = "100%";
    img.style.maxHeight = "180px";
    const details = text("span", "Loading image...");
    img.addEventListener("load", () => {
      details.textContent = `${img.naturalWidth}×${img.naturalHeight}` +
        (img.naturalWidth === width && img.naturalHeight === height ? "" : `; required ${width}×${height}`);
    });
    img.addEventListener("error", () => { details.textContent = "Image could not be loaded."; });
    img.src = url.href;
    line.append(details);
    preview.append(line, img);
  }

  async function getLibrary(params) {
    const response = await fetch("/api/team-library?" + new URLSearchParams(params), {cache:"no-store"});
    const body = await response.json();
    if (!response.ok || !body.ok) throw new Error(body.error || `HTTP ${response.status}`);
    return body;
  }

  async function showTeam(name, selectedCollection) {
    const current = ++generation;
    preview.replaceChildren();
    status.textContent = "Loading team...";
    try {
      const {team} = await getLibrary({collection:selectedCollection, team:name});
      if (current !== generation) return;
      if (!team || !Array.isArray(team.roster)) throw new Error("This team is no longer available.");
      preview.append(text("h3", `${team.city} ${team.name}`.trim()));
      image("Logo", team.logoURL, 256, 256);
      image("Court overlay", team.court?.overlayURL, 1024, 512);
      preview.append(text("h4", `Roster (${team.roster.length})`));
      const list = document.createElement("ul");
      for (const player of team.roster) list.append(text("li", `${player.fn} ${player.ln}`.trim()));
      preview.append(list);
      status.textContent = "Imported team data shown. Roster dates and image dimensions are not guaranteed.";
    } catch (error) {
      if (current === generation) status.textContent = `Team lookup failed: ${error.message}`;
    }
  }

  search.addEventListener("click", async () => {
    clear();
    const selectedLeague = league.value === "__other__" ? customLeague.value.trim() : league.value;
    const selectedSeason = season.value.trim();
    const term = query.value.normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
    if (!selectedLeague || !selectedSeason || !term) {
      status.textContent = "Enter a league, season and team name.";
      return;
    }
    const current = generation;
    status.textContent = "Searching imported teams...";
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
      const showCollection = new Set(matches.map(match => match.selectedCollection)).size > 1;
      for (const {team,selectedCollection} of matches) {
        const name = `${team.city} ${team.name}`.trim();
        const button = text("button", showCollection ? `${name} (${selectedCollection})` : name);
        button.type = "button";
        button.className = "secondary";
        button.addEventListener("click", () => showTeam(name, selectedCollection));
        results.append(button);
      }
      status.textContent = `Found ${matches.length} imported team${matches.length === 1 ? "" : "s"}. Select one to preview.`;
    } catch (error) {
      if (current === generation) status.textContent = `Team search failed: ${error.message}`;
    }
  });
  customLeague.addEventListener("input", clear);
  season.addEventListener("change", clear);
  query.addEventListener("input", clear);
  $("hlTeamBack").addEventListener("click", clear);
})();
