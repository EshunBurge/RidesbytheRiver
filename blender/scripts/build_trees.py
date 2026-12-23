"""Procedural broadleaf trees in Blender: branching skeleton (tapered 6-sided tubes) + alpha-cut leaf cards using a generated leaf atlas.
Writes blender/environment/vegetation.blend and blender/props_out/tree_{a..d}.glb (+ bark/leaf textures in blender/_tex)."""
import bpy, bmesh, math, random, os
from mathutils import Vector, Matrix
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..')); OUT=os.path.join(ROOT,'blender','props_out'); TEXD=os.path.join(ROOT,'blender','_tex'); os.makedirs(TEXD,exist_ok=True)
rng=random.Random(11)
# ---- textures ----
def leaf_atlas(path,S=512):
    im=Image.new('RGBA',(S*2,S*2),(0,0,0,0)); d=ImageDraw.Draw(im)
    def leaf(cx,cy,ang,L,W,col):
        pts=[]
        for t in np.linspace(0,1,24): pts.append((t*L, W*math.sin(math.pi*t)**0.8*(1-0.25*t)))
        pts+= [(x,-y) for x,y in reversed(pts)]
        c,s=math.cos(ang),math.sin(ang); P=[(cx+x*c-y*s, cy+x*s+y*c) for x,y in pts]
        d.polygon(P,fill=col)
        d.line([(cx,cy),(cx+L*0.95*c,cy+L*0.95*s)],fill=tuple(max(0,v-35) for v in col[:3])+(255,),width=3)
    for q in range(4):
        ox,oy=(q%2)*S,(q//2)*S; base=(rng.randint(70,95),rng.randint(120,150),rng.randint(40,60))
        # stem + 7-9 leaves
        sx,sy=ox+S*0.5,oy+S*0.94; d.line([(sx,sy),(sx,oy+S*0.35)],fill=(70,60,40,255),width=5)
        for k in range(rng.randint(7,9)):
            t=rng.random(); px,py=sx+(rng.random()-0.5)*6,sy-(S*0.58)*t
            side=1 if k%2 else -1; ang=-math.pi/2+side*rng.uniform(0.5,1.0)
            col=tuple(int(v*(0.85+0.3*rng.random())) for v in base)+(255,); leaf(px,py,ang,S*rng.uniform(0.26,0.36),S*rng.uniform(0.09,0.13),col)
        leaf(sx,oy+S*0.38,-math.pi/2,S*0.3,S*0.11,tuple(int(v*1.1) for v in base)+(255,))
    im=im.filter(ImageFilter.GaussianBlur(0.6)); im.save(path)
def bark(path,S=512):
    a=np.random.RandomState(3).rand(S,S//8).astype(np.float32); a=np.kron(a,np.ones((1,8)))
    from scipy.ndimage import gaussian_filter
    a=gaussian_filter(a,(14,1.2),mode='wrap'); a=(a-a.min())/(a.max()-a.min()); c=np.stack([55+a*45,44+a*34,34+a*26],-1).astype(np.uint8); Image.fromarray(c).save(path)
LEAF=os.path.join(TEXD,'tree_leaf_atlas.png'); BARK=os.path.join(TEXD,'tree_bark.jpg'); leaf_atlas(LEAF); bark(BARK)
def mats():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bm=bpy.data.materials.new('bark'); bm.use_nodes=True; n=bm.node_tree.nodes; b=n['Principled BSDF']; t=n.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(BARK); bm.node_tree.links.new(t.outputs[0],b.inputs['Base Color']); b.inputs['Roughness'].default_value=0.95
    lm=bpy.data.materials.new('leaf'); lm.use_nodes=True; n=lm.node_tree.nodes; b=n['Principled BSDF']; t=n.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(LEAF); lm.node_tree.links.new(t.outputs[0],b.inputs['Base Color']); lm.node_tree.links.new(t.outputs[1],b.inputs['Alpha']); b.inputs['Roughness'].default_value=0.6
    try: lm.blend_method='CLIP'
    except Exception: pass
    lm.use_backface_culling=False
    return bm,lm
def tube(bm_,p0,p1,r0,r1,sides=6):
    d=(p1-p0); L=d.length
    if L<1e-4: return
    z=d.normalized(); x=z.cross(Vector((0,0,1)) if abs(z.z)<0.95 else Vector((1,0,0))).normalized(); y=z.cross(x)
    ring=lambda c,r:[bm_.verts.new(c+(x*math.cos(a)+y*math.sin(a))*r) for a in [2*math.pi*i/sides for i in range(sides)]]
    A=ring(p0,r0); B=ring(p1,r1)
    for i in range(sides):
        j=(i+1)%sides; f=bm_.faces.new((A[i],A[j],B[j],B[i]))
        f.loops  # uv later
    return
def make_tree(name,H,spread,levels,leaf_size,n_leaf_per,seed,crown_h0):
    rr=random.Random(seed); bm_=bmesh.new(); tips=[]
    def grow(p,d,length,r,lev):
        n=5; q=p.copy(); dd=d.copy(); rad=r
        for i in range(n):
            dd=(dd+Vector((rr.uniform(-1,1),rr.uniform(-1,1),rr.uniform(-0.3,0.5)))*0.12*(1.0 if lev else 0.4)).normalized()
            if lev>0: dd.z=dd.z*0.9+0.04
            q2=q+dd*length/n; r2=rad*(1-0.9/n); tube(bm_,q,q2,rad,r2); q=q2; rad=r2
            if lev<levels and i>=1 and rr.random()<0.7:
                nb=rr.randint(1,2) if lev else rr.randint(2,3)
                for _ in range(nb):
                    a=rr.uniform(0,2*math.pi); el=rr.uniform(0.35,0.95)
                    nd=Vector((math.cos(a)*math.cos(el)*spread, math.sin(a)*math.cos(el)*spread, math.sin(el)*1.0)).normalized()
                    grow(q,nd,length*rr.uniform(0.55,0.75),rad*0.55,lev+1)
        if lev>=levels-1: tips.append((q.copy(),dd.copy()))
    # trunk (slightly bent) up to crown base, then crown branches
    trunk_len=H*crown_h0; p=Vector((0,0,0)); rad=H*0.015
    grow_start=p
    q=p
    for i in range(6):
        q2=q+Vector((rr.uniform(-0.04,0.04),rr.uniform(-0.04,0.04),trunk_len/6)); tube(bm_,q,q2,rad*(1-0.35*i/6),rad*(1-0.35*(i+1)/6),8); q=q2
    top=q
    for k in range(rr.randint(4,6)):
        a=2*math.pi*k/5+rr.uniform(-0.4,0.4); el=rr.uniform(0.6,1.1)
        grow(top,Vector((math.cos(a)*math.cos(el),math.sin(a)*math.cos(el),math.sin(el))),H*(1-crown_h0)*0.8,rad*0.55,1)
    grow(top,Vector((0,0,1)),H*(1-crown_h0)*0.7,rad*0.5,1)
    # flare at base
    tube(bm_,Vector((0,0,-0.05)),Vector((0,0,0.4)),rad*1.35,rad*1.0,8)
    me=bpy.data.meshes.new(name+'_wood'); bm_.to_mesh(me); bm_.free(); wood=bpy.data.objects.new(name+'_wood',me); bpy.context.collection.objects.link(wood)
    # bark UVs: cylindrical-ish by vertex position
    me.uv_layers.new(name='UVMap'); uv=me.uv_layers[0].data
    for poly in me.polygons:
        for li in poly.loop_indices:
            v=me.vertices[me.loops[li].vertex_index].co; uv[li].uv=((math.atan2(v.y,v.x)/(2*math.pi))*2, v.z*0.6)
    # leaf cards
    lb=bmesh.new(); uvl=lb.loops.layers.uv.new('UVMap')
    for (pt,dr) in tips:
        for _ in range(n_leaf_per):
            c=pt+Vector((rr.uniform(-1,1),rr.uniform(-1,1),rr.uniform(-0.8,1)))*leaf_size*0.9
            # keep crown roughly ellipsoidal: pull cards toward outward
            s=leaf_size*rr.uniform(0.75,1.25)
            nrm=Vector((rr.uniform(-1,1),rr.uniform(-1,1),rr.uniform(-0.2,1))).normalized(); t=nrm.cross(Vector((0,0,1)) if abs(nrm.z)<0.9 else Vector((1,0,0))).normalized(); bt=nrm.cross(t)
            ang=rr.uniform(0,2*math.pi); t2=t*math.cos(ang)+bt*math.sin(ang); b2=nrm.cross(t2)
            vs=[lb.verts.new(c+t2*(sx*s*0.5)+b2*(sy*s)) for sx,sy in ((-1,0),(1,0),(1,1),(-1,1))]
            f=lb.faces.new(vs); q=rr.randint(0,3); ox,oy=(q%2)*0.5,(q//2)*0.5
            for lp,(u,v) in zip(f.loops,((0,0),(1,0),(1,1),(0,1))): lp[uvl].uv=(ox+u*0.5,oy+v*0.5)
    me2=bpy.data.meshes.new(name+'_leaves'); lb.to_mesh(me2); lb.free(); leaves=bpy.data.objects.new(name+'_leaves',me2); bpy.context.collection.objects.link(leaves)
    return wood,leaves
bm_,lm=mats()
LOD=os.environ.get('LOD')=='1'
specs={'tree_a':dict(H=11,spread=1.5,levels=3,leaf_size=1.5,n_leaf_per=46,seed=3,crown_h0=0.32),
       'tree_b':dict(H=15,spread=0.9,levels=3,leaf_size=1.35,n_leaf_per=46,seed=8,crown_h0=0.28),
       'tree_c':dict(H=7,spread=1.3,levels=3,leaf_size=0.95,n_leaf_per=46,seed=21,crown_h0=0.3),
       'tree_d':dict(H=9.5,spread=1.9,levels=3,leaf_size=1.35,n_leaf_per=46,seed=5,crown_h0=0.36)}
if LOD:
    specs={k+'_lod':dict(v,levels=2,n_leaf_per=15,leaf_size=v['leaf_size']*1.9) for k,v in specs.items()}
objs={}
for k,sp in specs.items():
    w,l=make_tree(k,**sp); w.data.materials.append(bm_); l.data.materials.append(lm); objs[k]=(w,l)
    print(k,'wood tris',sum(len(p.vertices)-2 for p in w.data.polygons),'leaf tris',len(l.data.polygons)*2)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT,'blender','environment','vegetation_lod.blend' if LOD else 'vegetation.blend'))
for k,(w,l) in objs.items():
    for o in bpy.context.selected_objects: o.select_set(False)
    w.select_set(True); l.select_set(True); bpy.context.view_layer.objects.active=w
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{k}.glb',export_format='GLB',use_selection=True,export_yup=True,export_apply=True,export_image_format='AUTO')
