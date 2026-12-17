(function () {
  const league = document.getElementById("hlRosterLeague");
  const year = document.getElementById("hlRosterYear");
  const search = document.getElementById("hlRosterSearch");
  const school = document.getElementById("hlRosterSchool");
  const status = document.getElementById("hlRosterStatus");
  const players = document.getElementById("hlRosterPlayers");
  const generate = document.getElementById("hlRosterGenerate");
  const generatedList = document.getElementById("hlRosterGenerated");
  const exportButton = document.getElementById("hlRosterExport");
  const template = document.getElementById("hlRosterTemplate");
  const confirm = document.getElementById("hlRosterConfirm");
  let requestId = 0;
  let loaded = false;
  let sourcePlayers = [];
  let generatedPlayers = [];
  let teamOptions = [];
  const proLeagues = new Set(["nba","wnba","nba-development","nbl"]);
  const mensLeagues = new Set(["nba","nba-development","nbl","mens-college-basketball"]);

  function clearGenerated() {
    sourcePlayers = [];
    generatedPlayers = [];
    generate.disabled = true;
    exportButton.disabled = true;
    confirm.checked = false;
    generatedList.replaceChildren();
  }

  function reset(select, label) {
    select.replaceChildren(new Option(label, ""));
    select.disabled = true;
  }

  function filterTeams() {
    const query = search.value.trim().toLocaleLowerCase();
    const matches = teamOptions.filter(team=>team.name.toLocaleLowerCase().includes(query));
    reset(school,"Select a team");
    matches.forEach(team=>school.add(new Option(team.name,team.id)));
    school.disabled = !matches.length;
    status.textContent = matches.length ? "" : "No teams match this search.";
  }

  async function getData(params) {
    const path = league.value === "bundled" ? "/api/womens-college-team-rosters" : "/api/espn-team-rosters";
    if (league.value !== "bundled") params.set("league",league.value);
    const response = await fetch(path + "?" + params);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Roster request failed (HTTP ${response.status}).`);
    return data;
  }

  async function loadSeasons() {
    if (loaded) return;
    const id = ++requestId;
    status.textContent = "Loading seasons...";
    try {
      const data = await getData(new URLSearchParams());
      if (id !== requestId) return;
      if (!Array.isArray(data.years) || !data.years.length) throw new Error("No roster seasons are available.");
      reset(year,"Select a season");
      data.years.forEach(value=>year.add(new Option(value,value)));
      year.disabled = false;
      loaded = true;
      status.textContent = "";
    } catch (error) {
      if (id === requestId) status.textContent = error.message;
    }
  }
  document.getElementById("hlRosterPage").addEventListener("click",loadSeasons);

  league.addEventListener("change", async () => {
    ++requestId;
    loaded = false;
    clearGenerated();
    players.replaceChildren();
    reset(year,"Select a season");
    reset(school,"Select a team");
    search.value = "";
    search.disabled = true;
    teamOptions = [];
    if (league.value === "bundled") {
      await loadSeasons();
      return;
    }
    for (let value=new Date().getUTCFullYear()+1;value>=1900;value--) {
      year.add(new Option(String(value),String(value)));
    }
    year.disabled = false;
    loaded = true;
    status.textContent = "";
  });

  year.addEventListener("change", async () => {
    const id = ++requestId;
    clearGenerated();
    players.replaceChildren();
    reset(school,"Select a team");
    search.value = "";
    search.disabled = true;
    teamOptions = [];
    if (!year.value) {
      status.textContent = "";
      return;
    }
    status.textContent = "Loading teams...";
    try {
      const data = await getData(new URLSearchParams({year:year.value}));
      if (id !== requestId) return;
      const options = league.value === "bundled" ? data.schools?.map(name=>({name,id:name})) : data.teams;
      if (!Array.isArray(options) || !options.length) throw new Error("No teams are available for this season.");
      teamOptions = options;
      search.disabled = false;
      filterTeams();
    } catch (error) {
      if (id === requestId) status.textContent = error.message;
    }
  });

  search.addEventListener("input",()=>{
    ++requestId;
    clearGenerated();
    players.replaceChildren();
    filterTeams();
  });

  school.addEventListener("change", async () => {
    const id = ++requestId;
    clearGenerated();
    players.replaceChildren();
    if (!school.value) {
      status.textContent = "";
      return;
    }
    status.textContent = "Loading roster...";
    try {
      const data = await getData(new URLSearchParams({
        year:year.value,
        [league.value === "bundled" ? "school" : "team"]:school.value
      }));
      if (id !== requestId) return;
      if (!Array.isArray(data.players) || !data.players.length) throw new Error("No players were returned for this team.");
      sourcePlayers = data.players;
      for (const player of data.players) {
        const row = document.createElement("li");
        const details = [player.jersey ? `#${player.jersey}` : "", player.position, player.grade].filter(Boolean).join(" · ");
        row.textContent = [player.name,details].filter(Boolean).join(" — ");
        players.appendChild(row);
      }
      status.textContent = `${data.players.length} listed ${data.players.length === 1 ? "player" : "players"}.`;
      generate.disabled = false;
    } catch (error) {
      if (id === requestId) status.textContent = error.message;
    }
  });

  function addAppearanceEditor(player, countryFallback) {
    const row = document.createElement("fieldset");
    const title = document.createElement("legend");
    title.textContent = `${player.fn} ${player.ln}`;
    row.appendChild(title);
    for (const [field,label,min,max] of [
      ["num","Jersey number",0,99],["age","Age",15,60],["ht","Height (inches)",48,100],["wt","Weight (pounds)",70,500]
    ]) {
      const wrapper = document.createElement("label");
      wrapper.textContent = label + " ";
      const input = document.createElement("input");
      input.type = "number";
      input.min = String(min);
      input.max = String(max);
      input.step = "1";
      input.required = true;
      input.value = String(player[field]);
      input.addEventListener("change",()=>{
        const value = Number(input.value);
        if (!input.value.trim() || !Number.isInteger(value) || value < min || value > max) {
          input.setCustomValidity(`Enter a whole number from ${min} to ${max}.`);
          input.reportValidity();
          return;
        }
        input.setCustomValidity("");
        player[field] = value;
      });
      wrapper.appendChild(input);
      row.appendChild(wrapper);
    }
    const countryLabel = document.createElement("label");
    const countryText = document.createElement("span");
    countryText.textContent = countryFallback ? "Country (defaulted to US) " : "Country ";
    countryLabel.appendChild(countryText);
    const country = document.createElement("select");
    for (const [code] of COUNTRIES) country.add(new Option(code,code));
    country.value = player.ctry;
    country.addEventListener("change",()=>{
      const previous = player.ctry;
      try {
        const location = window.__HOOPLAND_RESOLVE_LOCATION({ctry:country.value,isReal:false});
        player.ctry = country.value;
        player.home = location.home;
        player.loc = location.loc;
        countryText.textContent = "Country ";
        status.textContent = "Country updated; the player's location is an estimate.";
      } catch (error) {
        country.value = previous;
        status.textContent = error.message || "Country could not be updated.";
      }
    });
    countryLabel.appendChild(country);
    row.appendChild(countryLabel);
    for (const [field,label,type,min,max] of [
      ["skinC","Skin color","color"],
      ["hairC","Hair color","color"],
      ["hair","Hair style ID","number",0,170],
      ["fHair","Facial hair ID","number",0,31]
    ]) {
      const wrapper = document.createElement("label");
      wrapper.textContent = label + " ";
      const input = document.createElement("input");
      input.type = type;
      input.value = type === "color" ? "#" + player.appearance[field] : String(Number(player.appearance[field]));
      if (type === "number") {
        input.min = String(min);
        input.max = String(max);
        input.step = "1";
      }
      input.addEventListener("change",()=>{
        if (type === "number") {
          const value = Number(input.value);
          if (!input.value.trim() || !Number.isInteger(value) || value < min || value > max) {
            input.setCustomValidity(`Enter a whole number from ${min} to ${max}.`);
            input.reportValidity();
            return;
          }
          input.setCustomValidity("");
          player.appearance[field] = String(value).padStart(4,"0");
          return;
        }
        const previous = player.appearance[field];
        const color = input.value.slice(1).toUpperCase();
        player.appearance[field] = color;
        if (field === "hairC") player.appearance.browC = player.appearance.fHairC = color;
        if (field === "skinC") for (const accessory of player.accessories || []) {
          for (const key of Object.keys(accessory)) {
            if (/^[LR]_(Shoulder|Elbow|Wrist|Knee|Shin)$/.test(key) && accessory[key] === previous) accessory[key] = color;
          }
        }
      });
      wrapper.appendChild(input);
      row.appendChild(wrapper);
    }
    return row;
  }

  async function generatePlayers(source, season, leagueName) {
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.src = "/";
    try {
      await new Promise((resolve,reject)=>{
        const timeout = setTimeout(()=>reject(new Error("The player generator did not load. Please retry.")),30000);
        frame.addEventListener("load",()=>{clearTimeout(timeout);resolve();},{once:true});
        frame.addEventListener("error",()=>{clearTimeout(timeout);reject(new Error("The player generator could not load."));},{once:true});
        document.body.appendChild(frame);
      });
      const app = frame.contentWindow;
      const doc = app?.document;
      if (!doc || typeof app.makePlayer !== "function" || typeof app.makeHoopLandPlayer !== "function" ||
          typeof app.__HOOPLAND_RESOLVE_LOCATION !== "function") {
        throw new Error("The player generator is unavailable. Reload the page and retry.");
      }
      const level = proLeagues.has(leagueName) ? 0 : 1;
      const gender = mensLeagues.has(leagueName) ? "0" : "1";
      const set = (id,value)=>{
        const control=doc.getElementById(id);
        control.value=value;
        control.dispatchEvent(new app.Event("change",{bubbles:true}));
      };
      set("gender",gender);
      set("classType",level === 0 ? "draft" : "freshman");
      set("mode","real");
      const yearControl=doc.getElementById("draftYear");
      if (![...yearControl.options].some(option=>option.value===season)) yearControl.add(new app.Option(season,season));
      set("draftYear",season);
      const records = source.map(item=>{
        const name = String(item.name || "").trim();
        const parts = name.split(/\s+/);
        if (parts.length < 2) throw new Error(`Cannot generate the player "${name}": the source has no full name.`);
        return {...item,fn:parts[0],ln:parts.slice(1).join(" "),
          ...(Number.isInteger(item.age) ? {importedAge:item.age} : {})};
      });
      app.attachRosterAppearances(records,gender,level === 0 ? "draft" : "freshman",Number(season));
      const surnames = new Map(), firstNames = new Map();
      const countryFallbackFlags = records.map(record=>
        app.countryFromSource(record.country) === "US" &&
        !/^(?:us|usa|united states)$/i.test(String(record.country || "").trim()));
      const generated = records.map((record,index)=>{
        const player = app.makePlayer(index+1,"role",record,surnames,firstNames);
        player.fn = record.fn;
        player.ln = record.ln;
        const years = {freshman:0,sophomore:1,junior:2,senior:3};
        const grade = String(record.grade || "").toLowerCase();
        if (level === 1 && Object.hasOwn(years,grade)) player.year = years[grade];
        if (level === 0 && Number.isInteger(record.experienceYears)) player.year = record.experienceYears;
        return app.makeHoopLandPlayer(player,index,level);
      });
      return {generated,countryFallbackFlags};
    } finally {
      frame.remove();
    }
  }

  generate.addEventListener("click", async ()=>{
    const id = ++requestId;
    generate.disabled = true;
    exportButton.disabled = true;
    generatedPlayers = [];
    generatedList.replaceChildren();
    status.textContent = "Generating estimated players...";
    try {
      const result = await generatePlayers(sourcePlayers,year.value,league.value);
      if (id !== requestId) return;
      generatedPlayers = result.generated;
      result.generated.forEach((player,index)=>generatedList.appendChild(addAppearanceEditor(player,result.countryFallbackFlags[index])));
      exportButton.disabled = false;
      const countryFallbacks = sourcePlayers.filter((_,index)=>result.countryFallbackFlags[index]).map(player=>player.name);
      status.textContent = `${result.generated.length} players generated. Review appearance estimates below.` +
        (countryFallbacks.length ? ` Country unavailable or unsupported; defaulted to US for: ${countryFallbacks.join(", ")}.` : "");
    } catch (error) {
      if (id === requestId) status.textContent = error.message || "Player generation failed.";
    } finally {
      if (id === requestId) generate.disabled = false;
    }
  });

  exportButton.addEventListener("click", async ()=>{
    try {
      const file = template.files?.[0];
      if (!file) throw new Error("Choose a matching Hoop Land team file first.");
      if (!confirm.checked) throw new Error("Confirm that the selected team file matches the roster.");
      const invalid = generatedList.querySelector("input:invalid");
      if (invalid) {
        invalid.reportValidity();
        throw new Error("Correct invalid player values before downloading.");
      }
      if (file.size > 16 * 1024 * 1024) throw new Error("The team file must be 16 MiB or smaller.");
      const id = requestId;
      const input = JSON.parse(await file.text());
      if (id !== requestId) throw new Error("The selected roster changed. Please retry export.");
      const level = proLeagues.has(league.value) ? 0 : 1;
      const output = window.HLTeamRosterExport.makeTeamFile(input,generatedPlayers,level);
      const name = String(output.teams[0].name || "team").replace(/[\/\\:*?"<>|]/g,"-");
      const url = URL.createObjectURL(new Blob([JSON.stringify(output)],{type:"text/plain;charset=utf-8"}));
      const link = document.createElement("a");
      link.href = url;
      link.download = name + "-roster.txt";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      status.textContent = "Team downloaded. Test the file in Hoop Land and keep your original backup.";
    } catch (error) {
      status.textContent = error instanceof SyntaxError ? "The team file is not valid JSON." :
        error.message || "The team could not be exported.";
    }
  });
})();
