# Image-to-3D single-mesh bot -> web-ready HEAD-ONLY split (part_head / part_body) + sockets.
# Usage: Blender --background --python split_bot.py -- <in.glb> <out.glb> <preview_prefix> <pumpkin|ghost|bat|mummy|cat|skeleton|zombie>
# Coordinates: Blender z up, -y front. extras off/spin are in three.js coords (x right, y up, z front).
# Sides: "R" = the character's own right = -x (viewer's left when facing the camera), "L" = +x.
# Parts (only two meshes): head and body. Arms, held items, wings, shoulder pieces and legs all stay in body.
#   1. The neck height neck_z is detected from the radius profile (as before).
#   2. Cut height: start at neck_z and step up by 0.01 (at most 0.15 above). At each height the faces above the cut
#      are grouped into connected pieces. The head piece is the largest piece whose x-centre is within 0.12 of the
#      body axis. The lowest cut where the head piece's x width is <= HEAD_MAXW (0.75) wins. This keeps wings and
#      shoulders (fused to the head at neck_z on the bat) out of the head.
#   3. Head = the head piece + every other piece above the cut whose bbox lies inside the head bbox grown by 0.02
#      (eyes, mouth). Every other face goes to body.
#   4. Neck cap: only boundary edges on the head piece's cut ring (near the cut, inside the head x/y range grown
#      by 0.02) are filled, on both parts. If the head is its own island (ghost) nothing is filled.
#   5. socket_head = centre of the head's bottom ring (or of its lowest 3 % of vertices if there is no ring).
#      socket_hand_R/L = lower ends of the arm islands below the neck, measured before arms merge into body
#      (bbox estimate if there is no arm island). socket_back from the body.
#   Island rules below the neck (used for the hand sockets only): feet-zone islands (centroid z < 0.18 or bbox z < 0.05)
#   are body, hand-height islands are ignored, other islands are arms (side by x sign). Noise islands merge by distance.
# Env overrides (only if auto-detection prints something wrong): FLIP=1 (rotate 180 about z),
#   NECK_RANGE="0.30,0.75", ISLAND_MIN=0.015, HEAD_CUT=<z> (skip the cut search), HEAD_MAXW=0.75.
# Size env overrides (added 2026-12-01 for the four R22 kinds; every one is optional and the defaults are the old behaviour):
#   TRI_BUDGET=40000  total triangle budget shared by head and body (the decimate ratio of each part).
#   DRACO=1           export with Draco mesh compression (level 7, position 14 bits, normal 10, texcoord 12).
#   MAX_MB=2.5        if the exported file is larger than this many MB, export again with 512 px textures.
# The raw image-to-3D meshes of the new kinds (about 480k faces, thin bandage layers) break at the 40k budget, and without
# Draco the file is over 2.5 MB and the textures drop to 512. So the mummy, cat, skeleton and zombie are split from the raw
# GLB with:   DRACO=1 TRI_BUDGET=200000 MAX_MB=4 Blender --background --python split_bot.py -- <raw.glb> <out.glb> <prefix> <kind>
# The workshop already loads Draco (and meshopt) GLBs, so no code change is needed on the web side.
# SKIP_CUT_EXTRAS=1 (off by default, added 2026-12-01 night): two extra rules for the other pieces above the cut, applied in
#   pick_head before the usual "bbox inside the head bbox" test.
#     1. a piece whose bbox min z <= cut + CAP_TOL is cut through (an arm or shoulder coming up from below, not an eye): skip it.
#        The zombie's raised hands were joining the head without this.
#     2. a piece whose bbox min x,y >= head min x,y - GROW and max x,y <= head max x,y + GROW and min z >= head min z sits on top
#        of the head (the mummy's bandage tuft): add it to the head. Without it the tuft went to the body, the body bbox became
#        the full height of the bot, and every body-anchored prop was scaled twice too big.
# Commands used for the R22 kinds (all from the raw GLB, all with DRACO=1 TRI_BUDGET=200000 MAX_MB=4):
#   mummy:    SKIP_CUT_EXTRAS=1 DRACO=1 TRI_BUDGET=200000 MAX_MB=4
#   zombie:   SKIP_CUT_EXTRAS=1 DRACO=1 TRI_BUDGET=200000 MAX_MB=4 HEAD_MAXW=0.62   (it picks the narrowest cut, z 0.42)
#   cat, skeleton: DRACO=1 TRI_BUDGET=200000 MAX_MB=4   (no SKIP_CUT_EXTRAS)
import bpy, bmesh, sys, os, math
import numpy as np
from mathutils import Vector, Matrix

KINDS = ('pumpkin', 'ghost', 'bat', 'mummy', 'cat', 'skeleton', 'zombie')  # weekday order, same as KINDS in bots.js
a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if len(a) < 4 or a[3] not in KINDS:
    raise SystemExit('usage: -- <in.glb> <out.glb> <preview_prefix> <' + '|'.join(KINDS) + '>')
IN, OUT, PREFIX, KIND = a[:4]
TEX = 1024


