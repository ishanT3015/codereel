// Runs inside a render server: reads /vercel/job/plan.json, renders with the style's kit, uploads the MP4.
import fs from 'node:fs';
import path from 'node:path';
import { put } from '@vercel/blob';
import { STYLE } from '../lib/styles.mjs';

const dir = process.argv[2] || '/vercel/job';
const payload = JSON.parse(fs.readFileSync(path.join(dir, 'plan.json'), 'utf8'));
const t0 = Date.now();
const status = (state, extra = {}) => fs.writeFileSync(path.join(dir, 'status.json'), JSON.stringify({ state, ...extra, at: Date.now() }));
const token = process.env.BLOB_READ_WRITE_TOKEN;

async function upload(file, plan) {
  status('uploading', { pct: 100 });
  const buf = fs.readFileSync(file);
  const name = String(plan.spec?.name || plan.title || plan.style).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50) || plan.style;
  const blob = await put(`reels/${plan.style}/${name}.mp4`, buf, { access: 'public', contentType: 'video/mp4', addRandomSuffix: true, token });
  return { url: blob.url, bytes: buf.length };
}

try {
  if (payload.part !== undefined) {
    // one slice of a Blender job (see worker/blender.mjs)
    const { renderBlenderPart } = await import('./blender.mjs');
    const r = await renderBlenderPart(payload, { status });
    if (r) { const u = await upload(r.file, payload.plan); status('done', { pct: 100, ...u, secs: Math.round((Date.now() - t0) / 1000), dur: r.dur }); }
  } else {
    const plan = payload, st = STYLE[plan.style];
    const out = path.join(dir, 'out.mp4');
    const onProgress = ({ done, total, stage }) => status(stage || 'rendering', { pct: Math.round((100 * done) / Math.max(1, total)), done, total });
    status('rendering', { pct: 0 });
    let info = {};
    if (st.kind === 'canvas') info = await (await import('./canvas.mjs')).renderCanvas(plan.style, plan.spec, out, { onProgress });
    else info = await (await import('./pictures.mjs')).renderPictures(plan, out, { onProgress });
    const u = await upload(out, plan);
    status('done', { pct: 100, ...u, secs: Math.round((Date.now() - t0) / 1000), dur: info.dur });
  }
} catch (e) {
  console.error(e);
  status('error', { message: String(e?.message || e).slice(0, 600) });
}
