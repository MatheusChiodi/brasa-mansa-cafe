"""Morning light in a small cafe: the room that the props reflect. Saves an equirectangular HDR."""
import math
import sys

import bpy

from common import out, reset

width = int(sys.argv[1]) if len(sys.argv) > 1 else 1024
reset()
scene = bpy.context.scene


def material(name, color, rough=0.8, emit=0.0, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*color, 1)
        b.inputs["Emission Strength"].default_value = emit
    return m


def box(name, centre, size, mat):
    bpy.ops.mesh.primitive_cube_add(size=1, location=centre, scale=size)
    o = bpy.context.object
    o.name = name
    o.data.materials.append(mat)
    return o


wall = material("wall", (0.70, 0.61, 0.48))
lower = material("lower", (0.30, 0.19, 0.12))
wood = material("wood", (0.24, 0.12, 0.055), 0.45)
dark = material("dark", (0.045, 0.03, 0.025), 0.5)
ceiling = material("ceiling", (0.78, 0.74, 0.67))
frame = material("frame", (0.62, 0.56, 0.46), 0.5)
steel = material("steel", (0.7, 0.68, 0.64), 0.25, metal=1)

# Metres; the camera sits where the props are, table top just under it. Window at -x and +y (behind the table).
box("floor", (0, 0, -0.95), (7, 6, 0.1), dark)
box("ceil", (0, 0, 2.05), (7, 6, 0.1), ceiling)
box("table", (0.1, 0.05, -0.17), (1.9, 1.0, 0.05), wood)
box("right", (3.4, 0, 0.5), (0.1, 6, 3), wall)
box("front", (0, -2.9, 0.5), (7, 0.1, 3), wall)
box("frontLow", (0, -2.84, -0.45), (7, 0.05, 1.0), lower)
box("backL", (1.55, 1.7, 0.5), (3.7, 0.1, 3), wall)
box("backLow", (0, 1.7, -0.5), (7, 0.12, 0.9), lower)

# Two tall windows: one left, one back-left. Real panes give the reflections their shape.


def window(centre, along_y, w, h, cols, rows, sky):
    cx, cy, cz = centre
    dims = lambda a, t, z: (t, a, z) if along_y else (a, t, z)
    at = lambda a, z, off=0: (cx + off, cy + a, cz + z) if along_y else (cx + a, cy + off, cz + z)
    out_dir = math.copysign(0.12, cx if along_y else cy)
    m = bpy.data.materials.new("sky")
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    e, g, r, tc, sep = (t.nodes.new("ShaderNode" + k) for k in ("Emission", "OutputMaterial", "ValToRGB", "TexCoord", "SeparateXYZ"))
    t.links.new(tc.outputs["Generated"], sep.inputs[0])
    t.links.new(sep.outputs["Z"], r.inputs[0])
    r.color_ramp.elements[0].color = (0.42, 0.36, 0.24, 1)
    r.color_ramp.elements[1].color = (0.95, 0.93, 0.92, 1)
    mid = r.color_ramp.elements.new(0.34)
    mid.color = (1.0, 0.84, 0.62, 1)
    t.links.new(r.outputs[0], e.inputs[0])
    e.inputs[1].default_value = sky
    t.links.new(e.outputs[0], g.inputs[0])
    box("glass", at(0, 0, out_dir), dims(w, 0.01, h), m)
    for i in range(cols + 1):
        thick = 0.075 if i in (0, cols) else 0.032
        box("mv", at(-w / 2 + w * i / cols, 0), dims(thick, 0.07, h), frame)
    for j in range(rows + 1):
        thick = 0.075 if j in (0, rows) else 0.032
        box("mh", at(0, -h / 2 + h * j / rows), dims(w, 0.07, thick), frame)


window((-3.0, 0.35, 0.62), True, 2.1, 1.9, 3, 4, 17)
window((-1.45, 1.7, 0.72), False, 1.5, 1.7, 2, 4, 11)
box("leftBelow", (-3.05, 0, -0.65), (0.1, 6, 0.65), wall)
box("leftAbove", (-3.05, 0, 1.82), (0.1, 6, 0.5), wall)
box("leftA", (-3.05, -1.85, 0.5), (0.1, 2.3, 3), wall)
box("leftB", (-3.05, 2.1, 0.5), (0.1, 1.4, 3), wall)
box("backR", (-2.7, 1.72, 0.5), (0.9, 0.1, 3), wall)
box("backTop", (-1.45, 1.72, 1.85), (1.7, 0.1, 0.5), wall)

# Shelves, jars, lamp and machine: darker shapes that break up the walls.
for k, z in enumerate((0.25, 0.75, 1.2)):
    box("shelf", (1.0, -2.65, z), (3.2, 0.3, 0.04), wood)
    for i in range(9):
        tone = [(0.35, 0.13, 0.05), (0.75, 0.65, 0.5), (0.09, 0.05, 0.03), (0.5, 0.2, 0.08), (0.2, 0.25, 0.14)][(i * 3 + k) % 5]
        box("jar", (-0.4 + i * 0.35, -2.65, z + 0.13), (0.15, 0.14, 0.18 + 0.05 * ((i + k) % 3)), material("j", tone, 0.4))
box("machine", (2.7, -1.2, 0.1), (0.6, 1.1, 0.55), steel)
box("counter", (2.8, -0.6, -0.55), (0.9, 3.0, 0.8), wood)
for x in (-0.9, 1.1):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.11, location=(x, -1.1, 1.25))
    bpy.context.object.data.materials.append(material("lamp", (1.0, 0.62, 0.30), emit=14))
    bpy.ops.mesh.primitive_cone_add(radius1=0.24, radius2=0.05, depth=0.2, location=(x, -1.1, 1.42))
    bpy.context.object.data.materials.append(material("shade", (0.62, 0.16, 0.05), 0.4))

scene.render.engine = "CYCLES"
scene.cycles.samples = 96
scene.cycles.use_denoising = True
scene.cycles.sample_clamp_indirect = 8
scene.cycles.max_bounces = 7
scene.world = bpy.data.worlds.new("w")
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
scene.collection.objects.link(cam)
cam.data.type = "PANO"
cam.data.panorama_type = "EQUIRECTANGULAR"
cam.data.clip_start = 0.01
# Looking down +y in Blender is -z on the page; three.js centres equirect maps on +x.
cam.location = (0.15, -0.05, 0.02)
cam.rotation_euler = (math.pi / 2, 0, -math.pi / 2)
scene.camera = cam
scene.render.resolution_x, scene.render.resolution_y = width, width // 2
scene.render.image_settings.file_format = "HDR"
scene.render.filepath = out("room.hdr")
bpy.ops.render.render(write_still=True)
scene.render.image_settings.file_format = "JPEG"
scene.view_settings.exposure = -1
bpy.data.images["Render Result"].save_render(out("room.jpg"))
