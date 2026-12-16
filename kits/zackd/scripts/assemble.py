#!/usr/bin/env python3
"""Assemble a Zack D. Films style short: clips + voiceover + word captions -> 1080x1920 MP4.

Usage:
  python3 assemble.py --clips clips/ --vo vo.mp3 --script story.md [--shots shots.json]
                      [--music bed.mp3] [--font Poppins] [--out final.mp4]

clips/ holds 01.mp4, 02.mp4 ... (or .png/.jpg stills, which get a slow zoom).
story.md: narration is read from the "## Script" section if present, else the whole file
(headings and "Title:"/"Kicker:" lines are skipped).
Needs: ffmpeg + ffprobe on PATH. Optional: faster-whisper for exact word timing.
"""
import argparse, json, os, re, shutil, subprocess, sys, tempfile

W, H, FPS = 1080, 1920, 30
VIDEO_EXT = {".mp4", ".mov", ".webm", ".mkv", ".m4v"}
IMAGE_EXT = {".png", ".jpg", ".jpeg", ".webp"}


def run(cmd):
    r = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if r.returncode != 0:
        sys.exit("ffmpeg failed:\n" + " ".join(cmd) + "\n" + r.stderr[-2000:])
    return r


def duration(path):
    r = run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path])
    return float(r.stdout.strip())


def read_script(path):
    text = open(path, encoding="utf-8").read()
    m = re.search(r"^##\s*Script\s*$(.*?)(?=^##\s|\Z)", text, re.S | re.M | re.I)
    if m:
        text = m.group(1)
    lines = []
    for ln in text.splitlines():
        s = ln.strip()
        if not s or s.startswith("#") or re.match(r"(?i)^(title|kicker)\s*:", s):
            continue
        lines.append(s.lstrip("-*> ").strip())
    return " ".join(lines)


MAX_WORDS = 2

def chunk_words(words, max_words=None, max_chars=14):
    max_words = max_words or MAX_WORDS
    """Group words into 1-3 word captions, breaking after punctuation."""
    out, cur = [], []
    for w in words:
        cur.append(w)
        joined = " ".join(x["w"] if isinstance(x, dict) else x for x in cur)
        end_punct = re.search(r"[.,!?;:…]$", w["w"] if isinstance(w, dict) else w)
        if len(cur) >= max_words or len(joined) >= max_chars or end_punct:
            out.append(cur)
            cur = []
    if cur:
        out.append(cur)
    return out


def speech_segments(vo, total):
    """Speech spans from ffmpeg silencedetect."""
    r = subprocess.run(["ffmpeg", "-i", vo, "-af", "silencedetect=noise=-35dB:d=0.25", "-f", "null", "-"],
                       stderr=subprocess.PIPE, stdout=subprocess.DEVNULL, text=True)
    starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", r.stderr)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", r.stderr)]
    segs, pos = [], 0.0
    for s, e in zip(starts, ends + [total] * (len(starts) - len(ends))):
        if s - pos > 0.05:
            segs.append((pos, s))
        pos = e
    if total - pos > 0.05:
        segs.append((pos, total))
    return segs or [(0.0, total)]


def captions_even(text, vo, total):
    words = text.split()
    chunks = chunk_words(words)
    weights = [sum(len(w) + 1 for w in c) for c in chunks]
    segs = speech_segments(vo, total)
    speech = sum(e - s for s, e in segs)
    wsum = float(sum(weights))

    def map_time(t):  # t in [0, speech] -> real time across segments
        for s, e in segs:
            if t <= e - s:
                return s + t
            t -= e - s
        return segs[-1][1]

    caps, acc = [], 0.0
    for c, wt in zip(chunks, weights):
        a = acc / wsum * speech
        acc += wt
        b = acc / wsum * speech
        caps.append((map_time(a), map_time(b), " ".join(c)))
    return caps


def captions_whisper(vo):
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        return None
    try:
        model = WhisperModel("small", device="cpu", compute_type="int8")
        segs, _ = model.transcribe(vo, word_timestamps=True)
        words = [{"w": w.word.strip(), "s": w.start, "e": w.end} for s in segs for w in (s.words or []) if w.word.strip()]
    except Exception as e:  # model download failed, offline, etc. -> fall back to even timing
        print("faster-whisper unavailable (" + type(e).__name__ + "), using even timing")
        return None
    caps = []
    for c in chunk_words(words):
        caps.append((c[0]["s"], c[-1]["e"], " ".join(x["w"] for x in c)))
    return caps


