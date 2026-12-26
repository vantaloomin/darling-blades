"""The shots of the Pearls and Plunder teaser, in order.

The music runs at 96 dotted quarters a minute in 6/8, so one bar is exactly 30
frames at 24 fps. Every shot is a whole number of bars and cuts on a bar line.
"""
import math
import random

from mathutils import Vector

import kit as k
from kit import (ASSETS, DAY, MORNING, area, beach, bush, camera, card, chest, clouds, coins, coral, cutlass, empty,
                 far_island, fish, gold_text, key, light_shaft, mesh, ocean, pagoda, palm, pearl, planks, prim, ship, shell,
                 sky, tube, water_material, whale, white_pearl)

BAR = 30


def day_sea(frames, sun_dir=(-0.45, -0.75, 0.75), wave=0.42, seed=3, net=0.35, islands=True, sun=4.2):
    sky(DAY, sun_dir=sun_dir, sun=sun)
    w = water_material('water', (0.0, 0.36, 0.42), (0.0, 0.13, 0.34), (0.56, 0.84, 0.95), net=net, haze_range=(45, 330))
    ocean(w, wave=wave, size=60, tiles=3, res=14, frames=frames, foam=0.02)
    clouds(26, seed, arc=(20, 160), height=(6, 80))
    if islands:
        far_island((-120, 190, 0), 34, 2)
        far_island((95, 230, 0), 42, 5)
        far_island((30, 330, 0), 50, 8)


# --- 1. The fleet comes in at sunrise --------------------------------------------

def fleet(n):
    sky(MORNING, sun_dir=(-0.62, -0.55, 0.42), sun=4.6, sun_color=(1, 0.80, 0.58))
    w = water_material('water', (0.02, 0.27, 0.36), (0.02, 0.10, 0.28), (0.98, 0.72, 0.52), net=0.12, haze_range=(40, 300))
    ocean(w, wave=0.62, size=60, tiles=3, res=14, frames=n, foam=0.05)
    clouds(24, 6, arc=(20, 160), height=(6, 70), color=(1.0, 0.86, 0.72), shade=(0.62, 0.50, 0.72))
    far_island((-150, 240, 0), 40, 2, haze=(0.90, 0.62, 0.58), amount=0.72)
    far_island((120, 260, 0), 46, 5, haze=(0.90, 0.62, 0.58), amount=0.72)
    red, white = (0.42, 0.03, 0.03), (0.86, 0.78, 0.68)
    ship('pp-zheng-yi-sao', red, white, 'lead', (1.6, 6, 0), 0.10, foremast=False, frames=n, speed=(-0.3, -3.1, 0))
    for i, (x, y) in enumerate([(-8.5, 19), (12.5, 22), (-20, 36), (2.5, 40), (25, 42), (-34, 58), (-9, 62), (15, 64), (40, 66), (-52, 88), (-24, 90), (3, 92), (28, 95), (58, 96)]):
        ship(None, (0.30, 0.05, 0.03), (0.60, 0.46, 0.34), 'junk', (x, y, 0), 0.10 + 0.04 * math.sin(i * 2.1), plain=(0.70, 0.05, 0.03), frames=n,
             phase=i * 1.7, speed=(-0.3, -3.1, 0))
    camera({0: (-3.4, -17, 0.75), n: (-4.6, -14.5, 2.7)}, {0: (0.2, 4, 3.8), n: (-0.6, -4, 5.1)}, lens={0: 26, n: 28})


# --- 2. Five captains, one bar each --------------------------------------------------

