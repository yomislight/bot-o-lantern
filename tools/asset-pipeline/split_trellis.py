# 把 TRELLIS.2 生成的整塊機器人切成可拆外殼，再配上 build_bt4.py 做的內部零件，輸出網頁用的 GLB。
# 用法：Blender --background --python split_trellis.py -- <trellis.glb> <bt4.glb> <out.glb> [預覽.png] [拆解0..1]
# 座標：Blender z 上、-y 朝前；寫進 extras 的 off／spin 用 three.js 座標（x 右、y 上、z 朝前）。
import bpy, bmesh, sys, math
from mathutils import Vector, Euler

a = sys.argv[sys.argv.index('--') + 1:]
TR, BT, OUT = a[0], a[1], a[2]
PREVIEW = a[3] if len(a) > 3 else None
PREVIEW_U = float(a[4]) if len(a) > 4 else 0.0
H = 1.86

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


def X(order, off, spin=(0, 0, 0)):
    return {'order': float(order), 'off': [float(v) for v in off], 'spin': [float(v) for v in spin]}


# ---------- 1. 讀進 TRELLIS 模型，縮到身高 1.86、腳踩地、置中 ----------
bpy.ops.import_scene.gltf(filepath=TR)
src = [o for o in sc.objects if o.type == 'MESH'][0]
bpy.context.view_layer.update()
mw = src.matrix_world.copy()
src.parent = None
src.data.transform(mw)
src.matrix_world.identity()
for o in [o for o in sc.objects if o.type != 'MESH']:
    bpy.data.objects.remove(o)
vs = src.data.vertices
zmin = min(v.co.z for v in vs); zmax = max(v.co.z for v in vs)
cx = (min(v.co.x for v in vs) + max(v.co.x for v in vs)) / 2
cy = (min(v.co.y for v in vs) + max(v.co.y for v in vs)) / 2
s = H / (zmax - zmin)
for v in vs:
    v.co = Vector(((v.co.x - cx) * s, (v.co.y - cy) * s, (v.co.z - zmin) * s))
mat = src.data.materials[0]
mat.name = 'tr_shell'
# 貼圖縮到 2048，網頁載得動
for n in mat.node_tree.nodes:
    if n.type == 'TEX_IMAGE' and n.image and n.image.size[0] > 2048:
        n.image.scale(2048, 2048)

# 減面：47 萬面 → 約 14 萬
dec = src.modifiers.new('dec', 'DECIMATE')
dec.ratio = 0.3
dg = bpy.context.evaluated_depsgraph_get()
me = bpy.data.meshes.new_from_object(src.evaluated_get(dg))
src.modifiers.clear()
src.data = me
print('TRIS', len(me.polygons))


# ---------- 2. 依面中心分到各部位 ----------
# 高度（m）：頭 >1.635、胸 1.30–1.635、腰環 1.16–1.30、骨盆 0.955–1.16、腿 <0.955（膝 0.60、腳踝 0.13）
# 手臂：|x| > 0.205（胸以上 > 0.235），肘 1.19、腕 0.93
def classify(c):
    x, y, z = c
    ax = abs(x)
    side = 'L' if x < 0 else 'R'
    front = y < 0
    if z > 1.635:
        return 'faceplate' if y < -0.005 else 'helmet'
    if z > 1.6 and ax < 0.06:
        return 'neck'
    if (z > 1.42 and ax > 0.235) or (z <= 1.42 and z > 0.7 and ax > 0.205 and not (z < 0.99 and ax < 0.32)):
        if z > 1.19:
            return 'uarm' + side
        if z > 0.93:
            return 'farm' + side
        return 'hand' + side
    if z > 1.30:
        return 'chest_front' if front else 'chest_back'
    if z > 1.16:
        return 'waist'
    if z > 0.955:
        return 'pelvis_front' if front else 'pelvis_back'
    if z > 0.60:
        return 'thigh' + side
    if z > 0.13:
        return 'calf' + side
    return 'foot' + side


