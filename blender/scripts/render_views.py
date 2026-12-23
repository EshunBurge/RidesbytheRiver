"""Render preview images of a .blend: python3 render_views.py <blend> <out_prefix> [view ...]  (views: promenade, altstadt, aerial, river)"""
import sys, os, math, bpy
sys.path.insert(0, os.path.dirname(__file__)); from dus_lib import *
blend, prefix = sys.argv[1], sys.argv[2]; views = sys.argv[3:] or ['promenade', 'altstadt', 'aerial']
bpy.ops.wm.open_mainfile(filepath=blend); sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x = 1280; sc.render.resolution_y = 720
try: sc.eevee.taa_render_samples = 24
except Exception: pass
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'None'
V = dict(promenade=((0, 8, GROUND_Y + 1.65), (80, 30, GROUND_Y + 5)), altstadt=((10, 6, GROUND_Y + 1.65), (-10, -120, GROUND_Y + 12)), river=((0, 6, GROUND_Y + 1.65), (0, 300, GROUND_Y + 6)),
         aerial=((-250, 250, 150), (60, -80, 10)))
cam = bpy.data.cameras.new('cam'); cam.lens = 24 if True else 35; co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
for v in views:
    (cx, cz, cy), (tx, tz, ty) = V[v]; co.location = B(cx, cy, cz); d = Vector(B(tx, ty, tz)) - Vector(B(cx, cy, cz)); co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'{prefix}_{v}.png'; bpy.ops.render.render(write_still=True); print('rendered', v)