CAPTAINS = {
    'anne': dict(art='pp-anne-bonny', paint=(0.03, 0.10, 0.30), band=(0.80, 0.72, 0.58), plain=(0.90, 0.82, 0.68),
                 cam=((5.2, -14.5, 4.0), (3.8, -13.4, 4.8)), look=((-0.6, 0.1, 5.2), (-0.5, 0.1, 5.4)), lens=36, sun=(0.5, -0.8, 0.6)),
    'mary': dict(art='pp-mary-read', paint=(0.30, 0.14, 0.06), band=(0.80, 0.72, 0.58), plain=(0.04, 0.12, 0.34),
                 cam=((-4.8, -15.0, 3.2), (-3.4, -13.0, 4.4)), look=((0.6, 0.2, 5.2), (0.5, 0.2, 5.4)), lens=36, sun=(-0.5, -0.8, 0.55)),
    'grace': dict(art='pp-grace-omalley', paint=(0.03, 0.22, 0.10), band=(0.45, 0.24, 0.10), plain=(0.85, 0.42, 0.05),
                  cam=((-6.2, -12.6, 1.8), (-4.6, -12.8, 3.0)), look=((0.8, 0.1, 5.2), (0.6, 0.1, 5.4)), lens=34, sun=(-0.6, -0.7, 0.6)),
    'sinbad': dict(art='pp-sinbad-of-the-seven-voyages', paint=(0.02, 0.30, 0.34), band=(0.85, 0.75, 0.55), plain=(0.10, 0.45, 0.35),
                   eyes=True, cam=((5.0, -14.4, 6.8), (3.6, -12.6, 6.0)), look=((-0.6, 0.1, 5.2), (-0.4, 0.1, 5.4)), lens=36, sun=(0.4, -0.8, 0.6)),
    'teuta': dict(art='pp-teuta', paint=(0.78, 0.70, 0.56), band=(0.50, 0.05, 0.04), plain=(0.60, 0.05, 0.05),
                  eyes=True, cam=((-5.6, -16.6, 2.4), (-4.4, -12.6, 4.4)), look=((0.5, 0.1, 5.0), (0.4, 0.1, 5.4)), lens=36, sun=(-0.3, -0.9, 0.55)),
}


def captain(who):
    def build(n):
        c = CAPTAINS[who]
        day_sea(n, sun_dir=c['sun'], seed=list(CAPTAINS).index(who) + 11)
        side = 1 if c['cam'][0][0] < 0 else -1
        ship(c['art'], c['paint'], c['band'], who, (0, 0, 0), side * -0.10, plain=c['plain'], foremast=False, frames=n, phase=len(who), eyes=c.get('eyes', False))
        for i, (x, y) in enumerate([(side * 13, 26), (-side * 17, 34), (side * 30, 52)]):
            other = list(CAPTAINS.values())[(list(CAPTAINS).index(who) + i + 1) % 5]
            ship(None, other['paint'], other['band'], 'far', (x, y, 0), 0.1, plain=other['plain'], frames=n, phase=i * 2, eyes=other.get('eyes', False))
        (a, b), (p, q) = c['cam'], [(x - 2.3, y, z) for x, y, z in c['look']]  # room for the caption on the left
        camera({0: a, n: b}, {0: p, n: q}, lens=c['lens'] * 0.9, interp='LINEAR')
    return build


# --- 3. The beach that is a whale -------------------------------------------------------

