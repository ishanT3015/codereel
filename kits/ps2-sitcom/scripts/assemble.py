#!/usr/bin/env python3
"""Assemble a PS2-style sitcom short: one AI clip per dialogue line, burned yellow captions, hard cuts.

  python3 assemble.py project/script.json                # -> project/out/<name>.mp4
  python3 assemble.py project/script.json --check        # contact sheet of every shot with its caption

script.json:
{
  "name": "the-intern",
  "format": "square" | "vertical",           // 1080x1080 or 1080x1920
  "music": "music.mp3",                        // optional, mixed 22 dB under dialogue
  "lines": [
    {"speaker": "MAYA", "text": "You speak SEVEN languages?!", "clip": "shots/01.mp4", "audio": "voice/01.mp3"},
    ...
  ]
}
- "audio" is optional: without it the clip's own audio is used (e.g. a video model that speaks the line).
- Each shot lasts as long as its line (+0.2 s). Short clips are slowed (down to 0.8x) and then held; long clips are trimmed.
Needs ffmpeg/ffprobe on PATH.
"""
import json, os, subprocess, sys, tempfile, shutil

FONT_CANDIDATES = ["/System/Library/Fonts/Supplemental/Arial Bold.ttf", "C:/Windows/Fonts/arialbd.ttf",
                   "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
                   "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"]


def run(cmd):
    subprocess.run(cmd, check=True)


def dur(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                       capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except ValueError:
        return 0.0


def has_audio(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", path],
                       capture_output=True, text=True)
    return bool(r.stdout.strip())


def ass_escape(t):
    return t.replace("\\", "\\\\").replace("{", "(").replace("}", ")").replace("\n", "\\N")


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    spec_path = os.path.abspath(sys.argv[1]); base = os.path.dirname(spec_path)
    spec = json.load(open(spec_path, encoding="utf-8"))
    W, H = (1080, 1920) if spec.get("format") == "vertical" else (1080, 1080)
    out_dir = os.path.join(base, "out"); os.makedirs(out_dir, exist_ok=True)
    font = next((f for f in FONT_CANDIDATES if os.path.exists(f)), None)
    font_name = "Arial" if font and "arial" in font.lower() else ("Liberation Sans" if font and "Liberation" in font else "DejaVu Sans")
    size = int(W * 0.052)
    marginv = int(H * (0.12 if spec.get("format") == "vertical" else 0.07))
    color = spec.get("caption_color", "FFE600")  # RRGGBB
    bgr = color[4:6] + color[2:4] + color[0:2]
    work = tempfile.mkdtemp(prefix="sitcom_")
    segs = []
    try:
        for i, ln in enumerate(spec["lines"]):
            clip = os.path.join(base, ln["clip"])
            aud = os.path.join(base, ln["audio"]) if ln.get("audio") else None
            if aud and not os.path.exists(aud):
                aud = None
            cd = dur(clip)
            d = (dur(aud) if aud else cd) + float(ln.get("pad", 0.2))
            speed = 1.0
            if cd < d:
                speed = max(0.8, cd / d)
            ass = os.path.join(work, f"{i:02d}.ass")
            with open(ass, "w", encoding="utf-8") as f:
                f.write(f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,{font_name},{size},&H00{bgr},&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,{max(4, size // 11)},2,2,60,60,{marginv},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.00,0:10:00.00,Cap,,0,0,0,,{ass_escape(ln['text'])}
""")
            seg = os.path.join(work, f"{i:02d}.mp4")
            fontsdir = os.path.dirname(font) if font else "."
            vf = (f"setpts=PTS/{speed},scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},"
                  f"tpad=stop_mode=clone:stop_duration={d},fps=30,"
                  f"subtitles='{ass}':fontsdir='{fontsdir}',format=yuv420p")
            cmd = ["ffmpeg", "-y", "-v", "error", "-i", clip]
            if aud:
                cmd += ["-i", aud]; amap = "1:a"
            elif has_audio(clip):
                amap = "0:a"
            else:
                cmd += ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"]; amap = "1:a"
            cmd += ["-filter_complex", f"[0:v]{vf}[v];[{amap}]aresample=48000,aformat=channel_layouts=stereo,apad[a]",
                    "-map", "[v]", "-map", "[a]", "-t", f"{d:.3f}",
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "aac", "-b:a", "192k", seg]
            run(cmd)
            segs.append(seg)
            print(f"  shot {i+1:02d}  {d:4.1f}s  {ln.get('speaker','')}: {ln['text']}")

        if "--check" in sys.argv:
            from PIL import Image
            thumbs = []
            for s in segs:
                p = s + ".jpg"; run(["ffmpeg", "-y", "-v", "error", "-ss", str(dur(s) / 2), "-i", s, "-frames:v", "1", "-vf", "scale=270:-1", p]); thumbs.append(Image.open(p))
            cols = 6; rows = (len(thumbs) + cols - 1) // cols; tw, th = thumbs[0].size
            sheet = Image.new("RGB", (cols * tw, rows * th), (20, 20, 20))
            for k, im in enumerate(thumbs):
                sheet.paste(im, ((k % cols) * tw, (k // cols) * th))
            sheet.save(os.path.join(out_dir, "contact_sheet.jpg")); print("contact sheet:", os.path.join(out_dir, "contact_sheet.jpg"))
            return

        lst = os.path.join(work, "list.txt")
        with open(lst, "w") as f:
            for s in segs:
                f.write(f"file '{s}'\n")
        joined = os.path.join(work, "joined.mp4")
        run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", joined])
        final = os.path.join(out_dir, f"{spec.get('name', 'sitcom')}.mp4")
        music = spec.get("music"); music = os.path.join(base, music) if music else None
        if music and os.path.exists(music):
            total = dur(joined)
            run(["ffmpeg", "-y", "-v", "error", "-i", joined, "-stream_loop", "-1", "-i", music, "-filter_complex",
                 f"[1:a]volume=-22dB,afade=t=out:st={max(0, total - 1.5):.2f}:d=1.5[m];[0:a][m]amix=inputs=2:duration=first:normalize=0[a]",
                 "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", final])
        else:
            run(["ffmpeg", "-y", "-v", "error", "-i", joined, "-c", "copy", "-movflags", "+faststart", final])
        print(f"Done: {final}  ({dur(final):.1f}s, {len(segs)} shots)")
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    main()
