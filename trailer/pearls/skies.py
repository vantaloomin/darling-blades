"""Cut the painted skies the cel-shaded shots stand in front of, and draw the whale's eye.

  python trailer/pearls/skies.py --originals "<folder of paintings>"

Each sky is the clear top of one of the set's card paintings. The two undersea
shots get the light at the surface, running down into deep blue. Give it enlarged
copies of the paintings if you have them: a sky fills the whole width of the frame.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
# shot: (painting, crop as shares of a 1024x1536 original, mirrored)
SKIES = {
    'fleet': ('pp-zheng-yi-sao', (150, 0, 1024, 420), False),
    'anne': ('pp-whale-with-a-beach-on-her-back', (0, 0, 1024, 285), False),
    'mary': ('pp-whale-with-a-beach-on-her-back', (0, 0, 1024, 285), True),
    'grace': ('pp-grace-omalley', (0, 0, 1024, 290), False),
    'sinbad': ('pp-grace-omalley', (0, 0, 1024, 290), True),
    'teuta': ('pp-teuta', (0, 0, 1024, 330), False),
    'island': ('pp-whale-with-a-beach-on-her-back', (0, 0, 1024, 285), False),
    'plunder': ('pp-whale-with-a-beach-on-her-back', (0, 0, 1024, 285), True),
}
SURFACE = ('pp-refused-at-the-palace-gate', (0, 0, 1024, 150))
DEEP = {'court': [(34, 166, 200), (26, 163, 191)], 'title': [(30, 140, 190), (8, 62, 120)]}


def cut(folder, name, box):
    f = next(p for p in (folder / f'{name}.png', folder / f'{name}.raw.png') if p.exists())
    im = Image.open(f).convert('RGB')
    k = im.width / 1024
    im = im.crop([round(v * k) for v in box])
    return im.resize((2560, round(2560 * im.height / im.width)), Image.LANCZOS)


ap = argparse.ArgumentParser()
ap.add_argument('--originals', required=True)
src = Path(ap.parse_args().originals)
out = HERE / 'assets' / 'skies'
out.mkdir(parents=True, exist_ok=True)
for shot, (name, box, mirrored) in SKIES.items():
    im = cut(src, name, box)
    (im.transpose(Image.FLIP_LEFT_RIGHT) if mirrored else im).save(out / f'{shot}.png')
top = np.asarray(cut(src, *SURFACE)).astype(np.float32)
for shot, (a, b) in DEEP.items():
    h = 1700
    y = np.linspace(0, 1, h)[:, None, None]
    sea = np.array(a, np.float32) * (1 - y) + np.array(b, np.float32) * y
    im = np.repeat(sea, top.shape[1], 1)
    fade = np.clip((top.shape[0] - np.arange(top.shape[0])) / (top.shape[0] * 0.55), 0, 1)[:, None, None]
    fade = fade * fade * (3 - 2 * fade)
    im[:top.shape[0]] = top * fade + im[:top.shape[0]] * (1 - fade)
    Image.fromarray(im.clip(0, 255).astype(np.uint8)).save(out / f'{shot}.png')
print(len(list(out.glob('*.png'))), 'skies')


def curve(*pts, n=60):
    """A Bezier curve through its end points."""
    p = np.array(pts, float)
    t = np.linspace(0, 1, n)[:, None]
    while len(p.shape) == 2:
        p = np.repeat(p[None], n, 0)
    while p.shape[1] > 1:
        p = p[:, :-1] * (1 - t[:, None]) + p[:, 1:] * t[:, None]
    return p[:, 0]


def stroke(d, pts, widths, ink):
    for (x, y), r in zip(pts, np.interp(np.linspace(0, 1, len(pts)), np.linspace(0, 1, len(widths)), widths) / 2):
        d.ellipse((x - r, y - r, x + r, y + r), fill=ink)


def eye(is_open):
    """The whale's eye as her card draws it: mostly iris, under a heavy lid. Her nose is to the left."""
    ink, soft = (14, 24, 58, 255), (24, 48, 104, 255)
    im = Image.new('RGBA', (2600, 2000), ink[:3] + (0,))
    d = ImageDraw.Draw(im)
    if is_open:
        upper = curve((640, 1130), (900, 640), (1560, 560), (2010, 1010), n=400)
        lower = curve((2010, 1010), (1700, 1420), (980, 1440), (640, 1130), n=400)
        ball = Image.new('RGBA', im.size, (226, 234, 246, 255))
        b = ImageDraw.Draw(ball)
        for (x, y, r, c) in ((1290, 1000, 480, (40, 22, 28)), (1290, 1010, 440, (82, 48, 42)), (1290, 1180, 270, (122, 76, 56)), (1290, 985, 265, (22, 13, 22))):
            b.ellipse((x - r, y - r, x + r, y + r), fill=c + (255,))
        b.polygon([tuple(p) for p in upper] + [(2010, 600), (640, 600)], fill=(52, 28, 30, 255))
        stroke(b, upper + (0, 50), (90, 90), (44, 30, 48, 255))  # the lid's shadow
        b.ellipse((1085, 805, 1235, 965), fill=(255, 255, 255, 255))
        b.ellipse((1395, 1095, 1465, 1165), fill=(255, 255, 255, 255))
        mask = Image.new('L', im.size, 0)
        ImageDraw.Draw(mask).polygon([tuple(p) for p in np.concatenate([upper, lower])], fill=255)
        im.paste(ball, (0, 0), mask)
        d = ImageDraw.Draw(im)
        stroke(d, lower, (40, 26, 22, 26, 36), ink)
        stroke(d, upper, (40, 84, 104, 100, 84), ink)
        stroke(d, curve((2010, 1010), (2090, 1060), (2200, 1060), n=200), (84, 50, 10), ink)
        stroke(d, curve((820, 720), (1130, 450), (1640, 430), (2060, 800), n=400), (6, 26, 30, 26, 6), soft)
        stroke(d, curve((1150, 1530), (1500, 1590), (1900, 1450), n=300), (6, 28, 6), soft)
    else:
        stroke(d, curve((640, 1000), (900, 1370), (1650, 1400), (2010, 960), n=400), (30, 76, 92, 80, 40), ink)
        stroke(d, curve((800, 760), (1150, 1000), (1600, 1000), (1950, 700), n=400), (6, 26, 32, 26, 6), soft)
    return im.resize((1300, 1000), Image.LANCZOS)


eye(True).save(HERE / 'assets' / 'whale-eye.png')
eye(False).save(HERE / 'assets' / 'whale-eye-shut.png')
