(function () {
  const league = document.getElementById("hlRosterLeague");
  const year = document.getElementById("hlRosterYear");
  const school = document.getElementById("hlRosterSchool");
  const status = document.getElementById("hlRosterStatus");
  const players = document.getElementById("hlRosterPlayers");
  const verify = document.getElementById("hlRosterVerify");
  const verification = document.getElementById("hlRosterVerification");
  const generate = document.getElementById("hlRosterGenerate");
  const generatedList = document.getElementById("hlRosterGenerated");
  const exportButton = document.getElementById("hlRosterExport");
  const template = document.getElementById("hlRosterTemplate");
  const confirm = document.getElementById("hlRosterConfirm");
  const realRoster = document.getElementById("hlRealRoster");
  const fictionalRoster = document.getElementById("hlFictionalRoster");
  const fictionalBack = document.getElementById("hlFictionalRosterBack");
  let requestId = 0;
  let selectionId = 0;
  let loaded = false;
  let sourcePlayers = [];
  let sourceCoach = "";
  let seasonUnverified = false;
  let coachAge;
  let generatedPlayers = [];
  let teamAliases = new Map();
  const proLeagues = new Set(["nba","wnba","nba-development","nbl"]);
  const mensLeagues = new Set(["nba","nba-development","nbl","mens-college-basketball"]);

  function clearGenerated() {
    selectionId++;
    sourcePlayers = [];
    sourceCoach = "";
    seasonUnverified = false;
    coachAge = undefined;
    generatedPlayers = [];
    generate.disabled = true;
    exportButton.disabled = true;
    confirm.checked = false;
    generatedList.replaceChildren();
    verify.disabled = true;
    verification.textContent = "";
  }

  function reset(select, label) {
    select.replaceChildren(new Option(label, ""));
    select.disabled = true;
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
    if (league.value === "fictional") return;
    status.textContent = "Loading seasons...";
    try {
      const data = await getData(new URLSearchParams());
      if (id !== requestId) return;
      if (!Array.isArray(data.years) || !data.years.length) throw new Error("No roster seasons are available.");
      reset(year,"Select a season");
      data.years.forEach(value=>year.add(new Option(String(value),String(value))));
      year.disabled = false;
      loaded = true;
      status.textContent = "";
    } catch (error) {
      if (id === requestId) status.textContent = error.message;
    }
  }
  document.getElementById("hlRosterPage").addEventListener("click",loadSeasons);
  document.getElementById("hlRosterSetupNext").addEventListener("click",()=>{
    const type = document.getElementById("hlRosterType").value;
    if (type === "fictional") {
      document.getElementById("hlFictionalStart").click();
      return;
    }
    const level = document.getElementById("hlRosterLevel").value;
    const gender = document.getElementById("hlRosterGender").value;
    const allowed = level === "pro" ? (gender === "0" ? ["nba","nba-development","nbl"] : ["wnba"]) :
      (gender === "0" ? ["mens-college-basketball"] : ["womens-college-basketball","bundled"]);
    for (const option of league.options) {
      option.hidden = option.disabled = !allowed.includes(option.value);
    }
    league.value = allowed[0];
    league.dispatchEvent(new Event("change",{bubbles:true}));
    window.hlShowPage(-3,false);
  });

  league.addEventListener("change", async () => {
    ++requestId;
    loaded = false;
    clearGenerated();
    teamAliases = new Map();
    players.replaceChildren();
    reset(year,"Select a season");
    reset(school,"Select a team");
    const fictional = league.value === "fictional";
    realRoster.hidden = fictional;
    fictionalRoster.hidden = !fictional;
    fictionalBack.hidden = !fictional;
    if (fictional) {
      status.textContent = "";
      return;
    }
    await loadSeasons();
  });

  year.addEventListener("change", async () => {
    const id = ++requestId;
    clearGenerated();
    teamAliases = new Map();
    players.replaceChildren();
    reset(school,"Select a team");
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
      teamAliases = new Map(options.map(team=>[team.id,team.aliases || [team.name]]));
      options.forEach(team=>school.add(new Option(team.name,team.id)));
      school.disabled = false;
      status.textContent = "";
    } catch (error) {
      if (id === requestId) status.textContent = error.message;
    }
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
      sourceCoach = typeof data.headCoach === "string" ? data.headCoach : "";
      seasonUnverified = data.seasonUnverified === true;
      for (const player of data.players) {
        const row = document.createElement("li");
        const details = [player.jersey ? `#${player.jersey}` : "", player.position, player.grade].filter(Boolean).join(" · ");
        row.textContent = [player.name,details].filter(Boolean).join(" — ");
        players.appendChild(row);
      }
      status.textContent = `${data.players.length} listed ${data.players.length === 1 ? "player" : "players"}. ` +
        (seasonUnverified ? "ESPN did not verify the roster's season; it may be out of date. " : "") +
        (sourceCoach ? `Head coach: ${sourceCoach}.` : "Head coach not verified; the team template's coach will be retained.");
      generate.disabled = false;
      verify.disabled = league.value !== "mens-college-basketball" || Number(year.value) < 2010;
    } catch (error) {
      if (id === requestId) status.textContent = error.message;
    }
  });

  verify.addEventListener("click",async()=>{
    const id = selectionId;
    verify.disabled = true;
    verification.textContent = "Checking Bart Torvik player-season data...";
    try {
      const params = new URLSearchParams({year:year.value});
      for (const name of teamAliases.get(school.value) || []) params.append("team",name);
      const response = await fetch("/api/bart-rosters?" + params);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Bart Torvik request failed (HTTP ${response.status}).`);
      if (!Array.isArray(data.players) || data.players.some(name=>typeof name!=="string")) {
        throw new Error("Bart Torvik returned unrecognized player data.");
      }
      if (id !== selectionId) return;
      const key = value=>value.normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
        .toLowerCase().replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");
      const counts = list=>list.reduce((map,value)=>{
        const name = key(value);
        map.set(name,(map.get(name) || 0)+1);
        return map;
      },new Map());
      const actual = counts(sourcePlayers.map(player=>player.name));
      const reference = counts(data.players);
      const unmatched = sourcePlayers.filter(player=>actual.get(key(player.name))!==1 || reference.get(key(player.name))!==1);
      verification.textContent = `${sourcePlayers.length-unmatched.length} of ${sourcePlayers.length} names match ` +
        `Bart Torvik's ${data.year} ${data.team} player-season statistics. Name matches do not establish identity ` +
        "or a complete roster; nonparticipants may be absent." +
        (unmatched.length ? ` Unconfirmed: ${unmatched.map(player=>player.name).join(", ")}.` : "");
    } catch (error) {
      if (id === selectionId) verification.textContent = error.message || "Bart Torvik verification failed.";
    } finally {
      if (id === selectionId) verify.disabled = false;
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
    const ratings = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "Edit attributes";
    ratings.appendChild(summary);
    for (const [code,label] of [...ATTRS,["STR","Strength"],["SPD","Speed"],["STM","Stamina"]]) {
      const pair = player.attributes[code];
      if (!Array.isArray(pair) || pair.length !== 2) throw new Error(`Missing ${label} rating for ${player.fn} ${player.ln}.`);
      const physical = ["STR","SPD","STM"].includes(code);
      const wrapper = document.createElement("div");
      const title = document.createElement("span");
      title.textContent = label + " ";
      wrapper.appendChild(title);
      const inputs = [];
      for (let side = 0; side < (physical ? 1 : 2); side++) {
        const field = document.createElement("label");
        field.textContent = physical ? "Rating " : side === 0 ? "Actual " : "Potential ";
        const input = document.createElement("input");
        input.type = "number";
        input.min = "1";
        input.max = "10";
        input.step = "0.5";
        input.required = true;
        input.value = String(pair[side] / 2);
        inputs.push(input);
        field.appendChild(input);
        wrapper.appendChild(field);
      }
      const update = () => {
        const values = inputs.map(input=>Number(input.value) * 2);
        const valid = inputs.every((input,index)=>input.value.trim() !== "" &&
          Number.isInteger(values[index]) && values[index] >= 2 && values[index] <= 20) &&
          (physical || values[0] <= values[1]);
        const message = valid ? "" : "Use half-point ratings from 1 to 10; potential cannot be below actual.";
        inputs.forEach(input=>input.setCustomValidity(message));
        if (!valid) return;
        player.attributes[code] = physical ? [values[0],values[0]] : values;
        if (!physical) {
          const potentialPoints = ATTRS.reduce((sum,[name])=>sum+player.attributes[name][1]-2,0);
          player.pot = Math.round(minimumPotentialStars(potentialPoints) * 2);
        }
      };
      inputs.forEach(input=>input.addEventListener("input",update));
      ratings.appendChild(wrapper);
    }
    row.appendChild(ratings);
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
      coachAge = 35 + Math.floor(Math.random()*26);
      result.generated.forEach((player,index)=>generatedList.appendChild(addAppearanceEditor(player,result.countryFallbackFlags[index])));
      const coach = document.createElement("fieldset");
      const coachTitle = document.createElement("legend");
      coachTitle.textContent = "Head coach";
      const coachDetails = document.createElement("p");
      coachDetails.textContent = (sourceCoach || "Not verified; the template coach's name will be retained") +
        ` — age ${coachAge} (generated). Other coach details come from the template.`;
      coach.appendChild(coachTitle);
      coach.appendChild(coachDetails);
      generatedList.appendChild(coach);
      exportButton.disabled = false;
      const countryFallbacks = sourcePlayers.filter((_,index)=>result.countryFallbackFlags[index]).map(player=>player.name);
      status.textContent = `${result.generated.length} players generated. Review appearance estimates below.` +
        (seasonUnverified ? " ESPN did not verify the roster's season; it may be out of date." : "") +
        (countryFallbacks.length ? ` Country unavailable or unsupported; defaulted to US for: ${countryFallbacks.join(", ")}.` : "") +
        (sourceCoach ? ` Head coach: ${sourceCoach}.` : " Head coach not verified; the team template's coach will be retained.") +
        ` Head coach age: ${coachAge} (generated).`;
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
      const output = window.HLTeamRosterExport.makeTeamFile(input,generatedPlayers,level,undefined,sourceCoach,coachAge);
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
