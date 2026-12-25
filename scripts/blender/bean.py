"""Coffee bean: S-shaped crease, folded lips, wrinkled skin. High mesh baked onto two light ones."""
import bpy
import numpy as np
from PIL import Image

from common import decimate, fbm3, from_blender, out, reset, to_blender, write_glb

reset()


def surface(n_u, n_v):
    u = np.linspace(0, np.pi, n_u)
    v = np.linspace(0, 2 * np.pi, n_v, endpoint=False)
    uu, vv = np.meshgrid(u, v, indexing="ij")
    p = np.stack([np.cos(uu), np.sin(uu) * np.sin(vv), np.sin(uu) * np.cos(vv)], -1).reshape(-1, 3)
    i, j = np.meshgrid(np.arange(n_u - 1), np.arange(n_v), indexing="ij")
    a, b = i * n_v + j, i * n_v + (j + 1) % n_v
    c, d = a + n_v, b + n_v
    return p, np.concatenate([np.stack([a, b, c], -1), np.stack([b, d, c], -1)]).reshape(-1, 3)


def shape(s):
    """Unit sphere -> bean. Also returns the crease mask."""
    x, y, z = s.T
    px = 0.56 * np.sign(x) * np.abs(x) ** 0.96
    pz = 0.405 * z * (1 - 0.10 * x)
    up = 0.335 * np.clip(y, 0, 1) ** 0.92
    down = -0.135 * np.clip(-y, 0, 1) ** 0.55
    p = np.stack([px, np.where(y >= 0, up, down), pz], 1)
    t = px / 0.56
    centre = 0.052 * np.sin(t * 2.7) + 0.012 * np.sin(t * 7 + 1)
    d = pz - centre
    below = np.clip(-y * 3.2, 0, 1)
    ends = np.clip((1.02 - np.abs(t)) * 7, 0, 1)
    width = 0.021 + 0.013 * np.cos(t * 1.5)
    crease = np.exp(-np.abs(d / width) ** 2.4) * ends * below
    lips = np.exp(-((np.abs(d) - 0.115) / 0.075) ** 2) * below * (1 - t**2)
    roll = np.exp(-((np.abs(d) - width * 1.9) / 0.022) ** 2) * below * ends
    p[:, 1] += 0.135 * crease - 0.034 * lips - 0.008 * roll
    n = s / np.array([0.56, 0.33, 0.4])
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    low = fbm3(s * 1.7 + 4, 2, 3) * 0.022
    wrinkle = fbm3(s * np.array([5, 13, 13]) + 1, 4, 9) * 0.0075
    pits = -np.clip(fbm3(s * 11, 3, 21) - 0.34, 0, 1) * 0.016
    p += n * (low + (wrinkle + pits) * (1 - 0.6 * crease))[:, None]
    return p, crease


def unwrap(obj):
    """Top and bottom as two islands, seam at the waist."""
    mesh = obj.data
    layer = mesh.uv_layers.new(name="UVMap")
    co = np.array([v.co[:] for v in mesh.vertices])
    for poly in mesh.polygons:
        cx, cy, cz = np.mean([co[i] for i in poly.vertices], axis=0)
        # The crease rises above the waist, so height alone would send its floor to the top island.
        top = cz > -0.012 and (cz > 0.06 or (cx / 0.56) ** 2 + (cy / 0.405) ** 2 > 0.72)
        for li, vi in zip(poly.loop_indices, poly.vertices):
            x, y, z = co[vi]
            # Spread the steep sides so they keep texel density.
            r = np.hypot(x / 0.6, y / 0.45)
            h = abs(z + 0.012) / (0.33 if top else 0.15)
            k = 1 + 0.14 * (1 - min(1, h)) * min(1, r)
            layer.data[li].uv = (0.5 + x / 1.42 * k, (0.755 if top else 0.245) + y / 2.12 * k)


sphere, faces = surface(420, 640)
points, crease = shape(sphere)
high = to_blender("high", points, faces)
for poly in high.data.polygons:
    poly.use_smooth = True
attr = high.data.color_attributes.new("mask", "FLOAT_COLOR", "POINT")
mottle = fbm3(sphere * 3.1 + 9, 4, 5) * 0.5 + 0.5
streak = fbm3(sphere * np.array([4, 22, 22]), 3, 8) * 0.5 + 0.5
attr.data.foreach_set("color", np.stack([crease, mottle, streak, np.ones_like(crease)], 1).astype(np.float32).reshape(-1))

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 48
scene.world = bpy.data.worlds.new("w")

parts = []
for name, tris in (("bean", 1500), ("beanLow", 420)):
    base, base_faces = surface(90, 130)
    p, _ = shape(base)
    low = to_blender(name, p, base_faces)
    bpy.context.view_layer.objects.active = low
    # Weld the poles before collapsing.
    mod = low.modifiers.new("w", "WELD")
    mod.merge_threshold = 0.0008
    bpy.ops.object.modifier_apply(modifier="w")
    decimate(low, tris)
    for poly in low.data.polygons:
        poly.use_smooth = True
    unwrap(low)
    parts.append(low)

size = 1024
low = parts[0]
mat = bpy.data.materials.new("m")
mat.use_nodes = True
tree = mat.node_tree
image_node = tree.nodes.new("ShaderNodeTexImage")
tree.nodes.active = image_node
low.data.materials.append(mat)
hm = bpy.data.materials.new("h")
hm.use_nodes = True
ht = hm.node_tree
attr_node = ht.nodes.new("ShaderNodeAttribute")
attr_node.attribute_name = "mask"
emit = ht.nodes.new("ShaderNodeEmission")
ht.links.new(attr_node.outputs["Color"], emit.inputs["Color"])
ht.links.new(emit.outputs[0], ht.nodes["Material Output"].inputs["Surface"])
high.data.materials.append(hm)

bpy.ops.object.select_all(action="DESELECT")
high.select_set(True)
low.select_set(True)
bpy.context.view_layer.objects.active = low
parts[1].hide_render = True


def bake(kind):
    image = bpy.data.images.new(kind, size, size, float_buffer=True)
    image.colorspace_settings.name = "Non-Color"
    image_node.image = image
    bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=0.05, max_ray_distance=0.09, margin=12)
    a = np.array(image.pixels[:], dtype=np.float32).reshape(size, size, 4)[::-1, :, :3]
    return np.clip(a, 0, 1)


normal, mask, ao = bake("NORMAL"), bake("EMIT"), bake("AO")
Image.fromarray((normal * 255).astype(np.uint8)).save(out("bean_nor.png"))
packed = np.stack([ao[..., 0], mask[..., 0], mask[..., 1] * 0.5 + mask[..., 2] * 0.5], -1)
Image.fromarray((packed * 255).astype(np.uint8)).save(out("bean_mask.png"))
write_glb(out("bean.glb"), [from_blender(o, o.name) for o in parts])
