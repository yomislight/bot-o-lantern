# Image-to-3D single-mesh bot -> web-ready swappable parts (head / body / arms / held) + sockets.
# Usage: Blender --background --python split_bot.py -- <in.glb> <out.glb> <preview_prefix> <pumpkin|ghost|bat>
# Coordinates: Blender z up, -y front. extras off/spin are in three.js coords (x right, y up, z front).
# Sides: "R" = the character's own right = -x (viewer's left when facing the camera), "L" = +x.
# Parts: head = everything above the neck; body = largest island below the neck (torso + legs, NOT split);
#   arm_R / arm_L = remaining islands below the neck (side by x sign); held = small island at hand height (socket by x sign).
#   Feet-zone islands (centroid z < 0.18 or bbox z < 0.05) merge into body. Tiny noise islands merge into the nearest part.
# Env overrides (only if auto-detection prints something wrong): FLIP=1 (rotate 180 about z),
#   NECK_RANGE="0.30,0.75", ISLAND_MIN=0.015.
import bpy, bmesh, sys, os, math
import numpy as np
from mathutils import Vector, Matrix

a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if len(a) < 4 or a[3] not in ('pumpkin', 'ghost', 'bat'):
    raise SystemExit('usage: -- <in.glb> <out.glb> <preview_prefix> <pumpkin|ghost|bat>')
IN, OUT, PREFIX, KIND = a[:4]
TRI_BUDGET, TEX = 40000, 1024


def rng(name, d):
    v = os.environ.get(name)
    return tuple(float(s) for s in v.split(',')) if v else d


bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

# ---------- 1. import + normalise (height 1, feet z=0, centred, facing -y) ----------
bpy.ops.import_scene.gltf(filepath=IN)
meshes = [o for o in sc.objects if o.type == 'MESH']
if not meshes:
    raise SystemExit('ERROR: no mesh in ' + IN)
src = max(meshes, key=lambda o: len(o.data.polygons))
bpy.context.view_layer.update()
mw = src.matrix_world.copy()
src.parent = None
me = src.data
me.transform(mw)
src.matrix_world.identity()
for o in list(sc.objects):
    if o is not src:
        bpy.data.objects.remove(o)
nv = len(me.vertices)
co = np.empty(nv * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
if os.environ.get('FLIP') == '1':
    co[:, :2] *= -1
lo, hi = co.min(0), co.max(0)
co = (co - np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]])) / (hi[2] - lo[2])
me.vertices.foreach_set('co', co.ravel()); me.update()
print('IMPORT faces', len(me.polygons), 'verts', nv, 'bbox x', co[:, 0].min().round(3), co[:, 0].max().round(3),
      'y', co[:, 1].min().round(3), co[:, 1].max().round(3))
mat = me.materials[0] if me.materials else None

# ---------- 2. find neck line ----------


def slab(z0, z1):
    return co[(co[:, 2] >= z0) & (co[:, 2] < z1)]


def smooth(v):
    return np.convolve(np.pad(v, 1, mode='edge'), np.ones(3) / 3, 'valid')


zs = np.arange(*rng('NECK_RANGE', (0.30, 0.75)), 0.01)
rad = []
for z in zs:
    p = slab(z - 0.01, z + 0.01)
    rad.append(np.percentile(np.abs(p[:, 0] - np.median(p[:, 0])), 70) if len(p) > 30 else 9.0)
neck_z = float(zs[int(np.argmin(smooth(np.array(rad))))])
p = slab(neck_z - 0.01, neck_z + 0.01)
neck_c = Vector((float(np.median(p[:, 0])), float(np.median(p[:, 1])), neck_z))
print('NECK z', round(neck_z, 3), 'radius profile', [(round(float(z), 2), round(float(r), 3)) for z, r in zip(zs[::3], rad[::3])])
print('DETECTED neck_z=%.3f' % neck_z)

