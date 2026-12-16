// Runs inside a Vercel Sandbox: plan.json -> MP4 -> Vercel Blob. Progress goes to status.json.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildProject, render } from '../bin/make.mjs';

const jobDir = process.argv[2] || '/vercel/job';
const statusFile = path.join(jobDir, 'status.json');
const status = (o) => fs.writeFileSync(statusFile, JSON.stringify({ ...o, at: Date.now() }));

try {
  status({ state: 'starting', pct: 1 });
  const plan = JSON.parse(fs.readFileSync(path.join(jobDir, 'plan.json'), 'utf8'));
  const dir = path.join(jobDir, 'project');
  const t0 = Date.now();
  const built = await buildProject(plan, dir, { onProgress: status });
  status({ state: 'rendering', pct: 5 });
  const out = path.join(jobDir, 'out.mp4');
  await render(dir, out, { workers: Math.max(1, os.cpus().length), onProgress: status });
  status({ state: 'uploading', pct: 97 });
  const { put } = await import('@vercel/blob');
  const buf = fs.readFileSync(out);
  const blob = await put(`reels/${(plan.id || 'reel').slice(0, 40)}.mp4`, buf, { access: 'public', contentType: 'video/mp4', addRandomSuffix: true, token: process.env.BLOB_READ_WRITE_TOKEN });
  status({ state: 'done', pct: 100, url: blob.url, bytes: buf.length, secs: Math.round((Date.now() - t0) / 1000), dur: built.dur });
} catch (e) {
  status({ state: 'error', message: String((e && e.message) || e).slice(0, 1500) });
  process.exitCode = 1;
}
