"""LELU: one Blender job, run headless by plugins/world3dApi.ts when Blender is installed on the host.

  blender -b --factory-startup -noaudio --python-exit-code 1 -P blender_job.py -- <in.glb> <out> <job> <options json>

  tidy    weld corners, turn faces outward, thin the surface to `ratio`            -> GLB
  remesh  one closed even surface per object, `voxel` metres                       -> GLB
  round   bevel sharp edges by `width` metres                                      -> GLB
  render  path-traced picture (Cycles, processor) from the file's camera           -> PNG
Nothing here reads anything but the input file or writes anything but the output file.
"""
import json, math, sys
import bpy
from mathutils import Vector

src, out, job, raw = sys.argv[sys.argv.index("--") + 1:][:4]
opt = json.loads(raw)
num = lambda k, d, lo, hi: max(lo, min(hi, float(opt.get(k, d))))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
if not meshes:
    raise SystemExit("the file holds no surface")
before = sum(len(o.data.polygons) for o in meshes)


def modify(kind, **values):
    for o in meshes:
        m = o.modifiers.new("lelu", kind)
        for k, v in values.items():
            setattr(m, k, v)
        bpy.context.view_layer.objects.active = o
        with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]):
            bpy.ops.object.modifier_apply(modifier=m.name)


if job == "tidy":
    import bmesh
    for o in meshes:
        b = bmesh.new(); b.from_mesh(o.data)
        bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5); bmesh.ops.recalc_face_normals(b, faces=b.faces)
        b.to_mesh(o.data); b.free()
    ratio = num("ratio", 1.0, 0.02, 1.0)
    if ratio < 1:
        modify("DECIMATE", ratio=ratio)
elif job == "remesh":
    modify("REMESH", mode="VOXEL", voxel_size=num("voxel", 0.04, 0.005, 1.0))
elif job == "round":
    modify("BEVEL", width=num("width", 0.03, 0.001, 1.0), segments=3, limit_method="ANGLE", angle_limit=math.radians(35))
elif job == "render":
    s = bpy.context.scene
    s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = int(num("samples", 32, 4, 256)); s.cycles.use_denoising = True
    s.render.resolution_x = int(num("width", 640, 64, 1920)); s.render.resolution_y = int(num("height", 480, 64, 1920)); s.render.resolution_percentage = 100
    s.view_settings.view_transform = "AgX"
    cams = [o for o in s.objects if o.type == "CAMERA"]
    if cams:
        s.camera = cams[0]
    else:
        pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
        lo, hi = Vector(map(min, zip(*pts))), Vector(map(max, zip(*pts)))
        mid, size = (lo + hi) / 2, (hi - lo).length
        cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera")); s.collection.objects.link(cam)
        cam.location = mid + Vector((0.7, -1.0, 0.55)).normalized() * size * 1.7
        cam.rotation_euler = (mid - cam.location).to_track_quat("-Z", "Y").to_euler(); s.camera = cam
    w = bpy.data.worlds.new("World"); s.world = w; w.use_nodes = True
    c = str(opt.get("background", "#8a93a5")).lstrip("#")
    w.node_tree.nodes["Background"].inputs[0].default_value = tuple((int(c[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)) + (1,)
    if not any(o.type == "LIGHT" for o in s.objects):
        sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN")); sun.data.energy = 3; sun.rotation_euler = (0.8, 0.2, 0.6); s.collection.objects.link(sun)
    s.render.image_settings.file_format = "PNG"; s.render.filepath = out
    bpy.ops.render.render(write_still=True)
else:
    raise SystemExit(f"there is no job {job}")
if job != "render":
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True)
print("LELU-JOB " + json.dumps({"before": before, "after": sum(len(o.data.polygons) for o in meshes), "blender": bpy.app.version_string}))
