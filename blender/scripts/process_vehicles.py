"""Blender (bpy) vehicle pass: imports each processed vehicle GLB (decompressed copy), audits its materials / components,
and renders a studio preview set (front, side, rear, 3/4) with a shared studio rig. Writes blender/vehicles/report.json,
blender/renders/vehicles/*.jpg and a contact sheet. Usage: python3 process_vehicles.py <dir_with_glbs> [limit] [W H]"""
import bpy, sys, os, json, math, re, time
from mathutils import Vector
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
SRC=sys.argv[1]; OFF=int(os.environ.get('OFFSET','0')); VIEWS=os.environ.get('VIEWS','34').split(','); LIMIT=int(sys.argv[2]) if len(sys.argv)>2 else 999; SHADOWS=os.environ.get('SHADOWS','1')=='1'; W=int(sys.argv[3]) if len(sys.argv)>3 else 640; H=int(sys.argv[4]) if len(sys.argv)>4 else 360
OUT=os.path.join(ROOT,'blender','renders','vehicles'); os.makedirs(OUT,exist_ok=True); os.makedirs(os.path.join(ROOT,'blender','vehicles'),exist_ok=True)
CLS=[('glass',r'glass|window|windshield|windscreen|lens'),('tyre',r'tyre|tire|rubber'),('wheel',r'rim|wheel|alloy'),('chrome',r'chrome|mirror|trim|badge|logo|exhaust'),('light',r'light|lamp|headl|taill'),('interior',r'interior|seat|leather|dash|cabin|steer'),('brake',r'brake|caliper|disc|rotor'),('carbon',r'carbon'),('paint',r'paint|body|car_?paint|shell|exterior')]
def classify(name):
    n=name.lower()
    for k,rx in CLS:
        if re.search(rx,n): return k
    return 'other'
def setup_studio():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc=bpy.context.scene; sc.render.engine='BLENDER_EEVEE'; sc.render.resolution_x=W; sc.render.resolution_y=H; sc.render.image_settings.file_format='JPEG'; sc.render.image_settings.quality=88
    ev=sc.eevee
    for a,v in (('taa_render_samples',12),('use_shadows',SHADOWS),('use_raytracing',False),('use_volumetric_shadows',False),('shadow_ray_count',1),('shadow_step_count',2),('use_fast_gi',False),('use_gtao',False)):
        if hasattr(ev,a):
            try: setattr(ev,a,v)
            except Exception: pass
    try: sc.view_settings.view_transform='AgX'
    except Exception: pass
    w=bpy.data.worlds.new('studio'); sc.world=w; w.use_nodes=True; bg=w.node_tree.nodes['Background']; env=w.node_tree.nodes.new('ShaderNodeTexEnvironment')
    env.image=bpy.data.images.load(os.path.join(ROOT,'public','hdri','dusseldorf_bridge_1k.hdr')); w.node_tree.links.new(env.outputs[0],bg.inputs['Color']); bg.inputs['Strength'].default_value=0.7
    bpy.ops.mesh.primitive_plane_add(size=60,location=(0,0,0)); fl=bpy.context.active_object; fl.name='studio_floor'
    m=bpy.data.materials.new('floor'); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(0.07,0.075,0.075,1); b.inputs['Roughness'].default_value=0.35; fl.data.materials.append(m)
    for loc,e,sz in (((6,-5,6),700,5),((-6,-4,4),350,4),((0,7,5),400,6)):
        bpy.ops.object.light_add(type='AREA',location=loc); l=bpy.context.active_object; l.data.energy=e; l.data.size=sz; d=Vector((0,0,0.6))-Vector(loc); l.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
    bpy.ops.object.camera_add(); cam=bpy.context.active_object; sc.camera=cam; cam.data.lens=60; return cam
def bounds(objs):
    mn=Vector((1e9,)*3); mx=Vector((-1e9,)*3)
    for o in objs:
        for c in o.bound_box:
            v=o.matrix_world@Vector(c); mn=Vector(map(min,mn,v)); mx=Vector(map(max,mx,v))
    return mn,mx
