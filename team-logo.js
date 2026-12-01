(function () {
  const $ = id => document.getElementById(id);
  const candidates = $("hlLogoCandidates"), status = $("hlLogoChoiceStatus");
  const rights = $("hlLogoRights"), own = $("hlLogoOwn"), file = $("hlLogoOwnFile");
  const style = $("hlLogoOwnStyle"), back = $("hlLogoChoiceBack");
  let context = null, version = 0, busy = false;

  function hostedImage(source) {
    let url;
    try { url = new URL(source, location.origin); } catch { return ""; }
    return url.origin === location.origin && /^\/api\/team-image\/[a-f0-9]{64}$/.test(url.pathname) &&
      !url.search && !url.hash ? url.href : "";
  }

  function imageFrom(url) {
    return new Promise((resolve,reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("The logo image could not be decoded."));
      image.src = url;
    });
  }

  function render(image, pixel) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = pixel ? 32 : 256;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Image processing is unavailable in this browser.");
    const scale = Math.min(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
    const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
    ctx.drawImage(image,(canvas.width-width)/2,(canvas.height-height)/2,width,height);
    if (!pixel) return canvas;
    const output = document.createElement("canvas");
    output.width = output.height = 256;
    const out = output.getContext("2d");
    if (!out) throw new Error("Image processing is unavailable in this browser.");
    out.imageSmoothingEnabled = false;
    out.drawImage(canvas,0,0,256,256);
    return output;
  }

  function png(canvas) {
    return new Promise((resolve,reject) => canvas.toBlob(blob =>
      blob ? resolve(blob) : reject(new Error("Could not encode the logo as PNG.")), "image/png"));
  }

  function setBusy(value) {
    busy = value;
    back.disabled = $("hlLogoUseOwn").disabled = $("hlLogoOwnSave").disabled = $("hlLogoSkip").disabled = value;
    for (const button of candidates.children) button.disabled = value;
  }

  function finish(current, selectedStyle, notice) {
    version++;
    context = null;
    setBusy(false);
    current.onReady(current.team,selectedStyle,notice);
  }

  async function getJson(url, options) {
    const response = await fetch(url,options);
    const body = await response.json();
    if (!response.ok || !body.ok) throw new Error(body.error || `HTTP ${response.status}`);
    return body;
  }

  async function save(canvas, selectedStyle) {
    if (!context || busy) return;
    if (!rights.checked) {
      status.textContent = "Confirm you have permission to reproduce, modify and share this logo.";
      return;
    }
    const attribution = $("hlLogoCredit").value.trim();
    if (!attribution || attribution.length>500) {
      status.textContent = "Enter the logo's source and creator, including any required credit.";
      return;
    }
    const current = context, operation = version;
    setBusy(true);
    status.textContent = "Saving the approved logo...";
    try {
      const blob = await png(canvas);
      const {url} = await getJson("/api/team-image", {method:"POST",headers:{"content-type":"image/png"},body:blob});
      const params = new URLSearchParams({collection:current.selectedCollection,
        team:`${current.team.city} ${current.team.name}`.trim(),gender:current.selection.gender,level:current.selection.level});
      const endpoint = "/api/team-logo?" + params;
      const result = await getJson(endpoint,{method:"PUT",headers:{"content-type":"application/json"},
        body:JSON.stringify({style:selectedStyle,logoURL:url,attribution})});
      const saved = hostedImage(result.logo?.logoURL);
      if (!saved) throw new Error("The saved logo could not be verified.");
      if (operation !== version || !current.isCurrent()) return;
      const savedContext = {...current,team:{...current.team,_hlLogoStyles:{...current.team._hlLogoStyles,[selectedStyle]:result.logo}}};
      finish(savedContext,selectedStyle,result.created ? "" : `A ${selectedStyle} logo was already saved for this team and season; that logo is being used.`);
    } catch (error) {
      if (operation === version && current.isCurrent()) status.textContent = `Could not save logo: ${error.message}`;
    } finally {
      if (operation === version) setBusy(false);
    }
  }

  async function showCandidates(current, operation) {
    const pixelSource = hostedImage(current.team._hlLogoStyles?.pixel?.logoURL);
    const original = hostedImage(current.team.logoURL);
    const source = hostedImage(current.team._hlLogoStyles?.realistic?.logoURL) ||
      (original && original !== pixelSource ? original : "");
    status.textContent = "Preparing logo choices...";
    try {
      const image = source ? await imageFrom(source) : null;
      if (operation !== version || !current.isCurrent()) return;
      if (image && (!image.naturalWidth || !image.naturalHeight || image.naturalWidth>4096 || image.naturalHeight>4096))
        throw new Error("Source logo dimensions are unsupported.");
      for (const selectedStyle of ["realistic","pixel"]) {
        const existing = hostedImage(current.team._hlLogoStyles?.[selectedStyle]?.logoURL);
        if (!existing && !image) continue;
        const canvas = existing ? null : render(image,selectedStyle==="pixel");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "secondary";
        const preview = document.createElement("img");
        preview.src = existing || canvas.toDataURL("image/png");
        preview.alt = `${selectedStyle} logo preview`;
        const label = document.createElement("span");
        label.textContent = `USE ${existing ? "SAVED " : ""}${selectedStyle.toUpperCase()}`;
        button.append(preview,label);
        button.addEventListener("click",()=>{
          if (existing) finish(current,selectedStyle,"");
          else return save(canvas,selectedStyle);
        });
        candidates.append(button);
      }
      candidates.hidden = !candidates.children.length;
      status.textContent = image ? "Choose a version, or use your own image."
        : "No original logo is available to transform. Use your own 256×256 logo or choose a saved style.";
    } catch (error) {
      if (operation === version && current.isCurrent())
        status.textContent = `Could not prepare logo choices: ${error.message} You can use your own image.`;
    }
  }

  window.hlChooseTeamLogo = current => {
    context = current;
    const operation = ++version;
    candidates.replaceChildren();
    candidates.hidden = true;
    rights.checked = false;
    $("hlLogoCredit").value = "";
    own.hidden = true;
    file.value = "";
    style.value = "";
    setBusy(false);
    $("hlLogoChoiceTitle").textContent = `${current.selection.season} ${current.selection.league} ${current.team.city} ${current.team.name}`.trim();
    window.hlShowPage(-5,false);
    showCandidates(current,operation);
  };

  $("hlLogoUseOwn").addEventListener("click",()=>{ own.hidden = false; });
  $("hlLogoSkip").addEventListener("click",()=>{
    if (!busy && context) finish(context,context.selection.logoStyle,"No logo was saved.");
  });
  back.addEventListener("click",()=>{
    if (busy) return;
    version++;
    context = null;
    window.hlShowPage(-3,true);
  });
  $("hlLogoOwnSave").addEventListener("click",async()=>{
    if (busy || !context) return;
    if (!["pixel","realistic"].includes(style.value)) {
      status.textContent = "Select the style of your logo.";
      return;
    }
    if (hostedImage(context.team._hlLogoStyles?.[style.value]?.logoURL)) {
      status.textContent = `A ${style.value} logo is already saved. Choose it or select the other style.`;
      return;
    }
    if (!rights.checked) {
      status.textContent = "Confirm you have permission to reproduce, modify and share this logo.";
      return;
    }
    const selected = file.files[0];
    if (!selected || !["image/png","image/jpeg","image/webp","image/gif"].includes(selected.type) || selected.size>5*1024*1024) {
      status.textContent = "Choose a PNG, JPEG, GIF or WebP logo up to 5 MB.";
      return;
    }
    const current = context, operation = version;
    setBusy(true);
    const objectUrl = URL.createObjectURL(selected);
    try {
      const image = await imageFrom(objectUrl);
      if (operation !== version || !current.isCurrent()) return;
      if (image.naturalWidth!==256 || image.naturalHeight!==256)
        throw new Error("Your logo must be exactly 256×256 pixels.");
      const canvas = render(image,false);
      setBusy(false);
      await save(canvas,style.value);
    } catch (error) {
      if (operation === version && current.isCurrent()) status.textContent = error.message;
    } finally {
      URL.revokeObjectURL(objectUrl);
      if (operation === version) setBusy(false);
    }
  });
})();
