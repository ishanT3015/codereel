// Minimal DSP toolkit for synthesizing sound effects, ambience and music.
export const SR = 48000;
export const TAU = Math.PI * 2;

export function rng(seed = 1) {
  let a = (seed >>> 0) || 1;
  const f = () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * f());
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  return f;
}

export const buf = (sec) => new Float32Array(Math.max(1, Math.ceil(sec * SR)));
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const dbToGain = (db) => Math.pow(10, db / 20);

// ---------- noise ----------
export function white(n, r) { const b = new Float32Array(n); for (let i = 0; i < n; i++) b[i] = r() * 2 - 1; return b; }
export function pink(n, r) {
  const b = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < n; i++) {
    const w = r() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
    b[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return b;
}
export function brown(n, r) {
  const b = new Float32Array(n);
  let last = 0;
  for (let i = 0; i < n; i++) { last = (last + 0.02 * (r() * 2 - 1)) / 1.02; b[i] = last * 3.5; }
  return b;
}

// ---------- filters ----------
export class Biquad {
  constructor(type = 'lowpass', f = 1000, q = 0.707, gain = 0) { this.x1 = this.x2 = this.y1 = this.y2 = 0; this.set(type, f, q, gain); }
  set(type, f, q = 0.707, gain = 0) {
    f = Math.max(10, Math.min(f, SR * 0.49));
    const w = (TAU * f) / SR, cs = Math.cos(w), sn = Math.sin(w), alpha = sn / (2 * q), A = Math.pow(10, gain / 40);
    let b0, b1, b2, a0, a1, a2;
    switch (type) {
      case 'highpass': b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = (1 + cs) / 2; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha; break;
      case 'bandpass': b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha; break;
      case 'notch': b0 = 1; b1 = -2 * cs; b2 = 1; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha; break;
      case 'peak': b0 = 1 + alpha * A; b1 = -2 * cs; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * cs; a2 = 1 - alpha / A; break;
      case 'lowshelf': {
        const s = 2 * Math.sqrt(A) * alpha;
        b0 = A * ((A + 1) - (A - 1) * cs + s); b1 = 2 * A * ((A - 1) - (A + 1) * cs); b2 = A * ((A + 1) - (A - 1) * cs - s);
        a0 = (A + 1) + (A - 1) * cs + s; a1 = -2 * ((A - 1) + (A + 1) * cs); a2 = (A + 1) + (A - 1) * cs - s; break;
      }
      case 'highshelf': {
        const s = 2 * Math.sqrt(A) * alpha;
        b0 = A * ((A + 1) + (A - 1) * cs + s); b1 = -2 * A * ((A - 1) + (A + 1) * cs); b2 = A * ((A + 1) + (A - 1) * cs - s);
        a0 = (A + 1) - (A - 1) * cs + s; a1 = 2 * ((A - 1) - (A + 1) * cs); a2 = (A + 1) - (A - 1) * cs - s; break;
      }
      default: b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = (1 - cs) / 2; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha;
    }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    return this;
  }
  tick(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}
export function filt(b, type, f, q = 0.707, gain = 0) {
  const bq = new Biquad(type, f, q, gain);
  for (let i = 0; i < b.length; i++) b[i] = bq.tick(b[i]);
  return b;
}
// time-varying filter: fFn(tSec) -> Hz (updated every 32 samples)
export function filtSweep(b, type, fFn, q = 0.707) {
  const bq = new Biquad(type, fFn(0), q);
  for (let i = 0; i < b.length; i++) {
    if ((i & 31) === 0) bq.set(type, fFn(i / SR), q);
    b[i] = bq.tick(b[i]);
  }
  return b;
}
export function onePoleLP(b, f) {
  const a = Math.exp((-TAU * f) / SR);
  let y = 0;
  for (let i = 0; i < b.length; i++) { y = b[i] * (1 - a) + y * a; b[i] = y; }
  return b;
}

// ---------- envelopes & oscillators ----------
export function applyEnv(b, fn) { for (let i = 0; i < b.length; i++) b[i] *= fn(i / SR); return b; }
export const expEnv = (attack, decay) => (t) => (t < attack ? t / Math.max(1e-4, attack) : Math.exp(-(t - attack) / Math.max(1e-4, decay)));
export const adsr = (a, d, s, r, len) => (t) => {
  if (t < a) return t / a;
  if (t < a + d) return 1 - (1 - s) * ((t - a) / d);
  if (t < len) return s;
  return s * Math.max(0, 1 - (t - len) / r);
};
export function osc(n, freqFn, shape = 'sine', phase = 0) {
  const b = new Float32Array(n);
  const fconst = typeof freqFn === 'number';
  let ph = phase;
  for (let i = 0; i < n; i++) {
    const f = fconst ? freqFn : freqFn(i / SR);
    const dt = f / SR;
    ph += dt; ph -= Math.floor(ph);
    let v;
    switch (shape) {
      case 'saw': v = 2 * ph - 1 - polyBlep(ph, dt); break;
      case 'square': v = (ph < 0.5 ? 1 : -1) + polyBlep(ph, dt) - polyBlep((ph + 0.5) % 1, dt); break;
      case 'tri': v = 1 - 4 * Math.abs(ph - 0.5); break;
      default: v = Math.sin(TAU * ph);
    }
    b[i] = v;
  }
  return b;
}
function polyBlep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
// FM tone (electric piano / bells)
export function fm(n, fc, ratio, indexFn, decay = 1.5) {
  const b = new Float32Array(n);
  let pc = 0, pm = 0;
  const fmod = fc * ratio;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    pm += fmod / SR; pc += fc / SR;
    const mod = Math.sin(TAU * pm) * indexFn(t);
    b[i] = Math.sin(TAU * pc + mod) * Math.exp(-t / decay);
  }
  return b;
}

// ---------- utils ----------
export function add(dst, src, offset = 0, gain = 1) {
  const o = Math.round(offset);
  const n = Math.min(src.length, dst.length - o);
  for (let i = Math.max(0, -o); i < n; i++) dst[o + i] += src[i] * gain;
  return dst;
}
export function scale(b, g) { for (let i = 0; i < b.length; i++) b[i] *= g; return b; }
export function peak(b) { let p = 0; for (let i = 0; i < b.length; i++) { const v = Math.abs(b[i]); if (v > p) p = v; } return p; }
export function normalize(b, target = 0.9) { const p = peak(b); if (p > 1e-9) scale(b, target / p); return b; }
export function fadeEdges(b, inSec = 0.005, outSec = 0.02) {
  const ni = Math.floor(inSec * SR), no = Math.floor(outSec * SR);
  for (let i = 0; i < ni && i < b.length; i++) b[i] *= i / ni;
  for (let i = 0; i < no && i < b.length; i++) b[b.length - 1 - i] *= i / no;
  return b;
}
export function stereo(mono, panVal = 0, width = 0) {
  const a = ((panVal + 1) * Math.PI) / 4;
  const gl = Math.cos(a), gr = Math.sin(a);
  const L = new Float32Array(mono.length), R = new Float32Array(mono.length);
  for (let i = 0; i < mono.length; i++) { L[i] = mono[i] * gl; R[i] = mono[i] * gr; }
  if (width > 0) { // Haas-style decorrelation
    const d = Math.floor(0.011 * SR);
    for (let i = mono.length - 1; i >= d; i--) R[i] = R[i] * (1 - width * 0.5) + R[i - d] * width * 0.5;
  }
  return { L, R };
}
export function softClip(x) { return Math.tanh(x); }
export function drive(b, amt = 2) { const k = Math.tanh(amt); for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * amt) / k; return b; }

