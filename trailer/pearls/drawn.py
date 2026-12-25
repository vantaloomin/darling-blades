"""Draw a frame from the flat passes blender/passes.py writes.

  python trailer/pearls/drawn.py <passes folder> <frame> <out.png>
  python trailer/pearls/drawn.py --follow <passes root> <frames root>

--follow draws every frame as Blender finishes its passes, then deletes the
passes (about 20 MB a frame). It stops when a file called done appears.

The look matches the card art: two-tone shade, dark ink lines, clean highlights.
Passes are rendered at twice the final size and shrunk at the end.
"""
import json
import os
import sys
import time
from multiprocessing import Pool
from pathlib import Path

os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
import cv2  # noqa: E402
import numpy as np  # noqa: E402

WATER, FOAM, SKY, SPRAY, BUBBLE = 1, 2, 3, 4, 5
PASSES = ('DiffCol', 'DiffDir', 'Emit', 'GlossCol', 'Normal', 'Depth', 'IndexOB')
# Colour of the lit and the shaded side in each kind of light
MOODS = {'fleet': ((1.06, 0.93, 0.80), (0.50, 0.36, 0.56)), 'court': ((0.96, 1.0, 1.0), (0.40, 0.55, 0.70)), 'title': ((1.0, 1.0, 1.0), (0.45, 0.55, 0.70))}
DAY = ((1.0, 1.0, 1.0), (0.40, 0.42, 0.62))


def load(folder, frame):
    def rd(p):
        im = cv2.imread(str(Path(folder) / f'{p}_{frame:04d}.exr'), cv2.IMREAD_UNCHANGED).astype(np.float32)
        return im[..., :3][..., ::-1] if im.ndim == 3 else im
    P = {p: rd(p) for p in PASSES}
    for p in ('Depth', 'IndexOB'):
        if P[p].ndim == 3:
            P[p] = P[p][..., 0]
    # Pinholes where the sea's near and far sheets meet: fill from the row above
    hole = (P['IndexOB'] == 0) & (P['Emit'].max(-1) < 0.01)
    for _ in range(12):
        if not hole.any():
            break
        for p in PASSES:
            P[p][1:][hole[1:]] = P[p][:-1][hole[1:]]
        hole = (P['IndexOB'] == 0) & (P['Emit'].max(-1) < 0.01)
    P['view'] = json.loads((Path(folder) / f'view_{frame:04d}.json').read_text())
    return P


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055).astype(np.float32)


def step(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def ink(P, width):
    """0..1 line strength from edges in distance, facing and object number."""
    z = np.minimum(P['Depth'], 1e5)
    inv = cv2.GaussianBlur(1 / np.maximum(z, 0.1), (0, 0), 0.8)
    lap = np.abs(cv2.Laplacian(inv, cv2.CV_32F, ksize=3)) / np.maximum(inv, 1e-5)
    depth = step(lap, 0.06, 0.20)
    n = P['Normal']
    dx = np.abs(cv2.Sobel(n, cv2.CV_32F, 1, 0, ksize=3)).max(-1)
    dy = np.abs(cv2.Sobel(n, cv2.CV_32F, 0, 1, ksize=3)).max(-1)
    crease = step(np.maximum(dx, dy), 1.4, 2.6)
    i = P['IndexOB']
    wet = i <= BUBBLE
    k3 = np.ones((3, 3), np.uint8)
    idx = (cv2.dilate(i, k3) != cv2.erode(i, k3)).astype(np.float32)
    near = cv2.erode(wet.astype(np.uint8), k3) == 0  # not water against water
    line = np.maximum(np.maximum(depth, idx), crease * 0.75) * near
    line *= cv2.dilate(((i == BUBBLE) | (i == SPRAY)).astype(np.uint8), np.ones((9, 9), np.uint8)) == 0
    far = np.clip(46 / cv2.erode(z, np.ones((5, 5), np.uint8)), 0, 1)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (width, width))
    thick = cv2.dilate(line * step(far, 0.35, 0.95), k)
    thin = line * step(far, 0.05, 0.5) * 0.55
    return np.maximum(cv2.GaussianBlur(thick, (0, 0), 0.9), cv2.GaussianBlur(thin, (0, 0), 0.6))


def base(P):
    metal = np.maximum(0, P['GlossCol'] - 0.09)
    return P['DiffCol'] + metal, P['Emit'], metal.max(-1)


def spray(out, i, white, blue):
    """Melt the droplets together into brushed shapes, white with a blue underside."""
    m = (i == SPRAY).astype(np.float32)
    if not m.any():
        return out
    clean = cv2.inpaint((cv2.resize(out, None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA) * 255).astype(np.uint8),
                        cv2.dilate((cv2.resize(m, None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA) > 0.02).astype(np.uint8), np.ones((3, 3), np.uint8)), 3, cv2.INPAINT_TELEA)
    clean = cv2.resize(clean, (m.shape[1], m.shape[0]), interpolation=cv2.INTER_CUBIC).astype(np.float32) / 255
    near = cv2.dilate(m, np.ones((3, 3), np.uint8))[..., None]
    out = out * (1 - near) + clean * near
    big = cv2.GaussianBlur(m, (0, 0), 9)
    body = np.maximum(step(big, 0.42, 0.50), step(cv2.GaussianBlur(m, (0, 0), 3), 0.42, 0.55))
    lift = cv2.warpAffine(big, np.float32([[1, 0, 10], [0, 1, 14]]), (m.shape[1], m.shape[0]))
    top = np.maximum(step(big - lift * 0.97, 0.02, 0.05), 1 - step(cv2.GaussianBlur(m, (0, 0), 20), 0.35, 0.45))[..., None]  # single drops stay white
    tone = blue * (1 - top) + white * top
    return out * (1 - body[..., None]) + tone * body[..., None]