bm = bmesh.new()
bm.from_mesh(src.data)
groups = {}
for f in bm.faces:
    groups.setdefault(classify(f.calc_center_median()), []).append(f.index)
bm.free()
print({k: len(v) for k, v in groups.items()})
_b = bmesh.new(); _b.from_mesh(src.data)
_long = [f for f in _b.faces if (max(v.co.z for v in f.verts) - min(v.co.z for v in f.verts)) > 0.12]
print('LONG', len(_long), sorted(set(classify(f.calc_center_median()) for f in _long)))
_b.free()

ROOT = bpy.data.objects.new('BT4', None)
sc.collection.objects.link(ROOT)
pieces = {}
for name, idx in groups.items():
    keep = set(idx)
    b = bmesh.new()
    b.from_mesh(src.data)
    b.faces.ensure_lookup_table()
    bmesh.ops.delete(b, geom=[f for f in b.faces if f.index not in keep], context='FACES')
    bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS')  # 刪面後留下的散點也要清掉
    m = bpy.data.meshes.new(name)
    b.to_mesh(m)
    b.free()
    m.materials.append(mat)
    o = bpy.data.objects.new(name + '_shell', m)
    sc.collection.objects.link(o)
    # 原點放到零件中心，拆的時候翻轉才自然
    cen = sum((v.co for v in m.vertices), Vector()) / max(1, len(m.vertices))
    m.transform(__import__('mathutils').Matrix.Translation(-cen))
    o.location = cen
    o.parent = ROOT
    pieces[name] = o
bpy.data.objects.remove(src)


def three(v):  # Blender → three 座標
    return (v.x, v.z, -v.y)


# ---------- 3. 外殼拆解參數 ----------
SH = {
    'faceplate': X(0, (0, 0.45, 0.4), (-2.4, 0.3, 0)),
    'chest_front': X(1, (0, 0.25, 0.55), (-1.2, 0, 0)),
    'pelvis_front': X(2, (0, -0.15, 0.5), (0.9, 0, 0)),
    'chest_back': X(5, (0, 0.2, -0.55), (1.0, 0, 0)),
    'pelvis_back': X(9.5, (0, -0.15, -0.45), (-0.6, 0, 0)),
    'helmet': X(10, (0, 0.38, -0.4), (1.2, 0, 0)),
    'waist': X(12.5, (0, -0.05, 0.4)),
    'neck': X(13.5, (0, 0.15, -0.3)),
}
for sd in ('L', 'R'):
    k = -1 if sd == 'L' else 1
    r = 0.5 if sd == 'R' else 0
    SH['uarm' + sd] = X(4 + r, (k * 0.42, 0.12, 0.12), (0, 0, k * 0.7))
    SH['farm' + sd] = X(6 + r, (k * 0.5, -0.05, 0.22), (0, 0, k * 0.9))
    SH['thigh' + sd] = X(7 + r, (k * 0.36, 0, 0.32), (0, 0, k * 0.8))
    SH['calf' + sd] = X(8.5 + r, (k * 0.36, 0, 0.32), (0, 0, k * 0.8))
    SH['hand' + sd] = X(17, (k * 0.4, -0.25, 0.1), (0.4, 0, k * 0.8))
    SH['foot' + sd] = X(24.5, (k * 0.18, 0, 0.2))
for name, o in pieces.items():
    for kk, vv in SH.get(name, X(15, (0, 0, 0.3))).items():
        o[kk] = vv

# ---------- 4. 四肢裡的骨架：沿每段外殼的中軸放石墨骨＋鍍鉻液壓桿 ----------
gmat = bpy.data.materials.new('graphite')
gmat.diffuse_color = (0.03, 0.03, 0.035, 1)
cmat = bpy.data.materials.new('chrome')
cmat.diffuse_color = (0.6, 0.62, 0.65, 1)
cmat.metallic = 1.0


