---
name: ps2-sitcom-shorts
description: Make PS2-cutscene-style AI sitcom shorts - a recurring cast of glossy early-2000s video-game characters in one office, rapid deadpan dialogue, one line per shot, yellow captions and a twist last line. Claude writes the script and every image/video prompt, keeps the cast consistent, then assembles the clips with burned captions. Use for "PS2 characters" skits, AI sitcom pages, or videos like 3ddamien.
---

# PS2 Sitcom Shorts

A 30-60 s skit that looks like a PlayStation 2 cutscene: slightly low-poly glossy characters, sharp hair, a bright corporate office with a city skyline, static camera, hard cuts. Every shot is one line of dialogue with a big yellow caption. The last line flips the whole scene.

## Why it works
- **A cast people come back for.** The same 3-4 characters every episode, each with one exaggerated trait (the confident liar, the furious HR lady, the calm boss who agrees with everything).
- **Rapid escalation.** Each line raises the absurdity one step; no line longer than ~8 words.
- **Deadpan boss logic.** The straight man answers crazy claims with calm agreement ("Mm. Experience is experience."). The contrast is the joke.
- **Twist ending.** The last line reveals the scene was never what it seemed ("I'm the intern.").
- **Nostalgia look.** The PS2 style stops the scroll and does not read as generic "AI slop".

## Workflow
1. **Cast** - use `style/cast.md` (original characters) or design new ones the same way. Never base a character on a real person or celebrity (face, name or look), and never copy another creator's characters.
2. **Script** - pick a premise from `examples/premises.md` or invent one. Write 10-16 lines: SPEAKER + line + shot (wide / medium / close-up / over-the-shoulder). Rules: hook in line 1 (a crazy claim or question), escalate every line, the straight man agrees calmly, the last line is the twist. Save as `script.json` (format in `scripts/assemble.py`).
3. **Character sheets** - for each character generate one reference image (front + 3/4 + close-up) with the style lock from `style/style-lock.md`. Show them to the user and wait for approval. Attach the sheet to every later generation.
4. **Shots** - one image per line (image model of the user's choice), then animate it (image-to-video, 3-6 s, 1:1 or 9:16). Prompt = style lock + set + who is in frame + camera + the one action/expression for that line. If the video model can speak, put the line in the prompt; otherwise generate the voice with TTS (one fixed voice per character) and save as `voice/NN.mp3`.
5. **Assemble** - `python3 scripts/assemble.py project/script.json --check` (contact sheet), then without `--check` for the final MP4. Shots are timed to each line, captions are burned in yellow with a black outline, hard cuts, optional music 22 dB under.

## Prompt template (per shot)
```
PS2-era video game cutscene still, early-2000s 3D render, slightly low-poly glossy characters,
sharp spiky hair, soft bright office lighting, modern glass office with city skyline windows,
potted plants, white conference table. [SHOT: medium close-up over the shoulder of MAYA]
[CHARACTER: from reference sheet] [ACTION / EXPRESSION for this line]. Static camera, 1:1.
No text, no logos, no subtitles.
```
Video: "subtle idle motion, natural lip movement on the line, one small gesture: [gesture], static camera, 4 s".

## Rules
- Original characters and stories only. No real people, celebrity look-alikes or other creators' characters.
- Comedy stays light: no slurs, no punching down at real groups.
- Disclose AI where the platform asks for it.