def cel(P):
    flat, emit, metal = base(P)
    i = P['IndexOB']
    light = P['DiffDir'].mean(-1)
    light = cv2.bilateralFilter(light, 9, 0.35, 5)
    obj = i > BUBBLE
    lit = step(cv2.GaussianBlur(step(light, 0.20, 0.34), (0, 0), 3.5), 0.44, 0.56)  # smooth the shadow's edge into a drawn line
    soft = 0.90 + 0.14 * np.clip(light, 0, 1.2)  # the gentle fall-off painters leave inside the lit side
    sun, shade = (np.array(c, np.float32) for c in MOODS.get(P['view'].get('shot'), DAY))
    gilt = step(metal, 0.12, 0.3)[..., None]  # gold stays warm in the shade
    dark = shade * (1 - gilt) + np.array([0.86, 0.79, 0.74], np.float32) * gilt
    col = flat * (dark * (1 - lit[..., None]) + sun * lit[..., None]) * soft[..., None]
    # Water takes shadows, not shading
    wl = step(light, 0.02, 0.10)[..., None]
    wet = ((i == WATER) | (i == FOAM))[..., None]
    col = np.where(wet, flat * (np.array([0.35, 0.45, 0.62], np.float32) * (1 - wl) + wl), col)
    v = P['view']
    n = P['Normal'] / np.maximum(1e-4, np.linalg.norm(P['Normal'], axis=-1, keepdims=True))
    h = np.array(v['sun'], np.float32) + np.array(v['back'], np.float32)
    h /= np.linalg.norm(h)
    spec = np.clip((n * h).sum(-1), 0, 1)
    shine = step(spec, 0.93, 0.95) * lit * step(metal, 0.12, 0.3) * 0.7
    warm = step(spec, 0.70, 0.72) * lit * step(metal, 0.12, 0.3)
    out = srgb(col + emit)
    out += warm[..., None] * np.array([0.10, 0.09, 0.02], np.float32)
    out = out * (1 - shine[..., None]) + shine[..., None] * np.array([1, 0.98, 0.84], np.float32)
    # A cool rim on the shaded edge, as in the card art
    facing = np.clip((n * np.array(v['back'], np.float32)).sum(-1), 0, 1)
    rim = step(1 - facing, 0.72, 0.80) * obj * (1 - lit) * step(60 / np.maximum(P['Depth'], 1), 0.8, 1.5)
    out += rim[..., None] * np.array([0.10, 0.17, 0.24], np.float32)
    # Fuller colour
    grey = out.mean(-1, keepdims=True)
    out = np.clip(grey + (out - grey) * 1.12, 0, 1)
    out = spray(out, i, np.array([1, 1, 1], np.float32), np.array([0.62, 0.86, 0.97], np.float32))
    line = ink(P, 5)[..., None] * 0.92
    under = cv2.erode(out, np.ones((7, 7), np.uint8))
    tone = under * 0.18 + np.array([0.05, 0.03, 0.06], np.float32)
    out = out * (1 - line) + tone * line
    # Sunlight blooming off the brightest parts
    glow = cv2.GaussianBlur(np.clip(out - 0.80, 0, 1), (0, 0), 28)
    return np.clip(out + glow * 0.7, 0, 1)


PALETTE = ['f2e6cb', '1b2238', '1f4e79', '4f86a6', 'a9c9c6', 'c8452f', 'd9a441', '8a5a3b', '5e7f5a', '9db08a', 'd99a86', 'b4b3a8', '2b3a5e', 'e9c9a0', 'e8d9a8', '5b3a2c']


def draw(folder, frame, dst):
    im = cel(load(folder, frame))
    im = cv2.resize(im, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
    Path(dst).parent.mkdir(parents=True, exist_ok=True)
    part = Path(dst).with_suffix('.part.png')
    cv2.imwrite(str(part), (im[..., ::-1] * 255 + 0.5).astype(np.uint8))
    part.replace(dst)


def finish(job):
    view, frames = job
    cv2.setNumThreads(2)
    frame = int(view.stem.split('_')[1])
    draw(view.parent, frame, Path(frames) / view.parent.name / f'{frame:04d}.png')
    for p in PASSES:
        (view.parent / f'{p}_{frame:04d}.exr').unlink()
    view.unlink()


def follow(root, frames):
    seen, jobs = set(), []
    with Pool(4) as pool:
        while True:
            over = (Path(root) / 'done').exists()
            for v in sorted(Path(root).glob('*/view_*.json')):
                if v not in seen:
                    seen.add(v)
                    jobs.append(pool.apply_async(finish, ((v, frames),)))
            if over:
                break
            time.sleep(1)
        for j in jobs:
            j.get()
    print(len(jobs), 'frames drawn')


if __name__ == '__main__':
    if sys.argv[1] == '--follow':
        follow(*sys.argv[2:4])
    else:
        draw(sys.argv[1], int(sys.argv[2]), sys.argv[3])
