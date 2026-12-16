// plan.json -> one HyperFrames composition (index.html). Pure: no files written here.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, measure, capCenter, maxDigitWidth, fontFaces } from './fonts.mjs';

export const ENGINE = path.join(ROOT, 'engine');
export const loadPack = (name) => JSON.parse(fs.readFileSync(path.join(ENGINE, 'packs', `${name}.json`), 'utf8'));
export const listPacks = () => fs.readdirSync(path.join(ENGINE, 'packs')).filter((f) => f.endsWith('.json')).map((f) => loadPack(f.slice(0, -5)));

export function timeFns(bpm, dur) {
  const secs = (v) => {
    if (v == null) return null;
    if (typeof v === 'number') return v;
    let total = 0;
    for (const term of String(v).replace(/\s+/g, '').match(/[+-]?[^+-]+/g) || []) {
      const sign = term[0] === '-' ? -1 : 1, body = term.replace(/^[+-]/, '');
      let val;
      if (body === 'end') val = dur;
      else if (body.endsWith('bar')) val = parseFloat(body) * 4 * 60 / bpm;
      else if (body.endsWith('b')) val = parseFloat(body) * 60 / bpm;
      else val = parseFloat(body);
      total += sign * (Number.isFinite(val) ? val : 0);
    }
    return Math.round(total * 1e4) / 1e4;
  };
  return { secs };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const chars = (s, cls = 'ch') => [...String(s)].map((c) => `<span class="${cls}">${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('');

export function compilePlan(plan, opts = {}) {
  opts = { ...opts };
  const assetBase = opts.assetBase ?? 'assets/';
  const mode = opts.mode || 'render';
  const pack = loadPack(plan.pack || 'discipline');
  const [W, H] = plan.size || [1080, 1920];
  const FPS = plan.fps || 30;
  const BPM = plan.bpm || pack.bpm || 120;
  let DUR = plan.dur || opts.dur || 15;
  if (typeof DUR === 'string') DUR = timeFns(BPM, 0).secs(DUR);
  DUR = Math.max(3, Math.min(60, +DUR || 15));
  const { secs } = timeFns(BPM, DUR);
  const P = pack.vars;
  const DISPLAY = P.display, DW = P.displayWeight || 400, DS = P.displayStyle || 'normal';
  const used = new Map(), jp = new Set();
  const use = (family, weight = 400, style = 'normal') => { if (!used.has(family)) used.set(family, new Set()); used.get(family).add(weight + '-' + style); };
  use(DISPLAY, DW, DS); use(P.ui, 300); use(P.mono, 400); use(P.mono, 700);

  let uid = 0;
  const items = [], hits = [], refs = {}, dom = { text: [], bg: [], hud: '' };
  const addHit = (t, o = {}) => {
    const d = pack.hit || {};
    hits.push({ t, shake: o.shake ?? d.shake ?? 18, rot: o.rot ?? d.rot ?? 0.8, decay: o.decay ?? d.decay ?? 0.28, flash: o.flash ?? d.flash ?? 0.25, rgb: o.rgb ?? d.rgb ?? 14, punch: o.punch ?? d.punch ?? 0.045, seed: 101 + hits.length * 17 });
  };
  const cc = capCenter(DISPLAY, DW, DS);

  const IC = {};
  IC.slam = (it) => {
    const id = 'i' + ++uid; if (it.ref) refs[it.ref] = id;
    const text = P.keepCase ? String(it.text) : String(it.text).toUpperCase(), track = it.track ?? P.slamTrack ?? 0;
    const w1 = measure(DISPLAY, DW, text, track, DS);
    let fs = it.size || P.slamSize || 330;
    const maxW = W * (it.maxW || 0.88);
    if (w1 * fs > maxW) fs = Math.floor(maxW / w1);
    const top = Math.round((it.y ?? 0.3) * H - cc * fs), acc = it.accent ? ' acc' : '', t = esc(text);
    dom.text.push(`<div class="it slam" id="${id}" style="top:${top}px;height:${fs}px;--fs:${fs}px;--track:${track}em">
  <div class="ln echo e2${acc}">${t}</div><div class="ln echo e1${acc}">${t}</div>
  <div class="ln ghost ga">${t}</div><div class="ln ghost gb">${t}</div>
  <div class="ln main${acc}">${t}</div></div>`);
    const t0 = secs(it.at), t1 = secs(it.until ?? t0 + 2 * 60 / BPM);
    items.push({ type: 'slam', id, t0, t1, exit: it.exit, from: it.from, drift: it.drift, split: it.split, pre: it.pre });
    if (it.hit !== false) addHit(t0, typeof it.hit === 'object' ? it.hit : {});
  };
  IC.rise = (it) => {
    const id = 'i' + ++uid; if (it.ref) refs[it.ref] = id;
    const words = String(it.text).split(/\s+/).filter(Boolean).map((w) => ({ acc: /^\*.*\*$/.test(w), t: P.keepCase ? w.replace(/^\*|\*$/g, '') : w.replace(/^\*|\*$/g, '').toUpperCase() }));
    const fam = it.font || DISPLAY, wgt = it.weight || (fam === DISPLAY ? DW : 800), sty = fam === DISPLAY ? DS : 'normal';
    use(fam, wgt, sty);
    const w1 = words.reduce((a, w) => a + measure(fam, wgt, w.t, 0, sty) + 0.2, 0);
    const maxW = W * (it.maxW || 0.88);
    let fs = it.size || P.riseSize || 220;
    if (w1 * fs > maxW) fs = Math.floor(maxW / w1);
    const top = Math.round((it.y ?? 0.5) * H - (capCenter(fam, wgt, sty) + 0.05) * fs);
    const body = words.map((w) => `<span class="wm"><span class="w${w.acc ? ' acc' : ''}">${esc(w.t)}</span></span>`).join('');
    dom.text.push(`<div class="it rise${it.outline ? ' outline' : ''}" id="${id}" style="top:${top}px;font-size:${fs}px;font-family:'${fam}';font-weight:${wgt};font-style:${sty}">${body}</div>`);
    items.push({ type: 'rise', id, t0: secs(it.at), t1: secs(it.until ?? 'end'), exit: it.exit, each: it.each, inDur: it.inDur, drift: it.drift });
    if (it.hit) addHit(secs(it.at) + (it.hitDelay ?? 0.12), it.hit === true ? {} : it.hit);
  };
  IC.cine = (it) => {
    const id = 'i' + ++uid, text = String(it.text).toUpperCase(), n = [...text].length;
    const fam = it.font || P.ui, wgt = it.weight || 300;
    use(fam, wgt);
    let fs = it.size || 110; const ls1 = it.ls ?? 0.42;
    const fit = (f) => (measure(fam, wgt, text) + ls1 * n) * f;
    while (fit(fs) > W * 0.84 && fs > 40) fs -= 2;
    const top = Math.round((it.y ?? 0.22) * H - capCenter(fam, wgt) * fs);
    dom.text.push(`<div class="it cine" id="${id}" style="top:${top}px">
  <div class="cine-t" style="font-family:'${fam}';font-weight:${wgt};font-size:${fs}px;letter-spacing:${ls1}em;padding-left:${ls1}em">${chars(text)}</div>
  ${it.line === false ? '' : '<div class="cine-line"></div>'}${it.sub ? `<div class="cine-sub">${esc(it.sub)}</div>` : ''}</div>`);
    items.push({ type: 'cine', id, t0: secs(it.at), t1: secs(it.until ?? 'end'), ls0: ls1 + (it.lsFrom ?? 0.32), ls1, exit: it.exit });
  };
  IC.counter = (it) => {
    const id = 'i' + ++uid, from = Math.round(+it.from || 0), to = Math.round(+it.to || 0), n = Math.max(String(from).length, String(to).length);
    const fs = it.size || 300, dw = maxDigitWidth(DISPLAY, DW, fs), top = Math.round((it.y ?? 0.26) * H - fs * 0.62);
    const digits = Array.from({ length: n }, () => `<span class="dg" style="width:${Math.ceil(dw)}px">0</span>`).join('');
    const ticks = Array.isArray(it.ticks) ? `<div class="ct-ticks">${it.ticks.map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : '';
    dom.text.push(`<div class="it counter" id="${id}" style="top:${top}px">
  ${it.label ? `<div class="ct-k">${esc(it.label)}</div>` : ''}<div class="ct-row"><span class="ct-n" style="font-size:${fs}px">${digits}</span>${it.unit ? `<span class="ct-u">${esc(it.unit)}</span>` : ''}</div>
  <div class="ct-bar"><i></i></div>${ticks}</div>`);
    const t0 = secs(it.at);
    items.push({ type: 'counter', id, t0, t1: secs(it.until ?? t0 + 2), from, to, digits: n, countDur: secs(it.countDur ?? 0.8), barTo: it.barTo });
    if (it.hit !== false) addHit(t0, typeof it.hit === 'object' ? it.hit : {});
  };
  IC.lockup = (it) => {
    const id = 'i' + ++uid, text = P.keepCase ? String(it.title) : String(it.title).toUpperCase(), track = it.track ?? 0.01;
    let fs = it.size || 240;
    const w1 = measure(DISPLAY, DW, text, track, DS);
    if (w1 * fs > W * 0.86) fs = Math.floor((W * 0.86) / w1);
    const top = Math.round((it.y ?? 0.42) * H - cc * fs);
    const word = (cls, inner) => `<div class="lk-word ${cls}" style="--fs:${fs}px;--track:${track}em">${inner}</div>`;
    const T = esc(text), specTop = Math.round(fs * 1.0 + 70), metaTop = specTop + 120;
    const spec = it.spec ? `<div class="lk-spec" style="top:${specTop}px">${chars(String(it.spec).toUpperCase())}</div>` : '';
    const rules = `<div class="lk-rule" style="top:${Math.round(-fs * 0.95)}px"></div><div class="lk-rule" style="top:${specTop - 34}px"></div>`;
    const meta = Array.isArray(it.meta) && it.meta.length ? `<div class="lk-meta" style="top:${metaTop}px">${it.meta.slice(0, 4).map((m) => `<span>${esc(String(m).toUpperCase())}</span>`).join('')}</div>` : '';
    const stacks = it.stack === false ? '' : word('lk-stack s0', T) + word('lk-stack s1', T) + word('lk-stack s2', T) + word('lk-stack s3', T);
    dom.text.push(`<div class="it lockup" id="${id}" style="top:${top}px;height:${fs}px;transform-origin:50% ${Math.round(fs / 2)}px">
  ${stacks}${word('lk-ghost ga', T)}${word('lk-ghost gb', T)}${word('lk-main', chars(text))}${rules}${spec}${meta}</div>`);
    const t0 = secs(it.at), each = it.stagger ?? 0.035, land = t0 + 0.14 + each * ([...text].length - 1);
    items.push({ type: 'lockup', id, t0, t1: secs(it.until ?? 'end'), fs, stagger: each, stackGap: it.stackGap });
    if (it.hit !== false) addHit(land, Object.assign({ shake: 22, flash: 0.35, rgb: 18, punch: 0.05 }, typeof it.hit === 'object' ? it.hit : {}));
  };
  IC.jp = (it) => {
    const id = 'i' + ++uid, fs = it.size || 44;
    use('Noto Sans JP', 700); [...String(it.text)].forEach((c) => jp.add(c));
    const h = !!it.horizontal, x = Math.round((it.x ?? 0.9) * W), y = Math.round((it.y ?? 0.3) * H);
    const pos = h ? `left:0;width:${W}px;text-align:center;top:${y}px` : `left:${x - fs / 2}px;top:${y}px`;
    dom.text.push(`<div class="it jp${h ? ' h' : ''}" id="${id}" style="${pos};font-size:${fs}px">${chars(it.text)}</div>`);
    items.push({ type: 'jp', id, t0: secs(it.at), t1: secs(it.until ?? 'end'), h, opacity: it.opacity });
  };
  IC.kicker = (it) => {
    const id = 'i' + ++uid, fs = it.size || 28, ls = it.ls ?? 0.4, wgt = it.weight || 400;
    use(P.mono, wgt);
    dom.text.push(`<div class="it kicker" id="${id}" style="top:${Math.round((it.y ?? 0.5) * H)}px;font-size:${fs}px;font-weight:${wgt};letter-spacing:${ls}em;padding-left:${ls}em">${chars(String(it.text).toUpperCase())}</div>`);
    items.push({ type: 'kicker', id, t0: secs(it.at), t1: secs(it.until ?? 'end'), each: it.each });
  };
  IC.hud = (it) => {
    dom.hud = `<div id="hud" class="it"><div class="c tl"></div><div class="c tr"></div><div class="c bl"></div><div class="c br"></div>
  <div class="rec"><i></i>REC</div><div class="tc">00:00:00:00</div><div class="bl">${esc(it.bl || '')}</div><div class="br">${esc(it.br || '')}</div></div>`;
    items.push({ type: 'hud', t0: secs(it.from ?? 0), t1: secs(it.until ?? 'end'), clock0: it.clock0 || 0 });
  };
  IC.bar = (it) => {
    const id = 'i' + ++uid, x0 = (it.x0 ?? 0.1) * W, x1 = (it.x1 ?? 0.9) * W, th = it.thick || 12;
    const org = it.from === 'center' ? '50%' : it.from === 'right' ? '100%' : '0';
    dom.text.push(`<div class="it bar" id="${id}" style="left:${Math.round(x0)}px;width:${Math.round(x1 - x0)}px;top:${Math.round((it.y ?? 0.5) * H - th / 2)}px;height:${th}px;${it.color ? `background:${esc(it.color)};` : ''}transform-origin:${org} 50%"></div>`);
    items.push({ type: 'bar', id, t0: secs(it.at), t1: secs(it.until ?? 'end'), dur: it.dur });
    if (it.hit) addHit(secs(it.at), it.hit === true ? {} : it.hit);
  };
  IC.dim = (it) => { if (refs[it.target]) items.push({ type: 'dim', target: refs[it.target], t0: secs(it.at), to: it.to, dur: it.dur }); };
  IC.bgword = (it) => {
    const id = 'i' + ++uid, text = String(it.text).toUpperCase(), fs = it.size || 520;
    dom.bg.push(`<div class="bgword" id="${id}" style="top:${Math.round((it.y ?? 0.5) * H - cc * fs)}px;font-size:${fs}px">${esc(text)}</div>`);
    items.push({ type: 'bgword', id, t0: secs(it.from ?? 0), t1: secs(it.until ?? 'end'), x0: it.x0 ?? 40, x1: (it.x0 ?? 40) - (it.travel ?? 420), opacity: it.opacity });
  };
  IC.letterbox = (it) => items.push({ type: 'letterbox', keys: (it.keys || []).map((k) => [secs(k[0]), k[1], k[2]]) });
  IC.leak = (it) => items.push({ type: 'leak', t0: secs(it.from ?? 0), t1: secs(it.until ?? 'end'), amount: it.amount, colors: it.colors });
  IC.fade = (it) => items.push({ type: 'fade', t0: secs(it.at), dur: secs(it.dur ?? 0.8), from: it.from, to: it.to, ease: it.ease });
  IC.strobe = (it) => items.push({ type: 'strobe', target: it.target === 'plate' ? 'platewrap' : 'textlayer', t0: secs(it.from), t1: secs(it.until), rate: secs(it.rate ?? '0.25b'), low: it.low });
  IC.push = (it) => items.push({ type: 'push', t0: secs(it.from ?? 0), t1: secs(it.until ?? 'end'), amount: it.amount ?? 0.05, ease: it.ease, hold: it.hold });
  IC.handheld = (it) => items.push({ type: 'handheld', t0: secs(it.from ?? 0), t1: secs(it.until ?? 'end'), amp: it.amp, rot: it.rot, freq: it.freq });
  IC.hit = (it) => [].concat(it.at).forEach((a) => addHit(secs(a), it));

  for (const it of plan.layers || []) if (IC[it.type]) IC[it.type](it);

  /* background */
  let bg = '';
  const B = plan.template || plan.plate ? Object.assign({}, plan.background || {}) : Object.assign({}, pack.background || {}, plan.background || {});
  if (plan.template && !plan.plate) plan = { ...plan, plate: { template: plan.template } };
  if (plan.plate) {
    const grade = plan.plate.grade || pack.grade || '';
    if (!opts.plateUrl && plan.plate.template) opts = { ...opts, plateUrl: mode === 'preview' ? `${assetBase}plates/${plan.plate.template}-540.mp4` : `${assetBase}plate.mp4` };
    bg += `<div id="platewrap" data-filter="${esc(grade)}" style="filter:${esc(grade)}">
    <video id="plate" class="clip" src="${esc(opts.plateUrl || assetBase + 'plate.mp4')}" data-start="0" data-duration="${DUR}" data-track-index="0" ${plan.plate.audio === false ? 'muted' : 'data-has-audio="true"'} playsinline preload="auto"></video></div>`;
  }
  if (B.type === 'atmos' || B.type === 'paper') {
    let inner = '';
    if (B.type === 'atmos') {
      const rc = B.rayColor || '255,236,226';
      const rs = B.rays || [[6, 0.09], [13, 0.05], [21, 0.11], [30, 0.04], [38, 0.08], [47, 0.05], [55, 0.07]];
      let stops = 'transparent 0deg', prev = 0;
      for (const [a, o] of rs) { stops += `, transparent ${a - 3}deg, rgba(${rc},${o}) ${a}deg, transparent ${a + 3.5}deg`; prev = a; }
      stops += `, transparent ${prev + 4}deg 360deg`;
      const fc = B.fog || ['120,20,24', '40,20,60', '90,30,10'];
      inner = `<div class="bgbase" style="background:${B.base || 'radial-gradient(ellipse 130% 75% at 50% 0%, #1d0b0d 0%, #080506 55%, #000 100%)'}"></div>
    <div class="rays" style="background:conic-gradient(from 151deg at 50% 0%, ${stops});-webkit-mask-image:linear-gradient(to bottom, #000 0%, rgba(0,0,0,.6) 45%, transparent 85%)"></div>
    <div class="fog">${fc.map((c) => `<i style="background:radial-gradient(circle, rgba(${c},.32) 0%, rgba(${c},.12) 35%, rgba(${c},0) 65%)"></i>`).join('')}</div>`;
    } else {
      inner = `<div class="bgbase" style="background:${B.base || 'radial-gradient(ellipse 120% 80% at 50% 30%, #fbfaf7 0%, #efece6 70%, #e6e2da 100%)'}"></div>`;
      if (B.grid) inner += `<div class="bgbase" style="opacity:${B.grid};background-image:linear-gradient(rgba(0,0,0,.08) 1px, transparent 1px),linear-gradient(90deg, rgba(0,0,0,.08) 1px, transparent 1px);background-size:90px 90px"></div>`;
    }
    inner += `<canvas id="dust" width="${W / 2}" height="${H / 2}"></canvas>`;
    items.unshift({ type: 'atmos', rayTurn: B.rayTurn ?? 4, dust: B.dust ?? (B.type === 'paper' ? 0 : 140), dustColor: B.dustColor, rain: B.rain, seed: B.seed });
    bg += `<div id="bglayer">${inner}${dom.bg.join('\n')}</div>`;
  } else if (dom.bg.length) bg += `<div id="bglayer">${dom.bg.join('\n')}</div>`;

  let media = '';
  if (opts.audioUrl) media += `<audio id="music" class="clip" src="${esc(opts.audioUrl)}" data-start="0" data-duration="${DUR}" data-track-index="2" data-volume="1"${mode === 'preview' ? ' preload="auto"' : ''}></audio>`;

  const faces = fontFaces(used, jp, assetBase);
  const vars = Object.entries(Object.assign({}, P.css || {}, plan.css || {})).map(([k, v]) => `--${k}:${v};`).join('');
  const rootVars = `--W:${W}px;--H:${H}px;--display:'${DISPLAY}';--display-w:${DW};--display-s:${DS};--ui:'${P.ui}';--mono:'${P.mono}';--jp:'Noto Sans JP';${vars}`;
  const data = { id: 'main', W, H, fps: FPS, dur: DUR, items, hits, preview: mode === 'preview' };

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=${W}, height=${H}" />
<link rel="stylesheet" href="${assetBase}core.css" />
<style>
${faces.css}
:root{${rootVars}}
${pack.extraCss || ''}
</style>
<script src="${assetBase}gsap.min.js"></script>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${DUR}" data-width="${W}" data-height="${H}" data-fps="${FPS}">
  <div id="cam"><div id="zoom">
    ${bg}
    <div id="textlayer">
${dom.text.join('\n')}
    </div>
  </div></div>
  <div id="leak"><i></i><i></i><i></i></div>
  <div id="vignette"></div>
  <canvas id="grain" width="${W / 2}" height="${H / 2}"></canvas>
  <div id="flash"></div>
  <div id="lb-top" class="lb"></div><div id="lb-bot" class="lb"></div>
  ${dom.hud}
  <div id="fade"></div>
  ${media}
  <svg width="0" height="0" style="position:absolute">
    <filter id="rgbsplit" x="-3%" y="-3%" width="106%" height="106%" color-interpolation-filters="sRGB">
      <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>
      <feOffset in="r" id="rgb-r" dx="0" dy="0" result="ro"/>
      <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g"/>
      <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b"/>
      <feOffset in="b" id="rgb-b" dx="0" dy="0" result="bo"/>
      <feBlend in="ro" in2="g" mode="screen" result="rg"/>
      <feBlend in="rg" in2="bo" mode="screen"/>
    </filter>
  </svg>
</div>
<script>window.__CR=${JSON.stringify(data).replace(/</g, '\\u003c')};</script>
<script src="${assetBase}cr.js"></script>
${mode === 'preview' ? `<script src="${assetBase}player.js"></script>` : ''}
</body>
</html>`;
  return { html, dur: DUR, fps: FPS, bpm: BPM, fonts: faces.files, items: items.length, hits: hits.length };
}
