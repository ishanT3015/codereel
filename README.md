# CodeReel

Type an idea, get a 9:16 edit where every frame is made by code: kinetic typography, hits, flashes, camera shake, light leaks, and code-made music and sound effects. No AI video, no stock footage.

```
prompt ─► director (AI via Vercel AI Gateway, or the built-in rules) ─► plan.json
plan.json ─► live preview in the browser (GSAP timeline + generated audio)
plan.json ─► Vercel Sandbox worker ─► HyperFrames render (headless Chrome + FFmpeg) ─► MP4 on Vercel Blob
```

## Pieces

| Path | What it is |
|---|---|
| `app/` | Next.js site: prompt page, `/api/plan`, `/api/compose` (preview), `/api/render` + `/api/render/[id]` (MP4 jobs) |
| `engine/compile.mjs` | plan → one HyperFrames composition (HTML) |
| `engine/runtime/` | the in-page runtime (`cr.js`), styles, preview player |
| `engine/sound.mjs`, `engine/audio/` | music presets + sound effects, rendered to WAV on the plan's beat grid |
| `engine/director/` | `llm.mjs` (AI director prompt) and `rules.mjs` (built-in director) |
| `engine/packs/` | look presets: `discipline`, `neon`, `clean`, `luxe` |
| `engine/validate.mjs` | cleans any plan so it always compiles |
| `bin/make.mjs` | CLI: plan → project folder → MP4 |
| `worker/` | sandbox setup script and the render job |

## Local use

```bash
npm install && npm i --no-save hyperframes@0.10.46
node bin/make.mjs engine/examples/discipline.json --render out.mp4
npm run dev
```

## Environment (Vercel project)

- `BLOB_READ_WRITE_TOKEN` — added by the connected Blob store
- `WORKER_SNAPSHOT_ID` — sandbox snapshot with Chrome, FFmpeg and this repo installed (renders start in seconds). Without it, each render sets the worker up from the GitHub repo first (a few minutes).
- `WORKER_DIR` — where the repo lives inside the sandbox (default `/vercel/sandbox`)
- AI director: works automatically through AI Gateway once it is enabled for the team; `DIRECTOR_MODEL` picks the model (default `anthropic/claude-sonnet-5.5`).

## Plan format

See `engine/director/llm.mjs` for the full layer reference and `engine/examples/` for complete plans.
