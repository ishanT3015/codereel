/* CodeReel runtime: builds one deterministic, seekable GSAP timeline from window.__CR
   (written by bin/make.mjs). Every per-frame effect is a pure function of the frame
   number, so any frame renders the same in any order. */
(function () {
  'use strict';
  var C = window.__CR;
  var W = C.W, H = C.H, FPS = C.fps, DUR = C.dur;
  var $ = function (id) { return document.getElementById(id); };
  var qa = function (el, s) { return Array.prototype.slice.call(el.querySelectorAll(s)); };
  var tl = gsap.timeline({ paused: true });
  tl.to({}, { duration: DUR }, 0);

  /* ---------- deterministic noise ---------- */
  function hash(i, seed) {
    var x = Math.imul(i | 0, 374761393) ^ Math.imul((seed | 0) + 1, 668265263);
    x = Math.imul(x ^ (x >>> 13), 1274126177);
    x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
  }
  function vnoise(x, seed) {
    var i = Math.floor(x), f = x - i, a = hash(i, seed), b = hash(i + 1, seed), u = f * f * (3 - 2 * f);
    return (a + (b - a) * u) * 2 - 1;
  }
  function easeFn(name, u) {
    u = Math.max(0, Math.min(1, u));
    if (name === 'in') return u * u * u;
    if (name === 'out') return 1 - Math.pow(1 - u, 3);
    if (name === 'inOut') return u * u * (3 - 2 * u);
    if (name === 'expoOut') return u >= 1 ? 1 : 1 - Math.pow(2, -10 * u);
    return u;
  }

  var dust = null;
  var hits = (C.hits || []).slice().sort(function (a, b) { return a.t - b.t; });
  var strobes = [], counters = [], pushes = [], handhelds = [], clocks = [], recs = [], scrambles = [];

  function showRange(el, t0, t1, pre) {
    tl.set(el, { autoAlpha: 0 }, 0);
    tl.set(el, { autoAlpha: 1 }, Math.max(0.0001, t0 - (pre || 0)));
    if (t1 < DUR - 1e-4) tl.set(el, { autoAlpha: 0 }, t1);
  }

  var B = {};

  B.slam = function (it) {
    var el = $(it.id), main = el.querySelector('.main'), ga = el.querySelector('.ga'), gb = el.querySelector('.gb');
    var e1 = el.querySelector('.e1'), e2 = el.querySelector('.e2');
    var t0 = it.t0, t1 = it.t1, pre = it.pre == null ? 0.12 : it.pre, split = it.split == null ? 34 : it.split;
    showRange(el, t0, t1, pre);
    var ts = Math.max(0.0001, t0 - pre);
    tl.set(main, { scale: it.from || 2.3, opacity: 0, filter: 'blur(16px)' }, ts);
    tl.to(main, { scale: 1, opacity: 1, filter: 'blur(0px)', duration: pre, ease: 'power2.in' }, ts);
    tl.to(main, { scale: 1 + (it.drift == null ? 0.05 : it.drift), duration: Math.max(0.02, t1 - t0), ease: 'none' }, t0);
    tl.set(ga, { x: -split, opacity: 0 }, t0);
    tl.set(gb, { x: split, opacity: 0 }, t0);
    tl.to(ga, { x: -3, opacity: 0.85, duration: 0.3, ease: 'expo.out' }, t0);
    tl.to(gb, { x: 3, opacity: 0.85, duration: 0.3, ease: 'expo.out' }, t0);
    tl.to([ga, gb], { opacity: 0.3, duration: 0.5, ease: 'power1.out' }, t0 + 0.3);
    tl.set(e1, { scale: 1, opacity: 0.8 }, t0);
    tl.to(e1, { scale: 1.22, opacity: 0, duration: 0.42, ease: 'expo.out' }, t0);
    tl.set(e2, { scale: 1, opacity: 0.5 }, t0 + 0.05);
    tl.to(e2, { scale: 1.48, opacity: 0, duration: 0.6, ease: 'expo.out' }, t0 + 0.05);
    if (it.exit === 'whip') {
      tl.to(el, { y: -150, filter: 'blur(16px)', opacity: 0, duration: 0.1, ease: 'power2.in' }, t1 - 0.1);
    }
  };

  B.cine = function (it) {
    var el = $(it.id), t = el.querySelector('.cine-t'), chars = qa(t, '.ch'), line = el.querySelector('.cine-line'), sub = el.querySelector('.cine-sub');
    var t0 = it.t0, t1 = it.t1;
    showRange(el, t0, t1, 0);
    tl.set(chars, { opacity: 0, filter: 'blur(14px)', y: 26 }, t0);
    tl.to(chars, { opacity: 1, filter: 'blur(0px)', y: 0, duration: 0.8, ease: 'power3.out', stagger: { each: 0.06, from: 'center' } }, t0);
    tl.set(t, { letterSpacing: it.ls0 + 'em', paddingLeft: it.ls0 + 'em' }, t0);
    tl.to(t, { letterSpacing: it.ls1 + 'em', paddingLeft: it.ls1 + 'em', duration: Math.max(0.1, t1 - t0), ease: 'power2.out' }, t0);
    if (line) { tl.set(line, { scaleX: 0 }, t0); tl.to(line, { scaleX: 1, duration: 1.0, ease: 'expo.out' }, t0 + 0.35); }
    if (sub) { tl.set(sub, { opacity: 0, y: 12 }, t0); tl.to(sub, { opacity: 0.85, y: 0, duration: 0.7, ease: 'power2.out' }, t0 + 0.55); }
    if (it.exit === 'blur') {
      tl.to(chars, { opacity: 0, filter: 'blur(12px)', duration: 0.18, ease: 'power1.in', stagger: { each: 0.02, from: 'edges' } }, t1 - 0.3);
      if (sub) tl.to(sub, { opacity: 0, duration: 0.15 }, t1 - 0.25);
      if (line) tl.to(line, { scaleX: 0, duration: 0.2, ease: 'power2.in' }, t1 - 0.25);
    }
  };

  B.counter = function (it) {
    var el = $(it.id), row = el.querySelector('.ct-row'), bar = el.querySelector('.ct-bar i'), k = el.querySelector('.ct-k'), ticks = el.querySelector('.ct-ticks');
    var t0 = it.t0, t1 = it.t1;
    showRange(el, t0, t1, 0.1);
    tl.set(row, { scale: 1.7, opacity: 0, filter: 'blur(14px)' }, t0 - 0.1);
    tl.to(row, { scale: 1, opacity: 1, filter: 'blur(0px)', duration: 0.1, ease: 'power2.in' }, t0 - 0.1);
    tl.to(row, { scale: 1.04, duration: Math.max(0.1, t1 - t0), ease: 'none' }, t0);
    if (k) { tl.set(k, { opacity: 0, y: -10 }, t0); tl.to(k, { opacity: 0.9, y: 0, duration: 0.35, ease: 'power2.out' }, t0 + 0.05); }
    if (bar) { tl.set(bar, { scaleX: 0 }, t0); tl.to(bar, { scaleX: it.barTo || 0.86, duration: it.countDur, ease: 'expo.out' }, t0); }
    if (ticks) { tl.set(ticks, { opacity: 0 }, t0); tl.to(ticks, { opacity: 0.55, duration: 0.3 }, t0 + 0.15); }
    counters.push({ digits: qa(el, '.dg'), from: it.from, to: it.to, t0: t0, dur: it.countDur, n: it.digits });
  };

  B.lockup = function (it) {
    var el = $(it.id), chars = qa(el, '.lk-main .ch'), ga = el.querySelector('.lk-ghost.ga'), gb = el.querySelector('.lk-ghost.gb');
    var st = qa(el, '.lk-stack'), spec = qa(el, '.lk-spec .ch'), rules = qa(el, '.lk-rule'), meta = el.querySelector('.lk-meta');
    var t0 = it.t0, t1 = it.t1, each = it.stagger == null ? 0.035 : it.stagger, land = t0 + 0.14 + each * (chars.length - 1);
    showRange(el, t0, t1, 0);
    tl.set(chars, { opacity: 0, scale: 1.9, filter: 'blur(14px)' }, t0);
    tl.to(chars, { opacity: 1, scale: 1, filter: 'blur(0px)', duration: 0.14, ease: 'power2.in', stagger: each }, t0);
    tl.set([ga, gb], { opacity: 0 }, t0);
    tl.set(ga, { x: -30 }, land); tl.set(gb, { x: 30 }, land);
    tl.to(ga, { x: -3, opacity: 0.8, duration: 0.35, ease: 'expo.out' }, land);
    tl.to(gb, { x: 3, opacity: 0.8, duration: 0.35, ease: 'expo.out' }, land);
    tl.to([ga, gb], { opacity: 0.3, duration: 0.6 }, land + 0.35);
    var fs = it.fs, dy = [-1.84, -0.92, 0.92, 1.84], op = [0.22, 0.5, 0.5, 0.22];
    st.forEach(function (s, i) {
      tl.set(s, { y: 0, opacity: 0 }, t0);
      tl.to(s, { y: dy[i] * fs * (it.stackGap || 0.98), opacity: op[i], duration: 0.7, ease: 'expo.out' }, land + 0.05 + Math.abs(i - 1.5) * 0.04);
    });
    rules.forEach(function (r, i) { tl.set(r, { scaleX: 0 }, t0); tl.to(r, { scaleX: 1, duration: 0.9, ease: 'expo.out' }, land + 0.25 + i * 0.08); });
    if (spec.length) {
      tl.set(spec, { opacity: 0 }, t0);
      tl.to(spec, { opacity: 1, duration: 0.01, stagger: 0.022 }, land + 0.35);
      scrambles.push({ chars: spec, t0: land + 0.35, each: 0.022, settle: 0.1, seed: 5 });
    }
    if (meta) { tl.set(meta, { opacity: 0, y: 10 }, t0); tl.to(meta, { opacity: 0.85, y: 0, duration: 0.6, ease: 'power2.out' }, land + 0.8); }
    tl.set(el, { scale: 1 }, t0);
    tl.to(el, { scale: 1.035, duration: Math.max(0.1, t1 - t0), ease: 'none' }, t0);
  };

  B.jp = function (it) {
    var el = $(it.id), chars = qa(el, '.ch');
    showRange(el, it.t0, it.t1, 0);
    tl.set(chars, { opacity: 0, filter: 'blur(10px)', y: it.h ? 0 : -14, x: it.h ? -10 : 0 }, it.t0);
    tl.to(chars, { opacity: it.opacity || 0.9, filter: 'blur(0px)', y: 0, x: 0, duration: 0.5, ease: 'power2.out', stagger: 0.07 }, it.t0);
  };

  B.kicker = function (it) {
    var el = $(it.id), chars = qa(el, '.ch');
    showRange(el, it.t0, it.t1, 0);
    tl.set(chars, { opacity: 0 }, it.t0);
    tl.to(chars, { opacity: 1, duration: 0.01, stagger: it.each || 0.03 }, it.t0);
    scrambles.push({ chars: chars, t0: it.t0, each: it.each || 0.03, settle: 0.12, seed: 9 });
  };

  B.hud = function (it) {
    var el = $('hud');
    showRange(el, it.t0, it.t1, 0);
    var cs = qa(el, '.c');
    tl.set(cs, { scale: 1.25, opacity: 0 }, it.t0);
    tl.to(cs, { scale: 1, opacity: 1, duration: 0.5, ease: 'expo.out', stagger: 0.04 }, it.t0);
    clocks.push({ el: el.querySelector('.tc'), t0: it.clock0 || 0 });
    recs.push({ el: el.querySelector('.rec i'), t0: it.t0 });
  };

  B.letterbox = function (it) {
    var bars = [$('lb-top'), $('lb-bot')], k = it.keys;
    tl.set(bars, { height: k[0][1] * H }, 0);
    for (var i = 1; i < k.length; i++) {
      var tp = k[i - 1][0], tk = k[i][0], e = k[i][2] || 'power2.inOut';
      if (e === 'step' || tk - tp < 1e-3) tl.set(bars, { height: k[i][1] * H }, tk);
      else tl.to(bars, { height: k[i][1] * H, duration: tk - tp, ease: e }, tp);
    }
  };

  B.leak = function (it) {
    var el = $('leak'), blobs = qa(el, 'i'), t0 = it.t0, t1 = it.t1, d = Math.max(0.5, t1 - t0);
    var cols = it.colors || ['#ff2bd6', '#19d9ff', '#ff7a2a'];
    blobs.forEach(function (b, i) { b.style.background = 'radial-gradient(circle, ' + cols[i % cols.length] + ' 0%, rgba(0,0,0,0) 62%)'; });
    tl.set(el, { opacity: 0 }, Math.max(0.0001, t0));
    tl.to(el, { opacity: it.amount || 0.3, duration: Math.min(0.8, d / 3), ease: 'power1.out' }, t0);
    blobs.forEach(function (b, i) {
      tl.set(b, { x: [-500, 300, -100][i % 3], y: [-300, 500, 1100][i % 3], scale: 0.8 }, t0);
      tl.to(b, { x: [400, -350, 250][i % 3], y: [200, 0, 700][i % 3], scale: 1.2, duration: d, ease: 'sine.inOut' }, t0);
    });
    if (t1 < DUR - 1e-3) tl.to(el, { opacity: 0, duration: Math.min(0.6, d / 3) }, t1 - Math.min(0.6, d / 3));
  };

  B.fade = function (it) {
    var el = $('fade');
    tl.set(el, { opacity: it.from == null ? 0 : it.from }, Math.max(0.0001, it.t0));
    tl.to(el, { opacity: it.to == null ? 1 : it.to, duration: it.dur, ease: it.ease || 'power1.in' }, it.t0);
  };

  B.rise = function (it) {
    var el = $(it.id), ws = qa(el, '.w');
    showRange(el, it.t0, it.t1, 0);
    tl.set(ws, { yPercent: 112 }, it.t0);
    tl.to(ws, { yPercent: 0, duration: it.inDur || 0.55, ease: 'expo.out', stagger: it.each == null ? 0.07 : it.each }, it.t0);
    if (it.drift) { tl.set(el, { scale: 1 }, it.t0); tl.to(el, { scale: 1 + it.drift, duration: Math.max(0.1, it.t1 - it.t0), ease: 'none' }, it.t0); }
    if (it.exit === 'rise') tl.to(ws, { yPercent: -112, duration: 0.32, ease: 'power3.in', stagger: 0.035 }, it.t1 - 0.32 - 0.035 * (ws.length - 1));
    if (it.exit === 'drop') tl.to(ws, { yPercent: 112, duration: 0.3, ease: 'power3.in', stagger: 0.03 }, it.t1 - 0.3 - 0.03 * (ws.length - 1));
  };

  B.bar = function (it) {
    var el = $(it.id);
    showRange(el, it.t0, it.t1, 0);
    tl.set(el, { scaleX: 0 }, it.t0);
    tl.to(el, { scaleX: 1, duration: it.dur || 0.28, ease: 'expo.out' }, it.t0);
  };

  B.dim = function (it) {
    var el = $(it.target);
    if (!el) return;
    var parts = qa(el, '.w, .main, .lk-main, .cine-t');
    tl.to(parts.length ? parts : el, { opacity: it.to == null ? 0.3 : it.to, duration: it.dur || 0.2, ease: 'power1.out' }, it.t0);
  };

  B.bgword = function (it) {
    var el = $(it.id);
    tl.set(el, { opacity: 0, x: it.x0 }, 0);
    tl.to(el, { opacity: it.opacity || 0.08, duration: 0.8, ease: 'power1.out' }, it.t0);
    tl.to(el, { x: it.x1, duration: Math.max(0.1, it.t1 - it.t0), ease: 'none' }, it.t0);
    tl.to(el, { opacity: 0, duration: 0.5 }, Math.max(it.t0, it.t1 - 0.5));
  };

  B.atmos = function (it) {
    var rays = document.querySelector('#bglayer .rays'), fog = qa(document, '#bglayer .fog i');
    if (rays) { tl.set(rays, { rotation: -it.rayTurn }, 0); tl.to(rays, { rotation: it.rayTurn, duration: DUR, ease: 'sine.inOut' }, 0); }
    fog.forEach(function (b, i) {
      tl.set(b, { x: [-300, 400, -100][i % 3], y: [-200, 600, 1200][i % 3] }, 0);
      tl.to(b, { x: [300, -250, 200][i % 3], y: [100, 300, 900][i % 3], duration: DUR, ease: 'sine.inOut' }, 0);
    });
    if (it.dust || it.rain) dust = { n: it.rain ? (it.rain === true ? 220 : it.rain) : it.dust, rain: !!it.rain, seed: it.seed || 3, color: it.dustColor || '255,255,255' };
  };

  B.strobe = function (it) { strobes.push({ el: $(it.target || 'textlayer'), t0: it.t0, t1: it.t1, rate: it.rate, low: it.low == null ? 0 : it.low }); };
  B.push = function (it) { pushes.push({ t0: it.t0, t1: it.t1, amount: it.amount, ease: it.ease || 'in', hold: !!it.hold }); };
  B.handheld = function (it) { handhelds.push({ t0: it.t0, t1: it.t1, amp: it.amp || 4, rot: it.rot || 0.2, freq: it.freq || 1.3 }); };

  C.items.forEach(function (it) { if (B[it.type]) B[it.type](it); });

  /* ---------- per-frame engine ---------- */
  var cam = $('cam'), zoom = $('zoom'), plate = $('platewrap'), flash = $('flash');
  var rgbR = $('rgb-r'), rgbB = $('rgb-b'), baseFilter = plate ? (plate.getAttribute('data-filter') || '') : '';
  var grain = $('grain'), gctx = grain ? grain.getContext('2d') : null, tiles = [];
  if (gctx) {
    for (var k = 0; k < 8; k++) {
      var im = gctx.createImageData(grain.width, grain.height), s = 1234 + k * 7919;
      for (var p = 0; p < im.data.length; p += 4) {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        var v = 128 + (((s >>> 24) - 128) * 0.9);
        im.data[p] = im.data[p + 1] = im.data[p + 2] = v; im.data[p + 3] = 255;
      }
      tiles.push(im);
    }
  }
  var dcan = $('dust'), dctx = dcan ? dcan.getContext('2d') : null;
  var GLYPHS = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789#$%&*+=/<>';
  scrambles.forEach(function (sc) { sc.chars.forEach(function (c) { c.__final = c.textContent; }); });
  var lastFrame = -1;

  function update() {
    var t = tl.time(), f = Math.round(t * FPS), tq = f / FPS;
    var sx = 0, sy = 0, sr = 0, fl = 0, rgb = 0, pu = 0;
    for (var i = 0; i < hits.length; i++) {
      var h = hits[i];
      if (tq < h.t - 1e-6) break;
      var dt = tq - h.t, dec = h.decay || 0.3;
      if (h.shake) {
        var a = h.shake * Math.exp(-dt / dec);
        if (a > 0.05) {
          sx += a * (hash(f, h.seed) * 2 - 1);
          sy += a * (hash(f, h.seed + 7) * 2 - 1);
          sr += (h.rot || 0) * Math.exp(-dt / dec) * (hash(f, h.seed + 13) * 2 - 1);
        }
      }
      if (h.flash) fl += h.flash * (dt < 0.5 / FPS ? 1 : Math.exp(-(dt - 1 / FPS) / (h.flashDecay || 0.06)));
      if (h.rgb) rgb += h.rgb * Math.exp(-dt / 0.11);
      if (h.punch) pu += h.punch * Math.exp(-dt / (h.punchDecay || 0.16));
    }
    for (i = 0; i < handhelds.length; i++) {
      var hh = handhelds[i];
      if (tq >= hh.t0 && tq < hh.t1) {
        sx += hh.amp * vnoise(tq * hh.freq, 11); sy += hh.amp * vnoise(tq * hh.freq, 23); sr += hh.rot * vnoise(tq * hh.freq * 0.8, 37);
      }
    }
    var ps = 1;
    for (i = 0; i < pushes.length; i++) {
      var pp = pushes[i];
      if (tq >= pp.t0 && (tq < pp.t1 || pp.hold)) ps *= 1 + pp.amount * easeFn(pp.ease, (tq - pp.t0) / (pp.t1 - pp.t0));
    }
    if (cam) cam.style.transform = 'translate3d(' + sx.toFixed(2) + 'px,' + sy.toFixed(2) + 'px,0) rotate(' + sr.toFixed(3) + 'deg)';
    if (zoom) zoom.style.transform = 'scale(' + (ps * (1 + pu)).toFixed(4) + ')';
    if (flash) flash.style.opacity = Math.min(1, fl).toFixed(3);
    if (plate) {
      if (rgb > 0.6 && rgbR) {
        rgbR.setAttribute('dx', (-rgb).toFixed(2)); rgbB.setAttribute('dx', rgb.toFixed(2));
        plate.style.filter = 'url(#rgbsplit) ' + baseFilter;
      } else plate.style.filter = baseFilter;
    }
    var sm = new Map();
    for (i = 0; i < strobes.length; i++) {
      var sb = strobes[i], o = 1;
      if (tq >= sb.t0 && tq < sb.t1) o = Math.floor((tq - sb.t0) / sb.rate + 1e-6) % 2 === 0 ? 1 : sb.low;
      sm.set(sb.el, (sm.has(sb.el) ? sm.get(sb.el) : 1) * o);
    }
    sm.forEach(function (o, el) { el.style.opacity = o; });
    for (i = 0; i < counters.length; i++) {
      var c = counters[i], u = Math.max(0, Math.min(1, (tq - c.t0) / c.dur));
      var val = Math.round(c.from + (c.to - c.from) * easeFn('expoOut', u)), str = String(val);
      while (str.length < c.n) str = ' ' + str;
      for (var d = 0; d < c.digits.length; d++) c.digits[d].textContent = str[d] === ' ' ? '' : str[d];
    }
    for (i = 0; i < scrambles.length; i++) {
      var sc = scrambles[i];
      for (var j = 0; j < sc.chars.length; j++) {
        var ch = sc.chars[j], tin = sc.t0 + j * sc.each, fin = ch.__final;
        if (fin === ' ' || fin === '·' || fin === ' ') continue;
        if (tq >= tin && tq < tin + sc.settle) ch.textContent = GLYPHS[Math.floor(hash(f * 31 + j, sc.seed) * GLYPHS.length)];
        else ch.textContent = fin;
      }
    }
    for (i = 0; i < clocks.length; i++) {
      var ff = Math.max(0, f + Math.round(clocks[i].t0 * FPS)), ss = Math.floor(ff / FPS);
      var pad = function (n) { return (n < 10 ? '0' : '') + n; };
      clocks[i].el.textContent = pad(Math.floor(ss / 3600)) + ':' + pad(Math.floor(ss / 60) % 60) + ':' + pad(ss % 60) + ':' + pad(ff % FPS);
    }
    for (i = 0; i < recs.length; i++) recs[i].el.style.opacity = Math.floor(Math.max(0, tq - recs[i].t0) * 2) % 2 === 0 ? 1 : 0.15;
    if (dust && dctx) {
      dctx.clearRect(0, 0, dcan.width, dcan.height);
      var dw = dcan.width, dh = dcan.height;
      if (dust.rain) {
        dctx.strokeStyle = 'rgb(' + dust.color + ')'; dctx.lineWidth = 1;
        for (var q2 = 0; q2 < dust.n; q2++) {
          var a1 = hash(q2, dust.seed), a2 = hash(q2, dust.seed + 1), a3 = hash(q2, dust.seed + 2);
          var sp = 900 + a3 * 900, len = 18 + a3 * 40, ry = ((a2 * (dh + 200) + sp * tq * 0.5) % (dh + 200)) - 100, rx = a1 * dw + ry * 0.08;
          dctx.globalAlpha = 0.08 + a3 * 0.22;
          dctx.beginPath(); dctx.moveTo(rx, ry); dctx.lineTo(rx + len * 0.08, ry + len); dctx.stroke();
        }
        dctx.globalAlpha = 1;
      } else
      for (var q = 0; q < dust.n; q++) {
        var r1 = hash(q, dust.seed), r2 = hash(q, dust.seed + 1), r3 = hash(q, dust.seed + 2), r4 = hash(q, dust.seed + 3);
        var big = q % 9 === 0, vy = (big ? 6 : 10) + r3 * (big ? 10 : 34);
        var yy = ((r2 * dh - vy * tq) % dh + dh) % dh, xx = r1 * dw + Math.sin(tq * (0.3 + r4) + q) * (8 + r3 * 14);
        var tw = 0.5 + 0.5 * Math.sin(tq * (1.5 + r4 * 3) + q * 1.7);
        var rad = big ? 3 + r4 * 6 : 0.6 + r4 * 1.4;
        dctx.globalAlpha = (big ? 0.07 : 0.25 + 0.5 * tw) * (0.4 + r3 * 0.6);
        dctx.fillStyle = 'rgb(' + dust.color + ')';
        dctx.beginPath(); dctx.arc(xx, yy, rad, 0, 6.2832); dctx.fill();
      }
      dctx.globalAlpha = 1;
    }
    if (gctx && f !== lastFrame) { gctx.putImageData(tiles[((f % 8) + 8) % 8], 0, 0); lastFrame = f; }
  }

  tl.eventCallback('onUpdate', update);
  window.__timelines = window.__timelines || {};
  window.__timelines[C.id || 'main'] = tl;
  update();
})();
