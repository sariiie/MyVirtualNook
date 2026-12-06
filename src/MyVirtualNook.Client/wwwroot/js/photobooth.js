// wwwroot/js/photobooth.js
// Solo photobooth studio (camera, live backgrounds, live filters, live stickers),
// layered shot capture, and interactive photo-strip builder + border sticker editor.
// Depends on boothArt.js.
window.photobooth = (() => {
  const SHOT_W = 520, SHOT_H = 390, PAD = 40, GAP = 24, FOOTER = 156;
  const SCENE_W = 960, SCENE_H = 720;
  const VISION = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
  const MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";
  const TAU = Math.PI * 2;

  // ---- Shared Strip State ----
  let shots = []; // { rawCanvas (960x720), cutoutCanvas (960x720|null), stickers: [] }
  let strip = null; // export canvas
  let stripPreview = null; // interactive preview canvas
  let stripConfig = {
    frameHex: "#FFD1DC",
    borderPattern: "solid",
    borderPreset: "none",
    bgId: "none",
    filterId: "normal",
    dateText: "",
    darkText: false,
  };
  let borderStickers = [];
  let selectedBorder = null;
  let borderDrag = null;
  let borderBound = false;

  // ---- Solo Studio State ----
  let soloStream = null, soloVideo = null, soloCanvas = null, soloCtx = null, soloDotnet = null;
  let soloRaf = 0, soloBgId = "none", soloFilterId = "normal", soloMirror = true;
  let soloStickers = [], soloSelected = null, soloDrag = null, soloBound = false;
  let soloVisible = true, soloObserver = null, lastSoloFrame = 0;
  let segmenter = null, segLoading = false, usingGpu = true, segErrors = 0, lastTs = 0, lastSeg = 0, segEvery = 60;
  let flip = null, maskImage = null;
  const maskCanvas = document.createElement("canvas");
  const soloCutout = { canvas: document.createElement("canvas"), ready: false };

  const uid = () => Math.random().toString(36).slice(2, 9);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // ---- Solo Camera & Segmentation ----
  async function startSolo(canvasEl, videoEl, dotnetRef) {
    stop();
    soloDotnet = dotnetRef;
    soloCanvas = canvasEl;
    soloCanvas.width = SCENE_W;
    soloCanvas.height = SCENE_H;
    soloCtx = soloCanvas.getContext("2d");
    soloVideo = videoEl;

    // Check camera API availability (often missing in HTTP or restricted in-app WebViews like Messenger)
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("Camera is not available in this browser. If you're using an in-app browser (like Messenger), tap ••• and choose 'Open in browser' (Chrome or Safari).");
    }

    // Try facingMode: "user" first; fall back to any available camera
    // (some in-app browsers on Android/iOS don't support facingMode)
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
    } catch (e1) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false
        });
      } catch (e2) {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
    }
    soloStream = stream;
    soloVideo.setAttribute("playsinline", "");
    soloVideo.setAttribute("webkit-playsinline", "");
    soloVideo.muted = true;
    soloVideo.srcObject = soloStream;
    await soloVideo.play();

    bindSoloPointer();
    soloVisible = true;
    if ("IntersectionObserver" in window && soloCanvas) {
      soloObserver = new IntersectionObserver(entries => {
        soloVisible = entries[0] ? entries[0].isIntersecting : true;
      }, { threshold: 0.05 });
      soloObserver.observe(soloCanvas);
    }
    soloRaf = requestAnimationFrame(soloLoop);

    // Preload background-removal model in background so virtual BGs work before or after snapping.
    ensureSegmenter().then(() => {
      if (soloDotnet) soloDotnet.invokeMethodAsync("OnSegmenterReady").catch(() => {});
    }).catch(err => console.warn("[photobooth] segmenter preload skipped:", err));
  }

  function stop() {
    cancelAnimationFrame(soloRaf);
    soloRaf = 0;
    if (soloObserver) { soloObserver.disconnect(); soloObserver = null; }
    if (soloStream) { soloStream.getTracks().forEach(t => t.stop()); soloStream = null; }
    soloCutout.ready = false;
    unbindSoloPointer();
  }

  async function ensureSegmenter(forceCpu = false) {
    if (segmenter) return;
    if (segLoading && !forceCpu) return;
    segLoading = true;
    try {
      const { FilesetResolver, ImageSegmenter } = await import(`${VISION}/vision_bundle.mjs`);
      const fileset = await FilesetResolver.forVisionTasks(`${VISION}/wasm`);
      const make = delegate => ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL, delegate },
        runningMode: "VIDEO",
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      });
      if (forceCpu) { usingGpu = false; segmenter = await make("CPU"); return; }
      try { segmenter = await make("GPU"); }
      catch { usingGpu = false; segmenter = await make("CPU"); }
    } finally {
      segLoading = false;
    }
  }

  function paintCutout(video, mask, mw, mh) {
    if (flip === null) {
      let mid = 0, midN = 0, top = 0, topN = 0;
      for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
        const v = mask[y * mw + x];
        if (y > mh * 0.45 && x > mw * 0.35 && x < mw * 0.65) { mid += v; midN++; }
        else if (y < mh * 0.25) { top += v; topN++; }
      }
      const d = mid / midN - top / topN;
      if (Math.abs(d) < 0.25) return;
      flip = d < 0;
    }

    if (maskCanvas.width !== mw || maskCanvas.height !== mh) {
      maskCanvas.width = mw; maskCanvas.height = mh;
      maskImage = maskCanvas.getContext("2d").createImageData(mw, mh);
    }
    const d = maskImage.data;
    for (let i = 0; i < mask.length; i++) {
      let p = flip ? 1 - mask[i] : mask[i];
      p = (p - 0.35) / 0.3;
      d[i * 4 + 3] = p <= 0 ? 0 : p >= 1 ? 255 : p * 255;
    }
    maskCanvas.getContext("2d").putImageData(maskImage, 0, 0);

    const vw = video.videoWidth, vh = video.videoHeight;
    const c = soloCutout.canvas;
    if (c.width !== vw || c.height !== vh) { c.width = vw; c.height = vh; }
    const g = c.getContext("2d");
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, vw, vh);
    g.drawImage(video, 0, 0, vw, vh);
    g.globalCompositeOperation = "destination-in";
    g.drawImage(maskCanvas, 0, 0, vw, vh);
    g.globalCompositeOperation = "source-over";
    soloCutout.ready = true;
  }

  function drawCropped(ctx, src, w, h, mirrored) {
    const sw0 = src.videoWidth || src.width;
    const sh0 = src.videoHeight || src.height;
    if (!sw0 || !sh0) return;
    const target = w / h;
    let sw = sw0, sh = sw0 / target;
    if (sh > sh0) { sh = sh0; sw = sh0 * target; }
    const sx = (sw0 - sw) / 2, sy = (sh0 - sh) / 2;
    ctx.save();
    if (mirrored) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
    ctx.restore();
  }

  function composeSolo() {
    if (!soloCtx || !soloVideo || soloVideo.readyState < 2) return;
    soloCtx.clearRect(0, 0, SCENE_W, SCENE_H);

    if (soloBgId !== "none" && soloCutout.ready) {
      soloCtx.drawImage(window.boothArt.getBgCanvas(soloBgId), 0, 0, SCENE_W, SCENE_H);
      drawCropped(soloCtx, soloCutout.canvas, SCENE_W, SCENE_H, soloMirror);
    } else {
      drawCropped(soloCtx, soloVideo, SCENE_W, SCENE_H, soloMirror);
    }

    window.boothArt.applyFilter(soloCtx, soloFilterId);

    soloStickers.forEach(s => window.boothArt.drawSticker(soloCtx, s));
    const sel = soloSelected && soloStickers.find(s => s.id === soloSelected);
    if (sel) {
      soloCtx.save();
      soloCtx.setLineDash([8, 6]); soloCtx.lineWidth = 3; soloCtx.strokeStyle = "#4A3B5C";
      soloCtx.beginPath(); soloCtx.arc(sel.x, sel.y, sel.size * 0.58, 0, TAU); soloCtx.stroke();
      soloCtx.restore();
    }
  }

  function soloLoop(t) {
    soloRaf = requestAnimationFrame(soloLoop);
    // Pause rendering/segmentation when scrolled off-screen to keep page scrolling smooth
    if (!soloVisible) return;
    // Cap live preview to ~30fps to prevent mobile CPU/scroll lag
    if (t - lastSoloFrame < 32) return;
    lastSoloFrame = t;
    if (segmenter && soloVideo && soloVideo.readyState >= 2 && soloVideo.videoWidth && t - lastSeg >= segEvery) {
      lastSeg = t;
      const t0 = performance.now();
      try {
        lastTs = Math.max(performance.now(), lastTs + 1);
        segmenter.segmentForVideo(soloVideo, lastTs, res => {
          try {
            const m = res && res.confidenceMasks && res.confidenceMasks[0];
            if (m) paintCutout(soloVideo, m.getAsFloat32Array(), m.width, m.height);
          } finally {
            if (res && typeof res.close === "function") res.close();
          }
        });
        segErrors = 0;
      } catch (err) {
        console.warn("solo segmentation failed", err);
        if (++segErrors === 3 && usingGpu) { segmenter = null; ensureSegmenter(true).catch(() => {}); }
      }
      segEvery = Math.min(200, Math.max(55, (performance.now() - t0) * 2.5));
    }
    composeSolo();
  }

  // ---- Solo Canvas Sticker Pointer Controls ----
  function canvasPoint(el, e, w, h) {
    const r = el.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (w / r.width), y: (e.clientY - r.top) * (h / r.height) };
  }
  function hitSticker(list, pt) {
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i];
      if (Math.hypot(pt.x - s.x, pt.y - s.y) <= s.size * 0.55) return s;
    }
    return null;
  }

  function onSoloDown(e) {
    const pt = canvasPoint(soloCanvas, e, SCENE_W, SCENE_H);
    const s = hitSticker(soloStickers, pt);
    soloSelected = s ? s.id : null;
    if (!s) return;
    soloDrag = { id: s.id, dx: s.x - pt.x, dy: s.y - pt.y };
    soloStickers.push(soloStickers.splice(soloStickers.indexOf(s), 1)[0]);
    soloCanvas.setPointerCapture(e.pointerId);
    e.preventDefault();
  }
  function onSoloMove(e) {
    if (!soloDrag) return;
    const s = soloStickers.find(x => x.id === soloDrag.id);
    if (!s) return;
    const pt = canvasPoint(soloCanvas, e, SCENE_W, SCENE_H);
    s.x = clamp(pt.x + soloDrag.dx, 0, SCENE_W);
    s.y = clamp(pt.y + soloDrag.dy, 0, SCENE_H);
  }
  function onSoloUp() { soloDrag = null; }

  function bindSoloPointer() {
    if (!soloCanvas || soloBound) return;
    soloBound = true;
    soloCanvas.style.cursor = "grab";
    soloCanvas.addEventListener("pointerdown", onSoloDown);
    soloCanvas.addEventListener("pointermove", onSoloMove);
    soloCanvas.addEventListener("pointerup", onSoloUp);
    soloCanvas.addEventListener("pointercancel", onSoloUp);
  }
  function unbindSoloPointer() {
    if (!soloCanvas || !soloBound) return;
    soloBound = false;
    soloCanvas.removeEventListener("pointerdown", onSoloDown);
    soloCanvas.removeEventListener("pointermove", onSoloMove);
    soloCanvas.removeEventListener("pointerup", onSoloUp);
    soloCanvas.removeEventListener("pointercancel", onSoloUp);
  }

  function setSoloBackground(id) {
    soloBgId = id || "none";
    if (soloBgId !== "none") ensureSegmenter().catch(() => {});
  }
  function setSoloFilter(id) { soloFilterId = id || "normal"; }
  function toggleSoloMirror() { soloMirror = !soloMirror; return soloMirror; }
  function getSoloMirror() { return soloMirror; }
  function isSegmenterReady() { return !!segmenter && soloCutout.ready; }

  function addSoloSticker(kind) {
    if (!window.boothArt.STICKERS[kind] || soloStickers.length >= 40) return;
    const s = { id: uid(), kind, x: SCENE_W * (0.35 + Math.random() * 0.3), y: SCENE_H * (0.2 + Math.random() * 0.3), size: 130, rot: Math.round(Math.random() * 30 - 15) };
    soloStickers.push(s);
    soloSelected = s.id;
  }

  function soloStickerAction(name) {
    if (name === "clear") { soloStickers = []; soloSelected = null; return; }
    const s = soloStickers.find(x => x.id === soloSelected) || soloStickers[soloStickers.length - 1];
    if (!s) return;
    if (name === "bigger") s.size = Math.min(400, s.size * 1.15);
    else if (name === "smaller") s.size = Math.max(40, s.size / 1.15);
    else if (name === "rotate") s.rot = (s.rot || 0) + 15;
    else if (name === "delete") { soloStickers = soloStickers.filter(x => x !== s); soloSelected = null; }
  }

  // ---- Layered Shot Capture ----
  function reset() {
    shots = [];
    strip = null;
  }

  function snap() {
    const raw = document.createElement("canvas");
    raw.width = SCENE_W; raw.height = SCENE_H;
    drawCropped(raw.getContext("2d"), soloVideo, SCENE_W, SCENE_H, soloMirror);

    let cutout = null;
    if (soloCutout.ready) {
      cutout = document.createElement("canvas");
      cutout.width = SCENE_W; cutout.height = SCENE_H;
      drawCropped(cutout.getContext("2d"), soloCutout.canvas, SCENE_W, SCENE_H, soloMirror);
    }

    const snapStickers = soloStickers.map(s => ({ ...s }));
    shots.push({ rawCanvas: raw, cutoutCanvas: cutout, stickers: snapStickers });
    return shots.length;
  }

  function addLayeredShot(rawCanvas, cutoutCanvas, stickersSnapshot) {
    const raw = document.createElement("canvas");
    raw.width = SCENE_W; raw.height = SCENE_H;
    raw.getContext("2d").drawImage(rawCanvas, 0, 0, SCENE_W, SCENE_H);

    let cutout = null;
    if (cutoutCanvas) {
      cutout = document.createElement("canvas");
      cutout.width = SCENE_W; cutout.height = SCENE_H;
      cutout.getContext("2d").drawImage(cutoutCanvas, 0, 0, SCENE_W, SCENE_H);
    }

    shots.push({
      rawCanvas: raw,
      cutoutCanvas: cutout,
      stickers: Array.isArray(stickersSnapshot) ? stickersSnapshot.map(s => ({ ...s })) : []
    });
    return shots.length;
  }

  function addShot(srcCanvas) {
    return addLayeredShot(srcCanvas, null, []);
  }

  // ---- Strip Composition & Border Sticker Editor ----
  function roundedPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function stripDims() {
    const n = Math.max(1, shots.length);
    return {
      n,
      w: SHOT_W + PAD * 2,
      h: PAD + n * SHOT_H + (n - 1) * GAP + FOOTER
    };
  }

  let shotComposer = null;
  function getShotComposer() {
    if (!shotComposer) {
      shotComposer = document.createElement("canvas");
      shotComposer.width = SCENE_W; shotComposer.height = SCENE_H;
    }
    return shotComposer;
  }

  function renderStripTo(targetCanvas, includeSelection) {
    if (!shots.length) return;
    const { n, w, h } = stripDims();
    if (targetCanvas.width !== w || targetCanvas.height !== h) {
      targetCanvas.width = w; targetCanvas.height = h;
    }
    const ctx = targetCanvas.getContext("2d");

    // 1. Frame color & pattern (film mode gets wider padding for sprockets)
    const pat = stripConfig.borderPattern;
    const isFilm = pat === "film";
    const isCoquette = pat === "coquette";
    const isCherry = pat === "cherry";
    const isDenim = pat === "denim";
    const framePad = isFilm ? 54 : PAD;

    window.boothArt.drawBorderPattern(ctx, w, h, stripConfig.frameHex, pat);

    // 2. Compose & draw each of the 4 shots
    const comp = getShotComposer();
    const cg = comp.getContext("2d");

    shots.forEach((shot, i) => {
      cg.clearRect(0, 0, SCENE_W, SCENE_H);
      if (stripConfig.bgId && stripConfig.bgId !== "none" && shot.cutoutCanvas) {
        cg.drawImage(window.boothArt.getBgCanvas(stripConfig.bgId), 0, 0, SCENE_W, SCENE_H);
        cg.drawImage(shot.cutoutCanvas, 0, 0, SCENE_W, SCENE_H);
      } else {
        cg.drawImage(shot.rawCanvas, 0, 0, SCENE_W, SCENE_H);
      }

      window.boothArt.applyFilter(cg, stripConfig.filterId);
      shot.stickers.forEach(s => window.boothArt.drawSticker(cg, s));

      const shotW = isFilm ? (w - framePad * 2) : SHOT_W;
      const shotH = isFilm ? Math.round(shotW * (SHOT_H / SHOT_W)) : SHOT_H;
      const shotGap = isFilm ? 10 : GAP;
      const x = framePad, y = (isFilm ? 50 : PAD) + i * (shotH + shotGap);

      ctx.save();
      if (isDenim && i === 1) {
        // Tilted postage-stamp middle frame for Y2K Denim Scrapbook
        const cx = x + shotW / 2, cy = y + shotH / 2;
        ctx.translate(cx, cy);
        ctx.rotate(-0.042);
        // Navy scalloped stamp mat behind the tilted photo
        ctx.fillStyle = "#172E54";
        ctx.fillRect(-shotW / 2 - 14, -shotH / 2 - 14, shotW + 28, shotH + 28);
        ctx.fillStyle = "#2F5485";
        for (let sx = -shotW / 2 - 14; sx <= shotW / 2 + 14; sx += 16) {
          ctx.beginPath(); ctx.arc(sx, -shotH / 2 - 14, 5, 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.arc(sx, shotH / 2 + 14, 5, 0, TAU); ctx.fill();
        }
        ctx.beginPath();
        ctx.rect(-shotW / 2, -shotH / 2, shotW, shotH);
        ctx.clip();
        ctx.drawImage(comp, 0, 0, SCENE_W, SCENE_H, -shotW / 2, -shotH / 2, shotW, shotH);
        ctx.restore();
      } else {
        if (isFilm) {
          ctx.beginPath(); ctx.rect(x, y, shotW, shotH); ctx.clip();
        } else if (isDenim) {
          roundedPath(ctx, x, y, shotW, shotH, 8); ctx.clip();
        } else if (isCoquette) {
          roundedPath(ctx, x, y, shotW, shotH, 10); ctx.clip();
        } else if (isCherry) {
          roundedPath(ctx, x, y, shotW, shotH, 46); ctx.clip();
        } else {
          roundedPath(ctx, x, y, shotW, shotH, 28); ctx.clip();
        }
        ctx.drawImage(comp, 0, 0, SCENE_W, SCENE_H, x, y, shotW, shotH);
        ctx.restore();
      }

      if (isFilm) {
        // Sharp film-negative border: dark edge + amber highlight
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(255, 196, 100, 0.6)";
        ctx.strokeRect(x, y, shotW, shotH);
      } else if (isDenim) {
        if (i !== 1) {
          ctx.save();
          ctx.lineWidth = 10;
          ctx.strokeStyle = "#172E54";
          roundedPath(ctx, x, y, shotW, shotH, 8);
          ctx.stroke();
          ctx.lineWidth = 2;
          ctx.setLineDash([7, 5]);
          ctx.strokeStyle = "rgba(255,255,255,0.6)";
          roundedPath(ctx, x - 2, y - 2, shotW + 4, shotH + 4, 8);
          ctx.stroke();
          ctx.restore();
        }
      } else if (isCoquette) {
        ctx.lineWidth = 8;
        ctx.strokeStyle = "#ffffff";
        roundedPath(ctx, x, y, shotW, shotH, 10);
        ctx.stroke();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "rgba(232, 145, 175, 0.7)";
        roundedPath(ctx, x + 2, y + 2, shotW - 4, shotH - 4, 8);
        ctx.stroke();
      } else if (isCherry) {
        ctx.lineWidth = 6;
        ctx.strokeStyle = "#D9385A";
        roundedPath(ctx, x, y, shotW, shotH, 46);
        ctx.stroke();
      } else {
        ctx.lineWidth = 8;
        ctx.strokeStyle = "#ffffff";
        roundedPath(ctx, x, y, shotW, shotH, 28);
        ctx.stroke();
      }
    });

    // 3. Built-in theme accents + optional preset border stickers
    if (window.boothArt.drawThemeStripAccents) {
      window.boothArt.drawThemeStripAccents(ctx, w, h, framePad, SHOT_H, GAP, n, pat);
    }
    window.boothArt.drawPresetBorderStickers(ctx, w, h, PAD, SHOT_H, GAP, n, stripConfig.borderPreset);

    // 4. Footer
    const fy = h - FOOTER;
    const useLightText = stripConfig.darkText || isDenim || isFilm;
    ctx.fillStyle = useLightText ? "#FFFDF8" : "#4A3B5C";
    ctx.textAlign = "center";
    ctx.font = '600 46px Fredoka, "Trebuchet MS", sans-serif';
    ctx.fillText("my virtual nook", w / 2, fy + (isCherry ? 52 : 66));
    ctx.font = '400 28px Fredoka, "Trebuchet MS", sans-serif';
    ctx.fillText(stripConfig.dateText || "", w / 2, fy + (isCherry ? 88 : 110));

    // 5. Custom interactive border stickers (on top so you can place them anywhere!)
    borderStickers.forEach(s => window.boothArt.drawSticker(ctx, s));

    if (includeSelection && selectedBorder) {
      const sel = borderStickers.find(s => s.id === selectedBorder);
      if (sel) {
        ctx.save();
        ctx.setLineDash([8, 6]); ctx.lineWidth = 3;
        ctx.strokeStyle = stripConfig.darkText ? "#FFF1B5" : "#4A3B5C";
        ctx.beginPath(); ctx.arc(sel.x, sel.y, sel.size * 0.56, 0, TAU); ctx.stroke();
        ctx.restore();
      }
    }
  }

  function redrawStrip() {
    if (!shots.length) return null;
    if (!strip) strip = document.createElement("canvas");
    renderStripTo(strip, false);
    if (stripPreview) renderStripTo(stripPreview, true);
    return strip.toDataURL("image/png");
  }

  async function buildStrip(options) {
    try { await document.fonts.load('600 44px Fredoka'); } catch { /* fallback */ }
    if (typeof options === "string") {
      stripConfig.frameHex = options;
      stripConfig.dateText = arguments[1] || "";
    } else if (options) {
      stripConfig = { ...stripConfig, ...options };
    }
    return redrawStrip();
  }

  // ---- Strip Preview Pointer Dragging ----
  function onStripDown(e) {
    if (!shots.length) return;
    const { w, h } = stripDims();
    const pt = canvasPoint(stripPreview, e, w, h);
    const s = hitSticker(borderStickers, pt);
    selectedBorder = s ? s.id : null;
    if (s) {
      borderDrag = { id: s.id, dx: s.x - pt.x, dy: s.y - pt.y };
      borderStickers.push(borderStickers.splice(borderStickers.indexOf(s), 1)[0]);
      stripPreview.setPointerCapture(e.pointerId);
      e.preventDefault();
    }
    renderStripTo(stripPreview, true);
  }
  function onStripMove(e) {
    if (!borderDrag) return;
    const s = borderStickers.find(x => x.id === borderDrag.id);
    if (!s) return;
    const { w, h } = stripDims();
    const pt = canvasPoint(stripPreview, e, w, h);
    s.x = clamp(pt.x + borderDrag.dx, 0, w);
    s.y = clamp(pt.y + borderDrag.dy, 0, h);
    renderStripTo(stripPreview, true);
  }
  function onStripUp() {
    if (!borderDrag) return;
    borderDrag = null;
    redrawStrip();
  }

  function bindStripCanvas(canvasEl) {
    if (!canvasEl) return;
    if (stripPreview === canvasEl && borderBound) {
      renderStripTo(stripPreview, true);
      return;
    }
    unbindStripCanvas();
    stripPreview = canvasEl;
    borderBound = true;
    stripPreview.style.cursor = "grab";
    stripPreview.style.touchAction = "none";
    stripPreview.addEventListener("pointerdown", onStripDown);
    stripPreview.addEventListener("pointermove", onStripMove);
    stripPreview.addEventListener("pointerup", onStripUp);
    stripPreview.addEventListener("pointercancel", onStripUp);
    renderStripTo(stripPreview, true);
  }

  function unbindStripCanvas() {
    if (!stripPreview || !borderBound) return;
    borderBound = false;
    stripPreview.removeEventListener("pointerdown", onStripDown);
    stripPreview.removeEventListener("pointermove", onStripMove);
    stripPreview.removeEventListener("pointerup", onStripUp);
    stripPreview.removeEventListener("pointercancel", onStripUp);
    stripPreview = null;
  }

  function addBorderSticker(kind) {
    if (!window.boothArt.STICKERS[kind] || borderStickers.length >= 30) return;
    const { n, w, h } = stripDims();
    // Place along borders or footer by default so it frames the photos nicely!
    const spots = [
      { x: PAD + 20, y: PAD + 14 },
      { x: w - PAD - 20, y: PAD + 14 },
      { x: w * 0.22 + Math.random() * (w * 0.56), y: h - 55 },
      { x: PAD + 10, y: PAD + SHOT_H + GAP / 2 },
      { x: w - PAD - 10, y: PAD + SHOT_H * 2 + GAP * 1.5 },
    ];
    const spot = spots[borderStickers.length % spots.length];
    const s = {
      id: uid(),
      kind,
      x: spot.x + (Math.random() * 14 - 7),
      y: spot.y + (Math.random() * 10 - 5),
      size: 64,
      rot: Math.round(Math.random() * 24 - 12),
    };
    borderStickers.push(s);
    selectedBorder = s.id;
    redrawStrip();
  }

  function borderStickerAction(name) {
    if (name === "clear") { borderStickers = []; selectedBorder = null; redrawStrip(); return; }
    const s = borderStickers.find(x => x.id === selectedBorder) || borderStickers[borderStickers.length - 1];
    if (!s) return;
    if (name === "bigger") s.size = Math.min(180, s.size * 1.15);
    else if (name === "smaller") s.size = Math.max(26, s.size / 1.15);
    else if (name === "rotate") s.rot = (s.rot || 0) + 15;
    else if (name === "delete") { borderStickers = borderStickers.filter(x => x !== s); selectedBorder = null; }
    redrawStrip();
  }

  function clearBorderStickers() {
    borderStickers = [];
    selectedBorder = null;
    redrawStrip();
  }

  function dataUrlToBlob(dataUrl, mime) {
    const parts = dataUrl.split(",");
    const bin = atob(parts[1]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 3000);
  }

  function getStripDataUrl(mime = "image/png", quality = 0.92) {
    redrawStrip();
    if (!strip) return null;
    return strip.toDataURL(mime, quality);
  }

  function download(filename, mime, quality) {
    redrawStrip();
    if (!strip) return false;
    const dataUrl = strip.toDataURL(mime, quality);
    const blob = dataUrlToBlob(dataUrl, mime);

    // On iOS, <a download> is unreliable; use native Share Sheet (Save Image / Save to Files) if supported
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (isIOS && navigator.canShare) {
      const file = new File([blob], filename, { type: mime });
      if (navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: filename }).catch(() => {});
        return true;
      }
    }

    triggerBlobDownload(blob, filename);
    return true;
  }

  async function share(filename) {
    redrawStrip();
    if (!strip) return false;
    const dataUrl = strip.toDataURL("image/png");
    const blob = dataUrlToBlob(dataUrl, "image/png");
    const file = new File([blob], filename, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "Our photobooth strip" });
        return true;
      } catch (e) {
        if (e && e.name === "AbortError") return true;
        return false;
      }
    }
    return false;
  }

  return {
    // Strip & border API
    reset, addShot, addLayeredShot, buildStrip, bindStripCanvas, unbindStripCanvas,
    addBorderSticker, borderStickerAction, clearBorderStickers,
    getStripDataUrl, download, share,
    // Solo studio API
    startSolo, stop, snap,
    setSoloBackground, setSoloFilter, toggleSoloMirror, getSoloMirror, isSegmenterReady,
    addSoloSticker, soloStickerAction,
  };
})();
