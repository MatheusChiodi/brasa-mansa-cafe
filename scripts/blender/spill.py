"""Rigid body simulation of the handful: two pours, sampled for the web."""
import bpy
import numpy as np
from mathutils import Quaternion

from common import out, reset, to_blender

COUNT, FIRST, FPS, FRAMES = 300, 150, 60, 330


def hull():
    """Coarse bean outline used as the collision shape."""
    u = np.linspace(0, np.pi, 9)
    v = np.linspace(0, 2 * np.pi, 12, endpoint=False)
    p = [(0.56 * np.cos(a), (0.335 if np.sin(b) > 0 else 0.155) * np.sin(a) * np.sin(b), 0.405 * np.sin(a) * np.cos(b)) for a in u for b in v]
    f = []
    for i in range(8):
        for j in range(12):
            a, b = i * 12 + j, i * 12 + (j + 1) % 12
            f += [(a, b, a + 12), (b, b + 12, a + 12)]
    return np.array(p) * 1.05, np.array(f)


rng = np.random.default_rng(11)
reset()
scene = bpy.context.scene
scene.gravity = (0, 0, -200)
scene.render.fps = FPS
scene.frame_end = FRAMES
bpy.ops.rigidbody.world_add()
world = scene.rigidbody_world
world.substeps_per_frame = 14
world.solver_iterations = 30
world.point_cache.frame_end = FRAMES
world.collection = bpy.data.collections.new("rb")


def add(obj, kind, **kw):
    world.collection.objects.link(obj)
    body = obj.rigid_body
    body.type = kind
    for k, v in kw.items():
        setattr(body, k, v)


bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, -5), scale=(200, 200, 10))
# Keep the origin at the box centre: box collision shapes are built around it.
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
add(bpy.context.object, "PASSIVE", friction=1.0, restitution=0.05, collision_shape="BOX")

base = to_blender("hull", *hull())
beans, scales = [], []
for i in range(COUNT):
    second = i >= FIRST
    k = i - FIRST if second else i
    size = float(np.clip(rng.normal(1.0, 0.085), 0.8, 1.2))
    obj = bpy.data.objects.new(f"b{i}", base.data)
    scene.collection.objects.link(obj)
    # Seven to a layer with room to turn: beans that start overlapped burst apart.
    layer, slot = divmod(k, 7)
    a = slot * 1.0472 + layer * 0.5 + rng.uniform(-0.1, 0.1)
    r = 0 if slot == 6 else 1.45 + rng.uniform(-0.05, 0.05)
    centre = (0.8, -0.3) if second else (-0.5, 0.3)
    obj.location = (centre[0] + r * np.cos(a), centre[1] + r * np.sin(a), (19 if second else 17) + layer * 1.3)
    obj.scale = (size,) * 3
    obj.rotation_mode = "QUATERNION"
    q = rng.normal(size=4)
    obj.rotation_quaternion = Quaternion((q / np.linalg.norm(q)).tolist())
    add(obj, "ACTIVE", collision_shape="CONVEX_HULL", friction=1.0, restitution=0.02, mass=0.15,
        angular_damping=0.9, linear_damping=0.12, use_margin=True, collision_margin=0.004)
    if second:
        # Held above the frame until the first pour has settled.
        obj.rigid_body.kinematic = True
        obj.rigid_body.keyframe_insert("kinematic", frame=1)
        obj.rigid_body.kinematic = False
        obj.rigid_body.keyframe_insert("kinematic", frame=135)
    beans.append(obj)
    scales.append(size)

step = 3
count = (FRAMES - 1) // step + 1
pos = np.zeros((count, COUNT, 3), np.float32)
rot = np.zeros((count, COUNT, 4), np.float32)
for f in range(1, FRAMES + 1):
    scene.frame_set(f)
    if (f - 1) % step:
        continue
    k = (f - 1) // step
    deps = bpy.context.evaluated_depsgraph_get()
    for i, obj in enumerate(beans):
        loc, q, _ = obj.evaluated_get(deps).matrix_world.decompose()
        pos[k, i] = loc.x, loc.z, -loc.y
        rot[k, i] = q.x, q.z, -q.y, q.w
np.savez(out("spill.npz"), pos=pos, rot=rot, scale=np.array(scales, np.float32), first=FIRST)
last = pos[-1]
print("rest speed", np.abs(pos[-1] - pos[-4]).max(), "first rest", np.abs(pos[44, :FIRST] - pos[40, :FIRST]).max())
print("radius pct", np.percentile(np.hypot(last[:, 0], last[:, 2]), [50, 80, 95, 100]), "height", last[:, 1].max())
