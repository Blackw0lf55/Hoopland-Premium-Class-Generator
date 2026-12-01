const headers = {"cache-control":"no-store"};
const fail = (message, status=400) => Response.json({ok:false,error:message},{status,headers});
const normalized = text => String(text || "").normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const empty = value => value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length);

export function parseLibraryName(value) {
  const match = String(value || "").trim().match(/^(.{1,80}?)\s+((?:19|20|21)\d{2})(?:\s*[-–]\s*(\d{2}|(?:19|20|21)\d{2}))?$/);
  if (!match || !/[a-z0-9]/i.test(match[1])) return null;
  const year = Number(match[2]);
  if (year > 2100) return null;
  if (match[3]) {
    const end = match[3].length === 2 ? Math.floor((year + 1) / 100) * 100 + Number(match[3]) : Number(match[3]);
    if (end !== year + 1) return null;
  }
  return {league:normalized(match[1]), season:match[3] ? `${year}-${year+1}` : String(year), year};
}

function playerName(player) {
  return normalized(`${player?.fn || ""} ${player?.ln || ""}`);
}

function validateJson(value, depth=0) {
  if (depth > 40) return false;
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.length <= 10000 && value.every(item=>validateJson(item,depth+1));
  return isObject(value) && Object.keys(value).length <= 1000 &&
    Object.entries(value).every(([key,item])=>!["__proto__","constructor","prototype"].includes(key) && validateJson(item,depth+1));
}

function validPlayer(player) {
  if (!isObject(player) || typeof player.fn !== "string" || typeof player.ln !== "string" ||
      !player.fn.trim() || !player.ln.trim() || playerName(player).length > 100) return false;
  if (player.attributes === undefined || player.attributes === null) return true;
  if (!isObject(player.attributes)) return false;
  return Object.values(player.attributes).every(pair => Array.isArray(pair) && pair.length === 2 &&
    pair.every(n=>Number.isInteger(n) && n>=0 && n<=20) && pair[0]<=pair[1]);
}

function validateTeam(team) {
  if (!isObject(team) || typeof team.name !== "string" || !team.name.trim() ||
      typeof team.city !== "string" || !Array.isArray(team.roster) || team.roster.length > 200 ||
      !team.roster.every(validPlayer) || !validateJson(team)) return false;
  const names = team.roster.map(playerName);
  return new Set(names).size === names.length;
}

function imageUrls(value, result=[]) {
  if (Array.isArray(value)) {
    for (const item of value) imageUrls(item,result);
  } else if (isObject(value)) {
    for (const [key,item] of Object.entries(value)) {
      if (/(?:logo|overlay|image|portrait|photo|ads)url$/i.test(key) && typeof item === "string" && item)
        result.push(item);
      else if (item && typeof item === "object") imageUrls(item,result);
    }
  }
  return result;
}

function fillMissing(oldValue, newValue) {
  if (empty(oldValue)) return newValue;
  if (Array.isArray(oldValue) && Array.isArray(newValue) &&
      [...oldValue,...newValue].every(item=>isObject(item) && playerName(item) && item.fn && item.ln)) {
    const incoming=new Map(newValue.map(item=>[playerName(item),item]));
    const existing=new Set(oldValue.map(playerName));
    return [...oldValue.map(item=>incoming.has(playerName(item)) ? fillMissing(item,incoming.get(playerName(item))) : item),
      ...newValue.filter(item=>!existing.has(playerName(item)))];
  }
  if (!isObject(oldValue) || !isObject(newValue)) return oldValue;
  const result = {...oldValue};
  for (const [key,value] of Object.entries(newValue)) result[key] = fillMissing(result[key],value);
  return result;
}

function mergePlayer(oldPlayer, newPlayer) {
  const result = fillMissing(oldPlayer,newPlayer);
  const previous = oldPlayer.attributes || {};
  const incoming = newPlayer.attributes || {};
  if (Object.keys(previous).length || Object.keys(incoming).length) {
    result.attributes = {...previous};
    for (const [key,pair] of Object.entries(incoming)) {
      result.attributes[key] = previous[key] ? pair.map((value,i)=>Math.min(value,previous[key][i])) : pair;
    }
  }
  return result;
}

