---
name: mind-explained-shorts
description: Make faceless psychology explainer shorts in the "your mind explained" style - glowing white blob figures on a dark stage, one big glowing caption per beat, amber accent words, counters, bar charts and brain graphics. Pure code (HTML canvas + ffmpeg), no AI image or video generation. Use when the user wants psychology / behavior / "why do people..." shorts, stick-figure explainers, or videos like yourmindexplaineddaily or whatopia.
---

# Mind Explained Shorts

Turns a psychology idea into a 9:16 short: dark stage, soft glowing figures, a bold condensed caption that changes every beat, and simple data graphics. Everything is drawn in code, so a video costs $0 to render and is fully repeatable.

## What makes the format work
- **Hook = a behaviour the viewer recognises in themselves**: "Why do people who walk fast get annoyed...", "Why you only work at the last minute", "Why some people talk to themselves". Second person, present tense.
- **Turn**: "It's not laziness / impatience / weirdness..." then a real mechanism.
- **One credible anchor**: a real study, year, or named idea (e.g. Parkinson's law, 1955). Never invent a study, number or year. If unsure, phrase it without a number.
- **Visual metaphor per beat**: the caption says it, the figure acts it, one prop proves it.
- **Payoff**: a reframe or a tiny action ("give yourself a fake deadline"). 20-60 s total, 10-25 beats, each beat 1-2.5 s, captions 2-8 words.

## Workflow
1. Pick a topic (see ideas below) and write the script as short caption lines, one per beat.
2. Write the spec JSON (format below). Start from `examples/last-minute.json`.
3. `python3 scripts/render.py spec.json --check` and look at `out/contact_sheet.jpg`. Fix overlaps (move props with x/y), weak beats, typos.
4. Optional voiceover: record or TTS the caption lines as one file, then `python3 scripts/render.py spec.json --voice voice.mp3` - beat timings are fitted to the voice automatically (proportional to words per caption).
5. Without voice: `python3 scripts/render.py spec.json` - captions carry the story, with soft whooshes, ticks and a low pad.

Setup once: `pip install playwright pillow numpy && python -m playwright install chromium`, plus ffmpeg.

## Spec format
```json
{
  "name": "file-name",
  "handle": "yourhandle",            // small watermark, optional
  "accent": "#EBA93B",                // accent colour, optional
  "music": "path/to/music.mp3",       // optional, mixed at -20 dB
  "scenes": [
    { "caption": "Why do you only work", "accent_words": ["work"], "set": "room", "dur": 1.6, "cut": false,
      "actors": [ { "x": 0.4, "face": "sleepy", "label": "YOU", "phone": true, "arm": "up" } ],
      "props":  [ { "type": "clock", "x": 0.72, "y": 0.47, "red": true, "speed": 9 } ] }
  ]
}
```
Coordinates are fractions of the frame (x 0..1 left→right, y 0..1 top→bottom). The floor is at y≈0.72; figures stand on it.

**Scene**: `caption`, `accent_words` (shown in amber), `set` = plain | room | street | office | hall | night, `dur` seconds, `cut: true` for a hard cut instead of a crossfade, `caption_size`, `caption_y`.

**Actor**: `x`, `y` (omit to stand on the floor), `tone` = white | grey | dim | accent | red, `face` = neutral | smile | happy | sad | shock | annoyed | sleepy | bored, `hair` = bun | glasses, `arm` = down | up | wave | point | cheer, `phone`, `label` (e.g. YOU), `bubble` ("..." or a word), `enter` = pop (default) | left | right | fade | none, `delay`, `walk: {"to": 0.8, "start": 0, "end": 1.5}`, `shake`, `flip`, `scale`.

**Props** (`delay` and `back: true` work on all):
- `counter` value, label, prefix, suffix, size, count (seconds to count up)
- `bars` values [0..1], labels, title, height, accent
- `tag` / `sign` text (outlined mono label, e.g. "STUDY · 2019", "CAFÉ")
- `stamp` text (tilted box that pops in, e.g. "IMPATIENT?")
- `brain` accent, speed (spinning ticks = processing), scale
- `crowd` n, rows, seed, flow, highlight (index), ring
- `path` points [[x,y]...], draw (seconds) - amber dashed route
- `clock` red, speed · `phone` text, accent · `heart` · `text` text, size · `motion` (speed lines) · `desk` laptop

## Topic ideas
Why you remember embarrassing moments at night · why you rehearse arguments in the shower · why friend groups shrink after 25 · why you feel tired after doing nothing · why silence feels awkward · why you check your phone when it didn't buzz · why you work best under pressure · why some people talk to themselves · why you cringe at your old posts · why you feel left out even with friends · why overthinkers replay conversations · why messy people can be creative.

## Rules
- Psychology facts must be real and stated carefully ("studies suggest", name the idea). No medical or diagnostic claims.
- Original scripts and visuals only: copy the format, never another creator's exact video, captions or characters.
