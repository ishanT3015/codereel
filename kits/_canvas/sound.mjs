// Sound for the code-drawn kits, ported from each kit's render.py (numpy) to plain JS so the
// same sound plays in the browser preview and in the server render. Mono, 44.1 kHz, no samples.
function rngNormal(seed) {
  let s = seed >>> 0 || 1;
  const u = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let spare = null;
  const normal = () => { if (spare !== null) { const v = spare; spare = null; return v; } let a = 0, b = 0; while (a === 0) a = u(); b = u(); const r = Math.sqrt(-2 * Math.log(a)); spare = r * Math.sin(2 * Math.PI * b); return r * Math.cos(2 * Math.PI * b); };
  return { u, normal };
}
const TAU = Math.PI * 2;
function mk(n) { return new Float32Array(n); }
function put(out, sr, t, sig) { const i = Math.floor(t * sr); if (i < 0 || i >= out.length) return; const j = Math.min(out.length, i + sig.length); for (let k = i; k < j; k++) out[k] += sig[k - i]; }
function normalize(out) { let m = 0; for (let i = 0; i < out.length; i++) m = Math.max(m, Math.abs(out[i])); const d = Math.max(1, m / 0.9); if (d !== 1) for (let i = 0; i < out.length; i++) out[i] /= d; return out; }
function boxBlur(x, w) { const y = mk(x.length), h = Math.floor(w / 2); let acc = 0; for (let i = 0; i < x.length + h; i++) { if (i < x.length) acc += x[i]; if (i - w >= 0) acc -= x[i - w]; const o = i - h; if (o >= 0 && o < x.length) y[o] = acc / w; } return y; }

// ---------- bite-force: chomp / crack / fail
function bite(events, duration, sr) {
  const out = mk(Math.floor((duration + 1) * sr)), R = rngNormal(3);
  for (const e of events) {
    if (e.type === 'chomp') {
      const L = Math.floor(0.12 * sr), s = mk(L);
      for (let i = 0; i < L; i++) { const t = i / sr; s[i] = Math.sin(TAU * 90 * t) * Math.exp(-t * 35) * 0.8 + R.normal() * Math.exp(-t * 60) * 0.25; }
      put(out, sr, e.t, s);
    } else if (e.type === 'crack') {
      const L = Math.floor(0.5 * sr), s = mk(L), cr = mk(L);
      for (let b = 0; b < 28; b++) { const k = Math.floor(R.u() * 0.35 * sr), w = Math.floor(0.004 * sr), a = 0.5 + R.u() * 0.5; for (let i = 0; i < w && k + i < L; i++) cr[k + i] += a * (0.5 - 0.5 * Math.cos(TAU * i / (w - 1))); }
      for (let i = 0; i < L; i++) { const t = i / sr; s[i] = R.normal() * Math.exp(-t * 12) * 0.55 + cr[i] * 0.9 + Math.sin(TAU * 60 * t) * Math.exp(-t * 18) * 0.6; }
      put(out, sr, e.t, s);
    } else if (e.type === 'fail') {
      const L = Math.floor(0.35 * sr), s = mk(L); let ph = 0;
      for (let i = 0; i < L; i++) { const t = i / sr; ph += (320 - 180 * t / 0.35) / sr; s[i] = Math.sin(TAU * ph) * Math.exp(-t * 6) * 0.35; }
      put(out, sr, e.t, s);
    }
  }
  return normalize(out);
}

// ---------- mind-explained: low pad + whoosh + tick
function mind(events, duration, sr) {
  const n = Math.floor((duration + 1) * sr), out = mk(n), R = rngNormal(5);
  for (let i = 0; i < n; i++) { const t = i / sr; out[i] = (Math.sin(TAU * 55 * t) * 0.5 + Math.sin(TAU * 82.4 * t) * 0.3) * 0.035 * Math.min(1, Math.max(0, t / 1.5)) * Math.min(1, Math.max(0, (duration - t) / 1.0)); }
  for (const e of events) {
    if (e.type === 'whoosh') {
      const L = Math.floor(0.28 * sr), nz = mk(L); for (let i = 0; i < L; i++) nz[i] = R.normal();
      const b = boxBlur(nz, 18), s = mk(L); for (let i = 0; i < L; i++) { const t = i / sr; s[i] = b[i] * Math.sin(Math.PI * t / 0.28) ** 2 * 0.22; }
      put(out, sr, e.t - 0.08, s);
    } else if (e.type === 'tick') {
      const L = Math.floor(0.09 * sr), s = mk(L); for (let i = 0; i < L; i++) { const t = i / sr; s[i] = Math.sin(TAU * 1320 * t) * Math.exp(-t * 55) * 0.25; }
      put(out, sr, e.t, s);
    }
  }
  return normalize(out);
}

