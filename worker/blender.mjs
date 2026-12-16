// Blender styles (cartoon-story, blocky-town). One render server renders a slice of the shots with the kit's
// own render_shorts.py and uploads the clips; part 0 also makes the narration, waits for every clip,
// and runs the kit's assemble.py (captions + voice) to make the final MP4.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { put, list } from '@vercel/blob';
import { run, probeDur } from './util.mjs';
import { speak } from './tts.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const RES = process.env.BLENDER_RES || '432x768';
const SAMPLES = Number(process.env.BLENDER_SAMPLES || 12);

export function prepareSpec(spec) {
  const s = JSON.parse(JSON.stringify(spec));
  s.engine = 'CYCLES';
  s.samples = Math.min(Number(s.samples) || SAMPLES, SAMPLES);
  s.fps = Math.min(Number(s.fps) || 24, 24);
  return s;
}

export async function renderBlenderPart({ plan, job, part, parts, shots }, { status }) {
  const id = plan.style, kit = path.join(ROOT, 'kits', id);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), `${id}-p${part}-`));
  const spec = prepareSpec(plan.spec);
  const specPath = path.join(work, 'spec.json');
  fs.writeFileSync(specPath, JSON.stringify(spec));
  const fps = spec.fps, token = process.env.BLOB_READ_WRITE_TOKEN;
  const frames = (k) => Math.round((spec.shots[k - 1]?.duration || 2) * fps);
  const mine = shots, total = mine.reduce((a, k) => a + frames(k), 0);
  let done = 0;
  const prog = () => status('rendering', { done, total, pct: Math.round((100 * done) / Math.max(1, total)) });

  // narration first on part 0 (a few seconds), so a voice problem shows up early
  let vo = null;
  if (part === 0 && plan.script) {
    status('voice', { done: 0, total });
    vo = path.join(work, 'vo.wav');
    await speak(plan.script, vo, { style: id });
  }
  for (const k of mine) {
    await run('blender', ['-b', '-P', path.join(kit, 'scripts/render_shorts.py'), '--', specPath, '--shot', String(k), '--res', RES, '--engine', 'CYCLES', '--samples', String(spec.samples), '--out', path.join(work, 'out')],
      { onLine: (l) => { if (/Saved: '.*\/frames\//.test(l)) { done++; if (done % 4 === 0) prog(); } } });
    const clip = path.join(work, 'out', 'clips', String(k).padStart(2, '0') + '.mp4');
    if (!fs.existsSync(clip)) throw new Error(`shot ${k} produced no clip`);
    // Ubuntu's Blender has no OpenImageDenoise, so the kit's use_denoising does nothing and Cycles grain stays.
    // Non-local means cleans it (tested against hqdn3d, fftdnoiz and 48 spp: only nlmeans gets flat walls and faces
    // without smearing eyes and outlines). About 0.2 s per frame at 432x768.
    const clean = clip.replace(/\.mp4$/, '.clean.mp4');
    await run('ffmpeg', ['-y', '-v', 'error', '-i', clip, '-vf', process.env.BLENDER_DENOISE || 'nlmeans=s=10:p=7:pc=5:r=15:rc=9', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', clean]);
    await put(`jobs/${job}/clips/${String(k).padStart(2, '0')}.mp4`, fs.readFileSync(clean), { access: 'public', contentType: 'video/mp4', addRandomSuffix: false, allowOverwrite: true, token });
    prog();
  }
  if (part !== 0) { status('done-part', { done: total, total, pct: 100 }); return null; }

  // part 0: wait for every clip, then assemble
  const need = spec.shots.length, clips = path.join(work, 'all');
  fs.mkdirSync(clips, { recursive: true });
  status('waiting', { done: total, total, pct: 100 });
  for (let tries = 0; ; tries++) {
    const { blobs } = await list({ prefix: `jobs/${job}/clips/`, token });
    if (blobs.length >= need) {
      for (const b of blobs) fs.writeFileSync(path.join(clips, path.basename(b.pathname)), Buffer.from(await (await fetch(b.url)).arrayBuffer()));
      break;
    }
    if (tries > 240) throw new Error(`only ${blobs.length} of ${need} shots arrived`);
    await new Promise((r) => setTimeout(r, 8000));
  }
  status('assembling', { pct: 100 });
  const out = path.join(work, 'final.mp4');
  if (vo) {
    fs.writeFileSync(path.join(work, 'story.md'), '## Script\n' + plan.script + '\n');
    const shotsPath = path.join(work, 'shots.json'); // the assembler wants the list of shots, not the whole spec
    fs.writeFileSync(shotsPath, JSON.stringify(spec.shots));
    const look = id === 'blocky-town' ? ['--color', 'F5D547', '--words', '1', '--ypos', '0.62'] : [];
    await run('python3', [path.join(kit, 'scripts/assemble.py'), '--clips', clips, '--vo', vo, '--script', path.join(work, 'story.md'), '--shots', shotsPath, '--out', out, ...look]);
  } else {
    const listFile = path.join(work, 'list.txt');
    fs.writeFileSync(listFile, fs.readdirSync(clips).filter((f) => f.endsWith('.mp4')).sort().map((f) => `file '${path.join(clips, f)}'`).join('\n'));
    await run('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', listFile, '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-shortest',
      '-vf', 'scale=1080:1920:flags=lanczos', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', out]);
  }
  return { file: out, dur: await probeDur(out) };
}
