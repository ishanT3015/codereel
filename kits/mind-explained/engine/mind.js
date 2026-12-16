/* Mind Explained Shorts engine — glowing blob figures on a dark stage, one caption per beat.
   Deterministic: MIND.draw(t) renders the frame at time t (seconds). No randomness without a seed. */
(function () {
  const S = window.SPEC || {};
  const W = S.width || 1080, H = S.height || 1920;
  const cv = document.getElementById("c"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d");

  const C = {
    bg: "#121316", bg2: "#1d1f24", line: "rgba(235,235,235,0.16)", line2: "rgba(235,235,235,0.32)",
    white: "#ECEBE7", grey: "#8D8E98", dim: "#5A5B65", accent: S.accent || "#EBA93B", red: "#E0533F", text: "#F2F1EC"
  };
  const TONE = { white: C.white, grey: C.grey, dim: C.dim, accent: C.accent, red: C.red };
  const STAGE_Y = 1380;            // floor line
  const FADE = 0.18;               // crossfade between beats

  // ---------- timing ----------
  const scenes = (S.scenes || []).map(s => Object.assign({}, s));
  let t0 = 0.6;                    // short black-ish intro before first caption
  for (const s of scenes) { s.t0 = t0; s.dur = s.dur || 2.2; t0 += s.dur; }
  const duration = t0 + 0.8;

  // seeded random
  function rng(seed) { let x = seed * 9301 + 49297; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280; }; }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = u => { u = clamp(u, 0, 1); return u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; };
  const back = u => { u = clamp(u, 0, 1); const c = 1.7; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };
  const X = v => v * W;            // x given 0..1
  const Y = v => v * H;

  function glow(color, blur) { g.shadowColor = color; g.shadowBlur = blur; }
  function noGlow() { g.shadowBlur = 0; g.shadowColor = "transparent"; }
  function rr(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function mono(size) { return `${size}px LabelMono, "DejaVu Sans Mono", monospace`; }
  function tracked(text, x, y, size, color, spacing, align) {
    g.font = mono(size); g.fillStyle = color;
    const chars = [...String(text)]; const sp = spacing == null ? size * 0.35 : spacing;
    let w = 0; for (const ch of chars) w += g.measureText(ch).width + sp; w -= sp;
    let cx = align === "left" ? x : align === "right" ? x - w : x - w / 2;
    g.textAlign = "left"; g.textBaseline = "middle";
    for (const ch of chars) { g.fillText(ch, cx, y); cx += g.measureText(ch).width + sp; }
    return w;
  }

  // ---------- background / sets ----------
  function background() {
    g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
    const rad = g.createRadialGradient(W / 2, H * 0.45, 80, W / 2, H * 0.45, H * 0.75);
    rad.addColorStop(0, "rgba(60,62,70,0.55)"); rad.addColorStop(1, "rgba(0,0,0,0.6)");
    g.fillStyle = rad; g.fillRect(0, 0, W, H);
  }
  function drawSet(name, a) {
    g.save(); g.globalAlpha *= a; g.strokeStyle = C.line; g.lineWidth = 3;
    // floor
    g.beginPath(); g.moveTo(0, STAGE_Y); g.lineTo(W, STAGE_Y); g.stroke();
    g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, STAGE_Y, W, H - STAGE_Y);
    if (name === "street") {
      for (const x of [60, 420, 780]) { g.strokeRect(x, 770, 240, 420); g.beginPath(); g.moveTo(x, 980); g.lineTo(x + 240, 980); g.moveTo(x + 120, 770); g.lineTo(x + 120, 1190); g.stroke(); }
      g.beginPath(); g.moveTo(0, 1240); g.lineTo(W, 1240); g.stroke();
    } else if (name === "room") {
      g.strokeRect(640, 700, 300, 260); g.beginPath(); g.moveTo(790, 700); g.lineTo(790, 960); g.moveTo(640, 830); g.lineTo(940, 830); g.stroke();
      g.beginPath(); g.moveTo(0, 1260); g.lineTo(W, 1260); g.stroke();
    } else if (name === "office") {
      g.beginPath(); g.moveTo(560, 720); g.lineTo(940, 720); g.lineTo(940, 1380); g.stroke();
      g.beginPath(); g.moveTo(560, 1180); g.lineTo(980, 1180); g.moveTo(600, 1180); g.lineTo(600, 1380); g.moveTo(940, 1180); g.lineTo(940, 1380); g.stroke();
    } else if (name === "hall") {
      g.beginPath(); g.moveTo(0, 900); g.lineTo(W, 900); g.moveTo(0, 940); g.lineTo(W, 940); g.stroke();
      g.beginPath(); g.moveTo(0, 1310); g.lineTo(W, 1310); g.stroke();
    } else if (name === "night") {
      g.strokeRect(330, 680, 420, 330); g.beginPath(); g.moveTo(540, 680); g.lineTo(540, 1010); g.moveTo(330, 845); g.lineTo(750, 845); g.stroke();
      noGlow(); g.fillStyle = C.white; glow("rgba(255,255,255,0.6)", 20);
      g.beginPath(); g.arc(660, 760, 34, 0, Math.PI * 2); g.fill(); g.fillStyle = C.bg; noGlow(); g.beginPath(); g.arc(676, 750, 32, 0, Math.PI * 2); g.fill();
      const r = rng(7); g.fillStyle = "rgba(255,255,255,0.7)"; for (let i = 0; i < 9; i++) { g.fillRect(345 + r() * 380, 695 + r() * 300, 4, 4); }
    }
    g.restore();
  }

  // ---------- figure ----------
  function figure(o, lt, sceneDur) {
    const s = (o.scale || 1) * 1.45;
    const tone = TONE[o.tone || "white"] || o.tone;
    // position
    let x = X(o.x != null ? o.x : 0.5);
    let moving = false;
    if (o.walk) {
      const from = X(o.x), to = X(o.walk.to); const d0 = o.walk.start || 0, d1 = o.walk.end || sceneDur;
      const u = clamp((lt - d0) / Math.max(0.01, d1 - d0), 0, 1); x = from + (to - from) * ease(u); moving = u > 0 && u < 1;
    }
    let alpha = 1, pop = 1;
    if (o.enter === "left" || o.enter === "right") { const u = ease(lt / 0.55); const off = o.enter === "left" ? -W * 0.5 : W * 0.5; x += off * (1 - u); moving = moving || u < 1; }
    else if (o.enter === "fade") alpha = clamp(lt / 0.4, 0, 1);
    else if (o.enter !== "none") pop = back(lt / 0.35);
    if (o.delay) { const u = clamp((lt - o.delay) / 0.35, 0, 1); pop *= back(u); alpha *= u > 0 ? 1 : 0; }
    const baseY = (o.y != null ? Y(o.y) : STAGE_Y) ;
    const ph = lt * 9 + (o.x || 0) * 10;
    const bob = moving ? Math.abs(Math.sin(ph)) * -8 * s : Math.sin(lt * 2.2 + (o.x || 0) * 6) * 2.5 * s;
    let shake = 0; if (o.shake) shake = Math.sin(lt * 70) * 6;
    g.save(); g.globalAlpha *= alpha;
    g.translate(x + shake, baseY); g.scale(s * pop, s * pop); if (o.flip) g.scale(-1, 1);
    // legs
    const leg = moving ? Math.sin(ph) * 16 : 0;
    g.strokeStyle = tone; g.lineCap = "round"; g.lineWidth = 15;
    glow(o.tone === "white" || !o.tone ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0)", 18);
    g.beginPath(); g.moveTo(-16, -78); g.lineTo(-16 + leg, -4); g.moveTo(16, -78); g.lineTo(16 - leg, -4); g.stroke();
    g.translate(0, bob);
    // body (bell)
    g.fillStyle = tone; g.beginPath();
    g.moveTo(-62, -70); g.bezierCurveTo(-64, -150, -40, -200, 0, -200); g.bezierCurveTo(40, -200, 64, -150, 62, -70); g.quadraticCurveTo(62, -62, 54, -62); g.lineTo(-54, -62); g.quadraticCurveTo(-62, -62, -62, -70); g.closePath(); g.fill();
    // arms
    const arm = o.arm || "down";
    g.lineWidth = 14; g.beginPath();
    if (arm === "up") { g.moveTo(44, -170); g.quadraticCurveTo(80, -215, 70, -265); }
    else if (arm === "wave") { const a = Math.sin(lt * 10) * 14; g.moveTo(44, -170); g.quadraticCurveTo(84, -205, 76 + a, -255); }
    else if (arm === "point") { g.moveTo(44, -160); g.lineTo(115, -175); }
    else if (arm === "cheer") { g.moveTo(44, -170); g.lineTo(80, -260); g.moveTo(-44, -170); g.lineTo(-80, -260); }
    if (arm !== "down") g.stroke();
    if (o.phone) { noGlow(); g.fillStyle = "#2a2b31"; g.strokeStyle = tone; g.lineWidth = 4; rr(30, -215, 30, 50, 6); g.fill(); g.stroke(); g.fillStyle = tone; }
    // head
    glow(o.tone === "white" || !o.tone ? "rgba(255,255,255,0.45)" : "rgba(0,0,0,0)", 26);
    g.fillStyle = tone; g.beginPath(); g.arc(0, -262, 58, 0, Math.PI * 2); g.fill();
    if (o.hair === "bun") { g.beginPath(); g.arc(0, -330, 22, 0, Math.PI * 2); g.fill(); }
    noGlow();
    face(o.face || "neutral", lt, o.hair === "glasses");
    g.restore();
    // label + bubble (screen space)
    if (o.label) tracked(o.label, x, STAGE_Y + 50, 30, "rgba(235,235,235,0.75)", 9);
    if (o.bubble) bubble(x + 70 * s, baseY - 420 * s, o.bubble, lt - (o.bubbleAt || 0.3));
  }

  function face(kind, lt, glasses) {
    const ink = "#17181c"; g.fillStyle = ink; g.strokeStyle = ink; g.lineWidth = 6; g.lineCap = "round";
    const ey = -268, ex = 20;
    const blink = (Math.floor(lt * 10) % 37 === 0);
    const eyes = (r) => { if (blink) { g.beginPath(); g.moveTo(-ex - 7, ey); g.lineTo(-ex + 7, ey); g.moveTo(ex - 7, ey); g.lineTo(ex + 7, ey); g.stroke(); return; } g.beginPath(); g.arc(-ex, ey, r, 0, 7); g.arc(ex, ey, r, 0, 7); g.fill(); };
    if (kind === "happy") { g.beginPath(); g.arc(-ex, ey + 6, 9, Math.PI * 1.1, Math.PI * 1.9); g.moveTo(ex + 9, ey + 4); g.arc(ex, ey + 6, 9, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); g.beginPath(); g.arc(0, -246, 16, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
    else if (kind === "sleepy" || kind === "bored") { g.beginPath(); g.moveTo(-ex - 10, ey); g.lineTo(-ex + 10, ey); g.moveTo(ex - 10, ey); g.lineTo(ex + 10, ey); g.stroke(); }
    else if (kind === "annoyed" || kind === "angry") { eyes(7); g.beginPath(); g.moveTo(-ex - 14, ey - 22); g.lineTo(-ex + 10, ey - 12); g.moveTo(ex + 14, ey - 22); g.lineTo(ex - 10, ey - 12); g.stroke(); g.beginPath(); g.moveTo(-12, -238); g.lineTo(12, -238); g.stroke(); }
    else if (kind === "shock") { g.beginPath(); g.arc(-ex, ey, 9, 0, 7); g.arc(ex, ey, 9, 0, 7); g.fill(); g.beginPath(); g.ellipse(0, -236, 9, 13, 0, 0, 7); g.fill(); }
    else if (kind === "sad") { eyes(7); g.beginPath(); g.arc(0, -228, 13, 1.15 * Math.PI, 1.85 * Math.PI); g.stroke(); g.fillStyle = "#9ec3e8"; g.beginPath(); g.ellipse(-ex - 2, ey + 22 + (lt * 40 % 20), 4, 7, 0, 0, 7); g.fill(); }
    else if (kind === "smile") { eyes(7); g.beginPath(); g.arc(0, -250, 13, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
    else eyes(7);
    if (glasses) { g.lineWidth = 4; g.beginPath(); g.arc(-ex, ey, 15, 0, 7); g.moveTo(ex + 15, ey); g.arc(ex, ey, 15, 0, 7); g.moveTo(-ex + 15, ey); g.lineTo(ex - 15, ey); g.stroke(); }
  }

  function bubble(x, y, text, lt) {
    if (lt < 0) return; const u = back(lt / 0.3);
    g.save(); g.translate(x, y); g.scale(u, u);
    g.font = `48px Anton`; const tw = text === "..." ? 90 : g.measureText(text).width + 60;
    g.strokeStyle = C.white; g.lineWidth = 5; g.fillStyle = "#16171b"; glow("rgba(255,255,255,0.35)", 14);
    rr(-tw / 2, -50, tw, 92, 18); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-20, 42); g.lineTo(-38, 80); g.lineTo(6, 42); g.closePath(); g.fill(); g.stroke(); g.fillStyle = "#16171b"; g.fillRect(-22, 36, 30, 10);
    noGlow(); g.fillStyle = C.text; g.textAlign = "center"; g.textBaseline = "middle";
    if (text === "...") { for (let i = -1; i <= 1; i++) { g.beginPath(); g.arc(i * 22, -4, 7 + (Math.floor(lt * 4) % 3 === i + 1 ? 3 : 0), 0, 7); g.fill(); } }
    else g.fillText(text, 0, 0);
    g.restore();
  }

  // ---------- props ----------
  function prop(p, lt, sceneDur) {
    const d = p.delay || 0; const u = clamp((lt - d) / 0.5, 0, 1); if (lt < d) return;
    const x = X(p.x != null ? p.x : 0.5), y = Y(p.y != null ? p.y : 0.4);
    const col = p.accent ? C.accent : (p.red ? C.red : C.white);
    g.save();
    switch (p.type) {
      case "counter": {
        const val = Math.round((p.value || 0) * ease(clamp((lt - d) / (p.count || 0.9), 0, 1)));
        g.font = `${p.size || 170}px Anton`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillStyle = col; glow("rgba(255,255,255,0.4)", 22);
        g.fillText((p.prefix || "") + val.toLocaleString("en-US") + (p.suffix || ""), x, y); noGlow();
        if (p.label) tracked(p.label, x, y + 55, 36, "rgba(235,235,235,0.8)", 12);
        break;
      }
      case "bars": {
        const vals = p.values || [1, 0.7], labels = p.labels || [], bw = 170, gap = 110, maxH = p.height || 330;
        const total = vals.length * bw + (vals.length - 1) * gap; let bx = x - total / 2;
        vals.forEach((v, i) => {
          const hh = maxH * v * ease(clamp((lt - d - i * 0.25) / 0.7, 0, 1));
          g.fillStyle = i === 0 ? (p.accent ? C.accent : C.white) : C.dim; if (i === 0) glow("rgba(255,255,255,0.35)", 20);
          g.fillRect(bx, y - hh, bw, hh); noGlow();
          if (labels[i]) tracked(labels[i], bx + bw / 2, y + 40, 24, i === 0 ? C.text : C.grey, 6);
          bx += bw + gap;
        });
        g.strokeStyle = C.line2; g.lineWidth = 4; g.beginPath(); g.moveTo(x - total / 2 - 30, y); g.lineTo(x + total / 2 + 30, y); g.stroke();
        if (p.title) tracked(p.title, x, y + 90, 30, C.grey, 10);
        break;
      }
      case "tag": case "sign": {
        g.globalAlpha *= u; const sz = p.size || 36; g.font = mono(sz);
        const w = tracked(p.text, -9999, -9999, sz, "transparent", sz * 0.35) + 60;
        g.strokeStyle = col; g.lineWidth = 4; glow("rgba(255,255,255,0.3)", 12); g.strokeRect(x - w / 2, y - sz, w, sz * 2); noGlow();
        tracked(p.text, x, y + 2, sz, col, sz * 0.35);
        break;
      }
      case "stamp": {
        const k = back(clamp((lt - d) / 0.35, 0, 1)); g.translate(x, y); g.rotate(-0.12); g.scale(k, k);
        g.font = `${p.size || 64}px Anton`; const w = g.measureText(p.text).width + 70;
        g.fillStyle = "#16171b"; g.strokeStyle = p.accent ? C.accent : C.white; g.lineWidth = 6; glow("rgba(255,255,255,0.3)", 14);
        g.fillRect(-w / 2, -55, w, 110); g.strokeRect(-w / 2, -55, w, 110); noGlow();
        g.fillStyle = p.accent ? C.accent : C.text; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(p.text, 0, 4);
        break;
      }
      case "brain": {
        const k = back(u); g.translate(x, y); g.scale(k * (p.scale || 1), k * (p.scale || 1));
        const c = p.accent ? C.accent : C.white; g.strokeStyle = c; g.lineWidth = 6; glow(p.accent ? "rgba(235,169,59,0.7)" : "rgba(255,255,255,0.4)", 24);
        g.beginPath(); g.arc(0, 0, 150, 0, 7); g.stroke();
        g.lineWidth = 7; g.beginPath();
        g.moveTo(-70, 20); g.bezierCurveTo(-110, -10, -90, -80, -40, -75); g.bezierCurveTo(-30, -110, 30, -110, 40, -75); g.bezierCurveTo(95, -80, 110, -5, 70, 20); g.bezierCurveTo(80, 60, 20, 75, 0, 50); g.bezierCurveTo(-20, 75, -80, 60, -70, 20);
        g.moveTo(0, -95); g.lineTo(0, 50); g.moveTo(-55, -20); g.quadraticCurveTo(-25, -5, -40, 25); g.moveTo(55, -20); g.quadraticCurveTo(25, -5, 40, 25);
        g.stroke();
        // spinning ticks = "processing"
        g.lineWidth = 5; const sp = lt * (p.speed || 2);
        for (let i = 0; i < 12; i++) { const a = sp + i * Math.PI / 6; g.globalAlpha = 0.25 + 0.75 * ((i % 4) === 0 ? 1 : 0.3); g.beginPath(); g.moveTo(Math.cos(a) * 168, Math.sin(a) * 168); g.lineTo(Math.cos(a) * 188, Math.sin(a) * 188); g.stroke(); }
        noGlow(); break;
      }
      case "crowd": {
        const n = p.n || 14, r = rng(p.seed || 3), rows = p.rows || 3;
        for (let i = 0; i < n; i++) {
          const row = i % rows; const bx = 90 + r() * (W - 180); const by = y + row * 130 - (rows - 1) * 65;
          const drift = Math.sin(lt * (0.6 + r()) + i) * 30 + (p.flow ? (lt * p.flow * (row % 2 ? -1 : 1) * 60) : 0);
          let xx = ((bx + drift) % W + W) % W;
          const hi = p.highlight === i;
          g.fillStyle = hi ? C.white : (row === 1 ? C.grey : C.dim); if (hi) glow("rgba(255,255,255,0.6)", 22);
          g.beginPath(); g.ellipse(xx, by, 24, 30, 0, 0, 7); g.fill(); noGlow();
          g.fillStyle = "#17181c"; g.beginPath(); g.arc(xx - 7, by - 6, 3.5, 0, 7); g.arc(xx + 7, by - 6, 3.5, 0, 7); g.fill();
          if (hi && p.ring) { g.strokeStyle = C.accent; g.lineWidth = 4; g.beginPath(); g.arc(xx, by, 52 + Math.sin(lt * 5) * 5, 0, 7); g.stroke(); }
        }
        break;
      }
      case "path": {
        const pts = (p.points || []).map(q => [X(q[0]), Y(q[1])]); if (pts.length < 2) break;
        const prog = ease(clamp((lt - d) / (p.draw || 1.4), 0, 1));
        let L = 0; const seg = []; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); L += l; }
        g.strokeStyle = C.accent; g.lineWidth = 8; g.lineCap = "round"; g.setLineDash([22, 16]); glow("rgba(235,169,59,0.7)", 16);
        g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); let left = L * prog, hx = pts[0][0], hy = pts[0][1];
        for (let i = 1; i < pts.length && left > 0; i++) { const k = Math.min(1, left / seg[i - 1]); hx = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k; hy = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k; g.lineTo(hx, hy); left -= seg[i - 1]; }
        g.stroke(); g.setLineDash([]); g.fillStyle = C.accent; g.beginPath(); g.arc(hx, hy, 14, 0, 7); g.fill(); noGlow();
        break;
      }
      case "clock": {
        const k = back(u); g.translate(x, y); g.scale(k, k); const c = p.red ? C.red : C.white;
        g.strokeStyle = c; g.lineWidth = 7; glow(p.red ? "rgba(224,83,63,0.7)" : "rgba(255,255,255,0.4)", 22); g.beginPath(); g.arc(0, 0, 110, 0, 7); g.stroke(); noGlow();
        for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.lineWidth = 5; g.beginPath(); g.moveTo(Math.cos(a) * 86, Math.sin(a) * 86); g.lineTo(Math.cos(a) * 100, Math.sin(a) * 100); g.stroke(); }
        const a1 = lt * (p.speed || 3) - Math.PI / 2; g.lineWidth = 8; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a1) * 80, Math.sin(a1) * 80); g.moveTo(0, 0); g.lineTo(Math.cos(a1 / 12) * 50, Math.sin(a1 / 12) * 50); g.stroke();
        break;
      }
      case "phone": {
        const k = back(u); g.translate(x, y); g.scale(k, k);
        g.strokeStyle = C.white; g.lineWidth = 7; g.fillStyle = "#18191d"; glow("rgba(255,255,255,0.35)", 20); rr(-150, -260, 300, 520, 40); g.fill(); g.stroke(); noGlow();
        if (p.text) { g.font = "52px Anton"; g.fillStyle = C.text; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(p.text, 0, -170); }
        for (let i = 0; i < 4; i++) { g.fillStyle = i === 0 && p.accent ? C.accent : "rgba(235,235,235,0.25)"; rr(-110, -90 + i * 80, 220, 54, 12); g.fill(); }
        break;
      }
      case "heart": {
        const k = back(u) * (1 + Math.sin(lt * 6) * 0.06); g.translate(x, y); g.scale(k * (p.scale || 1), k * (p.scale || 1)); g.fillStyle = p.red ? C.red : C.accent; glow("rgba(235,169,59,0.6)", 18);
        g.beginPath(); g.moveTo(0, 30); g.bezierCurveTo(-70, -20, -40, -75, 0, -40); g.bezierCurveTo(40, -75, 70, -20, 0, 30); g.fill(); noGlow(); break;
      }
      case "text": {
        g.globalAlpha *= u; g.font = `${p.size || 80}px Anton`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = col; glow("rgba(255,255,255,0.35)", 16); g.fillText(p.text, x, y); noGlow(); break;
      }
      case "motion": { // speed lines behind something
        g.strokeStyle = "rgba(235,235,235,0.5)"; g.lineWidth = 5; for (let i = 0; i < 4; i++) { const o = (lt * 600 + i * 70) % 200; g.beginPath(); g.moveTo(x - 60 - o, y - 60 + i * 40); g.lineTo(x - 140 - o, y - 60 + i * 40); g.stroke(); } break;
      }
      case "desk": {
        g.strokeStyle = C.line2; g.lineWidth = 6; g.beginPath(); g.moveTo(x - 180, y); g.lineTo(x + 180, y); g.moveTo(x - 150, y); g.lineTo(x - 150, STAGE_Y); g.moveTo(x + 150, y); g.lineTo(x + 150, STAGE_Y); g.stroke();
        if (p.laptop) { g.strokeStyle = C.white; g.lineWidth = 5; g.strokeRect(x - 90, y - 120, 150, 100); g.beginPath(); g.moveTo(x - 110, y - 4); g.lineTo(x + 80, y - 4); g.stroke(); }
        break;
      }
    }
    g.restore();
  }

  // ---------- caption ----------
  function caption(s, lt) {
    if (!s.caption) return;
    const accent = (s.accent_words || []).map(w => w.toUpperCase());
    const words = s.caption.toUpperCase().split(/\s+/);
    let size = s.caption_size || 100; g.font = `${size}px Anton`;
    // wrap to max 2 lines
    const maxW = W - 120; let lines = [[]];
    for (const w of words) { const cur = lines[lines.length - 1]; const test = [...cur, w].join(" "); if (g.measureText(test).width > maxW && cur.length) lines.push([w]); else cur.push(w); }
    while (lines.length > 2 && size > 60) { size -= 8; g.font = `${size}px Anton`; lines = [[]]; for (const w of words) { const cur = lines[lines.length - 1]; const test = [...cur, w].join(" "); if (g.measureText(test).width > maxW && cur.length) lines.push([w]); else cur.push(w); } }
    const a = clamp(lt / 0.12, 0, 1); const yy = Y(s.caption_y || 0.25);
    g.save(); g.globalAlpha *= a; g.textBaseline = "middle"; g.textAlign = "left";
    lines.forEach((ln, i) => {
      const full = ln.join(" "); let cx = W / 2 - g.measureText(full).width / 2; const ly = yy + (i - (lines.length - 1) / 2) * size * 1.08;
      for (const w of ln) {
        const isA = accent.includes(w.replace(/[^A-Z0-9']/g, ""));
        g.fillStyle = isA ? C.accent : C.text; glow(isA ? "rgba(235,169,59,0.8)" : "rgba(255,255,255,0.75)", 28);
        g.fillText(w, cx, ly); g.fillText(w, cx, ly); cx += g.measureText(w + " ").width;
      }
    });
    noGlow(); g.restore();
  }

  function scene(s, lt, alpha) {
    g.save(); g.globalAlpha = alpha;
    drawSet(s.set || "plain", 1);
    (s.props || []).filter(p => p.back).forEach(p => prop(p, lt, s.dur));
    (s.actors || []).forEach(o => figure(o, lt, s.dur));
    (s.props || []).filter(p => !p.back).forEach(p => prop(p, lt, s.dur));
    caption(s, lt);
    g.restore();
  }

  function draw(t) {
    background();
    let idx = -1; for (let i = 0; i < scenes.length; i++) if (t >= scenes[i].t0) idx = i;
    if (idx < 0) { if (scenes[0]) scene(scenes[0], 0, clamp(t / 0.6, 0, 1) * 0.0001); vignette(); return; }
    const s = scenes[idx], lt = t - s.t0;
    if (idx > 0 && lt < FADE && !s.cut) { scene(scenes[idx - 1], t - scenes[idx - 1].t0, 1 - lt / FADE); scene(s, lt, lt / FADE); }
    else scene(s, lt, t > duration - 0.6 ? clamp((duration - t) / 0.6, 0, 1) : 1);
    if (S.handle) tracked("@" + S.handle, W / 2, H - 170, 28, "rgba(235,235,235,0.35)", 6);
    vignette();
  }
  function vignette() { const v = g.createLinearGradient(0, 0, 0, H); v.addColorStop(0, "rgba(0,0,0,0.35)"); v.addColorStop(0.15, "rgba(0,0,0,0)"); v.addColorStop(0.85, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.45)"); g.fillStyle = v; g.fillRect(0, 0, W, H); }

  const events = []; scenes.forEach((s, i) => { events.push({ type: i ? "whoosh" : "start", t: s.t0 }); (s.props || []).forEach(p => { if (p.type === "counter" || p.type === "bars" || p.type === "stamp") events.push({ type: "tick", t: s.t0 + (p.delay || 0) }); }); });
  window.MIND = { duration, draw, events, scenes: scenes.map(s => ({ t0: s.t0, dur: s.dur, caption: s.caption })) };
  draw(1.0);
})();
