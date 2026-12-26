"""Render the teaser's frames. Run by Blender, not by Python:

  blender -b --factory-startup --python-exit-code 1 -P trailer/pearls/blender/render.py -- --shots fleet,title

  --shots a,b      which shots (default: all)
  --frames 0,30    only these frames of each shot, for checking a look
  --step 6         every sixth frame
  --scale 50       percent of 1920x1080
  --samples 64     Cycles samples a pixel before denoising
  --out DIR        where <shot>/0000.png go (default: ../renders/frames)
  --gpu 4090       only GPUs whose name contains this

Frames already on disk are skipped, so an interrupted render picks up again.
Pass --redo to draw them again.
"""
import argparse
import sys
import time
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kit  # noqa: E402
import passes  # noqa: E402
import shots  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument('--shots', default='')
ap.add_argument('--frames', default='')
ap.add_argument('--step', type=int, default=1)
ap.add_argument('--scale', type=int, default=100)
ap.add_argument('--samples', type=int, default=64)
ap.add_argument('--out', default=str(kit.HERE.parent / 'renders' / 'frames'))
ap.add_argument('--gpu', default='')
ap.add_argument('--redo', action='store_true')
ap.add_argument('--no-blur', action='store_true')
ap.add_argument('--passes', default='', help='write flat passes for the drawn styles here instead of finished frames')
ap.add_argument('--sky', default=str(kit.ASSETS / 'skies'), help='folder of painted skies for --passes, one per shot')
a = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])


def use_gpu():
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX' and a.gpu in d.name
        if d.use:
            print('GPU', d.name)


kit.DRAWN = bool(a.passes)
wanted = a.shots.split(',') if a.shots else [s[0] for s in shots.SHOTS]
for name, length, build in shots.SHOTS:
    if name not in wanted:
        continue
    t = time.time()
    s = kit.reset(length)
    use_gpu()
    build(length)
    s.cycles.device = 'GPU'
    s.cycles.samples = a.samples
    s.cycles.use_denoising = True
    s.cycles.denoiser = 'OPTIX'
    s.render.resolution_percentage = a.scale
    s.render.use_motion_blur = not a.no_blur
    s.render.motion_blur_shutter = 0.4
    s.render.use_persistent_data = True
    if a.passes:
        passes.prepare(name, a.sky, middle=length // 2)
        s.render.use_motion_blur = False
    print(f'BUILT {name} {len(bpy.data.objects)} objects {time.time() - t:.1f}s', flush=True)
    frames = [int(x) for x in a.frames.split(',')] if a.frames else range(0, length, a.step)
    for f in frames:
        if f >= length:
            continue
        out = Path(a.out).resolve() / name / f'{f:04d}.png'
        if a.passes:
            folder = Path(a.passes).resolve() / name
            s.node_tree.nodes['passes'].base_path = str(folder)
            out = folder / f'view_{f:04d}.json'
            drawn = Path(a.out).resolve() / name / f'{f:04d}.png'
            if drawn.exists() and not a.redo:
                continue
        if out.exists() and not a.redo:
            continue
        t = time.time()
        s.frame_set(f)
        s.render.filepath = str(out)
        bpy.ops.render.render(write_still=not a.passes)
        if a.passes:
            passes.write_view(folder, f, name)
        print(f'FRAME {name} {f} {time.time() - t:.1f}s', flush=True)
