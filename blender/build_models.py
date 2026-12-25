"""Models the small metal, ribbon and plant pieces for the 3D studio and writes public/models/props.glb.
Run:  python blender/build_models.py   (needs `pip install bpy`)
One unit is 10 cm. Every object's origin is where it hangs or rests."""
import bpy, math, sys, os
from mathutils import Vector
out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'public/models/props.glb')
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
C = bpy.context.collection
mats = {}
def mat(n, rgb=(.8, .8, .8), metal=0, rough=.5):
    if n not in mats:
        m = bpy.data.materials.new(n); m.use_nodes = True
        b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
        b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
        mats[n] = m
    return mats[n]
def finish(o, m, smooth=True, angle=40):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    if o.type != 'MESH' or o.modifiers: bpy.ops.object.convert(target='MESH')
    o = bpy.context.object
    o.data.materials.clear(); o.data.materials.append(m)
    if smooth: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    return o
def join(name, obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join()
    o = bpy.context.object; o.name = name; o.data.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); return o
def shape(loops, depth, bevel, m, smooth_pts=False):
    cu = bpy.data.curves.new('c', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    cu.extrude = max(depth - bevel, .0005); cu.bevel_depth = bevel; cu.bevel_resolution = 5; cu.resolution_u = 6; cu.offset = -bevel
    for pts in loops:
        s = cu.splines.new('BEZIER' if smooth_pts else 'POLY'); s.use_cyclic_u = True
        if smooth_pts:
            s.bezier_points.add(len(pts) - 1)
            for p, q in zip(s.bezier_points, pts): p.co = (*q, 0); p.handle_left_type = p.handle_right_type = 'AUTO'
        else:
            s.points.add(len(pts) - 1)
            for p, q in zip(s.points, pts): p.co = (*q, 0, 1)
    o = bpy.data.objects.new('s', cu); C.objects.link(o); return finish(o, m, angle=60)
def torus(R, r, loc, rot=(0, 0, 0), m=None, seg=36):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=seg, minor_segments=12, location=loc, rotation=rot)
    return finish(bpy.context.object, m, angle=80)
def ball(r, loc, m, sc=(1, 1, 1), seg=24):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=seg, ring_count=seg // 2, location=loc)
    o = bpy.context.object; o.scale = sc; return finish(o, m, angle=80)
def lathe(prof, m, seg=32, axis='Z'):
    vs, fs = [], []
    for r, z in prof:
        for i in range(seg):
            a = 2 * math.pi * i / seg; vs.append((r * math.cos(a), r * math.sin(a), z))
    for j in range(len(prof) - 1):
        for i in range(seg): fs.append((j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i))
    me = bpy.data.meshes.new('l'); me.from_pydata(vs, [], fs); me.update()
    o = bpy.data.objects.new('l', me); C.objects.link(o); return finish(o, m, angle=35)
