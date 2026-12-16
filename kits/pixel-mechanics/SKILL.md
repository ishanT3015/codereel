---
name: pixel-mechanics-shorts
description: Make pixel-art "How does a ___ work?" mechanism shorts - retro cutaway animation of everyday objects (zip tie, lighter, stapler, mousetrap, seatbelt...) with a hazard-striped title card, REAL SPEED / SLOW 50X HUD, labelled parts and a real-speed replay. Pure code (canvas + ffmpeg) with synthesized SFX and chiptune music, so every video renders for $0 with no AI image or video credits. Use for mechanism explainers, "how it works" shorts, or videos like 1up_mechanics.
---

# Pixel Mechanics Shorts

A 9:16 short that shows how a small everyday mechanism works: real-speed hook → zoom into a cutaway → SLOW 50X with labelled parts → the key moment → REAL SPEED replay. Everything is drawn on a 270x480 pixel canvas and upscaled x4 (nearest neighbour) to 1080x1920, so it looks like pixel art.

## Why the format works
- The object is something everyone has used but never understood (zip tie, click pen, lighter, seatbelt).
- The question is the hook: "HOW DOES A ZIP TIE WORK?" plus a one-line teaser ("LOCKS IN UNDER AN INCH").
- Slow motion + 2-word labels make one hidden trick obvious (a pawl, a latch, a spring).
- The real-speed replay at the end gives the "ohhh" moment and makes people rewatch. 15-25 s total.

## Workflow
1. Pick an object and find its ONE hidden trick. Research it if unsure: mechanism facts must be correct.
2. Model it as a side cutaway from simple parts (below). Keep it to 4-10 parts. Write `examples/<name>.json` (start from `examples/mousetrap.json`).
3. Script the timeline: title card (0-2.8 s) → real-speed setup → camera zoom + `SLOW 50X` → labels one by one (2 lines, max ~18 characters each) → the key moment → `REAL SPEED` replay with flash + shake + snap SFX.
4. `python3 scripts/render.py spec.json --check` → look at `out/contact_sheet.jpg` (12 stills, or set `checkpoints`). Fix overlaps and timing.
5. `python3 scripts/render.py spec.json` → MP4 with SFX + chiptune bed. `--no-music` for SFX only, `--voice v.mp3` to add a voiceover, `"music": "file.mp3"` in the spec to use your own track.

Setup once: `pip install playwright pillow numpy && python -m playwright install chromium`, plus ffmpeg.

## Spec reference
World coordinates are pixels on the 270x480 canvas. Any number can be animated with keyframes: `[[t, value, ease?], ...]`, ease = linear | in | out | inout (default) | snap | back. To make an instant jump, put two keys 0.05 s apart (use a `flash` to hide it).

Top level: `name`, `handle`, `theme` (yellow | blue | pink | green | dark), `duration`, `floor_y`,
`title` {top, subject, bottom, sub, until}, `hud` {unit, value, decimals, slow}, `speed` [[t, "REAL SPEED" | "SLOW 50X" | any 2 words]],
`camera` [[t, cx, cy, zoom, ease?]], `shake` [[t, seconds, strength]], `flash` [t...], `sfx` [[t, click | snap | boing | squeak | whoosh | hiss | ding]], `checkpoints` [t...].

Parts (`parts`, drawn by `z`, then order). Common: `id`, `type`, `x`, `y` (pivot), `rot` (degrees, clockwise), `scale`, `parent` (inherit another part's transform - use for things riding on a lever), `color`, `depth` (pixel extrusion, 0 = flat), `hatch` ("dark" | true = diagonal section lines for cut surfaces), `shine` (false to disable edge highlight), `show` (0..1 visibility), `z`.
- `box` w, h, ox, oy · `rod` len, thick, ox (extends along +x from the pivot - rotate it for levers) · `poly` points [[x,y]...] around the pivot · `circle` r · `gear` r, teeth, tooth (spin it with `rot`) · `rack` len, h, teeth, tooth, saw (ratchet teeth: zip ties, cable locks)
- `spring` len, coils, width, thick (animate `len` to compress) · `coil` r, turns, spacing (torsion spring) · `wire` points, thick · `flame` h, w · `liquid` w, h, level · `spark` at, life, r, n

Overlays: `labels` [{t0, t1, text: ["PART", "WHAT IT DOES"], x, y, to: {part, x, y} | {x, y}}] draws a black label with a dotted leader to the point; `arrows` [{t0, t1, part | x/y, dir: right | left | up | down}].

## Topic ideas
Zip tie (ratchet pawl) · click pen (rotating cam) · lighter (flint wheel + gas valve) · stapler (anvil folds the legs) · seatbelt (inertia locking pawl) · door latch (sloped bolt) · padlock (spring shackle) · toilet flush (float valve) · retractable tape measure (coiled spring) · bike freewheel (pawls) · nail clipper (lever) · mechanical pencil (clutch jaws) · bottle opener · spray bottle (piston + check valve) · umbrella (runner and spring catch).

## Rules
- Mechanism facts must be right. If you are not sure, research or simplify; never invent a part.
- Original drawings and scripts only: use the format, never trace another creator's video.
- Keep labels to two short lines; never more than two labels on screen at once.
