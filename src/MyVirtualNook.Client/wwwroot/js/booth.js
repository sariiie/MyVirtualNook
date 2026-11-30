// wwwroot/js/booth.js - the two-person booth: video call, background removal, shared scene.
// Needs SignalR, boothArt.js, and photobooth.js.
window.nookBooth = (() => {
  const W = 960, H = 720;
  const PERSON_HEIGHT = 0.85;
  const CENTERS = [0.30, 0.70];
  const ICE_SERVERS = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun.relay.metered.ca:80" },
    { urls: "turn:free.expressturn.com:3478", username: "000000002111458717", credential: "3ajgepRsrYdBRJcAoj8orK4LzeQ=" },
    { urls: "turn:free.expressturn.com:3478?transport=tcp", username: "000000002111458717", credential: "3ajgepRsrYdBRJcAoj8orK4LzeQ=" },
    { urls: "turn:global.relay.metered.ca:80", username: "0e92cf74ea74a9afee72162b", credential: "cwih849eggfr/Dcx" },
    { urls: "turn:global.relay.metered.ca:80?transport=tcp", username: "0e92cf74ea74a9afee72162b", credential: "cwih849eggfr/Dcx" },
    { urls: "turn:global.relay.metered.ca:443", username: "0e92cf74ea74a9afee72162b", credential: "cwih849eggfr/Dcx" },
    { urls: "turns:global.relay.metered.ca:443?transport=tcp", username: "0e92cf74ea74a9afee72162b", credential: "cwih849eggfr/Dcx" },
  ];
  const VISION = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
  const MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";
  const TAU = Math.PI * 2;

  // ---- State ----
  let dotnet, conn, pc, slot = 0;
  let canvas, ctx, localVideo, remoteVideo, localStream;
  let bgId = "cotton", bgCanvas = null, filterId = "normal";
  let visionFileset = null, usingGpu = true, segErrors = 0;
  let rafId = 0, lastFrame = 0, lastSeg = 0, segEvery = 55, segTurn = 0;
  let leaving = false, pointerBound = false;

  const mirror = { local: false, remote: false };
  try { mirror.local = localStorage.getItem("nook.mirror") === "1"; } catch {}

  let stickers = [];
  let selected = null;
  let drag = null, sendTimer = 0;
  const pendingIce = [];
  const cut = { local: makeCut(), remote: makeCut() };

  function makeCut() {
    return {
      canvas: document.createElement("canvas"),
      maskCanvas: document.createElement("canvas"),
      maskImage: null,
      flip: null,
      segmenter: null,
      lastTs: 0,
      busy: false,
      ready: false,
    };
  }

  // ---- Server base ----
  let configuredHubBase = "";
  function setHubBase(url) {
    if (url) configuredHubBase = String(url).replace(/\/$/, "");
  }

  function hubBase() {
    const fromUrl = new URLSearchParams(location.search).get("hub");
    if (fromUrl) sessionStorage.setItem("nook.hub", fromUrl);
    const saved = sessionStorage.getItem("nook.hub");
    if (saved) return saved.replace(/\/$/, "");
    if (configuredHubBase) return configuredHubBase;
    const local = ["localhost", "127.0.0.1"].includes(location.hostname);
    if (!local) {
      return location.hostname.endsWith(".railway.app")
        ? location.origin
        : "https://myvirtualnook-production.up.railway.app";
    }
    return location.protocol === "https:" ? "https://localhost:7283" : "http://localhost:5279";
  }

  function inviteLink(code) {
    const url = new URL("together", document.baseURI);
    url.searchParams.set("room", code);
    const hub = hubBase();
    const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)/.test(hub);
    if (!isLocal && hub !== location.origin) url.searchParams.set("hub", hub);
    return url.toString();
  }

  async function invite(link) {
    const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
    if (mobile && navigator.share) {
      try {
        await navigator.share({ title: "Join my booth", text: "Come take photos with me in My Virtual Nook", url: link });
        return "shared";
      } catch (e) {
        if (e.name === "AbortError") return "cancelled";
      }
    }
    try { await navigator.clipboard.writeText(link); return "copied"; } catch { return "failed"; }
  }

  // ---- Placing and moving stickers ----
  const uid = () => Math.random().toString(36).slice(2, 9);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const byId = id => stickers.find(s => s.id === id);

  function syncTouch() { if (canvas) canvas.style.touchAction = stickers.length ? "none" : "auto"; }

  function sendStickers() {
    if (conn) conn.invoke("SetStickers", JSON.stringify(stickers)).catch(() => {});
  }
  function queueSend() {
    if (sendTimer) return;
    sendTimer = setTimeout(() => { sendTimer = 0; sendStickers(); }, 70);
  }

  function cleanStickers(arr) {
    if (!Array.isArray(arr)) return [];
    return arr.slice(0, 40).filter(s => s && window.boothArt.STICKERS[s.kind]).map(s => ({
      id: String(s.id).slice(0, 12),
      kind: s.kind,
      x: clamp(+s.x || 0, 0, W), y: clamp(+s.y || 0, 0, H),
      size: clamp(+s.size || 120, 40, 400), rot: +s.rot || 0,
    }));
  }

  function canvasPoint(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
  }
  function hit(pt) {
    for (let i = stickers.length - 1; i >= 0; i--) {
      const s = stickers[i];
      if (Math.hypot(pt.x - s.x, pt.y - s.y) <= s.size * 0.5) return s;
    }
    return null;
  }
  function onDown(e) {
    const pt = canvasPoint(e), s = hit(pt);
    selected = s ? s.id : null;
    if (!s) return;
    drag = { id: s.id, dx: s.x - pt.x, dy: s.y - pt.y };
    stickers.push(stickers.splice(stickers.indexOf(s), 1)[0]);
    canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
  }
  function onMove(e) {
    if (!drag) return;
    const s = byId(drag.id);
    if (!s) return;
    const pt = canvasPoint(e);
    s.x = clamp(pt.x + drag.dx, 0, W);
    s.y = clamp(pt.y + drag.dy, 0, H);
    queueSend();
  }
  function onUp() {
    if (!drag) return;
    drag = null;
    sendStickers();
  }
  function bindPointer() {
    if (!canvas || pointerBound) return;
    pointerBound = true;
    canvas.style.cursor = "grab";
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    syncTouch();
  }
  function unbindPointer() {
    if (!canvas || !pointerBound) return;
    pointerBound = false;
    canvas.removeEventListener("pointerdown", onDown);
    canvas.removeEventListener("pointermove", onMove);
    canvas.removeEventListener("pointerup", onUp);
    canvas.removeEventListener("pointercancel", onUp);
  }

  function addSticker(kind) {
    if (!window.boothArt.STICKERS[kind] || stickers.length >= 40) return;
    const s = { id: uid(), kind, x: W * (0.38 + Math.random() * 0.24), y: H * (0.2 + Math.random() * 0.25), size: 130, rot: Math.round(Math.random() * 30 - 15) };
    stickers.push(s);
    selected = s.id;
    syncTouch();
    sendStickers();
  }

  function stickerAction(name) {
    if (name === "clear") { stickers = []; selected = null; }
    else {
      const s = byId(selected) || stickers[stickers.length - 1];
      if (!s) return;
      if (name === "bigger") s.size = Math.min(400, s.size * 1.15);
      else if (name === "smaller") s.size = Math.max(40, s.size / 1.15);
      else if (name === "rotate") s.rot = (s.rot || 0) + 15;
      else if (name === "delete") { stickers = stickers.filter(x => x !== s); selected = null; }
    }
    syncTouch();
    sendStickers();
  }

  function applyBg(id) {
    bgId = id || "cotton";
    bgCanvas = window.boothArt.getBgCanvas(bgId);
  }

  // ---- Cutting people out ----
  async function createSegmenter(fileset, forceCpu) {
    const { ImageSegmenter } = await import(`${VISION}/vision_bundle.mjs`);
    const make = delegate => ImageSegmenter.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL, delegate },
      runningMode: "VIDEO",
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    });
    if (forceCpu) { usingGpu = false; return await make("CPU"); }
    try { return await make("GPU"); }
    catch { usingGpu = false; return await make("CPU"); }
  }

  async function ensureSegmenter(forceCpu = false) {
    if (!visionFileset) {
      const { FilesetResolver } = await import(`${VISION}/vision_bundle.mjs`);
      visionFileset = await FilesetResolver.forVisionTasks(`${VISION}/wasm`);
    }
    if (!cut.local.segmenter || forceCpu) {
      cut.local.segmenter?.close?.();
      cut.local.segmenter = await createSegmenter(visionFileset, forceCpu);
    }
    if (!cut.remote.segmenter || forceCpu) {
      cut.remote.segmenter?.close?.();
      cut.remote.segmenter = await createSegmenter(visionFileset, forceCpu);
    }
  }

  function segment(video, target) {
    if (!target.segmenter || target.busy || video.readyState < 2 || !video.videoWidth) return;
    target.busy = true;
    target.lastTs = Math.max(performance.now(), target.lastTs + 1);
    try {
      target.segmenter.segmentForVideo(video, target.lastTs, result => {
        try {
          const m = result && result.confidenceMasks && result.confidenceMasks[0];
          if (m) paintCutout(video, target, m.getAsFloat32Array(), m.width, m.height);
        } finally {
          target.busy = false;
          result?.close?.();
        }
      });
    } catch (err) {
      target.busy = false;
      throw err;
    }
  }

  function paintCutout(video, target, mask, mw, mh) {
    if (target.flip === null) {
      let mid = 0, midN = 0, top = 0, topN = 0;
      for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
        const v = mask[y * mw + x];
        if (y > mh * 0.45 && x > mw * 0.35 && x < mw * 0.65) { mid += v; midN++; }
        else if (y < mh * 0.25) { top += v; topN++; }
      }
      const d = mid / midN - top / topN;
      if (Math.abs(d) < 0.25) return;
      target.flip = d < 0;
    }

    const mc = target.maskCanvas;
    if (mc.width !== mw || mc.height !== mh) {
      mc.width = mw; mc.height = mh;
      target.maskImage = mc.getContext("2d").createImageData(mw, mh);
    }
    const d = target.maskImage.data;
    for (let i = 0; i < mask.length; i++) {
      let p = target.flip ? 1 - mask[i] : mask[i];
      p = (p - 0.35) / 0.3;
      d[i * 4 + 3] = p <= 0 ? 0 : p >= 1 ? 255 : p * 255;
    }
    mc.getContext("2d").putImageData(target.maskImage, 0, 0);

    const vw = video.videoWidth, vh = video.videoHeight;
    const scale = vw > 640 ? 640 / vw : 1;
    const cw = Math.round(vw * scale), ch = Math.round(vh * scale);
    const c = target.canvas;
    if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
    const g = c.getContext("2d");
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, cw, ch);
    g.drawImage(video, 0, 0, cw, ch);
    g.globalCompositeOperation = "destination-in";
    g.drawImage(mc, 0, 0, cw, ch);
    g.globalCompositeOperation = "source-over";
    target.ready = true;
  }

  function renderPeopleTo(targetCtx) {
    const people = slot === 0
      ? [[cut.local, mirror.local], [cut.remote, mirror.remote]]
      : [[cut.remote, mirror.remote], [cut.local, mirror.local]];
    people.forEach(([p, flipped], i) => {
      if (!p.ready) return;
      const s = (H * PERSON_HEIGHT) / p.canvas.height;
      const w = p.canvas.width * s, h = p.canvas.height * s;
      const x = W * CENTERS[i] - w / 2, y = H - h;
      if (flipped) {
        targetCtx.save();
        targetCtx.translate(x + w, y);
        targetCtx.scale(-1, 1);
        targetCtx.drawImage(p.canvas, 0, 0, w, h);
        targetCtx.restore();
      } else {
        targetCtx.drawImage(p.canvas, x, y, w, h);
      }
    });
  }

  function compose() {
    if (!bgCanvas) return;
    ctx.drawImage(bgCanvas, 0, 0);
    renderPeopleTo(ctx);

    // Apply cute or funny live filter
    window.boothArt.applyFilter(ctx, filterId);

    // Render shared stickers
    stickers.forEach(s => window.boothArt.drawSticker(ctx, s));

    const sel = selected && byId(selected);
    if (sel) {
      ctx.save();
      ctx.setLineDash([8, 6]); ctx.lineWidth = 3; ctx.strokeStyle = "#4A3B5C";
      ctx.beginPath(); ctx.arc(sel.x, sel.y, sel.size * 0.58, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  }

  function loop(t) {
    rafId = requestAnimationFrame(loop);
    if (t - lastFrame < 33) return;
    lastFrame = t;

    if (t - lastSeg >= segEvery) {
      lastSeg = t;
      const t0 = performance.now();
      try {
        const remoteReady = remoteVideo && remoteVideo.srcObject && remoteVideo.readyState >= 2 && remoteVideo.videoWidth > 0;
        if (segTurn === 0 || !remoteReady) {
          segment(localVideo, cut.local);
        } else {
          segment(remoteVideo, cut.remote);
        }
        segTurn = 1 - segTurn;
        segErrors = 0;
      } catch (err) {
        console.warn("segmentation failed", err);
        if (++segErrors === 3 && usingGpu) { ensureSegmenter(true).catch(console.error); }
      }
      segEvery = Math.min(180, Math.max(45, (performance.now() - t0) * 2.2));
    }
    compose();
  }

  // ---- Camera ----
  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("Camera is not available in this browser. If you're using an in-app browser (like Messenger), tap ••• and choose 'Open in browser' (Chrome or Safari).");
    }
    const video = { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } };
    try {
      localStream = await navigator.mediaDevices.getUserMedia({ video, audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      try {
        localStream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
      } catch {
        localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
    }
    localVideo.setAttribute("playsinline", "");
    localVideo.setAttribute("webkit-playsinline", "");
    localVideo.srcObject = localStream;
    await localVideo.play();
  }

  // ---- WebRTC ----
  function send(obj) { return conn.invoke("Signal", JSON.stringify(obj)); }

  function closePeer() {
    if (pc) { pc.ontrack = pc.onicecandidate = pc.onconnectionstatechange = null; pc.close(); pc = null; }
    pendingIce.length = 0;
    if (remoteVideo) remoteVideo.srcObject = null;
    cut.remote.ready = false;
    cut.remote.flip = null;
    cut.remote.busy = false;
  }

  function createPeer() {
    closePeer();
    pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    localStream.getTracks().forEach(t => pc.addTrack(t, localStream));
    pc.ontrack = e => {
      if (remoteVideo.srcObject !== e.streams[0]) remoteVideo.srcObject = e.streams[0];
      remoteVideo.muted = false;
      remoteVideo.play().catch(() => {
        remoteVideo.muted = true;
        remoteVideo.play().catch(() => {});
        dotnet.invokeMethodAsync("OnNeedsSoundTap");
      });
    };
    pc.onicecandidate = e => {
      if (e.candidate) {
        send({ type: "ice", candidate: e.candidate }).catch(() => {});
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc && pc.connectionState === "connected") capVideoBitrate(pc);
      dotnet.invokeMethodAsync("OnConnection", pc ? pc.connectionState : "closed");
    };
  }

  async function capVideoBitrate(peer) {
    try {
      for (const sender of peer.getSenders()) {
        if (sender.track && sender.track.kind === "video") {
          const params = sender.getParameters();
          if (!params.encodings || !params.encodings.length) params.encodings = [{}];
          params.encodings[0].maxBitrate = 450_000;
          params.encodings[0].maxFramerate = 24;
          await sender.setParameters(params);
        }
      }
    } catch {}
  }

  async function flushIce() {
    while (pendingIce.length) await pc.addIceCandidate(pendingIce.shift()).catch(() => {});
  }

  async function makeOffer() {
    createPeer();
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await send({ type: "offer", sdp: pc.localDescription });
  }

  async function onSignal(m) {
    if (m.type === "offer") {
      createPeer();
      await pc.setRemoteDescription(m.sdp);
      await flushIce();
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await send({ type: "answer", sdp: pc.localDescription });
    } else if (m.type === "answer") {
      if (pc) { await pc.setRemoteDescription(m.sdp); await flushIce(); }
    } else if (m.type === "ice") {
      if (pc && pc.remoteDescription) await pc.addIceCandidate(m.candidate).catch(() => {});
      else pendingIce.push(m.candidate);
    }
  }

  // ---- SignalR ----
  async function connectHub() {
    conn = new signalR.HubConnectionBuilder().withUrl(hubBase() + "/boothhub").build();
    conn.on("PeerJoined", async () => {
      dotnet.invokeMethodAsync("OnPeerChanged", true);
      conn.invoke("SetBackground", bgId).catch(() => {});
      conn.invoke("SetFilter", filterId).catch(() => {});
      conn.invoke("SetMirror", mirror.local).catch(() => {});
      sendStickers();
      try { await makeOffer(); } catch (e) { console.error(e); }
    });
    conn.on("PeerLeft", () => { closePeer(); mirror.remote = false; dotnet.invokeMethodAsync("OnPeerChanged", false); });
    conn.on("Mirror", on => { mirror.remote = !!on; });
    conn.on("Filter", id => {
      filterId = id;
      dotnet.invokeMethodAsync("OnFilter", id);
    });
    conn.on("Stickers", json => {
      try { stickers = cleanStickers(JSON.parse(json)); } catch { return; }
      if (selected && !byId(selected)) selected = null;
      syncTouch();
    });
    conn.on("Signal", json => onSignal(JSON.parse(json)).catch(console.error));
    conn.on("Background", id => { applyBg(id); dotnet.invokeMethodAsync("OnBackground", bgId); });
    conn.on("SessionStart", () => dotnet.invokeMethodAsync("OnSessionStart"));
    conn.onclose(() => { if (!leaving) dotnet.invokeMethodAsync("OnHubClosed"); });
    await conn.start();
  }

  // ---- Public API ----
  async function join(code, dotnetRef, canvasEl, localEl, remoteEl) {
    dotnet = dotnetRef;
    leaving = false;
    canvas = canvasEl; canvas.width = W; canvas.height = H; ctx = canvas.getContext("2d");
    localVideo = localEl; remoteVideo = remoteEl;
    bindPointer();
    applyBg(bgId);

    await startCamera();
    try { await ensureSegmenter(); } catch (err) { console.warn("segmenter init skipped:", err); }
    await connectHub();

    const res = await conn.invoke("Join", code);
    if (!res.ok) { await leave(); return res; }
    slot = res.slot;
    conn.invoke("SetMirror", mirror.local).catch(() => {});
    rafId = requestAnimationFrame(loop);
    return res;
  }

  async function leave() {
    leaving = true;
    stickers = []; selected = null; drag = null;
    if (sendTimer) { clearTimeout(sendTimer); sendTimer = 0; }
    cancelAnimationFrame(rafId); rafId = 0;
    unbindPointer();
    closePeer();
    if (localStream) { localStream.getTracks().forEach(t => t.stop()); localStream = null; }
    cut.local.ready = false;
    cut.local.flip = null;
    cut.local.busy = false;
    cut.local.segmenter?.close?.(); cut.local.segmenter = null;
    cut.remote.segmenter?.close?.(); cut.remote.segmenter = null;
    if (conn) { const c = conn; conn = null; try { await c.stop(); } catch {} }
  }

  return {
    setHubBase,
    join,
    leave,
    backgroundList: () => window.boothArt.backgroundList(false),
    stickerList: () => window.boothArt.stickerList(),
    addSticker,
    stickerAction,
    inviteLink,
    invite,
    chooseBackground: id => conn.invoke("SetBackground", id),
    chooseFilter: id => conn.invoke("SetFilter", id),
    requestStart: () => conn.invoke("RequestStart"),
    snap() {
      const keep = selected;
      selected = null;
      compose();

      // Create pure cutout of the two people for post-capture background customization
      const peopleCanvas = document.createElement("canvas");
      peopleCanvas.width = W; peopleCanvas.height = H;
      renderPeopleTo(peopleCanvas.getContext("2d"));

      const snapStickers = stickers.map(s => ({ ...s }));
      const count = window.photobooth.addLayeredShot(canvas, peopleCanvas, snapStickers);
      selected = keep;
      return count;
    },
    getMirror: () => mirror.local,
    toggleMirror() {
      mirror.local = !mirror.local;
      try { localStorage.setItem("nook.mirror", mirror.local ? "1" : "0"); } catch {}
      if (conn) conn.invoke("SetMirror", mirror.local).catch(() => {});
      return mirror.local;
    },
    toggleMic() {
      const tracks = localStream ? localStream.getAudioTracks() : [];
      if (!tracks.length) return false;
      tracks.forEach(t => (t.enabled = !t.enabled));
      return tracks[0].enabled;
    },
    enableSound() { remoteVideo.muted = false; return remoteVideo.play().then(() => true).catch(() => false); },
  };
})();
