// Timeline: easing, keyframes, scene timing.
//
// Any scene prop (and camera key) can be a constant or a keyframe track:
//   { "k": [[0, 0], [1.5, 1, "outCubic"], [3, 0.4]] }
// Each key is [time, value, easeIntoThisKey?]. Values may be numbers,
// arrays of numbers (vectors), hex colors, or strings/booleans (held/stepped).
// Wiggle tracks add organic motion:
//   { "wiggle": { "base": 0, "amp": 0.05, "freq": 2, "seed": 3 } }
import { clamp, lerp, isColor, mixColor, wiggle } from './math.js';

const PI = Math.PI;
export const ease = {
  linear: (t) => t,
  step: (t) => (t < 1 ? 0 : 1),
  hold: (t) => (t < 1 ? 0 : 1),
  inQuad: (t) => t * t,
  outQuad: (t) => t * (2 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
  inCubic: (t) => t * t * t,
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  inQuart: (t) => t * t * t * t,
  outQuart: (t) => 1 - Math.pow(1 - t, 4),
  inOutQuart: (t) => (t < 0.5 ? 8 * t ** 4 : 1 - Math.pow(-2 * t + 2, 4) / 2),
  inSine: (t) => 1 - Math.cos((t * PI) / 2),
  outSine: (t) => Math.sin((t * PI) / 2),
  inOutSine: (t) => -(Math.cos(PI * t) - 1) / 2,
  inExpo: (t) => (t === 0 ? 0 : Math.pow(2, 10 * t - 10)),
  outExpo: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  inOutExpo: (t) => (t === 0 ? 0 : t === 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2),
  inBack: (t) => 2.70158 * t * t * t - 1.70158 * t * t,
  outBack: (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2),
  inOutBack: (t) => {
    const c2 = 1.70158 * 1.525;
    return t < 0.5 ? (Math.pow(2 * t, 2) * ((c2 + 1) * 2 * t - c2)) / 2 : (Math.pow(2 * t - 2, 2) * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2;
  },
  outElastic: (t) => (t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * PI) / 3)) + 1),
  outBounce: (t) => {
    const n1 = 7.5625, d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
    return n1 * (t -= 2.625 / d1) * t + 0.984375;
  },
};
export const easeFn = (name) => ease[name] || ease.inOutSine;

export const isTrack = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && (Array.isArray(v.k) || v.wiggle);

function interp(a, b, u) {
  if (typeof a === 'number' && typeof b === 'number') return lerp(a, b, u);
  if (Array.isArray(a) && Array.isArray(b)) return a.map((x, i) => (typeof x === 'number' ? lerp(x, b[i] ?? x, u) : u < 1 ? x : b[i]));
  if (isColor(a) && isColor(b)) return mixColor(a, b, u);
  return u < 1 ? a : b; // strings, booleans: step
}

function normTrack(track) {
  if (track._norm) return track;
  if (track.k) track.k = track.k.map((key) => [secs(key[0], 0), ...key.slice(1)]);
  Object.defineProperty(track, '_norm', { value: true, enumerable: false });
  return track;
}
export function sampleTrack(track, t) {
  normTrack(track);
  if (track.wiggle) {
    const w = track.wiggle;
    const base = isTrack(w.base) ? sampleTrack(w.base, t) : (w.base ?? 0);
    const amp = w.amp ?? 1, freq = w.freq ?? 1, seed = w.seed ?? 0;
    if (Array.isArray(base)) return base.map((b, i) => b + wiggle(t, freq, amp, seed + i * 7.31));
    return base + wiggle(t, freq, amp, seed);
  }
  const k = track.k;
  if (!k.length) return undefined;
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    if (t < k[i][0]) {
      const [t0, v0] = k[i - 1];
      const [t1, v1, e] = k[i];
      const u = clamp((t - t0) / Math.max(1e-6, t1 - t0));
      const isStep = typeof v0 === 'string' && !isColor(v0) || typeof v0 === 'boolean';
      if (isStep) return v0;
      return interp(v0, v1, easeFn(e || track.ease || 'inOutSine')(u));
    }
  }
  return k[k.length - 1][1];
}

// Resolve a (possibly nested) props object at time t.
export function resolve(value, t) {
  if (isTrack(value)) return sampleTrack(value, t);
  if (Array.isArray(value)) return value.map((v) => (isTrack(v) ? sampleTrack(v, t) : v));
  if (value && typeof value === 'object') {
    const out = {};
    for (const key in value) out[key] = resolve(value[key], t);
    return out;
  }
  return value;
}

// For stepped string tracks (e.g. expressions): returns {state: weight}
// with a smooth crossfade of `fade` seconds after each key.
export function stepBlend(value, t, fade = 0.25) {
  if (!isTrack(value) || !value.k) return { [value]: 1 };
  normTrack(value);
  const k = value.k;
  let idx = 0;
  for (let i = 0; i < k.length; i++) if (t >= k[i][0]) idx = i;
  const cur = k[idx][1];
  if (idx === 0) return { [cur]: 1 };
  const prev = k[idx - 1][1];
  const u = clamp((t - k[idx][0]) / fade);
  const s = u * u * (3 - 2 * u);
  if (prev === cur) return { [cur]: 1 };
  return { [prev]: 1 - s, [cur]: s };
}

// Time since a track last crossed into a given value (useful for one-shot
// reactions, e.g. "seconds since bell rang").
export function timeSinceKey(value, t) {
  if (!isTrack(value) || !value.k) return Infinity;
  normTrack(value);
  let last = -Infinity;
  for (const key of value.k) if (key[0] <= t) last = key[0];
  return t - last;
}

// Tempo for beat-based timing ("4b" = 4 beats, "1bar" = 4 beats)
let BPM = 120;
export const setBpm = (b) => { BPM = b || 120; };
export const getBpm = () => BPM;
// Parse a duration: number (s), "1.5s", "500ms", "2b" (beats), "1bar"
export const secs = (v, d = 0) => {
  if (v === undefined || v === null) return d;
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && /.[+-]/.test(v.trim())) {
    // sums like "2b+0.2" or "1bar-1b"
    const parts = v.replace(/\s+/g, '').match(/[+-]?[^+-]+/g) || [];
    return parts.reduce((acc, part) => acc + (part[0] === '-' ? -secs(part.slice(1), 0) : secs(part.replace(/^\+/, ''), 0)), 0);
  }
  const m = String(v).trim().match(/^(-?[\d.]+)\s*(ms|s|b|beats?|bars?)?$/);
  if (!m) return d;
  const n = parseFloat(m[1]);
  switch (m[2]) {
    case 'ms': return n / 1000;
    case 'b': case 'beat': case 'beats': return (n * 60) / BPM;
    case 'bar': case 'bars': return (n * 240) / BPM;
    default: return n;
  }
};

// Lay out scenes on the timeline, honoring overlapping transitions.
export function layoutScenes(scenes, overlapTypes) {
  const out = [];
  let cursor = 0;
  scenes.forEach((s, i) => {
    const dur = secs(s.dur ?? s.duration, 3);
    const tin = s.in ? { type: s.in.type || 'cut', dur: secs(s.in.dur, 0.35), ...s.in } : { type: 'cut', dur: 0 };
    const overlap = i > 0 && overlapTypes.has(tin.type) ? Math.min(tin.dur, dur * 0.9, out[i - 1].dur * 0.9) : 0;
    const start = Math.max(0, cursor - overlap);
    out.push({ index: i, def: s, start, dur, end: start + dur, in: { ...tin, overlap } });
    cursor = start + dur;
  });
  return { scenes: out, duration: cursor };
}
