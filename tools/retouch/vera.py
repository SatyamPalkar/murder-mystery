"""Smooths the seams of the bare chest mesh in Vera's portraits. Run once after her portraits are packed:
   python tools/retouch/vera.py <game folder>"""
import sys, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
CHEST = [(258, 612), (300, 575), (425, 575), (468, 612), (470, 640), (455, 720), (447, 790), (400, 828), (345, 800), (300, 735)]  # picture pixels, inside the neckline

def blur(a, r):
    for _ in range(3):
        for ax in (0, 1):
            c = np.cumsum(np.pad(a, [(r + 1, r) if i == ax else (0, 0) for i in range(a.ndim)], mode='edge'), axis=ax)
            hi, lo = [slice(None)] * a.ndim, [slice(None)] * a.ndim
            hi[ax], lo[ax] = slice(2 * r + 1, None), slice(0, -(2 * r + 1))
            a = (c[tuple(hi)] - c[tuple(lo)]) / (2 * r + 1)
    return a
grow = lambda m, n: np.asarray(Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.MaxFilter(n))) > 0
soft = lambda k, r: np.asarray(Image.fromarray((k * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255

for path in sorted(glob.glob(f'{sys.argv[1]}/art/portraits/vera-*.webp')):
    im = Image.open(path).convert('RGBA'); a = np.asarray(im).astype(np.float32).copy()
    shape = Image.new('L', im.size); ImageDraw.Draw(shape).polygon(CHEST, fill=255)
    chest = np.asarray(shape.filter(ImageFilter.GaussianBlur(3))).astype(np.float32) / 255
    warm, lum = a[..., 0] - a[..., 2], a[..., :3].mean(2)
    pearl = grow((warm < 62) & (lum > 118), 5)
    slit = grow((lum < 96) & (chest > .8), 5) & ~((warm < 62) & (lum > 118))
    skin = ~pearl & ~slit & (warm > 62) & (lum > 95) & (chest > .5)
    for where, radius, much in ((slit, 4, 1), (skin | slit, 6, .72)):
        w = skin.astype(np.float32)[..., None]; near = blur(w, radius); s = blur(a[..., :3] * w, radius) / np.maximum(near, 1e-3)
        k = (soft(where * much, 1) * chest * (near[..., 0] > .02))[..., None]; k[pearl & ~slit] = 0
        a[..., :3] = a[..., :3] * (1 - k) + s * k
        skin = skin | slit
    Image.fromarray(a.clip(0, 255).astype('uint8')).save(path, quality=88, method=5)
