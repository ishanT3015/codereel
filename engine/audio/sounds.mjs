// Sound library: one-shot effects (SOUNDS) and looping beds (BEDS), all
// synthesized from noise and oscillators. Each returns mono Float32Array or {L,R}.
import { sampleTrack, isTrack } from './timeline.js';
import {
  SR, buf, white, pink, brown, filt, filtSweep, applyEnv, expEnv, osc, add, scale, fadeEdges, normalize, fm, drive, onePoleLP, TAU, Biquad,
} from './dsp.mjs';

const len = (s) => Math.max(1, Math.ceil(s * SR));
const noiseBurst = (r, sec, type, f, q, attack, decay) => {
  const b = white(len(sec), r);
  filt(b, type, f, q);
  return applyEnv(b, expEnv(attack, decay));
};
const sineDrop = (sec, f0, f1, tau, decay, attack = 0.001) => {
  const b = osc(len(sec), (t) => f1 + (f0 - f1) * Math.exp(-t / tau), 'sine');
  return applyEnv(b, expEnv(attack, decay));
};
const partials = (sec, f0, ratios, amps, decays, r, detune = 0.002) => {
  const n = len(sec);
  const b = new Float32Array(n);
  ratios.forEach((ra, k) => {
    const f = f0 * ra * (1 + (r() - 0.5) * detune);
    const p = osc(n, f, 'sine', r());
    applyEnv(p, expEnv(0.001, decays[k]));
    add(b, p, 0, amps[k]);
  });
  return b;
};

