# BT-4 機器人：在 Blender 裡用程式建模，輸出 GLB 給網頁用。
# 用法：Blender --background --python build_bt4.py -- <輸出.glb> [預覽.png] [拆解程度0..1]
# 座標：下面所有位置都用 three.js 的座標寫（x 右、y 上、z 朝前），P() 轉成 Blender（z 上、-y 朝前）。
# 每個可拆零件在自訂屬性裡記 order（拆的先後）、off（飛出位移，three 座標）、spin，匯出時變成 glTF extras。
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix, Euler

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else '/tmp/bt4.glb'
PREVIEW = argv[1] if len(argv) > 1 else None
PREVIEW_U = float(argv[2]) if len(argv) > 2 else 0.0

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
R90 = math.pi / 2


def P(x, y, z):
    return Vector((x, -z, y))


def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


# ---------- 材質（名字要跟網頁那邊對得上） ----------
def mat(name, hexc, rough=0.4, metal=0.0, coat=0.0, trans=0.0, emit=0.0, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(hexc), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Transmission Weight'].default_value = trans
    if emit:
        b.inputs['Emission Color'].default_value = (*srgb(hexc), 1)
        b.inputs['Emission Strength'].default_value = emit
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
    return m


MAT = {
    'shell': mat('shell', 'eeede9', 0.32, coat=0.6),
    'shell2': mat('shell2', 'c4c7cb', 0.45, coat=0.3),
    'graphite': mat('graphite', '2a2c30', 0.45, 0.6),
    'chrome': mat('chrome', 'c3c7cd', 0.25, 1.0),
    'steel': mat('steel', '8d9299', 0.4, 0.9),
    'rubber': mat('rubber', '1b1c1f', 0.85),
    'glass': mat('glass', 'ffffff', 0.03, trans=1.0),
    'visor': mat('visor', '0d1014', 0.06, coat=1.0, trans=0.35),
    'accent': mat('accent', '12a46b', 0.35, emit=0.6),
    'pcb': mat('pcb', '1f2a26', 0.6, 0.2),
    'gold': mat('gold', 'c9a456', 0.3, 1.0),
    'hose': mat('hose', '3a3d42', 0.7, 0.2),
    'lens': mat('lens', '0b0e12', 0.04, coat=1.0),
}

ROOT = bpy.data.objects.new('BT4', None)
scene.collection.objects.link(ROOT)
COUNT = {'parts': 0}


def put(obj, name, m=None, parent=None, extras=None):
    obj.name = name
    if m is not None and obj.type == 'MESH':
        obj.data.materials.clear()
        obj.data.materials.append(MAT[m])
    par = parent or ROOT
    bpy.context.view_layer.update()  # 先更新，matrix_world 才是剛設的位置
    mw = obj.matrix_world.copy()
    obj.parent = par
    obj.matrix_world = mw
    if extras:
        for k, v in extras.items():
            obj[k] = v
        if 'order' in extras:
            COUNT['parts'] += 1
    return obj


def new_obj(name, me):
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    return o


def empty(name, pos, parent=None, extras=None):
    e = bpy.data.objects.new(name, None)
    scene.collection.objects.link(e)
    e.location = P(*pos)
    if parent:
        bpy.context.view_layer.update()
    return put(e, name, parent=parent, extras=extras)


def smooth(o, angle=40):
    me = o.data
    for p in me.polygons:
        p.use_smooth = True
    try:
        me.set_sharp_from_angle(angle=math.radians(angle))
    except Exception:
        pass


def bake(o):
    """把修改器套用成實際網格（之後才能切半、再加厚）。"""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear()
    old = o.data
    o.data = me
    bpy.data.meshes.remove(old)
    return o


def mods(o, bevel=0.0, sub=0, solid=0.0, seg=2):
    if bevel:
        m = o.modifiers.new('bevel', 'BEVEL')
        m.width = bevel
        m.segments = seg
        m.limit_method = 'ANGLE'
        m.angle_limit = math.radians(35)
    if sub:
        m = o.modifiers.new('sub', 'SUBSURF')
        m.levels = sub
        m.render_levels = sub
    if solid:
        m = o.modifiers.new('solid', 'SOLIDIFY')
        m.thickness = solid
        m.offset = -1
    return o


# ---------- 基本形狀（全部以 three 座標給中心） ----------
def box(name, pos, size, m, bevel=0.0, sub=0, taper=None, parent=None, extras=None, rot=(0, 0, 0)):
    """圓角方塊。taper=(上寬比, 上深比) 讓頂面縮放，做出收腰的殼。"""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        x, yb, zb = v.co  # Blender 座標
        sx, sy, sz = size[0], size[2], size[1]  # three (w,h,d) -> blender (x, y=depth, z=height)
        if taper and zb > 0:
            v.co = Vector((x * sx * taper[0], yb * sy * taper[1], zb * sz))
        elif taper and len(taper) > 2 and zb < 0:
            v.co = Vector((x * sx * taper[2], yb * sy * taper[3], zb * sz))
        else:
            v.co = Vector((x * sx, yb * sy, zb * sz))
    bm.to_mesh(me)
    bm.free()
    o = new_obj(name, me)
    o.location = P(*pos)
    o.rotation_euler = Euler(rot)
    mods(o, bevel, sub)
    smooth(o, 180 if sub else 40)
    return put(o, name, m, parent, extras)


def cyl(name, pos, r, h, m, axis='y', r2=None, seg=40, bevel=0.0, sub=0, parent=None, extras=None, rot=None):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    bm.to_mesh(me)
    bm.free()
    o = new_obj(name, me)
    o.location = P(*pos)
    if rot is not None:
        o.rotation_euler = Euler(rot)
    elif axis == 'x':
        o.rotation_euler = Euler((0, R90, 0))
    elif axis == 'z':
        o.rotation_euler = Euler((R90, 0, 0))
    mods(o, bevel, sub)
    smooth(o, 180 if sub else 40)
    return put(o, name, m, parent, extras)


def sphere(name, pos, r, m, scale=(1, 1, 1), parent=None, extras=None, seg=48):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2, radius=r)
    bm.to_mesh(me)
    bm.free()
    o = new_obj(name, me)
    o.location = P(*pos)
    o.scale = (scale[0], scale[2], scale[1])
    smooth(o, 180)
    return put(o, name, m, parent, extras)