def island(n):
    day_sea(n, sun_dir=(0.55, -0.62, 0.70), wave=0.30, seed=21, net=0.55)
    rise = empty('rise')
    body, lids, fins, tail = whale(rise)
    height = beach(body)

    def on(x, y, dz=0.0):
        return (x, y, height(x, y) + dz)
    palm(body, on(-1.35, 3.6), 4.4, 0.30, 1)
    palm(body, on(1.2, 4.3), 3.7, 0.22, 2)
    palm(body, on(-0.2, 5.2), 4.9, 0.12, 3)
    for i, (x, y, r) in enumerate([(-1.9, 2.8, 0.55), (1.8, 3.4, 0.60), (0.3, 4.4, 0.65), (-0.7, 5.6, 0.55), (1.5, 5.4, 0.5)]):
        bush(body, on(x, y, -0.12), r, i)
    # Three cards pushed into the sand like signs
    for i, (face, x, y, rz, ry) in enumerate([('pp-coconut-grove-castaway', -1.42, -0.4, 0.20, 0.05), ('pp-calypso-of-ogygia', 0.02, 0.0, 0.0, -0.03), ('pp-ball-balancing-seal', 1.44, -0.5, -0.22, -0.06)]):
        card(face, on(x, y, 0.95), (-0.10, ry, rz), 2.05, body)
    c, lid = chest(body, on(2.55, 0.6, 0.0), (0.05, 0.05, -0.5))
    c.scale = (0.32,) * 3
    lid.rotation_euler.x = -1.3
    coins(c, 26, 3, (1.1, 0.6), 1.15, 0.14)
    # Sunk to the sand at first; then up she comes.
    key(rise, 'location', {0: (0, 0, -3.46), 58: (0, 0, -3.40), 92: (0, 0, 1.25), 112: (0, 0, 0.72), n + 10: (0, 0, 0.90)})
    key(rise, 'rotation_euler', {0: (0, 0, 0), 58: (0, 0, 0), 88: (-0.11, 0, 0), 116: (-0.045, 0, 0), n + 10: (-0.055, 0, 0)})
    for eye, shut in lids:  # she wakes, looks, and blinks once
        key(eye, 'scale', {0: (1, 1, 0.35), 99: (1, 1, 0.35), 105: (1, 1, 1), 125: (1, 1, 1), 126: (1, 1, 0.35), 130: (1, 1, 0.35), 134: (1, 1, 1)})
        key(eye, 'hide_render', {0: True, 99: False, 127: True, 130: False}, 'CONSTANT')
        key(shut, 'hide_render', {0: False, 99: True, 127: False, 130: True}, 'CONSTANT')
    for f, s in zip(fins, (1, -1)):
        key(f, 'rotation_euler', {0: (0, s * 0.35, 0), 70: (0, s * 0.35, 0), 100: (0, s * -0.10, 0), 130: (0, s * 0.18, 0), n + 10: (0, s * -0.05, 0)})
    key(tail, 'rotation_euler', {0: (0.2, 0, 0), 80: (0.2, 0, 0), 112: (-0.55, 0, 0), n + 10: (0.1, 0, 0)})
    splash(n, 66)
    spout(body, 104, n)
    camera({0: (-1.9, -8.2, 1.75), 54: (-1.2, -7.4, 1.85), 98: (-14.5, -22.0, 3.0), n: (-15.6, -23.4, 3.6)},
           {0: (0.1, 1.2, 1.75), 54: (0.1, 1.2, 1.8), 98: (-1.4, -5.6, 2.7), n: (-1.2, -5.2, 3.0)}, lens={0: 30, 54: 30, 98: 32, n: 32})


def drops_material():
    return k.mat('spray', (0.90, 0.98, 1.0), rough=0.25, emit=0.35)


def burst(origin, count, seed, start, n, velocity, spread, size=(0.05, 0.2), gravity=9.0, parent=None):
    """Droplets thrown from a point or a sampler, each on its own arc."""
    rnd = random.Random(seed)
    m = drops_material()
    for _ in range(count):
        o = Vector(origin(rnd) if callable(origin) else origin)
        v = Vector((rnd.gauss(0, spread), rnd.gauss(0, spread), 0)) + Vector(velocity) * rnd.uniform(0.45, 1.0)
        s = rnd.uniform(*size)
        ob = prim('ico', m, parent, o, scale=(s,) * 3, sub=2)
        t0 = start + rnd.uniform(0, 10)
        life = rnd.uniform(16, 34)
        for i in range(8):
            t = i / 7 * life / 24
            p = o + v * t + Vector((0, 0, -gravity / 2 * t * t))
            ob.location = p
            ob.scale = (s * (1 if i else 0) * (1 - 0.7 * i / 7),) * 3 if i < 7 else (0, 0, 0)
            ob.keyframe_insert('location', frame=t0 + i / 7 * life)
            ob.keyframe_insert('scale', frame=t0 + i / 7 * life)


