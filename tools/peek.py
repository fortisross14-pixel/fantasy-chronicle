"""Quick pictures of a mesh without a graphics card: painter's algorithm, for checking units while building them."""
import numpy as np
from PIL import Image, ImageDraw

def view(P, F, C, yaw=0.0, pitch=0.0, size=360, box=None, bones=None, grid=False):
    c, s = np.cos(yaw), np.sin(yaw); cp, sp = np.cos(pitch), np.sin(pitch)
    R = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])
    Q = P @ R.T
    lo, hi = (Q.min(0), Q.max(0)) if box is None else box
    k = size * 0.92 / max(hi[0] - lo[0], hi[1] - lo[1]); mid = (lo + hi) / 2
    X = (Q[:, 0] - mid[0]) * k + size / 2; Y = size / 2 - (Q[:, 1] - mid[1]) * k
    t = Q[F]; n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    L = np.array([0.35, 0.65, 0.68]); sh = 0.35 + 0.75 * np.clip(n @ L, 0, 1)
    col = np.clip(np.power(np.clip(C[F].mean(1), 0, 1), 1 / 2.2) * sh[:, None], 0, 1) * 255
    im = Image.new('RGB', (size, size), (205, 214, 220)); d = ImageDraw.Draw(im)
    vis = np.where(n[:, 2] > -0.02)[0]
    for i in vis[np.argsort(t[vis, :, 2].mean(1))]:
        a = F[i]; d.polygon([(X[a[0]], Y[a[0]]), (X[a[1]], Y[a[1]]), (X[a[2]], Y[a[2]])], fill=tuple(int(v) for v in col[i]))
    if grid:
        for v in np.arange(-3, 3.01, 0.1):
            x = (v - mid[0]) * k + size / 2; y = size / 2 - (v - mid[1]) * k; w = (90, 120, 255) if abs(v * 10 % 5) < 1e-6 else (170, 180, 190)
            d.line([(x, 0), (x, size)], fill=w); d.line([(0, y), (size, y)], fill=w); d.text((2, y - 10), f'{v:.1f}', fill=(0, 0, 0)); d.text((x + 1, size - 11), f'{v:.1f}', fill=(0, 0, 0))
    if bones is not None:
        for a, b in bones:
            a, b = np.asarray(a) @ R.T, np.asarray(b) @ R.T
            d.line([((a[0] - mid[0]) * k + size / 2, size / 2 - (a[1] - mid[1]) * k), ((b[0] - mid[0]) * k + size / 2, size / 2 - (b[1] - mid[1]) * k)], fill=(255, 0, 255), width=3)
    return im

def sheet(ims, cols, path):
    w, h = ims[0].size; rows = -(-len(ims) // cols); S = Image.new('RGB', (w * cols, h * rows))
    for i, im in enumerate(ims): S.paste(im, ((i % cols) * w, (i // cols) * h))
    S.save(path, quality=90)