def torus(name, pos, R, t, m, axis='y', parent=None, extras=None):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    segs, rs = 48, 10
    rings = []
    for i in range(segs):
        a = 2 * math.pi * i / segs
        ring = []
        for j in range(rs):
            b = 2 * math.pi * j / rs
            rr = R + t * math.cos(b)
            ring.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), t * math.sin(b))))
        rings.append(ring)
    for i in range(segs):
        for j in range(rs):
            bm.faces.new((rings[i][j], rings[(i + 1) % segs][j], rings[(i + 1) % segs][(j + 1) % rs], rings[i][(j + 1) % rs]))
    bm.to_mesh(me)
    bm.free()
    o = new_obj(name, me)
    o.location = P(*pos)
    if axis == 'x':
        o.rotation_euler = Euler((0, R90, 0))
    elif axis == 'z':
        o.rotation_euler = Euler((R90, 0, 0))
    smooth(o, 180)
    return put(o, name, m, parent, extras)


def tube(name, pts, r, m, parent=None, extras=None):
    """沿點（three 座標）拉一條管子：線材、油管。"""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = r
    cu.bevel_resolution = 3
    sp = cu.splines.new('BEZIER')
    sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = P(*p)
        bp.handle_left_type = bp.handle_right_type = 'AUTO'
    o = new_obj(name, cu)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    bpy.data.objects.remove(o)
    o = new_obj(name, me)
    smooth(o, 180)
    return put(o, name, m, parent, extras)


def shell_split(name, src_fn, plane_no, keep_pos, thick, m, cut=0.0, parent=None, extras=None):
    """先做一個實心圓滑體，切成一半，再加厚：得到有厚度、會接縫的外殼板。
    plane_no 是 three 座標的切面法線；keep_pos=True 保留法線那一側。"""
    o = src_fn()
    bake(o)
    me = o.data
    bm = bmesh.new()
    bm.from_mesh(me)
    no = P(*plane_no)
    res = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=no * cut, plane_no=no,
                                 clear_inner=keep_pos, clear_outer=not keep_pos)
    bm.to_mesh(me)
    bm.free()
    mods(o, solid=thick)
    smooth(o, 180)
    o.name = name
    return put(o, name, m, parent, extras)


