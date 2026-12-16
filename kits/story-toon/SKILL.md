---
name: story-toon-shorts
description: Make viral illustrated story shorts (60-90s vertical, hand-drawn cartoon style, calm narrator, word-by-word yellow captions, big gold title thumbnail) from one prompt. Writes the story, locks the art style, plans every shot with image and motion prompts, then assembles the final MP4 with captions and cover using FFmpeg. Use when the user asks for a story short, parable short, history story video, cartoon story reel, or "/story-toon-shorts".
---

# Story Toon Shorts (`/story-toon-shorts`)

The format: a true or legendary story with a twist, told by a calm narrator over hand-drawn cartoon shots that cut every 1.5–3 seconds, with 1–3 word yellow captions in the middle of the screen. The thumbnail is the main character + 2–3 huge gold words ("NO MERCY", "SENTENCED TO DEATH", "FIRST MILLIONAIRE").

Why it works: a life-or-death situation in the first second, a clever hero, a twist the viewer doesn't see coming, and a one-line moral at the end that people quote in the comments.

Output of this skill, in order:
1. `story.md` (script + title)
2. `style.md` (style lock + character sheet)
3. `shots.json` (shot list with image + motion prompts and durations)
4. after the user generates the clips and voiceover: `final.mp4` + `cover.png` via the scripts

Always use `style/style-lock.md` and `blueprints/story-ideas.md` from this skill folder.

---

## Step 1 — Pick the story (if the user didn't give one)

Good stories have all 4:
- **Stakes in sentence 1**: someone is about to die, lose everything, or be humiliated.
- **A clever move**: the hero wins with wit, patience, kindness or a trick, not strength.
- **A reversal**: the powerful person gets what they deserved, or learns.
- **A moral in one line**: short enough to be a comment.

Sources: folk tales and parables (Ottoman, Persian, Chinese, Japanese, Russian, Jewish, African), historical anecdotes, famous scams, survival stories. See `blueprints/story-ideas.md` for 30 ready ones.

Avoid: real living people, gore, sexual content, stories that mock a nationality or religion.

## Step 2 — Write the script (150–230 words for 60–90s)

Rules:
- Present tense. Short sentences. Plain words. Spoken, not written.
- Line 1 = the danger. ("He's being dragged toward a pit full of starving hunting dogs.")
- Line 2–3 = why. Who ordered it.
- Middle = the clever move, step by step, with one concrete number ("Just for ten days.").
- The twist lands at ~80% of the runtime.
- Last line = the moral, max 12 words. No "moral of the story".
- No questions to the viewer, no "like and subscribe".

Also write:
- **Title**: 2–3 words, all caps, emotional ("NO MERCY", "TEN DAYS", "THE DOG PIT").
- **Small line above title** (optional): 2–3 words ("SENTENCED TO").

Save as `story.md`.

## Step 3 — Lock the style and characters

Copy the style lock from `style/style-lock.md` exactly. Then write a **character sheet**: for each character (max 4), one fixed line: age, face, hair/beard, clothes with colors, one signature detail. These lines are pasted into every prompt where the character appears. Never paraphrase them.

Save as `style.md`.

## Step 4 — Shot list (`shots.json`)

One shot per 1–3 caption chunks. 25–45 shots for 60–90s. Every 3–4 shots change the camera: wide, medium, close-up, extreme close-up (eyes, hands, gold coins), over-the-shoulder.

Format (array):
```json
[
  {
    "id": 1,
    "line": "He's being dragged toward a pit",
    "duration": 2.2,
    "image_prompt": "<STYLE LOCK>, <CHARACTER LINE>, two guards drag the old man by the arms along a stone wall, night, torches, medium shot, 9:16",
    "motion_prompt": "guards pull him forward, slow push-in, subtle head turn"
  }
]
```
Motion prompt rules: ONE action + ONE camera move. Subtle motion looks better in this style than big action.

Durations must add up to the voiceover length (estimate 2.6 words per second until the VO exists).

## Step 5 — Generate (user side, any tools)

Tell the user exactly this, short:
1. Generate the **voiceover** from `story.md`: calm, deep, older male storyteller, slow pace, small pauses after each sentence. Any TTS works (ElevenLabs, CapCut, free TTS). Save as `vo.mp3`.
2. Generate **one image per shot** with `image_prompt` in any image model. First generate the character close-ups and reuse them as reference images so faces stay the same.
3. Animate each image with `motion_prompt` in any image-to-video model (5s clips are fine; the assembler trims them). Name files `01.mp4`, `02.mp4`, … in a folder `clips/`. Still images (`01.png`) also work: the assembler adds a slow Ken Burns zoom.
4. Generate the **cover image**: the main character, centered, upper third empty for the title.

## Step 6 — Assemble (runs here, $0)

Requires `ffmpeg` and Python 3 (`pip install pillow`). Optional for perfect caption timing: `pip install faster-whisper`.

```bash
python3 scripts/assemble.py --clips clips/ --vo vo.mp3 --script story.md --shots shots.json --out final.mp4
python3 scripts/cover.py --image cover.png --title "NO MERCY" --kicker "SENTENCED TO" --out thumb.png
```

What `assemble.py` does:
- scales and crops every clip to 1080×1920, trims or holds it to its shot duration, stretches the whole timeline to the voiceover length
- turns stills into slow zoom shots
- splits the narration into 1–3 word captions; times them with faster-whisper if installed, otherwise spreads them over the speech (detected with ffmpeg silencedetect) by word length
- burns yellow captions with a soft dark shadow in the lower part of the frame (about 80% down), like the original format
- optional `--music bed.mp3` mixed at -22 dB under the voice

Check the result on 3 stills before sending: `ffmpeg -ss 5 -i final.mp4 -frames:v 1 check.jpg`.

## Step 7 — Post it

- Upload with the thumbnail as the cover.
- Caption: the title + the first line of the story + nothing else.
- Pin a comment with the moral.
