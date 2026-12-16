// AI-picture styles (story-toon, ricks-clips, zackd, ps2-sitcom, mildly): one picture per shot from an
// image model through AI Gateway, narration with Kokoro, then the kit's own assemble.py.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { run, probeDur } from './util.mjs';
import { speak } from './tts.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const MODEL = process.env.IMAGE_MODEL || 'bfl/flux-2-pro';

async function image(prompt) {
  const key = process.env.AI_GATEWAY_API_KEY;
  if (!key) throw new Error('No AI Gateway access on this render server.');
  const call = (body) => fetch('https://ai-gateway.vercel.sh/v1/images/generations', { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  let r = await call({ model: MODEL, prompt, n: 1, size: '768x1344', providerOptions: { blackForestLabs: { outputFormat: 'jpeg', aspectRatio: '9:16' } } });
  if (r.status === 400) r = await call({ model: MODEL, prompt, n: 1 });
  if (!r.ok) throw new Error(`image model error ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const j = await r.json();
  const b64 = j.data?.[0]?.b64_json;
  if (!b64) throw new Error('image model returned no picture');
  return Buffer.from(b64, 'base64');
}

const CAST_VOICES = ['am_adam', 'af_bella', 'am_michael', 'af_nicole', 'bm_george', 'af_sarah', 'am_eric', 'bf_emma'];

// a still picture -> a short clip with a slow push-in (for kits whose assembler wants video clips)
async function stillToClip(img, out, secs) {
  const frames = Math.max(1, Math.round(secs * 30));
  await run('ffmpeg', ['-y', '-v', 'error', '-loop', '1', '-framerate', '30', '-i', img, '-vf',
    `scale=1188:2112,zoompan=z='min(1+0.0009*on,1.08)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=30,format=yuv420p`,
    '-frames:v', String(frames), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', out]);
}

// PS2 Sitcom: one line of dialogue per shot, a different voice per character, the kit's own script.json assembler
async function renderSitcom(plan, outFile, { onProgress }, work, kit) {
  const lines = plan.lines.slice(0, 24), total = lines.length * 2 + 1;
  let done = 0;
  const voices = {};
  for (const l of lines) if (!(l.speaker in voices)) voices[l.speaker] = CAST_VOICES[Object.keys(voices).length % CAST_VOICES.length];
  fs.mkdirSync(path.join(work, 'shots')); fs.mkdirSync(path.join(work, 'voice'));
  const items = [];
  for (const [i, l] of lines.entries()) {
    const n = String(i + 1).padStart(2, '0');
    const a = await speak(l.text, path.join(work, 'voice', n + '.wav'), { voice: voices[l.speaker] });
    onProgress({ done: ++done, total, stage: 'voice' });
    fs.writeFileSync(path.join(work, 'shots', n + '.jpg'), await image(l.image_prompt || l.text));
    await stillToClip(path.join(work, 'shots', n + '.jpg'), path.join(work, 'shots', n + '.mp4'), a.seconds + 0.4);
    onProgress({ done: ++done, total, stage: 'pictures' });
    items.push({ speaker: l.speaker, text: l.text, clip: `shots/${n}.mp4`, audio: `voice/${n}.wav` });
  }
  const name = String(plan.title || 'sitcom').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'sitcom';
  fs.writeFileSync(path.join(work, 'script.json'), JSON.stringify({ name, format: 'vertical', lines: items }));
  await run('python3', [path.join(kit, 'scripts/assemble.py'), path.join(work, 'script.json')], { cwd: work });
  fs.copyFileSync(path.join(work, 'out', name + '.mp4'), outFile);
  return { dur: await probeDur(outFile) };
}

export async function renderPictures(plan, outFile, { onProgress }) {
  const id = plan.style, kit = path.join(ROOT, 'kits', id);
  if (id === 'ps2-sitcom') return renderSitcom(plan, outFile, { onProgress }, fs.mkdtempSync(path.join(os.tmpdir(), id + '-')), kit);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), id + '-'));
  const clips = path.join(work, 'clips');
  fs.mkdirSync(clips);
  const shots = plan.shots.slice(0, 30);
  const total = shots.length + 2;
  let done = 0;
  // 4 pictures at a time
  const queue = shots.map((s, i) => [s, i]);
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (queue.length) {
      const [s, i] = queue.shift();
      const buf = await image(s.image_prompt || s.line);
      fs.writeFileSync(path.join(clips, String(i + 1).padStart(2, '0') + '.jpg'), buf);
      onProgress({ done: ++done, total, stage: 'pictures' });
    }
  }));
  const vo = path.join(work, 'vo.wav');
  await speak(plan.script || shots.map((s) => s.line).join(' '), vo, { style: id });
  onProgress({ done: ++done, total, stage: 'voice' });
  fs.writeFileSync(path.join(work, 'story.md'), '## Script\n' + (plan.script || shots.map((s) => s.line).join(' ')) + '\n');
  fs.writeFileSync(path.join(work, 'shots.json'), JSON.stringify(shots));
  const args = [path.join(kit, 'scripts/assemble.py'), '--clips', clips, '--vo', vo, '--script', path.join(work, 'story.md'), '--shots', path.join(work, 'shots.json'), '--out', outFile];
  await run('python3', args, { cwd: work });
  onProgress({ done: total, total, stage: 'assembling' });
  return { dur: await probeDur(outFile) };
}
