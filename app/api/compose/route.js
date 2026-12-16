import { validatePlan } from '../../../engine/validate.mjs';
import { compilePlan } from '../../../engine/compile.mjs';
import { buildSound, wavBuffer } from '../../../engine/sound.mjs';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req) {
  try {
    const { plan } = await req.json();
    const p = validatePlan(plan);
    const first = compilePlan(p, { mode: 'preview', assetBase: '/engine/' });
    const s = buildSound(p, first.dur);
    const audioUrl = s ? 'data:audio/wav;base64,' + wavBuffer(s.L, s.R, s.sr, { down: 2 }).toString('base64') : null;
    const c = compilePlan(p, { mode: 'preview', assetBase: '/engine/', audioUrl });
    return Response.json({ html: c.html, dur: c.dur, bpm: c.bpm, plan: p });
  } catch (e) {
    return Response.json({ error: String(e?.message || e).slice(0, 400) }, { status: 400 });
  }
}
