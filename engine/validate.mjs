// Clean up a plan (from the AI director or a user) so it always compiles.
import { SOUND_NAMES, BED_NAMES } from './audio/sounds.mjs';
import { listPacks } from './compile.mjs';

const TYPES = new Set(['slam', 'rise', 'cine', 'counter', 'lockup', 'kicker', 'jp', 'bar', 'dim', 'bgword', 'hud', 'hit', 'push', 'handheld', 'strobe', 'letterbox', 'leak', 'fade']);
const MUSIC = new Set(['tension', 'phonk', 'cinematic', 'darkDrone', 'lofi', 'upbeat']);
const clip = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, n);
const num = (v, lo, hi, d) => { const x = Number(v); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; };
const time = (v) => (typeof v === 'number' ? v : /^[0-9.\sbarend+\-]+$/.test(String(v ?? '')) ? String(v) : undefined);

export function validatePlan(input, { allowPlate = false } = {}) {
  const p = typeof input === 'string' ? JSON.parse(input) : JSON.parse(JSON.stringify(input || {}));
  const packs = listPacks().map((x) => x.name);
  const out = {
    id: clip(p.id || 'reel', 40).replace(/[^a-z0-9-]/gi, '-').toLowerCase() || 'reel',
    title: clip(p.title || '', 60),
    prompt: clip(p.prompt || '', 600),
    pack: packs.includes(p.pack) ? p.pack : 'discipline',
    size: [1080, 1920], fps: 30,
    bpm: num(p.bpm, 60, 170, 112),
    dur: typeof p.dur === 'string' ? p.dur : num(p.dur, 5, 45, 15),
  };
  if (p.background && typeof p.background === 'object') {
    const b = p.background;
    out.background = { type: ['atmos', 'paper'].includes(b.type) ? b.type : 'atmos' };
    for (const k of ['dust', 'rayTurn', 'seed', 'grid']) if (b[k] != null) out.background[k] = num(b[k], 0, 400, 0);
    if (b.rain) out.background.rain = b.rain === true ? true : num(b.rain, 0, 400, 200);
    for (const k of ['base', 'rayColor', 'dustColor']) if (typeof b[k] === 'string' && b[k].length < 300 && !/[<>{}]|url\(/i.test(b[k])) out.background[k] = b[k];
    if (Array.isArray(b.fog)) out.background.fog = b.fog.slice(0, 3).map((c) => clip(c, 20)).filter((c) => /^\d{1,3},\d{1,3},\d{1,3}$/.test(c));
  }
  if (allowPlate && p.plate) out.plate = p.plate;
  if (['midnight'].includes(p.template)) { out.template = p.template; out.bpm = 130; out.dur = 14.7667; out.pack = 'neon'; }
  if (p.css && typeof p.css === 'object') {
    out.css = {};
    for (const [k, v] of Object.entries(p.css)) if (/^[a-zA-Z]+$/.test(k) && /^#[0-9a-f]{3,8}$|^\.?\d+(\.\d+)?$/i.test(String(v))) out.css[k] = String(v);
  }
  const s = p.sound && typeof p.sound === 'object' ? p.sound : {};
  out.sound = {
    music: [].concat(s.music || []).filter((m) => m && MUSIC.has(m.preset)).slice(0, 3).map((m) => {
      const o = { preset: m.preset };
      for (const k of ['from', 'to', 'dropAt']) { const t = time(m[k]); if (t !== undefined) o[k] = t; }
      for (const [k, lo, hi] of [['gain', 0, 1.2], ['fadeIn', 0, 3], ['fadeOut', 0, 4], ['lift', 0.5, 2], ['seed', 0, 999]]) if (m[k] != null) o[k] = num(m[k], lo, hi, undefined);
      if (typeof m.key === 'string' && /^[A-G][#b]?m?$/.test(m.key)) o.key = m.key;
      return o;
    }),
    beds: [].concat(s.beds || []).filter((b) => b && BED_NAMES.includes(b.sound)).slice(0, 3).map((b) => ({ sound: b.sound, gain: num(b.gain, 0, 1, 0.2) })),
    sfx: [].concat(s.sfx || []).filter((e) => e && SOUND_NAMES.includes(e.sound)).slice(0, 48).map((e) => {
      const at = [].concat(e.at ?? e.t ?? 0).map(time).filter((t) => t !== undefined).slice(0, 16);
      const o = { at, sound: e.sound, gain: num(e.gain, 0, 1.2, 0.5) };
      if (e.params && typeof e.params === 'object' && e.params.dur != null) o.params = { dur: num(e.params.dur, 0.05, 6, 1) };
      return o;
    }).filter((e) => e.at.length),
  };
  if (!out.sound.music.length && !out.template) out.sound.music = [{ preset: 'tension', gain: 0.5 }];
  const layers = [];
  for (const l of Array.isArray(p.layers) ? p.layers : []) {
    if (!l || !TYPES.has(l.type) || layers.length >= 70) continue;
    const o = { type: l.type };
    for (const [k, v] of Object.entries(l)) {
      if (k === 'type') continue;
      if (['at', 'until', 'from', 'dur', 'rate', 'countDur'].includes(k)) {
        if (Array.isArray(v) && k === 'at') o.at = v.map(time).filter((t) => t !== undefined).slice(0, 32);
        else { const t = time(v); if (t !== undefined) o[k] = t; }
      } else if (['text', 'title', 'sub', 'label', 'unit', 'spec', 'bl', 'br'].includes(k)) o[k] = clip(v, k === 'text' && l.type === 'rise' ? 60 : 48);
      else if (k === 'meta' || k === 'ticks') o[k] = (Array.isArray(v) ? v : []).slice(0, 4).map((x) => clip(x, 20));
      else if (k === 'keys' && Array.isArray(v)) o.keys = v.slice(0, 12).map((kk) => [time(kk[0]) ?? 0, num(kk[1], 0, 0.3, 0), typeof kk[2] === 'string' ? clip(kk[2], 20) : undefined]);
      else if (k === 'colors' && Array.isArray(v)) o.colors = v.slice(0, 3).filter((c) => /^#[0-9a-f]{3,8}$/i.test(c));
      else if (k === 'hit') o.hit = typeof v === 'object' && v ? Object.fromEntries(Object.entries(v).filter(([hk]) => ['shake', 'rot', 'decay', 'flash', 'rgb', 'punch'].includes(hk)).map(([hk, hv]) => [hk, num(hv, 0, 60, 0)])) : !!v;
      else if (['ref', 'target', 'exit', 'ease', 'from'].includes(k)) o[k] = clip(v, 24);
      else if (['accent', 'outline', 'horizontal', 'line', 'hold', 'stack'].includes(k)) o[k] = !!v;
      else if (typeof v === 'number') o[k] = num(v, -2000, 4000, 0);
    }
    if (['slam', 'rise', 'cine', 'kicker', 'jp', 'bgword'].includes(o.type) && !o.text) continue;
    if (o.type === 'lockup' && !o.title) continue;
    if (['slam', 'rise', 'cine', 'counter', 'lockup', 'kicker', 'jp', 'bar', 'dim'].includes(o.type) && o.at === undefined) continue;
    if (['strobe'].includes(o.type) && (o.from === undefined || o.until === undefined)) continue;
    layers.push(o);
  }
  out.layers = layers;
  return out;
}
