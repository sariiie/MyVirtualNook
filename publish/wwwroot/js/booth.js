// wwwroot/js/booth.js - the two-person booth: video call, background removal, shared scene.
// Needs the SignalR browser client (loaded in index.html) and photobooth.js (for the photo strip).
window.nookBooth = (() => {
  // ---- Things you may want to tweak ----
  const W = 960, H = 720;          // the shared scene (4:3)
  const PERSON_HEIGHT = 0.85;      // how tall each person is, as a share of the scene height
  const CENTERS = [0.30, 0.70];    // where the two people stand, as a share of the scene width
  const ICE_SERVERS = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun.relay.metered.ca:80" },
    { urls: "turn:global.relay.metered.ca:80", username: "0e92cf74ea74a9afee72162b", credential: "cwih849eggfr/Dcx" },
    { urls: "turn:global.relay.metered.ca:80?transport=tcp", username: "0e92cf74ea74a9afee72162b", credential: "cwih849eggfr/Dcx" },
    { urls: "turn:global.relay.metered.ca:443", username: "0e92cf74ea74a9afee72162b", credential: "cwih849eggfr/Dcx" },
    { urls: "turns:global.relay.metered.ca:443?transport=tcp", username: "0e92cf74ea74a9afee72162b", credential: "cwih849eggfr/Dcx" },
  ];
  const VISION = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
  const MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";

  console.log("[booth] script v2 loaded, TURN servers:", ICE_SERVERS.filter(s => String(s.urls).startsWith("turn")).length);

  // ---- State ----
  let dotnet, conn, pc, slot = 0;
  let canvas, ctx, localVideo, remoteVideo, localStream;
  let bgId = "cotton", bgCanvas = null;
  let segmenter = null, usingGpu = true, segErrors = 0, lastTs = 0;
  let rafId = 0, lastSeg = 0, segEvery = 60;
  let leaving = false;
  let flip = null;                 // does the model mark the background (true) or the person (false) with high values?
  const pendingIce = [];
  const cut = { local: makeCut(), remote: makeCut() };
  const maskCanvas = document.createElement("canvas");
  let maskImage = null;

  function makeCut() { return { canvas: document.createElement("canvas"), ready: false }; }

  // ---- Where the booth server lives ----
  function hubBase() {
    const fromUrl = new URLSearchParams(location.search).get("hub");
    if (fromUrl) sessionStorage.setItem("nook.hub", fromUrl);
    const saved = sessionStorage.getItem("nook.hub");
    if (saved) return saved.replace(/\/$/, "");
    const local = ["localhost", "127.0.0.1"].includes(location.hostname);
    return local ? "http://localhost:5100" : location.origin;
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

  // ---- Backgrounds, drawn with code so there are no image files to host ----
  function rng(seed) {
    return () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function fillGradient(c, stops) {
    const g = c.createLinearGradient(0, 0, 0, H);
    stops.forEach(([o, col]) => g.addColorStop(o, col));
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }

  function cloud(c, x, y, s) {
    for (const [dx, dy, k] of [[0, 0, 1], [s * 0.8, 10, 0.8], [-s * 0.8, 12, 0.7], [s * 0.3, -s * 0.3, 0.8]]) {
      c.beginPath(); c.arc(x + dx, y + dy, s * k, 0, Math.PI * 2); c.fill();
    }
  }

  const BACKGROUNDS = {
    cotton(c) {
      const g = c.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#FFD1DC"); g.addColorStop(0.5, "#E0BBE4"); g.addColorStop(1, "#BDE0FE");
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      const r = rng(7);
      c.fillStyle = "rgba(255,255,255,.55)";
      for (let i = 0; i < 8; i++) cloud(c, r() * W, r() * H * 0.7, 35 + r() * 50);
    },
    dots(c) {
      c.fillStyle = "#FFF1B5"; c.fillRect(0, 0, W, H);
      c.fillStyle = "#ffffff";
      for (let y = 30, row = 0; y < H + 40; y += 70, row++)
        for (let x = (row % 2) * 35 + 20; x < W + 40; x += 70) { c.beginPath(); c.arc(x, y, 16, 0, Math.PI * 2); c.fill(); }
    },
    stars(c) {
      fillGradient(c, [[0, "#2B2250"], [1, "#6B5B95"]]);
      const r = rng(3);
      for (let i = 0; i < 110; i++) {
        c.fillStyle = `rgba(255,255,255,${0.4 + r() * 0.6})`;
        c.beginPath(); c.arc(r() * W, r() * H, 1 + r() * 2.4, 0, Math.PI * 2); c.fill();
      }
      c.fillStyle = "#FFF1B5"; c.beginPath(); c.arc(810, 140, 58, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#35295C"; c.beginPath(); c.arc(835, 124, 52, 0, Math.PI * 2); c.fill();
    },
    sunset(c) {
      fillGradient(c, [[0, "#BDE0FE"], [0.45, "#FFF1B5"], [0.75, "#FFD1DC"], [1, "#E0BBE4"]]);
      c.fillStyle = "rgba(255,255,255,.7)"; c.beginPath(); c.arc(W / 2, H * 0.6, 130, 0, Math.PI * 2); c.fill();
      c.fillStyle = "rgba(255,255,255,.5)";
      cloud(c, 170, 150, 45); cloud(c, 760, 220, 38);
      c.fillStyle = "rgba(224,187,228,.75)"; c.fillRect(0, H * 0.78, W, H * 0.22);
      c.fillStyle = "rgba(189,224,254,.7)"; c.fillRect(0, H * 0.88, W, H * 0.12);
    },
    meadow(c) {
      fillGradient(c, [[0, "#BDE0FE"], [0.6, "#E8F6E0"], [1, "#CDEAC0"]]);
      c.fillStyle = "rgba(255,255,255,.6)"; cloud(c, 200, 120, 42); cloud(c, 700, 170, 36);
      c.fillStyle = "#CDEAC0"; c.beginPath(); c.ellipse(260, H, 480, 230, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#B5DDA7"; c.beginPath(); c.ellipse(760, H, 520, 190, 0, 0, Math.PI * 2); c.fill();
      const r = rng(11), petals = ["#FFD1DC", "#FFF1B5", "#E0BBE4", "#ffffff"];
      for (let i = 0; i < 36; i++) {
        const x = r() * W, y = H * 0.62 + r() * H * 0.36, s = 7 + r() * 7;
        c.fillStyle = petals[i % petals.length];
        for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; c.beginPath(); c.arc(x + Math.cos(a) * s, y + Math.sin(a) * s, s * 0.7, 0, Math.PI * 2); c.fill(); }
        c.fillStyle = "#FFF1B5"; c.beginPath(); c.arc(x, y, s * 0.55, 0, Math.PI * 2); c.fill();
      }
    },
    curtain(c) {
      c.fillStyle = "#E0BBE4"; c.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x += 80) {
        const g = c.createLinearGradient(x, 0, x + 80, 0);
        g.addColorStop(0, "rgba(255,255,255,.28)"); g.addColorStop(0.5, "rgba(74,59,92,.16)"); g.addColorStop(1, "rgba(255,255,255,.28)");
        c.fillStyle = g; c.fillRect(x, 0, 80, H);
      }
      c.fillStyle = "#FFD1DC"; c.fillRect(0, 0, W, 60);
      for (let x = 0; x < W + 80; x += 80) { c.beginPath(); c.arc(x, 60, 40, 0, Math.PI); c.fill(); }
    },
  };

  function applyBg(id) {
    if (!BACKGROUNDS[id]) id = "cotton";
    bgId = id;
    bgCanvas = document.createElement("canvas");
    bgCanvas.width = W; bgCanvas.height = H;
    BACKGROUNDS[id](bgCanvas.getContext("2d"));
  }

  // ---- Cutting people out ----
  async function ensureSegmenter(forceCpu = false) {
    if (segmenter) return;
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
  }

  function segment(video, target) {
    if (!segmenter || video.readyState < 2 || !video.videoWidth) return;
    lastTs = Math.max(performance.now(), lastTs + 1); // timestamps must keep growing
    segmenter.segmentForVideo(video, lastTs, result => {
      const m = result.confidenceMasks && result.confidenceMasks[0];
      if (m) paintCutout(video, target, m.getAsFloat32Array(), m.width, m.height);
    });
  }

  function paintCutout(video, target, mask, mw, mh) {
    // The model could mark the person or the background with high values. Work it out once:
    // the person is usually in the middle, the background along the top.
    if (flip === null) {
      let mid = 0, midN = 0, top = 0, topN = 0;
      for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
        const v = mask[y * mw + x];
        if (y > mh * 0.45 && x > mw * 0.35 && x < mw * 0.65) { mid += v; midN++; }
        else if (y < mh * 0.25) { top += v; topN++; }
      }
      const d = mid / midN - top / topN;
      if (Math.abs(d) < 0.25) return; // can't tell yet (nobody in the middle of the picture)
      flip = d < 0;
    }

    if (maskCanvas.width !== mw || maskCanvas.height !== mh) {
      maskCanvas.width = mw; maskCanvas.height = mh;
      maskImage = maskCanvas.getContext("2d").createImageData(mw, mh);
    }
    const d = maskImage.data;
    for (let i = 0; i < mask.length; i++) {
      let p = flip ? 1 - mask[i] : mask[i];
      p = (p - 0.35) / 0.3;                       // sharpen the edge a little
      d[i * 4 + 3] = p <= 0 ? 0 : p >= 1 ? 255 : p * 255;
    }
    maskCanvas.getContext("2d").putImageData(maskImage, 0, 0);

    const vw = video.videoWidth, vh = video.videoHeight;
    const c = target.canvas;
    if (c.width !== vw || c.height !== vh) { c.width = vw; c.height = vh; }
    const g = c.getContext("2d");
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, vw, vh);
    g.drawImage(video, 0, 0, vw, vh);
    g.globalCompositeOperation = "destination-in"; // keep only the person
    g.drawImage(maskCanvas, 0, 0, vw, vh);
    g.globalCompositeOperation = "source-over";
    target.ready = true;
  }

  function compose() {
    if (!bgCanvas) return;
    ctx.drawImage(bgCanvas, 0, 0);
    // Slot 0 always stands on the left, slot 1 on the right, so both screens show the same photo.
    const people = slot === 0 ? [cut.local, cut.remote] : [cut.remote, cut.local];
    people.forEach((p, i) => {
      if (!p.ready) return;
      const s = (H * PERSON_HEIGHT) / p.canvas.height;
      const w = p.canvas.width * s, h = p.canvas.height * s;
      ctx.drawImage(p.canvas, W * CENTERS[i] - w / 2, H - h, w, h);
    });
  }

  function loop(t) {
    rafId = requestAnimationFrame(loop);
    if (t - lastSeg >= segEvery) {
      lastSeg = t;
      const t0 = performance.now();
      try {
        segment(localVideo, cut.local);
        if (remoteVideo.srcObject && remoteVideo.readyState >= 2) segment(remoteVideo, cut.remote);
        segErrors = 0;
      } catch (err) {
        console.warn("segmentation failed", err);
        if (++segErrors === 3 && usingGpu) { segmenter = null; ensureSegmenter(true).catch(console.error); }
      }
      segEvery = Math.min(200, Math.max(50, (performance.now() - t0) * 2.5)); // slow down on slow devices
    }
    compose();
  }

  // ---- Camera ----
  async function startCamera() {
    const video = { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } };
    try {
      localStream = await navigator.mediaDevices.getUserMedia({ video, audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      localStream = await navigator.mediaDevices.getUserMedia({ video, audio: false }); // no mic? still join
    }
    localVideo.srcObject = localStream;
    await localVideo.play();
  }

  // ---- Video call (WebRTC) ----
  function send(obj) { return conn.invoke("Signal", JSON.stringify(obj)); }

  function closePeer() {
    if (pc) { pc.ontrack = pc.onicecandidate = pc.onconnectionstatechange = null; pc.close(); pc = null; }
    pendingIce.length = 0;
    if (remoteVideo) remoteVideo.srcObject = null;
    cut.remote.ready = false;
  }

  function createPeer() {
    closePeer();
    pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    localStream.getTracks().forEach(t => pc.addTrack(t, localStream));
    pc.ontrack = e => {
      if (remoteVideo.srcObject !== e.streams[0]) remoteVideo.srcObject = e.streams[0];
      remoteVideo.muted = false;
      remoteVideo.play().catch(() => {
        // The browser wants a tap before it plays sound (common on iPhone). Keep the picture going, ask for a tap.
        remoteVideo.muted = true;
        remoteVideo.play().catch(() => {});
        dotnet.invokeMethodAsync("OnNeedsSoundTap");
      });
    };
    pc.onicecandidate = e => {
      if (e.candidate) {
        console.log("[booth] my candidate:", e.candidate.type);   // host = local, srflx = public, relay = through TURN
        send({ type: "ice", candidate: e.candidate }).catch(() => {});
      } else {
        console.log("[booth] finished gathering candidates");
      }
    };
    pc.onicecandidateerror = e => console.warn("[booth] ICE server problem:", e.url, e.errorCode, e.errorText);
    pc.oniceconnectionstatechange = () => console.log("[booth] ICE state:", pc && pc.iceConnectionState);
    pc.onconnectionstatechange = () => {
      console.log("[booth] connection state:", pc && pc.connectionState);
      dotnet.invokeMethodAsync("OnConnection", pc ? pc.connectionState : "closed");
    };
  }

  async function flushIce() {
    while (pendingIce.length) await pc.addIceCandidate(pendingIce.shift()).catch(() => {});
  }

  // Whoever is already in the room makes the offer when the other person arrives.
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

  // ---- Talking to the booth server ----
  async function connectHub() {
    conn = new signalR.HubConnectionBuilder().withUrl(hubBase() + "/boothhub").build();
    conn.on("PeerJoined", async () => {
      dotnet.invokeMethodAsync("OnPeerChanged", true);
      conn.invoke("SetBackground", bgId).catch(() => {}); // tell the newcomer which background we're using
      try { await makeOffer(); } catch (e) { console.error(e); }
    });
    conn.on("PeerLeft", () => { closePeer(); dotnet.invokeMethodAsync("OnPeerChanged", false); });
    conn.on("Signal", json => onSignal(JSON.parse(json)).catch(console.error));
    conn.on("Background", id => { applyBg(id); dotnet.invokeMethodAsync("OnBackground", bgId); });
    conn.on("SessionStart", () => dotnet.invokeMethodAsync("OnSessionStart"));
    conn.onclose(() => { if (!leaving) dotnet.invokeMethodAsync("OnHubClosed"); });
    await conn.start();
  }

  // ---- What the page calls ----
  async function join(code, dotnetRef, canvasEl, localEl, remoteEl) {
    dotnet = dotnetRef;
    leaving = false;
    canvas = canvasEl; canvas.width = W; canvas.height = H; ctx = canvas.getContext("2d");
    localVideo = localEl; remoteVideo = remoteEl;
    applyBg(bgId);

    await startCamera();
    await ensureSegmenter();
    await connectHub();

    const res = await conn.invoke("Join", code);
    if (!res.ok) { await leave(); return res; }
    slot = res.slot;
    rafId = requestAnimationFrame(loop);
    return res;
  }

  async function leave() {
    leaving = true;
    cancelAnimationFrame(rafId);
    closePeer();
    if (localStream) { localStream.getTracks().forEach(t => t.stop()); localStream = null; }
    cut.local.ready = false;
    if (conn) { const c = conn; conn = null; try { await c.stop(); } catch { /* already closed */ } }
  }

  return {
    join,
    leave,
    inviteLink,
    invite,
    chooseBackground: id => conn.invoke("SetBackground", id),
    requestStart: () => conn.invoke("RequestStart"),
    snap: () => window.photobooth.addShot(canvas),
    toggleMic() {
      const tracks = localStream ? localStream.getAudioTracks() : [];
      if (!tracks.length) return false;
      tracks.forEach(t => (t.enabled = !t.enabled));
      return tracks[0].enabled;
    },
    enableSound() { remoteVideo.muted = false; return remoteVideo.play().then(() => true).catch(() => false); },
  };
})();