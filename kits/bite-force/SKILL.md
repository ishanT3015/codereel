---
name: bite-force-shorts
description: Make "which animal can break it?" bite-force tournament shorts (coded 2D animation, 9:16, 25-60s) for $0 in AI generations. Claude builds a JSON spec of animals and objects, the engine animates jaws, a force gauge, breaking debris, an object ladder and banners in a headless browser, and exports an MP4 with synthesized crunch sound effects. Use when the user wants satisfying physics or bite-force videos, "can anyone break the old phone/TV" style reels, coded animation shorts, or "/bite-force-shorts".
---

# Bite Force Shorts (`/bite-force-shorts`)

The format: animals take turns biting objects on a pedestal. Each object "breaks at" a set force. A gauge fills, the object cracks or survives, and a ladder on the right tracks the record. Stronger animals climb the ladder until one breaks the "ultimate object". Banners: JUST BARELY!, NEW RECORD!, CRACKED!, SO CLOSE!!, NOPE!

Why it works: a question in the title that people want answered, a scoreboard to watch, instant suspense every 3 seconds, satisfying destruction, and comments arguing about who should win.

Everything is code: no image or video generation, no voiceover needed.

## Requirements (user's computer)
```bash
pip install playwright pillow numpy
python -m playwright install chromium
```
plus `ffmpeg` on PATH.

## Files
- `engine/bite.js`, `engine/index.html`: the animation (canvas, deterministic, 1080×1920)
- `scripts/render.py`: spec → contact sheet (check) or MP4 with sound
- `examples/old-phone.json`: a full example

## The loop

### 1. Pick the question
"Which animal can break the old phone?", "Can anyone crack the steel safe?", "Which dog can break the bowling ball?". The last object is the hook: something people think is unbreakable.

### 2. Write `spec.json`
```json
{
  "name": "file-name-for-output",
  "title": "WHICH ANIMAL CAN\nBREAK THE OLD PHONE?",
  "subtitle": "9 animals · 1 winner",
  "cta": "Comment who you think wins next",
  "round_seconds": 3.2,
  "objects": [ {"name": "Walnut", "emoji": "🌰", "breaks_at": 70, "colors": ["#8B5A2B", "#C68E4E"]} ],
  "animals": [ {"name": "Hyena", "force": 500, "color": "#C9A46A", "snout": 0.75, "teeth": 1.0, "est": false} ]
}
```
Rules for a good tournament:
- 5–8 objects, sorted from easy to "impossible". Use a fitting emoji for each and 2–3 debris colors.
- 7–12 animals, ordered weakest to strongest. Use approximate published bite-force figures in kg-force and set `"est": true` for extinct or uncertain ones (T. rex, megalodon). Keep a note of the source numbers for the pinned comment.
- Put at least one fail before the big finish (an animal that almost breaks the ultimate object → "SO CLOSE!!").
- The last 1–2 animals should break the ultimate object.
- `snout` (0.5 short face … 1.2 long croc), `teeth` (0.7 … 1.5), `color` change the look of each jaw.
- `round_seconds` 2.6–3.4. Total length = 2.2 s intro + rounds + 1.6 s outro.

### 3. Check
```bash
python3 scripts/render.py spec.json --check
```
It prints each round's result and writes `out/contact_sheet.jpg`. Look at it. Adjust forces/thresholds until the story has a fail, a near miss and a big finish.

### 4. Render
```bash
python3 scripts/render.py spec.json
```
→ `out/<name>.mp4` with chomp, crack and fail sounds. Add `"music": "path/to/bed.mp3"` in the spec for a quiet music bed. About 1 minute of rendering for a 30 s video.

### 5. Post
Caption = the title question. Pin a comment with the bite-force sources and "numbers are approximate".