def splash(n, start):
    """Water shed all round the whale as she breaks the surface."""
    def rim(r):
        u = r.uniform(0.02, 0.62)
        w, _, _ = k.whale_ring(u)
        return (r.choice((1, -1)) * w * r.uniform(0.9, 1.1), (u - 0.5) * k.WHALE_L, 0.1)
    burst(rim, 700, 4, start, n, (0, 0, 7.0), 1.4, (0.025, 0.085))
    burst(rim, 500, 5, start + 12, n, (0, 0, 5.0), 1.8, (0.025, 0.075))
    # A collar of foam that settles
    m = k.bpy.data.materials.get('foam')
    if not m:
        e = empty('tmp')
        k.foam_skirt(e)
        m = k.bpy.data.materials['foam']
        for o in list(e.children):
            k.bpy.data.objects.remove(o)
    N = 96
    verts, uvs, faces = [], [], []
    for i in range(N + 1):
        a = i / N * 2 * math.pi
        for q in (0.86, 1.05, 1.5):
            verts.append((math.sin(a) * 5.1 * q, -2.0 + math.cos(a) * 13.2 * (0.9 + 0.1 * q), 0.16 - 0.05 * q))
            uvs.append(({0.86: 1.0, 1.05: 0.95, 1.5: 0.1}[q], i / N))
    for i in range(N):
        for j in range(2):
            p = i * 3 + j
            faces.append((p, p + 1, p + 4, p + 3))
    ob = mesh('collar', verts, faces, m, uvs=uvs)
    ob.visible_shadow = False
    key(ob, 'scale', {0: (0, 0, 0), start - 7: (0, 0, 0), start - 6: (0.42, 0.34, 1), start + 24: (1, 1, 1), n + 10: (1.12, 1.05, 1)})


def spout(body, start, n):
    top = Vector((0, -0.23 * k.WHALE_L, k.whale_ring(0.27)[1]))
    m = drops_material()
    rnd = random.Random(9)
    # A solid column that shoots up, mushrooms over and thins out, with drops round it
    for i in range(120):
        q = rnd.random()
        s = 0.10 + 0.42 * q ** 1.4 * rnd.uniform(0.6, 1.0)
        a, rr = rnd.uniform(0, 6.283), (0.10 + 1.25 * q ** 3.2) * rnd.random() ** 0.5
        end = top + Vector((rr * math.cos(a), rr * math.sin(a), 0.2 + 5.2 * q - 1.0 * (rr / 1.3) ** 2))
        ob = prim('ico', m, body, top, scale=(s,) * 3, sub=3)
        t0 = start + q * 7
        life = n + 12
        key(ob, 'location', {t0: top, t0 + 5: end, life: end + Vector((rr * 0.3 * math.cos(a), rr * 0.3 * math.sin(a), -0.5 * q))})
        key(ob, 'scale', {t0 - 1: (0, 0, 0), t0: (s * 0.4,) * 3, t0 + 6: (s,) * 3, life: (s * 0.8,) * 3})
    burst(top, 260, 10, start + 1, n, (0, 0.4, 11.5), 1.1, (0.05, 0.16), 10, body)
    burst(top, 260, 11, start + 13, n, (0, 0.4, 10.5), 1.2, (0.05, 0.16), 10, body)


# --- 4. A blade lands, the chest opens, five Pearls jump out ----------------------------

