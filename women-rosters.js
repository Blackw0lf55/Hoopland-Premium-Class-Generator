const cache = new WeakMap();
const indexes = new WeakMap();

function nameKey(value) {
  const key = String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]/g, "");
  return key === "judeawatkins" ? "jujuwatkins" : key;
}

function teamKey(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function sameSchool(roster, stats) {
  const school = teamKey(roster), team = teamKey(stats);
  if (!school || !team) return false;
  if (school === "southern cal" && /^(usc|southern california)\b/.test(team)) return true;
  return team === school || team.startsWith(school + " ");
}

async function dataset(env) {
  if (!env?.ASSETS) throw new Error("Women's college roster asset is unavailable.");
  if (!cache.has(env.ASSETS)) {
    const pending = env.ASSETS.fetch(new Request("https://assets.local/data/women-rosters.json"))
      .then(response => {
        if (!response.ok) throw new Error(`Women's college roster asset HTTP ${response.status}`);
        return response.json();
      });
    cache.set(env.ASSETS, pending);
    pending.catch(() => cache.delete(env.ASSETS));
  }
  return cache.get(env.ASSETS);
}

export async function handleWomenTeamRosters(request, env) {
  if (request.method !== "GET") {
    return Response.json({error:"Only GET requests are supported."}, {status:405,headers:{allow:"GET"}});
  }
  const params = new URL(request.url).searchParams;
  const yearText = params.get("year");
  const school = params.get("school");
  if ((yearText !== null && !/^\d{4}$/.test(yearText)) ||
      (school !== null && (!yearText || !school.trim() || school.length > 200))) {
    return Response.json({error:"Choose a valid season and team."}, {status:400});
  }
  try {
    const data = await dataset(env);
    if (yearText === null) {
      return Response.json({years:Object.keys(data).filter(year=>/^\d{4}$/.test(year)).sort().reverse()});
    }
    const rows = data[yearText];
    if (!Array.isArray(rows)) return Response.json({error:"No roster data is available for this season."}, {status:404});
    if (school === null) {
      const schools = [...new Set(rows.map(row=>Array.isArray(row) ? row[1] : "").filter(name=>typeof name === "string" && name.trim()))];
      return Response.json({year:Number(yearText),schools:schools.sort((a,b)=>a.localeCompare(b))});
    }
    const matches = rows.filter(row=>Array.isArray(row) && row[1] === school);
    if (!matches.length) return Response.json({error:"No roster is available for that team and season."}, {status:404});
    const players = matches.map(([name,,grade,jersey,position,country,url,height])=>({
      name,grade,jersey,position,country,url,height
    }));
    return Response.json({year:Number(yearText),school,players});
  } catch (error) {
    console.error("Team roster data unavailable",error);
    return Response.json({error:"Team roster data is unavailable. Please try again."}, {status:503});
  }
}

export async function womenRosterSeason(env, year) {
  const data = await dataset(env);
  if (!indexes.has(data)) indexes.set(data,new Map());
  const seasons = indexes.get(data);
  if (seasons.has(year)) return seasons.get(year);
  const rows = data[year];
  if (!Array.isArray(rows)) return null;
  const names = new Map();
  for (const [name, school, grade, jersey, position, country, url, height] of rows) {
    const key = nameKey(name);
    if (!names.has(key)) names.set(key, []);
    names.get(key).push({name,school,grade,jersey,position,country,url,height});
  }
  seasons.set(year,names);
  return names;
}

export async function womenRosterLookup(env, year, player) {
  const names = await womenRosterSeason(env, year);
  if (!names) return null;
  const matches = names.get(nameKey([player.fn,player.ln].filter(Boolean).join(" "))) || [];
  return matches.length === 1 ? matches[0] : null;
}

export async function womenRosterCandidates(env, year) {
  const names = await womenRosterSeason(env, year);
  if (!names) return null;
  const response = await env.ASSETS.fetch(new Request("https://assets.local/data/college-women.json"));
  if (!response.ok) throw new Error(`Women's college statistics asset HTTP ${response.status}`);
  const stats = (await response.json())[year];
  if (!Array.isArray(stats)) return [];
  const byName = new Map();
  for (const row of stats) {
    const key = nameKey(row.n);
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push(row);
  }
  const candidates = [];
  for (const [key, rows] of names) {
    if (rows.length !== 1 || !/^senior$/i.test(rows[0].grade)) continue;
    const roster = rows[0], matches = (byName.get(key) || []).filter(row => sameSchool(roster.school,row.t));
    if (matches.length !== 1) continue;
    const parts = roster.name.trim().split(/\s+/);
    if (parts.length < 2) continue;
    candidates.push({
      fn:parts[0],ln:parts.slice(1).join(" "),position:roster.position,
      school:roster.school,committedCollege:roster.school,jersey:roster.jersey,height:roster.height,
      country:roster.country || "United States",rosterMinutes:Number(matches[0].m) * Number(matches[0].g)
    });
  }
  return candidates.sort((a,b)=>b.rosterMinutes-a.rosterMinutes || a.ln.localeCompare(b.ln));
}