def env_num(name, default, cast=float):
    v = os.environ.get(name)
    try:
        return cast(v) if v else default
    except ValueError:
        raise SystemExit('ERROR: env %s must be a number, got %r' % (name, v))


TRI_BUDGET = env_num('TRI_BUDGET', 40000, int)  # env TRI_BUDGET overrides (the new kinds use 200000)
MAX_MB = env_num('MAX_MB', 2.5)  # env MAX_MB overrides the retry threshold (the new kinds use 4)
DRACO = os.environ.get('DRACO') == '1'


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
# Arm islands are only used for the hand sockets: capture their vertices now, before everything merges into body.
fol = np.repeat(np.arange(nf), lt)  # face index of every loop
arm_verts = {}
for nm_, l_ in (('arm_R', ARM_R), ('arm_L', ARM_L)):
    sel = lab == l_
    if sel.any():
        arm_verts[nm_] = co[np.unique(li[sel[fol]])]
print('ARM islands for sockets', {k: len(v) for k, v in arm_verts.items()})

# ---------- 3b. head-only split: cut height search, head piece, extras ----------
HEAD_MAXW = float(os.environ.get('HEAD_MAXW', 0.75))
SKIP_CUT_EXTRAS = os.environ.get('SKIP_CUT_EXTRAS') == '1'  # see the header: two extra rules for the pieces above the cut
GROW = 0.02
CAP_TOL = 0.03  # a ring vertex lies within this of the cut height (faces are cut by centre, so edges straddle it)
axis_x = float(np.median(pc[comps[0], 0]))  # body axis: median x of the largest island below the neck
lv = co[li]
fmn = np.minimum.reduceat(lv, ls, axis=0)  # per-face vertex bbox
fmx = np.maximum.reduceat(lv, ls, axis=0)
print('BODY axis x %.3f' % axis_x)


def pick_head(cut):
    above = np.where(z >= cut)[0]
    if len(above) == 0:
        return None
    pieces = []
    for c in components(above):
        c = np.array(c)
        pieces.append((c, fmn[c].min(0), fmx[c].max(0)))
    cand = [p_ for p_ in pieces if abs((p_[1][0] + p_[2][0]) / 2 - axis_x) <= 0.12]
    if not cand:
        return None
    hp = max(cand, key=lambda p_: len(p_[0]))
    hmn, hmx = hp[1], hp[2]
    faces, extra_f, extra_n = [hp[0]], 0, 0
    for p_ in pieces:
        if p_ is hp:
            continue
        if SKIP_CUT_EXTRAS:
            # 1. a piece whose lowest point is at the cut is cut through: an arm or shoulder coming up from below, not an eye
            if p_[1][2] <= cut + CAP_TOL:
                continue
            # 2. a piece sitting on the head (inside its x/y range, nowhere below its bottom) belongs to the head: a bandage tuft
            if (p_[1][:2] >= hmn[:2] - GROW).all() and (p_[2][:2] <= hmx[:2] + GROW).all() and p_[1][2] >= hmn[2]:
                faces.append(p_[0]); extra_f += len(p_[0]); extra_n += 1
                continue
        if (p_[1] >= hmn - GROW).all() and (p_[2] <= hmx + GROW).all():
            faces.append(p_[0]); extra_f += len(p_[0]); extra_n += 1
    return dict(cut=cut, piece=len(hp[0]), mn=hmn, mx=hmx, w=float(hmx[0] - hmn[0]),
                faces=np.concatenate(faces), extra_f=extra_f, extra_n=extra_n)


if os.environ.get('HEAD_CUT'):
    cuts = [float(os.environ['HEAD_CUT'])]
else:
    cuts = [round(neck_z + 0.01 * k, 4) for k in range(16)]
head = None
for cut in cuts:
    r = pick_head(cut)
    print('CUT try z=%.3f ->' % cut, 'none' if r is None else 'head piece %d faces width %.3f' % (r['piece'], r['w']))
    if r is None:
        continue
    if head is None or r['w'] < head['w']:
        head = r
    if r['w'] <= HEAD_MAXW or len(cuts) == 1:
        head = r
        break
else:
    if head is not None:
        print('WARN no cut gave head width <= %.2f; using the narrowest (z=%.3f, width %.3f)' % (HEAD_MAXW, head['cut'], head['w']))
lab = np.full(nf, BODY)
head_cut = neck_z
head_island = False
if head is not None:
    head_cut = head['cut']
    lab[head['faces']] = HEAD
    isf = lab == HEAD
    head_island = not np.intersect1d(np.unique(canon[isf[fol]]), np.unique(canon[~isf[fol]])).size
    print('HEAD cut z=%.3f piece %d faces (+%d faces in %d extra pieces) x[%.3f,%.3f] y[%.3f,%.3f] z[%.3f,%.3f] island=%s' % (
        head_cut, head['piece'], head['extra_f'], head['extra_n'], head['mn'][0], head['mx'][0],
        head['mn'][1], head['mx'][1], head['mn'][2], head['mx'][2], head_island))
else:
    print('WARN no head piece found above the neck; check NECK_RANGE/FLIP/HEAD_CUT')
