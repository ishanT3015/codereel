---
name: claude-blender-shorts
description: Make 2.5D cartoon story shorts in Blender for $0 in AI generations. Claude writes the story, turns it into a JSON shot spec (round-head cartoon characters, sets like throne rooms or villages at sunset, camera moves), renders every shot in Blender, then adds voiceover and word-by-word captions with FFmpeg. Use when the user wants "Claude + Blender" videos, 3D or 2.5D cartoon shorts without paying for AI video, a history or legend short rendered locally, or "/claude-blender-shorts".
---

# Claude + Blender Shorts (`/claude-blender-shorts`)

Everything visual is rendered locally in Blender: no image or video generation credits. Characters are simple flat-looking cartoon people with big round heads, dot eyes and black outlines, standing inside lit 3D sets. The camera always moves. This fits history stories, legends, "how did they do this 2,000 years ago" and short skits.

What you need on the user's computer:
- **Blender 4.2+** (free, blender.org). Check: `blender --version`.
- **ffmpeg** on PATH.
- **Python 3** for the assembler (`pip install pillow`; optional `pip install faster-whisper` for exact caption timing).
- A voiceover (any TTS) — the only part not made in Blender.

Files in this skill:
- `scripts/render_shorts.py` — JSON spec → one MP4 per shot (and stills + contact sheet in check mode)
- `scripts/assemble.py` — clips + voiceover → final 1080×1920 MP4 with white 1–2 word captions
- `docs/spec-reference.md` — every field the spec accepts: characters, faces, hats, props, worlds, cameras, actions
- `examples/dragon-vase.json` — a 4-shot example to copy from

---

## The loop (always in this order)

### 1. Story and script
Pick a true story or legend with an object people can picture and a payoff. Write 120–200 words, short spoken sentences, one sentence ≈ one shot. Start in the middle of the action. Save `story.md` with a `## Script` section.

### 2. Write the spec
Turn each sentence into a shot in `spec.json` (see `docs/spec-reference.md`). Rules that make it look good:
- 1.5–3 s per shot, 20–35 shots for 60s.
- Change camera scale every 2–3 shots: wide (`distance` 6–8), medium (3–4), close-up on a face or object (1.2–2 with `"dof": true`).
- Every shot moves: `push_in`, `pull_out`, `orbit`, `crane_up`, `pan`.
- Faces carry the acting: `neutral`, `angry`, `sad`, `happy`, `shocked`, `smug`, `talk`. Add `shake`, `nod`, `jump`, `tremble`, `walk`, `talk` actions for motion.
- Reuse the same character definitions in every shot so everyone looks the same.

### 3. Check (fast, ~5 s per shot on CPU)
```bash
blender -b -P scripts/render_shorts.py -- spec.json --check --res 540x960
```
Open `out/contact_sheet.png` and look at it. Fix: characters out of frame (move `at` or the camera `target`/`distance`), too dark (switch `world`, add `candles`), wrong face. Repeat until every still reads clearly without sound.

### 4. Render
Tell the user how long it will take first. EEVEE on a normal GPU: roughly 0.2–1 s per frame at 1080×1920, so a 60 s short (1,800 frames) is about 10–30 minutes. Without a GPU, use `--engine CYCLES --samples 16` and a lower `--res` for drafts.
```bash
blender -b -P scripts/render_shorts.py -- spec.json                 # final, 1080x1920, EEVEE
blender -b -P scripts/render_shorts.py -- spec.json --res 540x960   # draft
blender -b -P scripts/render_shorts.py -- spec.json --shot 7        # re-render one shot
```
Clips land in `out/clips/01.mp4, 02.mp4, …`.

### 5. Voice + captions
Generate `vo.mp3` from the script (calm narrator, small pauses). Then:
```bash
python3 scripts/assemble.py --clips out/clips --vo vo.mp3 --script story.md --shots spec.json --out final.mp4
```
The assembler fits the shot timeline to the voice, burns white 1–2 word captions at 70% height (change with `--color`, `--words`, `--ypos`), and can mix `--music bed.mp3` under the voice.

### 6. Check the final
Grab 3 stills (`ffmpeg -ss 5 -i final.mp4 -frames:v 1 check.jpg`) and look at them before handing over.

---

## Optional: live control with Blender MCP
If the user wants Claude to move things around inside an open Blender window, they can install the open-source Blender MCP add-on (github.com/ahujasid/blender-mcp) and connect it to Claude. This skill does not need it: the spec + script path above works headless and is repeatable.

## Limits (say them honestly)
- The characters are simple by design. This is not Pixar-level animation; it is the 2.5D cartoon look that works in story shorts.
- Voiceover still needs a TTS of the user's choice.
- Rendering time depends on the computer. A GPU makes it many times faster.
