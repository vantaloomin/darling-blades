"""Move a camera through a card painting. Run by Blender:

  blender -b --factory-startup -P living.py -- --art a.png --depth a_d.png --top 0.13 --frames 0,40 --out DIR

The painting is stood up as a relief using its depth map, so near things slide
over far ones, with real spray, sun and focus in front of it.
"""
import argparse
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kit  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument('--art', required=True)
ap.add_argument('--depth', required=True)
ap.add_argument('--top', type=float, default=0.13, help='top of the 16:9 window, as a share of the painting')
ap.add_argument('--near', type=float, default=5.0)
ap.add_argument('--far', type=float, default=14.0)
ap.add_argument('--shift', type=float, default=0.12)
ap.add_argument('--spray', type=int, default=34)
ap.add_argument('--focus', type=float, default=6.0)
ap.add_argument('--fstop', type=float, default=1.6)
ap.add_argument('--frames', default='0')
ap.add_argument('--length', type=int, default=60)
ap.add_argument('--gpu', default='')
ap.add_argument('--out', required=True)
a = ap.parse_args(sys.argv[sys.argv.index('--') + 1:])

s = kit.reset(a.length)
s.view_settings.view_transform = 'Standard'
im = bpy.data.images.load(a.depth)
im.colorspace_settings.name = 'Non-Color'
W, H = im.size
d = np.array(im.pixels[:], np.float32).reshape(H, W, -1)[..., 0]  # row 0 is the bottom
NX, NY = 640, 960
xs, ys = np.linspace(0, 1, NX), np.linspace(0, 1, NY)
g = d[(ys * (H - 1)).astype(int)][:, (xs * (W - 1)).astype(int)]
dist = 1 / (1 / a.far + g * (1 / a.near - 1 / a.far))
half = 0.36  # tangent of half the picture's width as the camera sees it
aspect = H / W
mid = 1 - a.top - (9 / 16) / aspect / 2
X = (xs[None] * 2 - 1) * half * dist
Z = (ys[:, None] - mid) * 2 * aspect * half * dist
co = np.stack([X, dist, Z], -1).reshape(-1, 3)
j, i = np.mgrid[0:NY - 1, 0:NX - 1]
p = (j * NX + i).ravel()
faces = np.stack([p, p + 1, p + NX + 1, p + NX], -1)
me = bpy.data.meshes.new('relief')
me.from_pydata(co.tolist(), [], faces.tolist())
uv = me.uv_layers.new(name='UVMap')
idx = np.empty(len(me.loops), np.int32)
me.loops.foreach_get('vertex_index', idx)
uu = np.stack([np.tile(xs, NY), np.repeat(ys, NX)], -1)[idx]
uv.data.foreach_set('uv', uu.astype(np.float32).ravel())
m, n, b, out = kit.nodes('painting')
tx = n.nodes.new('ShaderNodeTexImage')
tx.image, tx.extension = bpy.data.images.load(a.art), 'EXTEND'
em = n.nodes.new('ShaderNodeEmission')
n.links.new(tx.outputs['Color'], em.inputs['Color'])
n.links.new(em.outputs[0], out.inputs['Surface'])
me.materials.append(m)
kit.link(bpy.data.objects.new('relief', me))

# Spray thrown up between the camera and the picture
rnd = random.Random(4)
drop = kit.mat('drop', (0.86, 0.97, 1.0), rough=0.1, emit=0.9)
for k in range(a.spray):
    y = rnd.uniform(1.3, a.near * 0.95)
    side = rnd.choice((-1, 1))
    x = side * half * y * (1.05 - abs(rnd.gauss(0, 0.33)))
    z = half * y * 9 / 16 * (-1.05 + abs(rnd.gauss(0, 0.55)))
    r = rnd.uniform(0.004, 0.016) * y ** 0.5
    o = kit.prim('ico', drop, None, (x, y, z), scale=(r,) * 3, sub=3)
    kit.key(o, 'location', {0: (x, y, z), a.length: (x + side * rnd.uniform(0, 0.2), y, z + rnd.uniform(-0.1, 0.5))}, 'LINEAR')

focus = kit.empty('focus', (0, a.focus, 0))
cam = bpy.data.cameras.new('cam')
ob = kit.link(bpy.data.objects.new('cam', cam))
cam.lens = 18 / half * 1.06
ob.rotation_euler = (math.pi / 2, 0, 0)
kit.key(ob, 'location', {0: (-a.shift, -0.02, 0.05), a.length: (a.shift, 0.55, -0.02)}, 'LINEAR')
kit.key(ob, 'rotation_euler', {0: (math.pi / 2, 0, -a.shift / a.near * 0.8), a.length: (math.pi / 2, 0, a.shift / a.near * 0.8)}, 'LINEAR')
cam.dof.use_dof, cam.dof.focus_object, cam.dof.aperture_fstop = True, focus, a.fstop
s.camera = ob
w = bpy.data.worlds.new('w')
s.world = w
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'OPTIX'
prefs.get_devices()
for dv in prefs.devices:
    dv.use = dv.type == 'OPTIX' and a.gpu in dv.name
s.cycles.device, s.cycles.samples, s.cycles.use_denoising = 'GPU', 64, False
for f in [int(x) for x in a.frames.split(',')]:
    s.frame_set(f)
    s.render.filepath = str(Path(a.out).resolve() / f'{f:04d}.png')
    bpy.ops.render.render(write_still=True)
    print('FRAME', f, flush=True)
