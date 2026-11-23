# 用法：Blender --background --python render_glb.py -- <in.glb> <out_prefix>
# 把模型縮到身高 1.86 m、腳踩地，渲染正面、四分之三、側面三張。
import bpy, sys, math
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]
GLB, OUT = a[0], a[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=GLB)
objs = [o for o in sc.objects if o.type == 'MESH']
bpy.context.view_layer.update()
pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
print('BBOX', mn, mx, 'TRIS', sum(len(o.data.polygons) for o in objs))
root = bpy.data.objects.new('root', None); sc.collection.objects.link(root)
for o in sc.objects:
    if o.parent is None and o is not root:
        o.parent = root
s = 1.86 / (mx.z - mn.z)
root.scale = (s, s, s)
root.location = (-(mn.x + mx.x) / 2 * s, -(mn.y + mx.y) / 2 * s, -mn.z * s)
w = bpy.data.worlds.new('w'); w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.78, 0.79, 0.81, 1); sc.world = w
def area(n, loc, size, e):
    l = bpy.data.lights.new(n, 'AREA'); l.size = size; l.energy = e
    o = bpy.data.objects.new(n, l); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector((0, 0, 1)) - o.location).to_track_quat('-Z', 'Y').to_euler()
area('key', (2, -3, 4), 3, 900); area('rim', (-2.5, 2, 2), 2, 500); area('fill', (-2.5, -2.5, 1.2), 3, 250)
bpy.ops.mesh.primitive_plane_add(size=12)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.lens = 60
sc.render.engine = 'BLENDER_EEVEE'
sc.render.resolution_x, sc.render.resolution_y = 900, 1200
for name, az in (('front', 0), ('34', -0.55), ('side', -1.57)):
    d = 4.6
    cam.location = (math.sin(az) * d, -math.cos(az) * d, 1.05)
    cam.rotation_euler = (Vector((0, 0, 0.93)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'{OUT}_{name}.png'
    bpy.ops.render.render(write_still=True)
print('DONE')
