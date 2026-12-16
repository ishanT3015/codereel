// Narration on the render server with Kokoro (open model, runs on CPU, no account needed).
import fs from 'node:fs';
import { wav } from '../kits/_canvas/sound.mjs';

const VOICES = { 'cartoon-story': 'am_michael', 'blocky-town': 'am_puck', 'story-toon': 'bm_george', 'ricks-clips': 'am_michael', zackd: 'am_eric', 'ps2-sitcom': 'am_adam', mildly: 'am_michael' };
let tts = null;

export async function speak(text, outWav, { style, voice, speed = 1 } = {}) {
  const { KokoroTTS } = await import('kokoro-js');
  tts ||= await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
  const v = voice || VOICES[style] || 'am_michael';
  const sentences = String(text).replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  const parts = [];
  let sr = 24000;
  for (const s of sentences) {
    const a = await tts.generate(s, { voice: v, speed });
    sr = a.sampling_rate;
    parts.push(a.audio, new Float32Array(Math.round(sr * 0.22)));
  }
  const n = parts.reduce((k, p) => k + p.length, 0), all = new Float32Array(n);
  let o = 0;
  for (const p of parts) { all.set(p, o); o += p.length; }
  fs.writeFileSync(outWav, wav(all, sr));
  return { seconds: n / sr };
}
