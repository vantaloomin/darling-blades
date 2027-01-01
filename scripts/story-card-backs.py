"""Build the Story card backs, three heroines and two bosses, from Story Mode's own art.

    python scripts/story-card-backs.py

Each one is a background from her story (a heroine's Act 1 opening, a boss's
duel), blurred a little, with her portrait in front inside a metal frame.
The output is 600x840, the size a card back is baked at, so nothing is cropped
(docs/scene-art.md).
"""
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
STORY = ROOT / 'public/assets/art/story'
OUT = ROOT / 'public/assets/art/scenes'
W, H = 600, 840
S = 2  # drawn at twice the size, then reduced, for smooth edges
INSET = 30  # the picture window, inside the frame
RADIUS = 22

# portrait, background, background crop centre (0..1), portrait scale and offset at 600x840,
# frame metal (light, dark), field behind the frame, corner gem
BACKS = {
    'back-story-guanyu': dict(
        portrait='pt-guanyu-steady', background='bg-yellow-river-night', centre=0.66,
        scale=0.60, x=-6, y=36, metal=('#f3d27a', '#8a6420'), field='#0c2418', gem='#3fae6c', glow='#f0b85a'),
    'back-story-persephone': dict(
        portrait='pt-persephone-cold', background='bg-underworld-gate', centre=0.72,
        scale=0.66, x=-38, y=-60, metal=('#e9c9a0', '#7a4a34'), field='#1c0d22', gem='#d02f45', glow='#b99cff'),
    'back-story-yutu': dict(
        portrait='pt-yutu-grin', background='bg-moon-palace', centre=0.36,
        scale=0.64, x=-26, y=-10, metal=('#f1f4ff', '#7b8fc4'), field='#141d3c', gem='#a9d3ff', glow='#cfe0ff'),
    'back-story-simayi': dict(
        portrait='pt-simayi-composed', background='bg-crater', centre=0.80,
        scale=0.66, x=-30, y=-24, metal=('#d5d8e4', '#565a70'), field='#0d0e16', gem='#e9b04a', glow='#f0bd62'),
    'back-story-aoguang': dict(
        portrait='pt-aoguang-regal', background='bg-dragon-throne', centre=0.50,
        scale=0.66, x=-30, y=-50, metal=('#ffdf8c', '#9c6a1e'), field='#0a1a44', gem='#ff6f5e', glow='#ffe2a0'),
}


def rounded(inset: float, radius: float) -> Image.Image:
    mask = Image.new('L', (W * S, H * S), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (inset * S, inset * S, (W - inset) * S - 1, (H - inset) * S - 1), radius * S, fill=255)
    return mask


def vertical(top: str, bottom: str) -> Image.Image:
    """A smooth gradient between two colours, top to bottom."""
    strip = Image.linear_gradient('L').resize((W * S, H * S))
    return Image.composite(Image.new('RGB', strip.size, bottom), Image.new('RGB', strip.size, top), strip)


def build(spec: dict) -> Image.Image:
    size = (W * S, H * S)
    scene = Image.open(STORY / f"{spec['background']}.webp").convert('RGB')
    width = round(scene.height * W / H)
    left = round((scene.width - width) * spec['centre'])
    scene = scene.crop((left, 0, left + width, scene.height)).resize(size, Image.LANCZOS)
    scene = scene.filter(ImageFilter.GaussianBlur(3 * S))

    figure = Image.open(STORY / f"{spec['portrait']}.webp").convert('RGBA')
    scale = spec['scale'] * S
    figure = figure.resize((round(figure.width * scale), round(figure.height * scale)), Image.LANCZOS)
    layer = Image.new('RGBA', size)
    layer.paste(figure, (round(spec['x'] * S), round(spec['y'] * S)))

    # A soft light behind her lifts the outline off the background.
    halo = layer.getchannel('A').filter(ImageFilter.GaussianBlur(16 * S)).point(lambda a: round(a * 0.5))
    scene.paste(Image.new('RGB', size, spec['glow']), (0, 0), halo)
    scene.paste(layer, (0, 0), layer)

    # The picture sinks into the field at the foot, where the cutout ends.
    fade = Image.linear_gradient('L').resize(size).point(lambda v: max(0, min(255, round((v - 178) * 4.2))))
    scene.paste(Image.new('RGB', size, spec['field']), (0, 0), fade)

    light, dark = spec['metal']
    metal = vertical(light, dark)
    card = Image.new('RGB', size, spec['field'])
    card.paste(scene, (0, 0), rounded(INSET, RADIUS))

    def ring(outer: float, thickness: float, radius: float) -> None:
        band = ImageChops.subtract(rounded(outer, radius), rounded(outer + thickness, max(2, radius - thickness)))
        card.paste(metal, (0, 0), band)

    ring(9, 5, 30)
    ring(INSET - 5, 5, RADIUS + 4)

    draw = ImageDraw.Draw(card)

    def diamond(cx: float, cy: float, r: float, fill: str) -> None:
        draw.polygon([(cx * S, (cy - r) * S), ((cx + r) * S, cy * S), (cx * S, (cy + r) * S), ((cx - r) * S, cy * S)], fill=fill)

    far_x, far_y = W - INSET - 6, H - INSET - 6
    for cx in (INSET + 6, far_x):
        for cy in (INSET + 6, far_y):
            diamond(cx, cy, 25, dark)
            diamond(cx, cy, 21, light)
            diamond(cx, cy, 14, spec['field'])
            diamond(cx, cy, 10, spec['gem'])
    return card.resize((W, H), Image.LANCZOS)


if __name__ == '__main__':
    for name, spec in BACKS.items():
        target = OUT / f'card-{name}.webp'
        build(spec).save(target, quality=88, method=6)
        print(f'{target.relative_to(ROOT)}  {target.stat().st_size // 1024} KB')
