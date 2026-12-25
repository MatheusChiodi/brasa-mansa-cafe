"""Soft props: paper coffee bag, burlap sack, linen cloth. Cloth simulation in Blender."""
import sys

import bpy
import numpy as np

from common import decimate, from_blender, out, reset, to_blender, write_glb

reset()
scene = bpy.context.scene


def grid(nu, nv):
    i, j = np.meshgrid(np.arange(nu - 1), np.arange(nv - 1), indexing="ij")
    a = i * nv + j
    return np.concatenate([np.stack([a, a + nv, a + 1], -1), np.stack([a + 1, a + nv, a + nv + 1], -1)]).reshape(-1, 3)


def with_uv(name, p, f, uv):
    obj = to_blender(name, p, f)
    layer = obj.data.uv_layers.new(name="UVMap")
    layer.data.foreach_set("uv", uv[f.reshape(-1)].astype(np.float32).reshape(-1))
    return obj


def simulate(obj, frames, pins=None, floor=True, pressure=None, **settings):
    if floor:
        bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, 0))
        plane = bpy.context.object
        plane.modifiers.new("c", "COLLISION")
        plane.collision.thickness_outer = 0.03
        plane.collision.cloth_friction = 25
    if pins is not None:
        group = obj.vertex_groups.new(name="pin")
        for i, w in enumerate(pins):
            if w > 0:
                group.add([i], float(w), "REPLACE")
    mod = obj.modifiers.new("cloth", "CLOTH")
    s = mod.settings
    s.quality = 8
    for k, v in settings.items():
        setattr(s, k, v)
    if pins is not None:
        s.vertex_group_mass = "pin"
    if pressure is not None:
        s.use_pressure = True
        s.uniform_pressure_force = pressure
    mod.collision_settings.distance_min = 0.06
    mod.collision_settings.use_self_collision = True
    mod.collision_settings.self_distance_min = 0.05
    mod.point_cache.frame_end = frames
    for f in range(1, frames + 1):
        scene.frame_set(f)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="cloth")


def finish(obj, name, triangles, solid=0.0, subdivide=0):
    bpy.context.view_layer.objects.active = obj
    if subdivide:
        m = obj.modifiers.new("s", "SUBSURF")
        m.levels = subdivide
        bpy.ops.object.modifier_apply(modifier="s")
    if solid:
        m = obj.modifiers.new("t", "SOLIDIFY")
        m.thickness = solid
        m.offset = 0
        bpy.ops.object.modifier_apply(modifier="t")
    decimate(obj, triangles)
    result = from_blender(obj, name)
    print(name, result["position"].min(0), result["position"].max(0))
    return result


def bag():
    """Side-gusset bag, 11 x 7 x 24 cm, top folded down and creased."""
    w, d, h, nv = 5.4, 3.4, 23.0, 74
    # Perimeter: front, right gusset, back, left gusset. u runs once around.
    nf, ng = 26, 16
    per, kind = [], []
    for t in np.linspace(-1, 1, nf, endpoint=False):
        per.append((t * w, d, 0)), kind.append(0)
    for t in np.linspace(1, -1, ng, endpoint=False):
        per.append((w, t * d, 1 - abs(t))), kind.append(1)
    for t in np.linspace(1, -1, nf, endpoint=False):
        per.append((t * w, -d, 0)), kind.append(2)
    for t in np.linspace(-1, 1, ng + 1):
        per.append((-w, t * d, 1 - abs(t))), kind.append(3)
    per = np.array(per)
    n = len(per)
    v = np.linspace(0, 1, nv)
    p = np.zeros((n, nv, 3))
    for j, t in enumerate(v):
        close = np.clip((t - 0.60) / 0.24, 0, 1)
        close = close * close * (3 - 2 * close)
        gx = np.sign(per[:, 0]) * per[:, 2] * close * 2.7
        x = per[:, 0] - gx
        z = per[:, 1] * (1 - close * 0.955)
        y = np.full(n, t * h)
        # Roll the closed top forward into a flat fold.
        over = t * h - 18.6
        if over > 0:
            a = min(over / 0.75, np.pi)
            rest = max(0, over - 0.75 * np.pi / 1.0 * 0.32)
            y = 18.6 + 0.24 * np.sin(a) - (rest if a >= np.pi else 0)
            y = np.full(n, y)
            z = z * (1 if a < np.pi / 2 else 0.9) + 0.24 * (1 - np.cos(a))
        p[:, j] = np.stack([x, y, z], 1)
    p = p.reshape(-1, 3)
    side = np.array(kind)
    u = np.zeros(n)
    u[side == 0] = 0.05 + (per[side == 0, 0] / w * 0.5 + 0.5) * 0.4
    u[side == 1] = 0.45 + (0.5 - per[side == 1, 1] / d * 0.5) * 0.05
    u[side == 2] = 0.5 + (0.5 - per[side == 2, 0] / w * 0.5) * 0.4
    u[side == 3] = 0.90 + (per[side == 3, 1] / d * 0.5 + 0.5) * 0.09
    uv = np.stack(np.broadcast_arrays(u[:, None], v[None]), -1).reshape(-1, 2)
    # Bottom panel.
    faces = grid(n, nv)
    base = len(p)
    p = np.concatenate([p, [[0, 0.02, 0]]])
    uv = np.concatenate([uv, [[0.95, 0.02]]])
    ring = np.arange(n) * nv
    faces = np.concatenate([faces, np.stack([ring[1:], ring[:-1], np.full(n - 1, base)], 1)])
    # Dents and handling creases, so the simulated paper has something to buckle around.
    from common import fbm3
    q = p * np.array([0.16, 0.13, 0.16])
    ridge = 1 - np.abs(fbm3(q * 1.6 + 5, 2, 3)) * 2.4
    dent = fbm3(q, 2, 14) * 0.55 + np.clip(ridge - 0.55, 0, 1) * 0.5
    body = np.clip(p[:, 1] / 2, 0, 1) * np.clip((18.2 - p[:, 1]) / 2.5, 0, 1)
    p[:, 2] += np.sign(p[:, 2]) * dent * body
    p[:, 0] += np.sign(p[:, 0]) * (np.abs(p[:, 0]) > 4.5) * fbm3(q + 9, 2, 8) * 0.5 * body
    obj = with_uv("bag", p, faces, uv)
    m = obj.modifiers.new("w", "WELD")
    m.merge_threshold = 0.004
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="w")
    heights = np.array([q.co.z for q in obj.data.vertices])
    pins = np.where(heights < 0.4, 1.0, np.where(heights > 17.7, 0.9, 0.0))
    simulate(obj, 34, pins, floor=False, pressure=1.15, tension_stiffness=80, compression_stiffness=80, shear_stiffness=60,
             bending_stiffness=2.5, mass=0.3, air_damping=3)
    return finish(obj, "bag", 9000, subdivide=1)


