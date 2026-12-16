---
name: mildly-style
description: Make Mildly-Elsewhere-style 3D engineering story shorts - a guy does something that looks dumb (floods his own basement, sprays his trees before a freeze), the neighbours laugh, then real physics proves him right. Realistic 3D suburban renders, cutaways, calm narrator, white captions. Claude researches the real fact, writes the story and every shot prompt, then assembles clips + voiceover + captions. Use for "what if" engineering/physics shorts or videos like Mildly Elsewhere.
---

# Mildly Elsewhere Style

A 45-75 s short in clean realistic 3D (game-engine / Blender look): American suburb, cutaway views of basements, soil layers and walls, slow drone-like camera moves, one narrator, small white captions. The story always flips: the "dumb" move is the smart one.

## The formula (never skip a beat)
1. **Hook (0-3 s):** the weird action as a fact. "He flooded his own basement, on purpose."
2. **Context (3-10 s):** the threat everyone is preparing for (flood, freeze, wildfire, storm).
3. **Mockery (10-20 s):** neighbours do the "normal" thing and laugh at him. One spoken jab in quotes.
4. **Turn (20-35 s):** the threat arrives; the normal approach starts failing. Show it in a cutaway.
5. **The physics (35-55 s):** the real reason, explained with one everyday analogy (a full soda can will not crush, an empty one will).
6. **Payoff (last 5-10 s):** his house is fine; a one-line callback to the jab. Optional: "Official guides really say..." if true.

Rules: present tense, short sentences, ~2.5 words per second, 120-170 words. The fact must be real and checkable. Research it first and do not invent numbers. No real people or brands.

## Workflow
1. Pick a fact from `blueprints/ideas.md` (or a new one) and **verify it** with a quick search. Note the source.
2. Write `story.md` with a `## Script` section (narration only) and a `## Shots` list: one shot per sentence, each with camera (drone / street / cutaway / close-up / interior), what moves, and the caption line. Example: `examples/frost-oranges.md`.
3. Images: for each shot use `style/style-lock.md` + the shot description. Keep the hero (same face, same red t-shirt and cap) and his house identical in every shot: generate a reference first and attach it every time.
4. Video: image-to-video, 3-5 s per shot, slow camera move, natural physics (water, ice, smoke), no cuts inside a clip. Save as `clips/01.mp4`, `02.mp4`...
5. Voice: calm, slightly amused male storyteller (TTS), one take of the whole script -> `vo.mp3`.
6. Assemble: `python3 scripts/assemble.py --clips clips --vo vo.mp3 --script story.md --out final.mp4` (white sentence-case captions, 3-4 words at a time, at 66% height; `--music bed.mp3` optional).

## Rules
- Real physics/engineering only; when in doubt, simplify instead of inventing.
- Safety: if the video shows something risky (fire, floods, electricity), the narration must make the safe/official approach clear and never encourage copying a dangerous act.
- Original characters and houses; no other creator's footage or exact scripts.
