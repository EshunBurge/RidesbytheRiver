import bpy, sys
print("BLENDER", bpy.app.version_string, "python", sys.version.split()[0])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_cube_add(size=2)
print("objects:", [o.name for o in bpy.data.objects])
print("gltf exporter:", hasattr(bpy.ops.export_scene, 'gltf'), "| engines:", [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items])
