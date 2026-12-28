"""Turns photo-scanned surfaces into the game's textures.

    python3 tools/scans.py [name ...]      # writes over public/tex/<name>_c.webp and <name>_n.webp

The scans are CC0, from Poly Haven (polyhaven.com). Colour is moved to the shade the game's light and tints
were tuned for, large blotches are flattened so that the repeat does not show, and shadows from the scan's
own relief go into the colour. The painted versions come back with tools/textures.py <name>.
"""
import io
import json
import os
import sys
import urllib.request

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

N = 1024
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'public', 'tex')
CACHE = os.environ.get('SCANS', os.path.join(HERE, '..', 'node_modules', '.scans'))
AGENT = {'User-Agent': 'asset-fetch/1.0'}

# scan, colour it should average to, contrast, how much of its own colour stays, relief, blotches flattened
# options: crop (top, bottom), under (keep the layering of the painted version), each (every stone its own
# shade: how much, how wide a stone is), warm (some of them ochre), glow (cracks of the painted version stay)
SCANS = {
    'ashlar': ('white_sandstone_blocks_02', '#9a9282', 1.35, 1.2, 1.5, 0.7, {'each': (0.085, 45), 'warm': 0.5}),
    'rubble': ('broken_wall', '#7f796b', 1.0, 0.8, 1.4, 0.7, {}),
    'trim': ('medieval_blocks_03', '#b1a997', 0.8, 0.45, 0.95, 0.6, {}),
    'dark': ('japanese_stone_wall', '#343239', 1.5, 0.8, 1.6, 0.6, {'each': (0.10, 60)}),
    'slate': ('grey_roof_tiles_02', '#56616a', 1.4, 1.0, 1.8, 0.6, {'each': (0.10, 40), 'warm': 0.3}),
    'clay': ('clay_roof_tiles_03', '#87492f', 1.6, 0.6, 1.5, 0.6, {}),
    'thatch': ('reed_roof_04', '#7d683c', 1.1, 0.7, 1.3, 0.5, {'crop': (0.09, 1.0), 'under': 0.75}),
    'planks': ('old_planks_02', '#6a4f35', 1.2, 0.7, 1.6, 0.5, {}),
    'timber': ('rough_wood', '#523b27', 1.2, 0.6, 1.5, 0.6, {}),
    'plaster': ('medieval_wall_01', '#c6baa0', 0.9, 0.7, 1.3, 0.5, {}),
    'cobble': ('cobblestone_floor_08', '#777063', 1.1, 0.9, 1.5, 0.6, {'each': (0.08, 30)}),
    'rock': ('rock_face_03', '#827d74', 1.35, 0.35, 1.9, 0.8, {}),
    'dirt': ('brown_mud_dry', '#776346', 1.0, 0.7, 1.4, 0.8, {}),
    'sand': ('coast_sand_01', '#ceb07d', 0.8, 0.5, 1.6, 0.8, {}),
    'gravel': ('floor_pebbles_01', '#6a6459', 1.0, 0.7, 1.4, 0.8, {}),
    'litter': ('forest_leaves_02', '#54411f', 1.0, 0.9, 1.4, 0.8, {}),
    'ash': ('rock_face_04', '#332f31', 1.3, 0.6, 1.8, 0.7, {'under': 0.5, 'glow': True}),
    'mud': ('brown_mud_03', '#463b29', 1.2, 0.6, 1.4, 0.8, {}),
}
MAPS = {'c': ('Diffuse',), 'n': ('nor_gl',), 'r': ('Rough',), 'a': ('AO',), 'h': ('Displacement',)}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=60) as r:
        return r.read()


def fetch(scan):
    os.makedirs(CACHE, exist_ok=True)
    out, files = {}, None
    for k, names in MAPS.items():
        f = os.path.join(CACHE, f'{scan}_{k}.png')
        if not os.path.exists(f):
            files = files or json.loads(get(f'https://api.polyhaven.com/files/{scan}'))
            hit = next((files[n] for n in names if n in files), None)
            if hit is None:
                continue
            res = '2k' if '2k' in hit else '1k'
            im = Image.open(io.BytesIO(get(hit[res]['jpg']['url'])))
            im.convert('L' if k in 'rah' else 'RGB').save(f)
        out[k] = Image.open(f)
    return out


def arr(im, crop):
    if crop:
        w, h = im.size
        im = im.crop((0, int(h * crop[0]), w, int(h * crop[1])))
    a = np.asarray(im.resize((N, N), Image.LANCZOS), np.float32) / 255
    if crop:  # a cropped scan no longer closes: melt its foot into its head
        b = 110
        t = np.linspace(0, 1, b, dtype=np.float32).reshape((b,) + (1,) * (a.ndim - 1))
        long = np.asarray(im.resize((N, N + b), Image.LANCZOS), np.float32) / 255
        a = long[:N].copy()
        a[:b] = long[N:] * (1 - t) + long[:b] * t
    return a