export const SOUNDS = {
  pop(p, r) {
    const b = sineDrop(0.14, 1100 * (p.pitch ?? 1), 380 * (p.pitch ?? 1), 0.02, 0.05);
    add(b, noiseBurst(r, 0.01, 'highpass', 3000, 0.7, 0.0003, 0.002), 0, 0.25);
    return b;
  },
  tick(p, r) {
    const b = noiseBurst(r, 0.05, 'bandpass', p.freq ?? 3200, 8, 0.0002, 0.008);
    add(b, noiseBurst(r, 0.01, 'highpass', 6000, 0.7, 0.0001, 0.0015), 0, 0.5);
    return b;
  },
  click(p, r) { return noiseBurst(r, 0.03, 'bandpass', 2200, 2, 0.0002, 0.004); },
  ding(p, r) {
    const f = p.freq ?? 1318.5;
    return partials(1.4, f, [1, 2, 3.01, 4.2], [1, 0.35, 0.12, 0.06], [0.9, 0.5, 0.25, 0.15], r);
  },
  chime(p, r) { // glass wind chime (furin)
    const n = len(p.dur ?? 3);
    const out = new Float32Array(n);
    const hits = p.count ?? 3;
    for (let k = 0; k < hits; k++) {
      const f = (p.freq ?? 2350) * (1 + (r() - 0.5) * 0.08);
      const h = partials(2.2, f, [1, 2.71, 5.12, 8.3], [1, 0.45, 0.2, 0.1], [1.6, 0.9, 0.5, 0.3], r, 0.004);
      add(out, h, (k === 0 ? 0 : r() * (p.dur ?? 3) * 0.7) * SR, 0.7 + r() * 0.3);
    }
    return out;
  },
  bell(p, r) { // service / desk bell
    const out = new Float32Array(len(2.6 + (p.count ?? 1) * 0.35));
    for (let k = 0; k < (p.count ?? 1); k++) {
      const f0 = (p.freq ?? 1380) * (1 + (r() - 0.5) * 0.01);
      const b = partials(2.4, f0, [1, 1.006, 2.76, 5.4, 8.93], [1, 0.6, 0.5, 0.25, 0.12], [1.9, 1.7, 0.9, 0.45, 0.25], r);
      add(b, noiseBurst(r, 0.02, 'highpass', 4000, 0.7, 0.0002, 0.003), 0, 0.8);
      add(out, b, k * 0.33 * SR, 1);
    }
    return out;
  },
  doorbell(p, r) { // shop entry chime: ding-dong
    const out = new Float32Array(len(2.4));
    const mk = (f) => partials(1.8, f, [1, 2.0, 3.0, 4.07], [1, 0.4, 0.15, 0.08], [1.3, 0.7, 0.4, 0.2], r);
    add(out, mk(p.high ?? 659.3), 0, 1);
    add(out, mk(p.low ?? 523.3), 0.45 * SR, 1);
    return out;
  },
  knock(p, r) {
    const count = p.count ?? 3, gap = p.gap ?? 0.2;
    const out = new Float32Array(len(count * gap + 0.4));
    for (let k = 0; k < count; k++) {
      const b = noiseBurst(r, 0.12, 'lowpass', 700 + r() * 300, 1.2, 0.001, 0.025);
      add(b, sineDrop(0.15, 160, 95, 0.02, 0.05), 0, 0.9);
      add(out, b, (k * gap + (r() - 0.5) * 0.02) * SR, k === count - 1 ? 1 : 0.85);
    }
    return out;
  },
  footstep(p, r) {
    const surface = p.surface || 'concrete';
    const out = new Float32Array(len(0.4));
    const heel = noiseBurst(r, 0.12, 'lowpass', surface === 'wood' ? 900 : 1600, 0.8, 0.001, 0.018 + r() * 0.01);
    add(heel, sineDrop(0.12, 110, 65, 0.02, 0.035), 0, 0.6);
    add(out, heel, 0, 1);
    const toe = noiseBurst(r, 0.08, 'bandpass', 2200 + r() * 800, 0.9, 0.001, 0.012);
    add(out, toe, (0.045 + r() * 0.02) * SR, 0.45);
    if (surface === 'wet' || surface === 'puddle') {
      const sp = white(len(0.3), r);
      filt(sp, 'highpass', 1800); filt(sp, 'lowpass', 9000);
      applyEnv(sp, (t) => (t < 0.01 ? t / 0.01 : Math.exp(-(t - 0.01) / (surface === 'puddle' ? 0.11 : 0.05))) * (0.6 + 0.4 * Math.sin(t * 380 + r())));
      add(out, sp, 0.01 * SR, surface === 'puddle' ? 0.9 : 0.45);
    }
    return out;
  },
  thunder(p, r) {
    const dur = p.dur ?? 5.5;
    const n = len(dur);
    const L = brown(n, r), R = brown(n, r);
    const bumps = Array.from({ length: 9 }, () => [r() * dur * 0.7, 0.3 + r() * 0.9, 0.4 + r() * 1.2]);
    const envF = (t) => {
      let e = Math.exp(-t / (dur * 0.35)) * 0.6;
      for (const [c, a, w] of bumps) e += a * Math.exp(-(((t - c) / w) ** 2)) * Math.exp(-t / (dur * 0.5));
      return e * Math.min(1, t / 0.03);
    };
    filt(L, 'lowpass', 380, 0.7); filt(R, 'lowpass', 420, 0.7);
    applyEnv(L, envF); applyEnv(R, envF);
    const crack = noiseBurst(r, 0.6, 'highpass', 900, 0.7, 0.002, 0.09);
    add(L, crack, 0, (p.near ?? 0.5) * 1.2); add(R, crack, 0.004 * SR, (p.near ?? 0.5) * 1.2);
    return { L, R };
  },
  whoosh(p, r) {
    const dur = p.dur ?? 0.5;
    const b = white(len(dur), r);
    filtSweep(b, 'bandpass', (t) => 300 + 2600 * Math.sin(Math.PI * Math.min(1, t / dur)) ** 2, 1.4);
    applyEnv(b, (t) => Math.sin(Math.PI * Math.min(1, t / dur)) ** 2);
    const L = new Float32Array(b.length), R = new Float32Array(b.length);
    for (let i = 0; i < b.length; i++) { const u = i / b.length; L[i] = b[i] * (1 - u * 0.7); R[i] = b[i] * (0.3 + u * 0.7); }
    return { L, R };
  },
  impact(p, r) {
    const b = sineDrop(1.6, 130, 42, 0.08, 0.5);
    add(b, noiseBurst(r, 0.5, 'lowpass', 2600, 0.7, 0.001, 0.09), 0, 0.7);
    add(b, noiseBurst(r, 0.05, 'highpass', 3000, 0.7, 0.0002, 0.008), 0, 0.5);
    return drive(b, 1.6);
  },
  boom(p, r) {
    const b = sineDrop(3, 70, 28, 0.25, 1.1);
    add(b, noiseBurst(r, 1.5, 'lowpass', 300, 0.7, 0.002, 0.4), 0, 0.6);
    return drive(b, 2);
  },
  riser(p, r) {
    const dur = p.dur ?? 2;
    const n = len(dur);
    const b = white(n, r);
    filtSweep(b, 'bandpass', (t) => 300 * Math.pow(30, t / dur), 2);
    const s = osc(n, (t) => 110 * Math.pow(4, t / dur), 'saw');
    filtSweep(s, 'lowpass', (t) => 400 * Math.pow(12, t / dur), 1.5);
    add(b, s, 0, 0.35);
    applyEnv(b, (t) => Math.pow(t / dur, 2.2));
    return b;
  },
  stinger(p, r) { // horror stinger: dissonant cluster swell + hit
    const dur = p.dur ?? 3.2;
    const n = len(dur);
    const out = new Float32Array(n);
    const base = p.freq ?? 196;
    for (const ra of [1, 1.0595, 1.414, 2.0, 2.12, 2.996]) {
      const s = osc(n, (t) => base * ra * (1 + 0.004 * Math.sin(TAU * (5.5 + ra) * t)), 'saw');
      filt(s, 'lowpass', 2400, 0.9);
      add(out, s, 0, 0.18);
    }
    applyEnv(out, (t) => (t < 0.05 ? t / 0.05 : Math.exp(-(t - 0.05) / (dur * 0.35))));
    add(out, SOUNDS.impact(p, r), 0, 0.8);
    filt(out, 'highpass', 60);
    return out;
  },
  heartbeat(p, r) {
    const count = p.count ?? 2, bpm = p.bpm ?? 70;
    const per = 60 / bpm;
    const out = new Float32Array(len(count * per + 0.5));
    for (let k = 0; k < count; k++) {
      const lub = sineDrop(0.3, 70, 42, 0.03, 0.07); onePoleLP(lub, 200);
      const dub = sineDrop(0.3, 62, 40, 0.03, 0.06); onePoleLP(dub, 200);
      add(out, lub, k * per * SR, 1); add(out, dub, (k * per + 0.26) * SR, 0.7);
    }
    return out;
  },
  glitch(p, r) {
    const dur = p.dur ?? 0.45;
    const n = len(dur);
    const b = new Float32Array(n);
    let hold = 0, v = 0;
    const crush = 8 + Math.floor(r() * 24);
    for (let i = 0; i < n; i++) {
      if (hold-- <= 0) { hold = crush; v = r() * 2 - 1; }
      const gate = Math.sin(i / SR * TAU * (18 + 30 * r())) > 0 ? 1 : 0.15;
      b[i] = v * gate;
    }
    add(b, osc(n, (t) => 300 + 2500 * ((t * 23) % 1), 'square'), 0, 0.15);
    filt(b, 'bandpass', 2000, 0.6);
    return applyEnv(b, (t) => Math.min(1, (dur - t) / 0.05));
  },
  phoneBuzz(p, r) {
    const n = len(1.3);
    const b = osc(n, 160, 'square');
    filt(b, 'lowpass', 500);
    return applyEnv(b, (t) => ((t < 0.4 || (t > 0.6 && t < 1.0)) ? 1 : 0) * (0.85 + 0.15 * Math.sin(t * 90)));
  },
  horn(p, r) {
    const dur = p.dur ?? 0.8;
    const n = len(dur);
    const b = osc(n, 415, 'saw');
    add(b, osc(n, 523, 'saw'), 0, 0.9);
    filt(b, 'bandpass', 900, 0.8); drive(b, 2.2);
    return applyEnv(b, (t) => Math.min(1, t / 0.02) * Math.min(1, (dur - t) / 0.04));
  },
  tireScreech(p, r) {
    const dur = p.dur ?? 1.3;
    const n = len(dur);
    const b = white(n, r);
    filtSweep(b, 'bandpass', (t) => 2600 + 400 * Math.sin(TAU * 9 * t), 9);
    const s = osc(n, (t) => 2100 + 120 * Math.sin(TAU * 7 * t), 'sine');
    add(b, s, 0, 0.25);
    return applyEnv(b, (t) => Math.min(1, t / 0.06) * Math.min(1, (dur - t) / 0.25));
  },
  blowout(p, r) {
    const dur = p.dur ?? 2.2;
    const n = len(dur);
    const out = new Float32Array(n);
    const bang = noiseBurst(r, 0.6, 'highpass', 150, 0.7, 0.0005, 0.07);
    drive(bang, 3);
    add(out, bang, 0, 1);
    add(out, sineDrop(1.0, 120, 38, 0.05, 0.25), 0, 0.9);
    const rate = p.rate ?? 11;
    for (let t = 0.25; t < dur; t += 1 / rate) {
      const k = Math.exp(-(t - 0.25) / (dur * 0.7));
      const th = noiseBurst(r, 0.06, 'lowpass', 380, 1.2, 0.001, 0.014);
      add(th, sineDrop(0.06, 85, 60, 0.01, 0.02), 0, 0.6);
      add(out, th, t * SR, 0.55 * k);
    }
    return out;
  },
  turnSignal(p, r) {
    const dur = p.dur ?? 2.4, per = p.period ?? 0.38;
    const out = new Float32Array(len(dur + 0.1));
    let k = 0;
    for (let t = 0; t < dur; t += per, k++) add(out, SOUNDS.tick({ freq: k % 2 ? 2300 : 2900 }, r), t * SR, 1);
    return out;
  },
  creak(p, r) {
    const dur = p.dur ?? 1.4;
    const n = len(dur);
    const b = new Float32Array(n);
    let ph = 0, f = 60;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      f = 55 + 70 * (0.5 + 0.5 * Math.sin(TAU * 0.7 * t + Math.sin(TAU * 2.3 * t))) + (r() - 0.5) * 18;
      ph += f / SR;
      if (ph >= 1) { ph -= 1; b[i] = 1; } else b[i] = 0;
    }
    filt(b, 'bandpass', 900, 3); filt(b, 'bandpass', 1400, 2);
    applyEnv(b, (t) => Math.sin(Math.PI * Math.min(1, t / dur)));
    return normalize(b, 0.8);
  },
  drip(p, r) {
    const f0 = (p.freq ?? 900) * (0.8 + r() * 0.5);
    const b = osc(len(0.12), (t) => f0 * (1 + 1.4 * Math.min(1, t / 0.022)), 'sine');
    applyEnv(b, expEnv(0.001, 0.035));
    add(b, noiseBurst(r, 0.02, 'highpass', 5000, 0.7, 0.0002, 0.003), 0, 0.2);
    return b;
  },
  splash(p, r) {
    const b = white(len(0.45), r);
    filt(b, 'highpass', 1200); filt(b, 'lowpass', 10000);
    applyEnv(b, (t) => expEnv(0.005, 0.12)(t) * (0.6 + 0.4 * Math.sin(t * 300)));
    return b;
  },
  canDrop(p, r) {
    const out = new Float32Array(len(1.2));
    const clunk = (g) => {
      const b = sineDrop(0.4, 140, 80, 0.02, 0.06);
      add(b, partials(0.5, 480, [1, 2.63, 4.6, 6.8], [1, 0.6, 0.4, 0.2], [0.25, 0.18, 0.12, 0.08], r, 0.01), 0, 0.5);
      add(b, noiseBurst(r, 0.05, 'bandpass', 1800, 1, 0.0005, 0.01), 0, 0.6);
      return scale(b, g);
    };
    add(out, clunk(1), 0, 1);
    add(out, clunk(0.45), 0.16 * SR, 1);
    add(out, clunk(0.2), 0.27 * SR, 1);
    return out;
  },
  beep(p, r) {
    const dur = p.dur ?? 0.09;
    const b = osc(len(dur), p.freq ?? 1000, 'square');
    filt(b, 'lowpass', 3000);
    return applyEnv(b, (t) => Math.min(1, t / 0.003) * Math.min(1, (dur - t) / 0.01));
  },
  breath(p, r) {
    const dur = p.dur ?? 1.2;
    const b = pink(len(dur), r);
    filtSweep(b, 'bandpass', (t) => 900 - 400 * (t / dur), 0.8);
    return applyEnv(b, (t) => Math.sin(Math.PI * Math.min(1, t / dur)) ** 1.5);
  },
  slam(p, r) {
    const b = SOUNDS.impact(p, r);
    add(b, noiseBurst(r, 0.4, 'bandpass', 600, 2, 0.001, 0.08), 0.02 * SR, 0.6);
    return b;
  },
  engineRev(p, r) {
    const dur = p.dur ?? 1.6;
    const n = len(dur);
    const f = (t) => (900 + 3500 * Math.sin(Math.PI * Math.min(1, t / dur) * 0.8)) / 30;
    const b = osc(n, f, 'saw');
    add(b, osc(n, (t) => f(t) * 0.5, 'square'), 0, 0.5);
    filt(b, 'lowpass', 900, 1.2); drive(b, 2);
    return applyEnv(b, (t) => Math.min(1, t / 0.05) * Math.min(1, (dur - t) / 0.3));
  },
  scream(p, r) { // distant eerie wail (not a human voice): formant-filtered saw
    const dur = p.dur ?? 1.8;
    const n = len(dur);
    const b = osc(n, (t) => 520 + 180 * Math.sin(Math.PI * t / dur) + 12 * Math.sin(TAU * 6 * t), 'saw');
    const o = new Float32Array(n);
    add(o, filt(Float32Array.from(b), 'bandpass', 900, 6), 0, 1);
    add(o, filt(Float32Array.from(b), 'bandpass', 2600, 8), 0, 0.5);
    return applyEnv(o, (t) => Math.sin(Math.PI * Math.min(1, t / dur)) ** 2);
  },
};
SOUNDS.screech = SOUNDS.tireScreech;
SOUNDS.swoosh = SOUNDS.whoosh;
SOUNDS.hit = SOUNDS.impact;

