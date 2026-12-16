/* Bite Force Shorts engine: deterministic 2D canvas animation driven by window.SPEC.
   window.BITE.duration  -> total seconds
   window.BITE.draw(t)   -> draws the frame at time t (seconds) on #c
   window.BITE.events    -> [{t, type:'crack'|'fail'|'chomp'}] for sound design   */
(function () {
  const S = window.SPEC;
  const W = 1080, H = 1920;
  const cv = document.getElementById('c');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const FONT = '"Inter","Arial Black","Impact",sans-serif';
  const ROUND = S.round_seconds || 3.2;
  const INTRO = S.intro_seconds || 2.2;
  const OUTRO = S.outro_seconds || 1.6;

  // ---------- deterministic random
  function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  // ---------- simulate tournament
  const objects = S.objects.slice().sort((a, b) => a.breaks_at - b.breaks_at);
  const animals = S.animals.slice();
  const rounds = [];
  let level = 0, best = -1;
  animals.forEach((a, i) => {
    const obj = objects[Math.min(level, objects.length - 1)];
    const ok = a.force >= obj.breaks_at;
    const firstBreak = ok && level > best;
    const r = { i, animal: a, obj, level, ok, record: firstBreak, t0: INTRO + i * ROUND };
    if (ok) { best = Math.max(best, level); if (level < objects.length - 1) level++; }
    r.bestAfter = best;
    const ratio = a.force / obj.breaks_at;
    r.label = ok ? (ratio < 1.15 ? 'JUST BARELY!' : (firstBreak ? 'NEW RECORD!' : 'CRACKED!'))
                 : (ratio > 0.75 ? 'SO CLOSE!!' : 'NOPE!');
    rounds.push(r);
  });
  const duration = INTRO + rounds.length * ROUND + OUTRO;
  const events = [];
  rounds.forEach(r => { events.push({ t: r.t0 + 0.75, type: 'chomp' }); events.push({ t: r.t0 + 1.05, type: r.ok ? 'crack' : 'fail' }); });

  // ---------- helpers
  const ease = x => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  function rr(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
  function text(s, x, y, size, color, align = 'left', stroke = 0, strokeColor = '#1a1420') {
    g.font = `900 ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle';
    if (stroke) { g.lineJoin = 'round'; g.lineWidth = stroke; g.strokeStyle = strokeColor; g.strokeText(s, x, y); }
    g.fillStyle = color; g.fillText(s, x, y);
  }
  const fmt = n => Math.round(n).toLocaleString('en-US');

  // ---------- background (kitchen-ish, soft)
  const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
  (function paintBg() {
    const b = bg.getContext('2d');
    const sky = b.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, S.theme?.wall_top || '#F3E3C8'); sky.addColorStop(0.55, S.theme?.wall_bottom || '#EAD6B6');
    sky.addColorStop(0.551, S.theme?.counter || '#F4F1EC'); sky.addColorStop(1, '#D9D2C7');
    b.fillStyle = sky; b.fillRect(0, 0, W, H);
    b.filter = 'blur(10px)';
    b.fillStyle = 'rgba(160,110,70,0.55)';
    for (let x = 40; x < W; x += 260) { b.fillRect(x, 60, 220, 300); }
    b.fillStyle = 'rgba(255,255,255,0.65)'; b.fillRect(300, 420, 480, 420);
    b.fillStyle = 'rgba(120,170,90,0.6)'; b.beginPath(); b.arc(160, 860, 70, 0, 7); b.fill();
    const fr = rng(7);
    for (let k = 0; k < 6; k++) { b.fillStyle = `hsla(${fr() * 360},60%,55%,.55)`; b.beginPath(); b.arc(120 + fr() * 260, 1450 + fr() * 120, 50 + fr() * 30, 0, 7); b.fill(); }
    b.fillStyle = 'rgba(70,45,30,.6)'; b.fillRect(820, 1380, 220, 420);
    b.filter = 'none';
  })();

  // ---------- jaw drawing
  function drawJaw(a, x, y, open, sc) {
    const len = 520 * (a.snout || 1) * sc, th = 120 * sc;
    const col = a.color || '#7A8F4A', dark = a.dark || shade(col, -35), belly = a.belly || shade(col, 45);
    const ang = open * 0.55;
    g.save(); g.translate(x, y);
    // lower jaw
    g.save(); g.rotate(ang * 0.45);
    g.fillStyle = belly; g.strokeStyle = '#1a1420'; g.lineWidth = 8 * sc;
    g.beginPath(); g.moveTo(-60 * sc, 0); g.lineTo(len, 18 * sc); g.quadraticCurveTo(len + 20 * sc, 40 * sc, len - 30 * sc, 70 * sc); g.lineTo(-60 * sc, th * 0.9); g.closePath(); g.fill(); g.stroke();
    teeth(len, 12 * sc, -1, sc, a);
    g.restore();
    // upper jaw
    g.save(); g.rotate(-ang);
    g.fillStyle = col; g.strokeStyle = '#1a1420'; g.lineWidth = 8 * sc;
    g.beginPath(); g.moveTo(-80 * sc, 0); g.lineTo(len + 10 * sc, -6 * sc); g.quadraticCurveTo(len + 40 * sc, -40 * sc, len - 40 * sc, -th * 0.8);
    g.quadraticCurveTo(len * 0.35, -th * 1.3, -80 * sc, -th * 1.6); g.closePath(); g.fill(); g.stroke();
    // texture dots
    const tr = rng((a.name || 'x').length * 97);
    g.fillStyle = dark;
    for (let k = 0; k < 26; k++) { const px = tr() * len * 0.9, py = -10 * sc - tr() * th * 0.9; g.beginPath(); g.arc(px, py, (6 + tr() * 8) * sc, 0, 7); g.fill(); }
    // nostril + eye
    g.fillStyle = '#1a1420'; g.beginPath(); g.ellipse(len - 30 * sc, -th * 0.55, 10 * sc, 6 * sc, 0, 0, 7); g.fill();
    g.fillStyle = '#F7E36B'; g.beginPath(); g.ellipse(len * 0.28, -th * 1.05, 30 * sc, 22 * sc, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#1a1420'; g.beginPath(); g.ellipse(len * 0.3, -th * 1.04, 8 * sc, 16 * sc, 0, 0, 7); g.fill();
    g.lineWidth = 9 * sc; g.beginPath(); g.moveTo(len * 0.18, -th * 1.25); g.lineTo(len * 0.38, -th * 1.12); g.stroke(); // angry brow
    teeth(len, 6 * sc, 1, sc, a);
    g.restore();
    g.restore();
  }
  function teeth(len, y0, dir, sc, a) {
    const n = Math.max(6, Math.round(14 * (a.snout || 1))), w = (len - 40 * sc) / n, hgt = (a.teeth || 1) * 34 * sc;
    g.fillStyle = '#FFFDF4'; g.strokeStyle = '#1a1420'; g.lineWidth = 4 * sc;
    for (let k = 0; k < n; k++) {
      const x0 = 10 * sc + k * w;
      g.beginPath(); g.moveTo(x0, y0 * dir * -1); g.lineTo(x0 + w * 0.5, (y0 + hgt) * dir); g.lineTo(x0 + w, y0 * dir * -1); g.closePath(); g.fill(); g.stroke();
    }
  }
  function shade(hex, p) {
    const n = parseInt(hex.slice(1), 16); let r = n >> 16, gg = (n >> 8) & 255, b = n & 255;
    r = clamp(r + p, 0, 255); gg = clamp(gg + p, 0, 255); b = clamp(b + p, 0, 255);
    return '#' + ((1 << 24) + (r << 16) + (gg << 8) + b).toString(16).slice(1);
  }

  // ---------- object + debris
  function drawObject(o, x, y, size, crack) {
    g.save(); g.translate(x, y);
    g.font = `${size}px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(o.emoji || '📦', 0, 0);
    if (crack > 0) {
      g.strokeStyle = 'rgba(20,15,25,.9)'; g.lineWidth = 6; const cr = rng(o.name.length * 31);
      for (let k = 0; k < 4; k++) { g.beginPath(); let px = (cr() - .5) * size * .3, py = (cr() - .5) * size * .3; g.moveTo(px, py);
        for (let s = 0; s < 4; s++) { px += (cr() - .5) * size * .35 * crack; py += (cr() - .5) * size * .35 * crack; g.lineTo(px, py); } g.stroke(); }
    }
    g.restore();
  }
  function debris(o, x, y, t, seed) {
    if (t < 0 || t > 1.6) return;
    const r = rng(seed), cols = o.colors || ['#9AA3AD', '#5A6470', '#D7DDE3'];
    for (let k = 0; k < 42; k++) {
      const a = r() * Math.PI * 2, v = 500 + r() * 900, s = 10 + r() * 26;
      const px = x + Math.cos(a) * v * t, py = y + Math.sin(a) * v * t * 0.7 + 1400 * t * t;
      g.save(); g.translate(px, py); g.rotate(a + t * 8 * (r() - .5));
      g.globalAlpha = clamp(1.4 - t, 0, 1);
      g.fillStyle = cols[k % cols.length]; g.beginPath(); g.moveTo(-s, -s * .4); g.lineTo(s, -s * .7); g.lineTo(s * .4, s); g.closePath(); g.fill();
      g.restore();
    }
  }

  // ---------- UI pieces
  function header(r, t) {
    const x = 70, y = 300, w = 940, h = 110;
    rr(x, y, w, h, 18); g.fillStyle = '#231B2E'; g.fill();
    const step = r.level === objects.length - 1 ? 'THE ULTIMATE OBJECT' : `STEP ${r.level + 1} / ${objects.length}`;
    text(step, x + 30, y + 30, 26, '#FF5A6E');
    text(r.obj.name.toUpperCase(), x + 30, y + 74, 48, '#FFFFFF');
    text('BREAKS AT', x + w - 30, y + 30, 24, '#BFB6CC', 'right');
    text(fmt(r.obj.breaks_at) + ' KG', x + w - 30, y + 74, 48, '#FF5A6E', 'right');
    // animal chip
    g.font = `900 40px ${FONT}`; const cw = g.measureText(r.animal.name.toUpperCase()).width + 44;
    rr(x, y + h + 18, cw, 64, 14); g.fillStyle = '#FFFFFF'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#231B2E'; g.stroke();
    text(r.animal.name.toUpperCase(), x + 22, y + h + 51, 40, '#231B2E');
    if (r.animal.est) text('(EST.)', x + cw + 14, y + h + 51, 24, '#5A5066');
  }
  function gauge(r, t) {
    const x = 70, y = 1450, w = 620, h = 170;
    rr(x, y, w, h, 22); g.fillStyle = '#231B2E'; g.fill();
    const p = ease((t - 0.35) / 0.75);
    const shown = r.ok ? r.obj.breaks_at * p : r.animal.force * p;
    const lbl = r.ok && p >= 1 ? fmt(r.obj.breaks_at) + '+ KG' : fmt(shown) + ' KG';
    text(lbl, x + 34, y + 52, 64, r.ok && p >= 1 ? '#FFD84A' : '#FFFFFF');
    const bx = x + 34, by = y + 100, bw = w - 68, bh = 40;
    rr(bx, by, bw, bh, 20); g.fillStyle = '#B23A55'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#FFFFFF'; g.stroke();
    const max = r.obj.breaks_at * 1.6, frac = clamp(shown / max, 0, 1);
    rr(bx, by, Math.max(bh, bw * frac), bh, 20); g.fillStyle = r.ok && p >= 1 ? '#FFD84A' : '#F2EDF7'; g.fill();
    const mx = bx + bw * (1 / 1.6); g.fillStyle = '#FFFFFF'; g.fillRect(mx - 3, by - 14, 6, bh + 28);
    text(fmt(r.obj.breaks_at), mx, by + bh + 22, 20, '#BFB6CC', 'center');
  }
  function ladder(bestLevel, current) {
    const x = 860, top = 470, cell = Math.min(80, 760 / objects.length), w = 120;
    rr(x - 10, top - 10, w + 20, cell * objects.length + 20, 20); g.fillStyle = '#231B2E'; g.fill();
    for (let k = objects.length - 1; k >= 0; k--) {
      const yy = top + (objects.length - 1 - k) * cell;
      const done = k <= bestLevel, cur = k === current;
      rr(x, yy + 4, w, cell - 8, 12); g.fillStyle = done ? '#E5484D' : (cur ? '#3B2F4C' : '#2C2338'); g.fill();
      if (cur) { g.lineWidth = 4; g.strokeStyle = '#FFD84A'; g.stroke(); }
      g.font = `${cell * 0.48}px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText(objects[k].emoji || '📦', x + 10, yy + cell / 2);
      text(compact(objects[k].breaks_at), x + w - 10, yy + cell / 2, cell * 0.26, '#FFFFFF', 'right');
      if (k === bestLevel) { rr(x - 92, yy + cell / 2 - 18, 76, 36, 8); g.fillStyle = '#FFD84A'; g.fill(); text('BEST', x - 54, yy + cell / 2, 20, '#231B2E', 'center'); }
    }
  }
  const compact = n => n >= 1000 ? (n / 1000).toFixed(n % 1000 ? 1 : 0) + 'K' : '' + n;
  function banner(s, t, ok) {
    if (t < 1.05 || t > ROUND - 0.15) return;
    const k = ease((t - 1.05) / 0.2);
    g.save(); g.translate(560, 640); g.rotate(-0.06); g.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k);
    text(s, 0, 0, 78, ok ? '#FFD84A' : '#FF8A3D', 'center', 16);
    g.restore();
  }

  // ---------- frame
  function draw(t) {
    g.drawImage(bg, 0, 0);
    // pedestal
    const px = 470, py = 1180;
    g.fillStyle = '#8D949C'; rr(px - 70, py, 140, 200, 10); g.fill();
    g.fillStyle = '#6E757D'; rr(px - 120, py + 190, 240, 40, 12); g.fill();
    g.fillStyle = '#A9B0B8'; rr(px - 110, py - 18, 220, 34, 12); g.fill();

    if (t < INTRO) { intro(t); return; }
    const idx = Math.min(rounds.length - 1, Math.floor((t - INTRO) / ROUND));
    const r = rounds[idx]; const lt = t - r.t0;
    if (t >= INTRO + rounds.length * ROUND) { outro(t - INTRO - rounds.length * ROUND); return; }
    ladder(idx > 0 ? rounds[idx - 1].bestAfter : -1, r.level);
    header(r, lt);
    // object
    const crack = r.ok ? ease((lt - 0.95) / 0.1) : clamp((r.animal.force / r.obj.breaks_at) * ease((lt - 0.9) / 0.3) * 0.6, 0, 0.6);
    const gone = r.ok && lt > 1.05;
    if (!gone) drawObject(r.obj, px, py - 120, 230, crack);
    if (r.ok) debris(r.obj, px, py - 120, lt - 1.05, r.i * 13 + 5);
    // jaw: enter, open, chomp, hold, release
    const enter = ease(lt / 0.35);
    let open = 1 - ease((lt - 0.5) / 0.3);
    if (!r.ok) open = Math.max(open, 0.32 * (1 - ease((lt - 1.4) / 0.5)) + (lt > 1.9 ? 0 : 0));
    if (lt > ROUND - 0.6) open = ease((lt - (ROUND - 0.6)) / 0.3);
    const shake = (lt > 0.8 && lt < 1.3) ? Math.sin(lt * 90) * 8 : 0;
    const SC = 1.35, len = 520 * (r.animal.snout || 1) * SC;
    const jx = (px + 95 - len) - 600 * (1 - enter) + shake, jy = py - 105;
    drawJaw(r.animal, jx, jy, open, SC);
    gauge(r, lt);
    banner(r.label, lt, r.ok);
    if (S.title) S.title.split('\n').forEach((l, i) => text(l, 540, 120 + i * 66, i ? 50 : 56, i ? '#FFD84A' : '#FFFFFF', 'center', 12));
  }
  function intro(t) {
    const k = ease(t / 0.5);
    g.save(); g.globalAlpha = k;
    const lines = (S.title || 'WHICH ANIMAL CAN BREAK IT?').split('\n');
    lines.forEach((l, i) => text(l, 540, 520 + i * 110, i === 0 ? 92 : 80, i === 0 ? '#FFFFFF' : '#FFD84A', 'center', 18));
    if (S.subtitle) text(S.subtitle, 540, 520 + lines.length * 110 + 30, 44, '#231B2E', 'center');
    g.restore();
    drawObject(objects[objects.length - 1], 470, 1060, 260 * (0.8 + 0.2 * k), 0);
    text('??? KG', 540, 1560, 84, '#FFFFFF', 'center', 16);
  }
  function outro(t) {
    const last = rounds[rounds.length - 1];
    ladder(last.bestAfter, -1);
    const champ = rounds.filter(r => r.ok).slice(-1)[0];
    const k = ease(t / 0.4);
    g.save(); g.globalAlpha = k;
    text('WINNER', 470, 620, 70, '#FFD84A', 'center', 14);
    text(champ ? champ.animal.name.toUpperCase() : 'NOBODY', 470, 720, 96, '#FFFFFF', 'center', 18);
    if (champ) text(fmt(champ.animal.force) + ' KG BITE', 470, 820, 52, '#231B2E', 'center');
    g.restore();
    if (champ) drawJaw(champ.animal, 470 + 95 - 520 * (champ.animal.snout || 1) * 1.2, 1075, 0.35, 1.2);
    if (S.cta) text(S.cta, 540, 1650, 46, '#231B2E', 'center');
  }

  window.BITE = { duration, draw, events, rounds };
  draw(Number(new URLSearchParams(location.search).get('t') || 0));
})();
