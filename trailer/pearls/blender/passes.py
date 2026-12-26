"""Turn a built shot into plain passes that drawn.py draws from.

No reflections, soft light or motion blur: just flat colour, a hard sun, and the
shape information (normals, distance, which object) the ink lines come from.
"""
import json
import math
from pathlib import Path

import bpy

import kit

WATER, FOAM, SKY, SPRAY, BUBBLE = 1, 2, 3, 4, 5
PASSES = ['DiffCol', 'DiffDir', 'Emit', 'GlossCol', 'Normal', 'Depth', 'IndexOB']


def cel_water(m, tones):
    """Flat bands of blue that slide over each other, with white glints on the crests."""
    n = m.node_tree
    L = n.links.new
    b = next(x for x in n.nodes if x.type == 'BSDF_PRINCIPLED')
    old = b.outputs[0].links[0].to_socket
    tc = n.nodes.new('ShaderNodeTexCoord')
    geo = n.nodes.new('ShaderNodeNewGeometry')
    mp = n.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (0.16, 0.55, 1)
    for f in (0, 240):
        mp.inputs['Location'].default_value = (f / 240 * 0.8, -f / 240 * 2.2, f / 240 * 3)
        mp.inputs['Location'].keyframe_insert('default_value', frame=f)
    ns = n.nodes.new('ShaderNodeTexNoise')
    ns.inputs['Scale'].default_value = 1.1
    ns.inputs['Detail'].default_value = 2.5
    ns.inputs['Distortion'].default_value = 1.2
    L(geo.outputs['Position'], mp.inputs['Vector'])
    L(mp.outputs['Vector'], ns.inputs['Vector'])
    # Steeper wave faces turned to the viewer read darker
    sep = n.nodes.new('ShaderNodeSeparateXYZ')
    L(geo.outputs['Normal'], sep.inputs[0])
    mix = n.nodes.new('ShaderNodeMath')
    mix.operation = 'MULTIPLY_ADD'
    mix.inputs[1].default_value = 0.45
    L(sep.outputs['Y'], mix.inputs[0])
    L(ns.outputs['Fac'], mix.inputs[2])
    r = n.nodes.new('ShaderNodeValToRGB')
    r.color_ramp.interpolation = 'CONSTANT'
    e = r.color_ramp.elements
    while len(e) < len(tones):
        e.new(0.5)
    for x, (p, c) in zip(e, tones):
        x.position, x.color = p, (*c, 1)
    L(mix.outputs[0], r.inputs['Fac'])
    d = n.nodes.new('ShaderNodeBsdfDiffuse')
    L(r.outputs['Color'], d.inputs['Color'])
    L(d.outputs[0], old)


DAY_WATER = [(0.0, (0.004, 0.10, 0.33)), (0.36, (0.004, 0.19, 0.45)), (0.48, (0.006, 0.34, 0.54)), (0.575, (0.03, 0.55, 0.64)), (0.70, (0.86, 0.98, 1.0))]


SUNRISE_WATER = [(0.0, (0.035, 0.045, 0.20)), (0.36, (0.07, 0.085, 0.30)), (0.48, (0.19, 0.14, 0.38)), (0.575, (0.62, 0.30, 0.38)), (0.68, (1.0, 0.76, 0.46))]


def cel_bubble(m):
    """A drawn bubble: clear, with a pale ring."""
    n = m.node_tree
    out = next(x for x in n.nodes if x.type == 'OUTPUT_MATERIAL')
    lw = n.nodes.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.5
    gt = n.nodes.new('ShaderNodeMath')
    gt.operation = 'GREATER_THAN'
    gt.inputs[1].default_value = 0.62
    em = n.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.75, 0.97, 1.0, 1)
    tr = n.nodes.new('ShaderNodeBsdfTransparent')
    mx = n.nodes.new('ShaderNodeMixShader')
    n.links.new(lw.outputs['Facing'], gt.inputs[0])
    n.links.new(gt.outputs[0], mx.inputs[0])
    n.links.new(tr.outputs[0], mx.inputs[1])
    n.links.new(em.outputs[0], mx.inputs[2])
    n.links.new(mx.outputs[0], out.inputs['Surface'])


def backdrop(file, frame, width=4300, dist=2600, lift=-0.01):
    """A painted sky standing behind everything, square to the camera halfway through the shot."""
    im = bpy.data.images.load(str(file))
    h = width * im.size[1] / im.size[0]
    s = bpy.context.scene
    s.frame_set(frame)
    cam = s.camera.matrix_world
    ahead = -cam.col[2].xyz
    ahead.z = 0
    ahead.normalize()
    m, n, b, out = kit.nodes('backdrop-sky')
    tx = n.nodes.new('ShaderNodeTexImage')
    tx.image, tx.extension = im, 'MIRROR'
    em = n.nodes.new('ShaderNodeEmission')
    n.links.new(tx.outputs['Color'], em.inputs['Color'])
    n.links.new(em.outputs[0], out.inputs['Surface'])
    z = lift * h
    ob = kit.mesh('backdrop-sky', [(-1.5 * width, 0, z), (1.5 * width, 0, z), (1.5 * width, 0, z + 2 * h), (-1.5 * width, 0, z + 2 * h)], [(0, 1, 2, 3)], m, uvs=[(-1, 0), (2, 0), (2, 2), (-1, 2)], smooth=False)
    ob.location = (cam.translation.x + ahead.x * dist, cam.translation.y + ahead.y * dist, 0)
    ob.rotation_euler = (0, 0, math.atan2(-ahead.x, ahead.y))
    ob.visible_shadow = False
    return ob


