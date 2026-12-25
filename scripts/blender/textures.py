"""Tileable PBR maps synthesised from filtered noise (all periodic, so they repeat cleanly)."""
import sys

import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

from common import out

rng = np.random.default_rng(7)


def noise(n, sx, sy, power=0.0):
    """Gaussian noise blurred by sx, sy pixels (or shaped 1/f^power), normalised to unit variance."""
    f = np.fft.rfft2(rng.normal(size=(n, n)))
    fy, fx = np.fft.fftfreq(n)[:, None], np.fft.rfftfreq(n)[None]
    k = np.sqrt((fx * sx) ** 2 + (fy * sy) ** 2)
    f *= np.exp(-2 * np.pi**2 * k**2) if not power else 1 / (1 + (k * n / 4) ** 2) ** (power / 2)
    f[0, 0] = 0
    a = np.fft.irfft2(f, (n, n))
    return a / a.std()


def normal_map(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    v = np.stack([-dx, dy, np.ones_like(h)], -1)
    return v / np.linalg.norm(v, axis=-1, keepdims=True) * 0.5 + 0.5


def save(name, a):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(out(name + ".png"))


def mix(a, b, t):
    t = np.clip(t, 0, 1)[..., None]
    return np.array(a) * (1 - t) + np.array(b) * t


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def wood():
    """64 cm of four oiled planks, grain along x."""
    n, planks = 2048, 4
    cm = 64 / n
    y, x = np.mgrid[0:n, 0:n] * cm
    width = 64 / planks
    k = (y // width).astype(int)
    v = y - (k + 0.5) * width
    waves = noise(n, 420, 60)
    fine = noise(n, 170, 9)
    pith = np.array([3.0, -11.0, 1.0, 9.0])[k]
    depth = np.array([5.0, 3.0, 7.5, 4.0])[k]
    phase = np.array([0.4, 2.1, 4.2, 5.3])[k]
    run = np.sin(2 * np.pi * x / 64 + phase) * 1.5 + np.sin(4 * np.pi * x / 64 + phase * 2.3) * 0.35
    r = np.hypot((v - pith) * 0.62, depth + run) + waves * 0.22 + fine * 0.022
    ring = r * 2.5
    ring += 0.25 * np.sin(ring * 0.9) + 0.2 * np.sin(ring * 2.3 + 1)
    t = ring % 1
    late = smooth(0.15, 0.8, t) * (1 - smooth(0.84, 1.0, t)) * (0.55 + 0.45 * np.sin(np.floor(ring) * 2.4) ** 2)
    early = 1 - smooth(0.0, 0.42, t)
    fibre = noise(n, 60, 0.9) * 0.6 + noise(n, 16, 0.6) * 0.4
    pores = smooth(1.15, 1.9, noise(n, 11, 0.65)) * (0.25 + 0.75 * early)
    tone = np.array([0.0, 0.16, -0.10, 0.08])[k]
    c = mix([0.545, 0.365, 0.225], [0.375, 0.225, 0.125], late * 0.62 + 0.12)
    c *= (1 + fibre * 0.055 + noise(n, 200, 60) * 0.05 + tone)[..., None]
    c = mix(c, c * 0.42, pores)
    gap = np.abs((y + width / 2) % width - width / 2)
    edge = smooth(0.0, 0.10, gap)
    c *= (0.16 + 0.84 * edge)[..., None]
    # Pale scratches and a few old dark rings of use.
    scratch = smooth(2.75, 3.4, noise(n, 38, 0.55)) * 0.35
    c = mix(c, [0.70, 0.52, 0.35], scratch)
    h = -late * 0.10 - pores * 0.75 + fibre * 0.10 - scratch * 0.5 - (1 - smooth(0, 0.22, gap)) * 5.5
    rough = 0.50 + 0.10 * late + 0.20 * pores + noise(n, 40, 40) * 0.035 + fibre * 0.02 + scratch * 0.2 + (1 - edge) * 0.3
    save("wood_diff", c)
    save("wood_nor", normal_map(h, 1.5))
    save("wood_rough", rough)
    n = 512
    f = noise(n, 26, 1.0) * 0.6 + noise(n, 9, 0.7) * 0.5
    p = smooth(1.3, 2.1, noise(n, 14, 1.4))
    save("fibre", np.concatenate([normal_map(f * 0.2 - p, 1.3)[..., :2], (0.5 + f * 0.11 - p * 0.35)[..., None]], -1))


def plaster():
    n = 1024
    h = noise(n, 1, 1, 2.6) * 0.8 + noise(n, 14, 60) * 0.05 + noise(n, 1.1, 1.1) * 0.10
    pits = smooth(2.5, 3.3, noise(n, 2.2, 2.2))
    save("plaster_nor", normal_map(h - pits * 1.2, 0.9))
    save("plaster_tone", 0.5 + 0.13 * noise(n, 1, 1, 2.2) + 0.02 * noise(n, 9, 30) - pits * 0.12)


def grounds():
    """Ground coffee: irregular flakes stacked by height, 4 cm tile."""
    n = 1024
    pts = rng.uniform(0, n, (15000, 2))
    size = rng.lognormal(np.log(6.0), 0.35, len(pts)).clip(3, 15)
    lift = rng.uniform(0, 1, len(pts))
    tilt = rng.normal(0, 0.055, (len(pts), 2))
    tone = rng.uniform(0, 1, len(pts))
    tree = cKDTree(pts, boxsize=n)
    q = np.stack(np.mgrid[0:n, 0:n][::-1], -1).reshape(-1, 2).astype(float)
    wob = np.stack([noise(n, 2, 2), noise(n, 2, 2)], -1).reshape(-1, 2) * 1.5
    dist, idx = tree.query((q + wob) % n, k=8, workers=-1)
    d = ((q + wob) % n)[:, None] - pts[idx]
    d -= np.round(d / n) * n
    e = 1 - np.maximum(np.abs(d[..., 0] * 0.9 + d[..., 1] * 0.4), np.abs(d[..., 1] * 0.85 - d[..., 0] * 0.35)) / size[idx]
    h = np.where(e > 0, lift[idx] + 0.35 * np.minimum(e * 3, 1) + (d * tilt[idx]).sum(-1), -1)
    best = h.argmax(1)
    height = np.clip(np.take_along_axis(h, best[:, None], 1)[:, 0], -0.2, 1.6).reshape(n, n)
    owner = np.take_along_axis(idx, best[:, None], 1)[:, 0].reshape(n, n)
    save("grounds_nor", normal_map(height, 1.6))
    save("grounds_tone", np.stack([0.25 + 0.6 * tone[owner], smooth(-0.1, 1.2, height), height * 0], -1))


def burlap():
    n, threads = 1024, 36
    p = n / threads
    y, x = np.mgrid[0:n, 0:n].astype(float)
    x2, y2 = x + noise(n, 5, 60) * 2.0, y + noise(n, 60, 5) * 2.0
    u, v = x2 / p, y2 / p
    iu, iv = np.floor(u).astype(int) % threads, np.floor(v).astype(int) % threads
    wu, wv = rng.uniform(0.72, 1.08, threads)[iu], rng.uniform(0.72, 1.08, threads)[iv]
    over = np.where((iu + iv) % 2 == 0, 1, -1)
    warp = np.sqrt(np.clip(1 - ((u % 1 - 0.5) / (0.47 * wu)) ** 2, 0, 1)) + 0.42 * over * np.cos((v % 1 - 0.5) * np.pi)
    weft = np.sqrt(np.clip(1 - ((v % 1 - 0.5) / (0.47 * wv)) ** 2, 0, 1)) - 0.42 * over * np.cos((u % 1 - 0.5) * np.pi)
    top = np.maximum(warp, weft)
    twist = np.where(warp > weft, np.sin((v * 5 + u * 3) * 2 * np.pi), np.sin((u * 5 + v * 3) * 2 * np.pi))
    fuzz = noise(n, 1.2, 1.2) * 0.6 + noise(n, 7, 0.8) * 0.3 + noise(n, 0.8, 7) * 0.3
    h = top + twist * 0.05 + fuzz * 0.06
    tone = np.where(warp > weft, rng.uniform(0.86, 1.1, threads)[iu], rng.uniform(0.86, 1.1, threads)[iv])
    c = mix([0.16, 0.10, 0.05], [0.71, 0.55, 0.36], smooth(0.05, 1.15, top)) * (tone * (1 + fuzz * 0.07))[..., None]
    save("burlap_diff", c)
    save("burlap_nor", normal_map(h, 1.9))


def crema():
    """R tone, G order in which foam closes, B bubble height."""
    n = 1024
    y, x = np.mgrid[0:n, 0:n].astype(float)
    big = noise(n, 1, 1, 3.4)
    a = noise(n, 44, 44)
    b = noise(n, 44, 44)
    sx, sy = (x + a * 52).astype(int) % n, (y + b * 52).astype(int) % n
    streaks = noise(n, 26, 11)[sy, sx]
    fine = noise(n, 1.4, 1.4)
    pts = rng.uniform(0, n, (9000, 2))
    size = rng.lognormal(np.log(2.4), 0.5, len(pts)).clip(1, 11)
    r = np.hypot(pts[:, 0] - n / 2, pts[:, 1] - n / 2) / (n / 2)
    size *= 0.75 + 1.1 * smooth(0.86, 1.0, r)
    tree = cKDTree(pts)
    d, i = tree.query(np.stack([x, y], -1).reshape(-1, 2), k=4, workers=-1)
    dome = np.sqrt(np.clip(1 - (d / size[i]) ** 2, 0, 1)).max(1).reshape(n, n)
    rad = np.hypot(x - n / 2, y - n / 2) / (n / 2)
    tone = 0.5 + 0.09 * streaks + 0.10 * big + 0.05 * fine - 0.10 * dome
    order = 0.5 + 0.22 * big + 0.10 * streaks - 0.55 * smooth(0.45, 1.0, rad) + 0.18
    save("crema", np.stack([tone, order, dome * 0.8 + 0.1 + fine * 0.02], -1))




for name in sys.argv[1:] or ["wood", "plaster", "grounds", "burlap", "crema"]:
    globals()[name]()
    print(name)
