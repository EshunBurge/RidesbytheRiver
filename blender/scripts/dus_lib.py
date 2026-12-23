"""Shared helpers for the Rides by the River Blender pipeline (Blender 5.x, run headless via `python3 script.py` with the bpy module)."""
import bpy, bmesh, json, gzip, os, math, hashlib, random
from mathutils import Vector
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
TEX = os.path.join(ROOT, 'public', 'textures', 'dus')
GROUND_Y = 0.0      # promenade / Altstadt ground is the web world's y=0; LoD2 heights are re-based by -4.6 m (their local datum 30 m a.s.l. + 4.6 m)
WATER_Y = -1.7      # Rhine surface, metres below the promenade (approx. mean water level)
# Local frame: x = southwards, z = westwards (towards the Rhine), y up. One Blender unit = 1 m. Blender world axes are mapped at export (glTF +Y up).
# In Blender we keep (x, y_up->Z). Helper converts scene (x, y, z) -> Blender (x, -z?, y). We choose Blender X = x, Blender Y = -z, Blender Z = y so handedness is preserved.
def B(x, y, z): return (x, -z, y)
def load_local(): return json.load(open(os.path.join(ROOT, 'data-src', 'dus', 'dus_local.json')))
def load_lod2(): return json.load(gzip.open(os.path.join(ROOT, 'data-src', 'dus', 'lod2_aoi.json.gz')))
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
_img = {}
def image(path, srgb):
    k = (path, srgb)
    if k not in _img:
        import shutil
        uniq = os.path.join(ROOT, 'blender', '_tex'); os.makedirs(uniq, exist_ok=True)
        np_ = os.path.join(uniq, os.path.basename(os.path.dirname(path)) + '__' + os.path.basename(path))
        if not os.path.exists(np_): shutil.copyfile(path, np_)
        im = bpy.data.images.load(np_); im.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'; _img[k] = im
    return _img[k]
def pbr(name, tex, tile_m=2.0, tile_v=None, tint=(1, 1, 1, 1), rough_mul=1.0, normal=1.0, uv_scale=None):
    """Principled BSDF with Poly Haven diffuse / roughness / normal. UVs are authored in metres; tile_m is the physical size of one texture repeat."""
    if name in bpy.data.materials: return bpy.data.materials[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bs = nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(bs.outputs[0], out.inputs[0])
    uv = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.0 / tile_m, 1.0 / (tile_v or tile_m), 1.0); nt.links.new(uv.outputs['UV'], mp.inputs[0])
    def tx(fn, srgb):
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = image(os.path.join(TEX, tex, fn), srgb); n.interpolation = 'Smart'; nt.links.new(mp.outputs[0], n.inputs[0]); return n
    d = tx('diff.jpg', True); mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs[0].default_value = 1; mix.inputs[7].default_value = tint
    nt.links.new(d.outputs['Color'], mix.inputs[6]); nt.links.new(mix.outputs[2], bs.inputs['Base Color'])
    r = tx('rough.jpg', False); rm = nt.nodes.new('ShaderNodeMath'); rm.operation = 'MULTIPLY'; rm.inputs[1].default_value = rough_mul; nt.links.new(r.outputs['Color'], rm.inputs[0]); nt.links.new(rm.outputs[0], bs.inputs['Roughness'])
    n = tx('nor.jpg', False); nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = normal; nt.links.new(n.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs[0], bs.inputs['Normal'])
    return m
def flat(name, color, rough=0.5, metal=0.0, alpha=1.0, ior=1.45):
    if name in bpy.data.materials: return bpy.data.materials[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = color; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if alpha < 1: b.inputs['Alpha'].default_value = alpha
    return m
def mesh_obj(name, verts, faces, mats, face_mats=None, uvs=None, coll=None):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    for m in mats: me.materials.append(m)
    if face_mats is not None: me.polygons.foreach_set('material_index', face_mats)
    me.update()
    if uvs is not None:
        uvl = me.uv_layers.new(name='UVMap'); 
        for li, l in enumerate(me.loops): uvl.data[li].uv = uvs[l.vertex_index]
    ob = bpy.data.objects.new(name, me); (coll or bpy.context.scene.collection).objects.link(ob); return ob
def collection(name, parent=None):
    c = bpy.data.collections.new(name); (parent or bpy.context.scene.collection).children.link(c); return c
