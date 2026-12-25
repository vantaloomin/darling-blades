"""Models, materials and lights for the Pearls and Plunder teaser.

Everything is built in code, so the teaser needs no .blend file and no outside
assets. Ships face -Y, Z is up, and one unit is roughly a metre.
"""
import math
import random
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector, noise

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parent / 'assets'
FPS = 24
DRAWN = False  # True when a drawn style will ink the frame: wooden hulls and crisp markings

GOLD = (1.0, 0.50, 0.09)
RED = (0.62, 0.035, 0.03)
CREAM = (0.93, 0.82, 0.62)
WOOD = (0.30, 0.13, 0.05)
DARK = (0.07, 0.03, 0.025)


# --- scene ---------------------------------------------------------------

def reset(frames):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.frame_start, s.frame_end = 0, frames - 1
    s.render.fps = FPS
    s.render.resolution_x, s.render.resolution_y = 1920, 1080
    s.render.engine = 'CYCLES'
    s.view_settings.view_transform = 'Khronos PBR Neutral'
    s.view_settings.look = 'None'
    s.view_settings.exposure = 0.0
    s.render.image_settings.file_format = 'PNG'
    s.render.film_transparent = False
    c = s.cycles
    c.max_bounces = 8
    c.transparent_max_bounces = 24
    c.caustics_reflective = c.caustics_refractive = False
    c.sample_clamp_indirect = 4
    _MATS.clear()
    _MESHES.clear()
    return s


def link(ob, parent=None):
    bpy.context.scene.collection.objects.link(ob)
    if parent:
        ob.parent = parent
    return ob