def sack():
    """Open sack slumped under its own load, rim rolled outwards."""
    n, nv, radius = 120, 80, 9.5
    a = np.linspace(0, 2 * np.pi, n)
    t = np.linspace(0, 1, nv)
    # Radius and height along the cloth from the base centre to the rolled rim.
    s = [0, 0.10, 0.22, 0.30, 0.5, 0.70, 0.80, 0.86, 0.90, 0.95, 1.0]
    rr = np.interp(t, s, [0, 0.55, 0.98, 1.06, 1.12, 1.00, 0.94, 0.99, 1.12, 1.17, 1.14]) * radius
    yy = np.interp(t, s, [0.05, 0.05, 0.6, 2.6, 8.5, 14.4, 17.2, 18.3, 18.3, 17.0, 14.9])
    rng = np.random.default_rng(3)
    ph = rng.uniform(0, 6.28, 6)
    fold = sum(np.sin(a * k + ph[i]) / k**0.6 for i, k in enumerate((3, 5, 7, 11, 14, 17)))
    grow = np.clip((t - 0.15) * 1.6, 0, 1)
    r = rr[None] * (1 + 0.034 * fold[:, None] * grow[None])
    p = np.stack([np.cos(a)[:, None] * r, np.broadcast_to(yy, r.shape), np.sin(a)[:, None] * r], -1)
    p[:, :, 1] += 0.35 * fold[:, None] * np.clip((t - 0.7) * 3, 0, 1)
    uv = np.stack(np.broadcast_arrays(a[:, None] / (2 * np.pi), t[None]), -1).reshape(-1, 2)
    f = grid(n, nv)[:, ::-1]
    obj = with_uv("sack", p.reshape(-1, 3), f, uv)
    bpy.context.view_layer.objects.active = obj
    m = obj.modifiers.new("w", "WELD")
    m.merge_threshold = 0.01
    bpy.ops.object.modifier_apply(modifier="w")
    z = np.array([q.co.z for q in obj.data.vertices])
    pins = np.where(z < 0.4, 1.0, 0.0)
    simulate(obj, 26, pins, pressure=1.6, tension_stiffness=25, compression_stiffness=12, shear_stiffness=6,
             bending_stiffness=1.2, mass=0.35, air_damping=4)
    return finish(obj, "sack", 11000, solid=0.12)


def linen():
    """Napkin dropped on the table with loose folds."""
    n, size = 120, 25.0
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n), indexing="ij")
    x, z = (u - 0.5) * size, (v - 0.5) * size * 0.8
    y = 2.2 + 1.15 * np.sin(x * 0.62 + z * 0.22) * np.exp(-(z / 9) ** 2) + 0.6 * np.sin(x * 0.3 - z * 0.55 + 1)
    p = np.stack([x * 0.82, y, z], -1).reshape(-1, 3)
    obj = with_uv("linen", p, grid(n, n), np.stack([u, v], -1).reshape(-1, 2))
    simulate(obj, 42, tension_stiffness=15, compression_stiffness=15, shear_stiffness=5, bending_stiffness=0.35, mass=0.25, air_damping=2)
    return finish(obj, "linen", 9000, solid=0.1)


kind = sys.argv[1]
write_glb(out(kind + ".glb"), [globals()[kind]()])
