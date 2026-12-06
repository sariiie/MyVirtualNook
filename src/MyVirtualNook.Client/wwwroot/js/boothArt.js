// wwwroot/js/boothArt.js
// Shared canvas art engine for Photobooth and Booth for Two:
// - 16 virtual backgrounds (+ optional "none" / original room)
// - Cute & funny stickers (for both live photos and strip borders)
// - Cute & funny live/post-capture filters
// - Strip border patterns & border sticker presets
window.boothArt = (() => {
  const W = 960, H = 720;
  const TAU = Math.PI * 2;

  const P = {
    heart: new Path2D("M0 38 C-62 -2 -38 -46 0 -16 C38 -46 62 -2 0 38 Z"),
    star: new Path2D("M0 -46 L11.8 -16.2 L43.7 -14.2 L19 6.2 L27 37.2 L0 20 L-27 37.2 L-19 6.2 L-43.7 -14.2 L-11.8 -16.2 Z"),
    sparkle: new Path2D("M0 -46 C4 -12 12 -4 46 0 C12 4 4 12 0 46 C-4 12 -12 4 -46 0 C-12 -4 -4 -12 0 -46 Z"),
    moon: new Path2D("M10 -42.8 A44 44 0 1 0 10 42.8 A46 46 0 0 1 10 -42.8 Z"),
    bow: new Path2D("M0 0 L-46 -28 L-46 28 Z M0 0 L46 -28 L46 28 Z"),
    crown: new Path2D("M-42 26 L-48 -22 L-22 0 L0 -34 L22 0 L48 -22 L42 26 Z"),
    strawberry: new Path2D("M0 42 C-42 22 -46 -14 -26 -26 C-10 -34 10 -34 26 -26 C46 -14 42 22 0 42 Z"),
  };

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
      c.beginPath(); c.arc(x + dx, y + dy, s * k, 0, TAU); c.fill();
    }
  }

  function shape(c, path, x, y, size, fill, rot = 0) {
    c.save(); c.translate(x, y); c.rotate(rot); c.scale(size / 100, size / 100);
    c.fillStyle = fill; c.fill(path); c.restore();
  }

  const BG_NAMES = {
    cotton: "Cotton candy", dots: "Polka party", stars: "Starry night", sunset: "Sunset",
    meadow: "Meadow", curtain: "Curtain", rainbow: "Rainbow", strawberry: "Strawberry milk",
    gingham: "Picnic", beach: "Beach day", confetti: "Confetti", bubbles: "Bubbles",
    notebook: "Notebook", aurora: "Aurora", retro: "Retro arcade", hearts: "Love hearts",
    cherry: "Cherry picnic", sakura: "Sakura bloom", cafe: "Cozy café",
    y2kdenim: "Y2K denim", lavender: "Lavender sky", checkered: "Pastel check",
  };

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
        for (let x = (row % 2) * 35 + 20; x < W + 40; x += 70) { c.beginPath(); c.arc(x, y, 16, 0, TAU); c.fill(); }
    },
    stars(c) {
      fillGradient(c, [[0, "#2B2250"], [1, "#6B5B95"]]);
      const r = rng(3);
      for (let i = 0; i < 110; i++) {
        c.fillStyle = `rgba(255,255,255,${0.4 + r() * 0.6})`;
        c.beginPath(); c.arc(r() * W, r() * H, 1 + r() * 2.4, 0, TAU); c.fill();
      }
      c.fillStyle = "#FFF1B5"; c.beginPath(); c.arc(810, 140, 58, 0, TAU); c.fill();
      c.fillStyle = "#35295C"; c.beginPath(); c.arc(835, 124, 52, 0, TAU); c.fill();
    },
    sunset(c) {
      fillGradient(c, [[0, "#BDE0FE"], [0.45, "#FFF1B5"], [0.75, "#FFD1DC"], [1, "#E0BBE4"]]);
      c.fillStyle = "rgba(255,255,255,.7)"; c.beginPath(); c.arc(W / 2, H * 0.6, 130, 0, TAU); c.fill();
      c.fillStyle = "rgba(255,255,255,.5)";
      cloud(c, 170, 150, 45); cloud(c, 760, 220, 38);
      c.fillStyle = "rgba(224,187,228,.75)"; c.fillRect(0, H * 0.78, W, H * 0.22);
      c.fillStyle = "rgba(189,224,254,.7)"; c.fillRect(0, H * 0.88, W, H * 0.12);
    },
    meadow(c) {
      fillGradient(c, [[0, "#BDE0FE"], [0.6, "#E8F6E0"], [1, "#CDEAC0"]]);
      c.fillStyle = "rgba(255,255,255,.6)"; cloud(c, 200, 120, 42); cloud(c, 700, 170, 36);
      c.fillStyle = "#CDEAC0"; c.beginPath(); c.ellipse(260, H, 480, 230, 0, 0, TAU); c.fill();
      c.fillStyle = "#B5DDA7"; c.beginPath(); c.ellipse(760, H, 520, 190, 0, 0, TAU); c.fill();
      const r = rng(11), petals = ["#FFD1DC", "#FFF1B5", "#E0BBE4", "#ffffff"];
      for (let i = 0; i < 36; i++) {
        const x = r() * W, y = H * 0.62 + r() * H * 0.36, s = 7 + r() * 7;
        c.fillStyle = petals[i % petals.length];
        for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; c.beginPath(); c.arc(x + Math.cos(a) * s, y + Math.sin(a) * s, s * 0.7, 0, TAU); c.fill(); }
        c.fillStyle = "#FFF1B5"; c.beginPath(); c.arc(x, y, s * 0.55, 0, TAU); c.fill();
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
    rainbow(c) {
      fillGradient(c, [[0, "#BDE0FE"], [1, "#FFF8F0"]]);
      const cols = ["#FF9AA2", "#FFC38A", "#FFE066", "#9EE0A8", "#8CCBFF", "#C8A7F5"];
      c.lineWidth = 36;
      cols.forEach((col, i) => { c.strokeStyle = col; c.beginPath(); c.arc(W / 2, H * 0.98, 440 - i * 36, Math.PI, 0); c.stroke(); });
      c.fillStyle = "rgba(255,255,255,.95)";
      cloud(c, 120, H * 0.93, 55); cloud(c, W - 120, H * 0.93, 55);
      c.fillStyle = "rgba(255,255,255,.7)"; cloud(c, 190, 120, 38); cloud(c, 780, 90, 32);
    },
    strawberry(c) {
      fillGradient(c, [[0, "#FFD6E0"], [1, "#FFC2D4"]]);
      const r = rng(5);
      for (let i = 0; i < 26; i++) shape(c, P.heart, r() * W, r() * H, 28 + r() * 40, "rgba(255,255,255,.55)", r() * 0.8 - 0.4);
      for (let i = 0; i < 12; i++) shape(c, P.strawberry, r() * W, r() * H, 40 + r() * 28, "#FF8FA8", r() * 0.8 - 0.4);
    },
    gingham(c) {
      c.fillStyle = "#ffffff"; c.fillRect(0, 0, W, H);
      c.fillStyle = "rgba(255,160,190,.45)";
      for (let x = 0; x < W; x += 120) c.fillRect(x, 0, 60, H);
      for (let y = 0; y < H; y += 120) c.fillRect(0, y, W, 60);
    },
    beach(c) {
      fillGradient(c, [[0, "#9FD4FF"], [0.55, "#E8F6FF"], [0.55, "#7EC8F2"], [0.74, "#A8E0F7"], [0.74, "#FFE7B3"], [1, "#FFD89A"]]);
      c.fillStyle = "rgba(255,241,181,.5)"; c.beginPath(); c.arc(790, 120, 100, 0, TAU); c.fill();
      c.fillStyle = "#FFF1B5"; c.beginPath(); c.arc(790, 120, 66, 0, TAU); c.fill();
      c.fillStyle = "rgba(255,255,255,.8)"; cloud(c, 170, 130, 40);
      c.strokeStyle = "rgba(255,255,255,.8)"; c.lineWidth = 5;
      for (let row = 0; row < 3; row++) {
        c.beginPath();
        for (let x = 0; x <= W; x += 8) { const y = H * (0.6 + row * 0.05) + Math.sin(x / 38 + row) * 6; x ? c.lineTo(x, y) : c.moveTo(x, y); }
        c.stroke();
      }
      const r = rng(9);
      for (let i = 0; i < 18; i++) { c.fillStyle = i % 2 ? "#FFB3C7" : "#fff"; c.beginPath(); c.arc(r() * W, H * 0.78 + r() * H * 0.2, 4 + r() * 5, 0, TAU); c.fill(); }
    },
    confetti(c) {
      fillGradient(c, [[0, "#FFF1B5"], [1, "#FFD1DC"]]);
      const r = rng(21), cols = ["#FF8FAB", "#8CCBFF", "#9EE0A8", "#C8A7F5", "#FFD84D", "#ffffff"];
      for (let i = 0; i < 150; i++) {
        c.save(); c.translate(r() * W, r() * H); c.rotate(r() * Math.PI);
        c.fillStyle = cols[i % cols.length]; c.fillRect(-9, -4, 18, 8); c.restore();
      }
    },
    bubbles(c) {
      fillGradient(c, [[0, "#BDE0FE"], [1, "#E0BBE4"]]);
      const r = rng(13);
      for (let i = 0; i < 42; i++) {
        const x = r() * W, y = r() * H, s = 14 + r() * 60;
        c.fillStyle = "rgba(255,255,255,.2)"; c.beginPath(); c.arc(x, y, s, 0, TAU); c.fill();
        c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 3; c.stroke();
        c.fillStyle = "rgba(255,255,255,.8)"; c.beginPath(); c.arc(x - s * 0.35, y - s * 0.35, s * 0.14, 0, TAU); c.fill();
      }
    },
    notebook(c) {
      c.fillStyle = "#FFFDF6"; c.fillRect(0, 0, W, H);
      c.strokeStyle = "rgba(120,175,230,.55)"; c.lineWidth = 2;
      for (let y = 70; y < H; y += 42) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
      c.strokeStyle = "rgba(255,110,140,.6)"; c.beginPath(); c.moveTo(130, 0); c.lineTo(130, H); c.stroke();
      c.fillStyle = "#E7E1EE";
      for (let y = 70; y < H; y += 120) { c.beginPath(); c.arc(54, y, 14, 0, TAU); c.fill(); }
      const r = rng(17), cols = ["#FFD84D", "#FF8FAB", "#8CCBFF", "#9EE0A8"];
      for (let i = 0; i < 9; i++) shape(c, i % 2 ? P.star : P.heart, 180 + r() * 740, 40 + r() * 660, 22 + r() * 18, cols[i % 4], r() - 0.5);
    },
    aurora(c) {
      fillGradient(c, [[0, "#1B2750"], [1, "#3D2E6E"]]);
      const r = rng(31);
      for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7})`; c.beginPath(); c.arc(r() * W, r() * H * 0.7, 0.8 + r() * 1.8, 0, TAU); c.fill(); }
      [["rgba(110,255,200,.35)", 0.42], ["rgba(190,140,255,.35)", 0.55], ["rgba(120,200,255,.3)", 0.68]].forEach(([col, base], k) => {
        const g = c.createLinearGradient(0, H * (base - 0.35), 0, H * (base + 0.2));
        g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, col); g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g; c.beginPath(); c.moveTo(0, H);
        for (let x = 0; x <= W; x += 10) c.lineTo(x, H * base + Math.sin(x / 120 + k * 2) * 60 + Math.sin(x / 47 + k) * 18);
        c.lineTo(W, H); c.closePath(); c.fill();
      });
    },
    retro(c) {
      fillGradient(c, [[0, "#2A1B5C"], [0.62, "#FF7EB6"], [0.62, "#2A1B5C"], [1, "#4B2A8C"]]);
      const hy = H * 0.62;
      c.save(); c.beginPath(); c.rect(0, 0, W, hy); c.clip();
      const g = c.createLinearGradient(0, hy - 220, 0, hy); g.addColorStop(0, "#FFE066"); g.addColorStop(1, "#FF6FA8");
      c.fillStyle = g; c.beginPath(); c.arc(W / 2, hy, 210, 0, TAU); c.fill();
      c.fillStyle = "#FF7EB6";
      for (let i = 0; i < 6; i++) c.fillRect(W / 2 - 220, hy - 12 - i * 26, 440, 3 + i * 2.4);
      c.restore();
      c.strokeStyle = "#FF9AE0"; c.lineWidth = 2;
      for (let i = -14; i <= 14; i++) { c.beginPath(); c.moveTo(W / 2 + i * 20, hy); c.lineTo(W / 2 + i * 110, H); c.stroke(); }
      for (let i = 1; i < 9; i++) { const y = hy + Math.pow(i / 8, 2) * (H - hy); c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    },
    hearts(c) {
      fillGradient(c, [[0, "#FFC2D4"], [1, "#FFE3EC"]]);
      const r = rng(41);
      for (let i = 0; i < 24; i++) shape(c, P.heart, r() * W, r() * H, 40 + r() * 110, i % 3 ? "rgba(255,255,255,.55)" : "rgba(255,120,160,.55)", r() * 0.6 - 0.3);
    },
    cherry(c) {
      c.fillStyle = "#FFF4F7"; c.fillRect(0, 0, W, H);
      c.fillStyle = "rgba(255,190,210,.4)";
      for (let x = 20; x < W; x += 64) c.fillRect(x, 0, 20, H);
      const r = rng(53);
      for (let i = 0; i < 16; i++) {
        const cx = r() * W, cy = r() * H, sc = 0.7 + r() * 0.6;
        c.save(); c.translate(cx, cy); c.scale(sc, sc);
        c.strokeStyle = "#6BBF70"; c.lineWidth = 4; c.lineCap = "round";
        c.beginPath(); c.moveTo(-14, 4); c.quadraticCurveTo(-4, -22, 4, -26); c.quadraticCurveTo(12, -18, 14, 6); c.stroke();
        c.fillStyle = "#E83F6F";
        c.beginPath(); c.arc(-14, 12, 13, 0, TAU); c.arc(14, 14, 13, 0, TAU); c.fill();
        c.fillStyle = "rgba(255,255,255,.7)";
        c.beginPath(); c.arc(-18, 7, 3.5, 0, TAU); c.arc(10, 9, 3.5, 0, TAU); c.fill();
        c.restore();
      }
      for (let i = 0; i < 12; i++) shape(c, P.sparkle, r() * W, r() * H, 18 + r() * 16, "rgba(255,220,120,.75)");
    },
    sakura(c) {
      fillGradient(c, [[0, "#FFE3EE"], [0.55, "#FFF5F9"], [1, "#FFD6E5"]]);
      const r = rng(61);
      for (let i = 0; i < 38; i++) {
        const x = r() * W, y = r() * H, s = 10 + r() * 12, rot = r() * TAU;
        c.save(); c.translate(x, y); c.rotate(rot);
        c.fillStyle = i % 2 ? "rgba(255,175,205,.72)" : "rgba(255,205,225,.8)";
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * TAU;
          c.beginPath(); c.ellipse(Math.cos(a) * s * 0.7, Math.sin(a) * s * 0.7, s * 0.55, s * 0.35, a, 0, TAU); c.fill();
        }
        c.fillStyle = "#FFE680"; c.beginPath(); c.arc(0, 0, s * 0.28, 0, TAU); c.fill();
        c.restore();
      }
    },
    cafe(c) {
      c.fillStyle = "#FFF8EE"; c.fillRect(0, 0, W, H);
      c.fillStyle = "rgba(225,185,145,.28)";
      for (let x = 0; x < W; x += 96) c.fillRect(x, 0, 48, H);
      for (let y = 0; y < H; y += 96) c.fillRect(0, y, W, 48);
      // Warm fairy light glow string at top
      c.strokeStyle = "#B88B68"; c.lineWidth = 3;
      c.beginPath(); c.moveTo(0, 40); c.quadraticCurveTo(W / 2, 130, W, 40); c.stroke();
      for (let i = 1; i < 9; i++) {
        const t = i / 9, bx = t * W, by = (1 - t) * (1 - t) * 40 + 2 * (1 - t) * t * 130 + t * t * 40;
        c.fillStyle = "rgba(255,220,130,.38)"; c.beginPath(); c.arc(bx, by + 10, 28, 0, TAU); c.fill();
        c.fillStyle = "#FFE694"; c.beginPath(); c.arc(bx, by + 10, 10, 0, TAU); c.fill();
      }
    },
    y2kdenim(c) {
      const g = c.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#376094"); g.addColorStop(0.5, "#2C507E"); g.addColorStop(1, "#3E6AA3");
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.strokeStyle = "rgba(255,255,255,.07)"; c.lineWidth = 2;
      for (let i = -H; i < W + H; i += 10) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i - H * 0.4, H); c.stroke(); }
      c.save(); c.strokeStyle = "rgba(255,255,255,.65)"; c.lineWidth = 4; c.setLineDash([14, 10]);
      c.strokeRect(24, 24, W - 48, H - 48); c.restore();
      const r = rng(83), cols = ["#FFE066", "#FF9EC4", "#9CE2FF", "#ffffff"];
      for (let i = 0; i < 24; i++) shape(c, i % 3 === 0 ? P.heart : i % 2 ? P.star : P.sparkle, 50 + r() * (W - 100), 50 + r() * (H - 100), 22 + r() * 26, cols[i % cols.length], r() - 0.5);
    },
    lavender(c) {
      fillGradient(c, [[0, "#C9B6F2"], [0.55, "#E8D5FF"], [1, "#FFDDF0"]]);
      c.fillStyle = "rgba(255,255,255,.65)";
      cloud(c, 180, 150, 52); cloud(c, 770, 210, 46); cloud(c, 480, 620, 60);
      const r = rng(91);
      for (let i = 0; i < 28; i++) shape(c, P.sparkle, r() * W, r() * H, 14 + r() * 18, "rgba(255,248,180,.85)");
      shape(c, P.moon, 810, 120, 95, "#FFF3B0", -0.2);
    },
    checkered(c) {
      c.fillStyle = "#FFF9FC"; c.fillRect(0, 0, W, H);
      const cols = ["#FFD1DC", "#E0BBE4", "#BDE0FE", "#FFF1B5"];
      const s = 80;
      for (let y = 0, ry = 0; y < H; y += s, ry++) {
        for (let x = 0, rx = 0; x < W; x += s, rx++) {
          if ((rx + ry) % 2 === 0) {
            c.fillStyle = cols[(rx + ry) % cols.length];
            c.fillRect(x, y, s, s);
          }
        }
      }
      const r = rng(107);
      for (let i = 0; i < 18; i++) shape(c, P.sparkle, r() * W, r() * H, 18 + r() * 18, "rgba(255,255,255,.85)");
    },
  };

  // ---- Stickers ----
  function outlined(c, path, fill) {
    c.save();
    c.lineJoin = "round"; c.lineWidth = 14; c.strokeStyle = "#ffffff";
    c.shadowColor = "rgba(74,59,92,.3)"; c.shadowBlur = 10; c.shadowOffsetY = 4;
    c.stroke(path);
    c.restore();
    c.fillStyle = fill; c.fill(path);
  }
  const dot = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };

  const STICKERS = {
    heart:   { name: "Heart",   draw: c => outlined(c, P.heart, "#FF8FAB") },
    star:    { name: "Star",    draw: c => outlined(c, P.star, "#FFD84D") },
    sparkle: { name: "Sparkle", draw: c => outlined(c, P.sparkle, "#FFE066") },
    moon:    { name: "Moon",    draw: c => outlined(c, P.moon, "#FFE9A0") },
    bow: { name: "Bow", draw: c => { outlined(c, P.bow, "#FF9EC4"); dot(c, 0, 0, 11, "#FF6F9F"); } },
    crown: { name: "Crown", draw: c => { outlined(c, P.crown, "#FFD84D"); [[-26, 10], [0, 12], [26, 10]].forEach(([x, y]) => dot(c, x, y, 6, "#FF8FAB")); } },
    strawberry: { name: "Strawberry", draw: c => {
      outlined(c, P.strawberry, "#FF7F9C");
      [[-14, -6], [10, -10], [0, 8], [-8, 20], [16, 6]].forEach(([x, y]) => dot(c, x, y, 3, "#FFF1B5"));
      const leaf = new Path2D("M0 -26 L-18 -42 L-4 -34 L0 -48 L4 -34 L18 -42 Z");
      outlined(c, leaf, "#7BD88F");
    } },
    flower: { name: "Flower", draw: c => {
      const p = new Path2D();
      for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU - Math.PI / 2; p.moveTo(Math.cos(a) * 26 + 19, Math.sin(a) * 26); p.arc(Math.cos(a) * 26, Math.sin(a) * 26, 19, 0, TAU); }
      outlined(c, p, "#FFB3D1"); dot(c, 0, 0, 13, "#FFE066");
    } },
    cloud: { name: "Cloud", draw: c => {
      const p = new Path2D();
      p.moveTo(-2, 6); p.arc(-22, 6, 20, 0, TAU);
      p.moveTo(26, -6); p.arc(0, -6, 26, 0, TAU);
      p.moveTo(44, 6); p.arc(24, 6, 20, 0, TAU);
      p.rect(-22, 6, 46, 20);
      outlined(c, p, "#D6ECFF");
    } },
    rainbow: { name: "Rainbow", draw: c => {
      c.save(); c.lineCap = "round";
      c.lineWidth = 59; c.strokeStyle = "#fff"; c.shadowColor = "rgba(74,59,92,.3)"; c.shadowBlur = 10; c.shadowOffsetY = 4;
      c.beginPath(); c.arc(0, 22, 30, Math.PI, 0); c.stroke();
      c.restore();
      ["#FF8FAB", "#FFB86B", "#FFE066", "#8EDDA0", "#7FC4FF"].forEach((col, i) => {
        c.lineWidth = 9; c.strokeStyle = col; c.beginPath(); c.arc(0, 22, 48 - i * 9, Math.PI, 0); c.stroke();
      });
    } },
    butterfly: { name: "Butterfly", draw: c => {
      const up = (s) => { const p = new Path2D(); p.ellipse(s * 24, -14, 22, 30, s * 0.5, 0, TAU); return p; };
      const low = (s) => { const p = new Path2D(); p.ellipse(s * 18, 22, 15, 20, -s * 0.4, 0, TAU); return p; };
      [up(-1), up(1), low(-1), low(1)].forEach(p => outlined(c, p, "#C9A7FF"));
      c.fillStyle = "#7A5C9E"; c.beginPath(); c.ellipse(0, 2, 6, 30, 0, 0, TAU); c.fill();
      c.strokeStyle = "#7A5C9E"; c.lineWidth = 3; c.beginPath(); c.moveTo(-3, -26); c.lineTo(-14, -44); c.moveTo(3, -26); c.lineTo(14, -44); c.stroke();
    } },
    kitty: { name: "Kitty", draw: c => {
      const p = new Path2D();
      p.moveTo(40, 4); p.arc(0, 4, 40, 0, TAU);
      p.moveTo(-36, -14); p.lineTo(-34, -48); p.lineTo(-8, -34); p.closePath();
      p.moveTo(36, -14); p.lineTo(34, -48); p.lineTo(8, -34); p.closePath();
      outlined(c, p, "#FFE5D0");
      dot(c, -15, 0, 4.5, "#4A3B5C"); dot(c, 15, 0, 4.5, "#4A3B5C");
      c.fillStyle = "rgba(255,150,180,.6)"; c.beginPath(); c.ellipse(-26, 12, 8, 5, 0, 0, TAU); c.ellipse(26, 12, 8, 5, 0, 0, TAU); c.fill();
      c.fillStyle = "#FF8FAB"; c.beginPath(); c.moveTo(-4, 10); c.lineTo(4, 10); c.lineTo(0, 15); c.closePath(); c.fill();
      c.strokeStyle = "#4A3B5C"; c.lineWidth = 2.5; c.lineCap = "round";
      c.beginPath(); c.moveTo(0, 15); c.quadraticCurveTo(-6, 22, -11, 18); c.moveTo(0, 15); c.quadraticCurveTo(6, 22, 11, 18); c.stroke();
    } },
    glasses: { name: "Cool Shades", draw: c => {
      const p = new Path2D();
      p.roundRect(-48, -16, 40, 28, 8);
      p.roundRect(8, -16, 40, 28, 8);
      p.rect(-10, -10, 20, 6);
      outlined(c, p, "#35295C");
      c.strokeStyle = "#ffffff"; c.lineWidth = 3; c.lineCap = "round";
      c.beginPath(); c.moveTo(-40, -8); c.lineTo(-30, 2); c.moveTo(16, -8); c.lineTo(26, 2); c.stroke();
    } },
    puppy: { name: "Puppy Dog", draw: c => {
      const p = new Path2D();
      p.moveTo(38, 6); p.arc(0, 6, 38, 0, TAU);
      // Floppy ears
      p.moveTo(-34, -8); p.bezierCurveTo(-52, 10, -48, 42, -32, 45); p.bezierCurveTo(-22, 46, -24, 12, -24, -14);
      p.moveTo(34, -8); p.bezierCurveTo(52, 10, 48, 42, 32, 45); p.bezierCurveTo(22, 46, 24, 12, 24, -14);
      outlined(c, p, "#F2DFC6");
      c.fillStyle = "#C89565";
      c.beginPath(); c.ellipse(-36, 18, 9, 20, -0.2, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(36, 18, 9, 20, 0.2, 0, TAU); c.fill();
      dot(c, -15, 2, 4.5, "#4A3B5C"); dot(c, 15, 2, 4.5, "#4A3B5C");
      dot(c, -16.5, 0.5, 1.5, "#ffffff"); dot(c, 13.5, 0.5, 1.5, "#ffffff");
      c.fillStyle = "#3D2B1F"; c.beginPath(); c.ellipse(0, 13, 7, 5, 0, 0, TAU); c.fill();
      dot(c, -2, 11.5, 1.5, "#ffffff");
      c.fillStyle = "#FF8FAB"; c.beginPath(); c.ellipse(0, 24, 5.5, 8, 0, 0, TAU); c.fill();
      c.strokeStyle = "#D95276"; c.lineWidth = 1.4; c.beginPath(); c.moveTo(0, 18); c.lineTo(0, 26); c.stroke();
      c.fillStyle = "rgba(255,160,180,.6)"; c.beginPath(); c.ellipse(-22, 13, 6, 4, 0, 0, TAU); c.ellipse(22, 13, 6, 4, 0, 0, TAU); c.fill();
    } },
    bunny: { name: "Bunny", draw: c => {
      const p = new Path2D();
      p.moveTo(36, 12); p.arc(0, 12, 36, 0, TAU);
      // Upright left ear
      p.moveTo(-20, -8); p.bezierCurveTo(-30, -36, -26, -56, -16, -56); p.bezierCurveTo(-6, -56, -5, -36, -8, -8);
      // Folded right ear
      p.moveTo(10, -8); p.bezierCurveTo(8, -42, 15, -52, 24, -49); p.bezierCurveTo(32, -38, 20, -24, 22, -8);
      outlined(c, p, "#FFFFFF");
      c.fillStyle = "#FFB3C7";
      c.beginPath(); c.ellipse(-15, -34, 4.5, 16, -0.1, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(18, -32, 4, 12, 0.25, 0, TAU); c.fill();
      dot(c, -14, 8, 4.5, "#4A3B5C"); dot(c, 14, 8, 4.5, "#4A3B5C");
      dot(c, -15.5, 6.5, 1.5, "#ffffff"); dot(c, 12.5, 6.5, 1.5, "#ffffff");
      c.fillStyle = "#FF8FAB"; c.beginPath(); c.ellipse(0, 17, 4, 3, 0, 0, TAU); c.fill();
      c.fillStyle = "rgba(255,160,180,.6)"; c.beginPath(); c.ellipse(-22, 17, 6, 4, 0, 0, TAU); c.ellipse(22, 17, 6, 4, 0, 0, TAU); c.fill();
      c.strokeStyle = "#4A3B5C"; c.lineWidth = 1.6; c.lineCap = "round";
      c.beginPath();
      c.moveTo(-15, 19); c.lineTo(-28, 16); c.moveTo(-15, 22); c.lineTo(-27, 24);
      c.moveTo(15, 19); c.lineTo(28, 16); c.moveTo(15, 22); c.lineTo(27, 24);
      c.stroke();
    } },
    blush: { name: "Kawaii Blush", draw: c => {
      c.save();
      c.fillStyle = "rgba(255, 143, 171, 0.72)";
      c.beginPath(); c.ellipse(-24, 0, 22, 13, 0, 0, TAU); c.ellipse(24, 0, 22, 13, 0, 0, TAU); c.fill();
      c.strokeStyle = "#ffffff"; c.lineWidth = 3; c.lineCap = "round";
      c.beginPath();
      c.moveTo(-30, -4); c.lineTo(-24, 4); c.moveTo(-20, -4); c.lineTo(-14, 4);
      c.moveTo(14, -4); c.lineTo(20, 4); c.moveTo(24, -4); c.lineTo(30, 4);
      c.stroke();
      c.restore();
    } },
    cherry: { name: "Cherries", draw: c => {
      c.save();
      c.lineCap = "round"; c.lineJoin = "round";
      const stem = new Path2D("M-18 4 C-14 -18 -2 -30 4 -38 C10 -26 20 -16 20 6");
      c.lineWidth = 10; c.strokeStyle = "#ffffff"; c.stroke(stem);
      c.lineWidth = 4; c.strokeStyle = "#6BBF70"; c.stroke(stem);
      const leaf = new Path2D("M4 -38 C16 -48 34 -44 36 -30 C24 -22 10 -26 4 -38 Z");
      outlined(c, leaf, "#7BD88F");
      const c1 = new Path2D(); c1.arc(-20, 18, 20, 0, TAU);
      const c2 = new Path2D(); c2.arc(20, 20, 20, 0, TAU);
      outlined(c, c1, "#E83F6F"); outlined(c, c2, "#D6285A");
      c.fillStyle = "rgba(255,255,255,.75)";
      c.beginPath(); c.ellipse(-26, 11, 5, 3, -0.5, 0, TAU); c.ellipse(14, 13, 5, 3, -0.5, 0, TAU); c.fill();
      c.restore();
    } },
    camera: { name: "Pink Cam", draw: c => {
      const body = new Path2D();
      body.roundRect(-42, -26, 84, 58, 18);
      outlined(c, body, "#FFD6E5");
      c.fillStyle = "#FFF5F9"; c.beginPath(); c.arc(0, 4, 20, 0, TAU); c.fill();
      c.strokeStyle = "#FF8FAB"; c.lineWidth = 3; c.stroke();
      c.fillStyle = "#5D4B6E"; c.beginPath(); c.arc(0, 4, 10, 0, TAU); c.fill();
      dot(c, -3, 1, 3, "#ffffff");
      c.fillStyle = "#FF6F9F";
      c.beginPath(); c.moveTo(20, -24); c.lineTo(6, -34); c.lineTo(6, -14); c.closePath();
      c.moveTo(20, -24); c.lineTo(34, -34); c.lineTo(34, -14); c.closePath(); c.fill();
      dot(c, 20, -24, 4.5, "#FF9EC4");
    } },
    gem: { name: "Sparkle Gem", draw: c => {
      const p = new Path2D("M-26 -30 L26 -30 L44 -4 L0 42 L-44 -4 Z");
      outlined(c, p, "#9CE2FF");
      c.fillStyle = "rgba(255,255,255,.55)";
      c.beginPath(); c.moveTo(-26, -30); c.lineTo(0, -4); c.lineTo(-44, -4); c.closePath(); c.fill();
      c.fillStyle = "rgba(255,158,210,.5)";
      c.beginPath(); c.moveTo(26, -30); c.lineTo(44, -4); c.lineTo(0, 42); c.closePath(); c.fill();
      c.strokeStyle = "#ffffff"; c.lineWidth = 2.5;
      c.beginPath(); c.moveTo(-44, -4); c.lineTo(44, -4); c.moveTo(-26, -30); c.lineTo(-14, -4); c.lineTo(0, 42); c.moveTo(26, -30); c.lineTo(14, -4); c.lineTo(0, 42); c.stroke();
    } },
    plush: { name: "Plushie", draw: c => {
      const p = new Path2D();
      p.moveTo(36, 8); p.arc(0, 8, 36, 0, TAU);
      p.moveTo(-18, -14); p.arc(-22, -26, 14, 0, TAU);
      p.moveTo(18, -14); p.arc(22, -26, 14, 0, TAU);
      outlined(c, p, "#FFF4E6");
      dot(c, -22, -26, 7, "#FFD1DC"); dot(c, 22, -26, 7, "#FFD1DC");
      dot(c, -13, 4, 4, "#4A3B5C"); dot(c, 13, 4, 4, "#4A3B5C");
      c.fillStyle = "#FF9EC4"; c.beginPath(); c.ellipse(-22, 13, 7, 4.5, 0, 0, TAU); c.ellipse(22, 13, 7, 4.5, 0, 0, TAU); c.fill();
      c.fillStyle = "#FFD1DC"; c.beginPath(); c.ellipse(0, 14, 11, 8, 0, 0, TAU); c.fill();
      dot(c, 0, 11, 3.5, "#6E4A5C");
    } },
  };

  function drawSticker(c, s) {
    const def = STICKERS[s.kind];
    if (!def) return;
    c.save();
    c.translate(s.x, s.y);
    c.rotate((s.rot || 0) * Math.PI / 180);
    c.scale(s.size / 110, s.size / 110);
    def.draw(c);
    c.restore();
  }

  // ---- Thumbnail previews ----
  let bgThumbsWithNone = null, bgThumbsOnly = null, stickerThumbs = null;
  function makeNoneThumb() {
    const t = document.createElement("canvas"); t.width = 120; t.height = 90;
    const g = t.getContext("2d");
    g.fillStyle = "#FFF8F0"; g.fillRect(0, 0, 120, 90);
    g.strokeStyle = "#E0BBE4"; g.lineWidth = 4; g.strokeRect(10, 10, 100, 70);
    g.fillStyle = "#4A3B5C"; g.font = "600 14px Fredoka, sans-serif"; g.textAlign = "center";
    g.fillText("Original", 60, 50);
    return { id: "none", name: "Original room", src: t.toDataURL("image/png") };
  }

  function backgroundList(includeNone = false) {
    if (!bgThumbsOnly) {
      bgThumbsOnly = Object.keys(BG_NAMES).map(id => {
        const big = document.createElement("canvas"); big.width = W; big.height = H;
        BACKGROUNDS[id](big.getContext("2d"));
        const t = document.createElement("canvas"); t.width = 120; t.height = 90;
        t.getContext("2d").drawImage(big, 0, 0, 120, 90);
        return { id, name: BG_NAMES[id], src: t.toDataURL("image/jpeg", 0.75) };
      });
    }
    if (!includeNone) return bgThumbsOnly;
    if (!bgThumbsWithNone) bgThumbsWithNone = [makeNoneThumb(), ...bgThumbsOnly];
    return bgThumbsWithNone;
  }

  function stickerList() {
    if (!stickerThumbs) stickerThumbs = Object.keys(STICKERS).map(id => {
      const t = document.createElement("canvas"); t.width = 96; t.height = 96;
      drawSticker(t.getContext("2d"), { kind: id, x: 48, y: 48, size: 80, rot: 0 });
      return { id, name: STICKERS[id].name, src: t.toDataURL("image/png") };
    });
    return stickerThumbs;
  }

  const bgCache = {};
  function getBgCanvas(id) {
    if (!BACKGROUNDS[id]) id = "cotton";
    if (!bgCache[id]) {
      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      BACKGROUNDS[id](c.getContext("2d"));
      bgCache[id] = c;
    }
    return bgCache[id];
  }

  // Detect iOS WebKit (Safari, CriOS, FxiOS, in-app WebViews) or browsers without CanvasRenderingContext2D.filter
  const _usePixelFilter = (() => {
    const ua = navigator.userAgent;
    const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (isIOS) return true;
    try {
      const tc = document.createElement("canvas").getContext("2d");
      if (!("filter" in tc)) return true;
      tc.filter = "brightness(1.0)";
      return tc.filter === "none" || tc.filter === "";
    } catch { return true; }
  })();

  // Pixel-based fallback filter for iOS Safari (applies brightness, contrast, saturate, sepia, grayscale, hue-rotate)
  function applyPixelFilter(ctx, w, h, params) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const br = params.brightness ?? 1;
    const co = params.contrast ?? 1;
    const sa = params.saturate ?? 1;
    const se = params.sepia ?? 0;
    const gs = params.grayscale ?? 0;
    const hr = (params.hueRotate ?? 0) * Math.PI / 180;

    const cosH = Math.cos(hr), sinH = Math.sin(hr);

    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      let r = d[i], g = d[i + 1], b = d[i + 2];

      // brightness
      r *= br; g *= br; b *= br;

      // contrast
      r = (r - 128) * co + 128;
      g = (g - 128) * co + 128;
      b = (b - 128) * co + 128;

      // sepia
      if (se > 0) {
        const sr = r * 0.393 + g * 0.769 + b * 0.189;
        const sg = r * 0.349 + g * 0.686 + b * 0.168;
        const sb = r * 0.272 + g * 0.534 + b * 0.131;
        r = r + (sr - r) * se;
        g = g + (sg - g) * se;
        b = b + (sb - b) * se;
      }

      // grayscale
      if (gs > 0) {
        const gray = r * 0.2126 + g * 0.7152 + b * 0.0722;
        r = r + (gray - r) * gs;
        g = g + (gray - g) * gs;
        b = b + (gray - b) * gs;
      }

      // saturate
      if (sa !== 1) {
        const gray = r * 0.2126 + g * 0.7152 + b * 0.0722;
        r = gray + (r - gray) * sa;
        g = gray + (g - gray) * sa;
        b = gray + (b - gray) * sa;
      }

      // hue-rotate
      if (hr !== 0) {
        const rr = r, gg = g, bb = b;
        r = rr * (0.213 + 0.787*cosH - 0.213*sinH) + gg * (0.715 - 0.715*cosH - 0.715*sinH) + bb * (0.072 - 0.072*cosH + 0.928*sinH);
        g = rr * (0.213 - 0.213*cosH + 0.143*sinH) + gg * (0.715 + 0.285*cosH + 0.140*sinH) + bb * (0.072 - 0.072*cosH - 0.283*sinH);
        b = rr * (0.213 - 0.213*cosH - 0.787*sinH) + gg * (0.715 - 0.715*cosH + 0.715*sinH) + bb * (0.072 + 0.928*cosH + 0.072*sinH);
      }

      d[i]   = Math.max(0, Math.min(255, r));
      d[i+1] = Math.max(0, Math.min(255, g));
      d[i+2] = Math.max(0, Math.min(255, b));
    }
    ctx.putImageData(imgData, 0, 0);
  }

  // Parse CSS filter params for the pixel fallback
  const FILTER_PARAMS = {
    peach:   { brightness: 1.06, saturate: 1.18, sepia: 0.14, hueRotate: -8 },
    cotton:  { brightness: 1.07, contrast: 0.95, saturate: 1.12, hueRotate: 8 },
    kawaii:  { brightness: 1.1, contrast: 0.96, saturate: 1.22 },
    vintage: { contrast: 0.92, brightness: 1.03, sepia: 0.35, saturate: 0.88 },
    golden:  { brightness: 1.06, saturate: 1.26, sepia: 0.24, hueRotate: -10 },
    bw:      { grayscale: 1, contrast: 1.14, brightness: 1.04 },
    disco:   { hueRotate: 145, saturate: 2.4, contrast: 1.22 },
  };

  // ---- Cute Aesthetic & Funny Warp Filters ----
  const FILTERS = [
    { id: "normal",   name: "Natural",      category: "cute" },
    { id: "peach",    name: "Peachy Glow",  category: "cute" },
    { id: "cotton",   name: "Cotton Dream", category: "cute" },
    { id: "kawaii",   name: "Kawaii Soft",  category: "cute" },
    { id: "vintage",  name: "Vintage Film", category: "cute" },
    { id: "golden",   name: "Golden Hour",  category: "cute" },
    { id: "bw",       name: "B&W Classic",  category: "cute" },
    { id: "bulge",    name: "Big Head",     category: "funny" },
    { id: "pinch",    name: "Tiny Face",    category: "funny" },
    { id: "wobble",   name: "Jelly Wave",   category: "funny" },
    { id: "mirror",   name: "Twin Clone",   category: "funny" },
    { id: "pixel",    name: "8-Bit Retro",  category: "funny" },
    { id: "disco",    name: "Alien Disco",  category: "funny" },
    { id: "upside",   name: "Flip Upside",  category: "funny" },
  ];

  // Cached distortion lookup tables (320x240) for fast real-time funny warps
  const WARP_W = 320, WARP_H = 240;
  const warpCache = {};
  let warpSrcCanvas = null, warpDstCanvas = null, warpDstImg = null;

  function ensureWarpBuffers() {
    if (!warpSrcCanvas) {
      warpSrcCanvas = document.createElement("canvas");
      warpSrcCanvas.width = WARP_W; warpSrcCanvas.height = WARP_H;
      warpDstCanvas = document.createElement("canvas");
      warpDstCanvas.width = WARP_W; warpDstCanvas.height = WARP_H;
      warpDstImg = warpDstCanvas.getContext("2d").createImageData(WARP_W, WARP_H);
    }
  }

  function getWarpMap(kind) {
    if (warpCache[kind]) return warpCache[kind];
    const map = new Int32Array(WARP_W * WARP_H);
    const cx = WARP_W / 2, cy = WARP_H / 2;
    const maxR = Math.min(cx, cy) * 0.95;

    for (let y = 0; y < WARP_H; y++) {
      for (let x = 0; x < WARP_W; x++) {
        let sx = x, sy = y;
        if (kind === "bulge" || kind === "pinch") {
          const dx = x - cx, dy = y - cy;
          const dist = Math.hypot(dx, dy);
          if (dist < maxR && dist > 0.001) {
            const norm = dist / maxR;
            const factor = kind === "bulge" ? Math.pow(norm, 1.85) : Math.pow(norm, 0.48);
            const r = factor * maxR;
            sx = Math.round(cx + (dx / dist) * r);
            sy = Math.round(cy + (dy / dist) * r);
          }
        } else if (kind === "wobble") {
          sx = Math.round(x + Math.sin(y / 14) * 16);
          sy = Math.round(y + Math.cos(x / 18) * 6);
        }
        sx = Math.max(0, Math.min(WARP_W - 1, sx));
        sy = Math.max(0, Math.min(WARP_H - 1, sy));
        map[y * WARP_W + x] = (sy * WARP_W + sx) * 4;
      }
    }
    warpCache[kind] = map;
    return map;
  }

  function applyWarp(ctx, w, h, kind) {
    ensureWarpBuffers();
    const sg = warpSrcCanvas.getContext("2d", { willReadFrequently: true });
    sg.clearRect(0, 0, WARP_W, WARP_H);
    sg.drawImage(ctx.canvas, 0, 0, WARP_W, WARP_H);
    const src = sg.getImageData(0, 0, WARP_W, WARP_H).data;
    const dst = warpDstImg.data;
    const map = getWarpMap(kind);

    for (let i = 0, p = 0; i < map.length; i++, p += 4) {
      const si = map[i];
      dst[p] = src[si];
      dst[p + 1] = src[si + 1];
      dst[p + 2] = src[si + 2];
      dst[p + 3] = src[si + 3];
    }
    warpDstCanvas.getContext("2d").putImageData(warpDstImg, 0, 0);
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(warpDstCanvas, 0, 0, w, h);
    ctx.restore();
  }

  let scratchCanvas = null;
  function getScratch(w, h) {
    if (!scratchCanvas) scratchCanvas = document.createElement("canvas");
    if (scratchCanvas.width !== w || scratchCanvas.height !== h) {
      scratchCanvas.width = w; scratchCanvas.height = h;
    }
    return scratchCanvas;
  }

  // Applies a cute or funny filter onto a canvas in-place (preserving alpha if transparent cutout!).
  function applyFilter(ctx, filterId) {
    if (!filterId || filterId === "normal") return;
    const w = ctx.canvas.width, h = ctx.canvas.height;

    if (filterId === "bulge" || filterId === "pinch" || filterId === "wobble") {
      applyWarp(ctx, w, h, filterId);
      return;
    }

    if (filterId === "pixel") {
      const pw = Math.max(24, Math.round(w / 14)), ph = Math.max(18, Math.round(h / 14));
      const sc = getScratch(pw, ph);
      const sg = sc.getContext("2d");
      sg.clearRect(0, 0, pw, ph);
      sg.drawImage(ctx.canvas, 0, 0, pw, ph);
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sc, 0, 0, pw, ph, 0, 0, w, h);
      ctx.restore();
      return;
    }

    if (filterId === "mirror") {
      const sc = getScratch(w, h);
      const sg = sc.getContext("2d");
      sg.clearRect(0, 0, w, h);
      sg.drawImage(ctx.canvas, 0, 0);
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(sc, 0, 0, w / 2, h, 0, 0, w / 2, h);
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(sc, 0, 0, w / 2, h, 0, 0, w / 2, h);
      ctx.restore();
      return;
    }

    if (filterId === "upside") {
      const sc = getScratch(w, h);
      const sg = sc.getContext("2d");
      sg.clearRect(0, 0, w, h);
      sg.drawImage(ctx.canvas, 0, 0);
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.translate(w / 2, h / 2);
      ctx.rotate(Math.PI);
      ctx.drawImage(sc, -w / 2, -h / 2);
      ctx.restore();
      return;
    }

    const cssFilter = ({
      peach:   "brightness(1.06) saturate(1.18) sepia(0.14) hue-rotate(-8deg)",
      cotton:  "brightness(1.07) contrast(0.95) saturate(1.12) hue-rotate(8deg)",
      kawaii:  "brightness(1.1) contrast(0.96) saturate(1.22)",
      vintage: "contrast(0.92) brightness(1.03) sepia(0.35) saturate(0.88)",
      golden:  "brightness(1.06) saturate(1.26) sepia(0.24) hue-rotate(-10deg)",
      bw:      "grayscale(1) contrast(1.14) brightness(1.04)",
      disco:   "hue-rotate(145deg) saturate(2.4) contrast(1.22)",
    })[filterId];

    if (cssFilter) {
      // iOS WebKit does not support ctx.filter – use pixel manipulation fallback
      if (_usePixelFilter) {
        const params = FILTER_PARAMS[filterId];
        if (params) applyPixelFilter(ctx, w, h, params);

        // Soft tint wash clipped to existing pixels (respects transparent cutouts)
        const tint = ({
          peach:   "rgba(255, 195, 165, 0.14)",
          cotton:  "rgba(224, 187, 228, 0.16)",
          kawaii:  "rgba(255, 182, 208, 0.16)",
          golden:  "rgba(255, 224, 120, 0.14)",
        })[filterId];
        if (tint) {
          ctx.save();
          ctx.globalCompositeOperation = "source-atop";
          ctx.fillStyle = tint;
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        }
      } else {
        const sc = getScratch(w, h);
        const sg = sc.getContext("2d");
        sg.clearRect(0, 0, w, h);
        sg.drawImage(ctx.canvas, 0, 0);
        ctx.save();
        ctx.clearRect(0, 0, w, h);
        ctx.filter = cssFilter;
        ctx.drawImage(sc, 0, 0);
        ctx.filter = "none";

        // Soft tint wash clipped to existing pixels (respects transparent cutouts)
        const tint = ({
          peach:   "rgba(255, 195, 165, 0.14)",
          cotton:  "rgba(224, 187, 228, 0.16)",
          kawaii:  "rgba(255, 182, 208, 0.16)",
          golden:  "rgba(255, 224, 120, 0.14)",
        })[filterId];
        if (tint) {
          ctx.globalCompositeOperation = "source-atop";
          ctx.fillStyle = tint;
          ctx.fillRect(0, 0, w, h);
        }
        ctx.restore();
      }
    }
  }

  // ---- Strip Border Patterns & Border Sticker Presets ----
  const BORDER_PATTERNS = [
    { id: "solid",    name: "Solid" },
    { id: "film",     name: "35mm Film Reel" },
    { id: "coquette", name: "Pink Gingham" },
    { id: "cherry",   name: "Cherry Lace" },
    { id: "denim",    name: "Denim Y2K" },
    { id: "dots",     name: "Polka dots" },
    { id: "stripes",  name: "Candy stripes" },
    { id: "gingham",  name: "Gingham" },
    { id: "sparkles", name: "Sparkle dust" },
  ];

  const BORDER_PRESETS = [
    { id: "none",     name: "Clean" },
    { id: "sparkles", name: "Sparkles" },
    { id: "hearts",   name: "Hearts & Bows" },
    { id: "coquette", name: "Bows & Plush" },
    { id: "y2k",      name: "Y2K Gems" },
    { id: "kawaii",   name: "Kitty Party" },
    { id: "starry",   name: "Moon & Stars" },
    { id: "berry",    name: "Berry Sweet" },
  ];

  function drawBorderPattern(ctx, w, h, bgHex, patternId) {
    if (patternId === "coquette") {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, w, h);
      const tint = (bgHex && bgHex !== "#FFFFFF" && bgHex !== "#4A3B5C") ? bgHex : "#F7B6C8";
      ctx.save();
      ctx.globalAlpha = 0.52;
      ctx.fillStyle = tint;
      const cell = 34;
      for (let x = 0; x < w; x += cell * 2) ctx.fillRect(x, 0, cell, h);
      for (let y = 0; y < h; y += cell * 2) ctx.fillRect(0, y, w, cell);
      ctx.restore();
      return;
    }

    if (patternId === "cherry") {
      ctx.fillStyle = "#FFF3F6";
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.fillStyle = "rgba(255, 198, 214, 0.45)";
      for (let x = 14; x < w; x += 28) ctx.fillRect(x, 0, 8, h);
      // Soft scalloped lace border along top & bottom
      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      for (let x = 0; x <= w; x += 26) {
        ctx.beginPath(); ctx.arc(x, 10, 14, 0, TAU); ctx.fill();
      }
      ctx.restore();
      return;
    }

    if (patternId === "denim") {
      // Rich indigo denim base + diagonal twill + subtle grain + white dashed stitching
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, "#376094"); g.addColorStop(0.5, "#2C507E"); g.addColorStop(1, "#3A649A");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 2;
      for (let i = -h; i < w + h; i += 8) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i - h * 0.4, h); ctx.stroke();
      }
      const r = rng(77);
      for (let i = 0; i < 450; i++) {
        ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.05)" : "rgba(10,20,45,0.09)";
        ctx.fillRect(r() * w, r() * h, 2, 2);
      }
      // White dashed denim seam stitching along outer edges
      ctx.strokeStyle = "rgba(255,255,255,0.75)";
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.strokeRect(14, 14, w - 28, h - 28);
      ctx.restore();
      return;
    }

    if (patternId === "film") {
      // 1. Authentic deep 35mm film base
      ctx.fillStyle = (bgHex === "#FFFFFF" || !bgHex) ? "#16141D" : bgHex;
      ctx.fillRect(0, 0, w, h);

      // 2. Film perforations / sprocket holes along left & right margins
      const holeW = 16, holeH = 24, holeR = 4;
      const leftX = 14, rightX = w - 14 - holeW;
      const step = 34;

      ctx.save();
      for (let y = 14; y < h - 14; y += step) {
        [leftX, rightX].forEach(x => {
          ctx.fillStyle = "#0A090D";
          ctx.beginPath();
          ctx.roundRect(x, y, holeW, holeH, holeR);
          ctx.fill();

          ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
          ctx.lineWidth = 1;
          ctx.stroke();
        });
      }

      // 3. Vintage amber/golden film markings & edge codes
      ctx.fillStyle = "rgba(255, 196, 100, 0.85)";
      ctx.font = '600 11px Fredoka, monospace, sans-serif';

      ctx.save();
      ctx.translate(38, h * 0.18);
      ctx.rotate(Math.PI / 2);
      ctx.fillText("NOOK FILM 400 • 35MM SAFETY FILM • EXP 2027", 0, 0);
      ctx.restore();

      ctx.save();
      ctx.translate(38, h * 0.65);
      ctx.rotate(Math.PI / 2);
      ctx.fillText("ISO 400/27° • DX CODED • ARCHIVAL", 0, 0);
      ctx.restore();

      // Frame numbers next to each shot: ▶ 1A, ▶ 2A, ▶ 3A, ▶ 4A
      const shotCount = 4;
      const shotSpan = (h - 180) / shotCount;
      for (let i = 0; i < shotCount; i++) {
        const py = 70 + i * shotSpan + shotSpan * 0.5;
        ctx.save();
        ctx.translate(w - 38, py);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(`▶ ${i + 1}A`, -10, 0);
        ctx.restore();
      }

      // 4. Subtle frame divider lines between photos
      ctx.strokeStyle = "rgba(255, 196, 100, 0.35)";
      ctx.lineWidth = 1.5;
      for (let i = 1; i < shotCount; i++) {
        const divY = 56 + i * shotSpan;
        ctx.beginPath();
        ctx.moveTo(w * 0.12, divY);
        ctx.lineTo(w * 0.88, divY);
        ctx.stroke();
      }

      ctx.restore();
      return;
    }

    ctx.fillStyle = bgHex || "#FFD1DC";
    ctx.fillRect(0, 0, w, h);
    if (!patternId || patternId === "solid") return;

    ctx.save();
    if (patternId === "dots") {
      ctx.fillStyle = "rgba(255,255,255,0.48)";
      for (let y = 18, row = 0; y < h; y += 38, row++) {
        for (let x = (row % 2) * 19 + 14; x < w; x += 38) {
          ctx.beginPath(); ctx.arc(x, y, 7, 0, TAU); ctx.fill();
        }
      }
    } else if (patternId === "stripes") {
      ctx.fillStyle = "rgba(255,255,255,0.34)";
      ctx.translate(w / 2, h / 2);
      ctx.rotate(-Math.PI / 6);
      for (let x = -h; x < h; x += 40) ctx.fillRect(x, -h, 16, h * 2);
    } else if (patternId === "gingham") {
      ctx.fillStyle = "rgba(255,255,255,0.32)";
      for (let x = 0; x < w; x += 56) ctx.fillRect(x, 0, 28, h);
      for (let y = 0; y < h; y += 56) ctx.fillRect(0, y, w, 28);
    } else if (patternId === "sparkles") {
      const r = rng(99);
      for (let i = 0; i < 65; i++) {
        shape(ctx, i % 3 === 0 ? P.star : P.sparkle, r() * w, r() * h, 10 + r() * 14, "rgba(255,255,255,0.65)", r() * 0.6);
      }
    }
    ctx.restore();
  }

  function drawPresetBorderStickers(ctx, w, h, pad, shotH, gap, shotsCount, presetId) {
    if (!presetId || presetId === "none") return;

    const sets = {
      sparkles: ["sparkle", "star", "sparkle", "star"],
      hearts:   ["heart", "bow", "heart", "bow"],
      coquette: ["camera", "bow", "flower", "plush"],
      y2k:      ["gem", "sparkle", "heart", "star"],
      kawaii:   ["kitty", "flower", "cloud", "heart"],
      starry:   ["moon", "star", "sparkle", "cloud"],
      berry:    ["strawberry", "flower", "heart", "bow"],
    };
    const kinds = sets[presetId] || sets.sparkles;

    // Corner stickers on top & bottom borders
    drawSticker(ctx, { kind: kinds[0], x: pad + 18, y: pad + 8, size: 54, rot: -14 });
    drawSticker(ctx, { kind: kinds[1], x: w - pad - 18, y: pad + 8, size: 52, rot: 14 });
    drawSticker(ctx, { kind: kinds[2], x: pad + 26, y: h - 56, size: 56, rot: -10 });
    drawSticker(ctx, { kind: kinds[3], x: w - pad - 26, y: h - 56, size: 56, rot: 12 });

    // Alternating cute stickers along the gaps between frames
    for (let i = 0; i < shotsCount - 1; i++) {
      const y = pad + (i + 1) * shotH + i * gap + gap / 2;
      drawSticker(ctx, { kind: kinds[(i + 1) % kinds.length], x: pad + 12, y, size: 42, rot: -12 });
      drawSticker(ctx, { kind: kinds[(i + 2) % kinds.length], x: w - pad - 12, y, size: 42, rot: 12 });
    }
  }

  // Built-in scrapbook & themed frame accents for coquette, cherry, and denim strip styles
  function drawThemeStripAccents(ctx, w, h, pad, shotH, gap, shotsCount, patternId) {
    if (patternId === "coquette") {
      // Gap 1: flower + pink star
      if (shotsCount >= 2) {
        const g1 = pad + shotH + gap / 2;
        drawSticker(ctx, { kind: "flower", x: pad + 42, y: g1, size: 56, rot: -12 });
        drawSticker(ctx, { kind: "star", x: w - pad - 44, y: g1, size: 48, rot: 14 });
      }
      // Gap 2: pink camera + satin bow
      if (shotsCount >= 3) {
        const g2 = pad + 2 * shotH + gap + gap / 2;
        drawSticker(ctx, { kind: "camera", x: pad + 56, y: g2, size: 64, rot: -6 });
        drawSticker(ctx, { kind: "bow", x: w - pad - 54, y: g2, size: 58, rot: 10 });
      }
      // Gap 3: sparkle + heart
      if (shotsCount >= 4) {
        const g3 = pad + 3 * shotH + 2 * gap + gap / 2;
        drawSticker(ctx, { kind: "heart", x: pad + 44, y: g3, size: 46, rot: -10 });
        drawSticker(ctx, { kind: "sparkle", x: w - pad - 42, y: g3, size: 48, rot: 8 });
      }
      // Footer plushies
      drawSticker(ctx, { kind: "plush", x: pad + 48, y: h - 54, size: 64, rot: -8 });
      drawSticker(ctx, { kind: "kitty", x: w - pad - 48, y: h - 54, size: 60, rot: 8 });
      return;
    }

    if (patternId === "cherry") {
      // Top & gap cherries + sparkles
      drawSticker(ctx, { kind: "sparkle", x: w - pad - 22, y: pad + 8, size: 48, rot: 10 });
      drawSticker(ctx, { kind: "bow", x: pad + 22, y: pad + 8, size: 46, rot: -14 });
      for (let i = 0; i < shotsCount - 1; i++) {
        const gy = pad + (i + 1) * shotH + i * gap + gap / 2;
        drawSticker(ctx, { kind: i % 2 === 0 ? "cherry" : "sparkle", x: pad + 26, y: gy, size: 48, rot: -10 });
        drawSticker(ctx, { kind: i % 2 === 0 ? "bow" : "cherry", x: w - pad - 26, y: gy, size: 46, rot: 10 });
      }
      // Cute peeking eyes + blossoms in the bottom footer
      const fy = h - 46;
      ctx.save();
      [-1, 1].forEach(side => {
        const ex = w / 2 + side * 66;
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath(); ctx.ellipse(ex, fy + 16, 28, 22, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = "#3D232A";
        ctx.beginPath(); ctx.arc(ex - side * 4, fy + 16, 15, 0, TAU); ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath(); ctx.arc(ex - side * 8, fy + 10, 5, 0, TAU); ctx.fill();
        ctx.fillStyle = "rgba(255, 130, 160, 0.45)";
        ctx.beginPath(); ctx.ellipse(ex + side * 24, fy + 30, 14, 7, 0, 0, TAU); ctx.fill();
      });
      ctx.restore();
      drawSticker(ctx, { kind: "flower", x: pad + 42, y: h - 44, size: 54, rot: -12 });
      drawSticker(ctx, { kind: "flower", x: w - pad - 42, y: h - 44, size: 54, rot: 12 });
      return;
    }

    if (patternId === "denim") {
      // Top corner sparkle + heart
      drawSticker(ctx, { kind: "sparkle", x: w - pad - 18, y: pad + 8, size: 56, rot: 10 });
      drawSticker(ctx, { kind: "gem", x: pad + 18, y: pad + 12, size: 44, rot: -12 });

      // Pink gingham washi-tape X's & faceted gems on the sides/gaps
      const drawTapeX = (tx, ty) => {
        ctx.save();
        ctx.translate(tx, ty);
        [-0.55, 0.55].forEach(ang => {
          ctx.save(); ctx.rotate(ang);
          ctx.fillStyle = "#FFC8DC";
          ctx.fillRect(-26, -6, 52, 12);
          ctx.fillStyle = "rgba(255, 120, 165, 0.45)";
          for (let sx = -24; sx < 24; sx += 10) ctx.fillRect(sx, -6, 5, 12);
          ctx.restore();
        });
        ctx.restore();
      };

      const drawNumTag = (tx, ty, txt) => {
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(-0.08);
        ctx.fillStyle = "#FFF07C";
        ctx.shadowColor = "rgba(0,0,0,0.28)"; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2;
        ctx.fillRect(-16, -12, 32, 24);
        ctx.shadowColor = "transparent";
        ctx.fillStyle = "#1B2750";
        ctx.font = '700 15px Fredoka, sans-serif';
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(txt, 0, 1);
        ctx.restore();
      };

      if (shotsCount >= 2) {
        const g1 = pad + shotH + gap / 2;
        drawSticker(ctx, { kind: "gem", x: pad + 32, y: g1 - 6, size: 42, rot: -15 });
        drawSticker(ctx, { kind: "star", x: w - pad - 24, y: g1, size: 52, rot: 12 });
      }
      if (shotsCount >= 3) {
        const g2 = pad + 2 * shotH + gap + gap / 2;
        drawSticker(ctx, { kind: "heart", x: pad + 38, y: g2, size: 56, rot: -12 });
        drawNumTag(w - pad - 18, g2 - 14, "01");
      }
      if (shotsCount >= 4) {
        const g3 = pad + 3 * shotH + 2 * gap + gap / 2;
        drawTapeX(pad + 26, g3);
        drawNumTag(w - pad - 18, g3 + 4, "09");
        drawSticker(ctx, { kind: "gem", x: w - pad - 76, y: g3, size: 38, rot: 14 });
      }
      drawSticker(ctx, { kind: "heart", x: w - pad - 34, y: h - 54, size: 54, rot: 14 });
      drawSticker(ctx, { kind: "sparkle", x: pad + 34, y: h - 54, size: 48, rot: -10 });
    }
  }

  return {
    W, H,
    BG_NAMES, BACKGROUNDS, getBgCanvas, backgroundList,
    STICKERS, drawSticker, stickerList,
    FILTERS, applyFilter,
    BORDER_PATTERNS, BORDER_PRESETS, drawBorderPattern, drawPresetBorderStickers, drawThemeStripAccents,
  };
})();
