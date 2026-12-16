// Copies the composition runtime, GSAP and the fonts into public/engine so the live preview can load them.
import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd(), out = path.join(root, 'public/engine'), fonts = path.join(out, 'fonts');
fs.mkdirSync(fonts, { recursive: true });
for (const f of ['cr.js', 'core.css', 'player.js']) fs.copyFileSync(path.join(root, 'engine/runtime', f), path.join(out, f));
fs.copyFileSync(path.join(root, 'node_modules/gsap/dist/gsap.min.js'), path.join(out, 'gsap.min.js'));
fs.mkdirSync(path.join(out, 'plates'), { recursive: true });
for (const f of fs.readdirSync(path.join(root, 'public-src/plates'))) fs.copyFileSync(path.join(root, 'public-src/plates', f), path.join(out, 'plates', f));
const src = path.join(root, 'node_modules/@fontsource');
let n = 0;
for (const pkg of fs.readdirSync(src)) {
  const dir = path.join(src, pkg, 'files');
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    const keep = pkg === 'noto-sans-jp' ? /-700-normal\.woff2$/.test(f) : /-latin-\d+-(normal|italic)\.woff2$/.test(f);
    if (keep) { fs.copyFileSync(path.join(dir, f), path.join(fonts, f)); n++; }
  }
}
console.log(`copied runtime + ${n} font files to public/engine`);
