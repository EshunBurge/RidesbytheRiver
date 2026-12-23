"""Export the environment .blend to web GLB chunks. python3 export_environment.py [out_dir]
Chunks: one glTF per 150 m cell of buildings (Buildings_LOD2), plus Ground and Quay. Water is excluded: the browser renders its own water shader."""
import sys, os, re, collections, bpy
sys.path.insert(0, os.path.dirname(__file__)); from dus_lib import *
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'public', 'models', 'environment', 'dus_raw')
os.makedirs(out, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=os.path.join(ROOT, 'blender', 'environment', 'rhine_waterfront.blend'))
def export(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, name + '.gltf'), export_format='GLTF_SEPARATE', use_selection=True, export_apply=True, export_yup=True, export_texcoords=True, export_normals=True,
                              export_materials='EXPORT', export_image_format='JPEG', export_jpeg_quality=88, export_lights=False, export_cameras=False, export_extras=False)
cells = collections.defaultdict(list)
for o in bpy.data.collections['Buildings_LOD2'].objects:
    m = re.match(r'Bld_(-?\d+)_(-?\d+)_', o.name); cells[(int(m[1]), int(m[2]))].append(o)
for (ci, cj), objs in sorted(cells.items()): export(objs, f'bld_{ci}_{cj}')
export(list(bpy.data.collections['Ground'].objects), 'ground'); export(list(bpy.data.collections['Quay'].objects), 'quay')
print('cells', len(cells))
