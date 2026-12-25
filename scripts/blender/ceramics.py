"""Cup, saucer, portafilter and spoon as smooth-blended distance fields."""
import sys

import numpy as np

from common import fbm3, out, reset, sdf_mesh, smax, smin, write_glb

reset()
length = lambda *a: np.sqrt(sum(x * x for x in a))


def capsule(p, a, b, r0, r1=None):
    a, b = np.array(a, float), np.array(b, float)
    r1 = r0 if r1 is None else r1
    ba, pa = b - a, p - a
    h = np.clip((pa @ ba) / (ba @ ba), 0, 1)
    return np.linalg.norm(pa - h[..., None] * ba, axis=-1) - (r0 + (r1 - r0) * h)


def polyline_tube(p, pts, radius):
    d = np.full(p.shape[:-1], 1e9)
    for (a, ra), (b, rb) in zip(zip(pts[:-1], radius[:-1]), zip(pts[1:], radius[1:])):
        d = np.minimum(d, capsule(p, a, b, ra, rb))
    return d


def profile_distance(r, y, pts):
    """Signed distance to a closed polygon in the (r, y) half plane."""
    pts = np.array(pts, float)
    d = np.full(r.shape, 1e9)
    inside = np.zeros(r.shape, bool)
    for a, b in zip(pts, np.roll(pts, -1, 0)):
        e = b - a
        wx, wy = r - a[0], y - a[1]
        t = np.clip((wx * e[0] + wy * e[1]) / (e @ e), 0, 1)
        d = np.minimum(d, np.hypot(wx - e[0] * t, wy - e[1] * t))
        cond = (a[1] <= y) != (b[1] <= y)
        with np.errstate(divide="ignore", invalid="ignore"):
            inside ^= cond & (r < a[0] + (y - a[1]) / (e[1] if e[1] else 1e-9) * e[0])
    return np.where(inside, -d, d)