def cyl_between(name, A, B, r, m, verts=16):
    """兩點之間放一根圓柱（直接建網格，不靠 bpy.ops，位置才不會跑掉）。"""
    d = B - A
    L = d.length
    me = bpy.data.meshes.new(name)
    b = bmesh.new()
    bmesh.ops.create_cone(b, cap_ends=True, segments=verts, radius1=r, radius2=r, depth=L)
    b.to_mesh(me)
    b.free()
    for f in me.polygons:
        f.use_smooth = True
    o = bpy.data.objects.new(name, me)
    sc.collection.objects.link(o)
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    o.location = (A + B) / 2
    me.materials.append(m)
    return o


def bone_for(name, order, out):
    o = pieces.get(name)
    if not o:
        return
    ws = [o.location + v.co for v in o.data.vertices]  # 外殼網格是相對 location 存的
    zs = sorted(v.z for v in ws)
    lo, hi = zs[int(len(zs) * 0.05)], zs[int(len(zs) * 0.95)]
    top = [v for v in ws if v.z > hi - 0.02]
    bot = [v for v in ws if v.z < lo + 0.02]
    A = sum(top, Vector()) / len(top)
    B = sum(bot, Vector()) / len(bot)
    width = max(v.x for v in top) - min(v.x for v in top)
    r = min(0.03, max(0.012, width * 0.16))
    mid = (A + B) / 2
    A2, B2 = mid + (A - mid) * 0.92, mid + (B - mid) * 0.92
    bn = cyl_between(name + '_bone', A2, B2, r, gmat, 20)
    bn.parent = ROOT
    for kk, vv in X(order, out).items():
        bn[kk] = vv
    for j, sx in enumerate((-1, 1)):
        side = Vector((sx * r * 1.5, -r * 0.8, 0))
        rod = cyl_between(f'{name}_rod{j}', A2 + side - (A2 - B2) * 0.1, B2 + side + (A2 - B2) * 0.1, r * 0.35, cmat, 12)
        rod.parent = bn
        rod.matrix_parent_inverse = bn.matrix_basis.inverted()
    print('BONE', name, round((A - B).length, 3), round(r, 3))


for sd in ('L', 'R'):
    k = -1 if sd == 'L' else 1
    r = 0.5 if sd == 'R' else 0
    bone_for('uarm' + sd, 18 + r, (k * 0.6, 0.05, 0))
    bone_for('farm' + sd, 19 + r, (k * 0.65, -0.1, 0.05))
    bone_for('thigh' + sd, 20 + r, (k * 0.55, 0, 0.05))
    bone_for('calf' + sd, 21 + r, (k * 0.55, 0, 0.05))

# ---------- 5. 從 build_bt4 的模型搬內部零件：4 個模組、背包、胸腔框、腰芯、骨盆芯、關節 ----------
before = set(sc.objects)
bpy.ops.import_scene.gltf(filepath=BT)
imported = [o for o in sc.objects if o not in before]
KEEP = ('mod0', 'mod1', 'mod2', 'mod3', 'chest_frame_inner', 'waist_core', 'pelvis_core',
        'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR')
bt_root = [o for o in imported if o.name == 'BT4' or o.name.startswith('BT4.')]
for o in imported:
    if o.parent in bt_root and o.name.split('.')[0] in KEEP:
        bpy.context.view_layer.update()
        m_ = o.matrix_world.copy()
        o.parent = ROOT
        o.matrix_world = m_
# 其餘（外殼、四肢、手腳）不要
keep_set = set()
def collect(o):
    keep_set.add(o)
    for c in o.children:
        collect(c)
collect(ROOT)
for o in imported:
    if o not in keep_set:
        bpy.data.objects.remove(o)
