(function () {
  const $ = id => document.getElementById(id);
  const collection = $("hlTeamCollection"), query = $("hlTeamQuery");
  const search = $("hlTeamSearch"), status = $("hlTeamStatus");
  const results = $("hlTeamResults"), preview = $("hlTeamPreview");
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
    const selectedCollection = collection.value.trim();
    const term = query.value.normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
    if (!selectedCollection || !term) {
      status.textContent = "Enter a league, season and team name.";
      return;
    }
    const current = generation;
    status.textContent = "Searching imported teams...";
    try {
      const data = await getLibrary({collection:selectedCollection});
      if (current !== generation) return;
      if (!Array.isArray(data.teams)) throw new Error("Invalid team library response.");
      const matches = data.teams.filter(team =>
        `${team.city} ${team.name}`.normalize("NFKC").toLowerCase().replace(/\s+/g," ").includes(term));
      if (!matches.length) {
        status.textContent = "No matching imported team found. External roster search is not available yet.";
        return;
      }
      for (const team of matches) {
        const name = `${team.city} ${team.name}`.trim();
        const button = text("button", name);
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
  collection.addEventListener("input", clear);
  query.addEventListener("input", clear);
  $("hlTeamBack").addEventListener("click", clear);
})();
