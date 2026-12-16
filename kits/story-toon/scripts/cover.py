#!/usr/bin/env python3
"""Thumbnail: character image + huge gold title, 1080x1920.

Usage:
  python3 cover.py --image cover.png --title "NO MERCY" [--kicker "SENTENCED TO"] [--font path.ttf] [--out thumb.png]
Needs: pip install pillow
"""
import argparse, os, subprocess
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1080, 1920


def find_font(pref):
    if pref and os.path.exists(pref):
        return pref
    for name in [pref or "", "Anton", "Bebas Neue", "Oswald:bold", "Poppins:black", "Poppins:bold", "DejaVu Sans:bold"]:
        if not name:
            continue
        try:
            p = subprocess.run(["fc-match", "-f", "%{file}", name], capture_output=True, text=True).stdout.strip()
            if p and os.path.exists(p):
                return p
        except FileNotFoundError:
            break
    return None


def fit(draw, text, font_path, max_w, start):
    size = start
    while size > 40:
        f = ImageFont.truetype(font_path, size) if font_path else ImageFont.load_default()
        if draw.textlength(text, font=f) <= max_w:
            return f
        size -= 6
    return f


def gold_text(base, xy, text, font):
    x, y = xy
    mask = Image.new("L", base.size, 0)
    ImageDraw.Draw(mask).text((x, y), text, font=font, fill=255)
    # shadow
    sh = Image.new("RGBA", base.size, (0, 0, 0, 0))
    sh.putalpha(mask.filter(ImageFilter.GaussianBlur(10)).point(lambda v: int(v * 0.75)))
    base.alpha_composite(sh, (0, 8))
    # vertical gold gradient
    bbox = mask.getbbox() or (0, 0, W, H)
    grad = Image.new("RGBA", base.size)
    gd = ImageDraw.Draw(grad)
    top, bot = bbox[1], bbox[3]
    for yy in range(top, bot + 1):
        t = (yy - top) / max(1, bot - top)
        c = (int(255 - 25 * t), int(226 - 70 * t), int(120 - 80 * t), 255)
        gd.line([(0, yy), (W, yy)], fill=c)
    grad.putalpha(mask)
    base.alpha_composite(grad)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--image", required=True)
    ap.add_argument("--title", required=True)
    ap.add_argument("--kicker", default="")
    ap.add_argument("--font")
    ap.add_argument("--out", default="thumb.png")
    a = ap.parse_args()

    img = Image.open(a.image).convert("RGBA")
    s = max(W / img.width, H / img.height)
    img = img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)
    l, t = (img.width - W) // 2, (img.height - H) // 2
    img = img.crop((l, t, l + W, t + H))

    # darken the top so the title pops
    shade = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shade)
    for yy in range(0, 760):
        sd.line([(0, yy), (W, yy)], fill=(0, 0, 0, int(140 * (1 - yy / 760))))
    img.alpha_composite(shade)

    fp = find_font(a.font)
    d = ImageDraw.Draw(img)
    y = 150
    if a.kicker:
        kf = fit(d, a.kicker.upper(), fp, W - 220, 92)
        kw = d.textlength(a.kicker.upper(), font=kf)
        gold_text(img, ((W - kw) / 2, y), a.kicker.upper(), kf)
        y += kf.size + 10
    words = a.title.upper().split()
    lines = [" ".join(words)] if len(" ".join(words)) <= 12 else [" ".join(words[: len(words) // 2 or 1]), " ".join(words[len(words) // 2 or 1:])]
    for ln in lines:
        tf = fit(d, ln, fp, W - 100, 260)
        tw = d.textlength(ln, font=tf)
        gold_text(img, ((W - tw) / 2, y), ln, tf)
        y += int(tf.size * 1.02)
    img.convert("RGB").save(a.out)
    print("Saved", a.out)


if __name__ == "__main__":
    main()
