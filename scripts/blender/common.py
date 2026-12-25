"""Shared helpers for the procedural assets. Units: 1 = 1 cm, Y up (glTF)."""
import json
import os
import struct

import numpy as np

OUT = os.environ.get("RAW_DIR", ".shots/raw")
os.makedirs(OUT, exist_ok=True)


def out(name):
    return os.path.join(OUT, name)


def write_glb(path, meshes):
    """meshes: list of dicts with name, position, normal, index and optional uv."""
    blob, views, accessors, gl_meshes, nodes, materials = b"", [], [], [], [], []

    def add(array, kind, component, target):
        nonlocal blob
        data = array.tobytes()
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(data), target=target))
        acc = dict(bufferView=len(views) - 1, componentType=component, count=len(array), type=kind)
        if kind == "VEC3":
            acc["min"] = array.min(0).tolist()
            acc["max"] = array.max(0).tolist()
        accessors.append(acc)
        blob += data + b"\0" * (-len(data) % 4)
        return len(accessors) - 1

    for mesh in meshes:
        attrs = {
            "POSITION": add(mesh["position"].astype("<f4"), "VEC3", 5126, 34962),
            "NORMAL": add(mesh["normal"].astype("<f4"), "VEC3", 5126, 34962),
        }
        if "uv" in mesh:
            attrs["TEXCOORD_0"] = add(mesh["uv"].astype("<f4"), "VEC2", 5126, 34962)
        index = add(mesh["index"].astype("<u4").reshape(-1), "SCALAR", 5125, 34963)
        materials.append(dict(name=mesh["name"]))
        gl_meshes.append(dict(name=mesh["name"], primitives=[dict(attributes=attrs, indices=index, material=len(materials) - 1)]))
        nodes.append(dict(name=mesh["name"], mesh=len(gl_meshes) - 1))
    doc = json.dumps(dict(
        asset=dict(version="2.0"), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes,
        meshes=gl_meshes, materials=materials, accessors=accessors, bufferViews=views, buffers=[dict(byteLength=len(blob))],
    )).encode()
    doc += b" " * (-len(doc) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 28 + len(doc) + len(blob)))
        f.write(struct.pack("<II", len(doc), 0x4E4F534A) + doc + struct.pack("<II", len(blob), 0x004E4942) + blob)
    print(path, [(m["name"], len(m["index"].reshape(-1)) // 3) for m in meshes], len(blob) // 1024, "KB")


# ---- noise -----------------------------------------------------------------

def value_noise3(p, seed=0):
    """Smooth lattice noise in -1..1 for (N,3) points."""
    p = np.asarray(p, dtype=np.float64)
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * f * (f * (f * 6 - 15) + 10)

    def h(a, b, c):
        n = (a * 374761393 + b * 668265263 + c * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
        n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
        return ((n ^ (n >> 16)) & 0xFFFF) / 32767.5 - 1

    x, y, z = i[..., 0], i[..., 1], i[..., 2]
    r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
                r = r + w * h(x + dx, y + dy, z + dz)
    return r


def fbm3(p, octaves=4, seed=0):
    p = np.asarray(p, dtype=np.float64)
    total, amp, norm = 0, 1, 0
    for o in range(octaves):
        total = total + amp * value_noise3(p * 2**o, seed + o * 17)
        norm += amp
        amp *= 0.5
    return total / norm


# ---- Blender bridges -------------------------------------------------------

def reset():
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)


def to_blender(name, position, index):
    """glTF Y-up arrays -> Blender Z-up object."""
    import bpy
    mesh = bpy.data.meshes.new(name)
    v = np.stack([position[:, 0], -position[:, 2], position[:, 1]], 1)
    mesh.from_pydata(v.tolist(), [], index.reshape(-1, 3).tolist())
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def from_blender(obj, name):
    """Evaluated Blender object -> glTF Y-up dict, vertices split on UV seams."""
    import bpy
    ev = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = ev.to_mesh()
    mesh.calc_loop_triangles()
    loops = np.empty(len(mesh.loop_triangles) * 3, np.int64)
    mesh.loop_triangles.foreach_get("loops", loops)
    lv = np.empty(len(mesh.loops), np.int64)
    mesh.loops.foreach_get("vertex_index", lv)
    co = np.empty(len(mesh.vertices) * 3)
    mesh.vertices.foreach_get("co", co)
    vn = np.empty(len(mesh.vertices) * 3)
    mesh.vertex_normals.foreach_get("vector", vn)
    cols = [co.reshape(-1, 3)[lv[loops]], vn.reshape(-1, 3)[lv[loops]]]
    has_uv = len(mesh.uv_layers) > 0
    if has_uv:
        uv = np.empty(len(mesh.loops) * 2)
        mesh.uv_layers.active.data.foreach_get("uv", uv)
        cols.append(uv.reshape(-1, 2)[loops])
    table = np.concatenate(cols, 1)
    _, first, inverse = np.unique(np.round(table, 5), axis=0, return_index=True, return_inverse=True)
    t = table[first]
    m = np.array(obj.matrix_world)
    p = t[:, :3] @ m[:3, :3].T + m[:3, 3]
    n = t[:, 3:6] @ np.linalg.inv(m[:3, :3])
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    y_up = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    result = dict(name=name, position=y_up(p), normal=y_up(n), index=inverse.reshape(-1).astype(np.uint32))
    if has_uv:
        result["uv"] = np.stack([t[:, 6], 1 - t[:, 7]], 1)
    ev.to_mesh_clear()
    return result


def decimate(obj, triangles):
    import bpy
    total = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    if total <= triangles:
        return
    mod = obj.modifiers.new("dec", "DECIMATE")
    mod.ratio = triangles / total
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="dec")


# ---- signed distance fields ------------------------------------------------

def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def sdf_mesh(fn, lo, hi, step, triangles):
    """Marching cubes + decimation, then snaps to the surface and takes exact normals."""
    import bpy
    from skimage.measure import marching_cubes
    lo, hi = np.array(lo, float), np.array(hi, float)
    axes = [np.arange(l, h + step, step) for l, h in zip(lo, hi)]
    grid = np.empty([len(a) for a in axes], np.float32)
    yy, zz = np.meshgrid(axes[1], axes[2], indexing="ij")
    for i, x in enumerate(axes[0]):
        grid[i] = fn(np.stack([np.full_like(yy, x), yy, zz], -1))
    v, f, _, _ = marching_cubes(grid, 0, spacing=(step,) * 3)
    obj = to_blender("sdf", v + lo, f)
    decimate(obj, triangles)
    m = from_blender(obj, "sdf")
    bpy.data.objects.remove(obj)
    p = m["position"]

    def gradient(q, e=step * 0.35):
        g = np.stack([fn(q + d) - fn(q - d) for d in np.eye(3) * e], -1)
        return g / (np.linalg.norm(g, axis=-1, keepdims=True) + 1e-9)

    for _ in range(3):
        p = p - gradient(p) * fn(p)[:, None] * 0.8
    n = gradient(p)
    i = m["index"].reshape(-1, 3)
    face = np.cross(p[i[:, 1]] - p[i[:, 0]], p[i[:, 2]] - p[i[:, 0]])
    if (np.einsum("ij,ij->i", face, n[i[:, 0]]) < 0).mean() > 0.5:
        i = i[:, ::-1]
    return dict(position=p, normal=n, index=i.copy())
