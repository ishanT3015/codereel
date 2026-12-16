import { Sandbox } from '@vercel/sandbox';

export const runtime = 'nodejs';
export const maxDuration = 30;

async function readStatus(name, withLogs) {
  let sb;
  try { sb = await Sandbox.get({ name }); } catch { return { sb: null, st: { state: 'gone', message: 'This render is no longer running.' } }; }
  let st = { state: 'starting', pct: 0 };
  try { const buf = await sb.readFileToBuffer({ path: '/vercel/job/status.json' }); if (buf) st = JSON.parse(buf.toString()); } catch {}
  if (st.state === 'error' && withLogs) {
    for (const f of ['job.log', 'setup.log']) {
      try { const b = await sb.readFileToBuffer({ path: `/vercel/job/${f}` }); if (b) st[f] = b.toString().slice(-1200); } catch {}
    }
  }
  return { sb, st };
}

export async function GET(req, { params }) {
  const { id } = await params;
  if (!/^job-[a-z0-9-]+$/.test(id)) return Response.json({ state: 'error', message: 'Bad id' }, { status: 400 });
  const multi = id.match(/^(job-[a-z0-9]+-[a-z0-9]+)-b(\d+)$/);
  if (!multi) {
    const { sb, st } = await readStatus(id, true);
    if (sb && (st.state === 'done' || st.state === 'error')) await sb.stop().catch(() => {});
    return Response.json(st);
  }
  // Blender jobs run on several servers: add up their progress; part 0 makes the final video
  const base = multi[1], n = Number(multi[2]);
  const parts = await Promise.all(Array.from({ length: n }, (_, k) => readStatus(`${base}-p${k}`, true)));
  const done = parts.reduce((a, p) => a + (p.st.done || 0), 0), total = parts.reduce((a, p) => a + (p.st.total || 0), 0);
  const failed = parts.find((p) => p.st.state === 'error' || (p.st.state === 'gone' && p !== parts[0] && parts[0].st.state !== 'done'));
  const head = parts[0].st;
  let out;
  if (head.state === 'done') out = head;
  else if (failed) out = { state: 'error', message: failed.st.message || 'A render server stopped.', ...failed.st };
  else if (head.state === 'gone') out = head;
  else {
    const stage = parts.some((p) => ['starting', 'setting up'].includes(p.st.state)) && !done ? (parts.some((p) => p.st.state === 'setting up') ? 'setting up' : 'starting')
      : head.state === 'assembling' ? 'assembling' : head.state === 'voice' && !done ? 'voice' : 'rendering';
    out = { state: stage, pct: total ? Math.min(99, Math.round((100 * done) / total)) : 0, done, total, parts: n };
  }
  if (out.state === 'done' || out.state === 'error') await Promise.all(parts.map((p) => p.sb && p.sb.stop().catch(() => {})));
  return Response.json(out);
}
