#!/usr/bin/env python3
"""Turns the build's float buffers into the explainer's WebP textures.

    python3 bake.py <dir>      # reads <dir>/bake.json and the .f32 files it names, writes the .webp files

Two kinds:
- "sum": the lines of response summed (one gaussian of peak 1 per line), shown as the lecture scene
  shows it: i = 1 - exp(-sum * gain); blue rising to white; brightness i^1.25, here as alpha.
- "fbp": a sinogram of simulated pairs, reconstructed by filtered back-projection (a ramp filter with
  a Hann window), then shown with the same colours through a window that lets the body show beside
  the much brighter hot spot.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

BLUE = np.array([0.26, 0.58, 0.95])
WHITE = np.array([0.93, 0.98, 1.0])


def smoothstep(a, b, x):
    k = np.clip((x - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


def colours(i, alpha):
    k = smoothstep(0.30, 0.95, i)[..., None]
    rgb = BLUE * (1 - k) + WHITE * k
    out = np.concatenate([rgb, np.clip(alpha, 0, 1)[..., None]], axis=-1)
    return (out * 255 + 0.5).astype(np.uint8)


def save(rgba, path, quality):
    Image.fromarray(rgba, "RGBA").save(path, "WEBP", quality=quality, method=6, alpha_quality=92, exact=False)


def fbp(sino, size, half, cutoff):
    """sino[n_phi, n_s]: counts by angle of the line's normal (0..pi) and signed distance (-half..half)."""
    n_phi, n_s = sino.shape
    ds = 2 * half / n_s
    pad = 1 << int(np.ceil(np.log2(n_s * 2)))
    f = np.fft.rfftfreq(pad, d=ds)                      # cycles per metre
    fc = cutoff * 0.5 / ds                              # a fraction of Nyquist
    w = np.where(f < fc, 0.5 * (1 + np.cos(np.pi * f / fc)), 0.0)
    filt = f * w
    q = np.fft.irfft(np.fft.rfft(sino, n=pad, axis=1) * filt, n=pad, axis=1)[:, :n_s]
    xs = (np.arange(size) + 0.5) / size * 2 * half - half
    x, y = np.meshgrid(xs, -xs)                         # row 0 is the top (+y)
    img = np.zeros((size, size))
    for k in range(n_phi):
        phi = (k + 0.5) / n_phi * np.pi
        s = x * np.cos(phi) + y * np.sin(phi)
        u = (s + half) / ds - 0.5
        i0 = np.clip(np.floor(u).astype(np.int32), 0, n_s - 2)
        t = np.clip(u - i0, 0, 1)
        img += q[k, i0] * (1 - t) + q[k, i0 + 1] * t
    return img * np.pi / n_phi, x, y


def main():
    d = Path(sys.argv[1])
    meta = json.loads((d / "bake.json").read_text())
    for item in meta["items"]:
        size = item["size"]
        if item["kind"] == "sum":
            a = np.fromfile(d / item["file"], dtype=np.float32).reshape(size, size).astype(np.float64)
            i = 1 - np.exp(-np.maximum(a, 0) * item["gain"])
            save(colours(i, i ** 1.25), d / item["out"], item.get("quality", 80))
        elif item["kind"] == "fbp":
            sino = np.fromfile(d / item["file"], dtype=np.float32).reshape(item["n_phi"], item["n_s"]).astype(np.float64)
            img, x, y = fbp(sino, size, item["half"], item["cutoff"])
            img = np.maximum(img, 0)
            b = item["body"]
            inside = ((x - b["x"]) / (b["a"] * 0.8)) ** 2 + ((y - b["y"]) / (b["b"] * 0.8)) ** 2 < 1
            away = (x - item["hot"]["x"]) ** 2 + (y - item["hot"]["y"]) ** 2 > (item["hot"]["s"] * 6) ** 2
            level = float(img[inside & away].mean())
            i = 1 - np.exp(-img / (level * item["window"]))
            edge = np.clip((item["half"] * 0.985 - np.hypot(x, y)) / (item["half"] * 0.02), 0, 1)
            save(colours(i, i * edge), d / item["out"], item.get("quality", 86))
            print(f"fbp: body level {level:.4g}, peak {img.max():.4g} ({img.max() / level:.0f} x body)")
        else:
            raise SystemExit(f"unknown kind {item['kind']}")


if __name__ == "__main__":
    main()
