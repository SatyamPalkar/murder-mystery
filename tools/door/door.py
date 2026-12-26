"""Draws the study door of the opening: the wall and its casing with a hole where the door goes, and the door by itself, so that the
page can swing it. Run with Blender's Python: python tools/door/door.py OUT_DIR [samples]. Then see design/art.md for the last step."""
import math, sys
import bpy

OUT, SAMPLES = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 96
W, H, TALL = 1.02, 2.16, 2.7                 # the doorway, and how much of the wall is seen, in metres
SIZE = (2250, 1500)                          # the wall picture; the door is cut from the same view
D = bpy.data


def oak(name, dark, light, grain=7.0, upright=True, rough=.42):
    m = D.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    out = n['Principled BSDF']; out.inputs['Roughness'].default_value = rough
    where = n.new('ShaderNodeTexCoord'); place = n.new('ShaderNodeMapping')
    place.inputs['Scale'].default_value = (grain, grain, .55) if upright else (.55, grain, grain)
    each = n.new('ShaderNodeObjectInfo'); shift = n.new('ShaderNodeVectorMath'); shift.operation = 'ADD'
    many = n.new('ShaderNodeVectorMath'); many.operation = 'SCALE'; many.inputs['Scale'].default_value = 31
    l.new(each.outputs['Random'], many.inputs[0]); l.new(where.outputs['Object'], place.inputs[0])
    l.new(place.outputs[0], shift.inputs[0]); l.new(many.outputs[0], shift.inputs[1])
    broad = n.new('ShaderNodeTexNoise'); broad.inputs['Scale'].default_value = 1.6; broad.inputs['Detail'].default_value = 8; broad.inputs['Distortion'].default_value = 1.4
    fine = n.new('ShaderNodeTexNoise'); fine.inputs['Scale'].default_value = 14; fine.inputs['Detail'].default_value = 5
    for t in (broad, fine): l.new(shift.outputs[0], t.inputs['Vector'])
    mix = n.new('ShaderNodeMath'); mix.operation = 'MULTIPLY_ADD'; mix.inputs[1].default_value = .35
    l.new(fine.outputs['Fac'], mix.inputs[0]); l.new(broad.outputs['Fac'], mix.inputs[2])
    ramp = n.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = .52, .86
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (*dark, 1), (*light, 1)
    l.new(mix.outputs[0], ramp.inputs[0]); l.new(ramp.outputs[0], out.inputs['Base Color'])
    bump = n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = .22; bump.inputs['Distance'].default_value = .004
    l.new(mix.outputs[0], bump.inputs['Height']); l.new(bump.outputs[0], out.inputs['Normal'])
    return m


def metal(name, colour, rough):
    m = D.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*colour, 1); b.inputs['Metallic'].default_value = 1; b.inputs['Roughness'].default_value = rough
    return m


def box(x0, x1, z0, z1, y0, y1, material, group, bevel=.006):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); o = bpy.context.object
    o.scale = (x1 - x0, y1 - y0, z1 - z0); bpy.ops.object.transform_apply(location=False, scale=True)
    if bevel: b = o.modifiers.new('bevel', 'BEVEL'); b.width, b.segments = bevel, 3
    o.data.materials.append(material); bpy.ops.object.shade_smooth(); w = o.modifiers.new('weighted', 'WEIGHTED_NORMAL'); w.keep_sharp = True
    group.append(o); return o


def panel(x0, x1, z0, z1, y, upright, flat, group):
    """A raised panel in a moulded frame. y: the face of the wood round it, towards the viewer is less."""
    box(x0, x1, z0, z1, y + .03, y + .05, upright, group, 0)
    m = .022
    for a in ((x0, x0 + m, z0, z1, upright), (x1 - m, x1, z0, z1, upright), (x0, x1, z0, z0 + m, flat), (x0, x1, z1 - m, z1, flat)): box(*a[:4], y - .004, y + .035, a[4], group, .009)
    box(x0 + .05, x1 - .05, z0 + .05, z1 - .05, y + .008, y + .035, upright, group, .02)


bpy.ops.wm.read_factory_settings(use_empty=True)
wall_v, wall_h = oak('wall v', (.018, .009, .005), (.085, .040, .018)), oak('wall h', (.018, .009, .005), (.085, .040, .018), upright=False)
door_v, door_h = oak('door v', (.030, .013, .006), (.150, .066, .026)), oak('door h', (.030, .013, .006), (.150, .066, .026), upright=False)
brass, iron, black = metal('brass', (.62, .40, .15), .28), metal('iron', (.10, .10, .11), .45), D.materials.new('hole')
black.use_nodes = True; black.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.002, .002, .002, 1)

wall, leaf = [], []
half = W / 2
# the wall: panelling, a rail, a casing round the doorway with a cornice over it
for side in (-1, 1):
    xs = [half + .19, half + .80, half + 1.41, half + 2.02]
    for a in xs: box(side * a - .05, side * a + .05, 0, TALL + .4, 0, .05, wall_v, wall)
    for a, b in zip(xs, xs[1:]):
        x0, x1 = sorted((side * a, side * b))
        for z0, z1 in ((.22, .92), (1.06, 2.40)): panel(x0 + .05, x1 - .05, z0, z1, 0, wall_v, wall_h, wall)
        for z0, z1 in ((0, .22), (.92, 1.06), (2.40, 2.56), (2.56, 3.1)): box(x0 + .05, x1 - .05, z0, z1, 0, .05, wall_h, wall)
        box(x0, x1, .96, 1.02, -.035, .02, wall_h, wall, .012); box(x0, x1, 0, .16, -.03, .02, wall_h, wall, .012)
    x0, x1 = sorted((side * half, side * (half + .16)))
    box(x0, x1, 0, H + .02, -.06, .22, wall_v, wall, .012); m0, m1 = sorted((side * (half + .035), side * (half + .075))); box(m0, m1, 0, H, -.078, 0, wall_v, wall, .012)
