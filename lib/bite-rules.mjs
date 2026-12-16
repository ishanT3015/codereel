// Bite Force without the AI director: builds a tournament from the prompt with a table of
// approximate published bite forces (kg-force; uncertain/extinct ones marked est).
const ANIMALS = [
  ['Human', 75, '#E8B48A', 0.55, 0.7], ['House cat', 30, '#C9A27A', 0.5, 0.8], ['Dog', 150, '#A0703F', 0.8], ['Wolf', 180, '#8E949C', 0.85],
  ['Leopard', 140, '#D9B060', 0.7], ['Lion', 295, '#D8A55A', 0.75], ['Tiger', 470, '#E08A2E', 0.75], ['Hyena', 500, '#C9A46A', 0.75],
  ['Gorilla', 590, '#3A3A3A', 0.6], ['Jaguar', 680, '#D6A24A', 0.7], ['Grizzly bear', 540, '#7A5230', 0.85], ['Polar bear', 540, '#EDEAE0', 0.9],
  ['Hippo', 820, '#B07A8A', 0.7, 1.4], ['Great white shark', 1830, '#8FA3B0', 1.0, 1.5, true], ['Saltwater croc', 1680, '#6E8A3E', 1.2],
  ['T. rex', 3600, '#3E7A4A', 1.05, 1.5, true], ['Megalodon', 8000, '#5E7280', 1.1, 1.5, true],
];
const DOGS = [
  ['Chihuahua', 40, '#E2C08A', 0.5], ['Labrador', 104, '#D8B060', 0.8], ['Pit bull', 106, '#9E8670', 0.75], ['German shepherd', 108, '#8A5A2E', 0.9],
  ['Rottweiler', 148, '#3A2A20', 0.75], ['Akita', 158, '#E0B080', 0.8], ['Dogo Argentino', 225, '#F2EEE6', 0.75], ['English mastiff', 250, '#C8A070', 0.7],
  ['Cane Corso', 315, '#4A4A4E', 0.7], ['Kangal', 335, '#C9B08A', 0.8],
];
const OBJECT_EMOJI = [
  [/i?phone|smartphone|mobile/, '📱'], [/laptop|macbook|computer/, '💻'], [/watch/, '⌚'], [/bowling/, '🎳'], [/coconut/, '🥥'], [/walnut|nut\b/, '🌰'],
  [/rock|stone|boulder/, '🪨'], [/brick/, '🧱'], [/diamond|gem/, '💎'], [/car\b|truck/, '🚗'], [/helmet/, '⛑️'], [/skull/, '💀'], [/egg/, '🥚'],
  [/apple/, '🍎'], [/bone/, '🦴'], [/shell/, '🐚'], [/safe|vault|lock/, '🔒'], [/bottle/, '🍾'], [/mug|cup/, '☕'], [/pan|pot/, '🍳'],
  [/ball/, '⚽'], [/guitar/, '🎸'], [/tv|television/, '📺'], [/camera/, '📷'], [/console|controller|playstation|xbox/, '🎮'], [/crown/, '👑'],
  [/gold|bar/, '🥇'], [/tire|tyre|wheel/, '🛞'], [/anvil|iron|steel/, '🔩'], [/ice/, '🧊'], [/pumpkin/, '🎃'], [/watermelon|melon/, '🍉'],
];
const LADDER = [
  ['Walnut', '🌰', 70, ['#8B5A2B', '#C68E4E', '#5C3A1A']], ['Glass bottle', '🍾', 140, ['#3E8E5A', '#A8E0B8', '#FFFFFF']],
  ['Coffee mug', '☕', 230, ['#FFFFFF', '#E2D6C8', '#B04A3A']], ['Brick', '🧱', 380, ['#C2502E', '#8E3A22', '#E0A080']],
  ['Bowling ball', '🎳', 540, ['#3A4FD0', '#1E2A80', '#9AA8FF']], ['Coconut', '🥥', 690, ['#6B4423', '#F4EDE0', '#3A2412']],
];
const cap = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());

export function biteRules(prompt = '') {
  const p = String(prompt).toLowerCase().replace(/[?!.]+$/g, '').trim();
  const dogs = /\bdogs?\b|breed/.test(p) && !/animal/.test(p);
  const raw = String(prompt).replace(/[?!.]+\s*$/g, '').trim();
  let obj = (raw.match(/(?:break|crack|crush|bite through|bite|destroy|smash)\s+(?:the |an |a |this |my )?(.+)$/i) || [])[1] || '';
  obj = obj.replace(/\b(in one bite|with one bite|first|fastest)\b.*$/i, '').trim().slice(0, 28) || 'old phone';
  const objName = /[A-Z]/.test(obj.slice(1)) ? obj : cap(obj.toLowerCase());
  const emoji = (OBJECT_EMOJI.find(([re]) => re.test(obj.toLowerCase())) || [0, '📦'])[1];
  const pool = (dogs ? DOGS : ANIMALS).map(([name, force, color, snout, teeth, est]) => ({ name, force, color, snout, ...(teeth ? { teeth } : {}), ...(est ? { est: true } : {}) }));
  pool.sort((a, b) => a.force - b.force);
  const animals = dogs ? pool : ['Human', 'Dog', 'Wolf', 'Lion', 'Hyena', 'Gorilla', 'Hippo', 'Saltwater croc', 'T. rex'].map((n) => pool.find((a) => a.name === n));
  // the ultimate object breaks between the second-strongest and strongest, so there is a near miss and a big finish
  const top = animals[animals.length - 1].force, second = animals[animals.length - 2].force;
  const ultimate = Math.round(Math.min(second * 1.2, (second + top) / 2) / 5) * 5;
  const rungs = LADDER.filter(([n, , b]) => b * (dogs ? 0.45 : 1) < ultimate * 0.8 && n.toLowerCase() !== obj.toLowerCase()).slice(0, 5);
  const scale = dogs ? 0.45 : 1;
  const objects = rungs.map(([name, em, b, colors]) => ({ name, emoji: em, breaks_at: Math.round(b * scale), colors }))
    .concat([{ name: objName, emoji, breaks_at: ultimate, colors: ['#2B2B2B', '#6A6A6A', '#6FD0FF'] }]);
  const who = dogs ? 'DOG' : 'ANIMAL';
  return {
    name: `which-${who.toLowerCase()}-can-break-${obj.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`.slice(0, 60),
    title: `WHICH ${who} CAN\nBREAK THE ${objName.toUpperCase()}?`,
    subtitle: `${animals.length} ${dogs ? 'dogs' : 'animals'} · 1 winner`,
    cta: 'Comment who you think wins next',
    round_seconds: 3.0,
    objects,
    animals,
  };
}
