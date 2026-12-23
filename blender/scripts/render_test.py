import bpy, addon_utils
addon_utils.enable('cycles')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=(0,0,1)); bpy.ops.mesh.primitive_plane_add(size=10)
bpy.ops.object.light_add(type='SUN', location=(3,-3,5)); bpy.context.object.data.energy=4
bpy.ops.object.camera_add(location=(5,-5,3), rotation=(1.1,0,0.78)); bpy.context.scene.camera=bpy.context.object
s=bpy.context.scene
print("engines", [e.identifier for e in s.render.bl_rna.properties['engine'].enum_items])
s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=16; s.render.resolution_x=480; s.render.resolution_y=270
s.render.filepath='/home/claude/rides-by-the-river/blender/renders/test.png'; bpy.ops.render.render(write_still=True); print("rendered")