export function mergeTeam(previous, incoming) {
  if (!previous) return incoming;
  const result = fillMissing(previous,incoming);
  const incomingPlayers = new Map(incoming.roster.map(player=>[playerName(player),player]));
  const seen = new Set();
  result.roster = previous.roster.map(player=>{
    const key=playerName(player);
    seen.add(key);
    return incomingPlayers.has(key) ? mergePlayer(player,incomingPlayers.get(key)) : player;
  });
  result.roster.push(...incoming.roster.filter(player=>!seen.has(playerName(player))));
  return result;
}

export class TeamLibrary {
  constructor(state) { this.state=state; }
  async fetch(request) {
    const params = new URL(request.url).searchParams;
    const logoKey = params.get("logo");
    if (logoKey) {
      if (request.method === "GET")
        return Response.json({ok:true,logos:await this.state.storage.get("logo:"+logoKey) || {}},{headers});
      if (request.method !== "PUT") return fail("Method not allowed.",405);
      const {style,logo}=await request.json();
      let saved,created=false;
      await this.state.storage.transaction(async txn=>{
        const logos=await txn.get("logo:"+logoKey) || {};
        if (!logos[style]) {
          logos[style]=logo;
          await txn.put("logo:"+logoKey,logos);
          created=true;
        }
        saved=logos[style];
      });
      return Response.json({ok:true,logo:saved,created},{headers});
    }
    const key = params.get("team");
    if (request.method === "GET" && !key)
      return Response.json({ok:true,teams:await this.state.storage.get("index") || []},{headers});
    if (!key) return fail("Team name is required.");
    if (request.method === "GET") return Response.json({ok:true,team:await this.state.storage.get("team:"+key) || null},{headers});
    if (request.method !== "PUT") return fail("Method not allowed.",405);
    const team = await request.json();
    if (!validateTeam(team)) return fail("Invalid team data or duplicate player names.");
    await this.state.storage.transaction(async txn=>{
      const previous=await txn.get("team:"+key);
      await txn.put("team:"+key,mergeTeam(previous,team));
      if (!previous) {
        const index=await txn.get("index") || [];
        index.push({city:team.city,name:team.name});
        await txn.put("index",index);
      }
    });
    return Response.json({ok:true},{headers});
  }
}

async function readLimited(request, limit) {
  if (!request.body || Number(request.headers.get("content-length")) > limit) throw new Error("Request is too large.");
  const reader=request.body.getReader(), chunks=[];
  let length=0;
  while (true) {
    const {value,done}=await reader.read();
    if (done) break;
    length+=value.byteLength;
    if (length>limit) { await reader.cancel(); throw new Error("Request is too large."); }
    chunks.push(value);
  }
  const result=new Uint8Array(length);
  let offset=0;
  for (const chunk of chunks) {result.set(chunk,offset);offset+=chunk.length;}
  return result;
}

async function jsonBody(request, limit) {
  if ((request.headers.get("content-type") || "").split(";")[0] !== "application/json") throw new Error("JSON is required.");
  return JSON.parse(new TextDecoder().decode(await readLimited(request,limit)));
}