def blur(a, s):
    return ndi.gaussian_filter(a, (s, s) + (0,) * (a.ndim - 2), mode='wrap')


def hexc(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


def stones(h, lum, fine):
    """Finds the single stones or tiles of a scan: raised areas between lower joints, closed across the edges."""
    d = blur(h, 2.5) - blur(h, fine)
    core = ndi.binary_erosion(d > np.percentile(d, 38), iterations=5)
    lab, n = ndi.label(core)
    root = np.arange(n + 1)

    def top(i):
        while root[i] != i:
            i = root[i]
        return i
    for a, b in ((lab[0], lab[-1]), (lab[:, 0], lab[:, -1])):
        for i, j in zip(a, b):
            if i and j:
                root[top(i)] = top(j)
    lab = np.array([top(i) for i in range(n + 1)])[lab]
    size = np.bincount(lab.ravel(), minlength=n + 1)
    lab[size[lab] < 900] = 0
    near = ndi.distance_transform_edt(np.pad(lab, 80, mode='wrap') == 0, return_distances=False, return_indices=True)
    return np.pad(lab, 80, mode='wrap')[near[0], near[1]][80:-80, 80:-80]


def bake(name):
    scan, tone, contrast, hue, relief, flat, opt = SCANS[name]
    m = fetch(scan)
    a = {k: arr(v, opt.get('crop')) for k, v in m.items()}
    c = np.clip(a['c'], 0.01, 1)
    lum = c @ np.array([0.3, 0.59, 0.11], np.float32)
    light = lum / (blur(lum, 130) / lum.mean()) ** flat
    light /= light.mean()
    chroma = c / lum[..., None]
    chroma /= chroma.mean((0, 1))
    col = hexc(tone) * (light ** contrast)[..., None] * chroma ** hue
    if opt.get('each'):  # every stone its own shade, a few of them warm
        amount, fine = opt['each']
        ident, r = stones(a['h'], lum, fine), np.random.default_rng(7)
        k = r.normal(0, 1, (ident.max() + 1, 2)).clip(-1.9, 1.9).astype(np.float32)
        warm = (r.random(ident.max() + 1) < 0.13).astype(np.float32)
        col *= (1 + amount * blur(k[ident, 0], 1.5))[..., None]
        w = blur(warm[ident], 1.5)[..., None] * opt.get('warm', 0.0)
        col *= 1 + w * np.array([0.10, -0.02, -0.20], np.float32)
        print(name, 'stones', len(np.unique(ident)))
    if 'a' in a:
        col *= (0.45 + 0.55 * np.clip(a['a'] / np.percentile(a['a'], 90), 0, 1.1))[..., None]
    nx, ny, nz = a['n'][..., 0] * 2 - 1, a['n'][..., 1] * 2 - 1, np.clip(a['n'][..., 2] * 2 - 1, 0.15, 1)
    gx, gy = nx / nz * relief, ny / nz * relief
    if opt.get('under'):
        k = opt['under']
        import textures  # paints the old version into the cache, to take its layers
        textures.OUT = CACHE
        textures.paint(name)
        pc = np.asarray(Image.open(os.path.join(CACHE, f'{name}_c.webp')), np.float32) / 255
        pn = np.asarray(Image.open(os.path.join(CACHE, f'{name}_n.webp')), np.float32) / 127.5 - 1
        pl = pc.mean(-1)
        col *= (np.clip(blur(pl, 3) / pl.mean(), 0.35, 1.5) ** k)[..., None]
        pz = np.sqrt(np.clip(1 - pn[..., 0] ** 2 - pn[..., 1] ** 2, 0.05, 1))
        gx, gy = gx + pn[..., 0] / pz * k, gy + pn[..., 1] / pz * k
    col *= hexc(tone).mean() / col.mean()
    inv = 1 / np.sqrt(gx * gx + gy * gy + 1)
    rough = a['r'] if 'r' in a else np.full((N, N), 0.9, np.float32)
    if opt.get('glow'):  # the ground shader finds the glowing cracks by their roughness
        rough = pn[..., 2] / 2 + 0.5
    n = np.stack([gx * inv * 0.5 + 0.5, gy * inv * 0.5 + 0.5, np.clip(rough, 0.25, 1)], -1)
    for tag, x, q in (('c', col, 80), ('n', n, 72)):
        Image.fromarray((np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, f'{name}_{tag}.webp'), quality=q, method=6)
    print(name, scan, *(os.path.getsize(os.path.join(OUT, f'{name}_{t}.webp')) // 1024 for t in 'cn'), 'KB', flush=True)


if __name__ == '__main__':
    for n in sys.argv[1:] or SCANS:
        bake(n)
