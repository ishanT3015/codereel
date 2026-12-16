// Every style on the site is one of the kits in kits/<id>/. Plain data: safe to import in the browser.
// kind: 'canvas' = drawn by code in a browser engine (fast, $0)
//       'blender' = 3D sets rendered in Blender on the render server ($0, slower)
//       'ai'      = the kit writes the story + one picture prompt per shot; pictures come from an image model
export const STYLES = [
  { id: 'bite-force', thumb: true, name: 'Bite Force', kind: 'canvas', global: 'BITE', engine: 'bite.js', example: 'old-phone.json',
    blurb: 'Which animal can break it? Jaws, a force gauge, smashing debris and a record ladder.',
    placeholder: 'Which animal can break an iPhone?', docs: ['SKILL.md'] },
  { id: 'mind-explained', thumb: true, name: 'Mind Explained', kind: 'canvas', global: 'MIND', engine: 'mind.js', example: 'last-minute.json',
    blurb: 'Psychology explainers: glowing figures on a dark stage, one big caption per beat, counters and charts.',
    placeholder: 'Why do we only work at the last minute?', docs: ['SKILL.md'] },
  { id: 'pixel-mechanics', thumb: true, name: 'Pixel Mechanics', kind: 'canvas', global: 'PIX', engine: 'pixel.js', example: 'mousetrap.json',
    blurb: 'How does it work? Pixel-art cutaways in slow motion with labelled parts and a real-speed replay.',
    placeholder: 'How does a mousetrap work?', docs: ['SKILL.md'] },
  { id: 'cartoon-story', thumb: true, name: 'Cartoon Story', kind: 'blender', example: 'dragon-vase.json',
    blurb: 'History and legend stories: round-head cartoon characters in lit 3D sets, a moving camera and a narrator.',
    placeholder: 'The inventor who fooled an emperor with a dragon vase', docs: ['SKILL.md', 'docs/spec-reference.md'],
    sampleScript: "An inventor walked into the emperor's throne room with a bronze vase. The emperor laughed at him. Then the vase dropped a ball, and nobody laughed again. Far away, a village had just felt the earth shake." },
  { id: 'blocky-town', thumb: true, name: 'Blocky Town', kind: 'blender', example: 'strongest-kid.json',
    blurb: '"What if" stories in a bright toy-block town, block characters, fast cuts, yellow one-word captions.',
    placeholder: 'What if every kid in town did pull-ups to win a golden dragon?', docs: ['SKILL.md', 'docs/spec-reference.md'],
    sampleScript: 'My town has a weird rule. Whoever does the most pull-ups wins a golden dragon. Every kid started training. But the smallest kid won.' },
  { id: 'story-toon', name: 'Story Toon', kind: 'ai', example: 'story.md',
    blurb: 'Hand-drawn cartoon story shorts: a life-or-death moment, a clever hero, a twist, calm narrator.',
    placeholder: 'The farmer who tricked a king with a single grain of rice', docs: ['SKILL.md', 'style/style-lock.md', 'examples/story.md'] },
  { id: 'ricks-clips', name: 'Ricks Clips', kind: 'ai', example: 'story.md',
    blurb: '2.5D history shorts: simple round-head characters inside rich cinematic worlds, fast camera moves.',
    placeholder: 'How ancient China built an earthquake detector', docs: ['SKILL.md', 'style/style-lock.md', 'examples/story.md'] },
  { id: 'zackd', name: 'Zack D', kind: 'ai', example: 'story.md',
    blurb: '"What actually happens" explainers: realistic 3D renders, cutaways and extreme close-ups.',
    placeholder: 'What actually happens when a nail goes into a tree', docs: ['SKILL.md', 'style/style-lock.md', 'examples/story.md'] },
  { id: 'ps2-sitcom', name: 'PS2 Sitcom', kind: 'ai', example: 'the-raise.json',
    blurb: 'Office sitcom skits that look like a PS2 cutscene: one deadpan line per shot, a twist at the end.',
    placeholder: 'Kevin asks for a raise after breaking the printer', docs: ['SKILL.md', 'style/style-lock.md', 'style/cast.md', 'examples/the-raise.json'] },
  { id: 'mildly', name: 'Mildly', kind: 'ai', example: 'frost-oranges.md',
    blurb: 'He looked dumb, physics proved him right: clean 3D suburb stories with cutaway views.',
    placeholder: 'He sprayed his orange trees with water before a freeze', docs: ['SKILL.md', 'style/style-lock.md', 'examples/frost-oranges.md'] },
];
export const STYLE = Object.fromEntries(STYLES.map((s) => [s.id, s]));
export const KIND_LABEL = { canvas: 'Code', blender: 'Blender 3D', ai: 'AI pictures' };