def prof_solid(pos, rot, L, rfun, depth=1.0, seg=32, rings=28):
    """沿 y 軸長一根筒，rfun(t) 給 t=0(下)..1(上) 的半徑；depth 是前後方向的壓扁比。"""
    me = bpy.data.meshes.new('prof')
    bm = bmesh.new()
    rs = []
    for i in range(rings + 1):
        t = i / rings
        r = rfun(t)
        z = (t - 0.5) * L
        rs.append([bm.verts.new((r * math.cos(2 * math.pi * j / seg), r * depth * math.sin(2 * math.pi * j / seg), z)) for j in range(seg)])
    for i in range(rings):
        for j in range(seg):
            bm.faces.new((rs[i][j], rs[i][(j + 1) % seg], rs[i + 1][(j + 1) % seg], rs[i + 1][j]))
    bm.faces.new(list(reversed(rs[0])))
    bm.faces.new(rs[-1])
    bm.to_mesh(me)
    bm.free()
    o = new_obj('tmp', me)
    o.location = P(*pos)
    o.rotation_euler = Euler(rot)
    mods(o, sub=1)
    smooth(o, 180)
    return o


def X(order, off, spin=(0, 0, 0)):
    return {'order': float(order), 'off': [float(v) for v in off], 'spin': [float(v) for v in spin]}


# ====================================================================
# 照 參考圖/三視圖.webp：身高 1.86 m，修長、長腿。
# 頭中心 1.75、頸 1.6–1.66、胸塊 1.31–1.58、腰環 1.18–1.30、骨盆 0.94–1.16、
# 膝 0.605、腳踝 0.16、肩關節 (±0.27, 1.5)、肘 1.2、手腕 0.93
# ====================================================================

def cut_with(o, cutter_fn):
    """在物件上挖洞（布林差集），挖完套用。"""
    c = cutter_fn()
    bo = o.modifiers.new('cut', 'BOOLEAN')
    bo.object = c
    bo.operation = 'DIFFERENCE'
    bo.solver = 'EXACT'
    bake(o)
    bpy.data.objects.remove(c)
    smooth(o, 180)
    return o

# ---------- 胸塊 ----------
TY = 1.445
def torso_solid():
    return box('tmp', (0, TY, 0), (0.43, 0.29, 0.25), None, bevel=0.07, sub=2, taper=(1.0, 0.95, 0.58, 0.78))
chest = shell_split('chest_front', torso_solid, (0, 0, 1), True, 0.012, 'shell', cut=0.0, extras=X(1, (0, 0.25, 0.55), (-1.2, 0, 0)))
cut_with(chest, lambda: box('c', (0, TY + 0.01, 0.12), (0.22, 0.17, 0.2), None, bevel=0.025, sub=2))
box('chest_glass', (0, TY + 0.01, 0.105), (0.23, 0.18, 0.012), 'glass', bevel=0.02, sub=2, parent=chest)
cf = box('chest_frame', (0, TY + 0.01, 0.098), (0.245, 0.195, 0.012), 'graphite', bevel=0.02, sub=2)
cut_with(cf, lambda: box('c', (0, TY + 0.01, 0.098), (0.215, 0.165, 0.1), None, bevel=0.02, sub=2))
put(cf, 'chest_frame', parent=chest)
for sx in (-1, 1):
    for sy in (0.105, -0.085):
        cyl(f'chest_bolt{sx}{sy}', (sx * 0.15, TY + sy, 0.122), 0.006, 0.008, 'steel', axis='z', seg=12, parent=chest)
box('chest_stripe', (0.16, TY + 0.115, 0.118), (0.05, 0.007, 0.01), 'accent', parent=chest)
back = shell_split('chest_back', torso_solid, (0, 0, -1), True, 0.012, 'shell', cut=0.0, extras=X(5, (0, 0.2, -0.55), (1.0, 0, 0)))
# 胸腔內框（石墨），拆殼後看得到
frame = box('chest_frame_inner', (0, TY, -0.035), (0.28, 0.22, 0.13), 'graphite', bevel=0.02, sub=1, extras=X(18, (0, 0.05, -0.3), (0.3, 0, 0)))