export async function handleTeamLibrary(request,env) {
  if (!env.TEAM_LIBRARY) return fail("Team library is unavailable.",503);
  const url=new URL(request.url), library=parseLibraryName(url.searchParams.get("collection"));
  const team=normalized(url.searchParams.get("team"));
  if (!library || team.length>160 || (request.method==="PUT" && !team)) return fail("Enter a league, season and team name.");
  if (!["GET","PUT"].includes(request.method)) return fail("Method not allowed.",405);
  const object=env.TEAM_LIBRARY.get(env.TEAM_LIBRARY.idFromName(JSON.stringify([library.league,library.season])));
  const target="https://team.internal/?"+new URLSearchParams({team});
  if (request.method === "GET") return object.fetch(target,{method:"GET"});
  if (request.headers.get("origin") !== url.origin) return fail("Invalid request origin.",403);
  let data;
  try { data=await jsonBody(request,2*1024*1024); } catch (error) { return fail(`Invalid team upload: ${error.message}`); }
  if (!validateTeam(data) || normalized(`${data.city} ${data.name}`) !== team) return fail("Invalid team data or team identity.");
  for (const image of new Set(imageUrls(data))) {
    let imageUrl;
    try { imageUrl=new URL(image); } catch { return fail("Team images must be hosted by this generator."); }
    const match=imageUrl.pathname.match(/^\/api\/team-image\/([a-f0-9]{64})$/);
    if (imageUrl.origin!==url.origin || !match || imageUrl.search || imageUrl.hash)
      return fail("Team images must be hosted by this generator.");
    if (!env.TEAM_IMAGES) return fail("Team image storage is unavailable.",503);
    if (!await env.TEAM_IMAGES.head("images/"+match[1])) return fail("A hosted team image is missing.");
  }
  return object.fetch(target,{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify(data)});
}