def place_cam(cam,mn,mx,az,el=0.12,k=1.0):
    c=(mn+mx)/2; size=max((mx-mn).x,(mx-mn).y); dist=size*2.3*k
    cam.location=(c.x+math.cos(az)*dist*math.cos(el), c.y+math.sin(az)*dist*math.cos(el), c.z+dist*math.sin(el)+0.2)
    tgt=Vector((c.x,c.y,mn.z+(mx.z-mn.z)*0.45)); cam.rotation_euler=(tgt-cam.location).to_track_quat('-Z','Y').to_euler()
cam=setup_studio(); report=json.load(open(os.path.join(ROOT,'blender','vehicles','report.json'))) if os.path.exists(os.path.join(ROOT,'blender','vehicles','report.json')) else {}; files=sorted(f for f in os.listdir(SRC) if f.endswith('.glb'))[OFF:OFF+LIMIT]; t0=time.time()
for f in files:
    cid=f[:-4]; before=set(bpy.data.objects)
    try: bpy.ops.import_scene.gltf(filepath=os.path.join(SRC,f))
    except Exception as e: report[cid]={'status':'import_failed','error':str(e)[:120]}; continue
    objs=[o for o in bpy.data.objects if o not in before]; meshes=[o for o in objs if o.type=='MESH']
    mats={}; 
    for o in meshes:
        for s in o.material_slots:
            if s.material: mats[s.material.name]=classify(s.material.name)
    # Blender-side material pass for the preview: clearcoat on paint, physically based glass
    for n,k in mats.items():
        m=bpy.data.materials[n]
        if m.use_nodes and 'Principled BSDF' in m.node_tree.nodes:
            b=m.node_tree.nodes['Principled BSDF']
            if k=='paint':
                for key in ('Coat Weight','Clearcoat'):
                    if key in b.inputs: b.inputs[key].default_value=1.0
            if k=='glass':
                if 'Alpha' in b.inputs: b.inputs['Alpha'].default_value=min(b.inputs['Alpha'].default_value,0.35)
    for im in bpy.data.images:
        if im.size[0]>512: im.scale(512,max(1,int(im.size[1]*512/im.size[0])))
    tris_full=sum(len(o.data.polygons) for o in meshes)
    for o in meshes:   # preview-only decimation (the exported/runtime GLBs are untouched)
        if len(o.data.polygons)>6000:
            o.data=o.data.copy(); md=o.modifiers.new('d','DECIMATE'); md.ratio=max(0.04,6000/len(o.data.polygons)); bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier=md.name)
    mn,mx=bounds(meshes); ctr=(mn+mx)/2
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1,location=(ctr.x,ctr.y,mn.z+0.004)); blob=bpy.context.active_object; blob.scale=((mx-mn).x*0.55,(mx-mn).y*0.55,0.004); blob.name='contact_blob'
    bm_=bpy.data.materials.new('blob'); bm_.use_nodes=True; bm_.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(0.01,0.01,0.01,1); blob.data.materials.append(bm_); objs.append(blob)
    names=[o.name.lower() for o in objs]
    wheels=[n for n in names if re.search(r'wheel|rim|tyre|tire',n)]
    dims=mx-mn; tris=tris_full
    report[cid]={'status':'ok','meshes':len(meshes),'materials':len(mats),'material_classes':{k:sum(1 for v in mats.values() if v==k) for k in set(mats.values())},'wheel_named_objects':len(wheels),'tris':tris,'size_m':[round(dims.x,2),round(dims.y,2),round(dims.z,2)],'ground_offset_m':round(mn.z,3)}
    if True:
        for label,az in [x for x in (('34',-0.65),('front',-math.pi/2),('side',0.0),('rear',math.pi/2)) if x[0] in VIEWS]:
            place_cam(cam,mn,mx,az); bpy.context.scene.render.filepath=os.path.join(OUT,f'{cid}_{label}.jpg'); t1=time.time(); bpy.ops.render.render(write_still=True); print('  render',label,round(time.time()-t1,1),'s',flush=True)
    for o in objs: bpy.data.objects.remove(o)
    for blk in (bpy.data.meshes,bpy.data.materials,bpy.data.images):
        for x in list(blk):
            if x.users==0: blk.remove(x)
    print(f'{cid} {time.time()-t0:.0f}s',flush=True)
    json.dump(report,open(os.path.join(ROOT,'blender','vehicles','report.json'),'w'),indent=1)