# ---------- 3. label every face ----------
nf = len(me.polygons)
pc = np.empty(nf * 3); me.polygons.foreach_get('center', pc); pc = pc.reshape(-1, 3)
ls = np.empty(nf, int); me.polygons.foreach_get('loop_start', ls)
lt = np.empty(nf, int); me.polygons.foreach_get('loop_total', lt)
li = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', li)
_, canon = np.unique(np.round(co * 1e5).astype(np.int64), axis=0, return_inverse=True)  # welds UV-seam duplicates
canon = canon.ravel()[li]
HEAD, BODY, ARM_R, ARM_L, HELD = range(5)
z, x = pc[:, 2], pc[:, 0]
lab = np.full(nf, BODY)
lab[z >= neck_z] = HEAD  # head: everything above the neck, hat and stem included


def components(ids):
    par = {}

    def find(v):
        while par.setdefault(v, v) != v:
            par[v] = par[par[v]]; v = par[v]
        return v
    for f in ids:
        c = canon[ls[f]:ls[f] + lt[f]]
        r0 = find(c[0])
        for v in c[1:]:
            r1 = find(v)
            if r1 != r0: par[r1] = r0
    out = {}
    for f in ids:
        out.setdefault(find(canon[ls[f]]), []).append(f)
    return list(out.values())


rest = np.where(z < neck_z)[0]
comps = sorted((np.array(c) for c in components(rest)), key=len, reverse=True)
print('ISLANDS below neck', [len(c) for c in comps[:8]])
thr = rng('ISLAND_MIN', (0.015,))[0] * nf
lab[comps[0]] = BODY  # largest island: torso + legs + any attached arm geometry
# Island rules (first match wins), evaluated per island below the neck:
#   1. centroid z < 0.18 (feet zone) or bbox min z < 0.05  -> body
#   2. max bbox dimension < 0.12 and centroid z in [0.15, 0.40] (hand height) -> held, socket by x sign
#   3. everything else -> arm, side by x sign (x < 0 = R, x >= 0 = L)
# Islands under ISLAND_MIN faces are noise and merge into the nearest label by centroid distance.
noise = []
held_x = []
for c in comps[1:]:
    cz, cx = float(pc[c, 2].mean()), float(pc[c, 0].mean())
    lo_, hi_ = pc[c].min(0), pc[c].max(0)
    maxdim = float((hi_ - lo_).max())
    if len(c) <= thr:
        kind = 'noise'; noise.append(c)
    elif cz < 0.18 or lo_[2] < 0.05:
        kind = 'body'; lab[c] = BODY
    elif maxdim < 0.12 and 0.15 <= cz <= 0.40:
        kind = 'held'; lab[c] = HELD; held_x.append((len(c), cx))
    else:
        kind = 'arm_R' if cx < 0 else 'arm_L'; lab[c] = ARM_R if cx < 0 else ARM_L
    print('ISLAND faces %d cz %.3f zmin %.3f maxdim %.3f x %.3f -> %s' % (len(c), cz, lo_[2], maxdim, cx, kind))
cents = {l: pc[lab == l].mean(0) for l in (BODY, ARM_R, ARM_L, HELD) if (lab == l).any()}
for c in noise:  # merge noise islands into the nearest label by centroid distance
    cc = pc[c].mean(0)
    lab[c] = min(cents, key=lambda l: float(np.linalg.norm(cents[l] - cc)))
held_socket = None
if held_x:  # held part takes the hand socket on the side of its largest island
    held_socket = 'socket_hand_R' if max(held_x)[1] < 0 else 'socket_hand_L'
    print('HELD socket', held_socket)
NAMES = ['head', 'body', 'arm_R', 'arm_L', 'held']
cnt = {NAMES[i]: int((lab == i).sum()) for i in range(5)}
print('SPLIT faces', cnt)
if cnt['head'] == 0 or cnt['body'] == 0:
    print('WARN empty head/body; check NECK_RANGE/FLIP')

# ---------- 4. extract parts, weld, fill the neck cut only, decimate ----------
sc_ = sc.collection


def lin(h):
    return h / 12.92 if h <= 0.04045 else ((h + 0.055) / 1.055) ** 2.4


cap_c = [lin(int('1a1024'[i:i + 2], 16) / 255) for i in (0, 2, 4)] + [1.0]  # #1a1024
cap_mat = bpy.data.materials.new('neck_cap'); cap_mat.use_nodes = True
pb = cap_mat.node_tree.nodes.get('Principled BSDF')
if pb:
    pb.inputs['Base Color'].default_value = cap_c; pb.inputs['Roughness'].default_value = 0.8