export async function handleTeamLogo(request,env) {
  if (!env.TEAM_LIBRARY) return fail("Team library is unavailable.",503);
  const url=new URL(request.url), library=parseLibraryName(url.searchParams.get("collection"));
  const team=normalized(url.searchParams.get("team"));
  const gender=url.searchParams.get("gender"), level=url.searchParams.get("level");
  if (!library || !team || team.length>160 || !["male","female"].includes(gender) || !["pro","college"].includes(level))
    return fail("Invalid team logo identity.");
  if (!["GET","PUT"].includes(request.method)) return fail("Method not allowed.",405);
  const object=env.TEAM_LIBRARY.get(env.TEAM_LIBRARY.idFromName(JSON.stringify(["logo",library.league,library.year,gender,level])));
  const target="https://team.internal/?"+new URLSearchParams({logo:team});
  if (request.method==="GET") return object.fetch(target,{method:"GET"});
  if (request.headers.get("origin")!==url.origin) return fail("Invalid request origin.",403);
  const teams=env.TEAM_LIBRARY.get(env.TEAM_LIBRARY.idFromName(JSON.stringify([library.league,library.season])));
  const teamResponse=await teams.fetch("https://team.internal/?"+new URLSearchParams({team}),{method:"GET"});
  const teamData=await teamResponse.json();
  if (!teamResponse.ok || !teamData.team) return fail("Team is not in this collection.",404);
  let data;
  try { data=await jsonBody(request,4096); } catch { return fail("Invalid logo request."); }
  if (!isObject(data) || !["pixel","realistic"].includes(data.style) ||
      typeof data.logoURL!=="string" || typeof data.attribution!=="string" ||
      !data.attribution.trim() || data.attribution.length>500) return fail("Invalid logo data.");
  let image;
  try { image=new URL(data.logoURL); } catch { return fail("Logo must be hosted by this generator."); }
  const match=image.pathname.match(/^\/api\/team-image\/([a-f0-9]{64})$/);
  if (image.origin!==url.origin || !match || image.search || image.hash)
    return fail("Logo must be hosted by this generator.");
  if (!env.TEAM_IMAGES) return fail("Team image storage is unavailable.",503);
  const stored=await env.TEAM_IMAGES.get("images/"+match[1]);
  if (!stored) return fail("A hosted logo is missing.");
  try { await validateLogoPng(await readLimited(new Response(stored.body),1024*1024)); }
  catch (error) { return fail(`Invalid hosted logo: ${error.message}`,422); }
  const payload={style:data.style,logo:{logoURL:image.href,attribution:data.attribution.trim()}};
  return object.fetch(target,{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
}

function safeDropboxUrl(value) {
  let url;
  try { url=new URL(value); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || url.port ||
      !["www.dropbox.com","dropbox.com","dl.dropboxusercontent.com","www.dropboxusercontent.com"].includes(url.hostname)) return null;
  return url;
}

function imageType(bytes) {
  if (bytes.length>=8 && [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)) return "image/png";
  if (bytes.length>=3 && bytes[0]===255 && bytes[1]===216 && bytes[2]===255) return "image/jpeg";
  if (bytes.length>=6 && ["GIF87a","GIF89a"].includes(new TextDecoder().decode(bytes.slice(0,6)))) return "image/gif";
  if (bytes.length>=12 && new TextDecoder().decode(bytes.slice(0,4))==="RIFF" &&
      new TextDecoder().decode(bytes.slice(8,12))==="WEBP") return "image/webp";
  return null;
}

async function validateLogoPng(bytes) {
  if (imageType(bytes)!=="image/png" || bytes.length<45) throw new Error("A valid 256×256 PNG is required.");
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const parts=[];
  let offset=8, width=0, height=0, channels=0, sawEnd=false, sawData=false, dataEnded=false, sawPalette=false;
  const crc32=chunk=>{
    let crc=0xffffffff;
    for (const byte of chunk) {
      crc^=byte;
      for (let bit=0;bit<8;bit++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    return (crc^0xffffffff)>>>0;
  };
  while (offset+12<=bytes.length) {
    const length=view.getUint32(offset);
    if (length>bytes.length-offset-12) throw new Error("Invalid PNG chunk.");
    const type=new TextDecoder().decode(bytes.subarray(offset+4,offset+8));
    const data=bytes.subarray(offset+8,offset+8+length);
    if (!/^[A-Za-z]{2}[A-Z][A-Za-z]$/.test(type)) throw new Error("Invalid PNG chunk type.");
    if (crc32(bytes.subarray(offset+4,offset+8+length))!==view.getUint32(offset+8+length))
      throw new Error("Invalid PNG checksum.");
    if (offset===8) {
      if (type!=="IHDR" || length!==13) throw new Error("Invalid PNG header.");
      width=view.getUint32(offset+8); height=view.getUint32(offset+12);
      const color=bytes[offset+17];
      channels=color===6?4:color===2?3:0;
      if (width!==256 || height!==256) throw new Error("Logo must be exactly 256×256 pixels.");
      if (bytes[offset+16]!==8 || !channels || bytes[offset+18]!==0 ||
          bytes[offset+19]!==0 || bytes[offset+20]!==0)
        throw new Error("Logo must be a non-interlaced 8-bit RGB or RGBA PNG.");
    } else if (type==="IHDR") throw new Error("Invalid PNG header.");
    else if (type==="PLTE") {
      if (sawPalette || sawData || !length || length>768 || length%3) throw new Error("Invalid PNG palette.");
      sawPalette=true;
    } else if (type!=="IDAT" && type!=="IEND" && type[0]===type[0].toUpperCase())
      throw new Error("Unsupported PNG critical chunk.");
    if (type==="IDAT") {
      if (dataEnded) throw new Error("Invalid PNG data order.");
      sawData=true;
      parts.push(data);
    } else if (sawData) dataEnded=true;
    offset+=length+12;
    if (type==="IEND") {
      if (length || !sawData || offset!==bytes.length) throw new Error("Invalid PNG ending.");
      sawEnd=true;
      break;
    }
  }
  if (!sawEnd) throw new Error("Incomplete PNG.");
  const rowLength=1+width*channels, expected=rowLength*height;
  const reader=new Blob(parts).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
  let total=0;
  try {
    while (true) {
      const {value,done}=await reader.read();
      if (done) break;
      if (total+value.length>expected) throw new Error("PNG image data is too large.");
      for (let i=0;i<value.length;i++) {
        if ((total+i)%rowLength===0 && value[i]>4) throw new Error("Invalid PNG row filter.");
      }
      total+=value.length;
    }
  } finally { await reader.cancel(); }
  if (total!==expected) throw new Error("Incomplete PNG image data.");
}

async function fetchImage(source) {
  let url=safeDropboxUrl(source);
  if (!url) throw new Error("Only HTTPS Dropbox image links are supported.");
  if (url.hostname.endsWith("dropbox.com")) url.searchParams.set("dl","1");
  for (let i=0;i<5;i++) {
    const response=await fetch(url.toString(),{redirect:"manual",signal:AbortSignal.timeout(15000)});
    if ([301,302,303,307,308].includes(response.status)) {
      const location=response.headers.get("location");
      url=location ? safeDropboxUrl(new URL(location,url).toString()) : null;
      if (!url) throw new Error("Dropbox redirected to an unsupported host.");
      continue;
    }
    if (!response.ok) throw new Error(`Dropbox returned HTTP ${response.status}.`);
    const bytes=await readLimited(response,5*1024*1024);
    const type=imageType(bytes);
    if (!type) throw new Error("The link did not return a supported PNG, JPEG, GIF, or WebP image.");
    return {bytes,type};
  }
  throw new Error("Too many Dropbox redirects.");
}

async function reserveImage(bucket,hash,size,limit) {
  const key="quota/manifest.json";
  for (let attempt=0;attempt<30;attempt++) {
    const existing=await bucket.get(key);
    const manifest=existing ? await existing.json() : {bytes:0,images:{}};
    if (!Number.isSafeInteger(manifest.bytes) || manifest.bytes<0 || !isObject(manifest.images)) throw new Error("Image quota data is invalid.");
    if (Object.hasOwn(manifest.images,hash)) return;
    if (manifest.bytes+size>limit) throw new Error("Image storage limit reached.");
    manifest.bytes+=size;
    manifest.images[hash]=size;
    const onlyIf=existing ? {etagMatches:existing.etag} : new Headers({"if-none-match":"*"});
    if (await bucket.put(key,JSON.stringify(manifest),{onlyIf})) return;
  }
  throw new Error("Image storage is busy; please retry.");
}

export async function handleTeamImage(request,env) {
  if (!env.TEAM_IMAGES) return fail("Team image storage is unavailable.",503);
  const url=new URL(request.url);
  if (request.method === "GET") {
    const hash=url.pathname.split("/").pop();
    if (!/^[a-f0-9]{64}$/.test(hash)) return fail("Invalid image ID.",400);
    const object=await env.TEAM_IMAGES.get("images/"+hash);
    if (!object) return fail("Image not found.",404);
    return new Response(object.body,{headers:{"content-type":object.httpMetadata?.contentType || "application/octet-stream",
      "x-content-type-options":"nosniff","cache-control":"public, max-age=31536000, immutable"}});
  }
  if (request.method !== "POST") return fail("Method not allowed.",405);
  if (request.headers.get("origin") !== url.origin) return fail("Invalid request origin.",403);
  const limit=Number(env.TEAM_IMAGE_LIMIT_BYTES);
  if (!Number.isSafeInteger(limit) || limit<=0) return fail("Image storage limit is not configured.",503);
  try {
    let bytes,type;
    if ((request.headers.get("content-type") || "").split(";")[0]==="image/png") {
      bytes=await readLimited(request,1024*1024);
      await validateLogoPng(bytes);
      type="image/png";
    } else {
      const source=await jsonBody(request,4096);
      if (!isObject(source) || typeof source.url !== "string" || source.url.length>2048)
        return fail("Invalid image URL.");
      ({bytes,type}=await fetchImage(source.url));
    }
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
    await reserveImage(env.TEAM_IMAGES,hash,bytes.byteLength,limit);
    await env.TEAM_IMAGES.put("images/"+hash,bytes,{httpMetadata:{contentType:type}});
    return Response.json({ok:true,url:new URL("/api/team-image/"+hash,url.origin).toString()},{headers});
  } catch (error) {
    return fail(`Image import failed: ${error.message}`,422);
  }
}
