---
name: zackd-style
description: Make viral 3D explainer shorts in the Zack D. Films style (30-60s vertical, realistic 3D renders of the body, objects and processes, extreme close-ups and cutaways, calm fast narrator, white 1-3 word captions). Claude picks a "what actually happens when..." fact, writes the script, locks the 3D look, plans every shot with image and motion prompts, then assembles the final MP4 with captions using FFmpeg. Use when the user asks for a 3D explainer short, "what happens inside" video, body or science fact short, Zack D. Films style, or "/zackd-style".
---

# Zack D. Films Style Shorts (`/zackd-style`)

The format: one surprising "what actually happens" fact explained in 30–60 seconds with clean, realistic 3D renders. The camera goes where a real camera can't: under the skin, inside a bullet, through a tree trunk. Every 1–2 seconds the view changes. A calm, quick narrator. White 1–3 word captions in the lower middle.

Why it works:
- **Curiosity in 1 second**: the first frame already shows the strange thing (a wound being stitched, a nail in a tree, a coffin).
- **Cutaways**: seeing inside things is satisfying and people replay it.
- **Short and dense**: no intro, no outro, one fact, done. High completion rate → more reach.

Output of this skill, in order:
1. `story.md` (script)
2. `style.md` (style lock + subject sheet)
3. `shots.json` (shot list with image + motion prompts and durations)
4. after the user generates the clips and voiceover: `final.mp4` via `scripts/assemble.py`

Always use `style/style-lock.md` and `blueprints/story-ideas.md` from this skill folder.

---

## Step 1: Pick the fact (if the user didn't give one)

All 4 must be true:
- **Real and checkable.** Look it up before writing. Medical topics: describe what happens, never give treatment advice.
- **Visual inside**: there is something hidden to reveal (layers of skin, the inside of a machine, roots under the ground).
- **"Wait, what?"**: most people believe the opposite or never thought about it.
- **A clean end state**: healed, fixed, exploded, solved.

See `blueprints/story-ideas.md` for 30 ready ones.

## Step 2: Write the script (80–150 words for 30–60s)

- Line 1 = the situation, in second person or about one person: "If you cut your leg this deep, doctors don't just tape it."
- Then the process step by step, each sentence = one visual step.
- One concrete number or name ("about 14 days", "the dermis").
- The surprising part at ~60–70%.
- End on the result, max 10 words. No questions, no "follow for more".

Save as `story.md` with a `## Script` section.

## Step 3: Lock the look

Copy the style lock from `style/style-lock.md` exactly. Write a **subject sheet**: the main object or body part, its materials and colors, and the background color (one per video, usually a clean soft blue sky gradient). Reuse it in every prompt.

Save as `style.md`.

## Step 4: Shot list (`shots.json`)

20–40 shots for 30–60s, 1–2s each. Rules:
- Shot 1 shows the strange thing already happening.
- Alternate: outside view → cutaway/cross-section → extreme macro → back outside.
- Cross-sections are clean and labeled by color, not by text (red blood vessels, yellow fat, pink muscle).
- Every shot has one slow camera move (push-in, orbit, slide along the object).

Format (array):
```json
[
  {
    "id": 1,
    "line": "If you cut your leg this deep",
    "duration": 1.8,
    "image_prompt": "<STYLE LOCK>, <SUBJECT>, a deep straight cut on a man's calf, clean soft blue background, medium close-up, 9:16",
    "motion_prompt": "slow push-in toward the cut"
  }
]
```
Motion prompt: ONE action + ONE camera move.

Durations must add up to the voiceover length (estimate 2.8 words per second until the VO exists).

## Step 5: Generate (user side, any tools)

Tell the user, short:
1. **Voiceover**: calm, quick, friendly male narrator. Any TTS. Save as `vo.mp3`.
2. **Images**: one per shot from `image_prompt`, any image model. Generate the outside view of the subject first and reuse it as a reference so the leg, tree or object stays identical.
3. **Animate** each image with `motion_prompt` in any image-to-video model. Name clips `01.mp4`, `02.mp4`… in `clips/`. Stills also work: the assembler adds a slow push-in.
4. Prefer real 3D? The same `shots.json` works as a shot plan in Blender; the `claude-blender-shorts` skill renders simple scenes for $0.

## Step 6: Assemble (runs here, $0)

Requires `ffmpeg` and Python 3. Optional for perfect caption timing: `pip install faster-whisper`.

```bash
python3 scripts/assemble.py --clips clips/ --vo vo.mp3 --script story.md --shots shots.json --out final.mp4 --words 3
```

Defaults: white captions at 70% height. Change with `--color`, `--words`, `--ypos`. Add `--music bed.mp3` for a quiet bed.

Check 3 stills before sending: `ffmpeg -ss 5 -i final.mp4 -frames:v 1 check.jpg`.

## Step 7: Post it

- Caption: the first line of the script.
- Pin a comment with the source of the fact.
