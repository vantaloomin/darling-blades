"""Turn a built shot into plain passes that cel.py and print.py draw from.

No reflections, soft light or motion blur: just flat colour, a hard sun, and the
shape information (normals, distance, which object) the ink lines come from.
"""
import json
import math
from pathlib import Path

import bpy

import kit

WATER, FOAM, SKY, SPRAY = 1, 2, 3, 4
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
    tx.image, tx.extension = im, 'EXTEND'
    em = n.nodes.new('ShaderNodeEmission')
    n.links.new(tx.outputs['Color'], em.inputs['Color'])
    n.links.new(em.outputs[0], out.inputs['Surface'])
    z = lift * h
    ob = kit.mesh('backdrop-sky', [(-width / 2, 0, z), (width / 2, 0, z), (width / 2, 0, z + h), (-width / 2, 0, z + h)], [(0, 1, 2, 3)], m, uvs=[(0, 0), (1, 0), (1, 1), (0, 1)], smooth=False)
    ob.location = (cam.translation.x + ahead.x * dist, cam.translation.y + ahead.y * dist, 0)
    ob.rotation_euler = (0, 0, math.atan2(-ahead.x, ahead.y))
    ob.visible_shadow = False
    return ob


def prepare(sky_file=None, middle=0, water=DAY_WATER, keep_clouds=False):
    s = bpy.context.scene
    for ob in list(bpy.data.objects):
        if ob.name.startswith('cloud') and not keep_clouds:
            bpy.data.objects.remove(ob)
    if 'water' in bpy.data.materials:
        cel_water(bpy.data.materials['water'], water)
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
    if sky_file:
        backdrop(sky_file, middle)
    i = 10
    for ob in s.objects:
        if ob.type not in ('MESH', 'CURVE'):
            continue
        ob.cycles.shadow_terminator_offset = 0.25
        mats = [x.name for x in ob.data.materials if x]
        if any(x.startswith('water') for x in mats):
            ob.pass_index = WATER
        elif 'foam' in mats:
            ob.pass_index = FOAM
        elif 'spray' in mats:
            ob.pass_index = SPRAY
        elif ob.name.startswith('backdrop'):
            ob.pass_index = SKY
        else:
            ob.pass_index = i
            i += 1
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


def write_view(folder, frame):
    """Where the camera and the sun are, for highlights drawn later."""
    s = bpy.context.scene
    sun = next((o for o in s.objects if o.type == 'LIGHT' and o.data.type == 'SUN'), None)
    m = s.camera.matrix_world.to_3x3()
    Path(folder).mkdir(parents=True, exist_ok=True)
    data = dict(sun=list(sun.matrix_world.to_3x3().col[2]), right=list(m.col[0]), up=list(m.col[1]), back=list(m.col[2]), lens=s.camera.data.lens)
    (Path(folder) / f'view_{frame:04d}.json').write_text(json.dumps(data))
