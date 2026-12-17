(function (root) {
  const coachTypes = {balanced:0,inside:1,midrange:2,outside:3,defense:4};

  function clearCoachHistory(coach, league) {
    const emptySeason = ()=>({
      tid:0,GP:0,GS:0,W:0,L:0,HOME:[0,0],AWAY:[0,0],DIV:[0,0],CONF:[0,0],TOP25:[0,0],
      STRK:0,L10:[],PTS:0,OPP:0,FGM:0,FGA:0,TPM:0,TPA:0,FTM:0,FTA:0,REB:0,ORB:0,
      AST:0,STL:0,BLK:0,TO:0,PF:0,MIN:0,POS:0
    });
    Object.assign(coach,{
      tag:"",yrs:0,career:{season:emptySeason(),playoffs:emptySeason(),finals:emptySeason(),teamHistory:[]},
      history:{league,id:0},awards:[],gameHistory:{GP:0,W:0,L:0},records:0,
      xp:0,ap:0,xpEarned:0,rp:0,rpEarned:0,status:0,
      tradeRequested:false,retiring:false,yearRetired:0,following:false,causeOfDeath:0
    });
  }

  function makeCoachProfile(identity, firstName, lastName, random = Math.random) {
    if (identity === "random") identity = Object.keys(coachTypes)[Math.floor(random() * 5)];
    if (!Object.hasOwn(coachTypes, identity) || !firstName?.trim() || !lastName?.trim()) {
      throw new Error("Choose a valid team identity and head coach name.");
    }
    const pri = Math.floor(random() * 3);
    const sec = (pri + 1 + Math.floor(random() * 2)) % 3;
    const attributes = {};
    for (const [index,key] of ["development","motivation","leadership"].entries()) {
      const current = index === pri ? 12 + Math.floor(random() * 5) : 8 + Math.floor(random() * 5);
      attributes[key] = [current,Math.min(20,current + Math.floor(random() * 5))];
    }
    return {
      fn:firstName.trim(),ln:lastName.trim(),age:35+Math.floor(random()*26),arc:coachTypes[identity],pri,sec,pot:10,attributes,
      tendencies:{
        offFocus:identity === "inside" ? 1 : identity === "midrange" ? 2 : identity === "outside" ? 3 : 0,
        offTempo:identity === "outside" ? 1 : 0,offRebounding:0,
        defFocus:0,defAggression:identity === "defense" ? 1 : 0,defRebounding:0,
        benchDepth:0,benchUtilization:1,closingLineup:0
      }
    };
  }

  function makeTeamFile(template, players, league, details, realCoachName = "", realCoachAge) {
    if (!template || !Array.isArray(template.teams) || template.teams.length !== 1 ||
        !template.teams[0] || !Number.isSafeInteger(template.teams[0].id) ||
        !Array.isArray(template.teams[0].roster) || !Array.isArray(template.teams[0].frontOffice?.staff)) {
      throw new Error("Choose a Hoop Land team file containing exactly one team, its roster and staff.");
    }
    if ((league !== 0 && league !== 1) || !Array.isArray(players) || !players.length || players.length > 13) {
      throw new Error("Generate 1–13 players and select a valid league before export.");
    }
    const output = structuredClone(template);
    const team = output.teams[0];
    if (realCoachName || realCoachAge !== undefined) {
      const coaches = team.frontOffice.staff.filter(staff=>staff?.pos === 1);
      if (coaches.length !== 1 || (realCoachAge !== undefined &&
          (!Number.isInteger(realCoachAge) || realCoachAge < 35 || realCoachAge > 60)))
        throw new Error("The verified head coach or team file is incomplete.");
      if (realCoachName) {
        const names = realCoachName.trim().split(/\s+/);
        if (names.length < 2 || !names[0] || !names[1])
          throw new Error("The verified head coach or team file is incomplete.");
        coaches[0].fn = names[0];
        coaches[0].ln = names.slice(1).join(" ");
      }
      if (realCoachAge !== undefined) coaches[0].age = realCoachAge;
    }
    if (details !== undefined) {
      if (!details || typeof details.name !== "string" || !details.name.trim() ||
          typeof details.city !== "string" || !details.city.trim() ||
          !/^[A-Z]{3,5}$/.test(details.shortName || "") ||
          !Number.isInteger(details.location?.x) || !Number.isInteger(details.location?.y)) {
        throw new Error("Enter a valid team name, short name and location.");
      }
      team.name = details.name.trim();
      team.city = details.city.trim();
      team.shortName = details.shortName;
      team.location = {x:details.location.x,y:details.location.y};
      if (details.coach) {
        const coaches = team.frontOffice.staff.filter(staff=>staff?.pos === 1);
        if (coaches.length !== 1) throw new Error("The team file must contain exactly one head coach.");
        const coach = details.coach;
        if (!coach.fn?.trim() || !coach.ln?.trim() || !Number.isInteger(coach.age) || coach.age < 35 || coach.age > 60 || !Number.isInteger(coach.arc) ||
            coach.arc < 0 || coach.arc > 4 || !coach.attributes || !coach.tendencies) {
          throw new Error("The generated head coach is incomplete.");
        }
        Object.assign(coaches[0],structuredClone(coach));
        clearCoachHistory(coaches[0],league);
      }
    }
    const usedIds = [...team.roster,...team.frontOffice.staff].map(person=>person?.id)
      .filter(id=>Number.isSafeInteger(id) && id >= 0);
    let nextId = usedIds.reduce((max,id)=>Math.max(max,id),0) + 1;
    if (!Number.isSafeInteger(nextId + players.length)) throw new Error("The template has an unsupported player ID.");
    team.roster = players.map(player=>{
      if (!player || typeof player.fn !== "string" || !player.fn ||
          typeof player.ln !== "string" || !player.ln || !player.appearance || !player.attributes) {
        throw new Error("A generated player is incomplete. Generate the roster again.");
      }
      const exported = {...structuredClone(player),id:nextId++,tid:team.id,league};
      delete exported.tendencyTrend;
      return exported;
    });
    for (const staff of team.frontOffice.staff) {
      if (!staff || typeof staff !== "object" || Array.isArray(staff)) throw new Error("The team file contains invalid staff data.");
      staff.league = league;
      if ((details?.coach || realCoachAge !== undefined) && staff.pos === 2) {
        staff.age = 35 + Math.floor(Math.random() * 26);
      }
    }
    team.startingLineup = [];
    team.scoringOptions = [];
    team.currentLineup = 0;
    team.lineupPreset = 0;
    team.logoURL = "";
    team.logoSize = 0;
    if (team.court && typeof team.court === "object") {
      team.court.overlayURL = "";
      team.court.logoSize = 0;
    }
    delete team.quickDefense;
    return team;
  }
  root.HLTeamRosterExport = {makeTeamFile,makeCoachProfile};
})(window);
