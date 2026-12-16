import { Sandbox } from '@vercel/sandbox';
import { validatePlan } from '../../../engine/validate.mjs';
import { compilePlan } from '../../../engine/compile.mjs';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req) {
  try {
    const { plan } = await req.json();
    const p = validatePlan(plan);
    compilePlan(p, { mode: 'render' });
    const snap = process.env.WORKER_SNAPSHOT_ID;
    const app = process.env.WORKER_DIR || '/vercel/sandbox';
    const id = `job-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const sb = await Sandbox.create({
      name: id, persistent: false, resources: { vcpus: 4 }, timeout: 25 * 60 * 1000,
      source: snap ? { type: 'snapshot', snapshotId: snap } : { type: 'git', url: process.env.WORKER_REPO || 'https://github.com/ishanT3015/codereel.git', depth: 1 },
    });
    await sb.mkDir('/vercel/job').catch(() => {});
    await sb.writeFiles([
      { path: '/vercel/job/plan.json', content: Buffer.from(JSON.stringify(p)) },
      { path: '/vercel/job/status.json', content: Buffer.from(JSON.stringify({ state: snap ? 'starting' : 'setting up', pct: 0, at: Date.now() })) },
    ]);
    const script = `${snap ? '' : `bash ${app}/worker/setup.sh > /vercel/job/setup.log 2>&1 && `}cd ${app} && node worker/job.mjs /vercel/job > /vercel/job/job.log 2>&1`;
    await sb.runCommand({ cmd: 'bash', args: ['-lc', script], env: { BLOB_READ_WRITE_TOKEN: process.env.BLOB_READ_WRITE_TOKEN || '', CODEREEL_ROOT: app }, detached: true });
    return Response.json({ id });
  } catch (e) {
    return Response.json({ error: String(e?.message || e).slice(0, 400) }, { status: 500 });
  }
}
