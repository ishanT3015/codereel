import { rulesDirector, carTemplate } from '../../../engine/director/rules.mjs';
import { llmDirector } from '../../../engine/director/llm.mjs';
import { validatePlan } from '../../../engine/validate.mjs';
import { compilePlan } from '../../../engine/compile.mjs';

export const runtime = 'nodejs';
export const maxDuration = 120;

export async function GET(req) {
  const q = new URL(req.url).searchParams;
  return handle({ prompt: q.get('prompt'), style: q.get('style') || 'auto', seconds: q.get('seconds') || 15, director: q.get('director') || 'auto' });
}

export async function POST(req) {
  return handle(await req.json().catch(() => ({})));
}

async function handle(body) {
  const prompt = String(body.prompt || '').trim().slice(0, 1200);
  const style = String(body.style || 'auto');
  const seconds = Math.max(8, Math.min(30, Number(body.seconds) || 15));
  if (!prompt) return Response.json({ error: 'Write a prompt first.' }, { status: 400 });
  let plan = null, director = 'rules', note = '';
  if (style === 'car') {
    const t = carTemplate(prompt);
    return Response.json({ plan: { ...validatePlan(t), prompt }, director: t.director, note: '' });
  }
  if (body.director !== 'rules') {
    try {
      plan = validatePlan(await llmDirector({ prompt, style, seconds }));
      compilePlan(plan, { mode: 'preview', assetBase: '/engine/' });
      director = 'ai';
    } catch (e) {
      plan = null;
      note = String(e?.message || e).slice(0, 240);
    }
  }
  if (!plan) {
    const r = rulesDirector({ prompt, style, seconds });
    director = r.director;
    plan = validatePlan(r);
  }
  plan.prompt = prompt;
  return Response.json({ plan, director, note });
}
