"""Builds the street props + trees in Blender (bpy) and exports one GLB each to blender/props_out/ and saves
blender/environment/street_furniture.blend + vegetation.blend.
Poly Haven CC0 models (street_lamp_01, modular_street_seating, metal_trash_can, planter_box_01, outdoor_table_chair_set_01)
are imported, decimated and assembled; bollard, bike rack and railing are modelled here; trees are generated procedurally
(branching skeleton + alpha-cut leaf cards using a generated leaf texture)."""
import bpy, bmesh, math, random, os, sys
from mathutils import Vector, Matrix
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..')); PH='/home/claude/props'
OUT=os.path.join(ROOT,'blender','props_out'); os.makedirs(OUT,exist_ok=True)
def clear(): bpy.ops.wm.read_factory_settings(use_empty=True)
def imp(a):
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{PH}/{a}/{a}.gltf'); return [o for o in bpy.data.objects if o not in before and o.type=='MESH']
def apply_all(objs):
    for o in objs:
        bpy.context.view_layer.objects.active=o; o.select_set(True)
        if o.parent: 
            mw=o.matrix_world.copy(); o.parent=None; o.matrix_world=mw
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
def decimate(o,ratio):
    if ratio>=1: return
    m=o.modifiers.new('d','DECIMATE'); m.ratio=ratio; bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier=m.name)
def join(objs,name):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]; bpy.ops.object.join(); o=bpy.context.active_object; o.name=name; return o
def export(name,objs):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb',export_format='GLB',use_selection=True,export_yup=True,export_apply=True,export_image_format='JPEG',export_jpeg_quality=85)
def stats(o): return len(o.data.polygons)
def pbr_mat(name,col,rough=0.5,metal=0.0):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal; return m
def box(name,sx,sy,sz,loc,mat):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc); o=bpy.context.active_object; o.scale=(sx,sy,sz); o.name=name; bpy.ops.object.transform_apply(scale=True); o.data.materials.append(mat); return o
def cyl(name,r,h,loc,mat,rot=(0,0,0),v=16):
    bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=h,location=loc,rotation=rot,vertices=v); o=bpy.context.active_object; o.name=name; o.data.materials.append(mat)
    bpy.ops.object.transform_apply(rotation=True); return o
objs_all={}
# ---------------- Poly Haven based ----------------
clear()
o=imp('street_lamp_01'); apply_all(o); l=join(o,'lamp'); decimate(l,0.12); l.location=(0,0,0); objs_all['lamp']=l; print('lamp',stats(l))
parts=imp('modular_street_seating'); keep=['seat','seat_back','back_support_l','back_support_r','legs_single','legs_double','arm_rest_01','arm_rest_02','crossbar']
for p in parts:
    if p.name.split('.')[0] not in keep: bpy.data.objects.remove(p)
parts=[p for p in bpy.data.objects if p.type=='MESH' and p.name.split('.')[0] in keep and p.name!='lamp']
apply_all(parts); 
for p in parts: decimate(p,0.25)
b=join(parts,'bench'); b.location=(1.18,0,0); bpy.ops.object.transform_apply(location=True); objs_all['bench']=b; print('bench',stats(b))
bins=imp('metal_trash_can'); 
for p in list(bins):
    if 'rust' in p.name: bpy.data.objects.remove(p); bins.remove(p)
apply_all(bins); 
for p in bins: decimate(p,0.3)
bn=join(bins,'bin'); objs_all['bin']=bn; print('bin',stats(bn))
pl=imp('planter_box_01'); apply_all(pl); pb=join(pl,'planter'); decimate(pb,0.4); objs_all['planter']=pb; print('planter',stats(pb))
ts=imp('outdoor_table_chair_set_01'); apply_all(ts); tb=join(ts,'cafe_set'); decimate(tb,0.35); objs_all['cafe_set']=tb; print('cafe_set',stats(tb))
# ---------------- modelled here ----------------
dark=pbr_mat('iron_dark',(0.05,0.055,0.055),0.45,0.8); steel=pbr_mat('steel',(0.6,0.62,0.63),0.35,1.0)
bol=[cyl('b1',0.07,0.9,(0,0,0.45),dark,v=20)]; bol.append(cyl('b2',0.075,0.04,(0,0,0.9),steel,v=20)); bol.append(cyl('b3',0.073,0.05,(0,0,0.55),steel,v=20))
objs_all['bollard']=join(bol,'bollard')
rk=[]
for i in range(5):
    x=i*0.3
    rk.append(cyl(f'r{i}',0.018,0.8,(x,0,0.4),steel,v=8)); rk.append(cyl(f'rt{i}',0.018,0.14,(x,0,0.8),steel,rot=(math.pi/2,0,0),v=8))
    # inverted U hoop
for i in range(3):
    bpy.ops.mesh.primitive_torus_add(major_radius=0.3,minor_radius=0.017,major_segments=20,minor_segments=8,location=(i*0.9,0,0.32),rotation=(math.pi/2,0,0)); t=bpy.context.active_object; bpy.ops.object.transform_apply(rotation=True); t.data.materials.append(steel); rk.append(t)
for r in rk[:10]: bpy.data.objects.remove(r)
rk=rk[10:]
objs_all['bike_rack']=join(rk,'bike_rack')
rl=[cyl('rp',0.045,1.1,(0,0,0.55),dark,v=10), cyl('rt',0.03,2.0,(1.0,0,1.07),dark,rot=(0,math.pi/2,0),v=10), cyl('rm',0.02,2.0,(1.0,0,0.62),dark,rot=(0,math.pi/2,0),v=8), cyl('rp2',0.045,1.1,(2.0,0,0.55),dark,v=10)]
objs_all['railing']=join(rl,'railing')
bb=[Vector(c) for c in objs_all['bin'].bound_box]; cx=(min(v.x for v in bb)+max(v.x for v in bb))/2
for v in objs_all['bin'].data.vertices: v.co.x-=cx
# export all together into one scene file + individual GLBs
for n,o in objs_all.items(): o.name=n
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT,'blender','environment','street_furniture.blend'))
for n,o in objs_all.items():
    bb=[Vector(c) for c in o.bound_box]; print(n,[round(min(v[i] for v in bb),2) for i in range(3)],[round(max(v[i] for v in bb),2) for i in range(3)])
    export(n,[o])