def ass_time(t):
    t = max(0.0, t)
    h = int(t // 3600); m = int(t % 3600 // 60); s = t % 60
    return f"{h}:{m:02d}:{s:05.2f}"


def write_ass(caps, path, font, size, color="FFFFFF", ypos=0.70):
    rgb = color.lstrip("#"); bgr = rgb[4:6] + rgb[2:4] + rgb[0:2]
    marginv = int(H * (1 - ypos))
    head = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,{font},{size},&H00{bgr},&H00{bgr},&H00000000,&H90000000,1,0,0,0,100,100,0,0,1,4.5,3,2,70,70,{marginv},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    with open(path, "w", encoding="utf-8") as f:
        f.write(head)
        for i, (a, b, txt) in enumerate(caps):
            if i + 1 < len(caps):
                b = max(b, caps[i + 1][0])  # no gaps between captions
            txt = txt.replace("{", "(").replace("}", ")")
            f.write(f"Dialogue: 0,{ass_time(a)},{ass_time(b)},Cap,,0,0,0,,{{\\fad(40,0)}}{txt}\n")


def render_segment(src, dur, out):
    ext = os.path.splitext(src)[1].lower()
    scale = f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1"
    if ext in IMAGE_EXT:
        frames = max(1, round(dur * FPS))
        vf = (f"scale={W*2}:{H*2}:force_original_aspect_ratio=increase,crop={W*2}:{H*2},"
              f"zoompan=z='1+0.08*on/{frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s={W}x{H}:fps={FPS},setsar=1")
        cmd = ["ffmpeg", "-y", "-v", "error", "-loop", "1", "-i", src, "-vf", vf, "-frames:v", str(frames)]
    else:
        vf = f"{scale},fps={FPS},tpad=stop_mode=clone:stop_duration={dur:.3f}"
        cmd = ["ffmpeg", "-y", "-v", "error", "-i", src, "-vf", vf, "-t", f"{dur:.3f}", "-an"]
    cmd += ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", out]
    run(cmd)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--clips", required=True)
    ap.add_argument("--vo", required=True)
    ap.add_argument("--script", required=True)
    ap.add_argument("--shots")
    ap.add_argument("--music")
    ap.add_argument("--font", default="Poppins")
    ap.add_argument("--size", type=int, default=112)
    ap.add_argument("--color", default="FFFFFF", help="caption color hex, e.g. FFFFFF or F5D547")
    ap.add_argument("--ypos", type=float, default=0.70, help="caption baseline, fraction of height from top")
    ap.add_argument("--words", type=int, default=2, help="max words per caption")
    ap.add_argument("--tail", type=float, default=0.4, help="seconds of picture after the voice ends")
    ap.add_argument("--out", default="final.mp4")
    a = ap.parse_args()
    global MAX_WORDS
    MAX_WORDS = a.words

    for tool in ("ffmpeg", "ffprobe"):
        if not shutil.which(tool):
            sys.exit(f"{tool} not found. Install ffmpeg first.")

    clips = sorted(os.path.join(a.clips, f) for f in os.listdir(a.clips)
                   if os.path.splitext(f)[1].lower() in VIDEO_EXT | IMAGE_EXT)
    if not clips:
        sys.exit("No clips found in " + a.clips)

    vo_len = duration(a.vo)
    total = vo_len + a.tail

    durs = None
    if a.shots and os.path.exists(a.shots):
        shots = json.load(open(a.shots, encoding="utf-8"))
        d = [float(s.get("duration", 0) or 0) for s in shots][:len(clips)]
        if len(d) == len(clips) and all(x > 0 for x in d):
            durs = d
    if not durs:
        durs = [1.0] * len(clips)
    k = total / sum(durs)
    durs = [x * k for x in durs]

    caps = captions_whisper(a.vo)
    if caps:
        print("Captions: faster-whisper word timing")
    else:
        caps = captions_even(read_script(a.script), a.vo, vo_len)
        print("Captions: spread over detected speech (install faster-whisper for exact timing)")

    tmp = tempfile.mkdtemp(prefix="toon_")
    try:
        parts = []
        for i, (c, d) in enumerate(zip(clips, durs)):
            p = os.path.join(tmp, f"seg{i:03d}.mp4")
            render_segment(c, d, p)
            parts.append(p)
            print(f"  shot {i+1}/{len(clips)}  {os.path.basename(c)}  {d:.2f}s")
        lst = os.path.join(tmp, "list.txt")
        with open(lst, "w") as f:
            f.writelines(f"file '{p}'\n" for p in parts)
        joined = os.path.join(tmp, "joined.mp4")
        run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", joined])

        ass = os.path.join(tmp, "caps.ass")
        write_ass(caps, ass, a.font, a.size, a.color, a.ypos)
        ass_esc = ass.replace("\\", "/").replace(":", "\\:")

        cmd = ["ffmpeg", "-y", "-v", "error", "-i", joined, "-i", a.vo]
        if a.music:
            cmd += ["-stream_loop", "-1", "-i", a.music]
            af = "[1:a]volume=1.0[v];[2:a]volume=-22dB[m];[v][m]amix=inputs=2:duration=first:normalize=0,apad[a]"
        else:
            af = "[1:a]apad[a]"
        cmd += ["-filter_complex", f"[0:v]subtitles='{ass_esc}'[vv];{af}", "-map", "[vv]", "-map", "[a]",
                "-t", f"{total:.3f}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", a.out]
        run(cmd)
        print(f"Done: {a.out}  ({total:.1f}s, {len(clips)} shots, {len(caps)} captions)")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