# ---------- 肩 ----------
for sx in (-1, 1):
    side = 'L' if sx < 0 else 'R'
    s = sphere(f'shoulder{side}', (sx * 0.265, 1.5, 0), 0.05, 'graphite', extras=X(21, (sx * 0.25, 0.05, 0)))
    cyl(f'shoulder_axle{side}', (sx * 0.24, 1.5, 0), 0.035, 0.06, 'chrome', axis='x', parent=s)
    cap = shell_split(f'pauldron{side}', lambda: sphere('tmp', (sx * 0.285, 1.49, 0), 0.085, None, scale=(0.95, 1.15, 1.05)),
                      (0, 1, 0), True, 0.01, 'shell', cut=-0.05,
                      extras=X(3 + (sx > 0) * 0.5, (sx * 0.4, 0.35, 0), (0, 0, sx * 1.4)))
    cap.rotation_euler = Euler((0, sx * 0.25, 0))

# ---------- 腰：三圈黑色橡膠環 ----------
cyl('waist_core', (0, 1.25, 0), 0.085, 0.14, 'graphite', extras=X(19, (0, 0, -0.3)))
for i in range(4):
    torus(f'waist{i}', (0, 1.205 + i * 0.03, 0), 0.098 + i * 0.006, 0.016, 'rubber',
          extras=X(12 + i * 0.3, (0, -0.1 + i * 0.07, 0.35 - i * 0.05)))

# ---------- 骨盆（三角褲形）＋腹部小窗 ----------
def pelvis_solid():
    return box('tmp', (0, 1.06, 0), (0.3, 0.22, 0.2), None, bevel=0.04, sub=2, taper=(1.0, 1.0, 0.42, 0.7))
pel_f = shell_split('pelvis_front', pelvis_solid, (0, 0, 1), True, 0.011, 'shell', cut=0.0, extras=X(2, (0, -0.15, 0.5), (0.9, 0, 0)))
cut_with(pel_f, lambda: box('c', (0, 1.1, 0.1), (0.13, 0.065, 0.2), None, bevel=0.015, sub=2))
box('abd_glass', (0, 1.1, 0.09), (0.14, 0.075, 0.01), 'glass', bevel=0.012, sub=2, parent=pel_f)
pel_b = shell_split('pelvis_back', pelvis_solid, (0, 0, -1), True, 0.011, 'shell', cut=0.0, extras=X(9.5, (0, -0.15, -0.45), (-0.6, 0, 0)))
box('pelvis_core', (0, 1.05, 0), (0.18, 0.14, 0.12), 'graphite', bevel=0.02, sub=1, extras=X(20, (0, -0.2, -0.2)))

# ---------- 背包＋雷達（04，右肩後方） ----------
pack = box('backpack', (0, 1.43, -0.175), (0.27, 0.3, 0.1), 'shell2', bevel=0.025, sub=2, taper=(0.95, 0.95), extras=X(6, (0, 0.15, -0.5), (0.8, 0, 0)))
box('pack_panel', (0, 1.4, -0.228), (0.16, 0.12, 0.008), 'graphite', bevel=0.008, sub=1, parent=pack)
for i in range(4):
    box(f'pack_vent{i}', (0, 1.38 + i * 0.016, -0.234), (0.1, 0.006, 0.006), 'steel', parent=pack)
for sx in (-1, 1):
    for sy in (0.12, -0.12):
        cyl(f'pack_bolt{sx}{sy}', (sx * 0.11, 1.43 + sy, -0.227), 0.007, 0.008, 'steel', axis='z', seg=12, parent=pack)
    tube(f'pack_cable{sx}', [(sx * 0.06, 1.29, -0.2), (sx * 0.07, 1.25, -0.15), (sx * 0.05, 1.22, -0.1)], 0.007, 'accent', parent=pack)

# ---------- 頸、頭 ----------
cyl('neck', (0, 1.625, 0), 0.026, 0.07, 'graphite', extras=X(13.5, (0, 0.15, -0.3)))
for k in range(4):
    a = math.pi * (0.25 + 0.5 * k)
    c, s = math.cos(a), math.sin(a)
    tube(f'neck_cable{k}', [(c * 0.04, 1.69, s * 0.03), (c * 0.045, 1.63, s * 0.04), (c * 0.06, 1.58, s * 0.05)], 0.0065,
         'accent' if k % 2 else 'graphite', extras=X(13.7, (c * 0.2, 0.15, s * 0.2)))
HY = 1.75
def head_solid():
    return box('tmp', (0, HY, 0), (0.19, 0.255, 0.23), None, bevel=0.06, sub=3, taper=(0.88, 0.9, 0.7, 0.8))