box(-half - .16, half + .16, H, H + .17, -.06, .22, wall_h, wall, .012); box(-half - .22, half + .22, H + .17, H + .23, -.12, .1, wall_h, wall, .02); box(-half - .25, half + .25, H + .23, H + .27, -.15, .1, wall_h, wall, .012)
box(-half - .2, half + .2, H + .27, 3.1, 0, .05, wall_h, wall)

# the door: stiles, rails and six panels
x, s = half - .006, .125
for x0, x1 in ((-x, -x + s), (x - s, x), (-.055, .055)): box(x0, x1, .008, H - .008, .06, .11, door_v, leaf, .004)
rows = ((.24, .86), (1.06, 1.60), (1.72, 2.04))
for z0, z1 in ((.008, .24), (.86, 1.06), (1.60, 1.72), (2.04, H - .008)):
    for x0, x1 in ((-x + s, -.055), (.055, x - s)): box(x0, x1, z0, z1, .06, .11, door_h, leaf, .004)
for z0, z1 in rows:
    for x0, x1 in ((-x + s, -.055), (.055, x - s)): panel(x0, x1, z0, z1, .06, door_v, door_h, leaf)
# lock, handle and hinges
box(x - .098, x - .032, .86, 1.12, .048, .062, brass, leaf, .006)
bpy.ops.mesh.primitive_uv_sphere_add(radius=.034, location=(x - .065, .0, 1.03)); o = bpy.context.object; o.scale = (1, .8, 1); o.data.materials.append(brass); bpy.ops.object.shade_smooth(); leaf.append(o)
bpy.ops.mesh.primitive_cylinder_add(radius=.012, depth=.06, location=(x - .065, .03, 1.03), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(brass); leaf.append(bpy.context.object)
bpy.ops.mesh.primitive_cylinder_add(radius=.008, depth=.004, location=(x - .065, .047, .925), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(black); leaf.append(bpy.context.object)
for z in (.34, 1.08, 1.86): box(-x - .004, -x + .03, z - .06, z + .06, .05, .064, iron, leaf, .004)
# where the bullet came out: a small dark hole, and the wood burst towards the viewer round it
hx, hz = -.26, 1.34
bpy.ops.mesh.primitive_cylinder_add(radius=.0085, depth=.01, location=(hx, .062, hz), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(black); leaf.append(bpy.context.object)
pale = oak('split', (.22, .12, .055), (.50, .31, .15))
for i in range(17):
    a = i / 17 * math.tau + (i % 3) * .13; long = (.018 + .02 * ((i * 7) % 5) / 5) * (1 + .9 * abs(math.sin(a)))
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=.0042, depth=long, location=(hx + math.cos(a) * (.008 + long / 2), .058 - (i % 4) * .002, hz + math.sin(a) * (.008 + long / 2)), rotation=(0, math.pi / 2 - a, 0)); o = bpy.context.object
    o.data.materials.append(pale); leaf.append(o)

floor = box(-4, 4, -.02, 0, -4, .25, oak('floor', (.02, .01, .006), (.07, .035, .017), upright=False, rough=.3), wall, 0)


def light(kind, at, power, colour, size=.1, aim=None):
    d = D.lights.new('l', kind); d.energy, d.color = power, colour
    if kind == 'AREA': d.size = size
    else: d.shadow_soft_size = size
    o = D.objects.new('l', d); o.location = at; bpy.context.collection.objects.link(o)
    if aim: o.rotation_euler = [(aim[i] - at[i]) for i in range(3)] and (__import__('mathutils').Vector([aim[i] - at[i] for i in range(3)])).to_track_quat('-Z', 'Y').to_euler()


light('POINT', (-1.15, -.55, 2.05), 26, (1, .56, .24), .05); light('POINT', (1.2, -.6, 2.0), 20, (1, .56, .24), .05)
light('AREA', (.3, -2.4, 1.2), 14, (1, .72, .42), .5, (0, 0, 1.0)); light('AREA', (0, -3.5, 3.2), 9, (.45, .6, 1), 2.5, (0, 0, 1.4))
world = D.worlds.new('w'); bpy.context.scene.world = world; world.use_nodes = True; world.node_tree.nodes['Background'].inputs[0].default_value = (.01, .013, .02, 1)

scene = bpy.context.scene; cam = D.cameras.new('c'); eye = D.objects.new('c', cam); bpy.context.collection.objects.link(eye); scene.camera = eye
eye.location, eye.rotation_euler = (0, -5.2, 1.2), (math.pi / 2, 0, 0); cam.sensor_fit = 'VERTICAL'; cam.angle = 2 * math.atan(TALL / 2 / 5.2)
scene.render.engine = 'CYCLES'; scene.cycles.samples = SAMPLES; scene.cycles.use_denoising = True; scene.render.film_transparent = True
scene.render.resolution_x, scene.render.resolution_y = SIZE; scene.view_settings.view_transform = 'AgX'; scene.view_settings.look = 'AgX - Medium High Contrast'; scene.view_settings.exposure = .35
scene.render.image_settings.file_format = 'PNG'; scene.render.image_settings.color_mode = 'RGBA'

for name, shown, unseen in (('frame', wall, leaf), ('leaf', leaf, wall)):
    # What is not in the picture still throws its shadow and its light on what is.
    for o in shown: o.visible_camera = True
    for o in unseen: o.visible_camera = False
    scene.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True)
