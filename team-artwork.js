(function () {
  const $ = id => document.getElementById(id);
  const type=$("hlImportType"), file=$("hlArtworkFile"), preview=$("hlArtworkPreview");
  const status=$("hlImportStatus"), submit=$("hlArtworkSubmit"), back=$("hlImportBack");
  let previewUrl="";

  function updateType() {
    const artwork=type.value!=="roster";
    $("hlRosterImport").hidden=artwork;
    $("hlArtworkImport").hidden=!artwork;
    $("hlImportSubmit").hidden=artwork;
    submit.hidden=!artwork;
    status.textContent="";
  }

  function showPreview() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl="";
    preview.hidden=true;
    preview.removeAttribute("src");
    const selected=file.files[0];
    if (selected && ["image/png","image/jpeg","image/webp","image/gif"].includes(selected.type) && selected.size<=5*1024*1024) {
      previewUrl=URL.createObjectURL(selected);
      preview.src=previewUrl;
      preview.hidden=false;
    }
  }

  function loadImage(url) {
    return new Promise((resolve,reject)=>{
      const image=new Image();
      image.onload=()=>resolve(image);
      image.onerror=()=>reject(new Error("The image could not be decoded."));
      image.src=url;
    });
  }

  async function json(url,options) {
    const response=await fetch(url,options);
    const data=await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || `HTTP ${response.status}`);
    return data;
  }

  type.addEventListener("change",updateType);
  file.addEventListener("change",showPreview);
  submit.addEventListener("click",async()=>{
    const league=$("hlArtworkLeague").value.trim();
    const season=$("hlArtworkYear").value.trim(), team=$("hlArtworkTeam").value.trim();
    const gender=$("hlArtworkGender").value, level=$("hlArtworkLevel").value;
    const style=$("hlArtworkStyle").value, attribution=$("hlArtworkCredit").value.trim();
    const selected=file.files[0];
    let uploaded=false;
    submit.disabled=back.disabled=type.disabled=true;
    try {
      const match=season.match(/^((?:19|20|21)\d{2})(?:\s*[-–]\s*(\d{2}|(?:19|20|21)\d{2}))?$/);
      const year=match ? Number(match[1]) : 0;
      const end=match?.[2] ? (match[2].length===2 ? Math.floor((year+1)/100)*100+Number(match[2]) : Number(match[2])) : year+1;
      if (!league || league.length>80 || !/[a-z0-9]/i.test(league) || !match || year>2100 || end!==year+1 || !team || team.length>160)
        throw new Error("Enter a league, full team name and valid year or season, such as 1995-96.");
      if (type.value!=="logo" || !["male","female"].includes(gender) || !["pro","college"].includes(level))
        throw new Error("Select the logo type, gender and level.");
      if (!["pixel","realistic"].includes(style)) throw new Error("Select the logo style.");
      if (!attribution || attribution.length>500) throw new Error("Enter the source and creator.");
      if (!$("hlArtworkRights").checked) throw new Error("Confirm you have permission to reproduce, modify and share this image.");
      if (!selected || !["image/png","image/jpeg","image/webp","image/gif"].includes(selected.type) || selected.size>5*1024*1024)
        throw new Error("Choose a PNG, JPEG, GIF or WebP image up to 5 MB.");
      status.textContent="Checking image...";
      const temporary=URL.createObjectURL(selected);
      let image;
      try { image=await loadImage(temporary); } finally { URL.revokeObjectURL(temporary); }
      const width=256, height=256;
      if (image.naturalWidth!==width || image.naturalHeight!==height)
        throw new Error("The logo must be exactly 256×256 pixels.");
      const params=new URLSearchParams({collection:`${league} ${season}`,team,gender,level});
      const endpoint=`/api/team-logo?${params}`;
      const existing=await json(endpoint,{cache:"no-store"});
      if (!existing.logos || typeof existing.logos!=="object" || Array.isArray(existing.logos))
        throw new Error("Invalid logo library response.");
      if (existing.logos[style])
        throw new Error(`A ${style} logo is already saved for this team and season.`);
      const canvas=document.createElement("canvas");
      canvas.width=width; canvas.height=height;
      const context=canvas.getContext("2d");
      if (!context) throw new Error("Image processing is unavailable in this browser.");
      context.drawImage(image,0,0);
      const blob=await new Promise((resolve,reject)=>canvas.toBlob(value=>
        value ? resolve(value) : reject(new Error("Could not encode the image as PNG.")),"image/png"));
      status.textContent="Saving approved image...";
      const result=await json("/api/team-image",{method:"POST",headers:{"content-type":"image/png"},body:blob});
      uploaded=true;
      const saved=await json(endpoint,{method:"PUT",headers:{"content-type":"application/json"},
        body:JSON.stringify({logoURL:result.url,attribution,style})});
      status.textContent=saved.created
        ? `Saved ${style} logo for ${team}, ${league} ${season}.`
        : "Another logo was saved for this team, season and style first; the existing image was retained.";
    } catch (error) {
      status.textContent=`Could not save image: ${error.message}`+
        (uploaded ? " The image was uploaded, but not registered; please retry." : "");
    } finally { submit.disabled=back.disabled=type.disabled=false; }
  });
  updateType();
})();
