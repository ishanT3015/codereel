#!/usr/bin/env python3
"""Render a bite-force tournament short from a JSON spec. $0: pure code, no AI generation.

  python3 render.py spec.json --check            # one still per round + contact_sheet.png (fast)
  python3 render.py spec.json                    # full 1080x1920 MP4 with sound effects
  python3 render.py spec.json --fps 30 --out out/

Needs: pip install playwright pillow numpy && python -m playwright install chromium ; ffmpeg on PATH.
"""
import base64, json, math, os, shutil, subprocess, sys, tempfile, wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ENGINE = os.path.join(os.path.dirname(HERE), "engine")


def arg(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default


def make_sfx(events, duration, path, sr=44100):
    """Synthesize chomp / crack / fail sounds at event times (no samples needed)."""
    n = int((duration + 1) * sr)
    out = np.zeros(n, dtype=np.float32)
    rng = np.random.default_rng(3)

    def put(t, sig):
        i = int(t * sr)
        j = min(n, i + len(sig))
        if i < n:
            out[i:j] += sig[: j - i]

    for e in events:
        if e["type"] == "chomp":
            L = int(0.12 * sr); tt = np.arange(L) / sr
            sig = (np.sin(2 * np.pi * 90 * tt) * np.exp(-tt * 35) * 0.8 + rng.normal(0, 1, L) * np.exp(-tt * 60) * 0.25)
            put(e["t"], sig.astype(np.float32))
        elif e["type"] == "crack":
            L = int(0.5 * sr); tt = np.arange(L) / sr
            noise = rng.normal(0, 1, L)
            crackle = np.zeros(L)
            for _ in range(28):
                k = int(rng.uniform(0, 0.35) * sr); w = int(0.004 * sr)
                crackle[k:k + w] += rng.uniform(0.5, 1.0) * np.hanning(w)[: len(crackle[k:k + w])]
            sig = noise * np.exp(-tt * 12) * 0.55 + crackle * 0.9
            sig += np.sin(2 * np.pi * 60 * tt) * np.exp(-tt * 18) * 0.6
            put(e["t"], sig.astype(np.float32))
        elif e["type"] == "fail":
            L = int(0.35 * sr); tt = np.arange(L) / sr
            f = 320 - 180 * tt / 0.35
            sig = np.sin(2 * np.pi * np.cumsum(f) / sr) * np.exp(-tt * 6) * 0.35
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
    os.makedirs(out, exist_ok=True)

    work = tempfile.mkdtemp(prefix="bite_")
    try:
        for f in ("index.html", "bite.js"):
            shutil.copy(os.path.join(ENGINE, f), work)
        with open(os.path.join(work, "spec.js"), "w", encoding="utf-8") as f:
            f.write("window.SPEC = " + json.dumps(spec, ensure_ascii=False) + ";")

        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            br = p.chromium.launch()
            pg = br.new_page(viewport={"width": 400, "height": 700})
            pg.goto("file://" + os.path.join(work, "index.html"))
            pg.wait_for_function("window.BITE !== undefined")
            pg.evaluate("document.fonts.ready")
            dur = pg.evaluate("BITE.duration")
            events = pg.evaluate("BITE.events")
            rounds = pg.evaluate("BITE.rounds.map(r => ({t0: r.t0, a: r.animal.name, o: r.obj.name, ok: r.ok, label: r.label}))")
            for r in rounds:
                print(f"  {r['a']:<18} vs {r['o']:<16} -> {'BREAKS' if r['ok'] else 'fails '}  {r['label']}")

            def grab(t, path, q=0.9):
                data = pg.evaluate(f"(() => {{ BITE.draw({t}); return document.getElementById('c').toDataURL('image/jpeg', {q}); }})()")
                with open(path, "wb") as fh:
                    fh.write(base64.b64decode(data.split(",", 1)[1]))

            if check:
                sd = os.path.join(out, "stills"); os.makedirs(sd, exist_ok=True)
                times = [1.0] + [r["t0"] + 1.4 for r in rounds] + [dur - 0.5]
                paths = []
                for k, t in enumerate(times):
                    pth = os.path.join(sd, f"{k:02d}.jpg"); grab(t, pth); paths.append(pth)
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
        name = spec.get("name", "bite-force")
        final = os.path.join(out, f"{name}.mp4")
        cmd = ["ffmpeg", "-y", "-v", "error", "-framerate", str(fps), "-i", os.path.join(fd, "%05d.jpg"), "-i", wav]
        music = spec.get("music")
        if music and os.path.exists(music):
            cmd += ["-stream_loop", "-1", "-i", music, "-filter_complex", "[2:a]volume=-18dB[m];[1:a][m]amix=inputs=2:duration=first:normalize=0[a]", "-map", "0:v", "-map", "[a]"]
        else:
            cmd += ["-map", "0:v", "-map", "1:a"]
        cmd += ["-t", f"{dur:.3f}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", final]
        subprocess.run(cmd, check=True)
        print(f"Done: {final}  ({dur:.1f}s)")
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    main()
