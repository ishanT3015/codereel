import { Sandbox } from '@vercel/sandbox';
import { getVercelOidcToken } from '@vercel/oidc';
import { STYLE } from '../../../lib/styles.mjs';
import { writePlan, sample } from '../../../lib/writers.mjs';

export const runtime = 'nodejs';
export const maxDuration = 60;

// minutes a render server may live, by kind (Hobby allows 45)
const MINUTES = { canvas: 8, blender: 44, ai: 20 };

function check(plan) {
  const st = STYLE[plan?.style];
  if (!st) return 'Unknown style.';
  if (plan.needsAI) return plan.note || 'This style needs the AI director.';
  if ((st.kind === 'canvas' || st.kind === 'blender') && (!plan.spec || typeof plan.spec !== 'object')) return 'The plan has no spec to render.';
  if (st.kind === 'ai' && (!Array.isArray(plan.shots) || !plan.shots.length)) return 'This style makes its pictures with an image model, which needs the AI director on. Nothing to render yet.';
  return null;
}

// Vercel answers 402 when the plan's sandbox time is used up; say that plainly instead of a raw error
function failed(e) {
  const m = String(e?.message || e);
  if (/usage limit|status code 402|upgrade to a pro plan/i.test(m)) {
    const d = m.match(/reset on (\d{4}-\d{2}-\d{2})/);
    const when = d ? new Date(d[1] + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'the start of next month';
    return Response.json({ limit: true, error: `The render servers are out of free time for this month (Vercel Hobby limit). They come back on ${when}, or right away if the Vercel team moves to Pro. Code styles can still be saved with "Save video", which records in your browser.` }, { status: 503 });
  }
  return Response.json({ error: m.slice(0, 400) }, { status: 500 });
}

export async function POST(req) {
  try { const { plan } = await req.json(); return await start(plan); }
  catch (e) { return failed(e); }
}

// quick checks: /api/render?style=bite-force&sample=1  or  /api/render?style=bite-force&prompt=...
export async function GET(req) {
  const q = new URL(req.url).searchParams, style = q.get('style');
  if (!STYLE[style]) return Response.json({ error: 'use ?style=<id>&sample=1 or &prompt=...' }, { status: 400 });
  try {
    const plan = q.get('prompt') ? await writePlan({ style, prompt: q.get('prompt'), seconds: Number(q.get('seconds')) || 30 })
      : { style, kind: STYLE[style].kind, director: 'sample', spec: sample(style), script: q.get('script') || undefined };
    return await start(plan);
  } catch (e) { return failed(e); }
}

// split shots into n groups with about the same number of frames each
function groups(shots, n) {
  const g = Array.from({ length: n }, () => ({ ids: [], load: 0 }));
  shots.map((s, i) => [i + 1, Number(s.duration) || 2]).sort((a, b) => b[1] - a[1]).forEach(([k, d]) => {
    const tgt = g.slice().sort((a, b) => a.load - b.load)[0]; tgt.ids.push(k); tgt.load += d;
  });
  return g.map((x) => x.ids.sort((a, b) => a - b));
}

async function makeServer(name, kind, minutes, snap, gitSource) {
  const base = { name, persistent: false, resources: { vcpus: 4 }, timeout: minutes * 60 * 1000 };
  try { return { sb: await Sandbox.create({ ...base, source: snap ? { type: 'snapshot', snapshotId: snap } : gitSource }), fromSnap: !!snap }; }
  catch (e) { if (!snap) throw e; return { sb: await Sandbox.create({ ...base, source: gitSource }), fromSnap: false }; }
}

async function launch(sb, fromSnap, payload, env, app) {
  await sb.mkDir('/vercel/job').catch(() => {});
  await sb.writeFiles([
    { path: '/vercel/job/plan.json', content: Buffer.from(JSON.stringify(payload)) },
    { path: '/vercel/job/status.json', content: Buffer.from(JSON.stringify({ state: fromSnap ? 'starting' : 'setting up', pct: 0, at: Date.now() })) },
  ]);
  const update = `cd ${app} && (git fetch -q --depth 1 origin main && git reset -q --hard origin/main) > /vercel/job/update.log 2>&1; `;
  const script = `${fromSnap ? update : `bash ${app}/worker/setup.sh > /vercel/job/setup.log 2>&1 && `}cd ${app} && node worker/job.mjs /vercel/job > /vercel/job/job.log 2>&1`;
  await sb.runCommand({ cmd: 'bash', args: ['-lc', script], env, detached: true });
}

async function startBlender(plan, id, snap, gitSource, app, env) {
  const shots = plan.spec.shots || [];
  const want = Math.max(1, Math.min(6, shots.length));
  const made = [];
  for (let k = 0; k < want; k++) {
    try { made.push(await makeServer(`${id}-p${k}`, 'blender', MINUTES.blender, snap, gitSource)); }
    catch (e) { if (!made.length) throw e; break; } // plan limits: use the servers we got
  }
  const parts = made.length, g = groups(shots, parts);
  await Promise.all(made.map(({ sb, fromSnap }, k) => launch(sb, fromSnap, { plan, job: id, part: k, parts, shots: g[k] }, env, app)));
  return Response.json({ id: `${id}-b${parts}`, kind: 'blender', parts });
}

async function start(plan) {
  const bad = check(plan);
  if (bad) return Response.json({ error: bad }, { status: 409 });
  const kind = STYLE[plan.style].kind;
  if (kind === 'blender') {
    const id = `job-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const gitSource = { type: 'git', url: process.env.WORKER_REPO || 'https://github.com/ishanT3015/codereel.git', depth: 1 };
    return startBlender(plan, id, process.env.WORKER_SNAPSHOT_ID, gitSource, process.env.WORKER_DIR || '/vercel/sandbox', { BLOB_READ_WRITE_TOKEN: process.env.BLOB_READ_WRITE_TOKEN || '', CODEREEL_ROOT: process.env.WORKER_DIR || '/vercel/sandbox' });
  }
  const snap = process.env.WORKER_SNAPSHOT_ID;
  const app = process.env.WORKER_DIR || '/vercel/sandbox';
  const id = `job-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const gitSource = { type: 'git', url: process.env.WORKER_REPO || 'https://github.com/ishanT3015/codereel.git', depth: 1 };
  const base = { name: id, persistent: false, resources: { vcpus: kind === 'blender' ? 8 : 4 }, timeout: MINUTES[kind] * 60 * 1000 };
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
    { path: '/vercel/job/plan.json', content: Buffer.from(JSON.stringify(plan)) },
    { path: '/vercel/job/status.json', content: Buffer.from(JSON.stringify({ state: fromSnap ? 'starting' : 'setting up', pct: 0, at: Date.now() })) },
  ]);
  const env = { BLOB_READ_WRITE_TOKEN: process.env.BLOB_READ_WRITE_TOKEN || '', CODEREEL_ROOT: app };
  if (kind === 'ai') { try { env.AI_GATEWAY_API_KEY = process.env.AI_GATEWAY_API_KEY || (await getVercelOidcToken()); } catch {} }
  const update = `cd ${app} && (git fetch -q --depth 1 origin main && git reset -q --hard origin/main) > /vercel/job/update.log 2>&1; `;
  const script = `${fromSnap ? update : `bash ${app}/worker/setup.sh > /vercel/job/setup.log 2>&1 && `}cd ${app} && node worker/job.mjs /vercel/job > /vercel/job/job.log 2>&1`;
  await sb.runCommand({ cmd: 'bash', args: ['-lc', script], env, detached: true });
  return Response.json({ id, kind });
}