export const SOUND_REVERB = { bell: 0.3, ding: 0.25, chime: 0.45, doorbell: 0.3, thunder: 0.25, impact: 0.35, boom: 0.3, stinger: 0.55, drip: 0.35, knock: 0.18, creak: 0.25, footstep: 0.1, canDrop: 0.15, heartbeat: 0.1, scream: 0.6, horn: 0.15, slam: 0.3 };

// ---------------- beds (ambience loops) ----------------
// (dur, params, rng, ctx) -> {L, R}. Params may contain keyframe tracks in bed-local time.
const pv = (v, t, d) => (v === undefined ? d : isTrack(v) ? sampleTrack(v, t) : v);

function droplet(r, inside) {
  const b = white(len(0.03), r);
  filt(b, 'bandpass', inside ? 1800 + r() * 1500 : 2500 + r() * 5000, 1.5);
  return applyEnv(b, expEnv(0.0005, 0.003 + r() * 0.008));
}

export const BEDS = {
  rain(dur, p, r) {
    const n = len(dur), inside = !!p.inside, inten = p.intensity ?? 0.6;
    const mk = () => { const b = pink(n, r); filt(b, 'highpass', 300); filt(b, 'lowpass', inside ? 1800 : 7000); filt(b, 'lowpass', inside ? 2600 : 9000); return b; };
    const L = mk(), R = mk();
    const drops = Math.floor(dur * (40 + 160 * inten));
    for (let k = 0; k < drops; k++) {
      const d = droplet(r, inside);
      const t = r() * dur * SR, pan = r();
      const g = (0.15 + r() * 0.6) * (inside ? 0.5 : 1);
      add(L, d, t, g * (1 - pan)); add(R, d, t, g * pan);
    }
    scale(L, 0.4 + inten); scale(R, 0.4 + inten);
    return { L, R };
  },
  drizzle(dur, p, r) {
    const n = len(dur);
    const L = pink(n, r), R = pink(n, r);
    for (const b of [L, R]) { filt(b, 'highpass', 900); filt(b, 'lowpass', 8000); scale(b, 0.25); }
    const drops = Math.floor(dur * (p.density ?? 25));
    for (let k = 0; k < drops; k++) { const d = droplet(r, false); const t = r() * dur * SR, pan = r(); add(L, d, t, 0.5 * (1 - pan)); add(R, d, t, 0.5 * pan); }
    return { L, R };
  },
  drips(dur, p, r) {
    const n = len(dur);
    const L = new Float32Array(n), R = new Float32Array(n);
    const count = Math.floor(dur * (p.rate ?? 1.6));
    for (let k = 0; k < count; k++) {
      const d = SOUNDS.drip({ freq: 700 + r() * 900 }, r);
      const t = r() * dur * SR, pan = r(), g = 0.4 + r() * 0.6;
      for (const [dl, gg] of [[0, 1], [0.07, 0.25], [0.13, 0.12]]) { add(L, d, t + dl * SR, g * gg * (1 - pan)); add(R, d, t + dl * SR + 40, g * gg * pan); }
    }
    return { L, R };
  },
  wind(dur, p, r) {
    const n = len(dur);
    const L = brown(n, r), R = brown(n, r);
    const seed = r() * 100;
    const sweep = (t) => 260 + 420 * (0.5 + 0.5 * Math.sin(t * 0.37 + seed) * Math.sin(t * 0.13 + seed * 2));
    filtSweep(L, 'bandpass', sweep, 0.9); filtSweep(R, 'bandpass', (t) => sweep(t + 1.7), 0.9);
    const gust = (t) => 0.55 + 0.45 * Math.sin(t * 0.5 + seed) ** 2;
    applyEnv(L, gust); applyEnv(R, gust);
    scale(L, 2.2); scale(R, 2.2);
    return { L, R };
  },
  roomTone(dur, p, r) {
    const n = len(dur);
    const L = brown(n, r), R = brown(n, r);
    filt(L, 'lowpass', 260); filt(R, 'lowpass', 260);
    const hiss = pink(n, r); filt(hiss, 'highpass', 3000);
    add(L, hiss, 0, 0.05); add(R, hiss, 30, 0.05);
    return { L, R };
  },
  hum(dur, p, r) {
    const n = len(dur), f = p.freq ?? 60;
    const b = new Float32Array(n);
    [[1, 1], [2, 0.6], [3, 0.35], [5, 0.15], [7, 0.08]].forEach(([h, a]) => add(b, osc(n, f * h, 'sine', r()), 0, a));
    const buzz = osc(n, f * 2, 'saw'); filt(buzz, 'bandpass', 1800, 2);
    const flick = p.flicker ?? 0;
    let state = 1;
    for (let i = 0; i < n; i++) {
      if ((i & 1023) === 0 && flick > 0) state = r() < flick * 0.08 ? 3 : r() < 0.3 ? 1 : state > 1 ? 1 : state;
      b[i] = b[i] * 0.3 + buzz[i] * 0.12 * state;
    }
    return { L: b, R: Float32Array.from(b) };
  },
  city(dur, p, r) {
    const n = len(dur);
    const L = brown(n, r), R = brown(n, r);
    filt(L, 'lowpass', 420); filt(R, 'lowpass', 460); scale(L, 0.7); scale(R, 0.7);
    const passes = Math.floor(dur / 4);
    for (let k = 0; k < passes; k++) {
      const pd = 3 + r() * 3;
      const s = pink(len(pd), r); filt(s, 'bandpass', 500 + r() * 400, 0.7);
      applyEnv(s, (t) => Math.sin(Math.PI * t / pd) ** 2);
      const t0 = r() * dur * SR, pan = r();
      add(L, s, t0, 0.4 * (1 - pan)); add(R, s, t0, 0.4 * pan);
    }
    return { L, R };
  },
  road(dur, p, r) {
    const n = len(dur);
    const L = pink(n, r), R = pink(n, r);
    const sp = (t) => pv(p.speed, t, 100);
    filtSweep(L, 'lowpass', (t) => 250 + sp(t) * 7, 0.6); filtSweep(R, 'lowpass', (t) => 260 + sp(t) * 7, 0.6);
    const rum = brown(n, r); filt(rum, 'lowpass', 110);
    add(L, rum, 0, 1.4); add(R, rum, 0, 1.4);
    applyEnv(L, (t) => 0.2 + sp(t) / 140); applyEnv(R, (t) => 0.2 + sp(t) / 140);
    return { L, R };
  },
  engine(dur, p, r) {
    const n = len(dur);
    const rpm = (t) => pv(p.rpm, t, 2300);
    const f = (t) => rpm(t) / 30;
    const b = osc(n, f, 'saw');
    add(b, osc(n, (t) => f(t) * 0.5, 'square'), 0, 0.45);
    add(b, osc(n, (t) => f(t) * 1.5, 'saw'), 0, 0.2);
    filtSweep(b, 'lowpass', (t) => 180 + rpm(t) * 0.09, 1.3);
    const nz = pink(n, r); filt(nz, 'bandpass', 500, 0.8);
    add(b, nz, 0, 0.35);
    drive(b, 1.8);
    return { L: b, R: Float32Array.from(b) };
  },
  tireFlap(dur, p, r) {
    const n = len(dur);
    const out = new Float32Array(n);
    let t = 0;
    while (t < dur) {
      const rate = pv(p.rate, t, 10);
      if (rate > 0.3) {
        const th = noiseBurst(r, 0.07, 'lowpass', 420, 1.1, 0.001, 0.016);
        add(th, sineDrop(0.07, 90, 60, 0.01, 0.025), 0, 0.7);
        add(th, noiseBurst(r, 0.04, 'bandpass', 900, 2, 0.001, 0.008), 0, 0.4);
        add(out, th, t * SR, 0.7 + r() * 0.3);
        t += 1 / rate;
      } else t += 0.05;
    }
    return { L: out, R: Float32Array.from(out) };
  },
  crickets(dur, p, r) {
    const n = len(dur);
    const L = new Float32Array(n), R = new Float32Array(n);
    const voices = p.count ?? 3;
    for (let v = 0; v < voices; v++) {
      const f = 4300 + r() * 900, pan = r();
      let t = r() * 0.8;
      while (t < dur) {
        const pulses = 3 + Math.floor(r() * 2);
        for (let k = 0; k < pulses; k++) {
          const c = osc(len(0.025), f, 'sine'); applyEnv(c, (tt) => Math.sin(Math.PI * tt / 0.025));
          add(L, c, (t + k * 0.033) * SR, 0.12 * (1 - pan)); add(R, c, (t + k * 0.033) * SR, 0.12 * pan);
        }
        t += 0.5 + r() * 0.6;
      }
    }
    return { L, R };
  },
  vendingHum(dur, p, r) {
    const n = len(dur);
    const b = osc(n, 50, 'sine');
    add(b, osc(n, 100, 'sine'), 0, 0.5); add(b, osc(n, 150, 'sine'), 0, 0.25);
    const wh = osc(n, 7800, 'sine'); add(b, wh, 0, 0.01);
    scale(b, 0.5);
    return { L: b, R: Float32Array.from(b) };
  },
  heartbeat(dur, p, r) {
    const bpm = p.bpm ?? 72;
    const s = SOUNDS.heartbeat({ count: Math.ceil(dur * bpm / 60) + 1, bpm }, r);
    const b = s.slice(0, len(dur));
    return { L: b, R: Float32Array.from(b) };
  },
  sea(dur, p, r) {
    const n = len(dur);
    const L = pink(n, r), R = pink(n, r);
    const per = p.period ?? 7;
    const env = (t) => 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(TAU * t / per), 2.5);
    filtSweep(L, 'lowpass', (t) => 400 + 2200 * env(t), 0.6); filtSweep(R, 'lowpass', (t) => 400 + 2200 * env(t + 0.4), 0.6);
    applyEnv(L, env); applyEnv(R, (t) => env(t + 0.4));
    return { L, R };
  },
};

export const SOUND_NAMES = Object.keys(SOUNDS);
export const BED_NAMES = Object.keys(BEDS);