def prepare(shot, skies, middle=0):
    s = bpy.context.scene
    water = SUNRISE_WATER if shot == 'fleet' else DAY_WATER
    sky_file = Path(skies) / f'{shot}.png'
    if 'bubble' in bpy.data.materials:
        cel_bubble(bpy.data.materials['bubble'])
    for ob in [o for o in bpy.data.objects if o.name.startswith('backdrop')]:
        bpy.data.objects.remove(ob)
    for ob in list(bpy.data.objects):
        if ob.name.startswith('cloud'):
            bpy.data.objects.remove(ob)
    if 'water' in bpy.data.materials:
        cel_water(bpy.data.materials['water'], water)
    for m in bpy.data.materials:  # gold gets its shine from the drawing, not from glowing
        if m.name.startswith(('gold', 'coin', 'brass')):
            for x in m.node_tree.nodes:
                if x.type == 'BSDF_PRINCIPLED':
                    x.inputs['Emission Strength'].default_value = 0
    for l in bpy.data.lights:
        if l.type == 'SUN':
            l.angle, l.energy, l.color = 0, math.pi, (1, 1, 1)
        else:
            l.energy = 0
    s.world.cycles_visibility.diffuse = False
    s.world.cycles_visibility.glossy = False
    s.cycles.max_bounces = 0
    s.cycles.use_denoising = False
    s.cycles.pixel_filter_type = 'BOX'
    s.cycles.filter_width = 1.0
    if shot in ('court', 'title'):  # under water the painting hangs behind the whole frame
        backdrop(sky_file, middle, width=4600 if shot == 'court' else 3600, lift=-0.64 if shot == 'court' else -0.55)
    else:
        backdrop(sky_file, middle, width=6200 if shot == 'fleet' else 6800 if shot == 'island' else 5000 if shot in ('grace', 'sinbad') else 4300)
    i = 10
    corals = {}
    for ob in s.objects:
        if ob.type not in ('MESH', 'CURVE', 'FONT'):
            continue
        ob.cycles.shadow_terminator_offset = 0.25
        mats = [x.name for x in ob.data.materials if x]
        if any(x.startswith('water') for x in mats):
            ob.pass_index = WATER
        elif 'foam' in mats:
            ob.pass_index = FOAM
        elif 'bubble' in mats or 'shaft' in mats:
            ob.pass_index = BUBBLE
        elif 'spray' in mats:
            ob.pass_index = SPRAY
        elif ob.name.startswith('backdrop'):
            ob.pass_index = SKY
        elif any(x.startswith('coral') for x in mats):  # a branch is one drawing, not a stack of tubes
            ob.pass_index = corals.setdefault(ob.parent, i)
            i += 1
        else:
            ob.pass_index = i
            i += 1
    drawn_on = [o for o in s.objects if o.type in ('MESH', 'CURVE') and any(x and x.name in ('whale-eye', 'whale-eye-shut', 'smile') for x in o.data.materials)]
    for ob in drawn_on:  # already ink, so no outline of their own
        ob.pass_index = next(o for o in s.objects if o.type == 'MESH' and 'whale' in o.data.materials).pass_index
    v = s.view_layers[0]
    v.use_pass_diffuse_color = v.use_pass_diffuse_direct = v.use_pass_emit = v.use_pass_glossy_color = True
    v.use_pass_normal = v.use_pass_z = v.use_pass_object_index = True
    s.use_nodes = True
    t = s.node_tree
    t.nodes.clear()
    rl = t.nodes.new('CompositorNodeRLayers')
    fo = t.nodes.new('CompositorNodeOutputFile')
    fo.name = 'passes'
    fo.format.file_format = 'OPEN_EXR'
    fo.format.color_depth = '16'
    fo.format.exr_codec = 'ZIP'
    fo.file_slots.clear()
    socks = {x.name: x for x in rl.outputs}
    for p in PASSES:
        fo.file_slots.new(p + '_')
        slot = fo.file_slots[-1]
        if p in ('Depth', 'IndexOB'):
            slot.use_node_format = False
            slot.format.file_format = 'OPEN_EXR'
            slot.format.color_depth = '32'
            slot.format.exr_codec = 'ZIP'
        src = socks[p]
        if p == 'Normal':  # vectors are saved in a way image readers trip over, so store it as a colour
            a, b = t.nodes.new('CompositorNodeSeparateXYZ'), t.nodes.new('CompositorNodeCombineColor')
            t.links.new(src, a.inputs[0])
            for k in range(3):
                t.links.new(a.outputs[k], b.inputs[k])
            src = b.outputs[0]
        t.links.new(src, fo.inputs[-1])
    co = t.nodes.new('CompositorNodeComposite')
    t.links.new(rl.outputs['Image'], co.inputs[0])


def write_view(folder, frame, shot):
    """Where the camera and the sun are, for highlights drawn later."""
    s = bpy.context.scene
    sun = next((o for o in s.objects if o.type == 'LIGHT' and o.data.type == 'SUN'), None)
    m = s.camera.matrix_world.to_3x3()
    Path(folder).mkdir(parents=True, exist_ok=True)
    data = dict(shot=shot, sun=list(sun.matrix_world.to_3x3().col[2]), right=list(m.col[0]), up=list(m.col[1]), back=list(m.col[2]), lens=s.camera.data.lens)
    (Path(folder) / f'view_{frame:04d}.json').write_text(json.dumps(data))
