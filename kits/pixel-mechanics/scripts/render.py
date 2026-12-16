#!/usr/bin/env python3
"""Render a pixel-art "how does X work" mechanism short from a JSON spec. Pure code: no AI image/video generation.

  python3 render.py spec.json --check                 # 12 stills across the timeline + contact_sheet.jpg (fast)
  python3 render.py spec.json                         # full 1080x1920 MP4 with soft SFX
  python3 render.py spec.json --voice voice.mp3       # mix a voiceover (starts at 0s)
  python3 render.py spec.json --no-music              # SFX only, no chiptune bed
  python3 render.py spec.json --fps 30 --out out/

Needs: pip install playwright pillow numpy && python -m playwright install chromium ; ffmpeg on PATH.
"""
import base64, json, math, os, shutil, subprocess, sys, tempfile, wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ENGINE = os.path.join(os.path.dirname(HERE), "engine")


def arg(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default


def media_duration(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                       capture_output=True, text=True, check=True)
    return float(r.stdout.strip())


def make_audio(events, duration, path, music=True, sr=44100):
    """Synthesize mechanical SFX + an optional quiet chiptune loop (no samples needed)."""
    n = int((duration + 1) * sr)
    out = np.zeros(n, dtype=np.float32)
    rng = np.random.default_rng(11)
    T = np.arange(n) / sr
    if music:
        # 8-bit arpeggio: square waves, 120 bpm, i-vi-IV-V in C
        chords = [[261.6, 329.6, 392.0], [220.0, 261.6, 329.6], [174.6, 220.0, 261.6], [196.0, 246.9, 293.7]]
        step = 0.125
        idx = (T / step).astype(int)
        bar = (T // 2.0).astype(int) % 4
        f = np.array([chords[b][i % 3] for b, i in zip(bar[::64], idx[::64])])
        f = np.repeat(f, 64)[:n]
        ph = np.cumsum(f / sr)
        sq = np.sign(np.sin(2 * np.pi * ph)) * 0.05
        env = 0.6 + 0.4 * (1 - (T % step) / step)
        bass_f = np.array([chords[b][0] / 2 for b in bar])
        bass = np.sign(np.sin(2 * np.pi * np.cumsum(bass_f / sr))) * 0.035
        fade = np.clip(T / 0.5, 0, 1) * np.clip((duration - T) / 0.6, 0, 1)
        out += ((sq * env + bass) * fade).astype(np.float32)

    def put(t, sig):
        i = int(t * sr); j = min(n, i + len(sig))
        if 0 <= i < n:
            out[i:j] += sig[: j - i]

    for e in events:
        typ = e["type"]
        if typ == "click":
            L = int(0.05 * sr); tt = np.arange(L) / sr
            sig = (rng.normal(0, 1, L) * np.exp(-tt * 140) * 0.5 + np.sin(2 * np.pi * 2200 * tt) * np.exp(-tt * 90) * 0.3)
        elif typ == "snap":
            L = int(0.3 * sr); tt = np.arange(L) / sr
            sig = rng.normal(0, 1, L) * np.exp(-tt * 45) * 0.8 + np.sin(2 * np.pi * 140 * tt) * np.exp(-tt * 25) * 0.7
        elif typ == "boing":
            L = int(0.5 * sr); tt = np.arange(L) / sr
            fr = 180 + 90 * np.sin(2 * np.pi * 9 * tt) * np.exp(-tt * 4)
            sig = np.sin(2 * np.pi * np.cumsum(fr) / sr) * np.exp(-tt * 5) * 0.4
        elif typ == "squeak":
            L = int(0.18 * sr); tt = np.arange(L) / sr
            fr = 2400 + 900 * np.sin(np.pi * tt / 0.18)
            sig = np.sign(np.sin(2 * np.pi * np.cumsum(fr) / sr)) * np.sin(np.pi * tt / 0.18) * 0.12
        elif typ == "whoosh":
            L = int(0.3 * sr); tt = np.arange(L) / sr
            sig = np.convolve(rng.normal(0, 1, L), np.ones(20) / 20, mode="same") * np.sin(np.pi * tt / 0.3) ** 2 * 0.5
        elif typ == "hiss":
            L = int(0.8 * sr); tt = np.arange(L) / sr
            sig = rng.normal(0, 1, L) * 0.12 * np.clip(tt / 0.05, 0, 1) * np.exp(-tt * 2)
        elif typ == "ding":
            L = int(0.6 * sr); tt = np.arange(L) / sr
            sig = (np.sin(2 * np.pi * 1318 * tt) + 0.5 * np.sin(2 * np.pi * 1976 * tt)) * np.exp(-tt * 6) * 0.25
        else:
            continue
        put(e["t"], sig.astype(np.float32))
    out /= max(1.0, np.abs(out).max() / 0.9)
    with wave.open(path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((out * 32767).astype(np.int16).tobytes())


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    spec_path = os.path.abspath(sys.argv[1])
    spec = json.load(open(spec_path, encoding="utf-8"))
    out = os.path.abspath(arg("--out", os.path.join(os.path.dirname(spec_path), "out")))
    fps = int(arg("--fps", 30))
    check = "--check" in sys.argv
    voice = arg("--voice", spec.get("voice"))
    if voice and not os.path.isabs(voice):
        voice = os.path.join(os.path.dirname(spec_path), voice)
    if not (voice and os.path.exists(voice)):
        voice = None
    os.makedirs(out, exist_ok=True)

    work = tempfile.mkdtemp(prefix="pix_")
    try:
        shutil.copy(os.path.join(ENGINE, "index.html"), work)
        shutil.copy(os.path.join(ENGINE, "pixel.js"), work)
        with open(os.path.join(work, "spec.js"), "w", encoding="utf-8") as f:
            f.write("window.SPEC = " + json.dumps(spec, ensure_ascii=False) + ";")

        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            br = p.chromium.launch()
            pg = br.new_page(viewport={"width": 400, "height": 700})
            pg.goto("file://" + os.path.join(work, "index.html"))
            pg.wait_for_function("window.PIX !== undefined")
            dur = pg.evaluate("PIX.duration")
            events = pg.evaluate("PIX.events")

            def grab(t, path, q=0.9):
                data = pg.evaluate(f"(() => {{ PIX.draw({t}); return document.getElementById('c').toDataURL('image/jpeg', {q}); }})()")
                with open(path, "wb") as fh:
                    fh.write(base64.b64decode(data.split(",", 1)[1]))

            if check:
                sd = os.path.join(out, "stills"); os.makedirs(sd, exist_ok=True)
                paths = []
                times = spec.get("checkpoints") or [round(0.6 + i * (dur - 1.0) / 11, 2) for i in range(12)]
                for k, tt in enumerate(times):
                    pth = os.path.join(sd, f"{k:02d}.jpg"); grab(tt, pth); paths.append(pth)
                    print(f"  {k:02d} {tt:5.2f}s")
                br.close()
                from PIL import Image
                ims = [Image.open(x) for x in paths]
                w, h = 216, 384; cols = min(6, len(ims)); rows = math.ceil(len(ims) / cols)
                sheet = Image.new("RGB", (cols * w, rows * h), (20, 20, 20))
                for k, im in enumerate(ims):
                    sheet.paste(im.resize((w, h)), ((k % cols) * w, (k // cols) * h))
                sheet.save(os.path.join(out, "contact_sheet.jpg"))
                print(f"check done: {out}/contact_sheet.jpg  ({dur:.1f}s video)")
                return

            fd = os.path.join(work, "frames"); os.makedirs(fd)
            total = int(math.ceil(dur * fps))
            for i in range(total):
                grab(i / fps, os.path.join(fd, f"{i:05d}.jpg"))
                if i % (fps * 5) == 0:
                    print(f"  frame {i}/{total}")
            br.close()

        wav = os.path.join(work, "sfx.wav")
        make_audio(events, dur, wav, music=("--no-music" not in sys.argv and not spec.get("music")))
        name = spec.get("name", "pixel-mechanics")
        final = os.path.join(out, f"{name}.mp4")
        cmd = ["ffmpeg", "-y", "-v", "error", "-framerate", str(fps), "-i", os.path.join(fd, "%05d.jpg"), "-i", wav]
        mix = ["[1:a]volume=1.0[s]"]; ins = ["[s]"]; idx = 2
        if voice:
            cmd += ["-i", voice]; mix.append(f"[{idx}:a]volume=1.0[v]"); ins.append("[v]"); idx += 1
        music = spec.get("music")
        if music and os.path.exists(music):
            cmd += ["-stream_loop", "-1", "-i", music]; mix.append(f"[{idx}:a]volume=-20dB[m]"); ins.append("[m]"); idx += 1
        fc = ";".join(mix) + ";" + "".join(ins) + f"amix=inputs={len(ins)}:duration=first:normalize=0[a]"
        cmd += ["-filter_complex", fc, "-map", "0:v", "-map", "[a]", "-t", f"{dur:.3f}",
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", final]
        subprocess.run(cmd, check=True)
        print(f"Done: {final}  ({dur:.1f}s)")
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    main()