helmet = shell_split('helmet', head_solid, (0, 0, -1), True, 0.009, 'shell', cut=0.0, extras=X(10, (0, 0.38, -0.4), (1.2, 0, 0)))
face = shell_split('faceplate', head_solid, (0, 0, 1), True, 0.009, 'shell', cut=0.0, extras=X(0, (0, 0.45, 0.4), (-2.4, 0.3, 0)))
cut_with(face, lambda: sphere('c', (0, HY + 0.005, 0.115), 0.07, None, scale=(1.05, 1.4, 0.9)))
sphere('visor', (0, HY + 0.005, 0.08), 0.072, 'visor', scale=(1.05, 1.4, 0.62), parent=face)
for sx in (-1, 1):
    ear = cyl(f'ear{sx}', (sx * 0.093, HY + 0.005, -0.01), 0.04, 0.03, 'graphite', axis='x', bevel=0.006,
              extras=X(10.5 + (sx > 0) * 0.3, (sx * 0.35, 0.1, 0), (0, 0, sx * 1.2)))
    torus(f'ear_rim{sx}', (sx * 0.108, HY + 0.005, -0.01), 0.032, 0.004, 'chrome', axis='x', parent=ear)
    torus(f'ear_led{sx}', (sx * 0.11, HY + 0.005, -0.01), 0.018, 0.003, 'accent', axis='x', parent=ear)
cyl('head_base', (0, 1.655, 0), 0.05, 0.02, 'graphite', extras=X(13, (0, 0.3, -0.25), (0.5, 0, 0)))

# ---------- 模組 ----------
def gear(name, pos, R, teeth, depth, m, parent=None, extras=None, axis='z'):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    root = R - max(0.005, R * 0.08)
    vs = []
    for i in range(teeth):
        a0, da = 2 * math.pi * i / teeth, 2 * math.pi / teeth
        for r, a in ((root, a0), (R, a0 + da * 0.2), (R, a0 + da * 0.5), (root, a0 + da * 0.7)):
            vs.append(bm.verts.new((r * math.cos(a), r * math.sin(a), -depth / 2)))
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]:
        v.co.z += depth
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    o = new_obj(name, me)
    o.location = P(*pos)
    if axis == 'z':
        o.rotation_euler = Euler((R90, 0, 0))
    smooth(o, 30)
    return put(o, name, m, parent, extras)

# 01 光學：面罩後面，10 葉光圈＋綠色螺旋光環
m0 = empty('mod0', (0, HY, 0.04), extras={**X(11, (0, 0.25, 0.45)), 'module': 0})
cyl('m0_body', (0, HY, 0.025), 0.045, 0.04, 'graphite', axis='z', bevel=0.005, parent=m0)
for k, r in enumerate((0.04, 0.03, 0.02)):
    torus(f'm0_ring{k}', (0, HY, 0.047 + k * 0.002), r, 0.003, 'accent', axis='z', parent=m0)
cyl('m0_lens', (0, HY, 0.046), 0.014, 0.006, 'lens', axis='z', parent=m0)
for b in range(10):
    a = 2 * math.pi * b / 10
    piv = empty(f'iris_piv{b}', (0, HY, 0.05), parent=m0)
    piv.rotation_euler = Euler((0, -a, 0))
    box(f'iris{b}', (0.014, HY, 0.05), (0.026, 0.012, 0.001), 'steel', parent=piv)

# 02 執行核心：胸口玻璃窗後，48 齒主齒輪＋24 齒副齒輪＋管線
m1 = empty('mod1', (0, TY + 0.01, 0.05), extras={**X(12, (0, 0.02, 0.5)), 'module': 1})
gear('core_gear', (0.025, TY + 0.025, 0.07), 0.065, 48, 0.014, 'steel', parent=m1)
gear('core_gear2', (-0.065, TY - 0.045, 0.072), 0.036, 24, 0.012, 'chrome', parent=m1)
cyl('m1_hub', (0.025, TY + 0.025, 0.08), 0.018, 0.02, 'graphite', axis='z', parent=m1)
torus('m1_ring', (0.025, TY + 0.025, 0.08), 0.03, 0.004, 'accent', axis='z', parent=m1)
cyl('m1_shaft', (0, TY - 0.06, 0.05), 0.012, 0.2, 'chrome', axis='x', parent=m1)
box('m1_block', (-0.07, TY + 0.05, 0.045), (0.06, 0.05, 0.04), 'graphite', bevel=0.006, sub=1, parent=m1)
for k in range(6):
    y0 = TY - 0.07 + k * 0.028
    tube(f'm1_hose{k}', [(-0.1, y0, 0.06), (-0.05, y0 + 0.01, 0.075), (0.06, y0 - 0.005, 0.07), (0.1, y0 + 0.01, 0.04)],
         0.0055, 'accent' if k % 2 == 0 else 'hose', parent=m1)