# 關節（肩、肘）按 TRELLIS 的手臂位置挪一下：取上臂和前臂外殼的接點
for sd in ('L', 'R'):
    for jn, upper, lower in (('elbow' + sd, 'uarm' + sd, 'farm' + sd),):
        j = sc.objects.get(jn)
        if j and upper in pieces and lower in pieces:
            u = [pieces[upper].matrix_world @ v.co for v in pieces[upper].data.vertices]
            lo = [v for v in u if v.z < min(w.z for w in u) + 0.03]
            j.location = sum(lo, Vector()) / len(lo)
    for jn, upper in (('shoulder' + sd, 'uarm' + sd),):
        j = sc.objects.get(jn)
        if j and upper in pieces:
            u = [pieces[upper].matrix_world @ v.co for v in pieces[upper].data.vertices]
            hi = [v for v in u if v.z > 1.38 and v.z < 1.44]
            if hi:
                c = sum(hi, Vector()) / len(hi)
                j.location = Vector((c.x * 0.8, c.y, c.z))

# 腿的關節也照新外殼對位：髖＝大腿頂、膝＝大腿底、腳踝＝小腿底


def ring(piece, top):
    ws = [pieces[piece].location + v.co for v in pieces[piece].data.vertices]
    zs = [v.z for v in ws]
    lim = (max(zs) - 0.025) if top else (min(zs) + 0.025)
    sel = [v for v in ws if (v.z > lim if top else v.z < lim)]
    return sum(sel, Vector()) / len(sel)


for sd in ('L', 'R'):
    for jn, piece, top in (('hip' + sd, 'thigh' + sd, True), ('knee' + sd, 'thigh' + sd, False), ('ankle' + sd, 'calf' + sd, False)):
        j = sc.objects.get(jn)
        if j and piece in pieces:
            j.location = ring(piece, top)
    j = sc.objects.get('elbow' + sd)
    if j and 'uarm' + sd in pieces:
        j.location = ring('uarm' + sd, False)

# ---------- 5b. 背包：照 TRELLIS 的背重新做，貼著背、灰色圓角箱＋艙門、散熱格柵、螺絲，線材從底部插進腰 ----------
import os
def mat_named(nm, col, metal=0.0, rough=0.5):
    m = bpy.data.materials.get(nm) or bpy.data.materials.new(nm)
    m.diffuse_color = col; m.metallic = metal; m.roughness = rough
    return m
MPACK = mat_named('pack', (0.55, 0.57, 0.6, 1), 0.3, 0.45)
MSTEEL = mat_named('steel', (0.5, 0.52, 0.55, 1), 0.9, 0.5)
MGRA = mat_named('graphite', (0.03, 0.03, 0.035, 1), 0.5, 0.5)
MACC = mat_named('accent', (0.1, 0.6, 0.35, 1), 0.0, 0.4)
def wverts(nm):
    o = pieces[nm]
    return [o.location + v.co for v in o.data.vertices]
cb = [v for v in wverts('chest_back') if abs(v.x) < 0.13 and 1.33 < v.z < 1.55]
BACK_Y = max(v.y for v in cb)
wb = [v for v in wverts('waist') if abs(v.x) < 0.08]
WAIST_Y = max(v.y for v in wb)
print('BACK_Y', round(BACK_Y, 3), 'WAIST_Y', round(WAIST_Y, 3))

def rbox(name, c, size, m, bevel, parent=None, seg=3):
    me = bpy.data.meshes.new(name)
    b = bmesh.new()
    bmesh.ops.create_cube(b, size=1.0)
    for v in b.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    bmesh.ops.bevel(b, geom=list(b.edges), offset=bevel, segments=seg, affect='EDGES', profile=0.5)
    b.to_mesh(me); b.free()
    for f in me.polygons: f.use_smooth = True
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    sc.collection.objects.link(o)
    o.location = Vector(c)
    if parent:
        o.parent = parent
        o.location = Vector(c) - parent.location
    return o

