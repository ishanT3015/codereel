import { writePlan, sample } from '../../../lib/writers.mjs';
import { STYLE } from '../../../lib/styles.mjs';

export const runtime = 'nodejs';
export const maxDuration = 120;

function samplePlan(style) {
  const st = STYLE[style];
  const s = sample(style);
  if (st.kind === 'ai') return { style, kind: st.kind, director: 'sample', script: s, note: 'Sample story from the kit. Pictures for this style come from an image model, which needs the AI director on.' };
  return { style, kind: st.kind, director: 'sample', spec: s, script: st.sampleScript, note: "This style's own sample." };
}

async function handle({ style, prompt, seconds, useSample }) {
  if (!STYLE[style]) return Response.json({ error: 'Pick a style.' }, { status: 400 });
  if (useSample) return Response.json(samplePlan(style));
  const plan = await writePlan({ style, prompt, seconds: Math.max(15, Math.min(90, Number(seconds) || 30)) });
  return Response.json(plan);
}

export async function POST(req) {
  try { return await handle(await req.json()); }
  catch (e) { return Response.json({ error: String(e?.message || e).slice(0, 500) }, { status: 500 }); }
}
// quick checks: /api/plan?style=bite-force&prompt=which%20animal%20can%20break%20a%20laptop  or  &sample=1
export async function GET(req) {
  const q = new URL(req.url).searchParams;
  try { return await handle({ style: q.get('style'), prompt: q.get('prompt'), seconds: q.get('seconds'), useSample: !!q.get('sample') }); }
  catch (e) { return Response.json({ error: String(e?.message || e).slice(0, 500) }, { status: 500 }); }
}
