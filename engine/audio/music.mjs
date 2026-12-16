// Procedural music presets. renderMusic(preset, durSec, params, rng) -> {L,R}
// params: key ("F", "Dm", "C#m"), bpm, swing, seed, intensity
import {
  SR, buf, white, pink, filt, filtSweep, applyEnv, expEnv, adsr, osc, add, scale, fm, drive, mtof, normalize, reverb, TAU, onePoleLP, Biquad,
} from './dsp.mjs';

const len = (s) => Math.max(1, Math.ceil(s * SR));
const NOTE = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
export function parseKey(k = 'C') {
  const m = String(k).trim().match(/^([A-G](?:#|b)?)\s*(m|min|minor)?/i);
  const name = m ? m[1][0].toUpperCase() + (m[1][1] || '') : 'C';
  return { root: 48 + (NOTE[name] ?? 0), minor: !!(m && m[2]) };
}
const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
function chord(key, degree, size = 4) {
  const sc = key.minor ? SCALE.minor : SCALE.major;
  const notes = [];
  for (let i = 0; i < size; i++) {
    const d = degree + i * 2;
    notes.push(key.root + sc[d % 7] + 12 * Math.floor(d / 7));
  }
  return notes;
}
function voice(notes, lo, hi) {
  return notes.map((n) => { while (n < lo) n += 12; while (n > hi) n -= 12; return n; }).sort((a, b) => a - b);
}

// ---------- instruments ----------
function epiano(f, vel, sec) {
  const n = len(sec + 1.4);
  const b = fm(n, f, 1, (t) => 1.5 * Math.exp(-t / 0.3) + 0.12, 1.3);
  add(b, fm(n, f, 14, (t) => 0.9 * Math.exp(-t / 0.012), 0.2), 0, 0.07);
  applyEnv(b, (t) => (t < sec ? 1 : Math.exp(-(t - sec) / 0.22)));
  filt(b, 'lowpass', 3800);
  return scale(b, vel);
}
function kick(r) {
  const b = osc(len(0.55), (t) => 46 + 110 * Math.exp(-t / 0.03), 'sine');
  applyEnv(b, expEnv(0.001, 0.2));
  const c = white(len(0.01), r); filt(c, 'highpass', 2500); applyEnv(c, expEnv(0.0002, 0.002));
  add(b, c, 0, 0.3);
  return drive(b, 1.5);
}
function snare(r, lofi = true) {
  const b = white(len(0.35), r);
  filt(b, 'bandpass', 1900, 0.8); applyEnv(b, expEnv(0.001, lofi ? 0.13 : 0.1));
  const body = osc(len(0.2), (t) => 175 + 40 * Math.exp(-t / 0.01), 'sine'); applyEnv(body, expEnv(0.001, 0.06));
  add(b, body, 0, 0.6);
  if (lofi) filt(b, 'lowpass', 5200);
  return b;
}
function hat(r, open = false) {
  const b = white(len(open ? 0.4 : 0.08), r);
  filt(b, 'highpass', 7200); filt(b, 'peak', 10000, 1, 4);
  return applyEnv(b, expEnv(0.0005, open ? 0.18 : 0.028));
}
function clap(r) {
  const b = new Float32Array(len(0.4));
  for (let k = 0; k < 4; k++) {
    const s = white(len(k === 3 ? 0.3 : 0.02), r); filt(s, 'bandpass', 1200, 1.2);
    applyEnv(s, expEnv(0.0005, k === 3 ? 0.1 : 0.006));
    add(b, s, k * 0.009 * SR, 1);
  }
  return b;
}
function bassNote(f, sec) {
  const n = len(sec + 0.3);
  const b = osc(n, f, 'tri');
  add(b, osc(n, f, 'sine'), 0, 0.8);
  applyEnv(b, adsr(0.006, 0.12, 0.75, 0.12, sec));
  filt(b, 'lowpass', 420);
  return b;
}
function pluck(f, sec, vel = 1) {
  const n = len(sec + 0.4);
  const b = osc(n, f, 'saw');
  add(b, osc(n, f * 1.005, 'saw'), 0, 0.6);
  filtSweep(b, 'lowpass', (t) => 400 + 3200 * Math.exp(-t / 0.09), 1.1);
  applyEnv(b, expEnv(0.002, 0.22));
  return scale(b, vel * 0.5);
}
function padNote(f, sec, r, bright = 1200) {
  const n = len(sec + 2);
  const b = new Float32Array(n);
  for (const c of [-12, -5, 0, 6, 11]) add(b, osc(n, f * Math.pow(2, c / 1200), 'saw', r()), 0, 0.2);
  filt(b, 'lowpass', bright, 0.7);
  applyEnv(b, (t) => Math.min(1, t / 1.2) * (t < sec ? 1 : Math.exp(-(t - sec) / 1.2)));
  return b;
}
function timpani(f, r) {
  const b = osc(len(1.6), (t) => f * (1 + 0.15 * Math.exp(-t / 0.05)), 'sine');
  applyEnv(b, expEnv(0.002, 0.7));
  const nz = white(len(0.2), r); filt(nz, 'lowpass', 500); applyEnv(nz, expEnv(0.001, 0.05));
  add(b, nz, 0, 0.5);
  return b;
}
function crackle(n, r, amt = 1) {
  const b = pink(n, r); filt(b, 'highpass', 1500); filt(b, 'lowpass', 6000); scale(b, 0.015 * amt);
  const pops = Math.floor((n / SR) * 9 * amt);
  for (let k = 0; k < pops; k++) {
    const p = white(len(0.004), r); filt(p, 'bandpass', 2000 + r() * 3000, 1);
    add(b, p, r() * n, 0.15 + r() * 0.35);
  }
  return b;
}
function duck(b, times, depth = 0.55, rel = 0.18) {
  const env = new Float32Array(b.length).fill(1);
  for (const t of times) {
    const s = Math.floor(t * SR), e = Math.min(b.length, s + len(rel * 2.5));
    for (let i = Math.max(0, s); i < e; i++) env[i] = Math.min(env[i], 1 - depth * Math.exp(-((i - s) / SR) / rel));
  }
  for (let i = 0; i < b.length; i++) b[i] *= env[i];
}

// ---------- presets ----------
function lofi(dur, p, r) {
  const bpm = p.bpm ?? 78, beat = 60 / bpm, bar = beat * 4, sw = (p.swing ?? 0.62) - 0.5;
  const key = parseKey(p.key ?? 'F');
  const n = len(dur + 2);
  const cL = new Float32Array(n), cR = new Float32Array(n), bass = new Float32Array(n), dr = new Float32Array(n);
  const prog = p.progression || (key.minor ? [0, 5, 2, 6] : [3, 2, 1, 0]);
  const kicks = [];
  const pos = (b, bt) => b * bar + (bt + ((bt * 2) % 2 === 1 ? sw : 0)) * beat; // swing offbeats
  const bars = Math.ceil(dur / bar) + 1;
  const drumsFrom = p.drumsFrom ?? 1;
  for (let b = 0; b < bars; b++) {
    const notes = voice(chord(key, prog[b % prog.length], 4), 53, 72);
    const hits = [[0, 0.75, beat * 1.9], [1.5, 0.45, beat * 0.9], [3.5, 0.3, beat * 0.45]];
    for (const [bt, vel, sec] of hits) {
      notes.forEach((m, k) => {
        const t = pos(b, bt) + k * 0.014 + (r() - 0.5) * 0.01;
        const e = epiano(mtof(m), vel * (0.85 + 0.3 * r()), sec);
        const pan = (k / (notes.length - 1) - 0.5) * 0.5;
        add(cL, e, t * SR, 0.5 - pan * 0.5); add(cR, e, t * SR, 0.5 + pan * 0.5);
      });
    }
    const root = voice([notes[0]], 36, 47)[0];
    add(bass, bassNote(mtof(root), beat * 1.6), pos(b, 0) * SR, 0.9);
    add(bass, bassNote(mtof(root + (key.minor ? 7 : 7)), beat * 1.2), pos(b, 2.5) * SR, 0.7);
    if (b >= drumsFrom || dur < bar * 2) {
      for (const bt of [0, 2.5]) { add(dr, kick(r), pos(b, bt) * SR, 0.95); kicks.push(pos(b, bt)); }
      if (b % 2 === 1) { add(dr, kick(r), pos(b, 3.75) * SR, 0.5); kicks.push(pos(b, 3.75)); }
      for (const bt of [1, 3]) add(dr, snare(r), (pos(b, bt) + 0.012) * SR, 0.55);
      for (let k = 0; k < 8; k++) add(dr, hat(r, k === 7 && b % 2 === 0), pos(b, k / 2) * SR, k % 2 ? 0.16 : 0.24);
    }
  }
  duck(cL, kicks, 0.35); duck(cR, kicks, 0.35); duck(bass, kicks, 0.3);
  const rv = reverb(cL, cR, { room: 0.8, damp: 0.4 });
  const L = new Float32Array(n), R = new Float32Array(n);
  add(L, cL, 0, 1); add(R, cR, 0, 1);
  add(L, rv.L, 0, 0.35); add(R, rv.R, 0, 0.35);
  add(L, bass, 0, 0.9); add(R, bass, 0, 0.9);
  add(L, dr, 0, 0.8); add(R, dr, 0, 0.8);
  const cr = crackle(n, r, p.crackle ?? 1); add(L, cr, 0, 1); add(R, cr, 200, 1);
  filt(L, 'lowpass', 7000); filt(R, 'lowpass', 7000);
  return { L, R };
}

function darkDrone(dur, p, r) {
  const key = parseKey(p.key ?? 'Dm');
  const root = key.root - 12;
  const n = len(dur + 3);
  const L = new Float32Array(n), R = new Float32Array(n);
  [0, 7, 12, 15].forEach((iv, v) => {
    const f = mtof(root + iv);
    const b = new Float32Array(n);
    for (const c of [-9, 0, 8]) add(b, osc(n, f * Math.pow(2, c / 1200), 'saw', r()), 0, 0.22);
    filtSweep(b, 'lowpass', (t) => 260 + 520 * (0.5 + 0.5 * Math.sin(TAU * 0.035 * t + v * 1.7)), 0.8);
    applyEnv(b, (t) => Math.min(1, t / 3));
    add(L, b, 0, v % 2 ? 0.35 : 0.6); add(R, b, 0, v % 2 ? 0.6 : 0.35);
  });
  const sub = osc(n, mtof(root - 12), 'sine'); applyEnv(sub, (t) => Math.min(1, t / 2));
  add(L, sub, 0, 0.5); add(R, sub, 0, 0.5);
  for (let t = 5 + r() * 2; t < dur; t += 6 + r() * 3) {
    const s = osc(len(5), mtof(root + 13), 'saw'); filt(s, 'lowpass', 900);
    applyEnv(s, (tt) => Math.sin(Math.PI * Math.min(1, tt / 5)) ** 2);
    add(L, s, t * SR, 0.12); add(R, s, t * SR, 0.12);
  }
  const pent = key.minor ? [12, 15, 17, 19, 22, 24] : [12, 14, 16, 19, 21, 24];
  for (let t = 2 + r() * 2; t < dur; t += 3 + r() * 2.5) {
    const m = root + pent[Math.floor(r() * pent.length)];
    const e = fm(len(4), mtof(m), 1, (tt) => 1.1 * Math.exp(-tt / 0.4) + 0.05, 2.4);
    add(e, fm(len(4), mtof(m - 12), 1, (tt) => 0.8 * Math.exp(-tt / 0.3), 2.0), 0, 0.5);
    const pan = r();
    add(L, e, t * SR, 0.32 * (1 - pan * 0.6)); add(R, e, t * SR, 0.32 * (0.4 + pan * 0.6));
  }
  if (p.pulse) {
    for (let t = 1; t < dur; t += 60 / (p.pulseBpm ?? 60)) {
      const k = osc(len(0.4), (tt) => 40 + 50 * Math.exp(-tt / 0.03), 'sine'); applyEnv(k, expEnv(0.002, 0.12));
      add(L, k, t * SR, 0.5); add(R, k, t * SR, 0.5);
    }
  }
  const rv = reverb(L, R, { room: 0.9, damp: 0.3 });
  add(L, rv.L, 0, 0.6); add(R, rv.R, 0, 0.6);
  return { L, R };
}

function tension(dur, p, r) {
  const bpm = p.bpm ?? 112, s16 = 60 / bpm / 4;
  const key = parseKey(p.key ?? 'Em');
  const n = len(dur + 2);
  const L = new Float32Array(n), R = new Float32Array(n);
  const pat = [0, 0, 12, 0, 0, 12, 0, 7, 0, 0, 12, 0, 3, 0, 12, 0];
  for (let k = 0, t = 0; t < dur; k++, t += s16) {
    const prog = t / dur;
    const m = key.root - 12 + pat[k % 16];
    const b = osc(len(0.2), mtof(m), 'saw');
    filtSweep(b, 'lowpass', (tt) => (300 + 2200 * prog) * Math.exp(-tt / 0.05) + 150, 1.6);
    applyEnv(b, expEnv(0.002, 0.07));
    const acc = k % 4 === 0 ? 1 : 0.6;
    add(L, b, t * SR, 0.45 * acc); add(R, b, t * SR, 0.4 * acc);
    const h = hat(r); add(L, h, t * SR, 0.06 + 0.06 * prog); add(R, h, t * SR + 30, 0.06 + 0.06 * prog);
    if (k % 16 === 0) { const kk = kick(r); add(L, kk, t * SR, 0.7); add(R, kk, t * SR, 0.7); }
  }
  const pad = padNote(mtof(key.root), dur, r, 900);
  add(pad, padNote(mtof(key.root + 1), dur, r, 700), 0, 0.5);
  add(L, pad, 0, 0.25); add(R, pad, 0, 0.25);
  const rv = reverb(L, R, { room: 0.7, damp: 0.4 });
  add(L, rv.L, 0, 0.3); add(R, rv.R, 0, 0.3);
  return { L, R };
}

function upbeat(dur, p, r) {
  const bpm = p.bpm ?? 122, beat = 60 / bpm, bar = beat * 4;
  const key = parseKey(p.key ?? 'C');
  const n = len(dur + 2);
  const L = new Float32Array(n), R = new Float32Array(n), syn = new Float32Array(n), dr = new Float32Array(n), bs = new Float32Array(n);
  const prog = p.progression || (key.minor ? [0, 5, 2, 6] : [0, 4, 5, 3]);
  const kicks = [];
  for (let b = 0; b * bar < dur + bar; b++) {
    const notes = voice(chord(key, prog[b % prog.length], 3), 60, 76);
    const arp = [...notes, notes[0] + 12];
    for (let k = 0; k < 16; k++) add(syn, pluck(mtof(arp[[0, 1, 2, 3, 2, 1, 2, 3][k % 8]]), 0.12, k % 4 === 0 ? 1 : 0.7), (b * bar + k * beat / 4) * SR, 0.6);
    for (let q = 0; q < 4; q++) { const t = b * bar + q * beat; add(dr, kick(r), t * SR, 0.9); kicks.push(t); add(dr, hat(r), (t + beat / 2) * SR, 0.25); }
    for (const q of [1, 3]) add(dr, clap(r), (b * bar + q * beat) * SR, 0.5);
    for (let q = 0; q < 4; q++) add(bs, bassNote(mtof(voice([notes[0]], 36, 47)[0]), beat * 0.4), (b * bar + q * beat + beat / 2) * SR, 0.9);
  }
  duck(syn, kicks, 0.4); duck(bs, kicks, 0.5);
  const rv = reverb(syn, syn, { room: 0.6 });
  add(L, syn, 0, 0.8); add(R, syn, 40, 0.8); add(L, rv.L, 0, 0.25); add(R, rv.R, 0, 0.25);
  add(L, dr, 0, 0.8); add(R, dr, 0, 0.8); add(L, bs, 0, 0.8); add(R, bs, 0, 0.8);
  return { L, R };
}

function cinematic(dur, p, r) {
  const key = parseKey(p.key ?? 'Am');
  const bar = 60 / (p.bpm ?? 70) * 4;
  const n = len(dur + 3);
  const L = new Float32Array(n), R = new Float32Array(n);
  const prog = key.minor ? [0, 5, 2, 6] : [0, 5, 3, 4];
  for (let b = 0; b * bar < dur; b++) {
    const notes = voice(chord(key, prog[b % prog.length], 3), 52, 69);
    for (const m of notes) { const pd = padNote(mtof(m), bar, r, 1400); add(L, pd, b * bar * SR, 0.3); add(R, pd, b * bar * SR + 60, 0.3); }
    const low = padNote(mtof(voice([notes[0]], 33, 44)[0]), bar, r, 500);
    add(L, low, b * bar * SR, 0.4); add(R, low, b * bar * SR, 0.4);
    if (b % 2 === 0) { const tp = timpani(mtof(voice([notes[0]], 36, 47)[0]), r); add(L, tp, b * bar * SR, 0.6); add(R, tp, b * bar * SR, 0.6); }
  }
  const rv = reverb(L, R, { room: 0.92, damp: 0.25 });
  add(L, rv.L, 0, 0.55); add(R, rv.R, 0, 0.55);
  return { L, R };
}


function cowbell(f, vel) {
  const n = len(0.4);
  const b = osc(n, f, 'square');
  add(b, osc(n, f * 1.4836, 'square'), 0, 0.8);
  filt(b, 'bandpass', f * 2.1, 1.1); filt(b, 'highpass', 380);
  applyEnv(b, (t) => (t < 0.002 ? t / 0.002 : 0.72 * Math.exp(-(t - 0.002) / 0.075) + 0.28 * Math.exp(-t / 0.018)));
  return scale(b, vel);
}
function eightOhEight(f, sec, punch = 1) {
  const n = len(sec + 0.05);
  const b = osc(n, (t) => f * (1 + punch * 1.2 * Math.exp(-t / 0.028)), 'sine');
  applyEnv(b, (t) => Math.min(1, t / 0.003) * Math.exp(-t / 1.1) * Math.min(1, Math.max(0, (sec - t) / 0.03)));
  drive(b, 2.6);
  filt(b, 'lowpass', 1100);
  return b;
}
function phonk(dur, p, r) {
  const bpm = p.bpm ?? 130, beat = 60 / bpm, s16 = beat / 4, bar = beat * 4;
  const key = parseKey(p.key ?? 'F#m');
  const n = len(dur + 2);
  const bell = new Float32Array(n), sub = new Float32Array(n), dr = new Float32Array(n), clapB = new Float32Array(n);
  const dropAt = p.dropAt !== undefined ? p.dropAt : bar * 2;
  const pent = key.minor ? [0, 3, 5, 7, 10, 12, 15] : [0, 2, 4, 7, 9, 12, 14];
  const riffA = [[0, 0], [3, 2], [6, 3], [8, 2], [10, 0], [12, 4], [14, 3]];
  const riffB = [[0, 0], [3, 2], [6, 3], [8, 4], [11, 6], [14, 4]];
  const base = key.root + 12; // cowbell octave
  const kicks = [];
  const bars = Math.ceil(dur / bar) + 1;
  for (let b = 0; b < bars; b++) {
    const t0 = b * bar;
    const riff = b % 2 ? riffB : riffA;
    for (const [st, deg] of riff) {
      const t = t0 + st * s16;
      const vel = st % 4 === 0 ? 1 : 0.8;
      add(bell, cowbell(mtof(base + pent[deg]), vel), t * SR, 0.55);
    }
    if (t0 + bar <= dropAt + 1e-6) continue;
    // drums + 808 after the drop
    const subNotes = [[0, 0, 6], [6, 0, 4], [10, b % 2 ? 7 : 10, 6]];
    for (const [st, iv, lenSt] of subNotes) {
      const t = t0 + st * s16;
      if (t < dropAt - 1e-6) continue;
      add(sub, eightOhEight(mtof(key.root - 24 + iv), lenSt * s16), t * SR, 0.95);
      const k = kick(r); add(dr, k, t * SR, 0.9); kicks.push(t);
    }
    if (t0 + 8 * s16 >= dropAt) add(clapB, clap(r), (t0 + 8 * s16) * SR, 1);
    for (let st = 0; st < 16; st++) {
      const t = t0 + st * s16;
      if (t < dropAt) continue;
      const roll = b % 2 === 1 && st >= 12;
      if (roll) { for (let k = 0; k < 3; k++) add(dr, hat(r), (t + (k * s16) / 3) * SR, 0.13 + k * 0.03); }
      else add(dr, hat(r, st === 14 && b % 4 === 3), t * SR, st % 2 ? 0.12 : 0.2);
    }
  }
  duck(bell, kicks, 0.35, 0.12);
  // pre-drop: filter the cowbell, add a riser
  const pre = Math.floor(dropAt * SR);
  const lp = new Biquad('lowpass', 900, 0.8);
  for (let i = 0; i < Math.min(pre, n); i++) { if ((i & 63) === 0) lp.set('lowpass', 700 + 5000 * Math.pow(i / Math.max(1, pre), 2.2), 0.8); bell[i] = lp.tick(bell[i]); }
  const rv = reverb(clapB, clapB, { room: 0.75, damp: 0.35 });
  const bellRv = reverb(bell, bell, { room: 0.6, damp: 0.4 });
  const L = new Float32Array(n), R = new Float32Array(n);
  add(L, bell, 0, 0.8); add(R, bell, 90, 0.8);
  add(L, bellRv.L, 0, 0.25); add(R, bellRv.R, 0, 0.25);
  add(L, sub, 0, 1); add(R, sub, 0, 1);
  add(L, dr, 0, 0.85); add(R, dr, 0, 0.85);
  add(L, clapB, 0, 0.5); add(R, clapB, 0, 0.5); add(L, rv.L, 0, 0.35); add(R, rv.R, 0, 0.35);
  drive(L, 1.3); drive(R, 1.3);
  filt(L, 'lowpass', 12000); filt(R, 'lowpass', 12000);
  return { L, R };
}

export const MUSIC = { lofi, darkDrone, tension, upbeat, cinematic, phonk };
export const MUSIC_NAMES = Object.keys(MUSIC);

export function renderMusic(preset, dur, p, r) {
  const fn = MUSIC[preset];
  if (!fn) throw new Error(`unknown music preset "${preset}". Use: ${MUSIC_NAMES.join(', ')}`);
  const out = fn(dur, p, r);
  const pk = Math.max(...[out.L, out.R].map((b) => { let m = 0; for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i])); return m; }));
  if (pk > 0) { scale(out.L, 0.9 / pk); scale(out.R, 0.9 / pk); }
  return out;
}
