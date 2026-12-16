import { validatePlan } from '../../../engine/validate.mjs';
import { compilePlan } from '../../../engine/compile.mjs';
import { buildSound, wavBuffer } from '../../../engine/sound.mjs';

export const runtime = 'nodejs';
export const maxDuration = 60;

import fs from 'node:fs';
import path from 'node:path';

export async function GET(req) {
  const ex = new URL(req.url).searchParams.get('example') || 'discipline';
  if (!/^[a-z-]+$/.test(ex)) return Response.json({ error: 'bad example' }, { status: 400 });
  const plan = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'engine/examples', ex + '.json'), 'utf8'));
  const r = await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ plan }) }));
  const j = await r.json();
  return Response.json({ ok: !j.error, error: j.error, dur: j.dur, bpm: j.bpm, htmlBytes: j.html ? j.html.length : 0, fonts: (j.html || '').match(/@font-face/g)?.length || 0 });
}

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
