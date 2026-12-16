---
name: ricks-clips-style
description: Make viral 2.5D history and legend shorts (60-75s vertical, simple round-head cartoon characters inside rich cinematic 3D-looking worlds, fast camera moves, calm narrator, white 1-2 word captions) from one prompt. Writes the story, locks the look, plans every shot with image and motion prompts, then assembles the final MP4 with captions using FFmpeg. Use when the user asks for a history short, invention story, "how did they do this in ancient times" video, 2.5D cartoon story, "Ricks Clips style", or "/ricks-clips-style".
---

# Ricks Clips Style Shorts (`/ricks-clips-style`)

The format: a real moment from history (an invention, a trick, a disaster, a clever ruler) told in 60–75 seconds. Simple flat cartoon characters with round white heads and dot eyes stand inside detailed, cinematic, almost 3D environments: throne rooms, castles at sunset, stormy seas. The camera never stops: push-ins, extreme close-ups on objects, fast cuts every 1–2 seconds. A calm narrator. White 1–2 word captions in the lower middle of the screen.

Why it works:
- **Contrast**: silly simple characters + epic, beautiful worlds look like nothing else in the feed.
- **"No way that's real"**: every story is a true fact most people never heard ("2,000 years ago China built an earthquake detector").
- **Constant motion**: the eye always has something new, so people watch to the end and replay.

Output of this skill, in order:
1. `story.md` (script)
2. `style.md` (style lock + character sheet)
3. `shots.json` (shot list with image + motion prompts and durations)
4. after the user generates the clips and voiceover: `final.mp4` via `scripts/assemble.py`

Always use `style/style-lock.md` and `blueprints/story-ideas.md` from this skill folder.

---

## Step 1: Pick the story (if the user didn't give one)

All 4 must be true:
- **True or documented** (history, science, a famous legend clearly told as legend). Check the key facts before writing.
- **An object or machine people can picture**: a dragon vase, a giant wheel, a war machine, a secret tunnel.
- **A doubt moment**: someone laughs at the idea or nobody believes it.
- **A payoff**: it works, and it changes something big.

See `blueprints/story-ideas.md` for 30 ready ones.

## Step 2: Write the script (150–200 words for 60–75s)

- Start in the middle of the action, no intro: "He put a bronze ball in a dragon's mouth."
- Past tense storytelling, short sentences, spoken words.
- One sentence = one shot, roughly.
- Give the object a concrete detail and a number ("eight dragons", "six feet tall").
- The doubt moment around 40–50%: "The court laughed at him."
- The payoff at ~80%: the ball drops, the messenger arrives, the proof.
- Last line: what it led to, max 12 words. No "moral of the story", no questions, no "subscribe".

Save as `story.md` with a `## Script` section.

## Step 3: Lock the look and characters

Copy the style lock from `style/style-lock.md` exactly. Write one fixed line per character (max 4): head accessory, clothes and colors, face expression default. Paste these lines unchanged into every prompt where the character appears.

Save as `style.md`.

## Step 4: Shot list (`shots.json`)

30–45 shots for 60–75s, 1–2.5s each. Rules:
- Every 2–3 shots change scale: wide establishing → medium → extreme close-up of the object (gears, bronze, dragon teeth, a map).
- Every object shot gets a camera move: slow push-in, orbit, crane up, rack focus.
- Characters react with face swaps (eyes wide, eyebrows up), not big body acting.
- The doubt moment: wide shot of the court laughing. The payoff: extreme close-up of the mechanism working.

Format (array):
```json
[
  {
    "id": 1,
    "line": "He put a bronze ball",
    "duration": 1.6,
    "image_prompt": "<STYLE LOCK>, <CHARACTER LINE>, standing next to a giant bronze vase with golden dragon heads, imperial throne room, candles, medium shot, 9:16",
    "motion_prompt": "he lifts a small bronze ball toward a dragon's mouth, slow push-in"
  }
]
```
Motion prompt: ONE action + ONE camera move.

Durations must add up to the voiceover length (estimate 2.7 words per second until the VO exists).

## Step 5: Generate (user side, any tools)

Tell the user, short:
1. **Voiceover** from `story.md`: calm, friendly male narrator, medium pace, tiny pauses between sentences. Any TTS. Save as `vo.mp3`.
2. **Images**: one per shot from `image_prompt`, any image model. Generate each character once on a plain background first and reuse it as a reference so heads and clothes stay identical.
3. **Animate** each image with `motion_prompt` in any image-to-video model, 5s clips are fine (the assembler trims). Name them `01.mp4`, `02.mp4`… in `clips/`. Stills also work: the assembler adds a slow push-in.
4. **Cover**: pick the most dramatic frame (the object close-up or a shocked face). No big title needed in this format.

## Step 6: Assemble (runs here, $0)

Requires `ffmpeg` and Python 3. Optional for perfect caption timing: `pip install faster-whisper`.

```bash
python3 scripts/assemble.py --clips clips/ --vo vo.mp3 --script story.md --shots shots.json --out final.mp4
```

Defaults match the format: white captions, max 2 words, at 70% height. Change with `--color F5D547 --words 3 --ypos 0.8`. Add `--music bed.mp3` for a quiet music bed under the voice.

What it does: scales and crops every clip to 1080×1920, trims or holds it to its shot duration, fits the timeline to the voiceover, turns stills into slow push-ins, times captions with faster-whisper or spreads them over detected speech, mixes the audio.

Check 3 stills before sending: `ffmpeg -ss 5 -i final.mp4 -frames:v 1 check.jpg`.

## Step 7: Post it

- Caption: the first line of the story + one fact ("This was 2,000 years ago.").
- Pin a comment with the real name and year so people can look it up.