def empty(name, loc=(0, 0, 0), rot=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    e.location, e.rotation_euler = loc, rot
    return link(e, parent)


def mesh(name, verts, faces, mats, parent=None, smooth=True, fmat=None, uvs=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    for m in mats if isinstance(mats, (list, tuple)) else [mats]:
        me.materials.append(m)
    for i, p in enumerate(me.polygons):
        p.use_smooth = smooth
        if fmat:
            p.material_index = fmat[i]
    if uvs:
        layer = me.uv_layers.new(name='UVMap')
        for loop in me.loops:
            layer.data[loop.index].uv = uvs[loop.vertex_index]
    me.validate()
    me.update()
    return link(bpy.data.objects.new(name, me), parent)


def copy(ob, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    o = bpy.data.objects.new(ob.name, ob.data)
    o.location, o.rotation_euler = loc, rot
    o.scale = (scale,) * 3 if isinstance(scale, (int, float)) else scale
    for m in ob.modifiers:
        n = o.modifiers.new(m.name, m.type)
        for p in m.bl_rna.properties:
            if not p.is_readonly:
                try:
                    setattr(n, p.identifier, getattr(m, p.identifier))
                except (AttributeError, TypeError):
                    pass
    return link(o, parent)


_MESHES = {}


def prim(kind, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), smooth=True, **kw):
    """A unit cube, sphere, cylinder, cone or torus, sharing mesh data between copies."""
    key = (kind, mat.name, tuple(sorted(kw.items())), smooth)
    if key not in _MESHES:
        import bmesh
        bm = bmesh.new()
        if kind == 'cube':
            bmesh.ops.create_cube(bm, size=1)
            if kw.get('bevel'):
                bmesh.ops.bevel(bm, geom=bm.edges[:], offset=kw['bevel'], segments=2, affect='EDGES')
        elif kind == 'sphere':
            bmesh.ops.create_uvsphere(bm, u_segments=kw.get('seg', 32), v_segments=kw.get('seg', 32) // 2, radius=1)
        elif kind == 'ico':
            bmesh.ops.create_icosphere(bm, subdivisions=kw.get('sub', 2), radius=1)
        elif kind == 'cyl':
            bmesh.ops.create_cone(bm, cap_ends=True, segments=kw.get('seg', 24), radius1=1, radius2=kw.get('top', 1), depth=1)
        me = bpy.data.meshes.new(kind)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(mat)
        for p in me.polygons:
            p.use_smooth = smooth and (kind != 'cyl' or len(p.vertices) == 4)
        _MESHES[key] = me
    ob = bpy.data.objects.new(kind, _MESHES[key])
    ob.location, ob.rotation_euler, ob.scale = loc, rot, scale
    return link(ob, parent)


def tube(points, radius, mat, parent=None, cyclic=False, res=4, radii=None, smooth=True):
    cu = bpy.data.curves.new('tube', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth, cu.bevel_resolution = radius, res
    cu.use_fill_caps = True
    sp = cu.splines.new('NURBS' if smooth else 'POLY')
    sp.points.add(len(points) - 1)
    for i, (p, q) in enumerate(zip(sp.points, points)):
        p.co = (*q, 1)
        p.radius = radii[i] if radii else 1
    sp.use_cyclic_u = cyclic
    if smooth:
        sp.order_u = min(4, len(points))
        sp.use_endpoint_u = not cyclic
    cu.materials.append(mat)
    return link(bpy.data.objects.new('tube', cu), parent)


# --- animation -----------------------------------------------------------

def key(ob, path, frames, interp='BEZIER'):
    """Keyframe ob.path from {frame: value}."""
    for f, v in frames.items():
        setattr(ob, path, v)
        ob.keyframe_insert(path, frame=f)
    for fc in ob.animation_data.action.fcurves:
        if fc.data_path == path:
            for k in fc.keyframe_points:
                k.interpolation = interp
                if interp == 'BEZIER':
                    k.handle_left_type = k.handle_right_type = 'AUTO_CLAMPED'


def sway(ob, amount=0.05, lift=0.12, speed=1.0, phase=0.0, frames=200):
    """Bob on the swell. Sampled, so it adds to wherever the object already sits."""
    loc, rot = ob.location.copy(), ob.rotation_euler.copy()
    for f in range(-4, frames + 9, 4):
        t = f / FPS * speed + phase
        ob.location = loc + Vector((0, 0, lift * math.sin(t * 1.7)))
        ob.rotation_euler = Euler((rot.x + amount * 0.6 * math.sin(t * 1.9 + 1), rot.y + amount * math.sin(t * 1.3), rot.z))
        ob.keyframe_insert('location', frame=f)
        ob.keyframe_insert('rotation_euler', frame=f)


def drift(ob, velocity, frames=200):
    p = empty('drift', parent=ob.parent)
    ob.parent = p
    v = Vector(velocity)
    key(p, 'location', {-10: v * (-10 / FPS), frames + 10: v * ((frames + 10) / FPS)}, 'LINEAR')
    return p


def camera(path, look, lens=35, interp='BEZIER', focus=None, fstop=2.8, roll=None):
    """A camera following {frame: xyz}, aimed at {frame: xyz}."""
    cam = bpy.data.cameras.new('cam')
    ob = link(bpy.data.objects.new('cam', cam))
    cam.clip_end = 6000
    target = empty('target')
    key(ob, 'location', path, interp)
    key(target, 'location', look, interp)
    t = ob.constraints.new('TRACK_TO')
    t.target, t.track_axis, t.up_axis = target, 'TRACK_NEGATIVE_Z', 'UP_Y'
    if isinstance(lens, dict):
        key(cam, 'lens', lens, interp)
    else:
        cam.lens = lens
    if focus:
        cam.dof.use_dof = True
        cam.dof.focus_object = focus
        cam.dof.aperture_fstop = fstop
    bpy.context.scene.camera = ob
    return ob


# --- materials -----------------------------------------------------------

_MATS = {}


def nodes(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = m.node_tree
    b = next(x for x in n.nodes if x.type == 'BSDF_PRINCIPLED')
    out = next(x for x in n.nodes if x.type == 'OUTPUT_MATERIAL')
    return m, n, b, out


def mat(name, color, rough=0.5, metal=0.0, emit=0.0, coat=0.0, noise=0.0, noise_scale=3.0, sss=0.0, alpha=1.0, spec=0.5):
    if name in _MATS:
        return _MATS[name]
    m, n, b, _ = nodes(name)
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Specular IOR Level'].default_value = spec
    b.inputs['Alpha'].default_value = alpha
    if sss:
        b.inputs['Subsurface Weight'].default_value = sss
        b.inputs['Subsurface Radius'].default_value = (1, 0.6, 0.4)
        b.inputs['Subsurface Scale'].default_value = 0.2
    if emit:
        b.inputs['Emission Color'].default_value = (*color, 1)
        b.inputs['Emission Strength'].default_value = emit
    if noise:
        tc = n.nodes.new('ShaderNodeTexCoord')
        tx = n.nodes.new('ShaderNodeTexNoise')
        tx.inputs['Scale'].default_value = noise_scale
        tx.inputs['Detail'].default_value = 5
        r = n.nodes.new('ShaderNodeValToRGB')
        r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = 0.35, 0.68
        r.color_ramp.elements[0].color = (*[c * (1 - noise) for c in color], 1)
        r.color_ramp.elements[1].color = (*[min(1, c * (1 + noise)) for c in color], 1)
        n.links.new(tc.outputs['Object'], tx.inputs['Vector'])
        n.links.new(tx.outputs['Fac'], r.inputs['Fac'])
        n.links.new(r.outputs['Color'], b.inputs['Base Color'])
    _MATS[name] = m
    return m


def gold():
    return mat('gold', GOLD, rough=0.26, metal=0.82, emit=0.10)


def strakes(name, color, width=0.27):
    """Hull boards running bow to stern, each its own tint, with a dark seam."""
    if name in _MATS:
        return _MATS[name]
    m, n, b, _ = nodes(name)
    L = n.links.new
    tc, sep = n.nodes.new('ShaderNodeTexCoord'), n.nodes.new('ShaderNodeSeparateXYZ')
    L(tc.outputs['Object'], sep.inputs[0])

    def math_(op, a, v=None):
        x = n.nodes.new('ShaderNodeMath')
        x.operation = op
        L(a, x.inputs[0])
        if v is not None:
            x.inputs[1].default_value = v
        return x.outputs[0]
    row = math_('DIVIDE', sep.outputs['Z'], width)
    seam = math_('LESS_THAN', math_('FRACT', row), 0.10)
    tint = n.nodes.new('ShaderNodeTexWhiteNoise')
    tint.noise_dimensions = '1D'
    L(math_('FLOOR', row), tint.inputs['W'])
    r = n.nodes.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].color = (*[c * 0.72 for c in color], 1)
    r.color_ramp.elements[1].color = (*[min(1, c * 1.25) for c in color], 1)
    L(tint.outputs['Value'], r.inputs['Fac'])
    mx = n.nodes.new('ShaderNodeMix')
    mx.data_type = 'RGBA'
    mx.inputs[7].default_value = (*[c * 0.22 for c in color], 1)
    L(seam, mx.inputs[0])
    L(r.outputs['Color'], mx.inputs[6])
    L(mx.outputs[2], b.inputs['Base Color'])
    b.inputs['Specular IOR Level'].default_value = 0.2
    _MATS[name] = m
    return m


def planks(name, color, width=0.32, axis='X'):
    """Boards: long across one axis, with dark seams and a different tint each."""
    if name in _MATS:
        return _MATS[name]
    m, n, b, _ = nodes(name)
    tc = n.nodes.new('ShaderNodeTexCoord')
    mp = n.nodes.new('ShaderNodeMapping')
    if axis == 'X':
        mp.inputs['Rotation'].default_value = (0, 0, math.pi / 2)
    br = n.nodes.new('ShaderNodeTexBrick')
    br.inputs['Color1'].default_value = (*[c * 0.8 for c in color], 1)
    br.inputs['Color2'].default_value = (*[min(1, c * 1.25) for c in color], 1)
    br.inputs['Mortar'].default_value = (*[c * 0.18 for c in color], 1)
    br.inputs['Scale'].default_value = 1
    br.inputs['Mortar Size'].default_value = 0.014
    br.inputs['Brick Width'].default_value = width * 9
    br.inputs['Row Height'].default_value = width
    ns = n.nodes.new('ShaderNodeTexNoise')
    ns.inputs['Scale'].default_value = 2.2
    ns.inputs['Detail'].default_value = 8
    st = n.nodes.new('ShaderNodeMapping')
    st.inputs['Scale'].default_value = (9, 0.7, 9) if axis == 'X' else (0.7, 9, 9)
    mx = n.nodes.new('ShaderNodeMix')
    mx.data_type, mx.blend_type = 'RGBA', 'OVERLAY'
    mx.inputs[0].default_value = 0.55
    n.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    n.links.new(mp.outputs['Vector'], br.inputs['Vector'])
    n.links.new(tc.outputs['Object'], st.inputs['Vector'])
    n.links.new(st.outputs['Vector'], ns.inputs['Vector'])
    n.links.new(br.outputs['Color'], mx.inputs[6])
    n.links.new(ns.outputs['Fac'], mx.inputs[7])
    n.links.new(mx.outputs[2], b.inputs['Base Color'])
    bump = n.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.35
    bump.inputs['Distance'].default_value = 0.03
    n.links.new(br.outputs['Fac'], bump.inputs['Height'])
    bump.invert = True
    n.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = 0.55
    _MATS[name] = m
    return m


def picture(name, file, glow=0.35, alpha=False, back=None):
    """Artwork that keeps its own colours: part lit by the scene, part glowing."""
    if name in _MATS:
        return _MATS[name]
    m, n, b, out = nodes(name)
    im = n.nodes.new('ShaderNodeTexImage')
    im.image = bpy.data.images.load(str(file), check_existing=True)
    im.extension = 'EXTEND'
    b.inputs['Roughness'].default_value = 0.6
    b.inputs['Specular IOR Level'].default_value = 0.25
    dim = n.nodes.new('ShaderNodeVectorMath')
    dim.operation = 'SCALE'
    dim.inputs['Scale'].default_value = 1 - glow * 0.75
    n.links.new(im.outputs['Color'], dim.inputs[0])
    n.links.new(dim.outputs[0], b.inputs['Base Color'])
    n.links.new(im.outputs['Color'], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = glow
    if alpha:
        n.links.new(im.outputs['Alpha'], b.inputs['Alpha'])
    if back:
        geo = n.nodes.new('ShaderNodeNewGeometry')
        mx = n.nodes.new('ShaderNodeMixShader')
        d = n.nodes.new('ShaderNodeBsdfDiffuse')
        d.inputs['Color'].default_value = (*back, 1)
        n.links.new(geo.outputs['Backfacing'], mx.inputs[0])
        n.links.new(b.outputs[0], mx.inputs[1])
        n.links.new(d.outputs[0], mx.inputs[2])
        n.links.new(mx.outputs[0], out.inputs['Surface'])
    _MATS[name] = m
    return m


def add_haze(m, color, start, end, amount=0.85):
    """Fade a material into the horizon with distance from the camera."""
    n = m.node_tree
    out = next(x for x in n.nodes if x.type == 'OUTPUT_MATERIAL')
    src = out.inputs['Surface'].links[0].from_socket
    cam = n.nodes.new('ShaderNodeCameraData')
    mr = n.nodes.new('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value, mr.inputs['From Max'].default_value = start, end
    mr.inputs['To Max'].default_value = amount
    mr.interpolation_type = 'SMOOTHSTEP'
    em = n.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*color, 1)
    mx = n.nodes.new('ShaderNodeMixShader')
    n.links.new(cam.outputs['View Distance'], mr.inputs['Value'])
    n.links.new(mr.outputs['Result'], mx.inputs[0])
    n.links.new(src, mx.inputs[1])
    n.links.new(em.outputs[0], mx.inputs[2])
    n.links.new(mx.outputs[0], out.inputs['Surface'])
    return m


# --- sky, light and water --------------------------------------------------

def sky(stops, sun_dir=(0.4, 0.5, 0.75), sun=4.0, sun_color=(1, 0.93, 0.8), strength=1.0, angle=1.5):
    """A painted gradient sky. stops: [(height 0..1, rgb)], horizon first."""
    w = bpy.data.worlds.new('sky')
    bpy.context.scene.world = w
    w.use_nodes = True
    n = w.node_tree
    bg = next(x for x in n.nodes if x.type == 'BACKGROUND')
    tc = n.nodes.new('ShaderNodeTexCoord')
    sep = n.nodes.new('ShaderNodeSeparateXYZ')
    r = n.nodes.new('ShaderNodeValToRGB')
    e = r.color_ramp.elements
    while len(e) < len(stops):
        e.new(0.5)
    for x, (p, c) in zip(e, stops):
        x.position, x.color = p, (*c, 1)
    n.links.new(tc.outputs['Generated'], sep.inputs[0])
    n.links.new(sep.outputs['Z'], r.inputs['Fac'])
    n.links.new(r.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = strength
    l = bpy.data.lights.new('sun', 'SUN')
    l.energy, l.color, l.angle = sun, sun_color, math.radians(angle)
    ob = link(bpy.data.objects.new('sun', l))
    ob.rotation_euler = Vector(sun_dir).to_track_quat('Z', 'Y').to_euler()
    return ob


DAY = [(0.0, (0.60, 0.86, 0.95)), (0.12, (0.30, 0.66, 0.93)), (0.45, (0.07, 0.32, 0.78)), (1.0, (0.02, 0.14, 0.52))]
MORNING = [(0.0, (1.0, 0.72, 0.46)), (0.08, (0.98, 0.66, 0.52)), (0.25, (0.45, 0.55, 0.86)), (0.6, (0.10, 0.26, 0.66)), (1.0, (0.03, 0.12, 0.45))]


def area(loc, look, size, energy, color=(1, 1, 1)):
    l = bpy.data.lights.new('area', 'AREA')
    l.energy, l.color, l.size = energy, color, size
    ob = link(bpy.data.objects.new('area', l))
    ob.location = loc
    ob.rotation_euler = (Vector(loc) - Vector(look)).to_track_quat('Z', 'Y').to_euler()
    return ob


def water_material(name, shallow, deep, haze, net=0.5, haze_range=(60, 420), net_scale=0.55):
    m, n, b, out = nodes(name)
    L = n.links.new
    lw = n.nodes.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.35
    base = n.nodes.new('ShaderNodeMix')
    base.data_type = 'RGBA'
    base.inputs[6].default_value, base.inputs[7].default_value = (*shallow, 1), (*deep, 1)
    L(lw.outputs['Facing'], base.inputs[0])
    # The light net painted water has in the card art: two warped cell patterns.
    tc = n.nodes.new('ShaderNodeTexCoord')
    ns = n.nodes.new('ShaderNodeTexNoise')
    ns.inputs['Scale'].default_value = 0.35
    warp = n.nodes.new('ShaderNodeMix')
    warp.data_type, warp.blend_type = 'RGBA', 'LINEAR_LIGHT'
    warp.inputs[0].default_value = 1.0
    L(tc.outputs['Object'], ns.inputs['Vector'])
    L(tc.outputs['Object'], warp.inputs[6])
    L(ns.outputs['Color'], warp.inputs[7])
    vo = n.nodes.new('ShaderNodeTexVoronoi')
    vo.feature = 'DISTANCE_TO_EDGE'
    vo.voronoi_dimensions = '4D'
    vo.inputs['Scale'].default_value = net_scale
    L(warp.outputs[2], vo.inputs['Vector'])
    vo.inputs['W'].default_value = 0
    vo.inputs['W'].keyframe_insert('default_value', frame=0)
    vo.inputs['W'].default_value = 5
    vo.inputs['W'].keyframe_insert('default_value', frame=240)
    for k in n.animation_data.action.fcurves[-1].keyframe_points:
        k.interpolation = 'LINEAR'
    n.animation_data.action.fcurves[-1].extrapolation = 'LINEAR'
    r = n.nodes.new('ShaderNodeMapRange')
    r.inputs['From Min'].default_value, r.inputs['From Max'].default_value = 0.0, 0.075
    r.inputs['To Min'].default_value, r.inputs['To Max'].default_value = net, 0
    L(vo.outputs['Distance'], r.inputs['Value'])
    lit = n.nodes.new('ShaderNodeMix')
    lit.data_type = 'RGBA'
    lit.inputs[7].default_value = (0.55, 0.98, 0.95, 1)
    L(r.outputs['Result'], lit.inputs[0])
    L(base.outputs[2], lit.inputs[6])
    foam = n.nodes.new('ShaderNodeAttribute')
    foam.attribute_name = 'foam'
    fr = n.nodes.new('ShaderNodeMapRange')
    fr.inputs['From Min'].default_value, fr.inputs['From Max'].default_value = 0.12, 0.5
    L(foam.outputs['Fac'], fr.inputs['Value'])
    fm = n.nodes.new('ShaderNodeMix')
    fm.data_type = 'RGBA'
    fm.inputs[7].default_value = (0.95, 1, 1, 1)
    L(fr.outputs['Result'], fm.inputs[0])
    L(lit.outputs[2], fm.inputs[6])
    L(fm.outputs[2], b.inputs['Base Color'])
    L(fm.outputs[2], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = 0.18
    b.inputs['Roughness'].default_value = 0.07
    b.inputs['IOR'].default_value = 1.33
    rip = n.nodes.new('ShaderNodeTexNoise')
    rip.inputs['Scale'].default_value = 1.6
    rip.inputs['Detail'].default_value = 4
    L(tc.outputs['Object'], rip.inputs['Vector'])
    bump = n.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.22
    bump.inputs['Distance'].default_value = 0.25
    L(rip.outputs['Fac'], bump.inputs['Height'])
    L(bump.outputs['Normal'], b.inputs['Normal'])
    return add_haze(m, haze, *haze_range)


def ocean(material, wave=0.5, size=50, tiles=3, res=14, frames=200, wind=9, foam=0.0, chop=1.0, center=(0, 0)):
    me = bpy.data.meshes.new('ocean')
    me.from_pydata([(0, 0, 0), (1, 0, 0), (1, 1, 0), (0, 1, 0)], [], [(0, 1, 2, 3)])
    me.materials.append(material)
    ob = link(bpy.data.objects.new('ocean', me))
    o = ob.modifiers.new('ocean', 'OCEAN')
    o.geometry_mode = 'GENERATE'
    o.repeat_x = o.repeat_y = tiles
    o.size = 1
    o.spatial_size = size
    o.resolution = o.viewport_resolution = res
    o.wave_scale, o.wind_velocity, o.choppiness = wave, wind, chop
    o.wave_alignment = 0.2
    o.use_foam, o.foam_layer_name, o.foam_coverage = True, 'foam', foam
    o.random_seed = 4
    for f, t in ((0, 1), (240, 1 + 10 * 0.75)):
        o.time = t
        o.keyframe_insert('time', frame=f)
    fc = ob.animation_data.action.fcurves[0]
    fc.extrapolation = 'LINEAR'
    for k in fc.keyframe_points:
        k.interpolation = 'LINEAR'
    ob.location = (center[0] - size * (tiles - 1) / 2, center[1] - size * (tiles - 1) / 2, 0)
    far = 4000
    half = size * tiles / 2
    cx, cy = center
    # A flat ring carries the sea on to the horizon.
    v = [(cx - half, cy - half, 0), (cx + half, cy - half, 0), (cx + half, cy + half, 0), (cx - half, cy + half, 0),
         (-far, -far, 0), (far, -far, 0), (far, far, 0), (-far, far, 0)]
    ring = mesh('sea', v, [(4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3)], material, smooth=False)
    ring.location.z = -0.02
    return ob


def clouds(count, seed, ring=(180, 420), height=(14, 60), arc=(0, 360), size=(14, 34), color=(1, 1, 1), shade=(0.62, 0.78, 0.95)):
    """Heaped daylight clouds, lit bright on top and tinted sky blue underneath."""
    rnd = random.Random(seed)
    m, n, b, out = nodes('cloud')
    geo = n.nodes.new('ShaderNodeNewGeometry')
    sep = n.nodes.new('ShaderNodeSeparateXYZ')
    r = n.nodes.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = 0.32, 0.62
    r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (*shade, 1), (*color, 1)
    mr = n.nodes.new('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = -1
    n.links.new(geo.outputs['Normal'], sep.inputs[0])
    n.links.new(sep.outputs['Z'], mr.inputs['Value'])
    n.links.new(mr.outputs['Result'], r.inputs['Fac'])
    em = n.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = 0.92
    n.links.new(r.outputs['Color'], em.inputs['Color'])
    n.links.new(em.outputs[0], out.inputs['Surface'])
    kinds = []
    for _ in range(4):
        import bmesh
        bm = bmesh.new()
        for _ in range(26):
            x = rnd.gauss(0, 0.52)
            rad = rnd.uniform(0.18, 0.42) * max(0.35, 1 - abs(x) * 0.55)
            z = rnd.uniform(0, 0.55) * max(0, 1 - abs(x) * 0.8)
            bmesh.ops.create_icosphere(bm, subdivisions=3, radius=rad, matrix=Matrix.Translation((x, rnd.uniform(-0.2, 0.2), z)))
        for v in bm.verts:
            if v.co.z < -0.05:
                v.co.z = -0.05 + (v.co.z + 0.05) * 0.2
        me = bpy.data.meshes.new('cloud')
        bm.to_mesh(me)
        bm.free()
        me.materials.append(m)
        ob = bpy.data.objects.new('cloud', me)
        rm = ob.modifiers.new('r', 'REMESH')
        rm.mode, rm.voxel_size, rm.use_smooth_shade = 'VOXEL', 0.035, True
        sm = ob.modifiers.new('s', 'SMOOTH')
        sm.factor, sm.iterations = 0.5, 6
        bpy.context.scene.collection.objects.link(ob)
        dg = bpy.context.evaluated_depsgraph_get()
        baked = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        bpy.data.objects.remove(ob)
        kinds.append(baked)
    for _ in range(count):
        a, d = math.radians(rnd.uniform(*arc)), rnd.uniform(*ring)
        s = rnd.uniform(*size) * d / 260
        ob = link(bpy.data.objects.new('cloud', rnd.choice(kinds)))
        ob.location = (d * math.cos(a), d * math.sin(a), rnd.uniform(*height) * d / 260)
        ob.rotation_euler = (0, 0, a + math.pi / 2)
        ob.scale = (s * rnd.uniform(0.9, 1.35), s * 0.6, s * rnd.uniform(1.0, 1.5))
        ob.visible_shadow = False


def far_island(loc, scale, seed, haze=(0.50, 0.76, 0.93), amount=0.50):
    """A craggy green peak on the horizon with a strip of sand at its foot."""
    rnd = random.Random(seed)
    m = _MATS.get('far-island')
    if not m:
        m, n, b, _ = nodes('far-island')
        at = n.nodes.new('ShaderNodeAttribute')
        at.attribute_name = 'tone'
        r = n.nodes.new('ShaderNodeValToRGB')
        e = r.color_ramp.elements
        for _ in range(3):
            e.new(0.5)
        for x, (p, c) in zip(e, [(0.0, (0.90, 0.78, 0.52)), (0.10, (0.88, 0.76, 0.50)), (0.16, (0.10, 0.36, 0.06)), (0.55, (0.035, 0.20, 0.05)), (1.0, (0.30, 0.30, 0.26))]):
            x.position, x.color = p, (*c, 1)
        n.links.new(at.outputs['Fac'], r.inputs['Fac'])
        n.links.new(r.outputs['Color'], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.95
        add_haze(m, haze, 40, 420, amount)
        _MATS['far-island'] = m
    N, verts, tone = 110, [], []
    peaks = [(rnd.uniform(-0.55, 0.55), rnd.uniform(-0.2, 0.3), rnd.uniform(0.35, 1.0), rnd.uniform(0.03, 0.10)) for _ in range(6)]
    for j in range(N):
        for i in range(N):
            x, y = i / (N - 1) * 2 - 1, j / (N - 1) * 2 - 1
            h = max(p[2] * math.exp(-((x - p[0]) ** 2 + (y - p[1]) ** 2) / p[3]) for p in peaks) + 0.10
            ridge = 1 - abs(noise.fractal(Vector((x * 4.5 + seed, y * 4.5, 0)), 0.9, 2.1, 5))
            edge = max(0, 1 - (x * x + y * y)) ** 0.7
            z = h * (0.45 + 0.65 * ridge) * edge * 0.62 - 0.015
            verts.append((x, y, z))
            rock = max(0, ridge - 0.78) * 2.0 * min(1, z * 3)
            tone.append(min(1, z * 1.6 / 0.62 * 0.62 + rock + rnd.uniform(-0.03, 0.03) * min(1, z * 12)))
    faces = [(j * N + i, j * N + i + 1, (j + 1) * N + i + 1, (j + 1) * N + i) for j in range(N - 1) for i in range(N - 1)]
    ob = mesh('far-island', verts, faces, m, smooth=False)
    ob.data.attributes.new('tone', 'FLOAT', 'POINT').data.foreach_set('value', [max(0, t) for t in tone])
    ob.location, ob.scale = loc, (scale * 1.6, scale, scale)
    return ob


# --- ships -----------------------------------------------------------------

def hull_profile(u):
    """Half-width, rail height and keel depth from bow (0) to stern (1)."""
    w = 1.55 * (math.sin(math.pi * min(1, 0.06 + u * 0.80)) ** 0.62)
    if u > 0.75:
        w *= 1 - (u - 0.75) * 0.5
    h = 1.35 + 1.25 * (1 - u) ** 3 * 1.1 + 1.5 * max(0, u - 0.62) ** 1.6 * 2.4
    d = 0.9 * math.sin(math.pi * min(1, 0.12 + u * 0.8)) ** 0.5
    return w, h, d


def hull(parent, paint, band, trim):
    N, L = 40, 11.0
    # Cross-section from rail to keel: (share of half-width, height share, material)
    ring = [(1.05, 1.0), (1.04, 0.90), (1.02, 0.88), (1.0, 0.62), (0.985, 0.60), (0.93, 0.25), (0.80, 0.0), (0.45, -0.7), (0.0, -1.0)]
    band_mat = [0, 2, 1, 0, 1, 1, 2, 2]
    verts, faces, fm = [], [], []
    M = len(ring)
    for i in range(N + 1):
        u = i / N
        w, h, d = hull_profile(u)
        rake = -0.9 * (1 - u) ** 6
        for side in (1, -1):
            for a, b in ring:
                z = b * h if b >= 0 else b * d
                verts.append((side * a * w, (u - 0.5) * L + rake * max(0, z) / 2.4 + (0.55 * max(0, -b) * (1 - u) ** 3), z))
    for i in range(N):
        for s in range(2):
            for k in range(M - 1):
                a = i * 2 * M + s * M + k
                b = a + 2 * M
                faces.append((a, a + 1, b + 1, b) if s == 0 else (a, b, b + 1, a + 1))
                fm.append(band_mat[k])
    for i in (0, N):  # close bow and stern
        base = i * 2 * M
        for k in range(M - 1):
            q = (base + k, base + k + 1, base + M + k + 1, base + M + k)
            faces.append(q if i else q[::-1])
            fm.append([0, 2, 1, 0, 1, 1, 2, 2][k])
    ob = mesh('hull', verts, faces, [trim, paint, band], parent, fmat=fm)
    sol = ob.modifiers.new('s', 'SOLIDIFY')
    sol.thickness = 0.10
    # Deck
    dv, df = [], []
    for i in range(2, N):
        w, h, _ = hull_profile(i / N)
        for x in (-0.97, 0.97):
            dv.append((x * w, (i / N - 0.5) * L, h * 0.72))
    for i in range(N - 3):
        df.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
    mesh('deck', dv, df, planks('deck', (0.42, 0.22, 0.10), 0.16), parent, smooth=False)
    # Rail posts and cap
    for side in (1, -1):
        cap = []
        for i in range(1, N + 1):
            w, h, _ = hull_profile(i / N)
            y = (i / N - 0.5) * L - 0.9 * (1 - i / N) ** 6 * h / 2.4
            cap.append((side * w * 1.06, y, h + 0.24))
            if i % 2 == 0:
                prim('cyl', trim, parent, (side * w * 1.05, y, h + 0.11), scale=(0.035, 0.035, 0.26), seg=8)
        tube(cap, 0.055, trim, parent)
    return ob


def sail(parent, material, w, h, loc, belly=0.55, frame=None, rotz=0.0, taper=0.10, phase=0.0, rim=None):
    """A square-rigged sail filled from behind, artwork forward (-Y)."""
    NX, NZ = 20, 28
    e = empty('sail', loc, (0, 0, rotz), parent)

    def at(u, v):
        x = (u - 0.5) * w * (1 - taper * v)
        y = -belly * (1 - (2 * u - 1) ** 2) * math.sin(math.pi * (0.12 + 0.80 * v)) ** 0.8
        z = v * h + 0.10 * h * v * (1 - (2 * u - 1) ** 2) * 0.35 - 0.05 * h * (1 - v) ** 3 * -(1 - (2 * u - 1) ** 2)
        return (x, y, z)
    verts = [at(i / NX, j / NZ) for j in range(NZ + 1) for i in range(NX + 1)]
    uvs = [(i / NX, j / NZ) for j in range(NZ + 1) for i in range(NX + 1)]
    faces = [(j * (NX + 1) + i, j * (NX + 1) + i + 1, (j + 1) * (NX + 1) + i + 1, (j + 1) * (NX + 1) + i) for j in range(NZ) for i in range(NX)]
    ob = mesh('sail', verts, faces, material, e, uvs=uvs)
    wv = ob.modifiers.new('w', 'WAVE')
    wv.use_normal = False
    wv.height, wv.width, wv.speed, wv.narrowness = 0.045 * h / 5, 1.6, 0.07, 1.2
    wv.time_offset = -200 - phase * 20
    frame = frame or planks('spar', WOOD, 0.4)
    tube([at(i / 12, 1.0) for i in range(-1, 14)], 0.085, frame, e)
    tube([at(i / 12, 0.0) for i in range(-1, 14)], 0.075, frame, e)
    if rim:
        for u in (0.0, 1.0):
            tube([at(u, j / 16) for j in range(17)], 0.035, rim, e)
    return e


def pennant(parent, material, loc, length=1.8, h=0.5, phase=0.0):
    NX = 24
    verts, faces = [], []
    for i in range(NX + 1):
        u = i / NX
        for s in (1, -1):
            verts.append((0, 0, s * h / 2 * (1 - u * 0.85)))
    faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(NX)]
    ob = mesh('pennant', verts, faces, material, parent)
    ob.location = loc
    ob.shape_key_add(name='Basis')
    for k in range(2):  # two phases a quarter apart, mixed, make a travelling wave
        sk = ob.shape_key_add(name=f'w{k}')
        sk.slider_min = -1
        for i, v in enumerate(sk.data):
            u = (i // 2) / NX
            a = u * 8 + k * math.pi / 2
            v.co = (math.sin(a) * 0.28 * u ** 0.7 * length / 1.8, -u * length, verts[i][2] + 0.10 * u * math.cos(a))
    for k in range(2):
        sk = ob.data.shape_keys.key_blocks[f'w{k}']
        for f in range(-4, 260, 3):
            sk.value = math.sin(f / FPS * 7 + phase + k * math.pi / 2)
            sk.keyframe_insert('value', frame=f)
    return ob


def lantern(parent, loc, s=0.16):
    e = empty('lantern', loc, parent=parent)
    prim('sphere', mat('lamp', (1.0, 0.32, 0.08), rough=0.5, emit=1.6), e, scale=(s, s, s * 1.1), seg=16)
    for z in (-1, 1):
        prim('cyl', gold(), e, (0, 0, z * s * 1.05), scale=(s * 0.55, s * 0.55, s * 0.3), seg=12)
    return e


def foam_skirt(parent, length=11.0, seed=0, strength=1.0):
    """Broken white water where the hull meets the sea, trailing astern."""
    name = 'foam'
    m = bpy.data.materials.get(name)
    if not m:
        m, n, b, out = nodes(name)
        uv = n.nodes.new('ShaderNodeUVMap')
        sep = n.nodes.new('ShaderNodeSeparateXYZ')
        tc = n.nodes.new('ShaderNodeTexCoord')
        mp = n.nodes.new('ShaderNodeMapping')
        for f in (0, 240):
            mp.inputs['Location'].default_value = (0, -f / 24 * 3.0, 0)
            mp.inputs['Location'].keyframe_insert('default_value', frame=f)
        for fc in n.animation_data.action.fcurves:
            fc.extrapolation = 'LINEAR'
            for k in fc.keyframe_points:
                k.interpolation = 'LINEAR'
        ns = n.nodes.new('ShaderNodeTexNoise')
        ns.inputs['Scale'].default_value = 1.7
        ns.inputs['Detail'].default_value = 6
        ma = n.nodes.new('ShaderNodeMath')
        ma.operation = 'MULTIPLY_ADD'
        ma.inputs[1].default_value = 1.15
        ma.inputs[2].default_value = -0.62
        ad = n.nodes.new('ShaderNodeMath')
        ad.operation = 'ADD'
        mr = n.nodes.new('ShaderNodeMapRange')
        mr.inputs['From Min'].default_value, mr.inputs['From Max'].default_value = 0.42, 0.60
        n.links.new(uv.outputs['UV'], sep.inputs[0])
        n.links.new(sep.outputs['X'], ma.inputs[0])
        n.links.new(tc.outputs['Object'], mp.inputs['Vector'])
        n.links.new(mp.outputs['Vector'], ns.inputs['Vector'])
        n.links.new(ma.outputs[0], ad.inputs[0])
        n.links.new(ns.outputs['Fac'], ad.inputs[1])
        n.links.new(ad.outputs[0], mr.inputs['Value'])
        n.links.new(mr.outputs['Result'], b.inputs['Alpha'])
        b.inputs['Base Color'].default_value = (0.95, 1, 1, 1)
        b.inputs['Emission Color'].default_value = (0.9, 1, 1, 1)
        b.inputs['Emission Strength'].default_value = 0.25
        b.inputs['Roughness'].default_value = 0.8
    N = 40
    verts, uvs, faces = [], [], []
    for side in (1, -1):
        base = len(verts)
        for i in range(N + 1):
            u = i / N
            y = (u * 2.0 - 0.56) * length
            hu = min(1, max(0, u * 2.0 - 0.06))
            w = hull_profile(min(0.98, hu))[0] * 0.82 if hu < 0.98 else hull_profile(0.98)[0] * 0.8 * max(0, 1 - (hu - 0.98) * 0.4)
            if u > 0.53:
                w *= max(0.0, 1 - (u - 0.53) * 2)
            spread = 0.35 + 1.9 * u
            for k, share in enumerate((0, 0.3, 1)):
                verts.append((side * (w + spread * share), y, 0.20 - 0.12 * share))
                uvs.append(((1 - share) * (1 - u * 0.75) + 0.1, u))
        for i in range(N):
            for k in range(2):
                a = base + i * 3 + k
                faces.append((a, a + 1, a + 4, a + 3))
    ob = mesh('foam', verts, faces, m, parent, uvs=uvs)
    ob.visible_shadow = False
    return ob


def ship(art, paint, band, name='ship', loc=(0, 0, 0), heading=0.0, plain=RED, scale=1.0, foremast=True, second_art=None,
         frames=200, phase=0.0, speed=(0, 0, 0), flag=None, eyes=True):
    root = empty(name, loc, (0, 0, heading))
    root.scale = (scale,) * 3
    trim = gold()
    p = mat(f'paint-{paint}', paint, rough=0.35, coat=0.4, noise=0.12)
    bd = mat(f'paint-{band}', band, rough=0.45, coat=0.2, noise=0.10)
    if DRAWN:
        wood = strakes('hull-red', (0.42, 0.035, 0.03)) if art == 'pp-zheng-yi-sao' else strakes('hull-wood', (0.33, 0.145, 0.055))
        hull(root, wood, bd if art == 'pp-zheng-yi-sao' else p, strakes('rail-wood', (0.50, 0.25, 0.10), 0.5))
    else:
        hull(root, p, bd, trim)
    foam_skirt(root)
    spar = planks('spar', WOOD, 0.4)
    # Stern cabin with a tiled roof
    prim('cube', planks('cabin', (0.50, 0.16, 0.07), 0.2, 'Y'), root, (0, 3.75, 2.75), scale=(2.1, 1.9, 1.3), bevel=0.02)
    roof = mat('roof', (0.05, 0.27, 0.23), rough=0.3, coat=0.5)
    for i in range(5):
        prim('cube', roof if i < 4 else trim, root, (0, 3.75, 3.45 + i * 0.12), scale=(2.7 - i * 0.42, 2.4 - i * 0.18, 0.13), bevel=0.04)
    for x in (-0.55, 0.55):
        prim('cube', mat('window', (1.0, 0.72, 0.28), emit=1.2), root, (x, 2.79, 2.85), scale=(0.5, 0.04, 0.55))
        prim('cube', trim, root, (x, 2.78, 2.85), scale=(0.04, 0.06, 0.6))
    for x in (-1.25, 1.25):
        lantern(root, (x, 2.55, 3.15))
    # Main mast carries the artwork
    cloth = mat(f'cloth-{plain}', plain, rough=0.75, noise=0.12, noise_scale=1.2, spec=0.2)
    sail_mat = picture(f'sail-{art}', ASSETS / 'art' / f'{art}.png', glow=0.42, back=CREAM) if art else cloth
    prim('cyl', spar, root, (0, 0.55, 5.0), scale=(0.15, 0.15, 8.6), seg=16)
    sail(root, sail_mat, 4.5, 6.6, (0, 0.30, 2.15), belly=0.75, phase=phase, rim=trim)
    prim('sphere', trim, root, (0, 0.55, 9.35), scale=(0.2, 0.2, 0.2), seg=16)
    pennant(root, flag or cloth, (0, 0.5, 9.2), 2.6, 0.62, phase)
    # Mizzen
    prim('cyl', spar, root, (0, 4.1, 5.2), scale=(0.10, 0.10, 5.6), seg=12)
    sail(root, cloth, 2.9, 3.5, (0, 3.95, 4.2), belly=0.4, phase=phase + 1)
    pennant(root, flag or cloth, (0, 4.1, 7.9), 1.6, 0.4, phase + 1)
    if foremast:
        prim('cyl', spar, root, (0, -3.9, 3.0), (0.16, 0, 0), (0.09, 0.09, 4.4), seg=12)
        if second_art:
            m2 = picture(f'sail-{second_art}', ASSETS / 'art' / f'{second_art}.png', glow=0.42, back=CREAM)
            sail(root, m2, 2.2, 3.3, (0, -4.35, 2.2), belly=0.4, phase=phase + 2, rim=trim)
        else:
            pennant(root, flag or cloth, (0, -4.2, 5.0), 1.2, 0.34, phase + 2)
    # Bowsprit and rigging
    tube([(0, -4.6, 2.3), (0, -6.1, 3.1), (0, -7.4, 4.0)], 0.10, spar, root, radii=[1, 0.8, 0.5])
    rope = mat('rope', (0.55, 0.40, 0.22), rough=0.9)
    for s in (1, -1):
        for y in (-0.6, 0.2, 1.0):
            tube([(s * 1.55, y + 0.4, 1.7), (0, 0.55, 8.4)], 0.022, rope, root, smooth=False, res=1)
    # Shields and brass guns along the side
    iron = mat('brass', (0.80, 0.42, 0.12), rough=0.3, metal=1.0)
    for s in (1, -1):
        for y in (-2.0, -0.8, 0.4, 1.6):
            prim('cyl', iron, root, (s * 1.75, y, 1.15), (0, math.pi / 2, 0), (0.12, 0.12, 0.55), seg=14)
            prim('cube', mat('port', DARK, rough=0.8), root, (s * 1.52, y, 1.15), scale=(0.16, 0.42, 0.40), bevel=0.02)
    # Junks and old Mediterranean ships had an eye painted on the bow; northern ships did not
    for s in (1, -1) if eyes and DRAWN else ():  # flat, as paint
        e = empty('oculus', (s * 1.00, -4.55, 1.55), (0, s * 0.12, -s * 0.42), root)
        prim('sphere', trim, e, scale=(0.13, 0.40, 0.25), seg=28)
        prim('sphere', mat('pearl-white', (0.95, 0.90, 0.86), rough=0.12, coat=1), e, scale=(0.155, 0.31, 0.18), seg=28)
        prim('sphere', mat('ink', (0.01, 0.01, 0.02), rough=0.1, coat=1), e, scale=(0.19, 0.13, 0.13), seg=24)
    for s in (1, -1) if eyes and not DRAWN else ():
        prim('sphere', mat('pearl-white', (0.95, 0.90, 0.86), rough=0.12, coat=1), root, (s * 0.98, -4.55, 1.55), scale=(0.24, 0.24, 0.24), seg=20)
        prim('sphere', mat('ink', (0.01, 0.01, 0.02), rough=0.1, coat=1), root, (s * 1.12, -4.70, 1.56), scale=(0.12, 0.12, 0.12), seg=16)
    sway(root, 0.035, 0.10, 1.0, phase, frames)
    if any(speed):
        drift(root, speed, frames)
    return root


# --- pearls, treasure and cards ----------------------------------------------

PEARLS = {
    'ember': (0.95, 0.07, 0.004),
    'jade': (0.02, 0.42, 0.02),
    'mist': (0.66, 0.67, 0.74),
    'night': (0.18, 0.008, 0.46),
    'tide': (0.004, 0.09, 0.72),
}


def _mark(kind):
    """The sign inside each Pearl, as a flat outline about one unit across."""
    P = []
    if kind == 'ember':
        P = [(0, -0.5), (-0.30, -0.40), (-0.42, -0.12), (-0.33, 0.12), (-0.20, 0.26), (-0.17, 0.05), (-0.02, 0.30), (0.02, 0.58),
             (0.20, 0.34), (0.22, 0.12), (0.32, 0.24), (0.42, -0.06), (0.33, -0.36)]
    elif kind == 'jade':
        P = [(-0.05, -0.5), (0.05, -0.5), (0.055, -0.02), (0.14, 0.02), (0.34, 0.06), (0.50, 0.22), (0.54, 0.42), (0.30, 0.42), (0.10, 0.30), (0, 0.10),
             (-0.10, 0.30), (-0.30, 0.42), (-0.54, 0.42), (-0.50, 0.22), (-0.34, 0.06), (-0.14, 0.02), (-0.055, -0.02)]
    elif kind == 'night':
        a = [(0.12 + 0.5 * math.cos(t), 0.5 * math.sin(t)) for t in [math.radians(65 + i * 230 / 20) for i in range(21)]]
        c = [(0.30 + 0.43 * math.cos(t), 0.42 * math.sin(t)) for t in [math.radians(282 - i * 204 / 20) for i in range(21)]]
        P = a + c
    elif kind == 'tide':
        P = [(-0.58, -0.32), (-0.30, -0.22), (-0.14, 0.04), (0.02, 0.30), (0.26, 0.40), (0.46, 0.28), (0.52, 0.06), (0.42, 0.14), (0.28, 0.14),
             (0.18, 0.02), (0.20, -0.16), (0.36, -0.28), (0.58, -0.32), (0.30, -0.40), (-0.10, -0.42)]
    elif kind == 'mist':
        o, q = [], []
        for i in range(41):
            t = i / 40
            a = t * math.pi * 3.3 + 0.6
            r = 0.06 + 0.42 * t
            th = 0.075 * math.sin(math.pi * min(1, 0.12 + t * 0.86)) + 0.01
            o.append(((r + th) * math.cos(a), (r + th) * math.sin(a)))
            q.append(((r - th) * math.cos(a), (r - th) * math.sin(a)))
        P = o + q[::-1]
    return P


def pearl(kind, radius=0.5, loc=(0, 0, 0), parent=None, glow=1.0):
    """A glass Pearl facing -Y, with its colour and mark inside."""
    e = empty(f'pearl-{kind}', loc, parent=parent)
    c = PEARLS[kind]
    name = f'pearl-{kind}'
    if name not in _MATS:
        m, n, b, _ = nodes(name)
        lw = n.nodes.new('ShaderNodeLayerWeight')
        lw.inputs['Blend'].default_value = 0.4
        r = n.nodes.new('ShaderNodeValToRGB')
        lite = tuple(min(1, x + 0.04 * (1 - x)) for x in c)
        r.color_ramp.elements[0].color = (*lite, 1)
        r.color_ramp.elements[1].color = (*[x * 0.45 for x in c], 1) if kind != 'mist' else (0.52, 0.56, 0.72, 1)
        r.color_ramp.elements[1].position = 0.75
        n.links.new(lw.outputs['Facing'], r.inputs['Fac'])
        n.links.new(r.outputs['Color'], b.inputs['Base Color'])
        n.links.new(r.outputs['Color'], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = (0.22 if kind != 'mist' else 0.10) * glow
        b.inputs['Roughness'].default_value = 0.12
        b.inputs['Coat Weight'].default_value = 1
        b.inputs['Coat Roughness'].default_value = 0.02
        b.inputs['Coat IOR'].default_value = 1.35
        _MATS[name] = m
    prim('sphere', _MATS[name], e, scale=(radius,) * 3, seg=64)
    ink = mat('mark-dark', (0.20, 0.23, 0.36), rough=0.4) if kind == 'mist' else mat('mark', (1.0, 0.95, 0.72), rough=0.4, emit=1.1)
    # The mark hugs the front of the sphere.
    pts = _mark(kind)
    cu = bpy.data.curves.new('mark', 'CURVE')
    cu.dimensions, cu.fill_mode = '2D', 'BOTH'
    sp = cu.splines.new('POLY')
    sp.points.add(len(pts) - 1)
    for p, (x, y) in zip(sp.points, pts):
        p.co = (x, y, 0, 1)
    sp.use_cyclic_u = True
    tmp = link(bpy.data.objects.new('mark', cu))
    tr = tmp.modifiers.new('r', 'REMESH')
    tmp.modifiers.remove(tr)
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    for _ in range(3):
        bmesh.ops.subdivide_edges(bm, edges=[x for x in bm.edges if x.calc_length() > 0.09], cuts=1, use_grid_fill=False)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
    k = 1.05 * radius
    for v in bm.verts:
        x, z = v.co.x * k, v.co.y * k
        y = -math.sqrt(max(0.0, (radius * 1.004) ** 2 - x * x - z * z))
        v.co = (x, y, z)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    me.materials.clear()
    me.materials.append(ink)
    for p in me.polygons:
        p.use_smooth = True
    link(bpy.data.objects.new('mark', me), e)
    return e


def white_pearl(radius, parent=None, loc=(0, 0, 0)):
    name = 'nacre'
    if name not in _MATS:
        m, n, b, _ = nodes(name)
        lw = n.nodes.new('ShaderNodeLayerWeight')
        r = n.nodes.new('ShaderNodeValToRGB')
        r.color_ramp.elements[0].color = (0.98, 0.90, 0.86, 1)
        r.color_ramp.elements[1].color = (0.62, 0.72, 0.95, 1)
        mid = r.color_ramp.elements.new(0.45)
        mid.color = (0.98, 0.68, 0.70, 1)
        n.links.new(lw.outputs['Facing'], r.inputs['Fac'])
        n.links.new(r.outputs['Color'], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.16
        b.inputs['Coat Weight'].default_value = 1
        b.inputs['Coat Roughness'].default_value = 0.03
        b.inputs['Emission Color'].default_value = (1, 0.8, 0.75, 1)
        b.inputs['Emission Strength'].default_value = 0.12
        _MATS[name] = m
    return prim('sphere', _MATS[name], parent, loc, scale=(radius,) * 3, seg=64)


def cutlass(parent=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0, metal=None):
    """A cutlass 3 units long standing on +Z, its flat facing -Y, curving to +X."""
    e = empty('cutlass', loc, rot, parent)
    e.scale = (scale,) * 3
    blade = metal or mat('steel', (0.86, 0.90, 0.95), rough=0.16, metal=1.0)
    N = 64
    verts, faces = [], []
    for i in range(N + 1):
        t = i / N
        z = 0.55 + 2.35 * t
        cx = 0.42 * t * t
        wide = 0.17 + 0.07 * math.sin(math.pi * t * 0.9)
        back = cx - wide * 0.85
        edge = cx + wide
        if t > 0.80:
            k = (t - 0.80) / 0.20
            back = back + (edge + 0.10 - back) * k ** 1.5
            edge = edge + 0.10 * k
        mid = (back + edge) / 2 - 0.02
        th = 0.045 * (1 - 0.7 * t)
        verts += [(back, 0, z), (mid, -th, z), (edge, 0, z), (mid, th, z)]
    for i in range(N):
        a = i * 4
        for k in range(4):
            faces.append((a + k, a + (k + 1) % 4, a + 4 + (k + 1) % 4, a + 4 + k))
    faces += [(3, 2, 1, 0), (N * 4, N * 4 + 1, N * 4 + 2, N * 4 + 3)]
    b = mesh('blade', verts, faces, blade, e)
    for ed in b.data.edges:  # keep the ridge and the edge crisp, smooth along the length
        ed.use_edge_sharp = abs(ed.vertices[0] - ed.vertices[1]) == 4
    g = gold()
    prim('cube', g, e, (0.02, 0, 0.5), (0, 0.05, 0), (0.80, 0.16, 0.13), bevel=0.05)
    for x in (-0.40, 0.44):
        prim('sphere', g, e, (x, 0, 0.5), scale=(0.10, 0.10, 0.10), seg=16)
    tube([(0.42, 0, 0.5), (0.50, 0, 0.15), (0.34, 0, -0.18), (0.02, 0, -0.24)], 0.05, g, e)
    prim('cyl', mat('grip', (0.42, 0.03, 0.05), rough=0.6), e, (0, 0, 0.14), scale=(0.085, 0.085, 0.62), seg=16)
    for z in (-0.05, 0.08, 0.21, 0.34):
        prim('cyl', g, e, (0, 0, z), scale=(0.095, 0.095, 0.022), seg=16)
    prim('sphere', g, e, (0, 0, -0.24), scale=(0.13, 0.13, 0.13), seg=16)
    return e


def coin_mesh():
    return mat('coin', (1.0, 0.56, 0.08), rough=0.30, metal=0.55, emit=0.22)


def coins(parent, count, seed, spread, height, size=0.12):
    """A heap of coins, highest in the middle."""
    rnd = random.Random(seed)
    for _ in range(count):
        a, r = rnd.uniform(0, 6.283), math.sqrt(rnd.random())
        x, y = r * math.cos(a) * spread[0], r * math.sin(a) * spread[1]
        z = height * (1 - r ** 1.8) + rnd.uniform(-0.05, 0.03)
        prim('cyl', coin_mesh(), parent, (x, y, z), (rnd.gauss(0, 0.45), rnd.gauss(0, 0.45), rnd.random()), (size, size, size * 0.22), seg=20)


def chest(parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    """An iron-bound chest 2.6 wide. Returns the chest and its lid hinge."""
    e = empty('chest', loc, rot, parent)
    w, d, h = 2.6, 1.6, 1.05
    wood = planks('chest', (0.40, 0.15, 0.05), 0.26, 'Y')
    g = gold()
    prim('cube', wood, e, (0, -d / 2, h / 2), scale=(w, 0.10, h), bevel=0.01)
    prim('cube', wood, e, (0, d / 2, h / 2), scale=(w, 0.10, h), bevel=0.01)
    for x in (-w / 2, w / 2):
        prim('cube', wood, e, (x, 0, h / 2), scale=(0.10, d, h), bevel=0.01)
    prim('cube', mat('velvet', (0.30, 0.02, 0.10), rough=0.9), e, (0, 0, h * 0.35), scale=(w - 0.05, d - 0.05, h * 0.6))
    for x in (-w / 2 + 0.04, -0.62, 0.62, w / 2 - 0.04):
        prim('cube', g, e, (x, -d / 2 - 0.045, h / 2), scale=(0.17, 0.06, h + 0.03), bevel=0.02)
        for z in (0.16, h - 0.16):
            prim('sphere', g, e, (x, -d / 2 - 0.09, z), scale=(0.045, 0.045, 0.045), seg=12)
    for z in (0.06, h - 0.02):
        prim('cube', g, e, (0, -d / 2 - 0.04, z), scale=(w + 0.10, 0.06, 0.11), bevel=0.02)
        for x in (-w / 2 - 0.04, w / 2 + 0.04):
            prim('cube', g, e, (x, 0, z), scale=(0.06, d + 0.10, 0.11), bevel=0.02)
    lid = empty('lid', (0, d / 2, h + 0.02), parent=e)
    N, R = 16, d / 2
    for name, m, r0, x0, x1 in [('wood', wood, R, -w / 2, w / 2)] + [('strap', g, R + 0.05, x - 0.085, x + 0.085) for x in (-w / 2 + 0.06, -0.62, 0.62, w / 2 - 0.06)]:
        verts = [(x, -R - r0 * math.cos(math.pi * i / N), r0 * 0.80 * math.sin(math.pi * i / N)) for i in range(N + 1) for x in (x0, x1)]
        faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(N)]
        ob = mesh('lid-' + name, verts, faces, m, lid)
        ob.modifiers.new('s', 'SOLIDIFY').thickness = 0.08 if name == 'wood' else 0.05
        if name == 'wood':
            for x in (x0, x1):
                cap = [(x, -R - r0 * math.cos(math.pi * i / N), r0 * 0.80 * math.sin(math.pi * i / N)) for i in range(N + 1)]
                mesh('lid-cap', cap, [tuple(range(N + 1))], m, lid, smooth=False)
    prim('cube', g, lid, (0, -d - 0.05, -0.02), scale=(0.42, 0.10, 0.44), bevel=0.05)
    white_pearl(0.11, lid, (0, -d - 0.12, -0.02))
    return e, lid


def card(face, loc=(0, 0, 0), rot=(0, 0, 0), h=3.0, parent=None, glow=0.45):
    """A finished card, h units tall, standing upright and facing -Y."""
    e = empty(f'card-{face}', loc, rot, parent)
    w = h * 600 / 840
    q = [(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)]
    front = picture(f'face-{face}', ASSETS / 'faces' / f'{face}.png', glow=glow, alpha=True)
    ob = mesh('front', q, [(0, 1, 2, 3)], front, e, uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
    ob.location.y = -0.012 * h / 3
    bw, bh = w * 0.965, h * 0.965
    q2 = [(-bw / 2, 0, -bh / 2), (bw / 2, 0, -bh / 2), (bw / 2, 0, bh / 2), (-bw / 2, 0, bh / 2)]
    back = mesh('back', q2, [(3, 2, 1, 0)], picture('card-back', ASSETS / 'art' / 'card-back.png', glow=0.3), e, uvs=[(1, 0), (0, 0), (0, 1), (1, 1)])
    back.location.y = 0.012 * h / 3
    return e


def shell(parent=None, radius=2.6, ribs=13):
    """The scallop from the pack front, open toward -Y."""
    e = empty('shell', parent=parent)
    m, n, b, _ = nodes('shell')
    at = n.nodes.new('ShaderNodeAttribute')
    at.attribute_name = 'tone'
    r = n.nodes.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].color = (0.98, 0.78, 0.66, 1)
    r.color_ramp.elements[1].color = (0.88, 0.17, 0.17, 1)
    r.color_ramp.elements.new(0.5).color = (0.98, 0.42, 0.36, 1)
    n.links.new(at.outputs['Fac'], r.inputs['Fac'])
    n.links.new(r.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.28
    b.inputs['Coat Weight'].default_value = 0.6
    A, R = ribs * 16, 40
    verts, faces, tone = [], [], []
    span = math.radians(252)
    edge = []
    for i in range(A + 1):
        t = i / A
        a = math.pi / 2 + (t - 0.5) * span
        wave = math.cos(t * ribs * 2 * math.pi - math.pi)
        lobe = 1 + 0.055 * wave
        for j in range(R + 1):
            q = j / R
            rad = radius * q * lobe * (1 - 0.10 * abs(t - 0.5) * 2)
            y = 0.62 * (1 - (1 - q) ** 2) * -0.55 + 0.42 - 0.075 * radius / 2.6 * wave * q ** 0.7
            verts.append((rad * math.cos(a), y, rad * math.sin(a) - radius * 0.18))
            tone.append(0.45 - 0.38 * wave * min(1, q * 2) + 0.12 * math.sin(q * 26))
        edge.append(verts[-1])
    for i in range(A):
        for j in range(R):
            a = i * (R + 1) + j
            faces.append((a, a + 1, a + R + 2, a + R + 1))
    ob = mesh('shell', verts, faces, m, e)
    attr = ob.data.attributes.new('tone', 'FLOAT', 'POINT')
    attr.data.foreach_set('value', [min(1, max(0, x)) for x in tone])
    ob.modifiers.new('s', 'SOLIDIFY').thickness = 0.10
    tube([p for p in edge[::3]], 0.075, gold(), e)
    return e


def gold_text(body, size, loc, font, parent=None, extrude=0.06, align='CENTER'):
    cu = bpy.data.curves.new(body, 'FONT')
    cu.body, cu.size = body, size
    cu.font = bpy.data.fonts.load(str(font), check_existing=True)
    cu.align_x, cu.align_y = align, 'CENTER'
    cu.extrude, cu.bevel_depth, cu.bevel_resolution = extrude, size * 0.012, 3
    cu.space_character = 1.03
    ob = link(bpy.data.objects.new(body, cu), parent)
    ob.location, ob.rotation_euler = loc, (math.pi / 2, 0, 0)
    ob.data.materials.append(mat('gold-text', (1.0, 0.70, 0.24), rough=0.35, coat=0.5, emit=0.42))
    return ob


# --- islands, plants and the whale ----------------------------------------------

def palm(parent, loc, height=4.0, lean=0.25, seed=0):
    rnd = random.Random(seed)
    e = empty('palm', loc, (0, 0, rnd.uniform(0, 6.28)), parent)
    bark = mat('bark', (0.36, 0.21, 0.10), rough=0.9, noise=0.35, noise_scale=9)
    top = Vector((lean * height, 0, height))
    pts = [Vector((lean * height * (i / 8) ** 1.8, 0, height * i / 8)) for i in range(9)]
    tube(pts, 0.17, bark, e, radii=[1.35 - 0.75 * i / 8 for i in range(9)])
    for i in range(1, 16):
        t = i / 16
        prim('cyl', bark, e, (lean * height * t ** 1.8, 0, height * t), (0, lean * t, 0), (0.17 * (1.45 - 0.75 * t), 0.17 * (1.45 - 0.75 * t), 0.05), seg=14)
    leaf = mat('leaf', (0.05, 0.34, 0.06), rough=0.45, noise=0.35, noise_scale=1.5, sss=0.0)
    leaf2 = mat('leaf2', (0.18, 0.50, 0.07), rough=0.45, noise=0.3, noise_scale=1.5)
    crown = empty('crown', top, parent=e)
    for k in range(11):
        a = k / 11 * 6.283 + rnd.uniform(-0.15, 0.15)
        ln, droop = height * rnd.uniform(0.50, 0.62), rnd.uniform(0.35, 0.95)
        N = 14
        verts, faces = [], []
        for i in range(N + 1):
            t = i / N
            rr = ln * (t - 0.12 * t * t)
            z = ln * (0.42 * t - (0.42 + droop) * t * t)
            wide = 0.20 * height / 4 * math.sin(math.pi * (0.08 + 0.92 * t) ** 0.8) * (1.0 if i % 2 else 0.55) * 1.7
            verts += [(rr, 0, z + 0.02), (rr + 0.10, wide, z - wide * 0.45), (rr + 0.10, -wide, z - wide * 0.45)]
        for i in range(N):
            p = i * 3
            faces += [(p, p + 3, p + 4, p + 1), (p, p + 2, p + 5, p + 3)]
        f = mesh('frond', verts, faces, leaf if k % 3 else leaf2, crown, smooth=False)
        f.rotation_euler = (0, 0, a)
    for k in range(4):
        a = k * 1.6
        prim('sphere', mat('coconut', (0.28, 0.13, 0.05), rough=0.6), crown, (0.24 * math.cos(a), 0.24 * math.sin(a), -0.16), scale=(0.17, 0.17, 0.19), seg=16)
    for f in range(-4, 240, 8):
        crown.rotation_euler = (0.05 * math.sin(f / 24 * 2 + seed), 0.05 * math.sin(f / 24 * 1.6 + seed * 2), 0)
        crown.keyframe_insert('rotation_euler', frame=f)
    return e


def bush(parent, loc, r=0.6, seed=0):
    rnd = random.Random(seed)
    m = mat('bush', (0.08, 0.36, 0.07), rough=0.7, noise=0.4, noise_scale=4)
    for _ in range(9):
        s = r * rnd.uniform(0.35, 0.65)
        prim('ico', m, parent, (loc[0] + rnd.gauss(0, r * 0.45), loc[1] + rnd.gauss(0, r * 0.35), loc[2] + rnd.uniform(0.1, 0.5) * r), scale=(s, s, s * 0.85), sub=3)
    pink = mat('blossom', (0.95, 0.16, 0.28), rough=0.6)
    for _ in range(6):
        prim('ico', pink, parent, (loc[0] + rnd.gauss(0, r * 0.5), loc[1] - r * rnd.uniform(0.3, 0.6), loc[2] + rnd.uniform(0.3, 0.8) * r), scale=(0.07, 0.07, 0.07), sub=2)


WHALE_L = 30.0


def whale_ring(u):
    """Half-width, top and belly height of the whale, nose (0) to tail stock (1)."""
    w = 4.9 * math.sin(math.pi * min(1, (u * 0.62 + 0.0) + 0.0) ** 0.62) ** 0.72 if u > 0 else 0
    if u > 0.45:
        w *= 1 - 0.86 * ((u - 0.45) / 0.55) ** 1.35
    top = 3.5 * math.sin(math.pi * min(1, u * 0.60) ** 0.60) ** 0.62 if u > 0 else 0
    if u > 0.5:
        top *= 1 - 0.80 * ((u - 0.5) / 0.5) ** 1.5
    belly = 3.6 * math.sin(math.pi * min(1, u * 0.66) ** 0.55) ** 0.7 if u > 0 else 0
    if u > 0.42:
        belly *= 1 - 0.88 * ((u - 0.42) / 0.58) ** 1.0
    return max(0.02, w), max(0.02, top), max(0.02, belly)


def whale(parent=None):
    """A blue whale 30 long, nose at -Y, her waterline at z = 0."""
    e = empty('whale', parent=parent)
    m, n, b, _ = nodes('whale')
    at = n.nodes.new('ShaderNodeAttribute')
    at.attribute_name = 'belly'
    tc = n.nodes.new('ShaderNodeTexCoord')
    ns = n.nodes.new('ShaderNodeTexNoise')
    ns.inputs['Scale'].default_value = 0.9
    ns.inputs['Detail'].default_value = 3
    n.links.new(tc.outputs['Object'], ns.inputs['Vector'])
    blue = n.nodes.new('ShaderNodeValToRGB')
    blue.color_ramp.elements[0].position, blue.color_ramp.elements[1].position = (0.565, 0.58) if DRAWN else (0.40, 0.66)
    blue.color_ramp.elements[0].color = (0.035, 0.115, 0.30, 1)
    blue.color_ramp.elements[1].color = (0.12, 0.29, 0.52, 1)
    n.links.new(ns.outputs['Fac'], blue.inputs['Fac'])
    mx = n.nodes.new('ShaderNodeMix')
    mx.data_type = 'RGBA'
    mx.inputs[7].default_value = (0.80, 0.86, 0.90, 1)
    r = n.nodes.new('ShaderNodeMapRange')
    r.inputs['From Min'].default_value, r.inputs['From Max'].default_value = (0.49, 0.51) if DRAWN else (0.42, 0.58)
    n.links.new(at.outputs['Fac'], r.inputs['Value'])
    n.links.new(r.outputs['Result'], mx.inputs[0])
    n.links.new(blue.outputs['Color'], mx.inputs[6])
    n.links.new(mx.outputs[2], b.inputs['Base Color'])
    if DRAWN:  # throat pleats as pen lines
        gr = n.nodes.new('ShaderNodeAttribute')
        gr.attribute_name = 'pleat'
        cut = n.nodes.new('ShaderNodeMapRange')
        cut.inputs['From Min'].default_value, cut.inputs['From Max'].default_value = 0.70, 0.80
        n.links.new(gr.outputs['Fac'], cut.inputs['Value'])
        pen = n.nodes.new('ShaderNodeMix')
        pen.data_type = 'RGBA'
        pen.inputs[7].default_value = (0.10, 0.17, 0.32, 1)
        n.links.new(cut.outputs['Result'], pen.inputs[0])
        n.links.new(mx.outputs[2], pen.inputs[6])
        n.links.new(pen.outputs[2], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.22
    b.inputs['Coat Weight'].default_value = 0.5
    N, A = (240, 384) if DRAWN else (90, 96)
    verts, faces, tone, pleat = [], [], [], []
    for i in range(N + 1):
        u = (i / N) ** 1.35
        w, t, d = whale_ring(u)
        y = (u - 0.5) * WHALE_L
        for k in range(A):
            a = k / A * 2 * math.pi
            x, z = math.sin(a), math.cos(a)
            zz = z * (t if z > 0 else d)
            groove = 0.0
            under = max(0, -z)
            if u < 0.55 and z < 0.08:
                groove = 0.055 * (0.5 + 0.5 * math.cos(a * 34)) * min(1, u * 9) * min(1, (0.55 - u) * 7)
            verts.append((x * (w - groove), y, zz * (1 - groove / 4)))
            below = max(0, 0.22 * math.sin(min(1, u / 0.30) * math.pi) - max(0, u - 0.30) * 1.25 - 0.14 - z) * 20  # start under the smile
            pleat.append((0.5 + 0.5 * math.cos(a * 56)) * min(1, below) * min(1, u * 30) * min(1, max(0, 0.52 - u) * 12))
            # The jaw line climbs from the nose to the eye and drops behind the flipper.
            line = -0.02 + 0.22 * math.sin(min(1, u / 0.30) * math.pi) - max(0, u - 0.30) * 1.25
            tone.append(0.5 + (line - z) * 1.8 - groove * 3.2)
    for i in range(N):
        for k in range(A):
            a, c = i * A + k, i * A + (k + 1) % A
            faces.append((a, c, c + A, a + A))
    faces.append(tuple(range(A))[::-1])
    ob = mesh('whale', verts, faces, m, e)
    attr = ob.data.attributes.new('belly', 'FLOAT', 'POINT')
    attr.data.foreach_set('value', [min(1, max(0, x)) for x in tone])
    ob.data.attributes.new('pleat', 'FLOAT', 'POINT').data.foreach_set('value', pleat)
    # Her eyes are drawn, and laid on her skin: one pair shut, one pair open
    lids = []
    u = 0.232
    _, t, _ = whale_ring(u)
    for s in (1, -1):
        pair = []
        for name in ('whale-eye', 'whale-eye-shut'):
            m2 = bpy.data.materials.new(name)
            m2.use_nodes = True
            n2 = m2.node_tree
            n2.nodes.clear()
            tx = n2.nodes.new('ShaderNodeTexImage')
            tx.image = bpy.data.images.load(str(ASSETS / f'{name}.png'), check_existing=True)
            tx.extension = 'CLIP'
            em, tr, mx, out = (n2.nodes.new(x) for x in ('ShaderNodeEmission', 'ShaderNodeBsdfTransparent', 'ShaderNodeMixShader', 'ShaderNodeOutputMaterial'))
            n2.links.new(tx.outputs['Color'], em.inputs['Color'])
            n2.links.new(tx.outputs['Alpha'], mx.inputs[0])
            n2.links.new(tr.outputs[0], mx.inputs[1])
            n2.links.new(em.outputs[0], mx.inputs[2])
            n2.links.new(mx.outputs[0], out.inputs['Surface'])
            K = 24
            W2, H2 = 3.1, 1.9
            gv = [(0, (i / K - 0.5) * W2, (j / K - 0.5) * H2) for j in range(K + 1) for i in range(K + 1)]
            gf = [(j * (K + 1) + i, j * (K + 1) + i + 1, (j + 1) * (K + 1) + i + 1, (j + 1) * (K + 1) + i) for j in range(K) for i in range(K)]
            patch = mesh(name, gv, gf, m2, e, uvs=[(i / K, j / K) for j in range(K + 1) for i in range(K + 1)])
            patch.location = (s * 9, (u - 0.5) * WHALE_L, t * 0.40)
            patch.visible_shadow = False
            sw = patch.modifiers.new('skin', 'SHRINKWRAP')
            sw.target, sw.wrap_method, sw.offset = ob, 'PROJECT', 0.05
            sw.use_project_x = sw.use_negative_direction = sw.use_positive_direction = True
            pair.append(patch)
        lids.append(pair)
    # Smile
    ink = mat('smile', (0.02, 0.06, 0.16), rough=0.5)
    half = []
    for i in range(-3, 14):
        q = 0.012 + 0.170 * i / 13 if i >= 0 else (0.0004, 0.003, 0.007)[i + 3]
        w, t, d = whale_ring(q)
        rise = max(0, i) / 13
        zf = -0.02 + 0.22 * math.sin(min(1, q / 0.30) * math.pi) - 0.10 + 0.20 * rise ** 5
        half.append((w * math.sqrt(max(0, 1 - zf * zf)), (q - 0.5) * WHALE_L, zf * (t if zf > 0 else d)))
    pts = [(-x, y, z) for x, y, z in half[::-1]] + half
    end = [min(1, 0.25 + i / 4) for i in range(len(half))]
    tube(pts, 0.045, ink, e, radii=end + end[::-1])
    # Flippers and flukes
    body = mat('fin', (0.05, 0.15, 0.36), rough=0.25, coat=0.4, noise=0.3, noise_scale=0.9)
    fins = []
    for s in (1, -1):
        N2 = 16
        fv, ff = [], []
        for i in range(N2 + 1):
            t = i / N2
            c = 1.5 * math.sin(math.pi * (0.22 + 0.76 * t)) ** 0.6
            for yy, zz in ((-0.5, 0), (0, 0.16), (0.5, 0), (0, -0.16)):
                fv.append((s * t * 6.2, yy * c * 1.6 + 1.9 * t * t, zz * c))
        for i in range(N2):
            for k in range(4):
                a = i * 4
                q = (a + k, a + (k + 1) % 4, a + 4 + (k + 1) % 4, a + 4 + k)
                ff.append(q if s < 0 else q[::-1])
        ob = mesh('flipper', fv, ff, body, e)
        ob.modifiers.new('s', 'SUBSURF').render_levels = 2
        ob.location = (s * 4.2, (0.36 - 0.5) * WHALE_L, -1.2)
        fins.append(ob)
    tail = empty('tail', (0, 0.47 * WHALE_L, 0.1), parent=e)
    for s in (1, -1):
        fv, ff = [], []
        for i in range(17):
            t = i / 16
            c = 2.6 * (1 - t) ** 0.7 + 0.10
            for yy, zz in ((-0.35, 0), (0.15, 0.13), (0.65, 0), (0.15, -0.13)):
                fv.append((s * t * 5.0, yy * c + 2.7 * t ** 1.4, zz * c * 0.8 + 0.9 * t * t))
        for i in range(16):
            for k in range(4):
                a = i * 4
                q = (a + k, a + (k + 1) % 4, a + 4 + (k + 1) % 4, a + 4 + k)
                ff.append(q if s < 0 else q[::-1])
        ob = mesh('fluke', fv, ff, body, tail)
        ob.modifiers.new('s', 'SUBSURF').render_levels = 2
    # Barnacles on the chin and brow
    rnd = random.Random(5)
    shellm = mat('barnacle', (0.78, 0.72, 0.60), rough=0.8, noise=0.3, noise_scale=8)
    for _ in range(30):
        u = rnd.choice([rnd.uniform(0.004, 0.05), rnd.uniform(0.02, 0.16)])
        a = rnd.choice([1, -1]) * rnd.uniform(0.35, 1.25)
        w, t, _ = whale_ring(u)
        p = Vector((math.sin(a) * w, (u - 0.5) * WHALE_L, math.cos(a) * t))
        s = rnd.uniform(0.09, 0.19)
        nrm = Vector((math.sin(a) * t, -max(0.2, 1.8 - u * 11), math.cos(a) * w)).normalized()
        ob = prim('cyl', shellm, e, p + nrm * s * 0.25, scale=(s, s, s * 0.9), seg=9, top=0.55)
        ob.rotation_euler = nrm.to_track_quat('Z', 'Y').to_euler()
    return e, lids, fins, tail


def beach(parent, length=11.0, width=8.4, base_y=1.6):
    """Sand laid over the whale's back. Returns a function giving its height."""
    def height(x, y):
        w, t, _ = whale_ring(y / WHALE_L + 0.5)
        q = min(0.97, abs(x) / w)
        rr = (x / (width / 2)) ** 2 + ((y - base_y) / (length / 2)) ** 2
        return t * math.sqrt(1 - q * q) + 1.45 * max(0, 1 - rr ** 1.1) - 0.14

    A, R = 120, 44
    verts, faces = [], []
    rnd = random.Random(1)
    for j in range(R + 1):
        for i in range(A):
            a = i / A * 2 * math.pi
            q = j / R * (1 + 0.035 * math.sin(a * 5) + 0.025 * math.sin(a * 9 + 1))
            x, y = q * width / 2 * math.cos(a), base_y + q * length / 2 * math.sin(a)
            verts.append((x, y, height(x, y) + rnd.uniform(-0.007, 0.007)))
    for j in range(R):
        for i in range(A):
            c = (i + 1) % A
            faces.append((j * A + i, (j + 1) * A + i, (j + 1) * A + c, j * A + c))
    mesh('sand', verts, faces, mat('sand', (0.93, 0.76, 0.50), rough=0.95, noise=0.08, noise_scale=6), parent)
    return height


# --- under the sea ----------------------------------------------------------------

def coral(parent, loc, color, scale=1.0, seed=0):
    rnd = random.Random(seed)
    m = mat(f'coral-{color}', color, rough=0.5, noise=0.2, noise_scale=5, coat=0.3, emit=0.06)
    e = empty('coral', loc, (0, 0, rnd.uniform(0, 6.28)), parent)
    e.scale = (scale,) * 3

    def grow(p, d, ln, r, depth):
        mid = p + d * ln * 0.5 + Vector((rnd.gauss(0, 0.08), rnd.gauss(0, 0.05), 0)) * ln
        q = p + d * ln
        tube([p, mid, q], r, m, e, radii=[1, 0.88, 0.74], res=3)
        if depth == 0:
            prim('sphere', m, e, q, scale=(r * 0.9,) * 3, seg=12)
            return
        prim('sphere', m, e, q, scale=(r * 0.76,) * 3, seg=12)
        for k in range(rnd.choice([2, 2, 3])):
            nd = (d + Vector((rnd.uniform(-0.9, 0.9), rnd.uniform(-0.5, 0.5), rnd.uniform(-0.1, 0.5)))).normalized()
            grow(q, nd, ln * rnd.uniform(0.62, 0.85), r * 0.74, depth - 1)
    for _ in range(3):
        grow(Vector((rnd.gauss(0, 0.2), rnd.gauss(0, 0.2), 0)), Vector((rnd.gauss(0, 0.45), rnd.gauss(0, 0.3), 1)).normalized(), 0.8, 0.13, 3)
    return e


def pagoda(parent, loc, scale=1.0, tiers=3, haze=None):
    """A palace hall: red columns under stacked, upturned golden roofs."""
    e = empty('pagoda', loc, parent=parent)
    e.scale = (scale,) * 3
    red = mat('lacquer', (0.72, 0.05, 0.04), rough=0.3, coat=0.6)
    tile = mat('tile', (1.0, 0.50, 0.08), rough=0.3, metal=0.55, coat=0.3)
    wall = mat('wall', (0.95, 0.80, 0.62), rough=0.7, emit=0.10)
    lit = mat('window', (1.0, 0.72, 0.28), emit=1.2)
    prim('cube', mat('stone', (0.86, 0.86, 0.90), rough=0.6), e, (0, 0, 0.2), scale=(6.4, 4.6, 0.4), bevel=0.02)
    z, w, d = 0.4, 5.0, 3.4
    for t in range(tiers):
        h = 1.7 - 0.3 * t
        prim('cube', wall, e, (0, 0, z + h / 2), scale=(w * 0.80, d * 0.78, h))
        for i in range(6):
            x = (i / 5 - 0.5) * w * 0.94
            for y in (-d / 2 * 0.94, d / 2 * 0.94):
                prim('cyl', red, e, (x, y, z + h / 2), scale=(0.12, 0.12, h), seg=14)
        for i in range(5):
            prim('cube', lit, e, ((i - 2) * w * 0.17, -d * 0.395, z + h * 0.5), scale=(w * 0.10, 0.05, h * 0.55))
        z += h
        NX, NY = 24, 24
        rw, rd, rh = w * 0.74, d * 0.80, 0.95 - 0.08 * t
        verts, faces = [], []
        for j in range(NY + 1):
            for i in range(NX + 1):
                a, b = i / NX * 2 - 1, j / NY * 2 - 1
                m = max(abs(a), abs(b))
                corner = (abs(a) * abs(b)) ** 3
                verts.append((a * rw, b * rd, z + rh * (1 - m) ** 1.5 + 0.42 * corner * m + 0.02))
        faces = [(j * (NX + 1) + i, j * (NX + 1) + i + 1, (j + 1) * (NX + 1) + i + 1, (j + 1) * (NX + 1) + i) for j in range(NY) for i in range(NX)]
        ob = mesh('roof', verts, faces, tile, e)
        ob.modifiers.new('s', 'SOLIDIFY').thickness = 0.12
        eave = []
        for i in range(25):
            a = i / 24 * 2 - 1
            eave.append((a * rw, -rd, z + 0.42 * abs(a) ** 3 - 0.02))
        tube(eave, 0.06, red, e)
        z += rh * 0.45
        w, d = w * 0.68, d * 0.68
    prim('sphere', gold(), e, (0, 0, z + 0.55), scale=(0.2, 0.2, 0.32), seg=16)
    return e


def fish(parent, color, s=0.3):
    e = empty('fish', parent=parent)
    m = mat(f'fish-{color}', color, rough=0.35, coat=0.4, emit=0.12)
    prim('sphere', m, e, scale=(s * 0.28, s, s * 0.48), seg=20)
    mesh('tail', [(0, s * 0.8, 0), (0, s * 1.55, s * 0.5), (0, s * 1.35, 0), (0, s * 1.55, -s * 0.5)], [(0, 1, 2), (0, 2, 3)], m, e, smooth=False)
    prim('sphere', mat('ink', (0.01, 0.01, 0.02), rough=0.1, coat=1), e, (0, -s * 0.6, s * 0.10), scale=(s * 0.23, s * 0.09, s * 0.09), seg=12)
    return e


def light_shaft(loc, rot, length, width, strength=0.35, color=(0.75, 1.0, 0.95)):
    m = bpy.data.materials.get('shaft')
    if not m:
        m, n, b, out = nodes('shaft')
        uv = n.nodes.new('ShaderNodeUVMap')
        sep = n.nodes.new('ShaderNodeSeparateXYZ')
        n.links.new(uv.outputs['UV'], sep.inputs[0])

        def math_(op, a, c):
            x = n.nodes.new('ShaderNodeMath')
            x.operation = op
            for i, v in enumerate((a, c)):
                if isinstance(v, (int, float)):
                    x.inputs[i].default_value = v
                else:
                    n.links.new(v, x.inputs[i])
            return x.outputs[0]
        side = math_('SINE', math_('MULTIPLY', sep.outputs['X'], math.pi), 0)
        fall = math_('POWER', sep.outputs['Y'], 1.4)
        f = math_('MULTIPLY', math_('MULTIPLY', math_('POWER', side, 2.0), fall), strength)
        em = n.nodes.new('ShaderNodeEmission')
        em.inputs['Color'].default_value = (*color, 1)
        n.links.new(f, em.inputs['Strength'])
        tr = n.nodes.new('ShaderNodeBsdfTransparent')
        ad = n.nodes.new('ShaderNodeAddShader')
        n.links.new(em.outputs[0], ad.inputs[0])
        n.links.new(tr.outputs[0], ad.inputs[1])
        n.links.new(ad.outputs[0], out.inputs['Surface'])
    v = [(-width * 1.6, 0, -length), (width * 1.6, 0, -length), (width / 2, 0, 0), (-width / 2, 0, 0)]
    ob = mesh('shaft', v, [(0, 1, 2, 3)], m, smooth=False, uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
    ob.location, ob.rotation_euler = loc, rot
    ob.visible_shadow = ob.visible_glossy = ob.visible_diffuse = False
    return ob