def plunder(n):
    day_sea(n, sun_dir=(-0.55, -0.55, 0.80), wave=0.35, seed=31, net=0.25)
    deck = planks('deck', (0.46, 0.24, 0.11), 0.42)
    mesh('deck', [(-14, -9, 3), (14, -9, 3), (14, 6.2, 3), (-14, 6.2, 3)], [(0, 1, 2, 3)], deck, smooth=False)
    red, g = k.mat('rail-red', (0.45, 0.03, 0.03), rough=0.35, coat=0.4, noise=0.1), k.gold()
    for x in range(-11, 12):
        prim('cyl', red, None, (x * 1.0, 5.6, 3.55), scale=(0.10, 0.10, 1.2), seg=14)
        prim('sphere', g, None, (x * 1.0, 5.6, 3.55), scale=(0.17, 0.17, 0.17), seg=16)
    prim('cube', red, None, (0, 5.6, 4.22), scale=(24, 0.34, 0.20), bevel=0.02)
    prim('cube', g, None, (0, 5.42, 4.22), scale=(24, 0.03, 0.06))
    for i, (x, y) in enumerate([(-15, 46), (17, 58)]):
        ship(None, (0.30, 0.05, 0.03), (0.60, 0.46, 0.34), 'far', (x, y, 0), 0.2, plain=(0.70, 0.05, 0.03), frames=n, phase=i * 2)
    c, lid = chest(None, (0, 1.2, 3.0))
    HIT = 18
    coins(c, 260, 7, (1.16, 0.68), 1.62, 0.16)
    key(lid, 'rotation_euler', {0: (0, 0, 0), HIT: (0, 0, 0), HIT + 6: (-1.95, 0, 0), HIT + 11: (-1.62, 0, 0), HIT + 17: (-1.75, 0, 0)})
    key(c, 'rotation_euler', {0: (0, 0, 0), HIT: (0, 0, 0), HIT + 2: (0, 0.05, 0), HIT + 5: (0, -0.03, 0), HIT + 9: (0, 0, 0)})
    # The cutlass drops in point first and quivers
    sword = empty('sword', (3.1, 0.15, 3.0))
    cutlass(sword, (-0.62, 0, 3.02), (0, math.pi, 0), 1.05)
    key(sword, 'location', {0: (6.4, -1.6, 12.5), HIT - 8: (6.4, -1.6, 12.5), HIT: (3.5, 0.1, 2.9)}, 'LINEAR')
    key(sword, 'rotation_euler', {0: (0, 0.40, 0), HIT: (0, 0.42, 0), HIT + 3: (0, 0.28, 0), HIT + 6: (0, 0.49, 0), HIT + 9: (0, 0.35, 0), HIT + 13: (0, 0.44, 0), HIT + 18: (0, 0.405, 0)})
    # Coins thrown up with the lid
    rnd = random.Random(2)
    for _ in range(46):
        ob = prim('cyl', k.coin_mesh(), None, scale=(0.14, 0.14, 0.03), seg=20)
        v = Vector((rnd.gauss(0, 1.5), rnd.uniform(-2.2, 0.6), rnd.uniform(3.8, 7.2)))
        t0 = HIT + 2 + rnd.uniform(0, 4)
        o = Vector((rnd.uniform(-0.8, 0.8), 1.2, 4.0))
        sp = Vector([rnd.uniform(-9, 9) for _ in range(3)])
        for i in range(14):
            t = i / 13 * 1.7
            p = o + v * t + Vector((0, 0, -4.9 * t * t))
            floor = 3.06
            if p.z < floor and i:
                p.z = floor
            ob.location, ob.rotation_euler = p, sp * min(t, 1.2)
            ob.keyframe_insert('location', frame=t0 + t * 24)
            ob.keyframe_insert('rotation_euler', frame=t0 + t * 24)
        key(ob, 'scale', {0: (0, 0, 0), t0 - 1: (0, 0, 0), t0: (0.14, 0.14, 0.03)}, 'CONSTANT')
    # One Pearl on each beat, fanned out over the chest
    order = ['ember', 'tide', 'jade', 'mist', 'night']
    for i, kind in enumerate(order):
        t0 = HIT + 6 + i * 7
        x = (i - 2) * 1.36 - 0.30
        z = 6.45 - 0.15 * (i - 2) ** 2
        p = pearl(kind, 0.60, (0, 1.2, 4.0))
        end = Vector((x, -0.4, z))
        key(p, 'location', {0: (x * 0.15, 1.2, 3.9), t0: (x * 0.15, 1.2, 3.9), t0 + 9: end + Vector((0, 0, 0.45)), t0 + 18: end, t0 + 42: end + Vector((0, 0, 0.12)), n + 20: end - Vector((0, 0, 0.06))})
        key(p, 'scale', {0: (0, 0, 0), t0: (0.3, 0.3, 0.3), t0 + 9: (1, 1, 1)})
        key(p, 'rotation_euler', {0: (0, 0, -5.2), t0: (0, 0, -5.2), t0 + 24: (0, 0, 0.0), n + 20: (0, 0, 0.12)})
    camera({0: (-0.6, -6.6, 4.5), HIT: (-0.45, -6.4, 4.55), HIT + 30: (0, -9.0, 5.0), n: (0.1, -8.5, 5.1)},
           {0: (0.35, 1.2, 4.0), HIT: (0.35, 1.2, 4.1), HIT + 30: (0, 0.6, 4.72), n: (0, 0.6, 4.8)}, lens=30)


