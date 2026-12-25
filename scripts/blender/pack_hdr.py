"""Radiance writer with run-length encoding, plus a half-size copy for phones."""
import sys

import bpy
import numpy as np


def write(path, a):
    h, w, _ = a.shape
    m, e = np.frexp(a.max(-1))
    k = np.where(a.max(-1) > 1e-32, m * 256 / np.maximum(a.max(-1), 1e-32), 0)
    rgbe = np.concatenate([np.clip(a * k[..., None], 0, 255), (e + 128)[..., None]], -1).astype(np.uint8)
    # Dropping two mantissa bits is invisible in reflections and doubles the run lengths.
    rgbe[..., :3] &= 0xFC
    out = bytearray(f"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y {h} +X {w}\n".encode())
    for row in rgbe:
        out += bytes([2, 2, w >> 8, w & 255])
        for c in range(4):
            line, i, lit = row[:, c], 0, bytearray()
            while i < w:
                run = 1
                while i + run < w and run < 127 and line[i + run] == line[i]:
                    run += 1
                if run > 2:
                    if lit:
                        out += bytes([len(lit)]) + lit
                        lit = bytearray()
                    out += bytes([128 + run, line[i]])
                    i += run
                else:
                    lit.append(line[i])
                    i += 1
                    if len(lit) == 128:
                        out += bytes([128]) + lit
                        lit = bytearray()
            if lit:
                out += bytes([len(lit)]) + lit
    open(path, "wb").write(out)


source = bpy.data.images.load(sys.argv[1])
width, height = source.size
image = np.array(source.pixels[:]).reshape(height, width, 4)[::-1, :, :3]
write(sys.argv[2] + "/room.hdr", image)
h, w, _ = image.shape
write(sys.argv[2] + "/room-small.hdr", image.reshape(h // 2, 2, w // 2, 2, 3).mean((1, 3)))
