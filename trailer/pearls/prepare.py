"""Fill assets/ with the art and fonts the teaser uses (gitignored).

  python trailer/pearls/prepare.py --originals "<folder of the set's full-size art>"

The folder is the art run's: raw/<card id>.raw.png at 1024x1536. Card faces come
from faces.mjs. Needs Pillow, fontTools with brotli, and shapely.
"""
import argparse
from pathlib import Path

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image
from shapely.geometry import Polygon
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
PUBLIC = HERE.parents[1] / 'public' / 'assets'
SAILS = ['pp-zheng-yi-sao', 'pp-anne-bonny', 'pp-mary-read', 'pp-grace-omalley', 'pp-sinbad-of-the-seven-voyages', 'pp-teuta']


def flat(contours):
    """Quadratic outlines as point lists."""
    rings, ring = [], []
    for op, args in contours:
        if op == 'moveTo':
            ring = [args[0]]
        elif op == 'lineTo':
            ring.append(args[0])
        elif op == 'qCurveTo':
            pts = [ring[-1], *args]
            ctrl = pts[1:-1]
            start = pts[0]
            for i, c in enumerate(ctrl):
                end = pts[-1] if i == len(ctrl) - 1 else ((c[0] + ctrl[i + 1][0]) / 2, (c[1] + ctrl[i + 1][1]) / 2)
                for k in range(1, 9):
                    t = k / 8
                    ring.append(tuple((1 - t) ** 2 * start[n] + 2 * t * (1 - t) * c[n] + t * t * end[n] for n in (0, 1)))
                start = end
        elif op in ('closePath', 'endPath'):
            rings.append(ring)
    return rings


def merge_overlaps(font, text):
    """Cinzel draws letters as overlapping strokes, which Blender's bevel turns inside out. Join them."""
    glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
    done = {}
    for name in {cmap[ord(c)] for c in text if c != ' '}:
        pen = DecomposingRecordingPen(glyphs)
        glyphs[name].draw(pen)
        solid, holes = [], []
        for ring in flat(pen.value):
            area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))
            (solid if area < 0 else holes).append(Polygon(ring).buffer(0))
        shape = unary_union(solid).difference(unary_union(holes)).simplify(0.6)
        out = TTGlyphPen(None)
        for poly in getattr(shape, 'geoms', [shape]):
            for ring in (poly.exterior, *poly.interiors):
                pts = [(round(x), round(y)) for x, y in ring.coords[:-1]]
                out.moveTo(pts[0])
                for p in pts[1:]:
                    out.lineTo(p)
                out.closePath()
        done[name] = out.glyph()
    for name, g in done.items():
        font['glyf'][name] = g


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--originals', required=True)
    a = ap.parse_args()
    for d in ('art', 'fonts'):
        (HERE / 'assets' / d).mkdir(parents=True, exist_ok=True)
    for card in SAILS:
        Image.open(Path(a.originals) / 'raw' / f'{card}.raw.png').convert('RGB').save(HERE / 'assets' / 'art' / f'{card}.png')
    back = PUBLIC / 'art' / 'scenes' / 'card-back-pearls-and-plunder-cutlasses.webp'
    Image.open(back).convert('RGB').save(HERE / 'assets' / 'art' / 'card-back.png')
    for family, weight, out in (('cinzel', 800, 'cinzel-title'), ('cinzel', 700, 'cinzel-bold'), ('inter', 600, 'inter-semibold')):
        f = TTFont(PUBLIC / 'fonts' / f'{family}-latin-var.woff2')
        f = instantiateVariableFont(f, {x.axisTag: weight if x.axisTag == 'wght' else x.defaultValue for x in f['fvar'].axes})
        f.flavor = None
        if out == 'cinzel-title':
            merge_overlaps(f, 'PEARLS AND PLUNDER and')
        f.save(HERE / 'assets' / 'fonts' / f'{out}.ttf')


if __name__ == '__main__':
    main()
