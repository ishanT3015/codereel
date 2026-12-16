// Font registry + metrics. Fonts come from @fontsource packages (npm), so nothing binary lives in the repo.
import fs from 'node:fs';
import path from 'node:path';
import opentype from 'opentype.js';

export const ROOT = process.env.CODEREEL_ROOT || process.cwd();
export const FSRC = path.join(ROOT, 'node_modules/@fontsource');

export const FONTDB = {
  'Anton': { pkg: 'anton', base: 'anton-latin' },
  'Inter Tight': { pkg: 'inter-tight', base: 'inter-tight-latin' },
  'JetBrains Mono': { pkg: 'jetbrains-mono', base: 'jetbrains-mono-latin' },
  'Unbounded': { pkg: 'unbounded', base: 'unbounded-latin' },
  'Instrument Serif': { pkg: 'instrument-serif', base: 'instrument-serif-latin' },
  'Archivo Black': { pkg: 'archivo-black', base: 'archivo-black-latin' },
  'Bebas Neue': { pkg: 'bebas-neue', base: 'bebas-neue-latin' },
  'Space Grotesk': { pkg: 'space-grotesk', base: 'space-grotesk-latin' },
  'Noto Sans JP': { pkg: 'noto-sans-jp', cjk: true },
};

const cache = {};
export function font(family, weight = 400, style = 'normal') {
  const key = family + weight + style;
  if (cache[key]) return cache[key];
  const db = FONTDB[family];
  if (!db || db.cjk) return null;
  const f = path.join(FSRC, db.pkg, 'files', `${db.base}-${weight}-${style}.woff`);
  const buf = fs.readFileSync(f);
  return (cache[key] = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)));
}

/* advance width in em (1px font) including tracking */
export function measure(family, weight, text, track = 0, style = 'normal') {
  const db = FONTDB[family];
  const n = [...text].length;
  if (!db || db.cjk) return n * (1 + track);
  return font(family, weight, style).getAdvanceWidth(text, 1, { kerning: true }) + track * Math.max(0, n);
}

/* distance from the top of a line-height:1 box to the optical centre of capitals, per px of font size */
export function capCenter(family, weight = 400, style = 'normal') {
  const db = FONTDB[family];
  if (!db || db.cjk) return 0.5;
  const f = font(family, weight, style), upm = f.unitsPerEm;
  const asc = f.tables.hhea.ascender / upm, desc = -f.tables.hhea.descender / upm;
  const cap = (f.tables.os2.sCapHeight || f.ascender * 0.7) / upm;
  return (1 - (asc + desc)) / 2 + asc - cap / 2;
}

export function maxDigitWidth(family, weight, fs) {
  const f = font(family, weight);
  return Math.max(...'0123456789'.split('').map((d) => f.getAdvanceWidth(d, fs)));
}

/* @font-face CSS + list of files to ship. url(name) -> assetBase + 'fonts/' + name */
export function fontFaces(used, jpChars, assetBase) {
  let css = '';
  const files = [];
  for (const [family, set] of used) {
    const db = FONTDB[family];
    if (!db) continue;
    for (const ws of set) {
      const [weight, style] = ws.split('-');
      if (db.cjk) {
        const cssFile = path.join(FSRC, db.pkg, style === 'italic' ? `${weight}-italic.css` : `${weight}.css`);
        if (!fs.existsSync(cssFile)) continue;
        const src = fs.readFileSync(cssFile, 'utf8');
        for (const block of src.split('@font-face').slice(1)) {
          const ur = /unicode-range:\s*([^;]+);/.exec(block), file = /url\(\.\/files\/([^)]+\.woff2)\)/.exec(block);
          if (!ur || !file) continue;
          const ranges = ur[1].split(',').map((r) => r.trim().replace(/^U\+/i, '').split('-').map((h) => parseInt(h, 16)));
          const hit = [...jpChars].some((c) => { const cp = c.codePointAt(0); return ranges.some(([a, b]) => cp >= a && cp <= (b ?? a)); });
          if (!hit) continue;
          files.push({ name: file[1], abs: path.join(FSRC, db.pkg, 'files', file[1]) });
          css += `@font-face{font-family:'${family}';font-weight:${weight};font-style:${style};font-display:block;src:url(${assetBase}fonts/${file[1]}) format('woff2');unicode-range:${ur[1]};}\n`;
        }
      } else {
        const name = `${db.base}-${weight}-${style}.woff2`;
        files.push({ name, abs: path.join(FSRC, db.pkg, 'files', name) });
        css += `@font-face{font-family:'${family}';font-weight:${weight};font-style:${style};font-display:block;src:url(${assetBase}fonts/${name}) format('woff2');}\n`;
      }
    }
  }
  return { css, files };
}
