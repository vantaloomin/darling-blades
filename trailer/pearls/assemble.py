"""Put captions on the rendered frames, lay in the soundtrack and write the MP4.

  python trailer/pearls/assemble.py [--frames renders/frames] [--out renders/teaser.mp4]

Every shot has one small label and one headline, and nothing under them.
"""
import argparse
import re
import subprocess
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
FPS = 24
BAR = 30
SHOTS = [('fleet', 3), ('anne', 1), ('mary', 1), ('grace', 1), ('sinbad', 1), ('teuta', 1), ('island', 5), ('plunder', 4), ('court', 3), ('title', 5)]

# (first shot, frame in, last shot, frame out, label, headline)
CAPTIONS = [
    ('fleet', 14, 'fleet', 88, 'Darling Blades 2.1', 'The pirates are coming'),
    ('anne', 4, 'teuta', 28, 'New expansion', '150 cards, 18 legends'),
    ('island', 100, 'island', 148, 'The islands', 'That beach is a whale'),
    ('plunder', 46, 'plunder', 118, 'New mechanic: Plunder', 'Land a hit, take a Pearl'),
    ('court', 24, 'court', 88, 'The Dragon Court', 'She wants them back'),
]
END = [(62, 'inter-semibold', 40, 0.795, 'Coming in Darling Blades 2.1'), (74, 'cinzel-bold', 46, 0.853, 'bladedarlings.com')]


def ease(t):
    t = min(1, max(0, t))
    return 1 - (1 - t) ** 3


@lru_cache(None)
def font(name, size):
    return ImageFont.truetype(str(HERE / 'assets' / 'fonts' / f'{name}.ttf'), size)


@lru_cache(None)
def text_layer(lines, w, h):
    """White text over its own soft shadow. lines: ((x, y, anchor, font, size, text), ...) at 1080p."""
    k = h / 1080
    img = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(img)
    for x, y, anchor, name, size, text in lines:
        d.text((x * k, y * k), text, 255, font(name, round(size * k)), anchor=anchor)
    wide = img.filter(ImageFilter.GaussianBlur(30 * k)).point(lambda v: min(170, int(v * 2.4)))
    close = img.filter(ImageFilter.GaussianBlur(5 * k)).point(lambda v: min(215, int(v * 1.8)))
    shadow = ImageChops.lighter(wide, close)
    return img, shadow


def draw(frame, lines, alpha, dy):
    if alpha <= 0:
        return frame
    img, shadow = text_layer(lines, *frame.size)
    off = round(dy * frame.height / 1080)
    for layer, color in ((shadow, (4, 20, 46)), (img, (255, 252, 244))):
        m = layer.point(lambda v: int(v * alpha))
        frame.paste(color, (0, off), m)
    return frame


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--frames', default=str(HERE / 'renders' / 'frames'))
    ap.add_argument('--out', default=str(HERE / 'renders' / 'teaser.mp4'))
    ap.add_argument('--crf', default='16')
    ap.add_argument('--stills', default='', help='write these frames as PNGs to --out (a folder) instead')
    a = ap.parse_args()
    start, order, n = {}, [], 0
    for name, bars in SHOTS:
        start[name] = n
        order += [(name, i) for i in range(bars * BAR)]
        n += bars * BAR
    root = Path(a.frames)
    missing = [f'{s}/{i:04d}' for s, i in order if not (root / s / f'{i:04d}.png').exists()]
    if missing and not a.stills:
        raise SystemExit(f'{len(missing)} frames missing, first {missing[0]}')

    def compose(f):
        name, i = order[f]
        im = Image.open(root / name / f'{i:04d}.png').convert('RGB')
        for s0, f0, s1, f1, label, head in CAPTIONS:
            t0, t1 = start[s0] + f0, start[s1] + f1
            if t0 <= f <= t1:
                q = min(ease((f - t0 + 1) / 9), 1 - ease((f - t1 + 6) / 6) if f > t1 - 6 else 1)
                lines = ((96, 898, 'ls', 'inter-semibold', 38, label), (93, 974, 'ls', 'cinzel-bold', 66, head))
                im = draw(im, lines, q, 26 * (1 - ease((f - t0 + 1) / 12)))
        if name == 'title':
            for t0, face, size, y, text in END:
                if i >= t0:
                    im = draw(im, ((960, y * 1080, 'ms', face, size, text),), ease((i - t0 + 1) / 10), 16 * (1 - ease((i - t0 + 1) / 12)))
            if i > 5 * BAR - 9:
                im = Image.blend(im, Image.new('RGB', im.size, (2, 14, 30)), (i - (5 * BAR - 9)) / 8)
        if name == 'court' and i < 5:  # a breath of blue as we go under
            im = Image.blend(im, Image.new('RGB', im.size, (150, 240, 240)), 0.75 * (1 - i / 5))
        return im

    if a.stills:
        out = Path(a.out)
        out.mkdir(parents=True, exist_ok=True)
        for f in re.split(r'[ ,]+', a.stills):
            compose(int(f)).save(out / f'{int(f):04d}.png')
        return
    w, h = Image.open(root / 'fleet' / '0000.png').size
    ff = subprocess.Popen(['ffmpeg', '-y', '-nostdin', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{w}x{h}', '-r', str(FPS), '-i', '-',
                           '-i', str(HERE / 'assets' / 'soundtrack.wav'),
                           '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-threads', '8', '-preset', 'slow', '-crf', a.crf,
                           '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
                           '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', a.out],
                          stdin=subprocess.PIPE)
    for f in range(n):
        ff.stdin.write(compose(f).tobytes())
    ff.stdin.close()
    if ff.wait():
        raise SystemExit('ffmpeg failed')
    print(a.out, n, 'frames')


if __name__ == '__main__':
    main()
