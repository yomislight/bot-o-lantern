# prep_acc.py: Blender --background --python prep_acc.py -- <in.glb> <out.glb> <id> <slot> <preview.png>
# slot: back | head_top | hand
import bpy, bmesh, sys, os
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if len(argv) != 5 or argv[3] not in ('back', 'head_top', 'hand'):
    raise SystemExit("usage: -- <in.glb> <out.glb> <id> <back|head_top|hand> <preview.png>")
src, dst, asset_id, slot, preview = argv

def bbox(vs):
    return (Vector(tuple(min(v[i] for v in vs) for i in range(3))),
            Vector(tuple(max(v[i] for v in vs) for i in range(3))))

def tri_count(m):
    return sum(len(p.vertices) - 2 for p in m.polygons)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH'] or sys.exit("no mesh in GLB")
for o in meshes:
    o.data.transform(o.matrix_world); o.parent, o.matrix_world = None, Matrix.Identity(4)
[bpy.data.objects.remove(o, do_unlink=True) for o in list(bpy.context.scene.objects) if o.type != 'MESH']
root = meshes[0]
with bpy.context.temp_override(active_object=root, selected_editable_objects=meshes):
    bpy.ops.object.join()
me = root.data

bm = bmesh.new(); bm.from_mesh(me)
par = {v.index: v.index for v in bm.verts}
def find(i):
    while par[i] != i:
        par[i] = par[par[i]]; i = par[i]
    return i
for f in bm.faces:
    ids = [v.index for v in f.verts]
    for j in ids[1:]:
        par[find(j)] = find(ids[0])
groups = {}
for f in bm.faces:
    groups.setdefault(find(f.verts[0].index), []).append(f)
def island_bbox(faces):
    vs = [v.co for f in faces for v in f.verts]
    return bbox(vs)

# Keep the largest island always. Drop an island only if it is tiny (<2% of faces)
# AND its centre lies far from the main cluster, so separate frame bars survive.
main = max(groups.values(), key=len)
main_mn, main_mx = island_bbox(main)
main_c = (main_mn + main_mx) / 2
main_d = max(main_mx - main_mn)
total = len(bm.faces)
small = []
for g in groups.values():
    if g is main or len(g) >= 0.02 * total:
        continue
    mn, mx = island_bbox(g)
    if ((mn + mx) / 2 - main_c).length > 0.6 * main_d:
        small.extend(g)
if len(small) >= total:  # guard: never remove everything
    small = []
bmesh.ops.delete(bm, geom=small, context='FACES')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
bm.to_mesh(me); bm.free()

n = tri_count(me)
if n > 10000:
    mod = root.modifiers.new('dec', 'DECIMATE')
    mod.decimate_type, mod.ratio = 'COLLAPSE', 10000 / n
    with bpy.context.temp_override(active_object=root, object=root):
        bpy.ops.object.modifier_apply(modifier=mod.name)
for p in me.polygons:
    p.use_smooth = True
for img in bpy.data.images:
    if max(img.size) > 1024:
        img.scale(1024, 1024)
    img.file_format = 'JPEG'

mn, mx = bbox([v.co for v in me.vertices])
me.transform(Matrix.Scale(1.0 / max(mx - mn), 4))
mn, mx = bbox([v.co for v in me.vertices])
c = (mn + mx) / 2
anchor = {'back': c, 'head_top': Vector((c.x, c.y, mn.z)), 'hand': Vector((c.x, c.y, mx.z))}[slot]
me.transform(Matrix.Translation(-anchor))
root["slot"], root["id"] = slot, asset_id

bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_extras=True,
                          export_image_format='JPEG', use_selection=False)

scene = bpy.context.scene
eevee = bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items
scene.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in eevee else 'BLENDER_EEVEE_NEXT'
scene.render.resolution_x = scene.render.resolution_y = 400
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = preview
scene.world = bpy.data.worlds.new('grey'); scene.world.color = (0.5, 0.5, 0.5)
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy, sun.location = 3, (2, -2, 3)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.location = c + Vector((1.6, -2.0, 1.0))
cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
scene.collection.objects.link(sun); scene.collection.objects.link(cam)
scene.camera = cam
bpy.ops.render.render(write_still=True)

print(f"tris={tri_count(me)} size={os.path.getsize(dst)} bytes")