def cyl_y(name, c, r, depth, m, parent, seg=16):
    me = bpy.data.meshes.new(name)
    b = bmesh.new()
    bmesh.ops.create_cone(b, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=depth)
    b.to_mesh(me); b.free()
    for f in me.polygons: f.use_smooth = True
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    sc.collection.objects.link(o)
    o.rotation_euler = (math.pi / 2, 0, 0)
    o.parent = parent
    o.location = Vector(c) - parent.location
    return o

def tube_mesh(name, pts, r, m, parent):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'
    cu.bevel_depth = r; cu.bevel_resolution = 3; cu.resolution_u = 10
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = Vector(p); bp.handle_left_type = bp.handle_right_type = 'AUTO'
    tmp = bpy.data.objects.new(name + '_c', cu); sc.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp)
    for f in me.polygons: f.use_smooth = True
    me.materials.clear(); me.materials.append(m)
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    o.parent = parent
    o.location = -parent.location
    return o

PW, PH, PD = 0.30, 0.31, 0.105          # 寬、高、厚
PZ0, PZ1 = 1.265, 1.265 + PH             # 底、頂
PF = BACK_Y - 0.012                      # 前面（貼背，稍微吃進殼裡）
PB = PF + PD                             # 後面
pc = Vector((0, (PF + PB) / 2, (PZ0 + PZ1) / 2))
pack = rbox('backpack', pc, (PW, PD, PH), MPACK, 0.035, seg=4)
pack.parent = ROOT
for kk, vv in X(6, (0, 0.15, -0.5), (0.8, 0, 0)).items():
    pack[kk] = vv
# 艙門：稍微凸起的圓角板，左右各一條鉸鏈
door = rbox('pack_door', (-0.015, PB + 0.004, pc.z + 0.03), (0.2, 0.012, 0.17), MPACK, 0.012, parent=pack)
rbox('pack_door_rim', (-0.015, PB + 0.001, pc.z + 0.03), (0.215, 0.006, 0.185), MGRA, 0.01, parent=pack)
for sx in (-1, 1):
    rbox(f'pack_hinge{sx}', (-0.015 + sx * 0.108, PB + 0.006, pc.z + 0.03), (0.012, 0.012, 0.06), MSTEEL, 0.004, parent=pack)
# 艙門上的散熱格柵和銘牌
for i in range(5):
    rbox(f'pack_vent{i}', (-0.015, PB + 0.011, pc.z - 0.025 + i * 0.012), (0.11, 0.004, 0.005), MGRA, 0.0015, parent=pack, seg=1)
rbox('pack_plate', (-0.05, PB + 0.011, pc.z + 0.075), (0.06, 0.003, 0.028), MSTEEL, 0.004, parent=pack)
rbox('pack_led', (0.035, PB + 0.011, pc.z + 0.075), (0.04, 0.003, 0.006), MACC, 0.002, parent=pack, seg=1)
# 四角螺絲
for sx in (-1, 1):
    for sz in (-1, 1):
        cyl_y(f'pack_bolt{sx}{sz}', (sx * (PW / 2 - 0.03), PB + 0.002, pc.z + sz * (PH / 2 - 0.03)), 0.008, 0.008, MSTEEL, pack, 12)
# 底部接頭＋兩條綠線插進腰
rbox('pack_port', (0, PF + PD * 0.45, PZ0 - 0.008), (0.12, 0.05, 0.02), MGRA, 0.006, parent=pack)
for sx in (-1, 1):
    x0 = sx * 0.035
    tube_mesh(f'pack_cable{sx}', [(x0, PF + PD * 0.45, PZ0 - 0.012), (x0 * 1.3, PF + 0.02, PZ0 - 0.05),
                                  (x0 * 1.5, WAIST_Y - 0.01, 1.215), (x0 * 1.5, WAIST_Y - 0.04, 1.2)], 0.0075, MACC, pack)
    tube_mesh(f'pack_cable_g{sx}', [(sx * 0.07, PF + PD * 0.4, PZ0 - 0.008), (sx * 0.085, PF + 0.01, PZ0 - 0.045),
                                    (sx * 0.095, WAIST_Y - 0.015, 1.22), (sx * 0.095, WAIST_Y - 0.045, 1.205)], 0.006, MGRA, pack)

