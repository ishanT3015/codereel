#!/usr/bin/env node
// node bin/make.mjs plan.json [--out dir] [--render out.mp4] [--snap 1.2,3.4] [--workers 4] [--quality looks]
// Writes a HyperFrames project (index.html + assets) from a plan and optionally renders it.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { compilePlan } from '../engine/compile.mjs';
import { buildSound, wavBuffer } from '../engine/sound.mjs';
import { validatePlan } from '../engine/validate.mjs';
import { ROOT } from '../engine/fonts.mjs';

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1]; };

export async function buildProject(planIn, dir, { trusted = false, onProgress = () => {} } = {}) {
  const plan = validatePlan(planIn, { allowPlate: trusted });
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'assets/fonts'), { recursive: true });
  const hasSound = plan.sound && plan.sound.music && plan.sound.music.length;
  const c = compilePlan(plan, { mode: 'render', assetBase: 'assets/', audioUrl: hasSound ? 'assets/audio.wav' : null, plateUrl: plan.plate || plan.template ? 'assets/plate.mp4' : null });
  fs.writeFileSync(path.join(dir, 'index.html'), c.html);
  for (const f of ['core.css', 'cr.js']) fs.copyFileSync(path.join(ROOT, 'engine/runtime', f), path.join(dir, 'assets', f));
  fs.copyFileSync(path.join(ROOT, 'node_modules/gsap/dist/gsap.min.js'), path.join(dir, 'assets/gsap.min.js'));
  for (const f of c.fonts) fs.copyFileSync(f.abs, path.join(dir, 'assets/fonts', f.name));
  if (plan.template) fs.copyFileSync(path.join(ROOT, 'engine/templates', `${plan.template}.mp4`), path.join(dir, 'assets/plate.mp4'));
  else if (plan.plate && trusted) fs.copyFileSync(path.resolve(ROOT, plan.plate.src), path.join(dir, 'assets/plate.mp4'));
  onProgress({ state: 'sound', pct: 3 });
  if (hasSound) {
    const s = buildSound(plan, c.dur);
    fs.writeFileSync(path.join(dir, 'assets/audio.wav'), wavBuffer(s.L, s.R, s.sr));
  }
  fs.writeFileSync(path.join(dir, 'hyperframes.json'), JSON.stringify({ paths: { blocks: 'compositions', components: 'compositions/components', assets: 'assets' } }));
  return { plan, ...c };
}

export function render(dir, out, { workers = 4, quality = 'looks', onProgress = () => {} } = {}) {
  const hf = path.join(ROOT, 'node_modules/.bin/hyperframes');
  return new Promise((resolve, reject) => {
    const p = spawn(hf, ['render', dir, '-q', quality, '-w', String(workers), '--fps', '30', '-o', out], { env: { ...process.env, HYPERFRAMES_TELEMETRY: '0' } });
    let tail = '';
    const onData = (b) => {
      const s = String(b);
      tail = (tail + s).slice(-4000);
      for (const m of s.matchAll(/@hf-progress (\{[^\n]*\})/g)) { try { const j = JSON.parse(m[1]); onProgress({ state: 'rendering', pct: Math.round(5 + (j.pct || 0) * 0.9), done: j.done, total: j.total }); } catch {} }
    };
    p.stdout.on('data', onData); p.stderr.on('data', onData);
    p.on('close', (code) => (code === 0 && fs.existsSync(out) ? resolve(out) : reject(new Error('render failed: ' + tail.slice(-800)))));
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const plan = JSON.parse(fs.readFileSync(args[0], 'utf8'));
  const dir = path.resolve(flag('--out', path.join(ROOT, 'projects', plan.id || 'reel')));
  const r = await buildProject(plan, dir, { trusted: true });
  console.log(`project: ${dir} (${r.dur}s, ${r.items} items, ${r.hits} hits)`);
  const snap = flag('--snap');
  if (snap) spawnSync(path.join(ROOT, 'node_modules/.bin/hyperframes'), ['snapshot', dir, '--at', snap, '--no-end', '-o', path.join(dir, 'snaps')], { stdio: 'inherit', env: { ...process.env, HYPERFRAMES_TELEMETRY: '0' } });
  const out = flag('--render');
  if (out) {
    let last = -1;
    await render(dir, path.resolve(out), { workers: +flag('--workers', 4), quality: flag('--quality', 'looks'), onProgress: (p) => { if (p.pct !== last) { last = p.pct; process.stdout.write(`\r${p.pct}% `); } } });
    console.log('\nrendered', out);
  }
}
