import { fetchClassSource } from "./class-sources.js";

const cache = new Map();
const cacheMs = 6 * 60 * 60 * 1000;

function key(value) {
  return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
    .toLowerCase().replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");
}

function parseRows(text, year) {
  if (text.startsWith("\uFEFF")) text = text.slice(1);
  if (text.trimStart().startsWith("[")) {
    const rows = JSON.parse(text);
    if (!Array.isArray(rows) || !rows.length || rows.some(item=>!Array.isArray(item) || item.length < 67 ||
        typeof item[0] !== "string" || !item[0].trim() || typeof item[1] !== "string" ||
        !item[1].trim() || String(item[31]).trim() !== year)) {
      throw new Error("Unrecognized Bart Torvik player data.");
    }
    return rows.map(item=>({name:item[0].trim(),team:item[1].trim()}));
  }
  const rows = [];
  let row = [], field = "", quoted = false, closedQuote = false;
  for (let i=0;i<text.length;i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i+1] === '"') {field += '"';i++;}
      else if (char === '"') {quoted = false;closedQuote = true;}
      else field += char;
    } else if (char === '"') {
      if (field || closedQuote) throw new Error("Malformed Bart Torvik CSV.");
      quoted = true;
    } else if (char === "," || char === "\n" || char === "\r") {
      row.push(field);field = "";closedQuote = false;
      if (char !== ",") {
        if (char === "\r" && text[i+1] === "\n") i++;
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else {
      if (closedQuote) throw new Error("Malformed Bart Torvik CSV.");
      field += char;
    }
  }
  if (quoted) throw new Error("Malformed Bart Torvik CSV.");
  if (field || row.length) {row.push(field);rows.push(row);}
  if (!rows.length || rows.some(item=>item.length < 67 || !item[0].trim() || !item[1].trim() || item[31].trim() !== year)) {
    throw new Error("Unrecognized Bart Torvik player data.");
  }
  return rows.map(item=>({name:item[0].trim(),team:item[1].trim()}));
}

export async function handleBartRosters(request) {
  if (request.method !== "GET") return Response.json({error:"Only GET requests are supported."},{status:405,headers:{allow:"GET"}});
  const params = new URL(request.url).searchParams;
  const year = params.get("year");
  const gender = params.get("gender") || "men";
  const names = params.getAll("team");
  if (!/^\d{4}$/.test(year || "") || Number(year)<2010 || Number(year)>new Date().getUTCFullYear()+1 ||
      !["men","women"].includes(gender) ||
      !names.length || names.length>4 || names.some(name=>!name.trim() || name.length>100)) {
    return Response.json({error:"Choose a supported college season, gender and team."},{status:400});
  }
  try {
    const cacheKey = `${gender}:${year}`;
    let entry = cache.get(cacheKey);
    if (!entry || entry.expires <= Date.now()) {
      const {response,data} = await fetchClassSource(
        `https://barttorvik.com/${gender === "women" ? "ncaaw/" : ""}getadvstats.php?year=${year}&csv=1`,
        {accept:"text/csv"},"text");
      if (!response.ok) throw new Error(`Bart Torvik returned HTTP ${response.status}`);
      entry = {rows:parseRows(data,year),expires:Date.now()+cacheMs};
      if (cache.size>=5) cache.delete(cache.keys().next().value);
      cache.set(cacheKey,entry);
    }
    const wanted = new Set(names.map(key));
    const teams = new Set(entry.rows.filter(row=>wanted.has(key(row.team))).map(row=>row.team));
    if (teams.size !== 1) return Response.json({error:"No unambiguous Bart Torvik team match was found."},{status:404});
    const team = [...teams][0];
    return Response.json({year:Number(year),team,players:entry.rows.filter(row=>row.team===team).map(row=>row.name)});
  } catch (error) {
    console.error("Bart Torvik roster lookup failed",error);
    return Response.json({error:"Bart Torvik player data could not be loaded."},{status:502});
  }
}
