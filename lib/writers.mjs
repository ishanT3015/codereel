// Turns a prompt into a plan for one style. With the AI director on, Claude writes the kit's own
// spec by following that kit's SKILL.md and example. With it off, only Bite Force can still be
// built from the prompt (rules); the other styles say so plainly instead of faking it.
import fs from 'node:fs';
import path from 'node:path';
import { STYLE } from './styles.mjs';
import { chatJSON } from './llm.mjs';
import { biteRules } from './bite-rules.mjs';

const ROOT = process.env.CODEREEL_ROOT || process.cwd();
const kit = (id, rel) => fs.readFileSync(path.join(ROOT, 'kits', id, rel), 'utf8');
export function sample(id) {
  const st = STYLE[id];
  const raw = kit(id, 'examples/' + st.example);
  return st.example.endsWith('.json') ? JSON.parse(raw) : raw;
}

function docs(id) {
  return STYLE[id].docs.map((d) => `=== ${d} ===\n${kit(id, d)}`).join('\n\n');
}

const RULES = `You are the writer inside CodeReel, a site that turns one prompt into a finished vertical short.
Follow the kit instructions below exactly: their format, rules, pacing and lengths. Facts must be real; if you are not sure of a fact, phrase it carefully or pick a different angle. Write original scripts, never copy a creator.
Reply with ONLY one JSON object, no markdown fences, no commentary.`;

async function aiCanvas(id, prompt, seconds) {
  const system = `${RULES}\nYou write the JSON spec for the "${STYLE[id].name}" animation engine.\n\n${docs(id)}\n\n=== EXAMPLE SPEC (copy its shape) ===\n${JSON.stringify(sample(id))}`;
  const user = `Idea: ${prompt}\nTarget length: about ${seconds} seconds.\nReturn the spec JSON only.`;
  return { spec: await chatJSON({ system, user }) };
}
async function aiBlender(id, prompt, seconds) {
  const shots = Math.max(6, Math.min(14, Math.round(seconds / 2.4)));
  const system = `${RULES}\nYou write the story and the Blender shot spec for the "${STYLE[id].name}" style.\nReturn {"title": string, "script": string (the narration, one short spoken sentence per shot, in order), "spec": the spec.json object}.\nThe render server has no GPU, so keep it to ${shots} shots or fewer and set "engine": "CYCLES", "samples": 12.\n\n${docs(id)}\n\n=== EXAMPLE SPEC ===\n${JSON.stringify(sample(id))}`;
  const user = `Idea: ${prompt}\nTarget length: about ${seconds} seconds.`;
  return await chatJSON({ system, user, maxTokens: 16000 });
}
async function aiSitcom(id, prompt, seconds) {
  const n = Math.max(6, Math.min(16, Math.round(seconds / 3)));
  const system = `${RULES}\nYou write a PS2 Sitcom episode. Every line becomes one shot: a picture from an image model plus that character's voice.\nReturn {"title": string, "lines": [{"speaker": "NAME", "text": "the line (max ~8 words)", "image_prompt": "full style lock + set + who is in frame + camera + the one action/expression for this line"}]}. At most ${n} lines. The last line is the twist.\n\n${docs(id)}`;
  return await chatJSON({ system, user: `Premise: ${prompt}`, maxTokens: 12000 });
}
async function aiPictures(id, prompt, seconds) {
  const shots = Math.max(8, Math.min(24, Math.round(seconds / 2.3)));
  const system = `${RULES}\nYou write the story and the shot list for the "${STYLE[id].name}" style. Pictures are made by an image model from your image_prompt (always include the full style lock text in every image_prompt so every shot matches).\nReturn {"title": string, "script": string (the narration), "shots": [{"id", "line", "duration", "image_prompt", "motion_prompt"}], "cover_prompt": string}. Use at most ${shots} shots; durations must add up to the narration length at about 2.6 words per second.\n\n${docs(id)}`;
  const user = `Idea: ${prompt}\nTarget length: about ${seconds} seconds.`;
  return await chatJSON({ system, user, maxTokens: 16000 });
}

export async function writePlan({ style, prompt, seconds = 30 }) {
  const st = STYLE[style];
  if (!st) throw new Error('unknown style ' + style);
  const p = String(prompt || '').trim().slice(0, 800);
  if (!p) return { style, kind: st.kind, director: 'sample', spec: sample(style), note: 'No prompt, so this is the style\'s sample.' };
  try {
    if (st.kind === 'canvas') return { style, kind: st.kind, director: 'ai', ...(await aiCanvas(style, p, seconds)) };
    if (st.kind === 'blender') { const r = await aiBlender(style, p, seconds); return { style, kind: st.kind, director: 'ai', title: r.title, script: r.script, spec: r.spec }; }
    if (style === 'ps2-sitcom') { const r = await aiSitcom(style, p, seconds); return { style, kind: st.kind, director: 'ai', title: r.title, lines: r.lines, shots: r.lines, script: (r.lines || []).map((l) => `${l.speaker}: ${l.text}`).join('\n') }; }
    const r = await aiPictures(style, p, seconds);
    return { style, kind: st.kind, director: 'ai', title: r.title, script: r.script, shots: r.shots, cover_prompt: r.cover_prompt };
  } catch (e) {
    if (!e.off) throw e;
    if (style === 'bite-force') return { style, kind: st.kind, director: 'rules', spec: biteRules(p), note: 'Built from your prompt with the built-in animal table (AI director is off).' };
    return { style, kind: st.kind, director: 'off', needsAI: true, note: `${e.message} This style needs it to write a new ${st.name} video about your prompt, so nothing was made. You can watch the style's sample instead.` };
  }
}