# 03 記憶：腹部玻璃小窗後，4 層板、12 顆晶片
m2 = empty('mod2', (0, 1.1, 0.04), extras={**X(13, (0, -0.1, 0.42)), 'module': 2})
for k in range(4):
    yk = 1.075 + k * 0.017
    bd = empty(f'mem_board{k}', (0, yk, 0.04), parent=m2)
    box(f'mem_pcb{k}', (0, yk, 0.04), (0.12, 0.006, 0.08), 'pcb', parent=bd)
    for c in range(3):
        box(f'mem_chip{k}{c}', (-0.035 + c * 0.035, yk + 0.005, 0.045), (0.025, 0.004, 0.022), 'gold', parent=bd)
    box(f'mem_led{k}', (0, yk, 0.081), (0.1, 0.003, 0.003), 'accent', parent=bd)

# 04 雷達：右肩後方的碟形天線
m3 = empty('mod3', (0.1, 1.6, -0.21), extras={**X(5.5, (0.2, 0.35, -0.5)), 'module': 3})
cyl('m3_mast', (0.1, 1.57, -0.21), 0.01, 0.07, 'chrome', parent=m3)
dish = empty('radar_dish', (0.1, 1.61, -0.21), parent=m3)
me = bpy.data.meshes.new('dish')
bm = bmesh.new()
bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, radius=0.1)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > -0.065], context='VERTS')
bm.to_mesh(me)
bm.free()
d = new_obj('dish_bowl', me)
d.location = P(0.1, 1.61 + 0.08, -0.21)
mods(d, solid=0.004)
smooth(d, 180)
put(d, 'dish_bowl', 'shell', parent=dish)
for k in range(4):
    a = 2 * math.pi * k / 4
    tube(f'dish_strut{k}', [(0.1 + math.cos(a) * 0.06, 1.645, -0.21 + math.sin(a) * 0.06), (0.1, 1.69, -0.21)], 0.002, 'steel', parent=dish)
sphere('dish_tip', (0.1, 1.692, -0.21), 0.009, 'accent', parent=dish)
dish.rotation_euler = Euler((0.5, 0, -0.5))

# ---------- 四肢：外殼前面開一條槽，露出骨架、液壓桿、綠色線材 ----------
def limb(name, a, b, r_top, r_bot, order, out, spin, slot=0.8, bulge=0.25, peak=0.65):
    A, B = Vector(a), Vector(b)
    mid = (A + B) / 2
    L = (A - B).length
    d = (A - B).normalized()
    tilt = math.atan2(d.x, d.y)
    rot = Euler((0, tilt, 0))
    def rf(t):
        base = r_bot + (r_top - r_bot) * t
        bump = math.exp(-((t - peak) / 0.28) ** 2) * bulge * r_top
        end = min(1.0, t / 0.07, (1 - t) / 0.07) ** 0.5
        return (base + bump) * (0.82 + 0.18 * end)
    def solid():
        return prof_solid(tuple(mid), rot, L * 0.96, rf, depth=0.92)
    f = shell_split(f'{name}_front', solid, (0, 0, 1), True, 0.008, 'shell', cut=0.0,
                    extras=X(order, (out[0], out[1], out[2] + 0.18), (spin[0] - 0.8, spin[1], spin[2])))
    cut_with(f, lambda: box('c', (mid.x, mid.y, (r_top + r_bot) / 2 + 0.03), ((r_top + r_bot) / 2 * slot, L * 0.74, 0.14), None, bevel=0.012, sub=1, rot=rot))
    k = shell_split(f'{name}_back', solid, (0, 0, -1), True, 0.008, 'shell', cut=0.0,
                    extras=X(order + 0.4, (out[0], out[1], out[2] - 0.15), (spin[0] + 0.6, spin[1], spin[2])))
    rb = (r_top + r_bot) / 2
    bone = cyl(f'{name}_bone', tuple(mid), rb * 0.42, L * 0.95, 'graphite', rot=rot, seg=20,
               extras=X(order + 6, (out[0] * 1.6, out[1], out[2] * 0.3), (0, 0, spin[2] * 0.5)))
    # 槽裡看得到的：鍍鉻液壓桿＋石墨缸、兩條綠線、一條黑線
    for j, (sx, sz) in enumerate(((-0.35, 0.55), (0.35, 0.5))):
        px = Vector((sx * rb, 0, sz * rb))
        cyl(f'{name}_cyl{j}', tuple(mid + px + d * L * 0.18), rb * 0.17, L * 0.42, 'graphite', rot=rot, seg=16, parent=bone)
        cyl(f'{name}_rod{j}', tuple(mid + px - d * L * 0.2), rb * 0.09, L * 0.4, 'chrome', rot=rot, seg=12, parent=bone)
    for j, (sx, m) in enumerate(((-0.12, 'accent'), (0.12, 'accent'), (0.0, 'graphite'))):
        off = Vector((sx * rb, 0, 0.62 * rb))
        tube(f'{name}_cable{j}', [tuple(A + off), tuple(mid + off + Vector((sx * rb * 0.6, 0, 0.1 * rb))), tuple(B + off)], 0.0045, m, parent=bone)
    torus(f'{name}_band', tuple(A - d * 0.012), r_top * 0.97, 0.006, 'graphite', extras=X(order + 0.2, (out[0] * 1.2, out[1] + 0.05, out[2])))