def tube(pts, r, m, res=3, taper=None):
    cu = bpy.data.curves.new('t', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = res; cu.resolution_u = 8; cu.use_fill_caps = True
    s = cu.splines.new('BEZIER'); s.bezier_points.add(len(pts) - 1)
    for i, (p, q) in enumerate(zip(s.bezier_points, pts)):
        p.co = q; p.handle_left_type = p.handle_right_type = 'AUTO'; p.radius = taper(i / (len(pts) - 1)) if taper else 1
    o = bpy.data.objects.new('t', cu); C.objects.link(o); return finish(o, m, angle=80)

metal = mat('metal', (.9, .7, .35), 1, .25); enamel = mat('enamel', (.9, .2, .3), 0, .15); body = mat('body', (.1, .1, .1), .4, .3)
S = .1  # charm radius: 1 cm
T = .016
def polar(f, n=96): return [(f(2 * math.pi * i / n) * math.cos(2 * math.pi * i / n), f(2 * math.pi * i / n) * math.sin(2 * math.pi * i / n)) for i in range(n)]
def charm(name, parts, top):
    """Moves the charm so the hanging ring is at the origin."""
    ring = torus(.018, .0045, (0, top + .012, 0), (0, math.pi / 2, 0), metal, 24)
    o = join('charm_' + name, parts + [ring])
    o.data.transform(__import__('mathutils').Matrix.Translation((0, -(top + .028), 0)))
star = []
for i in range(10):
    a = math.pi / 2 + i * math.pi / 5; r = S if i % 2 == 0 else S * .48; star.append((r * math.cos(a), r * math.sin(a)))
charm('star', [shape([star], T, .012, metal), shape([[(x * .62, y * .62) for x, y in star]], T + .004, .004, enamel)], S)
heart = [(S * .062 * 16 * math.sin(t) ** 3, S * .062 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) for t in [2 * math.pi * i / 90 for i in range(90)]]
charm('heart', [shape([heart], T, .013, metal), shape([[(x * .72, y * .72 + .002) for x, y in heart]], T + .004, .004, enamel)], S * .36)
mo = []
for i in range(41): a = math.radians(50 + 260 * i / 40); mo.append((S * math.cos(a), S * math.sin(a)))
x0, y0 = mo[-1]; x1, y1 = mo[0]; cx, R2 = S * .42, math.hypot(x0 - S * .42, y0)
a0, a1 = math.atan2(y0, x0 - cx), math.atan2(y1, x1 - cx)
a0 = a0 % (2 * math.pi); a1 = a1 % (2 * math.pi)
for i in range(1, 32): a = a0 + (a1 - a0) * i / 32; mo.append((cx + R2 * math.cos(a), R2 * math.sin(a)))
charm('moon', [shape([mo], T, .011, metal), ball(.02, (S * .52, 0, 0), enamel)], S)
charm('flower', [shape([polar(lambda a: S * (.74 + .26 * abs(math.cos(2.5 * (a - math.pi / 2))) ** .7))], T, .012, enamel), shape([polar(lambda a: S * (.82 + .24 * abs(math.cos(2.5 * (a - math.pi / 2))) ** .7))], T * .7, .006, metal), ball(.03, (0, 0, T * .7), metal, (1, 1, .6)), ball(.03, (0, 0, -T * .7), metal, (1, 1, .6))], S * 1.02)
k = [torus(.042, .012, (0, .055, 0), m=metal), torus(.016, .007, (0, .055, 0), m=metal, seg=24)]
k += [tube([(0, .02, 0), (0, -.05, 0), (0, -.12, 0)], .0105, metal), torus(.014, .006, (0, .008, 0), (math.pi / 2, 0, 0), metal, 24)]
for y, l in ((-.112, .04), (-.085, .03)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(l / 2, y, 0)); o = bpy.context.object; o.scale = (l, .014, .014); b = o.modifiers.new('b', 'BEVEL'); b.width = .08; b.segments = 3; k.append(finish(o, metal))
charm('key', k, .108)
pl = [ball(.062, (0, 0, 0), enamel, seg=32)]
r = torus(.1, .006, (0, 0, 0), (math.radians(68), math.radians(18), 0), metal, 48); r2 = torus(.085, .004, (0, 0, 0), (math.radians(68), math.radians(18), 0), metal, 48)
charm('planet', pl + [r, r2, tube([(0, .055, 0), (0, .062, 0), (0, .07, 0)], .006, metal)], .07)
cl = []
for i in range(4):
    a = math.radians(45 + 90 * i); c, s = math.cos(a), math.sin(a); h = [(x * .5, y * .5 + S * .46) for x, y in heart]
    cl.append(shape([[(x * s + y * c, -x * c + y * s) for x, y in h]], T, .009, enamel))
cl += [ball(.016, (0, 0, .008), metal), ball(.016, (0, 0, -.008), metal), tube([(0, 0, 0), (.02, -.05, 0), (.05, -.1, 0)], .006, metal), tube([(0, .02, 0), (0, .05, 0), (0, .085, 0)], .005, metal)]
charm('clover', cl, .088)
wing = [(0, .012), (.03, .06), (.085, .085), (.105, .05), (.075, .008), (.04, 0), (.075, -.02), (.08, -.06), (.05, -.082), (.02, -.05), (0, -.015)]
bf = []
for sx in (1, -1):
    w = shape([[(x * sx, y) for x, y in wing]], .010, .006, enamel, True); w.rotation_euler = (0, -sx * .35, 0); bf.append(w)
    w = shape([[(x * sx * 1.1, y * 1.12) for x, y in wing]], .006, .004, metal, True); w.rotation_euler = (0, -sx * .35, 0); w.location.z = -.004; bf.append(w)
bf += [tube([(0, .05, .01), (0, 0, .012), (0, -.06, .01)], .010, metal, 4, lambda t: 1 - .5 * t), ball(.013, (0, .055, .01), metal)]
charm('butterfly', bf, .055)

# Pen: 14 cm, lies along Y, origin at its middle
P = .7
prof = [(0, -P), (.006, -P), (.008, -P + .02), (.022, -P + .09), (.03, -P + .14)]
tip = lathe(prof, metal); tip.rotation_euler = (-math.pi / 2, 0, 0)
barrel = lathe([(.030, -P + .14), (.036, -P + .15), (.0385, -P + .3), (.0385, .02), (.036, .035)], body); band = lathe([(.036, .035), (.041, .037), (.041, .058), (.036, .06)], metal)
cap = lathe([(.036, .06), (.0385, .07), (.0385, P - .06), (.034, P - .05)], body); end = lathe([(.034, P - .05), (.036, P - .045), (.036, P - .02), (.022, P - .012), (.02, P + .03), (.012, P + .038), (0, P + .038)], metal)
clip = tube([(0, -.030, P - .06), (0, -.058, P - .065), (0, -.062, P - .15), (0, -.052, P - .33), (0, -.045, P - .37), (0, -.053, P - .39)], .008, metal, 3); clip.scale = (1.7, 1, 1)
pen = join('pen', [barrel, tip, band, cap, end, clip]) if False else None
tip.rotation_euler = (0, 0, 0); pen = join('pen', [barrel, tip, band, cap, end, clip])
# Blender's Z becomes three's Y on export, so the pen stands along Y there.

# Push pin: point at the origin, head towards +Z of the board (exported as Y up, turned in the app)
pin = join('pin', [lathe([(0, .16), (.034, .158), (.042, .15), (.042, .142), (.034, .134), (.022, .125), (.019, .07), (.024, .055), (.040, .045), (.043, .036), (.036, .03), (0, .03)][::-1], enamel), lathe([(0, -.03), (.0045, .0), (.0045, .035)], metal, 12)])
# Light bulb: hangs from the origin
bulb = join('bulb', [lathe([(0, -.13), (.018, -.127), (.034, -.112), (.041, -.09), (.037, -.066), (.022, -.045), (.016, -.036)], mat('glow', (1, .85, .5), 0, .2), 20), lathe([(.018, -.04), (.02, -.036), (.018, -.03), (.02, -.024), (.018, -.018), (.02, -.012), (.014, 0), (0, .002)], metal, 16)])
# Brass bulldog clip for paper, origin at the top edge of the paper
def slab(w, d, h, loc, rot=(0, 0, 0), bev=.004):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.object; o.scale = (w, d, h); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 3; return finish(o, metal)
clipo = [slab(.24, .008, .075, (0, .014, 0), (.18, 0, 0)), slab(.24, .008, .075, (0, -.014, 0), (-.18, 0, 0)), tube([(-.12, 0, .036), (0, 0, .036), (.12, 0, .036)], .013, metal, 4)]
clipo += [slab(.07, .006, .06, (0, -.028, .062), (-.35, 0, 0), .003), slab(.07, .006, .06, (0, .028, .062), (.35, 0, 0), .003), slab(.09, .008, .012, (0, -.04, .092), (-.35, 0, 0), .003), slab(.09, .008, .012, (0, .04, .092), (.35, 0, 0), .003)]
join('clip', clipo)
# Ribbon bow, origin at the knot
def band_mesh(path, w, m, thick=.006, wf=None):
    vs, fs = [], []; n = len(path)
    for i, (p, side) in enumerate(path):
        p = Vector(p); s = Vector(side).normalized() * (w / 2) * (wf(i / (n - 1)) if wf else 1); vs += [tuple(p - s), tuple(p - s * .33), tuple(p + s * .33), tuple(p + s)]
    for i in range(n - 1):
        for j in range(3): a = i * 4 + j; fs.append((a, a + 1, a + 5, a + 4))
    me = bpy.data.meshes.new('b'); me.from_pydata(vs, [], fs); me.update(); o = bpy.data.objects.new('b', me); C.objects.link(o)
    s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = thick; u = o.modifiers.new('u', 'SUBSURF'); u.levels = 2; return finish(o, m, angle=70)
silk = mat('silk', (.8, .1, .2), 0, .35); bow = []
for sx in (1, -1):
    path = []
    for i in range(17):
        t = i / 16 * 2 * math.pi; x = .20 * (1 - math.cos(t)); z = .085 * math.sin(t) * (1 + .5 * (x / .4)) + .055 + .03 * (x / .4)
        path.append(((sx * x * .95, -.05 * math.sin(t / 2), z), (0.18 * math.sin(t), 1, 0)))
    bow.append(band_mesh(path, .17, silk, wf=lambda t: .55 + .6 * math.sin(math.pi * t)))
    tail = []
    for i in range(9):
        t = i / 8; tail.append(((sx * (.02 + .3 * t), -.02 - .3 * t, .05 * (1 - t) ** 2 + .03 * math.sin(t * 5) * (1 - t) + .012), (1, sx * .8, 0)))
    bow.append(band_mesh(tail, .13, silk, wf=lambda t: .6 + .5 * t))
bow.append(ball(.055, (0, -.01, .055), silk, (.95, 1.15, .75)))
join('bow', bow)
# Dried sprig, stem starts at the origin and grows along +Z
import random; random.seed(4); dry = mat('dry', (.75, .55, .3), 0, .9); sp = [tube([(0, 0, 0), (.02, 0, .3), (-.02, .01, .6), (.03, 0, .95)], .007, dry, 2, lambda t: 1 - .6 * t)]
for i in range(20):
    t = .3 + .7 * i / 20; bx = .02 * math.sin(t * 6); sx = 1 if i % 2 else -1; L = .17 * (1.35 - t); a = sx * (.95 + .25 * random.random()) * (1.1 - .55 * t); z = t * .95
    leaf = [(0, 0), (L * .15, L * .35), (L * .13, L * .8), (0, L * 1.15), (-L * .13, L * .8), (-L * .15, L * .35)]
    o = shape([leaf], .003, .002, dry, True); o.rotation_euler = (math.pi / 2 + (random.random() - .5) * .7, a, 0); o.location = (bx, 0, z); sp.append(o)
join('sprig', sp)
# Wax seal, lies flat, origin underneath
random.seed(9); ph = [random.random() * 6 for _ in range(4)]
wob = lambda a: .115 * (1 + .05 * math.sin(3 * a + ph[0]) + .035 * math.sin(5 * a + ph[1]) + .02 * math.sin(9 * a + ph[2]))
wax = mat('wax', (.5, .03, .1), 0, .3); seal = shape([polar(wob)], .012, .010, wax); rim = torus(.082, .009, (0, 0, .012), m=wax, seg=48); st = shape([[(x * .52, y * .52) for x, y in star]], .018, .006, wax)
join('seal', [seal, rim, st])

for o in list(bpy.data.objects):
    if o.type == 'MESH':
        o.data.validate()
        if len(o.data.polygons) > 9000:
            bpy.context.view_layer.objects.active = o; d = o.modifiers.new('d', 'DECIMATE'); d.ratio = 9000 / len(o.data.polygons)
        while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True, export_yup=False, export_texcoords=False)
for o in bpy.data.objects: print(o.name, len(o.data.polygons), [round(x, 3) for x in o.dimensions])
print(os.path.getsize(out) // 1024, 'KB')