# --- 5. The Dragon Court ------------------------------------------------------------------

def court(n):
    sky([(0.0, (0.0, 0.24, 0.40)), (0.35, (0.01, 0.42, 0.56)), (0.7, (0.12, 0.70, 0.78)), (1.0, (0.70, 1.0, 0.95))],
        sun_dir=(-0.35, -0.55, 0.85), sun=3.2, sun_color=(0.85, 1.0, 0.95), strength=0.9)
    haze = (0.01, 0.36, 0.52)
    sand = k.add_haze(k.mat('seabed', (0.86, 0.80, 0.62), rough=0.95, noise=0.1, noise_scale=1.2), haze, 14, 75, 0.95)
    mesh('floor', [(-200, -20, 0), (200, -20, 0), (200, 300, 0), (-200, 300, 0)], [(0, 1, 2, 3)], sand, smooth=False)
    pagoda(None, (0, 30, 1.2), 2.2, 4)
    pagoda(None, (-17, 40, 0.6), 1.7, 3)
    pagoda(None, (17, 40, 0.6), 1.7, 3)
    for name in ('lacquer', 'tile', 'wall', 'stone', 'window'):
        k.add_haze(k._MATS[name], haze, 16, 95, 0.80)
    stone = k.mat('steps', (0.90, 0.90, 0.92), rough=0.5)
    for i in range(7):
        prim('cube', stone, None, (0, 9.5 + i * 1.3, 0.10 + i * 0.16), scale=(7.2 - i * 0.2, 1.6, 0.32), bevel=0.02)
    # Gate: two columns and a gilded beam frame the queen
    red, g = k.mat('gate-red', (0.72, 0.05, 0.04), rough=0.25, coat=0.7), k.gold()
    for s in (1, -1):
        prim('cyl', red, None, (s * 5.0, 5.0, 4.0), scale=(0.42, 0.42, 8.0), seg=32)
        for z in (0.3, 2.2, 5.8, 7.6):
            prim('cyl', g, None, (s * 5.0, 5.0, z), scale=(0.50, 0.50, 0.22), seg=32)
        for i in range(3):
            l = k.lantern(None, (s * (3.2 - i * 0.0), 4.6, 6.6), 0.34) if i == 0 else None
        tube([(s * 3.2, 4.6, 6.9), (s * 3.2, 4.8, 7.7)], 0.03, g, smooth=False)
    beam = [(x / 10 * 6.6, 5.0, 7.9 + 0.55 * abs(x / 10) ** 3) for x in range(-10, 11)]
    tube(beam, 0.36, red)
    tube([(x, y - 0.05, z + 0.42) for x, y, z in beam], 0.16, g)
    pinks = [(0.95, 0.16, 0.26), (0.98, 0.42, 0.30), (0.95, 0.30, 0.55), (0.98, 0.66, 0.30)]
    for i, (x, y, s) in enumerate([(-5.9, 2.4, 1.15), (5.9, 2.3, 1.1), (-7.6, 5.2, 1.5), (7.9, 5.4, 1.5), (-4.3, 1.2, 0.6), (4.5, 1.0, 0.65), (-10, 9, 1.7), (10.5, 9, 1.7), (-6.4, 9.5, 1.0), (6.6, 9.8, 1.0)]):
        coral(None, (x, y, 0), pinks[i % 4], s, i)
    # Ao Guang's card drops into the light; the Pearls come back to her
    queen = card('pp-ao-guang', (0, 3.2, 3.75), h=4.5, glow=0.22)
    key(queen, 'rotation_euler', {0: (0, 0, math.pi * 1.06), 22: (0, 0, 0.06), 34: (0, 0, -0.03), n + 8: (0, 0, 0.05)})
    key(queen, 'location', {0: (0, 3.2, 4.3), 26: (0, 3.2, 3.72), n + 8: (0, 3.2, 3.82)})
    for i, kind in enumerate(['ember', 'tide', 'jade', 'mist', 'night']):
        p = pearl(kind, 0.36)
        for f in range(0, n + 9, 2):
            t = f / 24
            grow = 1 - math.exp(-t * 2.4)
            a = i / 5 * 2 * math.pi + t * 1.15 + 0.4
            r = 3.05 + 5.5 * (1 - grow)
            p.location = (r * math.sin(a), 3.0 - 1.5 * math.cos(a), 3.9 - 2.3 * math.cos(a) + 0.5 * math.sin(a))
            p.keyframe_insert('location', frame=f)
    rnd = random.Random(8)
    for i in range(26):
        f_ = fish(None, rnd.choice([(1.0, 0.42, 0.04), (1.0, 0.70, 0.10), (0.95, 0.20, 0.16)]), rnd.uniform(0.16, 0.30))
        y, z, side = rnd.uniform(7, 17), rnd.uniform(3.5, 9.5), rnd.choice((-1, 1))
        x = side * rnd.uniform(3.5, 12)
        f_.rotation_euler = (0, 0, math.pi / 2 if i % 2 else -math.pi / 2)
        v = 1.4 if i % 2 else -1.4
        key(f_, 'location', {0: (x, y, z), n: (x + v * n / 24 * rnd.uniform(0.7, 1.3), y, z + rnd.uniform(-0.3, 0.3))}, 'LINEAR')
    bub = k.mat('bubble', (0.80, 1.0, 1.0), rough=0.03, alpha=0.30, coat=1, emit=0.15)
    for _ in range(70):
        s = rnd.uniform(0.03, 0.13)
        x, y, z = rnd.uniform(-7, 7), rnd.uniform(-2, 8), rnd.uniform(-2, 7)
        if abs(x) < 2.2 and y < 3.4:
            x += math.copysign(2.4, x)
        ob = prim('sphere', bub, None, (x, y, z), scale=(s,) * 3, seg=16)
        key(ob, 'location', {0: (x, y, z), n: (x + rnd.gauss(0, 0.3), y, z + 1.5 * n / 24)}, 'LINEAR')
    for i, x in enumerate((-9, -5.5, -1.5, 3, 7.5)):
        light_shaft((x + 5, 7.5 + i % 2 * 5, 17), (0, 0.32, 0), 17, 1.3 + 0.5 * (i % 3), 0.30)
    area((-5, -7, 9), (0, 3, 4), 6, 260, (1.0, 0.93, 0.80))
    camera({0: (1.6, -5.6, 2.6), n: (-0.5, -4.6, 3.5)}, {0: (-0.6, 4, 4.1), n: (-2.7, 4, 3.6)}, lens={0: 28, n: 29})