def joint(name, pos, r, order, out, m='graphite', ring='chrome'):
    s = sphere(name, pos, r, m, extras=X(order, out))
    torus(f'{name}_ring', pos, r * 1.01, r * 0.1, ring, axis='x', parent=s)
    return s


for sx in (-1, 1):
    side = 'L' if sx < 0 else 'R'
    # 手臂
    limb(f'uarm{side}', (sx * 0.3, 1.46, 0), (sx * 0.355, 1.23, 0), 0.058, 0.044, 4 + (sx > 0) * 0.5, (sx * 0.38, 0.05, 0), (0, 0, sx * 0.7))
    joint(f'elbow{side}', (sx * 0.36, 1.2, 0), 0.038, 15.6, (sx * 0.42, -0.05, 0))
    limb(f'farm{side}', (sx * 0.365, 1.17, 0.005), (sx * 0.395, 0.95, 0.01), 0.05, 0.036, 6 + (sx > 0) * 0.5, (sx * 0.45, -0.08, 0.1), (0, 0, sx * 0.9))
    hand = empty(f'hand{side}', (sx * 0.405, 0.87, 0.01), extras=X(17, (sx * 0.4, -0.25, 0.1), (0.4, 0, sx * 0.8)))
    torus(f'wrist{side}', (sx * 0.398, 0.935, 0.01), 0.032, 0.008, 'graphite', parent=hand)
    cyl(f'wrist_c{side}', (sx * 0.4, 0.925, 0.01), 0.026, 0.02, 'chrome', parent=hand)
    box(f'palm{side}', (sx * 0.405, 0.875, 0.01), (0.034, 0.09, 0.085), 'graphite', bevel=0.012, sub=1, parent=hand)
    box(f'palm_cover{side}', (sx * 0.425, 0.88, 0.01), (0.008, 0.07, 0.068), 'shell', bevel=0.005, sub=1, parent=hand)
    for fz in range(4):
        z = -0.032 + fz * 0.021
        cyl(f'fing{side}{fz}a', (sx * 0.405, 0.805, z), 0.009, 0.05, 'chrome', parent=hand, seg=12, bevel=0.002)
        sphere(f'fing{side}{fz}j', (sx * 0.405, 0.778, z), 0.0105, 'graphite', parent=hand, seg=16)
        cyl(f'fing{side}{fz}b', (sx * 0.397, 0.752, z), 0.0085, 0.042, 'chrome', parent=hand, seg=12, bevel=0.002, rot=(0, sx * 0.25, 0))
    cyl(f'thumb{side}', (sx * 0.395, 0.84, 0.06), 0.0095, 0.05, 'chrome', parent=hand, seg=12, rot=(0.6, 0, 0))

    # 腿
    x = sx * 0.12
    joint(f'hip{side}', (sx * 0.13, 0.975, 0.0), 0.055, 22, (sx * 0.3, 0, 0))
    limb(f'thigh{side}', (x, 0.95, 0.0), (x * 1.04, 0.64, 0.0), 0.085, 0.056, 7 + (sx > 0) * 0.5, (sx * 0.32, 0, 0.1), (0, 0, sx * 0.8))
    joint(f'knee{side}', (x * 1.05, 0.605, 0.0), 0.052, 23, (sx * 0.32, 0, 0))
    limb(f'calf{side}', (x * 1.05, 0.57, 0.0), (x * 1.0, 0.19, 0.0), 0.062, 0.04, 8.5 + (sx > 0) * 0.5, (sx * 0.32, 0, 0.1), (0, 0, sx * 0.8))
    joint(f'ankle{side}', (x, 0.16, 0.0), 0.032, 24, (sx * 0.25, 0, 0), m='chrome', ring='graphite')
    foot = empty(f'foot{side}', (x, 0.0, 0.04), extras=X(24.5, (sx * 0.18, 0, 0.2)))
    box(f'sole{side}', (x, 0.016, 0.05), (0.105, 0.032, 0.27), 'rubber', bevel=0.03, sub=2, taper=(0.98, 0.98, 0.92, 0.95), parent=foot)
    box(f'shoe{side}', (x, 0.07, 0.045), (0.104, 0.1, 0.265), 'shell', bevel=0.045, sub=2, taper=(0.75, 0.45, 1.0, 1.0), parent=foot)
    box(f'heel{side}', (x, 0.075, -0.07), (0.104, 0.07, 0.05), 'graphite', bevel=0.015, sub=2, parent=foot)
    box(f'shoe_trim{side}', (x, 0.034, 0.05), (0.106, 0.008, 0.26), 'chrome', bevel=0.004, sub=2, parent=foot)
    box(f'shoe_stripe{side}', (x + sx * 0.048, 0.07, 0.06), (0.004, 0.01, 0.13), 'accent', parent=foot)