// ---------- pixel-mechanics: chiptune bed + mechanical SFX
function pixel(events, duration, sr, music = true) {
  const n = Math.floor((duration + 1) * sr), out = mk(n), R = rngNormal(11);
  if (music) {
    const chords = [[261.6, 329.6, 392.0], [220.0, 261.6, 329.6], [174.6, 220.0, 261.6], [196.0, 246.9, 293.7]], step = 0.125;
    let ph = 0, bph = 0, f = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr, bar = Math.floor(t / 2.0) % 4;
      if (i % 64 === 0) f = chords[bar][Math.floor(t / step) % 3];
      ph += f / sr; bph += chords[bar][0] / 2 / sr;
      const sq = Math.sign(Math.sin(TAU * ph)) * 0.05, env = 0.6 + 0.4 * (1 - (t % step) / step), bass = Math.sign(Math.sin(TAU * bph)) * 0.035;
      out[i] = (sq * env + bass) * Math.min(1, Math.max(0, t / 0.5)) * Math.min(1, Math.max(0, (duration - t) / 0.6));
    }
  }
  for (const e of events) {
    let L, s, ph = 0;
    switch (e.type) {
      case 'click': L = Math.floor(0.05 * sr); s = mk(L); for (let i = 0; i < L; i++) { const t = i / sr; s[i] = R.normal() * Math.exp(-t * 140) * 0.5 + Math.sin(TAU * 2200 * t) * Math.exp(-t * 90) * 0.3; } break;
      case 'snap': L = Math.floor(0.3 * sr); s = mk(L); for (let i = 0; i < L; i++) { const t = i / sr; s[i] = R.normal() * Math.exp(-t * 45) * 0.8 + Math.sin(TAU * 140 * t) * Math.exp(-t * 25) * 0.7; } break;
      case 'boing': L = Math.floor(0.5 * sr); s = mk(L); for (let i = 0; i < L; i++) { const t = i / sr; ph += (180 + 90 * Math.sin(TAU * 9 * t) * Math.exp(-t * 4)) / sr; s[i] = Math.sin(TAU * ph) * Math.exp(-t * 5) * 0.4; } break;
      case 'squeak': L = Math.floor(0.18 * sr); s = mk(L); for (let i = 0; i < L; i++) { const t = i / sr; ph += (2400 + 900 * Math.sin(Math.PI * t / 0.18)) / sr; s[i] = Math.sign(Math.sin(TAU * ph)) * Math.sin(Math.PI * t / 0.18) * 0.12; } break;
      case 'whoosh': { L = Math.floor(0.3 * sr); const nz = mk(L); for (let i = 0; i < L; i++) nz[i] = R.normal(); const b = boxBlur(nz, 20); s = mk(L); for (let i = 0; i < L; i++) { const t = i / sr; s[i] = b[i] * Math.sin(Math.PI * t / 0.3) ** 2 * 0.5; } break; }
      case 'hiss': L = Math.floor(0.8 * sr); s = mk(L); for (let i = 0; i < L; i++) { const t = i / sr; s[i] = R.normal() * 0.12 * Math.min(1, t / 0.05) * Math.exp(-t * 2); } break;
      case 'ding': L = Math.floor(0.6 * sr); s = mk(L); for (let i = 0; i < L; i++) { const t = i / sr; s[i] = (Math.sin(TAU * 1318 * t) + 0.5 * Math.sin(TAU * 1976 * t)) * Math.exp(-t * 6) * 0.25; } break;
      default: continue;
    }
    put(out, sr, e.t, s);
  }
  return normalize(out);
}

export const SOUND = { 'bite-force': bite, 'mind-explained': mind, 'pixel-mechanics': pixel };
export function synth(kit, events, duration, sr = 44100, opts = {}) { const f = SOUND[kit]; return f ? f(events || [], duration, sr, opts.music !== false) : mk(Math.floor((duration + 1) * sr)); }
// 16-bit mono WAV bytes (Uint8Array) — works in Node and the browser
export function wav(samples, sr = 44100) {
  const n = samples.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return new Uint8Array(buf);
}
