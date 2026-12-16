// plan.sound -> stereo PCM (code-made music + sound effects on the plan's beat grid)
import { renderPlan } from './audio/mix.mjs';
import { timeFns } from './compile.mjs';

export function buildSound(plan, dur) {
  const S = plan.sound;
  if (!S || (!(S.music || []).length && !(S.sfx || []).length)) return null;
  const bpm = plan.bpm || 120, { secs } = timeFns(bpm, dur);
  const or = (v, d) => (v == null ? d : secs(v));
  const events = (S.sfx || []).flatMap((e) => [].concat(e.at ?? e.t ?? 0).map((a) => ({ sound: e.sound, gain: e.gain, params: e.params, pan: e.pan, t: secs(a) })))
    .filter((e) => e.sound && e.t >= 0 && e.t < dur + 1);
  const beds = (S.beds || []).map((b) => ({ gain: 0.3, ...b, from: or(b.from, 0), to: or(b.to, dur) }));
  const sections = [].concat(S.music || []).filter((m) => m && m.preset);
  const mk = (m, fx) => renderPlan({
    duration: dur, bpm, master: 1, beds: fx ? beds : [], events: fx ? events : [],
    music: m ? { ...m, from: or(m.from, 0), to: or(m.to, dur), bpm: m.bpm ?? bpm, seed: m.seed ?? 1, dropAt: m.dropAt != null ? secs(m.dropAt) - or(m.from, 0) : undefined } : null,
  }, { warn: () => {} });
  const A = mk(sections[0], true), SR = A.sr || 48000;
  const rms = (X, a, b) => { let s2 = 0, n = 0; for (let i = Math.max(0, Math.floor(a * SR)); i < Math.min(X.L.length, Math.floor(b * SR)); i++) { s2 += X.L[i] * X.L[i] + X.R[i] * X.R[i]; n += 2; } return Math.sqrt(s2 / Math.max(1, n)); };
  for (let k = 1; k < sections.length; k++) {
    const m = sections[k], pm = sections[k - 1], Bm = mk(m, false);
    const s0 = or(m.from, 0), s1 = or(m.to, dur), p1 = or(pm.to, dur), p0 = Math.max(or(pm.from, 0), p1 - 3);
    const g = (rms(A, p0, p1) * (m.lift ?? 1.25)) / Math.max(1e-6, rms(Bm, s0, s1));
    for (let i = 0; i < A.L.length; i++) { A.L[i] += Bm.L[i] * g; A.R[i] += Bm.R[i] * g; }
  }
  const knee = 0.8, lim = (x) => { const a = Math.abs(x); return a <= knee ? x : Math.sign(x) * (knee + (1 - knee) * Math.tanh((a - knee) / (1 - knee))); };
  for (let i = 0; i < A.L.length; i++) { A.L[i] = lim(A.L[i]) * 0.97; A.R[i] = lim(A.R[i]) * 0.97; }
  return { L: A.L, R: A.R, sr: SR };
}

/* 16-bit PCM WAV; optional downsample (integer factor) for light previews */
export function wavBuffer(L, R, sr, { down = 1 } = {}) {
  const n = Math.floor(L.length / down), rate = Math.round(sr / down);
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0, o = 44; i < n; i++, o += 4) {
    let l = 0, r = 0;
    for (let k = 0; k < down; k++) { l += L[i * down + k]; r += R[i * down + k]; }
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round((l / down) * 32767))), o);
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round((r / down) * 32767))), o + 2);
  }
  return buf;
}
