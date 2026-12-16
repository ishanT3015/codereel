import { Sandbox } from '@vercel/sandbox';

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function GET(req, { params }) {
  const { id } = await params;
  if (!/^job-[a-z0-9-]+$/.test(id)) return Response.json({ state: 'error', message: 'Bad id' }, { status: 400 });
  let sb;
  try { sb = await Sandbox.get({ name: id }); } catch { return Response.json({ state: 'gone', message: 'This render is no longer running.' }); }
  let st = { state: 'starting', pct: 0 };
  try { const buf = await sb.readFileToBuffer({ path: '/vercel/job/status.json' }); if (buf) st = JSON.parse(buf.toString()); } catch {}
  if (st.state === 'error') {
    for (const f of ['job.log', 'setup.log']) {
      try { const b = await sb.readFileToBuffer({ path: `/vercel/job/${f}` }); if (b) st[f] = b.toString().slice(-1200); } catch {}
    }
  }
  if (st.state === 'done' || st.state === 'error') await sb.stop().catch(() => {});
  return Response.json(st);
}