NAMES = ['head', 'body']
cnt = {NAMES[i]: int((lab == i).sum()) for i in range(2)}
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
sock_c = neck_c  # socket_head position; replaced by the head's bottom ring centre below
if head is not None:
    cap_x = (head['mn'][0] - GROW, head['mx'][0] + GROW)
    cap_y = (head['mn'][1] - GROW, head['mx'][1] + GROW)
for i, nm in enumerate(NAMES):
    if cnt[nm] == 0:
        continue
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if lab[f.index] != i], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)  # UVs stay per-loop, so seams survive
    be = []
    if head is not None and not head_island:  # ring edges: boundary edges at the cut, inside the head's x/y range
        be = [e for e in bm.edges if e.is_boundary and all(
            abs(v.co.z - head_cut) < CAP_TOL and cap_x[0] <= v.co.x <= cap_x[1] and cap_y[0] <= v.co.y <= cap_y[1]
            for v in e.verts)]
    if nm == 'head':  # socket_head: centre of the bottom ring, else of the lowest 3 % of vertices
        if be:
            rv = np.array([tuple(v.co) for v in {v for e in be for v in e.verts}])
            sock_c = Vector(((rv[:, 0].min() + rv[:, 0].max()) / 2, (rv[:, 1].min() + rv[:, 1].max()) / 2, rv[:, 2].mean()))
        else:
            av = np.array([tuple(v.co) for v in bm.verts])
            sock_c = Vector(av[av[:, 2] <= np.percentile(av[:, 2], 3)].mean(0))
        print('SOCKET head', tuple(round(float(q), 3) for q in sock_c), 'ring edges' if be else 'lowest 3% (no ring)', len(be))
    try:
        if be:  # fill only the ring on the cut; every other open edge stays open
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
    org = sock_c if nm == 'head' else Vector(c)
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
    v = arm_verts.get(nm)  # arm island vertices captured before the merge into body
    if v is None:  # no arm island: estimate from the body bbox
        sx = 1 if nm.endswith('L') else -1
        return Vector((sx * float(np.percentile(np.abs(bv[:, 0]), 98)), float(bv[:, 1].mean()),
                       float(bv[:, 2].min() + 0.45 * (bv[:, 2].max() - bv[:, 2].min()))))
    low_ = v[v[:, 2] < v[:, 2].min() + 0.15 * (v[:, 2].max() - v[:, 2].min())]  # arm island end
    return Vector(low_.mean(0))


sock_head = empty('socket_head', sock_c, body)
empty('socket_hand_R', hand_pos('arm_R'), body)
empty('socket_hand_L', hand_pos('arm_L'), body)
empty('socket_back', (float(bv[:, 0].mean()), float(np.percentile(bv[:, 1], 99)), float(bv[:, 2].mean())), body)
if 'head' in part_obj:
    part_obj['head'].parent = sock_head
    part_obj['head'].location = Vector((0, 0, 0))  # head origin == socket, so swapped heads need no offset
# the head is parented to socket_head; body is the only other mesh

# ---------- 6. extras (off/spin in three.js coords) ----------
S = {'head': ('head', 0, (0, 0.35, 0), (0, 0.8, 0)), 'body': ('body', 2, (0, 0.02, 0), (0, 0, 0))}  # exploded: head up
for nm, o in part_obj.items():
    slot, order, off, spin = S[nm]
    o['kind'] = KIND; o['slot'] = slot; o['order'] = float(order)
    o['off'] = [float(q) for q in off]; o['spin'] = [float(q) for q in spin]

# ---------- 7. export ----------


def export():
    bpy.ops.object.select_all(action='DESELECT')
    kw = dict(filepath=OUT, export_format='GLB', export_extras=True, export_apply=True, export_yup=True,
              export_image_format='JPEG', export_jpeg_quality=80, export_cameras=False, export_lights=False)
    if DRACO:
        kw.update(export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
                  export_draco_position_quantization=14, export_draco_normal_quantization=10,
                  export_draco_texcoord_quantization=12)
    try:
        bpy.ops.export_scene.gltf(**kw)
    except TypeError as ex:
        print('WARN export kwargs rejected, retrying minimal:', ex)
        for k in ('export_jpeg_quality', 'export_image_format', 'export_draco_mesh_compression_enable',
                  'export_draco_mesh_compression_level', 'export_draco_position_quantization',
                  'export_draco_normal_quantization', 'export_draco_texcoord_quantization'):
            kw.pop(k, None)
        if DRACO:
            print('WARN Draco options were dropped: the file is NOT Draco compressed')
        bpy.ops.export_scene.gltf(**kw)
    return os.path.getsize(OUT) / 1e6


print('SETTINGS TRI_BUDGET=%d MAX_MB=%.2f DRACO=%s TEX=%d SKIP_CUT_EXTRAS=%s' % (TRI_BUDGET, MAX_MB, DRACO, TEX, SKIP_CUT_EXTRAS))
mb = export()
if mb > MAX_MB:
    print('WARN %.2f MB > %.2f, retrying with 512 textures' % (mb, MAX_MB))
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
