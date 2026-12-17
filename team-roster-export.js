(function (root) {
  function makeTeamFile(template, players, league) {
    if (!template || !Array.isArray(template.teams) || template.teams.length !== 1 ||
        !template.teams[0] || !Number.isSafeInteger(template.teams[0].id) ||
        !Array.isArray(template.teams[0].roster) || !Array.isArray(template.teams[0].frontOffice?.staff)) {
      throw new Error("Choose a Hoop Land team file containing exactly one team, its roster and staff.");
    }
    if ((league !== 0 && league !== 1) || !Array.isArray(players) || !players.length) {
      throw new Error("Generate players and select a valid league before export.");
    }
    const output = structuredClone(template);
    const team = output.teams[0];
    const usedIds = [...team.roster,...team.frontOffice.staff].map(person=>person?.id)
      .filter(id=>Number.isSafeInteger(id) && id >= 0);
    let nextId = usedIds.reduce((max,id)=>Math.max(max,id),0) + 1;
    if (!Number.isSafeInteger(nextId + players.length)) throw new Error("The template has an unsupported player ID.");
    team.roster = players.map(player=>{
      if (!player || typeof player.fn !== "string" || !player.fn ||
          typeof player.ln !== "string" || !player.ln || !player.appearance || !player.attributes) {
        throw new Error("A generated player is incomplete. Generate the roster again.");
      }
      return {...structuredClone(player),id:nextId++,tid:team.id,league};
    });
    for (const staff of team.frontOffice.staff) {
      if (!staff || typeof staff !== "object" || Array.isArray(staff)) throw new Error("The team file contains invalid staff data.");
      staff.league = league;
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
    return output;
  }
  root.HLTeamRosterExport = {makeTeamFile};
})(window);
