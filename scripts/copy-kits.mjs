// Copies what the browser needs for live previews into public/: each code kit's engine and the Inter font.
import fs from 'node:fs';
import path from 'node:path';
import { STYLES } from '../lib/styles.mjs';
const root = process.cwd(), pub = path.join(root, 'public', 'kits');
fs.rmSync(pub, { recursive: true, force: true });
for (const s of STYLES.filter((x) => x.kind === 'canvas')) fs.cpSync(path.join(root, 'kits', s.id, 'engine'), path.join(pub, s.id, 'engine'), { recursive: true });
const inter = path.join(root, 'node_modules/@fontsource/inter/files');
fs.mkdirSync(path.join(pub, '_fonts'), { recursive: true });
for (const w of [400, 700, 800, 900]) { const f = `inter-latin-${w}-normal.woff2`; if (fs.existsSync(path.join(inter, f))) fs.copyFileSync(path.join(inter, f), path.join(pub, '_fonts', f)); }
console.log('copied kit engines for', STYLES.filter((x) => x.kind === 'canvas').map((s) => s.id).join(', '));
