// Render a code-drawn kit (bite-force, mind-explained, pixel-mechanics) to MP4:
// load the kit's own engine in headless Chrome, draw every frame, pipe JPEGs to ffmpeg, add the kit's sound.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { STYLE } from '../lib/styles.mjs';
import { synth, wav } from '../kits/_canvas/sound.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(import.meta.url);

function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const base = path.join(os.homedir(), '.cache/hyperframes/chrome/chrome-headless-shell');
  if (fs.existsSync(base)) for (const v of fs.readdirSync(base)) { const p = path.join(base, v, 'chrome-headless-shell-linux64/chrome-headless-shell'); if (fs.existsSync(p)) return p; }
  for (const p of ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']) if (fs.existsSync(p)) return p;
  throw new Error('no Chrome found');
}

// a work folder with the kit engine, the spec and bundled fonts (so renders look the same everywhere)
export function buildWork(id, spec) {
  const st = STYLE[id];
  const work = fs.mkdtempSync(path.join(os.tmpdir(), id + '-'));
  fs.cpSync(path.join(ROOT, 'kits', id, 'engine'), work, { recursive: true });
  fs.writeFileSync(path.join(work, 'spec.js'), 'window.SPEC = ' + JSON.stringify(spec) + ';');
  let html = fs.readFileSync(path.join(work, 'index.html'), 'utf8');
  try {
    const inter = path.join(path.dirname(require.resolve('@fontsource/inter/package.json')), 'files');
    for (const w of [400, 700, 800, 900]) { const f = `inter-latin-${w}-normal.woff2`; if (fs.existsSync(path.join(inter, f))) fs.copyFileSync(path.join(inter, f), path.join(work, f)); }
    html = html.replace('</head>', `<style>${[400, 700, 800, 900].map((w) => `@font-face{font-family:"Inter";font-weight:${w};src:url("inter-latin-${w}-normal.woff2")}`).join('')}</style></head>`);
  } catch {}
  fs.writeFileSync(path.join(work, 'index.html'), html);
  return { work, st };
}

export async function renderCanvas(id, spec, outFile, { fps = 30, onProgress = () => {}, quality = 0.9 } = {}) {
  const puppeteer = (await import('puppeteer-core')).default;
  const { work, st } = buildWork(id, spec);
  const browser = await puppeteer.launch({ executablePath: chromePath(), headless: true, args: ['--no-sandbox', '--allow-file-access-from-files', '--disable-dev-shm-usage', '--font-render-hinting=none'] });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 400, height: 700 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('file://' + path.join(work, 'index.html'));
    await page.waitForFunction(`window.${st.global} !== undefined`, { timeout: 30000 }).catch(() => { throw new Error('engine did not start: ' + errors.join(' | ').slice(0, 300)); });
    await page.evaluate(`document.fonts.ready.then(() => Promise.all(['100px Anton','40px LabelMono','900 60px Inter'].map((f) => document.fonts.load(f).catch(() => null))))`);
    await new Promise((r) => setTimeout(r, 250));
    const dur = await page.evaluate(`${st.global}.duration`);
    const events = await page.evaluate(`${st.global}.events || []`);
    const total = Math.ceil(dur * fps);
    const sfx = path.join(work, 'sfx.wav');
    fs.writeFileSync(sfx, wav(synth(id, events, dur, 44100, { music: !spec.music }), 44100));
    const tmp = outFile.replace(/\.mp4$/, '') + '.part.mp4';
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-i', sfx,
      '-map', '0:v', '-map', '1:a', '-t', dur.toFixed(3), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', tmp], { stdio: ['pipe', 'inherit', 'inherit'] });
    const closed = new Promise((r) => ff.on('close', r));
    for (let i = 0; i < total; i++) {
      const data = await page.evaluate(`(() => { ${st.global}.draw(${(i / fps).toFixed(4)}); return document.getElementById('c').toDataURL('image/jpeg', ${quality}); })()`);
      if (!ff.stdin.write(Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
      if (i % 15 === 0) onProgress({ done: i, total });
    }
    ff.stdin.end();
    const code = await closed;
    if (code !== 0) throw new Error('ffmpeg failed ' + code);
    fs.renameSync(tmp, outFile);
    onProgress({ done: total, total });
    return { dur, frames: total, events: events.length };
  } finally {
    await browser.close().catch(() => {});
    fs.rmSync(work, { recursive: true, force: true });
  }
}

// CLI: node worker/canvas.mjs <kit-id> <spec.json> <out.mp4>
if (import.meta.url === `file://${process.argv[1]}`) {
  const [id, specPath, out] = process.argv.slice(2);
  const t0 = Date.now();
  const r = await renderCanvas(id, JSON.parse(fs.readFileSync(specPath, 'utf8')), path.resolve(out), { onProgress: ({ done, total }) => done % 150 === 0 && console.log(`${done}/${total}`) });
  console.log(`done ${out} ${r.dur.toFixed(1)}s video, ${r.frames} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
