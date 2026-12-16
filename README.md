# CodeReel

Pick a style, type an idea, get a finished 9:16 short. Every style is a kit in `kits/<id>/`.

| Style | Kind | How it's made |
|---|---|---|
| Bite Force | code | the kit's canvas engine draws every frame; sound is synthesized |
| Mind Explained | code | canvas engine (glowing figures, captions, charts) |
| Pixel Mechanics | code | pixel-art canvas engine (cutaway mechanisms) |
| Cartoon Story | Blender 3D | the kit's `render_shorts.py` renders lit 3D sets in Blender, `assemble.py` adds narration + captions |
| Blocky Town | Blender 3D | same Blender script with toy-block characters |
| Story Toon, Ricks Clips, Zack D, PS2 Sitcom, Mildly | AI pictures | the kit writes the story + one picture prompt per shot; an image model makes the pictures; the kit's assembler adds narration + captions |

## How a video is made
1. `POST /api/plan {style, prompt, seconds}` — the AI director (Claude via Vercel AI Gateway) follows that kit's `SKILL.md` and example to write the kit's own spec for the prompt. With the AI director off, Bite Force is still built from the prompt (built-in animal table); the other styles say so and offer their sample.
2. The browser previews code styles live with the kit's engine (`public/kits/<id>/engine`, copied at build).
3. `POST /api/render {plan}` starts a Vercel Sandbox render server (snapshot in `WORKER_SNAPSHOT_ID`). Code styles: Chrome draws frames → ffmpeg. Blender styles: shots are split across up to 6 servers, part 0 adds Kokoro narration and runs the kit assembler. AI-picture styles: AI Gateway images → Kokoro narration → kit assembler. The MP4 goes to Vercel Blob.

## Env
`BLOB_READ_WRITE_TOKEN`, `WORKER_SNAPSHOT_ID`, `WORKER_DIR`, `WORKER_REPO`. AI director + image model need AI Gateway enabled on the Vercel account (optional `AI_MODEL`, `IMAGE_MODEL`).

## Local
`npm install && npm run dev`. Render one code-style spec locally: `node worker/canvas.mjs bite-force kits/bite-force/examples/old-phone.json out.mp4`.
