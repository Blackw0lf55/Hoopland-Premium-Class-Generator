import { fetchClassSource } from "./class-sources.js";
import { athleteDimensions } from "./measurements.js";

const LEAGUES = new Set(["nba","wnba","nba-development","nbl","mens-college-basketball","womens-college-basketball"]);

async function scoreboardYears(league) {
  const {response,data} = await fetchClassSource(
    `https://site.api.espn.com/apis/site/v2/sports/basketball/${league}/scoreboard?limit=1`,
    {accept:"application/json"}, "json");
  if (!response.ok) throw new Error(`ESPN scoreboard returned HTTP ${response.status}`);
  return [...new Set([data?.season?.year,...(data?.leagues || []).map(item=>item?.season?.year)]
    .filter(value=>Number.isInteger(value) && value>=1900 && value<=2100))].sort((a,b)=>b-a);
}

export async function handleEspnTeamRosters(request) {
  if (request.method !== "GET") {
    return Response.json({error:"Only GET requests are supported."}, {status:405,headers:{allow:"GET"}});
  }
  const params = new URL(request.url).searchParams;
  const league = params.get("league"), yearText = params.get("year"), teamId = params.get("team");
  if (!LEAGUES.has(league) || (yearText !== null && (!/^\d{4}$/.test(yearText) ||
      Number(yearText) < 1900 || Number(yearText) > 2100)) ||
      (teamId !== null && yearText === null) ||
      (teamId !== null && !/^\d{1,8}$/.test(teamId))) {
    return Response.json({error:"Choose a valid league, season and team."}, {status:400});
  }
  const base = `https://site.api.espn.com/apis/site/v2/sports/basketball/${league}/teams`;
  const source = teamId ? `${base}/${teamId}/roster?season=${yearText}` :
    `${base}?limit=500${yearText === null ? "" : `&season=${yearText}`}`;
  try {
    const {response,data} = await fetchClassSource(source, {accept:"application/json"}, "json");
    if (!response.ok) throw new Error(`ESPN returned HTTP ${response.status}`);
    if (!teamId) {
      const leagues = data?.sports?.flatMap(sport=>sport.leagues || []);
      if (yearText === null) {
        const years = [...new Set((leagues || []).map(item=>item?.season?.year)
          .filter(value=>Number.isInteger(value) && value>=1900 && value<=2100))].sort((a,b)=>b-a);
        const available = years.length ? years : await scoreboardYears(league);
        if (!available.length) throw new Error("ESPN did not report an available season.");
        return Response.json({years:available});
      }
      const teams = leagues
        .flatMap(item=>item.teams || []).map(item=>item.team)
        .filter(team=>team && /^\d{1,8}$/.test(String(team.id)) && typeof team.displayName === "string")
        .map(team=>({id:String(team.id),name:team.displayName,
          city:typeof team.location==="string"?team.location:"",
          shortName:typeof team.abbreviation==="string"?team.abbreviation:"",
          aliases:[team.location,team.shortDisplayName,team.displayName]
            .filter(value=>typeof value==="string" && value.trim())}));
      if (!Array.isArray(teams) || !teams.length) throw new Error("ESPN returned no recognizable teams.");
      return Response.json({year:Number(yearText),teams:teams.sort((a,b)=>a.name.localeCompare(b.name))});
    }
    if (data?.team != null && String(data.team.id) !== teamId) {
      return Response.json({error:"ESPN returned a different team. No roster was loaded."}, {status:404});
    }
    const seasonUnverified = !Number.isInteger(data?.season?.year);
    if (seasonUnverified) {
      const currentYears = await scoreboardYears(league);
      if (currentYears.length !== 1 || currentYears[0] !== Number(yearText)) {
        return Response.json({error:"ESPN did not identify the roster season or confirm the requested current season. No roster was loaded."}, {status:404});
      }
    } else if (data.season.year !== Number(yearText)) {
      return Response.json({error:`ESPN returned its ${data.season.year} roster instead of ${yearText}. Historical rosters may not be available from this source.`}, {status:404});
    }
    if (!Array.isArray(data.athletes)) {
      return Response.json({error:"ESPN did not return a recognizable roster for that team and season."}, {status:404});
    }
    const athletes = data.athletes.flatMap(item=>Array.isArray(item?.items) ? item.items : [item]).filter(Boolean);
    const coachRecords = Array.isArray(data.coach) ? data.coach : Array.isArray(data.coaches) ? data.coaches : [];
    const headCoaches = coachRecords.filter(coach=>
      /^head coach$/i.test(String(coach?.position?.displayName || coach?.position?.name || coach?.position || coach?.title || "").trim()) ||
      coach?.headCoach === true);
    const coachName = headCoaches.length === 1 ?
      String(headCoaches[0].displayName || headCoaches[0].fullName ||
        [headCoaches[0].firstName,headCoaches[0].lastName].filter(Boolean).join(" ")).trim() : "";
    const players = athletes.filter(player=>typeof (player.displayName || player.fullName) === "string" &&
        (player.displayName || player.fullName).trim())
      .map(player=>({
        name:player.displayName || player.fullName,
        jersey:String(player.jersey ?? ""),
        position:player.position?.abbreviation || "",
        grade:player.experience?.displayValue || "",
        country:typeof player.citizenship === "string" ? player.citizenship : "",
        ...(Number.isInteger(player.age) && player.age >= 15 && player.age <= 60 ? {age:player.age} : {}),
        ...(Number.isInteger(player.experience?.years) && player.experience.years >= 0 && player.experience.years <= 40 ?
          {experienceYears:player.experience.years} : {}),
        ...athleteDimensions(player)
      }));
    if (!players.length) return Response.json({error:"No roster was available for that team and season."}, {status:404});
    return Response.json({year:Number(yearText),school:data.team?.displayName || "",players,
      ...(seasonUnverified ? {seasonUnverified:true} : {}),
      ...(coachName ? {headCoach:coachName} : {})});
  } catch (error) {
    console.error("ESPN team roster lookup failed",error);
    return Response.json({error:"ESPN team roster data could not be loaded. Please try again."}, {status:502});
  }
}
