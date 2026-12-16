import { Sandbox } from '@vercel/sandbox';
import { validatePlan } from '../../../engine/validate.mjs';
import { compilePlan } from '../../../engine/compile.mjs';
import { rulesDirector, carTemplate } from '../../../engine/director/rules.mjs';

export const runtime = 'nodejs';
export const maxDuration = 60;

import fs from 'node:fs';
import path from 'node:path';

// quick checks: /api/render?example=discipline, or /api/render?prompt=stay%20hungry&style=auto&seconds=15
export async function GET(req) {
  const q = new URL(req.url).searchParams, ex = q.get('example'), prompt = q.get('prompt');
  if (prompt) {
    const style = q.get('style') || 'auto', seconds = Number(q.get('seconds')) || 15;
    return start(style === 'car' ? carTemplate(prompt) : rulesDirector({ prompt, style, seconds }));
  }
  if (!ex || !/^[a-z-]+$/.test(ex)) return Response.json({ error: 'use ?example=discipline or ?prompt=…' }, { status: 400 });
  const plan = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'engine/examples', ex + '.json'), 'utf8'));
  return start(plan);
}

export async function POST(req) {
  try {
    const { plan } = await req.json();
    return start(plan);
  } catch (e) {
    return Response.json({ error: String(e?.message || e).slice(0, 400) }, { status: 500 });
  }
}

async function start(plan) {
  try {
    const p = validatePlan(plan);
    compilePlan(p, { mode: 'render' });
    const snap = process.env.WORKER_SNAPSHOT_ID;
    const app = process.env.WORKER_DIR || '/vercel/sandbox';
    const id = `job-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const gitSource = { type: 'git', url: process.env.WORKER_REPO || 'https://github.com/ishanT3015/codereel.git', depth: 1 };
    const base = { name: id, persistent: false, resources: { vcpus: 4 }, timeout: 8 * 60 * 1000 } // a render takes ~90 s; a job left unpolled shuts itself down after 8 min;
    let sb, fromSnap = !!snap;
    try {
      sb = await Sandbox.create({ ...base, source: snap ? { type: 'snapshot', snapshotId: snap } : gitSource });
    } catch (e) {
      if (!snap) throw e;
      fromSnap = false; // snapshot expired or missing: set the worker up from the repo instead
      sb = await Sandbox.create({ ...base, source: gitSource });
    }
    await sb.mkDir('/vercel/job').catch(() => {});
    await sb.writeFiles([
      { path: '/vercel/job/plan.json', content: Buffer.from(JSON.stringify(p)) },
      { path: '/vercel/job/status.json', content: Buffer.from(JSON.stringify({ state: fromSnap ? 'starting' : 'setting up', pct: 0, at: Date.now() })) },
    ]);
    const update = `cd ${app} && (git fetch -q --depth 1 origin main && git reset -q --hard origin/main) > /vercel/job/update.log 2>&1; `;
    const script = `${fromSnap ? update : `bash ${app}/worker/setup.sh > /vercel/job/setup.log 2>&1 && `}cd ${app} && node worker/job.mjs /vercel/job > /vercel/job/job.log 2>&1`;
    await sb.runCommand({ cmd: 'bash', args: ['-lc', script], env: { BLOB_READ_WRITE_TOKEN: process.env.BLOB_READ_WRITE_TOKEN || '', CODEREEL_ROOT: app }, detached: true });
    return Response.json({ id });
  } catch (e) {
    return Response.json({ error: String(e?.message || e).slice(0, 400) }, { status: 500 });
  }
}
