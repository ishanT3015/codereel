// AI director: one call to Claude through Vercel AI Gateway (OIDC on Vercel, or AI_GATEWAY_API_KEY).
import { getVercelOidcToken } from '@vercel/oidc';

export const MODEL = process.env.AI_MODEL || 'anthropic/claude-sonnet-5.5';
let offUntil = 0, lastErr = '';

async function token() {
  if (process.env.AI_GATEWAY_API_KEY) return process.env.AI_GATEWAY_API_KEY;
  return getVercelOidcToken();
}

export function parseJSON(text) {
  const s = String(text || '').replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try { return JSON.parse(s); } catch {}
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(s.slice(a, b + 1));
  throw new Error('the AI director did not return JSON');
}

// returns parsed JSON, or throws an Error whose .off === true when the gateway itself is unavailable
export async function chatJSON({ system, user, maxTokens = 12000, temperature = 0.8 }) {
  if (Date.now() < offUntil) { const e = new Error(lastErr); e.off = true; throw e; }
  let tk;
  try { tk = await token(); } catch (e) { const er = new Error('AI director is off (no gateway token on this deployment)'); er.off = true; throw er; }
  const r = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${tk}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, temperature, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
  });
  if (!r.ok) {
    const body = (await r.text()).slice(0, 400);
    const e = new Error(/credit card|customer_verification/i.test(body) ? 'AI director is off: AI Gateway needs a card on the Vercel account before it can be used.' : `AI director error ${r.status}: ${body}`);
    if (r.status === 401 || r.status === 402 || r.status === 403) { e.off = true; offUntil = Date.now() + 60_000; lastErr = e.message; }
    throw e;
  }
  const j = await r.json();
  return parseJSON(j.choices?.[0]?.message?.content);
}