# 骨盆芯：TRELLIS 的骨盆後殼比 build_bt4 的薄，石墨方塊會從屁股露出來 → 縮小、往前收進殼裡
pcore = sc.objects.get('pelvis_core')
if pcore and 'pelvis_back' in pieces:
    bpy.context.view_layer.update()
    pbv = [v for v in wverts('pelvis_back') if abs(v.x) < 0.06 and 1.0 < v.z < 1.12]
    inner = min(v.y for v in pbv) if pbv else 0.05
    cw = [pcore.matrix_world @ Vector(c) for c in pcore.bound_box]
    back_now = max(v.y for v in cw)
    print('PELVIS back shell inner y', round(inner, 3), 'core back', round(back_now, 3))
    pcore.scale = pcore.scale * 0.8
    bpy.context.view_layer.update()
    cw = [pcore.matrix_world @ Vector(c) for c in pcore.bound_box]
    shift = max(v.y for v in cw) - (inner - 0.01)
    if shift > 0:
        pcore.location.y -= shift

# 雷達模組跟著背包挪：天線桿從背包右上角伸出
m3 = sc.objects.get('mod3')
if m3:
    bpy.context.view_layer.update()
    want = Vector((-0.095, PB - 0.02, PZ1 + 0.015))  # 從背後看在右上角，跟三視圖一樣
    m3.location = m3.location + (want - m3.matrix_world.translation)

n = sum(1 for o in sc.objects if 'order' in o.keys())
print('PARTS', n)

# ---------- 6. 匯出 ----------
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_extras=True, export_apply=True, export_yup=True,
                          export_image_format='JPEG', export_jpeg_quality=85, export_cameras=False, export_lights=False,
                          # Draco 壓縮：8.6 MB → 約 2 MB；網頁要配 DRACOLoader
                          export_draco_mesh_compression_enable=os.environ.get('NO_DRACO') != '1',
                          export_draco_mesh_compression_level=6, export_draco_position_quantization=14,
                          export_draco_normal_quantization=10, export_draco_texcoord_quantization=12)
print('EXPORTED', OUT)

# ---------- 7. 預覽 ----------
if PREVIEW:
    if PREVIEW_U > 0:
        mx = max(o['order'] for o in sc.objects if 'order' in o.keys())
        for o in sc.objects:
            if 'order' in o.keys():
                e = max(0.0, min(1.0, (PREVIEW_U * (mx + 1.6) - o['order']) / 1.4))
                off = o['off']
                o.location = o.location + Vector((off[0], -off[2], off[1])) * e
    w = bpy.data.worlds.new('w'); w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.78, 0.79, 0.81, 1); sc.world = w
    def area(nm, loc, size, e):
        l = bpy.data.lights.new(nm, 'AREA'); l.size = size; l.energy = e
        o = bpy.data.objects.new(nm, l); sc.collection.objects.link(o); o.location = loc
        o.rotation_euler = (Vector((0, 0, 1)) - o.location).to_track_quat('-Z', 'Y').to_euler()
    area('key', (2, -3, 4), 3, 900); area('rim', (-2.5, 2, 2), 2, 500); area('fill', (-2.5, -2.5, 1.2), 3, 250)
    bpy.ops.mesh.primitive_plane_add(size=12)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens = 50 if PREVIEW_U > 0 else 60
    d = 6.0 if PREVIEW_U > 0 else 4.6
    az = float(os.environ.get('PREVIEW_AZ', '-0.55'))
    cam.location = (math.sin(az) * d, -math.cos(az) * d, 1.15)
    cam.rotation_euler = (Vector((0, 0, 0.98)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 900, 1200
    sc.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
    print('RENDERED', PREVIEW)