cap_mat.diffuse_color = cap_c
cap_mat.use_backface_culling = False
base_mat = mat if mat else bpy.data.materials.new('base')
part_obj, part_verts = {}, {}
total = sum(cnt.values())
for i, nm in enumerate(NAMES):
    if cnt[nm] == 0:
        continue
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if lab[f.index] != i], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)  # UVs stay per-loop, so seams survive
    try:
        if nm in ('head', 'body'):  # fill only boundary edges on the neck cut; every other open edge stays open
            be = [e for e in bm.edges if e.is_boundary and all(abs(v.co.z - neck_z) < 0.04 for v in e.verts)]
            if be:
                r = bmesh.ops.holes_fill(bm, edges=be, sides=0)
                new = set(bmesh.ops.triangulate(bm, faces=r['faces'])['faces']) | set(r['faces'])
                for f in new:
                    if f.is_valid: f.material_index = 1  # dark cap material
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    except Exception as ex:
        print('WARN neck fill failed for', nm, ex)
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    m = bpy.data.meshes.new('part_' + nm)
    bm.to_mesh(m); bm.free()
    m.validate(clean_customdata=False)
    m.materials.append(base_mat); m.materials.append(cap_mat)
    v = np.empty(len(m.vertices) * 3); m.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
    part_verts[nm] = v
    # origin: head at the neck socket, others at bbox centre
    mn, mx = v.min(0), v.max(0); c = (mn + mx) / 2
    org = neck_c if nm == 'head' else Vector(c)
    m.transform(Matrix.Translation(-org))
    o = bpy.data.objects.new('part_' + nm, m); sc_.objects.link(o); o.location = org
    d = o.modifiers.new('dec', 'DECIMATE'); d.decimate_type = 'COLLAPSE'; d.use_collapse_triangulate = True
    d.ratio = min(1.0, max(2500, TRI_BUDGET * cnt[nm] / total) / max(1, len(m.polygons)))
    part_obj[nm] = o
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
for nm, o in part_obj.items():
    new = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear(); old = o.data; o.data = new; bpy.data.meshes.remove(old)
    bm = bmesh.new(); bm.from_mesh(new)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.to_mesh(new); bm.free()
    new.validate(clean_customdata=False)
    new.name = 'part_' + nm; o.name = 'part_' + nm  # exact names, no .001
    for f in new.polygons: f.use_smooth = True
bpy.data.objects.remove(src)
for m_ in [m_ for m_ in bpy.data.meshes if m_.users == 0]: bpy.data.meshes.remove(m_)
for img in bpy.data.images:
    if img.size[0] > TEX or img.size[1] > TEX:
        img.scale(TEX, TEX)
        print('TEXTURE scaled', img.name, 'to', TEX)

# ---------- 5. sockets and hierarchy ----------
body = part_obj['body']


def empty(name, pos, parent):
    e = bpy.data.objects.new(name, None); e.empty_display_type = 'ARROWS'; e.empty_display_size = 0.05
    sc_.objects.link(e); e.parent = parent; e.location = Vector(pos) - parent.location
    return e


bv = part_verts['body']


def hand_pos(nm):
    v = part_verts.get(nm)
    if v is None:  # no arm island: estimate from the body bbox
        sx = 1 if nm.endswith('L') else -1
        return Vector((sx * float(np.percentile(np.abs(bv[:, 0]), 98)), float(bv[:, 1].mean()),
                       float(bv[:, 2].min() + 0.45 * (bv[:, 2].max() - bv[:, 2].min()))))
    low_ = v[v[:, 2] < v[:, 2].min() + 0.15 * (v[:, 2].max() - v[:, 2].min())]  # arm island end
    return Vector(low_.mean(0))


sock_head = empty('socket_head', neck_c, body)
empty('socket_hand_R', hand_pos('arm_R'), body)
empty('socket_hand_L', hand_pos('arm_L'), body)
empty('socket_back', (float(bv[:, 0].mean()), float(np.percentile(bv[:, 1], 99)), float(bv[:, 2].mean())), body)
if 'head' in part_obj:
    part_obj['head'].parent = sock_head
    part_obj['head'].location = Vector((0, 0, 0))  # head origin == socket, so swapped heads need no offset
