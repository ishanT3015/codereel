// Built-in director (no AI): turns a prompt into a plan with fixed editing rules.
// Uses the words you give it; when the prompt only describes a topic, it picks a ready-made script for that topic.
import fs from 'node:fs';
import path from 'node:path';
import { loadPack, listPacks, ENGINE } from '../compile.mjs';

/* 3D car template: fixed shots + music, your words land on the template's beats */
export function carTemplate(prompt = '') {
  const t = JSON.parse(fs.readFileSync(path.join(ENGINE, 'templates/midnight.json'), 'utf8'));
  const script = extractScript(String(prompt));
  let ws = script.join(' ').split(/\s+/).filter(Boolean).map((w) => w.toUpperCase().slice(0, 12));
  let title = null;
  if (ws.length > 8) {
    // long script: keep every word by pairing short neighbours, never across a sentence end
    while (ws.length > 7) {
      let best = -1, bestLen = Infinity;
      for (let i = 0; i < ws.length - 1; i++) {
        const len = ws[i].length + ws[i + 1].length + (/[.!?]$/.test(ws[i]) ? 100 : 0);
        if (len < bestLen) { bestLen = len; best = i; }
      }
      ws.splice(best, 2, ws[best] + ' ' + ws[best + 1]);
    }
  } else if (ws.length >= 3) title = ws.pop();
  const slots = ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7'];
  const mine = ws.length > 0;
  let last = null;
  t.layers = t.layers.filter((l) => {
    const k = slots.indexOf(l.slot);
    if (k >= 0 && mine) {
      // your words fill the beat slots in order; slots you didn't fill are dropped,
      // so your text never mixes with the template's default words
      if (!ws[k]) return false;
      l.text = ws[k];
      l.accent = false;
      last = l;
    }
    if (l.slot === 'title' && title) l.title = title;
    if (l.slot === 'cine' && title) l.text = title.replace(/[^\w\s'-]/g, '');
    delete l.slot;
    return true;
  });
  if (last) { last.accent = true; last.hit = Object.assign({ shake: 26, rgb: 24, flash: 0.4 }, last.hit || {}); delete last.exit; }
  return { ...t, prompt: String(prompt).slice(0, 600), director: mine ? 'template (your words)' : 'template' };
}

const THEMES = [
  { key: 'discipline', pack: 'discipline', kw: /disciplin|grind|gym|workout|wake up|5 ?am|4:30|no days off|consisten|habit|focus/i,
    kicker: '04:30 AM  —  DAY 001', bg: 'ALONE', script: ['Nobody is coming to save you.', 'So wake up.', 'They sleep. You build.', 'Motivation fades.'], final: { title: 'DISCIPLINE.', spec: 'DAY 001 / 365', meta: ['EVERY.', 'SINGLE.', 'DAY.'] } },
  { key: 'motivation', pack: 'discipline', kw: /motivat|never give up|dream|believe|success|win|winner|goal|hustle|mindset|stronger|keep going/i,
    kicker: 'READ THIS TWICE.', bg: 'RISE', script: ['They laughed at your dream.', 'Keep going.', 'Quiet work. Loud results.', 'Every day counts.'], final: { title: 'UNSTOPPABLE.', spec: 'STAY HUNGRY  ·  STAY DANGEROUS', meta: ['NO', 'EXCUSES', 'TODAY'] } },
  { key: 'money', pack: 'luxe', kw: /money|rich|wealth|luxur|millionaire|billion|invest|business|entrepreneur|crypto|trading|gold/i,
    kicker: 'A MESSAGE FOR THE 1%', bg: 'WEALTH', script: ['Broke is a phase.', 'Not a destiny.', 'Stack quietly. Move smart.', 'Let the results talk.'], final: { title: 'Built different.', spec: 'PATIENCE  ·  STRATEGY  ·  CAPITAL', meta: ['STAY', 'LOW', 'KEY'] } },
  { key: 'night', pack: 'neon', kw: /night|neon|phonk|drift|car|speed|race|racing|jdm|city|street|tokyo|cyber|midnight|drive/i,
    kicker: 'NIGHT DRIVE  —  EP.01', bg: 'NIGHT', script: ['City lights.', 'No sleep.', 'We don’t brake.', 'We own the night.'], final: { title: 'MIDNIGHT.', spec: 'V12  ·  789 HP  ·  0-100 2.9S', meta: ['EP.01', 'NIGHT', 'DRIVE'] } },
  { key: 'love', pack: 'luxe', kw: /love|heart|miss you|romantic|relationship|crush|valentine|forever/i,
    kicker: 'for you, always', bg: 'YOU', script: ['Some people feel like home.', 'You are one of them.', 'Even on bad days.', 'Especially on bad days.'], final: { title: 'Forever.', spec: 'STILL YOU  ·  ALWAYS YOU', meta: ['ME', '+', 'YOU'] } },
  { key: 'sad', pack: 'discipline', kw: /sad|alone|lonely|broken|heartbreak|cry|pain|hurt|lost/i,
    kicker: '3:07 AM', bg: 'ALONE', script: ['I smiled all day.', 'Nobody noticed.', 'Some battles are silent.', 'Still standing.'], final: { title: 'STILL HERE.', spec: 'IT GETS BETTER', meta: ['ONE', 'MORE', 'DAY'] } },
  { key: 'study', pack: 'clean', kw: /study|exam|student|learn|school|college|focus mode|productiv|reading/i,
    kicker: 'STUDY MODE: ON', bg: 'FOCUS', script: ['Phone away.', 'One hour. Deep focus.', 'Small steps. Every day.', 'Future you says thanks.'], final: { title: 'Locked in.', spec: 'DAY 1 OF 100', meta: ['READ', 'WRITE', 'REPEAT'] } },
  { key: 'tech', pack: 'clean', kw: /code|coding|developer|program|ai |artificial|startup|tech|software|app|launch|product/i,
    kicker: 'INTRODUCING', bg: 'BUILD', script: ['Ideas are cheap.', 'Shipping is everything.', 'Build. Break. Repeat.', 'Ship it today.'], final: { title: 'Ship it.', spec: 'v1.0  ·  NOW LIVE', meta: ['BUILD', 'SHIP', 'REPEAT'] } },
];
const POWER = /^(you|save|build|never|now|win|war|money|love|free|alone|fight|rise|grind|hustle|dream|discipline|focus|pain|power|fear|king|today|forever|night|brake|own|work|results|everything|anyway|again|quiet|loud|home|silent|standing|smart|talk|destiny)\W*$/i;
const TOPIC = /\b(reel|edit|video|short|clip|about|style|aesthetic|vibe|theme|tiktok|template|intro|outro|ad)\b/i;
const LINE_HINT = /\b(you|your|you're|i|i'm|im|we|they|me|my|never|don't|dont|can't|cant|won't|keep|stay|be|is|are|was|will|get|go|let|stop|start|just)\b/i;
const INSTRUCTION = /^(make|create|generate|give|build|do|render|edit|i want|can you|please|a |an |reel|video|short)/i;

function themeOf(text) {
  let best = THEMES[1], score = 0, first = Infinity;
  for (const t of THEMES) {
    const re = new RegExp(t.kw.source, 'gi'), n = (text.match(re) || []).length;
    const at = n ? text.search(new RegExp(t.kw.source, 'i')) : Infinity;
    // more keyword hits wins; on a tie, the topic named first wins ("money mindset" -> money)
    if (n > score || (n && n === score && at < first)) { best = t; score = n; first = at; }
  }
  return best;
}
const sentences = (body) => body.split(/(?<=[.!?])\s+|\n+|\s\/\s|\s?\|\s?/).map((s) => s.trim()).filter(Boolean);
function extractScript(text) {
  const q = text.match(/["“”]([^"“”]{3,})["“”]/);
  let body = q ? q[1] : '';
  if (!body) {
    let after = text.match(/(?:saying|says|text|words|script|lines?|caption)\s*[:\-]\s*(.+)$/is);
    if (!after) {
      // "a car edit with the words never stop chasing", "gym reel that says no excuses"
      const m = text.match(/^(.*?)\b(?:saying|says|that reads|with the (?:words?|text|lines?|caption))\s+(.+)$/is);
      if (m && /\b(reel|edit|video|short|clip|tiktok|story|post|make|create|generate|animation|intro|ad)\b/i.test(m[1])) after = [m[0], m[2]];
    }
    if (after) body = after[1];
  }
  if (!body && /[\n|/]/.test(text)) body = text;
  if (!body && !INSTRUCTION.test(text.trim()) && /[.!?]/.test(text)) body = text;
  // a short line with no punctuation ("never give up", "stay hungry") is the script, not a topic
  if (!body && words(text).length <= 8 && !INSTRUCTION.test(text.trim()) && !TOPIC.test(text) && LINE_HINT.test(text)) body = text;
  if (!body) return [];
  return sentences(body).filter((s) => s.split(/\s+/).length <= 26).slice(0, 8);
}
const words = (s) => s.split(/\s+/).filter(Boolean);
function chunk(ws, max = 3, maxChars = 16) {
  if (!ws.length) return [];
  for (let k = Math.ceil(ws.length / max); k <= ws.length; k++) {
    const lines = [], base = Math.floor(ws.length / k), extra = ws.length % k;
    let i = 0;
    for (let j = 0; j < k; j++) { const n = base + (j < extra ? 1 : 0); lines.push(ws.slice(i, i + n)); i += n; }
    if (lines.every((l) => l.join(' ').length <= maxChars || l.length === 1)) return lines;
  }
  return ws.map((w) => [w]);
}
function linesOf(sentence) {
  const out = [];
  for (const part of sentence.split(/(?<=[,;:])\s+/)) out.push(...chunk(words(part)));
  return out;
}
function markAccent(ws) {
  let done = false;
  return ws.map((w, i) => { if (!done && (POWER.test(w) || (i === ws.length - 1 && ws.length > 1 && /[.!?]$/.test(w)))) { done = true; return `*${w}*`; } return w; });
}

export function rulesDirector({ prompt = '', style = 'auto', seconds = 15 } = {}) {
  const text = String(prompt).trim().slice(0, 600);
  const theme = themeOf(text);
  const packs = listPacks().map((p) => p.name);
  const packName = packs.includes(style) ? style : theme.pack;
  const pack = loadPack(packName);
  const bpm = pack.bpm || 112, beat = 60 / bpm;
  let script = extractScript(text);
  const usedOwn = script.length > 0;
  let final = { ...theme.final };
  if (!script.length) script = sentences(theme.script.join(' '));
  if (usedOwn) {
    const last = script[script.length - 1];
    const lw = words(last);
    if (script.length > 1 && lw.length <= 3) {
      script.pop();
      final = { title: last.replace(/\s+/g, ' '), spec: '', meta: [] };
    } else if (lw.length <= 3) {
      final = { title: last.replace(/\s+/g, ' '), spec: '', meta: [] };
    } else {
      const clean = (w) => w.replace(/[^\w'-]/g, '');
      const lastW = clean(lw[lw.length - 1]);
      const power = lw.map(clean).filter((w) => w.length >= 4 && POWER.test(w));
      const key = lastW.length >= 4 ? lastW : power.length ? power[power.length - 1] : clean(lw.reduce((a, w) => (clean(w).length > clean(a).length ? w : a), lw[0]));
      final = { title: key + '.', spec: last.length <= 34 ? last : '', meta: [] };
    }
  }
  const L = [], sfx = [];
  const at = (b) => `${+b.toFixed(3)}b`;
  let b = 0.5;
  L.push({ type: 'kicker', text: theme.kicker, at: at(b), y: 0.2, size: 30, ls: 0.35, each: 0.05 });
  for (let k = 0; k < Math.min(8, [...theme.kicker].length); k += 2) sfx.push({ at: at(b + k * 0.05 / beat), sound: 'tick', gain: 0.16 });
  if (pack.hud) L.push({ type: 'hud', from: 0, bl: theme.kicker.split('—')[0].trim().slice(0, 18), br: 'ISO 3200 · 35MM' });
  L.push({ type: 'bgword', text: theme.bg, from: '1b', y: 0.5, size: 600, opacity: 0.07, travel: 380 });
  b = 2;
  const budget = Math.max(8, seconds / beat - 13);
  const kickerEnd = [];
  let alt = 0;
  const placeRise = (all) => {
    for (let g = 0; g < all.length; g += 3) {
      if (b - 2 > budget) break;
      const lines = all.slice(g, g + 3);
      const n = lines.length, size = pack.vars.riseSize || 220, gap = (size * 0.9) / 1920;
      const y0 = 0.47 - ((n - 1) * gap) / 2, end = b + n + 1.6;
      lines.forEach((ln, i) => {
        L.push({ type: 'rise', text: markAccent(ln).join(' '), at: at(b + i), until: at(end), y: +(y0 + i * gap).toFixed(4), size, exit: alt % 2 ? 'drop' : 'rise', hit: i === n - 1 ? { shake: 10, flash: 0.1 } : { shake: 4, flash: 0, punch: 0.01 } });
        sfx.push({ at: at(b + i), sound: 'whoosh', gain: 0.3 });
      });
      alt++;
      b = end + 0.4;
    }
  };
  const placeSlams = (ws) => {
      ws.forEach((w, i) => {
        const last = i === ws.length - 1;
        L.push({ type: 'slam', text: w, at: at(b), until: at(b + (last ? 1.5 : 1)), y: 0.46, accent: last && (POWER.test(w) || /[.!?]$/.test(w)), hit: last ? { shake: 22, flash: 0.35, punch: 0.06, decay: 0.34 } : undefined });
        sfx.push({ at: at(b), sound: last ? 'boom' : 'impact', gain: last ? 0.6 : 0.5 });
        b += 1;
      });
      b += 0.5;
  };
  let usedSlams = false;
  for (const sentence of script) {
    if (b - 2 > budget) break;
    const ws = words(sentence);
    if (ws.length <= 3 && ws.every((w) => w.length <= 8)) { placeSlams(ws); usedSlams = true; }
    else placeRise(linesOf(sentence));
  }
  // short script: the reel would end long before the length you asked for, so say it
  // again as one stacked line before the drop (the finale below fills the rest)
  const T = seconds / beat, target = Math.max(8, Math.floor((T - 8) / 4) * 4);
  const all = words(script.join(' ')), short = all.length <= 6;
  if (short && b + 2 < target - 2) {
    if (usedSlams) placeRise(chunk(all, 3, 16).slice(0, 3));
    else placeSlams(all.slice(0, 4).map((w) => w.replace(/^\*|\*$/g, '')));
  }
  // build-up, blackout, drop on the next bar line
  let drop = Math.ceil((b + 2) / 4) * 4;
  if (drop < target && target - (b + 2) <= 4) drop = target; // a short wait before the drop builds tension; a long one is dead air
  for (const l of L) { if (l.type === 'kicker' && !l.until) l.until = at(drop - 0.45); if (l.type === 'hud') l.until = at(drop); if (l.type === 'bgword') l.until = at(drop - 0.45); }
  L.push({ type: 'strobe', from: at(drop - 1), until: at(drop - 0.45), rate: '0.125b', low: 0.15 });
  L.push({ type: 'push', from: 0, until: at(drop - 0.45), amount: 0.06, ease: 'inOut' });
  L.push({ type: 'push', from: at(drop - 1), until: at(drop - 0.45), amount: 0.05, ease: 'in' });
  L.push({ type: 'fade', at: at(drop - 0.45), dur: 0.06, from: 0, to: 1 });
  L.push({ type: 'fade', at: at(drop), dur: 0.02, from: 1, to: 0 });
  L.push({ type: 'hit', at: at(drop), shake: 32, rot: 1.4, decay: 0.45, flash: 0.9, punch: 0.08 });
  const total = Math.max(drop + 8, Math.round(T)); // the finale runs on until the length you asked for
  // a long finale with a short script would be one title sitting still for many seconds:
  // every 8 beats the words slam back in, then the title lands again
  const rw = (short ? all : words(final.title)).slice(0, 4);
  const lockAt = [`${drop}b-0.14`], lockUntil = [];
  for (let cur = drop; rw.length && total - cur > 14; ) {
    const r0 = cur + 8;
    lockUntil.push(at(r0 - 0.1));
    rw.forEach((w, i) => {
      const last = i === rw.length - 1;
      L.push({ type: 'slam', text: w, at: at(r0 + i), until: at(r0 + i + 1), y: 0.46, accent: last, hit: last ? { shake: 22, flash: 0.35, punch: 0.06, decay: 0.34 } : undefined });
      sfx.push({ at: at(r0 + i), sound: last ? 'boom' : 'impact', gain: last ? 0.6 : 0.5 });
    });
    cur = r0 + rw.length;
    lockAt.push(at(cur));
    L.push({ type: 'hit', at: at(cur), shake: 24, flash: 0.45, punch: 0.06, decay: 0.36 });
    sfx.push({ at: at(cur), sound: 'boom', gain: 0.75 });
  }
  lockAt.forEach((a, i) => L.push({ type: 'lockup', title: final.title, at: a, until: lockUntil[i], stagger: i ? 0.02 : 0, y: 0.43, size: 210, spec: final.spec, meta: final.meta, hit: false }));
  L.push({ type: 'hit', at: Array.from({ length: total - drop - 1 }, (_, k) => at(drop + k + 1)), shake: 6, rot: 0.25, decay: 0.16, flash: 0.05, punch: 0.014 });
  L.push({ type: 'leak', from: at(drop), amount: 0.2, colors: pack.bgColors });
  L.push({ type: 'fade', at: 'end-0.8', dur: 0.8 });
  L.push({ type: 'handheld', from: 0, amp: 2.5, rot: 0.1, freq: 1.1 });
  if (pack.letterbox !== false) L.unshift({ type: 'letterbox', keys: [[0, 0.085], [at(drop - 0.5), 0.085], [at(drop), 0, 'step'], [at(drop + 5), 0, 'step'], [at(drop + 6.5), 0.07, 'expo.out']] });
  sfx.push({ at: at(drop - 2), sound: 'riser', params: { dur: +(1.55 * beat).toFixed(2) }, gain: 0.5 });
  sfx.push({ at: at(drop), sound: 'boom', gain: 0.85 }, { at: at(drop), sound: 'impact', gain: 0.6 });
  sfx.push({ at: [0, '1b'], sound: 'heartbeat', gain: 0.5 });
  const dur = +(total * beat + 0.2).toFixed(2);
  const music = (pack.music || [{ preset: 'tension' }]).map((m) => {
    const o = { ...m };
    for (const k of ['from', 'to', 'dropAt', 'until']) if (typeof o[k] === 'string') o[k] = o[k].replace('drop', `${drop}b`);
    if (o.until) { o.to = o.until; delete o.until; }
    return o;
  });
  return {
    id: (final.title || 'reel').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'reel',
    title: final.title, prompt: text, pack: packName, size: [1080, 1920], fps: 30, bpm, dur,
    background: pack.background, sound: { music, beds: [{ sound: 'roomTone', gain: 0.1 }], sfx }, layers: L,
    director: usedOwn ? 'rules (your words)' : `rules (${theme.key} script)`,
  };
}