print('PARTS', COUNT['parts'])

# ---------- 匯出 ----------
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_extras=True, export_apply=True, export_yup=True,
                          export_cameras=False, export_lights=False)
print('EXPORTED', OUT)

# ---------- 預覽渲染 ----------
if PREVIEW:
    if PREVIEW_U > 0:
        # 預覽拆解：把每個零件照 off 推出去（只給自己看效果用）
        mx = max(o['order'] for o in bpy.data.objects if 'order' in o.keys())
        for o in bpy.data.objects:
            if 'order' in o.keys():
                e = max(0.0, min(1.0, (PREVIEW_U * (mx + 1.6) - o['order']) / 1.4))
                off = o['off']
                o.location = o.location + o.parent.matrix_world.inverted().to_3x3() @ (P(*off) * e) if o.parent else o.location
    w = bpy.data.worlds.new('w')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.78, 0.79, 0.81, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.9
    scene.world = w
    def area(name, pos, size, energy):
        l = bpy.data.lights.new(name, 'AREA')
        l.size = size
        l.energy = energy
        o = bpy.data.objects.new(name, l)
        scene.collection.objects.link(o)
        o.location = P(*pos)
        o.rotation_euler = (Vector((0, 0, 1.0)) - o.location).to_track_quat('-Z', 'Y').to_euler()
    area('key', (2.0, 4.0, 3.0), 3.0, 900)
    area('rim', (-2.5, 2.0, -2.0), 2.0, 500)
    area('fill', (-2.5, 1.2, 2.5), 3.0, 250)
    me = bpy.data.meshes.new('floor')
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=6)
    bm.to_mesh(me)
    bm.free()
    fl = new_obj('floor', me)
    fl.data.materials.append(mat('floormat', 'e4e6e9', 0.8))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam)
    cam.data.lens = 60
    cam.location = P(-1.7, 1.25, 4.3)
    cam.rotation_euler = (P(0, 0.98, 0) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam
    scene.render.engine = 'BLENDER_EEVEE'
    try:
        scene.eevee.use_raytracing = True
    except Exception:
        pass
    for mm in (MAT['glass'], MAT['visor']):
        mm.surface_render_method = 'BLENDED'
    MAT['glass'].node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = 0.12
    scene.render.resolution_x, scene.render.resolution_y = 1000, 1200
    scene.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
    print('RENDERED', PREVIEW)