# arms and held stay flat under the scene root (teardown moves each node)

# ---------- 6. extras (off/spin in three.js coords) ----------
S = {'head': ('head', 0, (0, 0.35, 0), (0, 0.8, 0)), 'body': ('body', 2, (0, 0.02, 0), (0, 0, 0)),
     'arm_R': ('arm', 1, (-0.35, 0.05, 0), (0, 0, -0.6)), 'arm_L': ('arm', 1.5, (0.35, 0.05, 0), (0, 0, 0.6)),
     'held': ('held', 1.2, (0, 0, 0.4), (0, 0, 0))}  # exploded: head up, arms out, held forward
for nm, o in part_obj.items():
    slot, order, off, spin = S[nm]
    o['kind'] = KIND; o['slot'] = slot; o['order'] = float(order)
    o['off'] = [float(q) for q in off]; o['spin'] = [float(q) for q in spin]
    if nm == 'held' and held_socket: o['socket'] = held_socket

# ---------- 7. export ----------


def export():
    bpy.ops.object.select_all(action='DESELECT')
    kw = dict(filepath=OUT, export_format='GLB', export_extras=True, export_apply=True, export_yup=True,
              export_image_format='JPEG', export_jpeg_quality=80, export_cameras=False, export_lights=False)
    try:
        bpy.ops.export_scene.gltf(**kw)
    except TypeError as ex:
        print('WARN export kwargs rejected, retrying minimal:', ex)
        for k in ('export_jpeg_quality', 'export_image_format'): kw.pop(k, None)
        bpy.ops.export_scene.gltf(**kw)
    return os.path.getsize(OUT) / 1e6


mb = export()
if mb > 2.5:
    print('WARN %.2f MB > 2.5, retrying with 512 textures' % mb)
    for img in bpy.data.images:
        if img.size[0] > 512: img.scale(512, 512)
    mb = export()
tris = {}
for nm, o in part_obj.items():
    o.data.calc_loop_triangles(); tris[nm] = len(o.data.loop_triangles)
print('TRIS', tris, 'total', sum(tris.values()))
print('FILE %s %.2f MB' % (OUT, mb))

# ---------- 8. previews (Eevee, soft area lights, neutral grey world) ----------
try:
    w = bpy.data.worlds.new('w'); w.use_nodes = True; sc.world = w
    bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    bg.inputs[0].default_value = (0.45, 0.45, 0.46, 1); bg.inputs[1].default_value = 1.0
except Exception as ex:
    print('WARN world setup', ex)
for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try: sc.render.engine = eng; break
    except TypeError: pass
try: sc.view_settings.view_transform = 'Standard'
except Exception: pass
sc.render.resolution_x = sc.render.resolution_y = 640
sc.render.resolution_percentage = 100


def aim(o, tgt):
    o.rotation_euler = (Vector(tgt) - o.location).to_track_quat('-Z', 'Y').to_euler()


for nm, loc, size, e in (('key', (2.5, -3, 3.5), 3, 600), ('fill', (-3, -2, 1.5), 3, 200), ('rim', (0, 3, 2.5), 2, 250)):
    l = bpy.data.lights.new(nm, 'AREA'); l.size = size; l.energy = e
    lo_ = bpy.data.objects.new(nm, l); sc_.objects.link(lo_); lo_.location = loc; aim(lo_, (0, 0, 0.5))
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc_.objects.link(cam); sc.camera = cam
cam.data.lens = 60


def shot(tag, az, dist):
    cam.location = (math.sin(az) * dist, -math.cos(az) * dist, 0.55); aim(cam, (0, 0, 0.5))
    sc.render.filepath = '%s_%s.png' % (PREFIX, tag)
    try:
        bpy.ops.render.render(write_still=True); print('RENDERED', sc.render.filepath)
    except Exception as ex:
        print('WARN render failed', tag, ex)


shot('front', 0.0, 3.0); shot('three_quarter', 0.6, 3.0); shot('side', math.pi / 2, 3.0)
for nm, o in part_obj.items():  # exploded: apply each part's off (three coords -> Blender)
    off = o['off']; o.location = o.location + Vector((off[0], -off[2], off[1]))
shot('exploded', 0.6, 3.8)
print('DONE')
