// Renders an audio plan (from the runtime) to a stereo WAV.
import fs from 'node:fs';
import { sampleTrack, isTrack, setBpm } from './timeline.js';
import { SR, rng, add, peak, scale, reverb, stereo, fadeEdges } from './dsp.mjs';
import { SOUNDS, BEDS, SOUND_REVERB } from './sounds.mjs';
import { renderMusic } from './music.mjs';

const gainAt = (g, t) => (isTrack(g) ? sampleTrack(g, t) : g ?? 1);

function toStereo(x, pan = 0) {
  if (x.L) {
    if (!pan) return x;
    const a = ((pan + 1) * Math.PI) / 4;
    return { L: x.L.map((v) => v * Math.cos(a) * 1.414), R: x.R.map((v) => v * Math.sin(a) * 1.414) };
  }
  return stereo(x, pan);
}

export function renderPlan(plan, { warn = console.warn } = {}) {
  setBpm(plan.bpm || 120);
  const N = Math.ceil((plan.duration + 0.05) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const sendL = new Float32Array(N), sendR = new Float32Array(N);
  const master = new Float32Array(1);
  let seed = 7;

  const placeCurve = (src, from, to, gain, fadeIn, fadeOut) => {
    const s0 = Math.floor(from * SR), s1 = Math.min(N, Math.floor(to * SR));
    const fi = Math.max(1, fadeIn * SR), fo = Math.max(1, fadeOut * SR);
    for (let i = s0; i < s1; i++) {
      const k = i - s0;
      if (k >= src.L.length) break;
      let g = typeof gain === 'number' ? gain : gainAt(gain, (i / SR) - from);
      g *= Math.min(1, k / fi, (s1 - i) / fo);
      L[i] += src.L[k] * g; R[i] += src.R[k] * g;
    }
  };

  for (const b of plan.beds || []) {
    const gen = BEDS[b.sound];
    if (!gen) { warn(`[audio] unknown ambience "${b.sound}" (skipped)`); continue; }
    const from = Math.max(0, b.from ?? 0), to = Math.min(plan.duration, b.to ?? plan.duration);
    if (to <= from) continue;
    const src = gen(to - from + 0.1, b.params || b, rng(seed++ * 101 + (b.seed ?? 0)));
    placeCurve(src, from, to, b.gain ?? 0.5, b.fadeIn ?? 0.4, b.fadeOut ?? 0.6);
  }

  if (plan.music && plan.music.preset && plan.music.preset !== 'none') {
    const m = plan.music;
    const from = Math.max(0, m.from ?? 0), to = Math.min(plan.duration, m.to ?? plan.duration);
    try {
      const src = renderMusic(m.preset, to - from + 0.5, m, rng((m.seed ?? 1) * 977));
      placeCurve(src, from, to, m.gain ?? 0.4, m.fadeIn ?? 0.6, m.fadeOut ?? 1.2);
    } catch (e) { warn(`[audio] ${e.message}`); }
  }

  const cache = new Map();
  for (const e of plan.events || []) {
    const fn = SOUNDS[e.sound];
    if (!fn) { warn(`[audio] unknown sound "${e.sound}" at ${e.t.toFixed(2)}s (skipped)`); continue; }
    const params = e.params || {};
    const key = e.sound + JSON.stringify(params) + (e.variant ?? (seed++ % 5));
    let src = cache.get(key);
    if (!src) {
      const raw = fn(params, rng(seed++ * 31 + 5));
      const pk = raw.L ? Math.max(peak(raw.L), peak(raw.R)) : peak(raw);
      if (pk > 1e-6) { if (raw.L) { scale(raw.L, 0.85 / pk); scale(raw.R, 0.85 / pk); } else scale(raw, 0.85 / pk); }
      src = raw;
      cache.set(key, src);
    }
    const st = toStereo(src, e.pan ?? 0);
    const off = Math.floor(e.t * SR);
    const g = e.gain ?? 0.7;
    add(L, st.L, off, g); add(R, st.R, off, g);
    const rv = e.reverb ?? SOUND_REVERB[e.sound] ?? 0.05;
    if (rv > 0) { add(sendL, st.L, off, g * rv); add(sendR, st.R, off, g * rv); }
  }

  const wet = reverb(sendL, sendR, { room: 0.82, damp: 0.3 });
  add(L, wet.L, 0, 1); add(R, wet.R, 0, 1);

  // loudness: aim for a full-sounding short, then a soft-knee limiter
  let sum = 0;
  for (let i = 0; i < N; i++) sum += L[i] * L[i] + R[i] * R[i];
  const rms = Math.sqrt(sum / (2 * N)) || 1e-9;
  let g = Math.min(8, (0.16 * (plan.master ?? 1)) / rms);
  const pk = Math.max(peak(L), peak(R));
  g = Math.min(g, 3.0 / Math.max(pk, 1e-6));
  const knee = 0.78;
  const lim = (x) => { const a = Math.abs(x); return a <= knee ? x : Math.sign(x) * (knee + (1 - knee) * Math.tanh((a - knee) / (1 - knee))); };
  for (let i = 0; i < N; i++) { L[i] = lim(L[i] * g) * 0.97; R[i] = lim(R[i] * g) * 0.97; }
  fadeEdges(L, 0.01, 0.05); fadeEdges(R, 0.01, 0.05);
  return { L, R, sr: SR };
}

export function writeWav(file, L, R, sr = SR) {
  const n = L.length;
  const bufr = Buffer.alloc(44 + n * 4);
  bufr.write('RIFF', 0); bufr.writeUInt32LE(36 + n * 4, 4); bufr.write('WAVE', 8);
  bufr.write('fmt ', 12); bufr.writeUInt32LE(16, 16); bufr.writeUInt16LE(1, 20); bufr.writeUInt16LE(2, 22);
  bufr.writeUInt32LE(sr, 24); bufr.writeUInt32LE(sr * 4, 28); bufr.writeUInt16LE(4, 32); bufr.writeUInt16LE(16, 34);
  bufr.write('data', 36); bufr.writeUInt32LE(n * 4, 40);
  let o = 44;
  for (let i = 0; i < n; i++) {
    bufr.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767))), o);
    bufr.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767))), o + 2);
    o += 4;
  }
  fs.writeFileSync(file, bufr);
}
