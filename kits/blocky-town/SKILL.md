---
name: blocky-town-shorts
description: Make viral blocky-town story shorts (toy-block 3D characters in a bright low-poly town, "what if" stories, fast cuts, yellow one-word captions) rendered locally in Blender for $0 in AI generations. Claude writes the story, builds the shot spec (blocky characters, buildings, roads, cars, clouds, camera moves), renders every shot in Blender and adds voiceover + captions with FFmpeg. Use when the user wants Roblox-style or blocky 3D story shorts, low-poly town animations, Goopie-style videos, or "/blocky-town-shorts".
---

# Blocky Town Shorts (`/blocky-town-shorts`)

The format: a short "what if" story in a bright toy-block town. "What if every kid in town did pull-ups to become the strongest?", "What if my town hid a giant golden dragon?". Characters have cube heads, flat faces and box limbs. The camera keeps moving, every shot 1–2 seconds, a friendly narrator, yellow one-word captions in the middle of the screen.

Why it works: kids and adults both recognise the toy-block game look, the stories escalate fast (small town → giant reward), and every shot is colourful and readable on a phone.

Everything visual renders in Blender on the user's computer. The only thing they bring is the voiceover (any TTS).

## Requirements
- Blender 4.2+ (free, blender.org), ffmpeg on PATH, Python 3 (`pip install pillow`; optional `pip install faster-whisper`).

## Files
- `scripts/render_shorts.py`: spec → one MP4 per shot (and stills + contact sheet in check mode)
- `scripts/assemble.py`: clips + voiceover → final MP4 with captions
- `docs/spec-reference.md`: all fields (use `"style": "blocky"` for characters)
- `examples/strongest-kid.json`: a 4-shot example in a town

## The loop

### 1. Story (60–120 words, 30–50 s)
Shape that works:
1. **Hook in line 1**: "My town has a weird rule: whoever does the most pull-ups gets a golden dragon."
2. **Escalation**: 3–4 beats, each bigger (10 pull-ups → 100 → the whole town watching).
3. **A twist**: the smallest kid wins, the dragon is real, the reward is huge.
4. **One-line ending** that invites a part 2.
Save as `story.md` with a `## Script` section.

### 2. Spec
- Characters: `"style": "blocky"` plus `shirt`, `pants`, `hair`, `skin`, `shoes`, `logo`, `logo_color`, `height`.
- Sets: `"world": "city"` (bright) or `day`, `sunset`, `night`. Town props: `building`, `skyscraper`, `road`, `car`, `lamp`, `fence`, `pole`, `cloud`, `mountain`, `tree`, `house`, `box`.
- Actions for blocky characters: `wave`, `cheer`, `pullup`, plus `jump`, `shake`, `nod`, `walk`, `talk`, `tremble`.
- Faces: `neutral`, `angry`, `sad`, `happy`, `shocked`, `smug`, `talk`.
- 1–2 s per shot. Alternate wide town shots, medium shots and face close-ups (`distance` 1.4–1.8 with `"dof": true`).

### 3. Check (fast)
```bash
blender -b -P scripts/render_shorts.py -- spec.json --check --res 540x960
```
Look at `out/contact_sheet.png`. Fix framing, faces, colours.

### 4. Render
```bash
blender -b -P scripts/render_shorts.py -- spec.json
```
Tell the user the time first: EEVEE on a normal GPU is about 10–30 minutes for 45 s at 1080×1920. Without a GPU use `--engine CYCLES --samples 16 --res 540x960` for a draft.

### 5. Voice + captions (yellow, one word, center)
```bash
python3 scripts/assemble.py --clips out/clips --vo vo.mp3 --script story.md --shots spec.json --out final.mp4 --color F5D547 --words 1 --ypos 0.62
```

### 6. Check 3 stills of `final.mp4` before handing it over.

## Limits
The characters are simple toy-block figures built from boxes. They read clearly on a phone, but this is not a game engine or Pixar-level animation.