def spline(pts, n):
    from scipy.interpolate import PchipInterpolator, CubicSpline
    pts = np.array(pts, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    return CubicSpline(s, pts)(np.linspace(0, s[-1], n))


# Inner wall radius by height; the page uses the same numbers for the liquid.
CUP_INNER = [(0.0, 0.62), (1.6, 0.75), (2.5, 1.35), (3.05, 2.6), (3.35, 4.2), (3.55, 6.1)]
CUP_OUTER = [(3.92, 6.1), (3.78, 4.2), (3.5, 2.5), (2.95, 1.15), (2.35, 0.55), (2.12, 0.30), (2.16, 0.0), (1.75, 0.0), (1.65, 0.28), (0.0, 0.30)]


def cup(p):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    r = length(x, z)
    inner, outer = spline(CUP_INNER, 26), spline(CUP_OUTER[:5], 22)
    ring = np.r_[inner, [[3.63, 6.2], [3.78, 6.22], [3.89, 6.17]], outer, CUP_OUTER[5:]]
    body = profile_distance(r, y, ring) - 0.035
    # Throwing marks left by the potter's fingers.
    body = body + 0.012 * np.sin(y * 7.5 + np.arctan2(z, x)) * np.clip((r - 2.4), 0, 1)
    path = spline([(3.2, 5.15, 0), (4.5, 5.55, 0), (5.75, 4.75, 0), (5.7, 3.1, 0), (4.5, 1.95, 0), (2.9, 1.75, 0)], 22)
    q = p * np.array([1, 1, 0.68])
    handle = polyline_tube(q, path, np.interp(np.linspace(0, 1, 22), [0, 0.15, 0.5, 0.85, 1], [0.5, 0.36, 0.33, 0.36, 0.52]))
    handle = smax(handle, (3.3 + (y - 2.6) * 0.1) - r, 0.1)
    return smin(body, handle, 0.34)


def saucer(p):
    r, y = length(p[..., 0], p[..., 2]), p[..., 1]
    top = spline([(0, 0.55), (2.2, 0.55), (2.75, 0.72), (4.2, 0.92), (6.0, 1.42), (6.9, 1.72)], 30)
    low = spline([(6.95, 1.50), (6.0, 1.10), (4.4, 0.55), (3.9, 0.30)], 14)
    ring = np.r_[top, [[7.05, 1.70], [7.06, 1.58]], low, [[3.85, 0.0], [3.45, 0.0], [3.35, 0.25], [0, 0.25]]]
    return profile_distance(r, y, ring) - 0.045 + 0.010 * np.sin(r * 6)


def portafilter(p):
    """Origin at the outlet between the two spouts, handle along +z."""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    r = length(x, z)
    bowl = profile_distance(r, y, [(0, 3.6), (1.2, 3.6), (2.7, 4.1), (3.15, 4.7), (3.25, 6.6), (3.42, 6.7), (3.42, 7.5), (3.0, 7.5), (3.0, 5.0), (0, 4.4)]) - 0.06
    ears = np.maximum(np.maximum(np.abs(y - 6.95) - 0.28, r - 3.95), np.abs(z) - 0.9) - 0.05
    bowl = smin(bowl, ears, 0.14)
    d = smin(bowl, capsule(p, (0, 3.9, 0), (0, 2.75, 0), 0.75, 0.62), 0.5)
    for s in (-1, 1):
        path = spline([(0, 2.95, 0), (s * 0.75, 2.75, 0), (s * 1.28, 2.05, 0), (s * 1.38, 0.95, 0), (s * 1.38, 0, 0)], 16)
        tube = polyline_tube(p, path, np.linspace(0.62, 0.50, 16))
        d = smin(d, tube, 0.22)
    for s in (-1, 1):
        bore = np.hypot(x - s * 1.38, z) - 0.36
        d = smax(d, -np.maximum(bore, y - 1.5), 0.06)
    d = smax(d, -y, 0.05)
    neck = capsule(p, (0, 6.15, 2.9), (0, 5.95, 5.6), 0.72, 0.56)
    d = smin(d, neck, 0.45)
    ferrule = np.maximum(np.abs((z - 5.9)) - 0.35, length(x, y - 5.93) - 0.92) - 0.06
    return smin(d, ferrule, 0.08)


def grip(p):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    cy = 5.93 - (z - 6) * 0.075
    r = length(x, y - cy)
    prof = np.interp(z, [6.2, 7, 9, 12, 15, 17, 18.2, 18.9], [0.95, 1.08, 1.28, 1.36, 1.30, 1.36, 1.2, 0.7])
    return smax((r - prof) * 0.9, np.abs(z - 12.4) - 6.1, 0.55)


def spoon(p):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    c = length((x + 5.6) / 1.75, (z) / 1.12)
    lift = 0.16 + 0.42 * np.clip(c, 0, 1.2) ** 2
    bowl = np.maximum(np.abs(y - lift) - 0.055, (c - 1) * 1.1) - 0.03
    t = np.clip((x + 4.0) / 11, 0, 1)
    hy = 0.62 + 0.55 * np.sin(t * 2.6) * (1 - t * 0.55) - 0.35 * t
    w = 0.26 + 0.42 * np.clip(t - 0.35, 0, 1) ** 1.4
    handle = smax(smax(np.abs(y - hy) - 0.075, np.abs(z) - w, 0.08), np.abs(x - 1.5) - 5.6, 0.45)
    return smin(bowl, handle, 0.28)


def cylinder_uv(m, scale=1.0):
    p = m["position"]
    a = np.arctan2(p[:, 2], p[:, 0]) / (2 * np.pi)
    m["uv"] = np.stack([a * scale, p[:, 1] / 8], 1)
    return m


which = sys.argv[1]
if which == "cup":
    a = sdf_mesh(cup, (-4.3, -0.4, -4.3), (6.5, 6.6, 4.3), 0.075, 15000)
    b = sdf_mesh(saucer, (-7.4, -0.3, -7.4), (7.4, 2.1, 7.4), 0.085, 9000)
    for m, n in ((a, "cup"), (b, "saucer")):
        m["name"] = n
    write_glb(out("cup.glb"), [a, b])
elif which == "filter":
    a = sdf_mesh(portafilter, (-4.4, -0.3, -4.4), (4.4, 7.9, 6.7), 0.08, 16000)
    b = sdf_mesh(grip, (-1.8, 3, 5.8), (1.8, 8, 19), 0.1, 3500)
    c = sdf_mesh(spoon, (-7.8, -0.2, -1.5), (7.6, 1.8, 1.5), 0.06, 5000)
    for m, n in ((a, "metal"), (b, "grip"), (c, "spoon")):
        m["name"] = n
    write_glb(out("tools.glb"), [a, b, c])