// ---------- Freeverb ----------
class Comb {
  constructor(size) { this.b = new Float32Array(size); this.i = 0; this.store = 0; }
  tick(x, fb, damp) {
    const out = this.b[this.i];
    this.store = out * (1 - damp) + this.store * damp;
    this.b[this.i] = x + this.store * fb;
    if (++this.i >= this.b.length) this.i = 0;
    return out;
  }
}
class Allpass {
  constructor(size) { this.b = new Float32Array(size); this.i = 0; }
  tick(x) {
    const bo = this.b[this.i];
    const out = -x + bo;
    this.b[this.i] = x + bo * 0.5;
    if (++this.i >= this.b.length) this.i = 0;
    return out;
  }
}
export function reverb(inL, inR, { room = 0.84, damp = 0.25, wet = 1 } = {}) {
  const k = SR / 44100;
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const aps = [556, 441, 341, 225];
  const cl = combs.map((s) => new Comb(Math.round(s * k))), cr = combs.map((s) => new Comb(Math.round((s + 23) * k)));
  const al = aps.map((s) => new Allpass(Math.round(s * k))), ar = aps.map((s) => new Allpass(Math.round((s + 23) * k)));
  const n = inL.length;
  const L = new Float32Array(n), R = new Float32Array(n);
  const fb = room * 0.28 + 0.7;
  for (let i = 0; i < n; i++) {
    const x = (inL[i] + inR[i]) * 0.015;
    let ol = 0, or = 0;
    for (let c = 0; c < 8; c++) { ol += cl[c].tick(x, fb, damp); or += cr[c].tick(x, fb, damp); }
    for (let a = 0; a < 4; a++) { ol = al[a].tick(ol); or = ar[a].tick(or); }
    L[i] = ol * wet; R[i] = or * wet;
  }
  return { L, R };
}
