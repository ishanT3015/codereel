#!/usr/bin/env python3
"""Render a 'mind explained' psychology short from a JSON spec. Pure code: no AI image/video generation.

  python3 render.py spec.json --check                 # one still per beat + contact_sheet.jpg (fast)
  python3 render.py spec.json                         # full 1080x1920 MP4 with soft SFX
  python3 render.py spec.json --voice voice.mp3       # fit beat timings to your voiceover and mix it in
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


def fit_to_voice(spec, voice_dur):
    """Spread the voiceover across beats in proportion to caption length (words + a small pause)."""
    sc = spec["scenes"]
    weights = [len(s.get("caption", "").split()) + 1.2 for s in sc]
    avail = max(1.0, voice_dur - 0.6 + 0.3)  # engine has a 0.6s lead-in
    k = avail / sum(weights)
    for s, w in zip(sc, weights):
        s["dur"] = round(max(0.7, w * k), 3)


def make_sfx(events, duration, path, sr=44100):
    n = int((duration + 1) * sr)
    out = np.zeros(n, dtype=np.float32)
    rng = np.random.default_rng(5)
    tt_all = np.arange(n) / sr
    # quiet low pad so it never sounds empty
    pad = (np.sin(2 * np.pi * 55 * tt_all) * 0.5 + np.sin(2 * np.pi * 82.4 * tt_all) * 0.3) * 0.035
    pad *= np.clip(tt_all / 1.5, 0, 1) * np.clip((duration - tt_all) / 1.0, 0, 1)
    out += pad.astype(np.float32)

    def put(t, sig):
        i = int(t * sr); j = min(n, i + len(sig))
        if 0 <= i < n:
            out[i:j] += sig[: j - i]

    for e in events:
        if e["type"] == "whoosh":
            L = int(0.28 * sr); tt = np.arange(L) / sr
            noise = rng.normal(0, 1, L)
            env = np.sin(np.pi * tt / 0.28) ** 2
            sig = np.convolve(noise, np.ones(18) / 18, mode="same") * env * 0.22
            put(e["t"] - 0.08, sig.astype(np.float32))
        elif e["type"] == "tick":
            L = int(0.09 * sr); tt = np.arange(L) / sr
            sig = np.sin(2 * np.pi * 1320 * tt) * np.exp(-tt * 55) * 0.25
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
    if voice and os.path.exists(voice):
        fit_to_voice(spec, media_duration(voice))
        print(f"fitted {len(spec['scenes'])} beats to voiceover ({media_duration(voice):.1f}s)")
    else:
        voice = None
    os.makedirs(out, exist_ok=True)

    work = tempfile.mkdtemp(prefix="mind_")
    try:
        shutil.copy(os.path.join(ENGINE, "index.html"), work)
        shutil.copy(os.path.join(ENGINE, "mind.js"), work)
        shutil.copytree(os.path.join(ENGINE, "fonts"), os.path.join(work, "fonts"))
        with open(os.path.join(work, "spec.js"), "w", encoding="utf-8") as f:
            f.write("window.SPEC = " + json.dumps(spec, ensure_ascii=False) + ";")

        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            br = p.chromium.launch()
            pg = br.new_page(viewport={"width": 400, "height": 700})
            pg.goto("file://" + os.path.join(work, "index.html"))
            pg.wait_for_function("window.MIND !== undefined")
            pg.evaluate("document.fonts.ready.then(() => document.fonts.load('100px Anton'))")
            pg.wait_for_timeout(300)
            dur = pg.evaluate("MIND.duration")
            events = pg.evaluate("MIND.events")
            beats = pg.evaluate("MIND.scenes")

            def grab(t, path, q=0.9):
                data = pg.evaluate(f"(() => {{ MIND.draw({t}); return document.getElementById('c').toDataURL('image/jpeg', {q}); }})()")
                with open(path, "wb") as fh:
                    fh.write(base64.b64decode(data.split(",", 1)[1]))

            if check:
                sd = os.path.join(out, "stills"); os.makedirs(sd, exist_ok=True)
                paths = []
                for k, b in enumerate(beats):
                    pth = os.path.join(sd, f"{k:02d}.jpg"); grab(b["t0"] + min(1.0, b["dur"] * 0.7), pth); paths.append(pth)
                    print(f"  {k:02d} {b['t0']:5.1f}s  {b['caption']}")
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
        make_sfx(events, dur, wav)
        name = spec.get("name", "mind-explained")
        final = os.path.join(out, f"{name}.mp4")
        cmd = ["ffmpeg", "-y", "-v", "error", "-framerate", str(fps), "-i", os.path.join(fd, "%05d.jpg"), "-i", wav]
        mix = ["[1:a]volume=0.8[s]"]; ins = ["[s]"]; idx = 2
        if voice:
            cmd += ["-i", voice]; mix.append(f"[{idx}:a]adelay=600|600,volume=1.0[v]"); ins.append("[v]"); idx += 1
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
