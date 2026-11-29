// wwwroot/js/photobooth.js
// Camera, snapshots, strip drawing and export. Called from Photobooth.razor via JS interop.
window.photobooth = (() => {
  const SHOT_W = 520, SHOT_H = 390, PAD = 40, GAP = 24, FOOTER = 150;
  let stream = null, video = null, shots = [], strip = null;

  async function start(videoEl) {
    stop();
    // Must run from a user tap, or iOS Safari will refuse the camera.
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    });
    video = videoEl;
    video.setAttribute("playsinline", ""); // required on iPhone, or video goes fullscreen
    video.muted = true;
    video.srcObject = stream;
    await video.play();
  }

  function stop() {
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
  }

  function reset() { shots = []; strip = null; }

  // Grab the current video frame, center-cropped to 4:3 and mirrored like a selfie.
  function snap() {
    const c = document.createElement("canvas");
    c.width = SHOT_W; c.height = SHOT_H;
    const ctx = c.getContext("2d");
    const vw = video.videoWidth, vh = video.videoHeight;
    const target = SHOT_W / SHOT_H;
    let sw = vw, sh = vw / target;
    if (sh > vh) { sh = vh; sw = vh * target; }
    const sx = (vw - sw) / 2, sy = (vh - sh) / 2;
    ctx.translate(SHOT_W, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, SHOT_W, SHOT_H);
    shots.push(c);
    return shots.length;
  }

  // Add a shot from any canvas (used by the two-person booth). Center-crops to 4:3.
  function addShot(srcCanvas) {
    const c = document.createElement("canvas");
    c.width = SHOT_W; c.height = SHOT_H;
    const sw = srcCanvas.width, sh = srcCanvas.height;
    const target = SHOT_W / SHOT_H;
    let cw = sw, ch = sw / target;
    if (ch > sh) { ch = sh; cw = sh * target; }
    c.getContext("2d").drawImage(srcCanvas, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, SHOT_W, SHOT_H);
    shots.push(c);
    return shots.length;
  }

  function roundedPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function sparkle(ctx, cx, cy, size, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI / 2) * i;
      ctx.lineTo(cx + Math.cos(a) * size, cy + Math.sin(a) * size);
      ctx.lineTo(cx + Math.cos(a + Math.PI / 4) * size * 0.3, cy + Math.sin(a + Math.PI / 4) * size * 0.3);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Compose the photo strip. Returns a PNG data URL for the preview.
  async function buildStrip(bgHex, dateText) {
    try { await document.fonts.load('600 44px Fredoka'); } catch { /* fall back to system font */ }
    const n = shots.length;
    const w = SHOT_W + PAD * 2;
    const h = PAD + n * SHOT_H + (n - 1) * GAP + FOOTER;
    strip = document.createElement("canvas");
    strip.width = w; strip.height = h;
    const ctx = strip.getContext("2d");

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, w, h);

    shots.forEach((s, i) => {
      const x = PAD, y = PAD + i * (SHOT_H + GAP);
      ctx.save();
      roundedPath(ctx, x, y, SHOT_W, SHOT_H, 28);
      ctx.clip();
      ctx.drawImage(s, x, y);
      ctx.restore();
      ctx.lineWidth = 8;
      ctx.strokeStyle = "#ffffff";
      roundedPath(ctx, x, y, SHOT_W, SHOT_H, 28);
      ctx.stroke();
    });

    // Sparkles in the gaps between photos
    for (let i = 0; i < n - 1; i++) {
      const y = PAD + (i + 1) * SHOT_H + i * GAP + GAP / 2;
      sparkle(ctx, PAD + 40, y, 10, "#ffffff");
      sparkle(ctx, w - PAD - 40, y, 10, "#ffffff");
    }

    // Footer
    const fy = h - FOOTER;
    ctx.fillStyle = "#4A3B5C";
    ctx.textAlign = "center";
    ctx.font = '600 46px Fredoka, "Trebuchet MS", sans-serif';
    ctx.fillText("my virtual nook", w / 2, fy + 66);
    ctx.font = '400 28px Fredoka, "Trebuchet MS", sans-serif';
    ctx.fillText(dateText, w / 2, fy + 110);

    return strip.toDataURL("image/png");
  }

  // Save to the device. mime: "image/png" | "image/jpeg" | "image/webp"
  function download(filename, mime, quality) {
    const a = document.createElement("a");
    a.href = strip.toDataURL(mime, quality);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // Share sheet (lets iPhone users save straight to Photos). Returns false if unsupported.
  async function share(filename) {
    const blob = await new Promise(res => strip.toBlob(res, "image/png"));
    const file = new File([blob], filename, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: "Our photobooth strip" });
      return true;
    }
    return false;
  }

  return { start, stop, reset, snap, addShot, buildStrip, download, share };
})();
