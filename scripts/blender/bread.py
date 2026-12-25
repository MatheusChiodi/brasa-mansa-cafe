"""Pao de queijo: cracked, blistered crust. Colour and normals baked in Cycles."""
import bpy
import numpy as np
from PIL import Image

from common import decimate, fbm3, from_blender, out, reset, to_blender, write_glb

reset()
n_u, n_v = 380, 640
u = np.linspace(0, np.pi, n_u)
v = np.linspace(0, 2 * np.pi, n_v)


def build(n_u, n_v):
    u, v = np.meshgrid(np.linspace(0, np.pi, n_u), np.linspace(0, 2 * np.pi, n_v), indexing="ij")
    s = np.stack([np.sin(u) * np.cos(v), np.cos(u), np.sin(u) * np.sin(v)], -1).reshape(-1, 3)
    i, j = np.meshgrid(np.arange(n_u - 1), np.arange(n_v - 1), indexing="ij")
    a = i * n_v + j
    f = np.concatenate([np.stack([a, a + 1, a + n_v], -1), np.stack([a + 1, a + n_v + 1, a + n_v], -1)]).reshape(-1, 3)
    uv = np.stack([v / (2 * np.pi), 1 - u / np.pi], -1).reshape(-1, 2)
    return s, f, uv


def shape(s):
    warp = np.stack([fbm3(s * 2.2 + k * 7, 3, k) for k in range(3)], 1) * 0.35
    ridge = 1 - np.abs(fbm3((s + warp) * 2.3 + 3, 3, 40))
    crack = np.clip((ridge - 0.945) / 0.055, 0, 1) * np.clip(s[:, 1] * 1.6 + 0.35, 0, 1)
    blister = np.clip(fbm3(s * 8, 3, 6), 0, 1)
    low = fbm3(s * 1.5 + 2, 2, 4)
    r = 1 + 0.10 * low + 0.045 * blister - 0.075 * crack + 0.012 * fbm3(s * 26, 3, 8)
    p = s * r[:, None] * np.array([2.35, 1.95, 2.35])
    floor = -1.18
    under = p[:, 1] < floor
    p[under, 1] = floor + (p[under, 1] - floor) * 0.06
    p[:, 1] -= p[:, 1].min()
    return p, crack, blister, low


s, f, uv = build(n_u, n_v)
p, crack, blister, low = shape(s)
high = to_blender("high", p, f)
for q in high.data.polygons:
    q.use_smooth = True
heat = np.clip(0.42 + 0.35 * s[:, 1] + 0.5 * fbm3(s * 3 + 5, 4, 12) + 0.55 * blister - 0.8 * crack, 0, 1)
heat = np.maximum(heat, np.clip((0.35 - p[:, 1]) * 2.2, 0, 1) * 0.95)
stops = np.array([[0.93, 0.80, 0.52], [0.90, 0.68, 0.33], [0.78, 0.47, 0.17], [0.50, 0.24, 0.08]])
x = heat * 3
i = np.clip(x.astype(int), 0, 2)
c = stops[i] + (stops[i + 1] - stops[i]) * (x - i)[:, None]
c *= (1 + 0.06 * fbm3(s * 30, 3, 31))[:, None]
Image.fromarray((np.clip(c, 0, 1).reshape(n_u, n_v, 3) * 255).astype(np.uint8)).resize((512, 512), 3).save(out("bread_diff.png"))

s2, f2, uv2 = build(60, 90)
low_obj = to_blender("bread", shape(s2)[0], f2)
layer = low_obj.data.uv_layers.new(name="UVMap")
layer.data.foreach_set("uv", uv2[f2.reshape(-1)].astype(np.float32).reshape(-1))
decimate(low_obj, 2600)
for q in low_obj.data.polygons:
    q.use_smooth = True
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 8
mat = bpy.data.materials.new("m")
mat.use_nodes = True
node = mat.node_tree.nodes.new("ShaderNodeTexImage")
image = bpy.data.images.new("n", 512, 512, float_buffer=True)
image.colorspace_settings.name = "Non-Color"
node.image = image
mat.node_tree.nodes.active = node
low_obj.data.materials.append(mat)
bpy.ops.object.select_all(action="DESELECT")
high.select_set(True)
low_obj.select_set(True)
bpy.context.view_layer.objects.active = low_obj
bpy.ops.object.bake(type="NORMAL", use_selected_to_active=True, cage_extrusion=0.15, max_ray_distance=0.4, margin=8)
a = np.array(image.pixels[:], dtype=np.float32).reshape(512, 512, 4)[::-1, :, :3]
Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(out("bread_nor.png"))
write_glb(out("bread.glb"), [from_blender(low_obj, "bread")])
