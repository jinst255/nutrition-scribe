#!/usr/bin/env python3
"""Frames raw 1080x2400 emulator screenshots for the Play listing: 1080x1920 (9:16), a
caption on top, the screen below with rounded corners. Play accepts at most 2:1, which a raw
1080x2400 shot isn't. Usage: python3 frame_screenshots.py RAW_DIR OUT_DIR
The raw shots come from the demo log (tools/demo_seed.py), never anyone's real food."""
import sys, os
from PIL import Image, ImageDraw, ImageFont

SHOTS = [
    ("raw-check.png", "Say what you ate.\nCheck it once."),
    ("raw-home.png", "Today's goals\nat a glance"),
    ("raw-chart.png", "See how your\nweek really went"),
    ("raw-history.png", "Every day,\naveraged and searchable"),
    ("raw-goals.png", "Goals that fit you,\nnot a label's"),
    # Add once the subscription is on sale and its screen shows a real price:
    # ("raw-subscription.png", "AI help,\nno key needed"),
]
BG, INK = (236, 242, 238), (28, 28, 26)
HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(HERE, "../../../app/src/main/res/font/public_sans.ttf")

def frame(raw, caption, out):
    W, H = 1080, 1920
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, 72)
    try: f.set_variation_by_axes([700])
    except Exception: pass
    y = 70
    for line in caption.split("\n"):
        w = d.textlength(line, font=f)
        d.text(((W - w) / 2, y), line, font=f, fill=INK)
        y += 88
    shot = Image.open(raw).convert("RGB")
    top = y + 40
    h = H - top
    s = shot.resize((int(shot.width * h / shot.height), h), Image.LANCZOS)
    mask = Image.new("L", s.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, s.width - 1, s.height + 60], radius=44, fill=255)
    x = (W - s.width) // 2
    d.rounded_rectangle([x - 3, top - 3, x + s.width + 2, H + 60], radius=47, fill=(200, 210, 203))
    im.paste(s, (x, top), mask)
    im.save(out)

if __name__ == "__main__":
    raw_dir, out_dir = sys.argv[1], sys.argv[2]
    for i, (name, cap) in enumerate(SHOTS, 1):
        frame(os.path.join(raw_dir, name), cap, os.path.join(out_dir, f"phone-{i}.png"))
