(function () {
  const league = document.getElementById("hlRosterLeague");
  const year = document.getElementById("hlRosterYear");
  const school = document.getElementById("hlRosterSchool");
  const status = document.getElementById("hlRosterStatus");
  const players = document.getElementById("hlRosterPlayers");
  const verification = document.getElementById("hlRosterVerification");
  const generate = document.getElementById("hlRosterGenerate");
  const realRoster = document.getElementById("hlRealRoster");
  const fictionalRoster = document.getElementById("hlFictionalRoster");
  const fictionalBack = document.getElementById("hlFictionalRosterBack");
  let requestId = 0;
  let selectionId = 0;
  let loaded = false;
  let sourcePlayers = [];
  let sourceCoach = "";
  let seasonUnverified = false;
  let statsRoster = false;
  let bundledWomenRoster = false;
  let teamAliases = new Map();
  let teamDetails = new Map();
  const proLeagues = new Set(["nba","wnba","nba-development","nbl"]);
  const mensLeagues = new Set(["nba","nba-development","nbl","mens-college-basketball"]);
  const firstSeason = {nba:1947,wnba:1997,"nba-development":2002,nbl:1979,
    "mens-college-basketball":1893,"womens-college-basketball":1893,bundled:1893};

  function clearGenerated() {
    selectionId++;
    sourcePlayers = [];
    sourceCoach = "";
    seasonUnverified = false;
    statsRoster = false;
    bundledWomenRoster = false;
    generate.disabled = true;
    verification.textContent = "";
  }

  function reset(select, label) {
    select.replaceChildren(new Option(label, ""));
    select.disabled = true;
  }

  async function getData(params,source = league.value) {
    const path = source === "bundled" ? "/api/womens-college-team-rosters" : "/api/espn-team-rosters";
    if (source !== "bundled") params.set("league",source);
    const response = await fetch(path + "?" + params);
    let data;
    try {
      data = await response.json();
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      throw new Error("The roster service returned an invalid response. Please try again.");
    }
    if (!response.ok) throw new Error(data.error || `Roster request failed (HTTP ${response.status}).`);
    return data;
  }

  async function bundledWomenTeams(season) {
    const data=await getData(new URLSearchParams({year:season}),"bundled");
    if (!Array.isArray(data.schools) || !data.schools.length ||
        data.schools.some(name=>typeof name!=="string" || !name.trim()))
      throw new Error("No bundled women's college teams are available for this season.");
    return data.schools.map(name=>({id:name,name,aliases:[name],bundledWomen:true}));
  }

  async function collegeStatsTeams(season,leagueName) {
    const gender=leagueName === "mens-college-basketball" ? "men" : "women";
    const response=await fetch(`/data/college-${gender}.json`);
    if (!response.ok) throw new Error("Bundled college statistics are unavailable.");
    const data=await response.json();
    const rows=data[season];
    if (!Array.isArray(rows) || !rows.length) throw new Error("No bundled college statistics exist for this season.");
    const teams=new Map();
    for (const row of rows) {
      if (!row || typeof row.t !== "string" || !row.t.trim() ||
          typeof row.n !== "string" || !row.n.trim() ||
          !Number.isFinite(row.g) || row.g<=0) continue;
      if (!teams.has(row.t)) teams.set(row.t,[]);
      teams.get(row.t).push({name:row.n,position:typeof row.p === "string" ? row.p : ""});
    }
    if (!teams.size) throw new Error("No recognizable college player statistics exist for this season.");
    return [...teams].sort(([a],[b])=>a.localeCompare(b))
      .map(([name,players])=>({id:name,name,aliases:[name],statsPlayers:players}));
  }

  async function loadSeasons() {
    if (loaded) return;
    const id = ++requestId;
    if (league.value === "fictional") return;
    const showYears = years=>{
      reset(year,"Select a season");
      const now = new Date();
      const expected = now.getUTCFullYear() + (league.value !== "wnba" && now.getUTCMonth() >= 6 ? 1 : 0);
      const last = Math.max(expected,...years.map(Number).filter(Number.isInteger));
      for (let value=last;value >= (firstSeason[league.value] || last);value--) {
        year.add(new Option(String(value),String(value)));
      }
      year.disabled = false;
    };
    status.textContent = "Loading seasons...";
    try {
      const data = await getData(new URLSearchParams());
      if (id !== requestId) return;
      if (!Array.isArray(data.years) || !data.years.length) throw new Error("No roster seasons are available.");
      showYears(data.years);
      loaded = true;
      status.textContent = "";
    } catch (error) {
      if (id === requestId) {
        showYears([]);
        status.textContent = error.message;
      }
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
    teamDetails = new Map();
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
    teamDetails = new Map();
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
      teamDetails = new Map(options.map(team=>[team.id,team]));
      options.forEach(team=>school.add(new Option(team.name,team.id)));
      school.disabled = false;
      status.textContent = "";
    } catch (error) {
      if (id !== requestId) return;
      if (["mens-college-basketball","womens-college-basketball"].includes(league.value)) {
        let bundledError;
        if (league.value === "womens-college-basketball") {
          try {
            const options=await bundledWomenTeams(year.value);
            if (id !== requestId) return;
            teamAliases=new Map(options.map(team=>[team.id,team.aliases]));
            teamDetails=new Map(options.map(team=>[team.id,team]));
            options.forEach(team=>school.add(new Option(team.name,team.id)));
            school.disabled=false;
            status.textContent="ESPN team list unavailable. Using the bundled women's college roster snapshot; rosters may be incomplete or outdated.";
            return;
          } catch (fallbackError) {
            bundledError=fallbackError;
          }
          if (id !== requestId) return;
        }
        try {
          const options=await collegeStatsTeams(year.value,league.value);
          if (id !== requestId) return;
          teamAliases=new Map(options.map(team=>[team.id,team.aliases]));
          teamDetails=new Map(options.map(team=>[team.id,team]));
          options.forEach(team=>school.add(new Option(team.name,team.id)));
          school.disabled=false;
          status.textContent="ESPN team list unavailable. Using bundled player-season statistics; nonparticipants may be missing.";
          return;
        } catch (fallbackError) {
          if (id === requestId) status.textContent=[error.message,bundledError?.message,fallbackError.message].filter(Boolean).join(" ");
          return;
        }
      }
      status.textContent = error.message;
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
      const info=teamDetails.get(school.value);
      let data;
      if (info?.statsPlayers) {
        data={players:info.statsPlayers,statsRoster:true};
      } else if (info?.bundledWomen) {
        data={...await getData(new URLSearchParams({year:year.value,school:school.value}),"bundled"),bundledWomenRoster:true};
      } else {
        try {
          data=await getData(new URLSearchParams({
            year:year.value,
            [league.value === "bundled" ? "school" : "team"]:school.value
          }));
        } catch (error) {
          if (id !== requestId) return;
          if (!["mens-college-basketball","womens-college-basketball"].includes(league.value)) throw error;
          const normalize=value=>String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
            .toLowerCase().replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");
          const aliases=new Set((teamAliases.get(school.value) || []).map(normalize));
          if (league.value==="womens-college-basketball") {
            try {
              const options=await bundledWomenTeams(year.value);
              if (id !== requestId) return;
              const matches=options.filter(team=>aliases.has(normalize(team.name)));
              if (matches.length===1) {
                data={...await getData(new URLSearchParams({year:year.value,school:matches[0].name}),"bundled"),bundledWomenRoster:true};
              }
            } catch (fallbackError) {
              console.warn("Bundled women's roster lookup failed",fallbackError);
            }
          }
          if (!data) {
            if (id !== requestId) return;
            let options;
            try {
              options=await collegeStatsTeams(year.value,league.value);
            } catch (fallbackError) {
              throw new Error(`${error.message} ${fallbackError.message}`);
            }
            if (id !== requestId) return;
            const matches=options.filter(team=>aliases.has(normalize(team.name)));
            if (matches.length !== 1) throw new Error(`${error.message} No unambiguous bundled college team match was found.`);
            data={players:matches[0].statsPlayers,statsRoster:true};
          }
        }
      }
      if (id !== requestId) return;
      if (!Array.isArray(data.players) || !data.players.length) throw new Error("No players were returned for this team.");
      sourcePlayers = data.players;
      sourceCoach = typeof data.headCoach === "string" ? data.headCoach : "";
      seasonUnverified = data.seasonUnverified === true;
      statsRoster = data.statsRoster === true;
      bundledWomenRoster = data.bundledWomenRoster === true || league.value === "bundled";
      for (const player of data.players) {
        const row = document.createElement("li");
        const details = [player.jersey ? `#${player.jersey}` : "", player.position, player.grade].filter(Boolean).join(" · ");
        row.textContent = [player.name,details].filter(Boolean).join(" — ");
        players.appendChild(row);
      }
      status.textContent = `${data.players.length} listed ${data.players.length === 1 ? "player" : "players"}. ` +
        (statsRoster ? "Bundled season statistics list participants only, not a complete roster. " : "") +
        (bundledWomenRoster ? "Bundled women's roster snapshot may be incomplete or outdated. " : "") +
        (seasonUnverified ? "ESPN did not verify the roster's season; it may be out of date. " : "") +
        (sourceCoach ? `Head coach: ${sourceCoach}.` : "Head coach not verified; a fictional coach will be generated.");
      generate.disabled = false;
      if (["mens-college-basketball","womens-college-basketball","bundled"].includes(league.value) && Number(year.value) >= 2010) {
        void verifyCollegeRoster(selectionId);
      }
    } catch (error) {
      if (id === requestId) status.textContent = error.message;
    }
  });

  async function verifyCollegeRoster(id) {
    verification.textContent = "Checking Bart Torvik player-season data...";
    try {
      const params = new URLSearchParams({year:year.value,
        gender:league.value === "mens-college-basketball" ? "men" : "women"});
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
      if (id === selectionId) verification.textContent = error instanceof SyntaxError
        ? "Bart Torvik returned an invalid response."
        : error.message || "Bart Torvik verification failed.";
    }
  }

  async function resolveCollegeAliases(source,season,leagueName,aliases) {
    if (!["mens-college-basketball","womens-college-basketball","bundled"].includes(leagueName)) {
      return {aliases,note:""};
    }
    const normalize=value=>String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
      .toLowerCase().replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");
    const gender=leagueName==="mens-college-basketball"?"men":"women";
    try {
      const response=await fetch(`/data/college-${gender}.json`);
      if (!response.ok) throw new Error("College season statistics are unavailable.");
      const data=await response.json(), rows=data[season];
      if (!Array.isArray(rows) || !rows.length) throw new Error("College season statistics are unavailable.");
      const teams=[...new Set(rows.map(row=>row?.t).filter(team=>typeof team==="string" && team.trim()))];
      const keys=aliases.map(normalize).filter(Boolean);
      if (keys.includes("southern cal")) keys.push("usc","southern california");
      let candidates=teams.filter(team=>keys.includes(normalize(team)));
      if (!candidates.length) candidates=teams.filter(team=>keys.some(key=>normalize(team).startsWith(key+" ")));
      if (candidates.length>1) {
        const rosterCounts=new Map(), statsCounts=new Map();
        for (const player of source) {
          const name=normalize(player.name);
          if (name) rosterCounts.set(name,(rosterCounts.get(name)||0)+1);
        }
        for (const row of rows) {
          const name=normalize(row?.n);
          if (name) statsCounts.set(name,(statsCounts.get(name)||0)+1);
        }
        candidates=candidates.filter(team=>rows.some(row=>row.t===team &&
          rosterCounts.get(normalize(row.n))===1 && statsCounts.get(normalize(row.n))===1));
      }
      if (candidates.length!==1) return {aliases:[],note:"The college statistics team could not be matched unambiguously."};
      return {aliases:[candidates[0]],note:""};
    } catch (error) {
      console.warn("College statistics team lookup failed",error);
      return {aliases:[],note:"College statistics team lookup failed; season statistics may be unavailable."};
    }
  }

  async function selectRoster(source,season,leagueName,aliases,shortName) {
    if (source.length<=13) return {players:source,unranked:[]};
    const normalize=value=>String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
      .toLowerCase().replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");
    let rows;
    if (leagueName==="nba" || leagueName==="wnba") {
      const gender=leagueName==="nba"?"men":"women";
      const response=await fetch(`/api/pro-season?gender=${gender}&year=${encodeURIComponent(season)}&includeCurrent=1`);
      if (!response.ok) throw new Error("Season minutes are unavailable; the best 13 players cannot be selected.");
      const data=await response.json();
      if (!data.ok || data.year!==Number(season) || data.gender!==gender || !Array.isArray(data.rows))
        throw new Error("Season minutes could not be verified; the best 13 players cannot be selected.");
      const team=String(shortName || "").trim().toUpperCase();
      if (!/^[A-Z]{2,5}$/.test(team))
        throw new Error("The selected team's statistics abbreviation is unavailable; the best 13 players cannot be selected.");
      rows=data.rows.flatMap(row=>{
        const stints=Array.isArray(row.stints) ? row.stints.filter(stint=>stint.team===team) : [];
        return stints.length===1 ? [{name:row.name,minutes:stints[0].minutes}] : [];
      });
    } else if (leagueName==="mens-college-basketball" || leagueName==="womens-college-basketball" || leagueName==="bundled") {
      const gender=leagueName==="mens-college-basketball"?"men":"women";
      const response=await fetch(`/data/college-${gender}.json`);
      if (!response.ok) throw new Error("College minutes are unavailable; the best 13 players cannot be selected.");
      const data=await response.json();
      const teamNames=new Set(aliases.map(normalize));
      const seasonRows=data[season];
      if (!Array.isArray(seasonRows)) throw new Error("College minutes are unavailable for this season.");
      const teams=new Set(seasonRows.filter(row=>teamNames.has(normalize(row.t))).map(row=>row.t));
      if (teams.size!==1) throw new Error("The college statistics team could not be matched unambiguously.");
      rows=seasonRows.filter(row=>row.t===[...teams][0] && Number.isFinite(row.g) && Number.isFinite(row.m) &&
        row.g>=0 && row.m>=0).map(row=>({name:row.n,minutes:row.g*row.m}));
    } else {
      throw new Error("Playing-time statistics are unavailable for this league; the best 13 players cannot be selected.");
    }
    const sourceCounts=new Map(), stats=new Map();
    for (const player of source) {
      const name=normalize(player.name);
      sourceCounts.set(name,(sourceCounts.get(name)||0)+1);
    }
    for (const row of rows) {
      const name=normalize(row.name);
      if (!name || !Number.isFinite(row.minutes) || row.minutes<0) continue;
      if (!stats.has(name)) stats.set(name,[]);
      stats.get(name).push(row.minutes);
    }
    const ranked=source.map(player=>({player,key:normalize(player.name)}))
      .filter(item=>sourceCounts.get(item.key)===1 && stats.get(item.key)?.length===1)
      .map(item=>({...item,minutes:stats.get(item.key)[0]}))
      .sort((a,b)=>b.minutes-a.minutes || a.key.localeCompare(b.key));
    if (ranked.length<13) throw new Error(`Only ${ranked.length} players have unambiguous season minutes; 13 are required to rank this roster.`);
    const matched=new Set(ranked.map(item=>item.player));
    return {players:ranked.slice(0,13).map(item=>item.player),unranked:source.filter(player=>!matched.has(player))};
  }

  async function generatePlayers(source, season, leagueName, aliases) {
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
      if (typeof app.__HOOPLAND_PREPARE_REAL_PLAYERS !== "function") {
        throw new Error("Imported player data is unavailable. Reload the app and try again.");
      }
      await app.__HOOPLAND_PREPARE_REAL_PLAYERS(records,gender,{roster:true,teamAliases:aliases});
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
        return player;
      });
      return {generated,countryFallbackFlags};
    } finally {
      frame.remove();
    }
  }

  generate.addEventListener("click", async ()=>{
    const id = ++requestId;
    generate.disabled = true;
    status.textContent = "Generating estimated players...";
    try {
      const resolved=await resolveCollegeAliases(sourcePlayers,year.value,league.value,teamAliases.get(school.value) || []);
      if (id !== requestId) return;
      const selection = await selectRoster(sourcePlayers,year.value,league.value,
        resolved.aliases,teamDetails.get(school.value)?.shortName);
      if (id !== requestId) return;
      const selected = selection.players;
      const result = await generatePlayers(selected,year.value,league.value,resolved.aliases);
      if (id !== requestId) return;
      const info=teamDetails.get(school.value) || {name:school.value};
      const city=info.city || "Unknown";
      const matches=(window.__HOOPLAND_LOCATION_RECORDS || []).filter(place=>
        place.city && place.city.toLowerCase()===city.toLowerCase() && Number.isInteger(place.x) && Number.isInteger(place.y));
      const place=matches.length===1 ? matches[0] : null;
      const shortName=String(info.shortName || info.name).toUpperCase().replace(/[^A-Z]/g,"").slice(0,5).padEnd(3,"X");
      const details={name:info.name,shortName,city,season:year.value,location:place?{x:place.x,y:place.y}:{x:0,y:0}};
      const countryFallbacks=selected.filter((_,index)=>result.countryFallbackFlags[index]).map(player=>player.name);
      const notes=["Player ratings and unreferenced appearances are estimates; game import is not verified.",
        resolved.note,
        selected.some(player=>player.ageReference==="season-end estimate") ?
          "Ages derived from dates of birth use June 30, or December 31 for WNBA and NBL through 1998, as an approximate season end." : "",
        proLeagues.has(league.value) && selected.some(player=>!Number.isInteger(player.experienceYears)) ?
          "Player experience was unavailable for this season and may be estimated." : "",
        !proLeagues.has(league.value) && selected.some(player=>!player.grade) ?
          "Class standing was unavailable for some players and may be estimated." : "",
        statsRoster ? "Bundled season statistics list participants only and may omit roster members." : "",
        bundledWomenRoster ? "Bundled women's roster snapshot may be incomplete or outdated." : "",
        seasonUnverified ? "ESPN did not verify the roster season." : "",
        selection.unranked.length ? `Season minutes were unavailable or ambiguous for: ${selection.unranked.map(player=>player.name).join(", ")}; those players were not ranked.` : "",
        !place ? "Team location unavailable or ambiguous; coordinates are set to 0,0." : "",
        countryFallbacks.length ? `Country defaulted to US for: ${countryFallbacks.join(", ")}.` : "",
        !sourceCoach ? "Head coach unavailable; a fictional coach was generated." : ""].filter(Boolean).join(" ");
      window.hlPresentRealTeam(result.generated,details,sourceCoach,mensLeagues.has(league.value)?"0":"1",proLeagues.has(league.value)?0:1,notes);
    } catch (error) {
      if (id === requestId) status.textContent = error.message || "Player generation failed.";
    } finally {
      if (id === requestId) generate.disabled = false;
    }
  });
})();
