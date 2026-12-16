/* Pixel Mechanics Shorts engine.
   Draws a "how does X work" cutaway in pixel-art style on a 270x480 canvas, upscaled x4 (nearest) to 1080x1920.
   Deterministic: PIX.draw(t) renders the frame at time t. */
(function () {
  const S = window.SPEC || {};
  const LW = 270, LH = 480, K = 4;
  const out = document.getElementById("c"); out.width = LW * K; out.height = LH * K;
  const og = out.getContext("2d"); og.imageSmoothingEnabled = false;
  const lo = document.createElement("canvas"); lo.width = LW; lo.height = LH;
  const g = lo.getContext("2d");
  const duration = S.duration || 20;

  // ---------- palette / themes ----------
  const THEMES = {
    yellow: { wall: "#F0B941", tile: "#D99E2C", floor: "#C98A3A", floor2: "#A86E2B" },
    blue:   { wall: "#3E5BD8", tile: "#2F47B5", floor: "#2A2F6B", floor2: "#1E2252" },
    pink:   { wall: "#F09A9A", tile: "#D97E80", floor: "#D9A35B", floor2: "#B9843F" },
    green:  { wall: "#A7C957", tile: "#8DAF43", floor: "#B07A45", floor2: "#8E5F33" },
    dark:   { wall: "#3A2320", tile: "#2E1B19", floor: "#2E1B19", floor2: "#241513", dark: true }
  };
  const TH = THEMES[S.theme || "yellow"] || THEMES.yellow;
  const INK = "#14121F", CREAM = "#FBF1D8", RED = "#E2462F", YEL = "#F7C948";

  // ---------- 5x7 bitmap font ----------
  const F = {
    A: "01110100011000111111100011000110001", B: "11110100011000111110100011000111110", C: "01110100011000010000100001000101110",
    D: "11110100011000110001100011000111110", E: "11111100001000011110100001000011111", F: "11111100001000011110100001000010000",
    G: "01110100011000010111100011000101111", H: "10001100011000111111100011000110001", I: "01110001000010000100001000010001110",
    J: "00111000100001000010000101001001100", K: "10001100101010011000101001001010001", L: "10000100001000010000100001000011111",
    M: "10001110111010110101100011000110001", N: "10001100011100110101100111000110001", O: "01110100011000110001100011000101110",
    P: "11110100011000111110100001000010000", Q: "01110100011000110001101011001001101", R: "11110100011000111110101001001010001",
    S: "01111100001000001110000010000111110", T: "11111001000010000100001000010000100", U: "10001100011000110001100011000101110",
    V: "10001100011000110001100010101000100", W: "10001100011000110101101011010101010", X: "10001100010101000100010101000110001",
    Y: "10001100010101000100001000010000100", Z: "11111000010001000100010001000011111",
    "0": "01110100011001110101110011000101110", "1": "00100011000010000100001000010001110", "2": "01110100010000100010001000100011111",
    "3": "11111000100010000010000011000101110", "4": "00010001100101010010111110001000010", "5": "11111100001111000001000011000101110",
    "6": "00110010001000011110100011000101110", "7": "11111000010001000100010000100001000", "8": "01110100011000101110100011000101110",
    "9": "01110100011000101111000010001001100", "?": "01110100010000100010001000000000100", "!": "00100001000010000100001000000000100",
    ".": "00000000000000000000000000110001100", ",": "00000000000000000000011000010001000", "-": "00000000000000011111000000000000000",
    "/": "00001000010001000100010001000010000", ":": "00000011000110000000011000110000000", "%": "11000110010001000100010001001100011",
    "'": "00100001000100000000000000000000000", "°": "01100100101001001100000000000000000", "+": "00000001000010011111001000010000000",
    ">": "10000110001110011110111001100010000", "(": "00010001000100001000010000010000010", ")": "01000001000001000010000100010001000",
    "=": "00000000001111100000111110000000000", " ": "00000000000000000000000000000000000", "x": "00000000001000101010001000101010001"
  };
  function textW(s, sc) { return [...String(s)].length * 6 * sc - sc; }
  function text(s, x, y, color, sc) {
    sc = sc || 1; g.fillStyle = color;
    let cx = Math.round(x);
    for (const ch0 of String(s)) {
      const ch = F[ch0] ? ch0 : (F[ch0.toUpperCase()] ? ch0.toUpperCase() : " ");
      const bits = F[ch];
      for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (bits[r * 5 + c] === "1") g.fillRect(cx + c * sc, Math.round(y) + r * sc, sc, sc);
      cx += 6 * sc;
    }
  }

  // ---------- keyframes ----------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const EASE = {
    linear: u => u, in: u => u * u * u, out: u => 1 - Math.pow(1 - u, 3),
    inout: u => (u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2), snap: u => 1 - Math.pow(1 - u, 6),
    back: u => { const c = 1.7; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); }
  };
  // value can be a number or [[t, v, ease?], ...]
  function kv(v, t) {
    if (!Array.isArray(v) || !Array.isArray(v[0])) return v;
    if (t <= v[0][0]) return v[0][1];
    for (let i = 1; i < v.length; i++) {
      if (t <= v[i][0]) { const a = v[i - 1], b = v[i]; const u = (t - a[0]) / Math.max(1e-6, b[0] - a[0]); const e = EASE[b[2] || "inout"] || EASE.inout; return a[1] + (b[1] - a[1]) * e(clamp(u, 0, 1)); }
    }
    return v[v.length - 1][1];
  }
  function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function shade(h, f) { const [r, gg, b] = hex2rgb(h); const m = v => clamp(Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f), 0, 255); return `rgb(${m(r)},${m(gg)},${m(b)})`; }

  // ---------- camera ----------
  function cam(t) {
    const c = S.camera || [[0, LW / 2, LH / 2, 1]];
    const arr = i => c.map(k => [k[0], k[i], k[4]]);
    let x = kv(arr(1), t), y = kv(arr(2), t), z = kv(arr(3), t);
    const sh = shakeAt(t); x += sh[0]; y += sh[1];
    return { x, y, z };
  }
  function shakeAt(t) {
    for (const s of S.shake || []) if (t >= s[0] && t < s[0] + (s[1] || 0.3)) { const a = (s[2] || 3) * (1 - (t - s[0]) / (s[1] || 0.3)); return [Math.sin(t * 90) * a, Math.cos(t * 77) * a]; }
    return [0, 0];
  }
  function applyCam(c) { g.translate(LW / 2, LH / 2); g.scale(c.z, c.z); g.translate(-c.x, -c.y); }
  function w2s(c, x, y) { return [(x - c.x) * c.z + LW / 2, (y - c.y) * c.z + LH / 2]; }

  // ---------- background ----------
  function background(c) {
    g.fillStyle = TH.wall; g.fillRect(0, 0, LW, LH);
    g.save(); applyCam(c);
    const fy = S.floor_y != null ? S.floor_y : 330;
    if (TH.dark) {
      const r = g.createRadialGradient(135, 220, 20, 135, 220, 320); r.addColorStop(0, "#5a3530"); r.addColorStop(1, "#1d1110");
      g.fillStyle = r; g.fillRect(-600, -600, 1500, 1700);
      g.fillStyle = "rgba(255,255,255,0.05)"; for (let x = -600; x < 900; x += 16) for (let y = -600; y < 1100; y += 4) g.fillRect(x, y, 1, 1);
    } else {
      g.fillStyle = TH.tile;
      for (let x = -600; x < 900; x += 18) g.fillRect(x, -600, 1, fy + 600);
      for (let y = -600; y < fy; y += 18) g.fillRect(-600, y, 1500, 1);
      g.fillStyle = TH.floor; g.fillRect(-600, fy, 1500, 800);
      g.fillStyle = TH.floor2; g.fillRect(-600, fy, 1500, 3); for (let x = -600; x < 900; x += 40) g.fillRect(x, fy + 20, 26, 1);
    }
    g.restore();
  }

  // ---------- parts ----------
  const parts = S.parts || [];
  const byId = {}; parts.forEach(p => { if (p.id) byId[p.id] = p; });
  function transformFor(p, t) {
    const chain = []; let q = p; while (q) { chain.unshift(q); q = q.parent ? byId[q.parent] : null; }
    for (const q2 of chain) { g.translate(kv(q2.x || 0, t), kv(q2.y || 0, t)); g.rotate((kv(q2.rot || 0, t)) * Math.PI / 180); const s = kv(q2.scale == null ? 1 : q2.scale, t); g.scale(s, s); }
  }
  function worldPoint(id, t, lx, ly) {
    const p = byId[id]; if (!p) return [0, 0];
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); transformFor(p, t); const m = g.getTransform(); g.restore();
    lx = lx || 0; ly = ly || 0; return [m.a * lx + m.c * ly + m.e, m.b * lx + m.d * ly + m.f];
  }

  function pathFor(p, t) {
    const pa = new Path2D();
    switch (p.type) {
      case "box": { const w = kv(p.w, t), h = kv(p.h, t), ox = kv(p.ox || 0, t), oy = kv(p.oy || 0, t); pa.rect(ox, oy, w, h); break; }
      case "rod": { const L = kv(p.len, t), th = kv(p.thick || 6, t); pa.rect(kv(p.ox || 0, t), -th / 2, L, th); break; }
      case "poly": { const pts = p.points; pa.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) pa.lineTo(pts[i][0], pts[i][1]); pa.closePath(); break; }
      case "circle": pa.arc(0, 0, kv(p.r, t), 0, Math.PI * 2); break;
      case "gear": {
        const r = kv(p.r, t), n = p.teeth || 10, th = p.tooth || Math.max(3, r * 0.22);
        for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * Math.PI * 2; const rr = (i % 4 === 1 || i % 4 === 2) ? r + th : r; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; i ? pa.lineTo(x, y) : pa.moveTo(x, y); }
        pa.closePath(); pa.moveTo(r * 0.3, 0); pa.arc(0, 0, r * 0.3, 0, Math.PI * 2, true); break;
      }
      case "rack": { // strip with sawtooth teeth on top (ratchet) or square teeth
        const L = kv(p.len, t), h = kv(p.h || 10, t), n = p.teeth || 8, th = p.tooth || 6, saw = p.saw !== false, ox = kv(p.ox || 0, t);
        pa.moveTo(ox, h); pa.lineTo(ox, 0); const step = L / n;
        for (let i = 0; i < n; i++) { const x0 = ox + i * step; if (saw) { pa.lineTo(x0 + step, -th); pa.lineTo(x0 + step, 0); } else { pa.lineTo(x0 + step * .25, 0); pa.lineTo(x0 + step * .25, -th); pa.lineTo(x0 + step * .75, -th); pa.lineTo(x0 + step * .75, 0); pa.lineTo(x0 + step, 0); } }
        pa.lineTo(ox + L, h); pa.closePath(); break;
      }
    }
    return pa;
  }

  function hatch(pa, color, gap) {
    g.save(); g.clip(pa);
    const m = g.getTransform(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.strokeStyle = color; g.lineWidth = 1.6;
    g.beginPath(); for (let k = -LH; k < LW + LH; k += gap) { g.moveTo(k, LH); g.lineTo(k + LH, 0); } g.stroke();
    g.setTransform(m); g.restore();
  }

  function drawPart(p, t) {
    const vis = p.show ? kv(p.show, t) : 1; if (vis <= 0.01) return;
    g.save(); g.globalAlpha *= clamp(vis, 0, 1); transformFor(p, t);
    const col = p.color || "#38C7E8";
    if (p.type === "spring" || p.type === "coil" || p.type === "flame" || p.type === "liquid" || p.type === "wire" || p.type === "spark") { special(p, t, col); g.restore(); return; }
    const pa = pathFor(p, t);
    const d = kv(p.depth == null ? 6 : p.depth, t);
    // extrusion: back to front, darker
    if (d > 0) {
      const m = g.getTransform(); const rot = Math.atan2(m.b, m.a);
      // extrude in screen direction up-right regardless of rotation
      for (let i = Math.round(d); i >= 1; i--) {
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.translate(i * 0.8, -i * 0.6); g.transform(m.a, m.b, m.c, m.d, m.e, m.f);
        g.fillStyle = i === Math.round(d) ? shade(col, -0.15) : shade(col, -0.45); g.fill(pa); g.restore();
      }
    }
    g.fillStyle = col; g.fill(pa);
    if (p.hatch) hatch(pa, shade(col, p.hatch === "dark" ? -0.25 : 0.25), p.hatch_gap || 7);
    if (p.shine !== false) { g.save(); g.clip(pa); const m = g.getTransform(); g.setTransform(1, 0, 0, 1, 0, 0); g.translate(1.2, 1.2); g.transform(m.a, m.b, m.c, m.d, m.e, m.f); g.strokeStyle = shade(col, 0.45); g.lineWidth = 2 / Math.max(0.5, Math.hypot(m.a, m.b)); g.stroke(pa); g.restore(); }
    g.lineWidth = 1 / Math.max(0.5, Math.hypot(g.getTransform().a, g.getTransform().b)); g.strokeStyle = shade(col, -0.7); g.stroke(pa);
    g.restore();
  }

  function special(p, t, col) {
    g.lineCap = "square";
    if (p.type === "spring") { // zigzag along +x, length can animate
      const L = kv(p.len, t), n = p.coils || 8, w = kv(p.width || 10, t), th = p.thick || 2;
      g.strokeStyle = shade(col, -0.6); g.lineWidth = th + 2; zig(); g.strokeStyle = col; g.lineWidth = th; zig();
      function zig() { g.beginPath(); g.moveTo(0, 0); for (let i = 0; i <= n * 2; i++) g.lineTo(L * i / (n * 2), i === 0 || i === n * 2 ? 0 : (i % 2 ? -w / 2 : w / 2)); g.stroke(); }
    } else if (p.type === "coil") { // torsion spring seen from the side: overlapping loops
      const r = kv(p.r, t), n = p.turns || 4, sp = p.spacing || 4;
      for (let i = 0; i < n; i++) { g.strokeStyle = shade(col, -0.6); g.lineWidth = 4; g.beginPath(); g.ellipse(i * sp - (n - 1) * sp / 2, 0, r * 0.45, r, 0, 0, Math.PI * 2); g.stroke(); g.strokeStyle = col; g.lineWidth = 2; g.stroke(); }
    } else if (p.type === "flame") {
      const h = kv(p.h, t), w = kv(p.w || 10, t); const f = 1 + Math.sin(t * 31) * 0.08 + Math.sin(t * 17) * 0.06;
      [["#E2462F", 1], ["#F7A33B", 0.72], ["#FFF1A8", 0.4]].forEach(([c, k]) => { g.fillStyle = c; g.beginPath(); g.moveTo(-w * k / 2, 0); g.quadraticCurveTo(-w * k / 2, -h * k * 0.6 * f, 0, -h * k * f); g.quadraticCurveTo(w * k / 2, -h * k * 0.6 * f, w * k / 2, 0); g.closePath(); g.fill(); });
    } else if (p.type === "liquid") {
      const w = kv(p.w, t), h = kv(p.h, t), lv = clamp(kv(p.level == null ? 1 : p.level, t), 0, 1);
      g.fillStyle = col; g.fillRect(0, h * (1 - lv), w, h * lv); g.fillStyle = shade(col, 0.4); for (let x = 0; x < w; x += 2) g.fillRect(x, h * (1 - lv) + Math.round(Math.sin(t * 6 + x * 0.4)), 1, 1);
    } else if (p.type === "wire") {
      const pts = p.points; g.strokeStyle = shade(col, -0.6); g.lineWidth = (p.thick || 2) + 2; line(); g.strokeStyle = col; g.lineWidth = p.thick || 2; line();
      function line() { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.stroke(); }
    } else if (p.type === "spark") {
      const t0 = p.at || 0, u = (t - t0) / (p.life || 0.4); if (u < 0 || u > 1) return;
      for (let i = 0; i < (p.n || 10); i++) { const a = i * 2.39996, r = (p.r || 18) * u; g.fillStyle = i % 2 ? YEL : "#FFFFFF"; g.fillRect(Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r), 2, 2); }
    }
  }

  // ---------- overlays ----------
  function labelBox(lines, x, y, accent) {
    const w = Math.max(...lines.map(l => textW(l, 1))) + 6, h = lines.length * 9 + 3;
    g.fillStyle = INK; g.fillRect(Math.round(x), Math.round(y), w, h);
    lines.forEach((l, i) => text(l, x + 3, y + 2 + i * 9, i === 0 ? "#FFFFFF" : (accent || YEL), 1));
    return [w, h];
  }
  function labels(c, t) {
    for (const L of S.labels || []) {
      if (t < L.t0 || t > L.t1) continue;
      const u = clamp((t - L.t0) / 0.12, 0, 1); if (u < 1 && Math.floor(t * 30) % 2) continue; // pixel blink-in
      const lines = Array.isArray(L.text) ? L.text : [L.text];
      const bx = L.x, by = L.y;
      if (L.to) {
        let wp = L.to.part ? worldPoint(L.to.part, t, L.to.x || 0, L.to.y || 0) : [L.to.x, L.to.y];
        const sp = w2s(c, wp[0], wp[1]);
        g.strokeStyle = INK; g.lineWidth = 1; g.setLineDash([2, 2]); g.beginPath(); g.moveTo(bx + 4, by + 4); g.lineTo(Math.round(sp[0]) + .5, Math.round(sp[1]) + .5); g.stroke(); g.setLineDash([]);
        g.fillStyle = INK; g.fillRect(Math.round(sp[0]) - 1, Math.round(sp[1]) - 1, 3, 3); g.fillStyle = YEL; g.fillRect(Math.round(sp[0]), Math.round(sp[1]), 1, 1);
      }
      labelBox(lines, bx, by, L.color);
    }
  }
  function arrows(c, t) {
    for (const A of S.arrows || []) {
      if (t < A.t0 || t > A.t1) continue;
      let p = A.part ? worldPoint(A.part, t, A.x || 0, A.y || 0) : [A.x, A.y]; const s = w2s(c, p[0], p[1]);
      const bob = Math.round(Math.sin(t * 10) * 2); const dir = A.dir || "right"; const col = A.color || "#BFF3FF";
      g.save(); g.translate(Math.round(s[0]), Math.round(s[1])); g.rotate({ right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[dir]); g.translate(bob, 0);
      const pa = new Path2D(); pa.moveTo(-10, -3); pa.lineTo(2, -3); pa.lineTo(2, -7); pa.lineTo(10, 0); pa.lineTo(2, 7); pa.lineTo(2, 3); pa.lineTo(-10, 3); pa.closePath();
      g.fillStyle = col; g.fill(pa); g.strokeStyle = INK; g.lineWidth = 1; g.stroke(pa); g.restore();
    }
  }
  function speedAt(t) { let s = "REAL SPEED"; for (const k of S.speed || []) if (t >= k[0]) s = k[1]; return s; }
  function hud(t) {
    const sp = speedAt(t); const real = sp === "REAL SPEED";
    g.fillStyle = "rgba(20,18,31,0.85)"; g.fillRect(0, 0, LW, 14);
    g.fillStyle = RED; g.fillRect(2, 2, textW(sp, 1) + 6, 10); text(sp, 5, 3, "#FFFFFF", 1);
    const gx = textW(sp, 1) + 12, segs = 18; const lvl = real ? segs : Math.max(2, Math.round(segs * 0.15 + Math.sin(t * 3) * 0.5));
    for (let i = 0; i < segs; i++) { g.fillStyle = i < lvl ? (i > segs * 0.7 ? RED : (i > segs * 0.4 ? YEL : "#7BE07B")) : "#3a3850"; g.fillRect(gx + i * 4, 4, 3, 6); }
    if (S.hud) {
      const unit = S.hud.unit || "", val = (S.hud.value != null ? kv(S.hud.value, t) : 0) * (real ? 1 : (S.hud.slow == null ? 1 : S.hud.slow));
      const vs = val.toFixed(S.hud.decimals == null ? 1 : S.hud.decimals);
      const ux = gx + segs * 4 + 4; g.fillStyle = "#7BE07B"; g.fillRect(ux, 2, LW - ux - 2, 10);
      text(unit, ux + 3, 3, INK, 1); text(vs, LW - 4 - textW(vs, 1), 3, INK, 1);
    }
    // small tag like the original
    if (!real) { const w = textW(sp, 1) + 12; g.fillStyle = INK; g.fillRect(8, 22, w, 11); text(">", 10, 24, "#FFFFFF", 1); text(sp.split(" ")[0], 17, 24, "#FFFFFF", 1); text(sp.split(" ")[1] || "", 17 + textW(sp.split(" ")[0] + " ", 1), 24, YEL, 1); }
  }
  function titleCard(t) {
    const T = S.title; if (!T) return; const t1 = T.until || 2.6; if (t > t1 + 0.4) return;
    const slide = t > t1 ? EASE.in((t - t1) / 0.4) * -160 : 0;
    const lines = [T.top || "HOW DOES A", T.subject || "", T.bottom || "WORK?"];
    const sc = 2; const w = Math.max(...lines.map(l => textW(l, sc))) + 26; const h = lines.length * 17 + 14; const x = Math.round((LW - w) / 2), y = Math.round(28 + slide);
    // hazard frame
    g.fillStyle = INK; g.fillRect(x - 5, y - 5, w + 10, h + 10);
    for (let i = -h; i < w + 10; i += 8) { g.fillStyle = YEL; g.beginPath(); g.moveTo(x - 5 + i, y - 5); g.lineTo(x - 1 + i, y - 5); g.lineTo(x - 1 + i + h + 10, y + h + 5); g.lineTo(x - 5 + i + h + 10, y + h + 5); g.closePath(); g.save(); g.beginPath(); g.rect(x - 5, y - 5, w + 10, h + 10); g.rect(x - 1, y - 1, w + 2, h + 2); g.clip("evenodd"); g.fill(); g.restore(); }
    g.fillStyle = CREAM; g.fillRect(x, y, w, h);
    lines.forEach((l, i) => text(l, x + (w - textW(l, sc)) / 2, y + 7 + i * 17, i === 1 ? RED : INK, sc));
    if (T.sub) { const sw = textW(T.sub, 1) + 8; g.fillStyle = RED; g.fillRect(Math.round((LW - sw) / 2), y + h + 9, sw, 11); text(T.sub, Math.round((LW - sw) / 2) + 4, y + h + 11, CREAM, 1); }
  }
  function flash(t) { for (const f of S.flash || []) { const u = (t - f) / 0.15; if (u >= 0 && u < 1) { g.fillStyle = `rgba(255,255,255,${0.7 * (1 - u)})`; g.fillRect(0, 0, LW, LH); } } }

  function draw(t) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    const c = cam(t);
    background(c);
    g.save(); applyCam(c);
    const order = parts.map((p, i) => [p, i]).sort((a, b) => (kv(a[0].z || 0, t) - kv(b[0].z || 0, t)) || (a[1] - b[1]));
    for (const [p] of order) drawPart(p, t);
    g.restore();
    arrows(c, t); labels(c, t); hud(t); titleCard(t); flash(t);
    if (S.handle) { const s = "@" + S.handle; text(s, LW - textW(s, 1) - 6, LH - 40, "rgba(255,255,255,0.45)", 1); }
    // fade in/out
    const fa = Math.min(clamp(t / 0.25, 0, 1), clamp((duration - t) / 0.3, 0, 1)); if (fa < 1) { g.fillStyle = `rgba(0,0,0,${1 - fa})`; g.fillRect(0, 0, LW, LH); }
    og.imageSmoothingEnabled = false; og.drawImage(lo, 0, 0, LW * K, LH * K);
  }

  const events = (S.sfx || []).map(s => ({ t: s[0], type: s[1] }));
  window.PIX = { duration, draw, events, checkpoints: S.checkpoints || null };
  draw(0.5);
})();