# --- 6. The title ----------------------------------------------------------------------------

def title(n):
    sky([(0.0, (0.0, 0.17, 0.36)), (0.5, (0.02, 0.44, 0.58)), (1.0, (0.55, 0.95, 0.95))], sun_dir=(-0.45, -0.75, 0.85), sun=2.6,
        sun_color=(1, 0.96, 0.88), strength=0.9)
    wall, nt, b, _ = k.nodes('backdrop')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    r = nt.nodes.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (0.0, 0.10, 0.26, 1), (0.10, 0.66, 0.74, 1)
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    nt.links.new(sep.outputs['Z'], r.inputs['Fac'])
    nt.links.new(r.outputs['Color'], b.inputs['Emission Color'])
    b.inputs['Base Color'].default_value = (0, 0, 0, 1)
    b.inputs['Emission Strength'].default_value = 1.0
    b.inputs['Specular IOR Level'].default_value = 0
    mesh('backdrop', [(-60, 22, -30), (60, 22, -30), (60, 22, 34), (-60, 22, 34)], [(0, 1, 2, 3)], wall, smooth=False)
    root = empty('emblem', (0, 0, 1.45))
    root.scale = (0.92,) * 3
    sh = shell(root, 2.35)
    key(sh, 'scale', {0: (0.30, 0.30, 0.30), 8: (1.10, 1.10, 1.10), 14: (0.97, 0.97, 0.97), 21: (1, 1, 1)})
    p = white_pearl(0.80, root, (0, -1.1, 0))
    key(p, 'location', {0: (0, -6.5, 3.4), 10: (0, -1.1, 0), 15: (0, -1.5, 0.12), 20: (0, -1.1, 0)})
    # Crossed as on the set icon: hilts low, points up and out
    for s, start in ((1, 24), (-1, 31)):
        holder = empty('blade', parent=root)
        cutlass(holder, (0, -0.78 + 0.12 * s, -2.55), (0, 0, 0 if s > 0 else math.pi), 1.85, k.mat('gold-blade', (1.0, 0.56, 0.12), rough=0.30, metal=0.45, coat=0.6, emit=0.26))
        holder.rotation_euler = (0, s * math.radians(42), 0)
        off = Vector((s * 8.0, 0, 8.4))
        key(holder, 'location', {0: off, start: off, start + 8: (0, 0, 0)}, 'LINEAR')
        key(holder, 'scale', {0: (1, 1, 1), start + 8: (1, 1, 1), start + 10: (1.05, 1.05, 1.05), start + 15: (1, 1, 1)})
    font = ASSETS / 'fonts' / 'cinzel-title.ttf'
    words = gold_text('PEARLS and PLUNDER', 1.08, (0, -1.7, -1.95), font, extrude=0.09)
    key(words, 'location', {0: (0, -30, -1.95), 41: (0, -30, -1.95), 42: (0, -2.6, -2.2), 52: (0, -1.7, -1.95)})
    key(words, 'scale', {0: (0.72, 0.72, 0.72), 42: (0.72, 0.72, 0.72), 52: (1.03, 1.03, 1.03), 60: (1, 1, 1), n: (1.02, 1.02, 1.02)})
    # Coins and small pearls banked along the bottom
    rnd = random.Random(12)
    for _ in range(420):
        x = rnd.uniform(-11, 11)
        y = rnd.uniform(-1.8, 2.4)
        z = -5.55 + 0.055 * x * x * 0.36 + (y + 1.8) * 0.14 + rnd.uniform(-0.12, 0.12)
        if rnd.random() < 0.80:
            prim('cyl', k.coin_mesh(), None, (x, y, z), (rnd.gauss(0.5, 0.5), rnd.gauss(0, 0.5), 0), (0.27, 0.27, 0.06), seg=24)
        else:
            s = rnd.uniform(0.16, 0.32)
            white_pearl(s, None, (x, y, z + s * 0.4))
    for s in (1, -1):
        coral(None, (s * 10.2, 2.4, -5.0), (0.98, 0.42, 0.30), 1.9, 3 + s)
        coral(None, (s * 9.0, 3.4, -5.6), (0.95, 0.16, 0.26), 1.3, 6 + s)
    for i, x in enumerate((-8, -3, 2, 7)):
        light_shaft((x + 3, 8, 13), (0, 0.28, 0), 20, 1.5 + (i % 2), 0.22)
    bub = k.mat('bubble', (0.80, 1.0, 1.0), rough=0.03, alpha=0.30, coat=1, emit=0.15)
    for _ in range(60):
        s = rnd.uniform(0.03, 0.12)
        x, y, z = rnd.uniform(-9, 9), rnd.uniform(-3, 6), rnd.uniform(-9, 6)
        ob = prim('sphere', bub, None, (x, y, z), scale=(s,) * 3, seg=16)
        key(ob, 'location', {0: (x, y, z), n: (x + rnd.gauss(0, 0.4), y, z + 1.3 * n / 24)}, 'LINEAR')
    area((-7, -9, 8), (0, 0, 0), 7, 1500, (1, 0.96, 0.9))
    area((8, -7, 1), (0, 0, 0), 5, 500, (0.7, 0.95, 1))
    camera({0: (0, -11.5, 0.6), 24: (0, -15.2, -0.6), n: (0, -14.4, -0.6)}, {0: (0, 0, 1.3), 24: (0, 0, -0.55), n: (0, 0, -0.55)}, lens=35)


SHOTS = [
    ('fleet', 3 * BAR, fleet),
    *[(who, BAR, captain(who)) for who in CAPTAINS],
    ('island', 5 * BAR, island),
    ('plunder', 4 * BAR, plunder),
    ('court', 3 * BAR, court),
    ('title', 5 * BAR, title),
]
