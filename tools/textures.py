"""Paints every tiling surface in the game: stone, roofs, wood, ground.

Each surface is built as a height field first; colour, roughness and the normal map all follow from it,
so light behaves as if the stones and tiles were really there. Everything tiles seamlessly.

    python3 tools/textures.py [name ...]     # writes public/tex/<name>_c.webp and <name>_n.webp

_c holds colour, _n holds the normal (red, green) and roughness (blue).
A scanned photo texture can replace any of them: keep the file name and the size.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

N = 1024
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'tex')
Y, X = np.mgrid[0:N, 0:N].astype(np.float32) / N


def rng(seed):
    return np.random.default_rng(seed)


def noise(freq, seed, freq_y=None):
    """Smooth periodic noise in 0..1 with `freq` cells across the tile."""
    fy = freq_y or freq
    g = rng(seed).random((fy, freq)).astype(np.float32)
    co = np.array([(Y * fy).ravel(), (X * freq).ravel()])
    return ndi.map_coordinates(g, co, order=3, mode='grid-wrap').reshape(N, N)


def fbm(freq, seed, octaves=5, gain=0.5, freq_y=None):
    out = np.zeros((N, N), np.float32)
    amp, tot = 1.0, 0.0
    fy = freq_y or freq
    for i in range(octaves):
        if max(freq, fy) * 2 ** i > N // 2:
            break
        out += amp * noise(freq * 2 ** i, seed + i * 17, fy * 2 ** i)
        tot += amp
        amp *= gain
    return out / tot


def ridged(freq, seed, octaves=5, freq_y=None):
    out, amp, tot = np.zeros((N, N), np.float32), 1.0, 0.0
    fy = freq_y or freq
    for i in range(octaves):
        if max(freq, fy) * 2 ** i > N // 2:
            break
        out += amp * (1 - np.abs(noise(freq * 2 ** i, seed + i * 31, fy * 2 ** i) * 2 - 1))
        tot += amp
        amp *= 0.5
    return out / tot


def warp(img, dx, dy):
    co = np.array([(Y * N + dy * N).ravel(), (X * N + dx * N).ravel()])
    return ndi.map_coordinates(img, co, order=1, mode='grid-wrap').reshape(img.shape)


def blur(a, s):
    return ndi.gaussian_filter(a, s, mode='wrap')


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def norm(a):
    lo, hi = np.percentile(a, 0.5), np.percentile(a, 99.5)
    return np.clip((a - lo) / (hi - lo + 1e-9), 0, 1)


def hexc(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


def ramp(t, *stops):
    """Colour ramp over evenly spaced hex stops."""
    cs = np.stack([hexc(s) for s in stops])
    f = np.clip(t, 0, 1) * (len(cs) - 1)
    i = np.minimum(f.astype(int), len(cs) - 2)
    w = (f - i)[..., None]
    return cs[i] * (1 - w) + cs[i + 1] * w


def mix(a, b, t):
    t = np.asarray(t)
    if t.ndim == 2:
        t = t[..., None]
    return a * (1 - t) + b * t


def cells(count, seed, aspect=1.0, jitter=1.0):
    """Periodic Voronoi: distance to nearest, gap to second nearest, cell id."""
    r = rng(seed)
    nx = max(2, int(round(np.sqrt(count / aspect))))
    ny = max(2, int(round(count / nx)))
    gx, gy = np.meshgrid(np.arange(nx), np.arange(ny))
    px = ((gx + 0.5 * (gy % 2) + 0.5 + (r.random(gx.shape) - 0.5) * jitter) / nx) % 1
    py = ((gy + 0.5 + (r.random(gx.shape) - 0.5) * jitter) / ny) % 1
    p = np.stack([px.ravel(), py.ravel()], 1)
    n = len(p)
    tiled = np.concatenate([p + (i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)])
    sc = np.array([nx, ny]) ** 0.5
    sc = sc / sc.mean()
    return p, tiled, n, sc


def voronoi(count, seed, aspect=1.0, jitter=0.9, wx=None, wy=None):
    p, tiled, n, sc = cells(count, seed, aspect, jitter)
    qx = X if wx is None else X + wx
    qy = Y if wy is None else Y + wy
    d, i = cKDTree(tiled * sc).query(np.stack([qx.ravel(), qy.ravel()], 1) * sc, k=3)
    a, b = tiled[i[:, 0]] * sc, tiled[i[:, 1]] * sc
    q = np.stack([qx.ravel(), qy.ravel()], 1) * sc
    # true distance to the shared edge
    m, dirn = (a + b) / 2, b - a
    e = np.abs(((q - m) * dirn).sum(1)) / np.maximum(np.linalg.norm(dirn, axis=1), 1e-9)
    c, dirn2 = tiled[i[:, 2]] * sc, None
    m2, d2 = (a + c) / 2, c - a
    e2 = np.abs(((q - m2) * d2).sum(1)) / np.maximum(np.linalg.norm(d2, axis=1), 1e-9)
    return d[:, 0].reshape(N, N), np.minimum(e, e2).reshape(N, N), (i[:, 0] % n).reshape(N, N), n


def blocks(rows, per_row, seed, vary_h=0.3, vary_w=0.45, wob=0.004, round_=0.02):
    """Coursed masonry: distance inside each block to its edge (in tile units), block id."""
    r = rng(seed)
    hs = 1 + (r.random(rows) - 0.5) * 2 * vary_h
    ys = np.concatenate([[0], np.cumsum(hs / hs.sum())])
    wx = (fbm(10, seed + 5, 4) - 0.5) * wob * 2
    wy = (fbm(10, seed + 9, 4) - 0.5) * wob * 2
    xx, yy = (X + wx) % 1, (Y + wy) % 1
    row = np.clip(np.searchsorted(ys, yy, side='right') - 1, 0, rows - 1)
    dist = np.zeros((N, N), np.float32)
    ident = np.zeros((N, N), np.int32)
    base = 0
    for k in range(rows):
        m = row == k
        n = max(2, int(round(per_row * (1 + (r.random() - 0.5) * 0.3))))
        ws = 1 + (r.random(n) - 0.5) * 2 * vary_w
        xs = np.concatenate([[0], np.cumsum(ws / ws.sum())])
        x = (xx[m] + r.random()) % 1
        c = np.clip(np.searchsorted(xs, x, side='right') - 1, 0, n - 1)
        dx = np.minimum(x - xs[c], xs[c + 1] - x)
        dy = np.minimum(yy[m] - ys[k], ys[k + 1] - yy[m])
        # rounded corners
        qx, qy = np.maximum(round_ - dx, 0), np.maximum(round_ - dy, 0)
        d = np.minimum(np.minimum(dx, dy), round_ - np.sqrt(qx * qx + qy * qy))
        dist[m] = np.where((dx < round_) & (dy < round_), round_ - np.hypot(qx, qy), np.minimum(dx, dy))
        ident[m] = base + c
        base += n
    return dist, ident, base


def per(ident, n, seed, lo=0.0, hi=1.0):
    return (lo + rng(seed).random(n) * (hi - lo)).astype(np.float32)[ident]


def save(name, colour, height, rough, strength=6.0, cavity=0.5, size=N):
    """Turn a height field into shading: cavity darkening goes in the colour, slope in the normal."""
    h = height.astype(np.float32)
    occ = np.clip((blur(h, 14) - h) * 2.2 + (blur(h, 4) - h) * 2.5, -0.35, 1)
    col = colour * (1 - cavity * occ)[..., None]
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * N / 100 * strength
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * N / 100 * strength
    inv = 1 / np.sqrt(gx * gx + gy * gy + 1)
    nx, ny = -gx * inv, gy * inv  # green points up the texture
    n = np.stack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, np.clip(rough, 0.03, 1)], -1)
    os.makedirs(OUT, exist_ok=True)
    for tag, a, q in (('c', col, 84), ('n', n, 86)):
        im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
        if size != N:
            im = im.resize((size, size), Image.LANCZOS)
        im.save(os.path.join(OUT, f'{name}_{tag}.webp'), quality=q, method=6)
    print(name, *(os.path.getsize(os.path.join(OUT, f'{name}_{t}.webp')) // 1024 for t in 'cn'), 'KB', flush=True)


# ---------------------------------------------------------------- masonry

def weather(col, seed, amount=0.35, moss=0.0):
    """Rain streaks, soot and lichen: what makes a wall look old."""
    streak = ss(0.45, 0.8, fbm(28, seed, 4, freq_y=3))
    col = col * (1 - amount * 0.5 * streak)[..., None]
    big = fbm(3, seed + 3, 5)
    col = col * (0.86 + 0.28 * big)[..., None]
    lich = ss(0.62, 0.72, fbm(9, seed + 7, 6, 0.6)) * ss(0.4, 0.6, fbm(3, seed + 8, 3))
    col = mix(col, hexc('#b8b48c') * (0.8 + 0.3 * fbm(60, seed + 2, 3))[..., None], lich * 0.35 * amount)
    if moss:
        m = ss(0.56, 0.72, fbm(6, seed + 11, 6, 0.6)) * moss
        col = mix(col, ramp(fbm(80, seed + 12, 3), '#2f3b1c', '#5f6e33'), m)
    return col


def t_ashlar():
    d, i, n = blocks(12, 7, 11, wob=0.005, round_=0.012)
    chips = fbm(24, 3, 6, 0.6)
    edge = ss(0.0005, 0.0060, d + (chips - 0.5) * 0.005)
    face = fbm(16, 41, 7, 0.62)
    pits = ss(0.70, 0.80, fbm(70, 55, 3))
    tilt = per(i, n, 5, -0.12, 0.12)
    h = 0.30 + edge * (0.34 + tilt + face * 0.26 - pits * 0.10)
    tone = per(i, n, 7)
    c = ramp(tone * 0.7 + face * 0.3, '#6f685c', '#8d8575', '#a39a87', '#b5ad9b', '#938d82')
    c = c * (0.80 + 0.35 * fbm(90, 14, 4, 0.7))[..., None]
    c = mix(c, hexc('#a07c56') * (0.8 + 0.4 * face)[..., None], (per(i, n, 77) > 0.9) * 0.35)
    mortar = ramp(fbm(60, 9, 4), '#6f6758', '#978d7b')
    c = weather(mix(mortar, c, edge), 21, 0.4)
    save('ashlar', c, h, 0.95 - 0.16 * edge * face, 7.5)


def t_rubble():
    wx, wy = (fbm(8, 61, 4) - 0.5) * 0.05, (fbm(8, 62, 4) - 0.5) * 0.05
    d, e, i, n = voronoi(150, 63, 1.7, 0.95, wx, wy)
    chips = fbm(30, 64, 5, 0.6)
    edge = ss(0.002, 0.013, e + (chips - 0.5) * 0.008)
    dome = blur(ss(0, 0.04, e), 7)
    face = fbm(18, 66, 6, 0.62)
    h = 0.2 + blur(edge, 1.5) * (0.2 + 0.3 * dome + 0.24 * face + per(i, n, 5, -0.08, 0.08))
    c = ramp(per(i, n, 7) * 0.75 + face * 0.25, '#5d584f', '#7b7466', '#938a78', '#a89d88', '#7d7a74')
    c = c * (0.78 + 0.4 * fbm(80, 14, 4, 0.7))[..., None]
    mortar = ramp(fbm(60, 9, 4), '#4e483d', '#766d5c')
    save('rubble', weather(mix(mortar, c, edge), 71, 0.4, 0.25), h, 0.96 - 0.14 * edge * face, 7.5)


def t_trim():
    """Large pale dressed blocks for quoins, parapets and string courses."""
    d, i, n = blocks(5, 3, 131, 0.15, 0.25, 0.002, 0.012)
    edge = ss(0.001, 0.007, d + (fbm(40, 3, 4) - 0.5) * 0.003)
    tool = fbm(150, 133, 2, freq_y=40)
    face = fbm(12, 134, 7, 0.6)
    h = 0.25 + edge * (0.45 + 0.14 * face + 0.06 * tool + per(i, n, 5, -0.03, 0.03))
    c = ramp(per(i, n, 7) * 0.5 + face * 0.5, '#9d9382', '#b8ae9b', '#cbc2b0', '#beb5a3')
    c = c * (0.88 + 0.2 * fbm(100, 14, 3, 0.7))[..., None]
    save('trim', weather(mix(hexc('#7c7361') * np.ones((N, N, 1)), c, edge), 141, 0.35), h, 0.9 - 0.15 * face, 6)


def t_dark():
    """Black glassy brick for haunted and volcanic places."""
    d, i, n = blocks(10, 6, 211, wob=0.006, round_=0.01)
    chips = ridged(14, 213, 5)
    edge = ss(0.001, 0.009, d + (chips - 0.5) * 0.008)
    h = edge * (0.6 + 0.35 * chips + per(i, n, 5, -0.1, 0.1))
    c = ramp(per(i, n, 7) * 0.5 + chips * 0.5, '#1b1a1f', '#2c2a31', '#3b3843', '#4a4650')
    save('dark', mix(hexc('#121014') * np.ones((N, N, 1)), c, edge) * (0.8 + 0.4 * fbm(50, 9, 4))[..., None], h, 0.75 - 0.35 * edge * chips, 8)


def t_marble():
    v = ridged(3, 311, 6)
    v = warp(v, (fbm(4, 312, 5) - 0.5) * 0.25, (fbm(4, 313, 5) - 0.5) * 0.25)
    vein = ss(0.80, 0.97, v)
    d, i, n = blocks(6, 3, 315, 0.05, 0.1, 0.0005, 0.004)
    joint = ss(0.0006, 0.0025, d)
    c = ramp(fbm(5, 316, 6), '#d8d3c8', '#ece8de', '#f5f2ea') * per(i, n, 4, 0.94, 1.03)[..., None]
    c = mix(c, hexc('#9b978f') * np.ones((N, N, 1)), vein * 0.5)
    c = mix(hexc('#a59d8c') * np.ones((N, N, 1)), c, joint)
    save('marble', c, 0.6 + joint * 0.25 + 0.02 * fbm(30, 9, 3), 0.42 + 0.2 * vein + 0.4 * (1 - joint), 3, 0.3)


def t_cobble():
    wx, wy = (fbm(8, 81, 4) - 0.5) * 0.03, (fbm(8, 82, 4) - 0.5) * 0.03
    d, e, i, n = voronoi(260, 83, 1.15, 0.8, wx, wy)
    edge = ss(0.001, 0.010, e)
    dome = blur(np.sqrt(np.clip(e / 0.024, 0, 1)), 6)
    face = fbm(30, 86, 5, 0.6)
    dirt = ss(0.45, 0.75, fbm(5, 88, 5))
    h = blur(edge, 2) * (0.15 + 0.55 * dome + 0.10 * face + per(i, n, 5, -0.08, 0.08)) + (1 - edge) * dirt * 0.25
    c = ramp(per(i, n, 7) * 0.7 + face * 0.3, '#59554f', '#77726a', '#8f897e', '#a19a8c', '#6e6c6d')
    c = c * (0.82 + 0.3 * fbm(90, 14, 4, 0.7))[..., None]
    earth = ramp(fbm(50, 9, 5), '#3f3527', '#66563f')
    gaps = np.clip(1 - edge + dirt * 0.35 * (1 - dome), 0, 1)
    save('cobble', mix(c, earth, gaps), h, 0.92 - 0.3 * dome * edge, 8)


# ---------------------------------------------------------------- roofs

def tiles(rows, cols, seed, ragged=0.15, wjit=0.12):
    """Overlapping courses. Returns position down the tile (0 top..1 lower edge), side distance, id."""
    r = rng(seed)
    n = rows * cols
    jit = (r.random((rows, cols)) - 0.5) * wjit
    lift = (r.random((rows, cols)) - 0.5) * ragged
    best = np.full((N, N), -1.0, np.float32)
    v = np.zeros((N, N), np.float32)
    side = np.zeros((N, N), np.float32)
    ident = np.zeros((N, N), np.int32)
    for k in (1, 0):  # the course above overlaps the one below, so it is written last
        row = np.floor(Y * rows).astype(int) - k
        fy = Y * rows - row
        off = 0.5 * ((row % rows) % 2)
        u = (X * cols + off) % cols
        col = np.floor(u).astype(int)
        rr, cc = row % rows, col % cols
        fx = u - col
        left, right = jit[rr, cc], 1 + jit[rr, (cc + 1) % cols]
        # step into the neighbour where the joint has moved
        cc2 = np.where(fx < left, cc - 1, np.where(fx > right, cc + 1, cc)) % cols
        fx2 = np.where(fx < left, fx + 1, np.where(fx > right, fx - 1, fx))
        left, right = jit[rr, cc2], 1 + jit[rr, (cc2 + 1) % cols]
        s = np.minimum(fx2 - left, right - fx2)
        low = 1.16 + lift[rr, cc2]
        inside = fy <= low
        m = inside if k == 1 else (best < 0)
        v[m] = (fy / low)[m]
        side[m] = s[m]
        ident[m] = (rr * cols + cc2)[m]
        best[m] = 1
    return v, side, ident, n


def t_slate():
    v, s, i, n = tiles(16, 11, 401, 0.16)
    chip = fbm(40, 402, 4)
    gap = ss(0.0, 0.05, s + (chip - 0.5) * 0.04)
    lip = ss(1.0, 0.93, v + (chip - 0.5) * 0.05)
    grain = fbm(60, 403, 5, 0.6, freq_y=24)
    h = (0.15 + 0.62 * v) * gap * (0.4 + 0.6 * lip) + 0.10 * grain + per(i, n, 5, -0.04, 0.04)
    c = ramp(per(i, n, 7) * 0.75 + grain * 0.25, '#38424c', '#4a5661', '#5d6a75', '#6c7780', '#525a68')
    c = mix(c, hexc('#7c6e5e') * (0.7 + 0.5 * grain)[..., None], (per(i, n, 78) > 0.88) * 0.45)
    c = c * (0.75 + 0.35 * v)[..., None] * (0.55 + 0.45 * gap)[..., None]
    c = weather(c, 411, 0.3, 0.18)
    save('slate', c, h, 0.72 - 0.2 * grain, 7)


def t_clay():
    v, s, i, n = tiles(14, 14, 421, 0.10, 0.05)
    curve = np.sqrt(np.clip(1 - ((0.5 - np.clip(s, 0, 0.5)) / 0.5) ** 2, 0, 1))
    grain = fbm(50, 423, 5, 0.6)
    lip = ss(1.0, 0.95, v)
    h = (0.12 + 0.38 * v + 0.42 * curve) * (0.5 + 0.5 * lip) + 0.06 * grain + per(i, n, 5, -0.03, 0.03)
    c = ramp(per(i, n, 7) * 0.8 + grain * 0.2, '#7a3b26', '#96492d', '#ae5a38', '#bd6f4a', '#8a4a38')
    c = mix(c, hexc('#5b3a2e') * np.ones((N, N, 1)), (per(i, n, 78) > 0.86) * 0.5)
    c = c * (0.62 + 0.45 * curve)[..., None] * (0.8 + 0.28 * v)[..., None]
    save('clay', weather(c, 431, 0.35, 0.12), h, 0.88 - 0.12 * grain, 7)


def t_thatch():
    st = fbm(220, 441, 2, freq_y=9) * 0.6 + fbm(110, 442, 3, freq_y=6) * 0.4
    st = warp(st, (fbm(5, 443, 3) - 0.5) * 0.018, np.zeros((N, N)))
    rows = 5
    v = (Y * rows + (fbm(30, 444, 4) - 0.5) * 0.35) % 1
    h = 0.35 * v + 0.55 * norm(st)
    c = ramp(norm(st) * 0.8 + 0.2 * fbm(4, 445, 4), '#4b3a20', '#7a6236', '#a48850', '#c0a76c')
    c = c * (0.65 + 0.45 * v)[..., None]
    save('thatch', weather(c, 446, 0.35, 0.2), h, np.full((N, N), 0.96), 7)


# ---------------------------------------------------------------- wood, plaster, metal, cloth, glass

def grain_of(seed, freq=70, fy=3):
    g = fbm(freq, seed, 5, 0.6, freq_y=fy)
    return norm(warp(g, (fbm(3, seed + 1, 4, freq_y=6) - 0.5) * 0.06, np.zeros((N, N))))


def t_planks():
    """Boards running up the texture."""
    k = 9
    r = rng(501)
    ws = 1 + (r.random(k) - 0.5) * 0.4
    xs = np.concatenate([[0], np.cumsum(ws / ws.sum())])
    x = (X + (fbm(4, 502, 3, freq_y=8) - 0.5) * 0.004) % 1
    c = np.clip(np.searchsorted(xs, x, side='right') - 1, 0, k - 1)
    d = np.minimum(x - xs[c], xs[c + 1] - x)
    shift = r.random(k)[c]
    yy = (Y + shift) % 1
    ends = np.minimum(yy, 1 - yy)
    g = np.zeros((N, N), np.float32)
    for j in range(k):
        gg = grain_of(510 + j, 80, 3)
        g[c == j] = gg[c == j]
    edge = ss(0.0008, 0.005, d) * ss(0.0005, 0.004, ends)
    h = edge * (0.6 + 0.34 * g + (r.random(k)[c] - 0.5) * 0.12)
    nail = np.zeros((N, N))
    for j in range(k):
        for y0 in (0.02, 0.98):
            for f in (0.3, 0.7):
                cx, cy = xs[j] + f * (xs[j + 1] - xs[j]), (y0 - r_shift(shift, c, j)) % 1
                nail = np.maximum(nail, ss(0.005, 0.0035, np.hypot(X - cx, np.minimum(abs(Y - cy), 1 - abs(Y - cy)))))
    tone = r.random(k)[c]
    col = ramp(g * 0.65 + tone * 0.35, '#3c2a1a', '#5a4229', '#7b5e3e', '#957652')
    col = col * (0.9 + 0.2 * fbm(5, 503, 5))[..., None]
    col = mix(hexc('#1d140c') * np.ones((N, N, 1)), col, edge)
    col = mix(col, hexc('#2a2726') * np.ones((N, N, 1)), nail)
    save('planks', col, h + nail * 0.15, 0.86 - 0.15 * g, 6)


def r_shift(shift, c, j):
    m = c == j
    return float(shift[m][0]) if m.any() else 0.0


def t_timber():
    """Heavy hewn oak beams, grain running up the texture."""
    g = grain_of(531, 60, 2)
    cracks = ss(0.86, 0.97, ridged(26, 533, 4, freq_y=2))
    adze = noise(18, 535, 10)
    h = 0.55 + 0.25 * g - 0.45 * cracks + 0.12 * adze
    c = ramp(g * 0.7 + 0.3 * fbm(4, 536, 4), '#2b1d12', '#46311f', '#61472e', '#77593b')
    save('timber', mix(c, hexc('#150e08') * np.ones((N, N, 1)), cracks * 0.8), h, 0.9 - 0.15 * g, 6)


def t_plaster():
    f = fbm(7, 551, 7, 0.55)
    crack = ss(0.955, 0.985, ridged(4, 553, 6)) * ss(0.5, 0.65, fbm(3, 554, 3))
    patch = ss(0.60, 0.63, fbm(4, 555, 6))
    h = 0.6 + 0.22 * f + 0.05 * fbm(90, 556, 3) - 0.3 * crack - 0.10 * patch
    c = ramp(f, '#c4b594', '#d8cbad', '#e6dcc3')
    c = mix(c, ramp(fbm(40, 557, 4), '#a08d6c', '#bba884'), patch * 0.7)
    save('plaster', weather(mix(c, hexc('#6d5f49') * np.ones((N, N, 1)), crack), 561, 0.45), h, 0.93 - 0.08 * f, 4)


def t_iron():
    f = fbm(20, 571, 6, 0.6)
    rust = ss(0.52, 0.7, fbm(6, 572, 6, 0.6))
    ham = noise(26, 573)
    c = mix(ramp(f, '#34363a', '#4c5056', '#666b72'), ramp(fbm(60, 574, 4), '#4a2614', '#7f4522'), rust * 0.55)
    save('iron', c, 0.5 + 0.25 * ham + 0.15 * f + 0.1 * rust, 0.42 + 0.4 * rust + 0.1 * f, 4)


def t_gilt():
    f = fbm(12, 581, 6, 0.6)
    ham = noise(34, 583)
    c = ramp(f * 0.6 + 0.4 * ham, '#a8742a', '#d1a045', '#eec56a', '#f6d88c')
    save('gilt', c, 0.5 + 0.2 * ham + 0.1 * f, 0.30 + 0.2 * f, 3)


def t_cloth():
    wv = 0.5 + 0.25 * np.sin(X * 2 * np.pi * 160) + 0.25 * np.sin(Y * 2 * np.pi * 160)
    fold = fbm(6, 591, 4, freq_y=2)
    c = np.repeat((0.78 + 0.12 * wv + 0.16 * fold)[..., None], 3, 2)
    save('cloth', c, 0.4 + 0.1 * wv + 0.4 * fold, np.full((N, N), 0.93), 3, 0.3)


def t_glass():
    """Leaded diamond panes; the shader lights these up at night."""
    k = 8
    a, b = ((X + Y) * k) % 1, ((X - Y) * k) % 1
    d = np.minimum(np.minimum(a, 1 - a), np.minimum(b, 1 - b))
    lead = ss(0.09, 0.05, d)
    ident = (np.floor((X + Y) * k).astype(int) % k) * k + (np.floor((X - Y) * k).astype(int) % k)
    tone = per(ident, k * k, 601)
    c = ramp(tone * 0.7 + 0.3 * fbm(20, 602, 4), '#5c6f78', '#86979a', '#a9b3a6', '#c4b98d')
    c = mix(c, hexc('#26262a') * np.ones((N, N, 1)), lead)
    save('glass', c, 0.4 + 0.3 * lead + per(ident, k * k, 604, -0.03, 0.03) + 0.05 * fbm(20, 603, 3), 0.12 + 0.6 * lead, 4, 0.2)


# ---------------------------------------------------------------- ground

def strokes(count, seed, length, width, cols, bend=0.4, angle=None, spread=np.pi):
    """Scatter curved strokes (blades, needles) with wrap-around; returns colour and depth."""
    S = 2
    r = rng(seed)
    im = Image.new('RGB', (N * S, N * S), tuple(int(c * 255) for c in hexc(cols[0])))
    dp = Image.new('L', (N * S, N * S), 0)
    a, b = ImageDraw.Draw(im), ImageDraw.Draw(dp)
    pal = [hexc(c) for c in cols]
    for k in range(count):
        t = k / count
        x, y = r.random(2) * N * S
        an = (angle if angle is not None else 0) + (r.random() - 0.5) * 2 * spread
        ln = length * S * (0.6 + 0.8 * r.random())
        bd = (r.random() - 0.5) * bend
        pts = []
        for q in range(4):
            f = q / 3
            pts.append((x + np.cos(an + bd * f) * ln * f, y + np.sin(an + bd * f) * ln * f))
        ci = pal[min(len(pal) - 1, int(r.random() * len(pal)))] * (0.42 + 0.68 * t) * (0.85 + 0.3 * r.random())
        fill = tuple(int(np.clip(v, 0, 1) * 255) for v in ci)
        w = max(1, int(width * S * (0.7 + 0.6 * r.random())))
        for ox in (-N * S, 0, N * S):
            for oy in (-N * S, 0, N * S):
                pp = [(px + ox, py + oy) for px, py in pts]
                if max(p[0] for p in pp) < 0 or min(p[0] for p in pp) > N * S or max(p[1] for p in pp) < 0 or min(p[1] for p in pp) > N * S:
                    continue
                a.line(pp, fill=fill, width=w, joint='curve')
                b.line(pp, fill=int(40 + 215 * t), width=w, joint='curve')
    c = np.asarray(im.resize((N, N), Image.LANCZOS), np.float32) / 255
    h = np.asarray(dp.resize((N, N), Image.LANCZOS), np.float32) / 255
    return c, h


def t_grass():
    c, h = strokes(26000, 701, 26, 1.6, ['#33431b', '#4a5d25', '#5c7030', '#6d8038', '#7f8a45', '#57682c'])
    c = c * (0.82 + 0.36 * fbm(4, 702, 5))[..., None]
    c = mix(c, c * hexc('#e0cf8a') * 1.25, ss(0.5, 0.75, fbm(6, 703, 5)) * 0.35)
    save('grass', c, h * 0.8 + 0.2 * fbm(8, 704, 4), np.full((N, N), 0.95), 4.5, 0.55)


def t_meadow():
    c, h = strokes(24000, 711, 30, 1.6, ['#4b4a24', '#6b6632', '#8a8046', '#a39355', '#b5a468', '#7a7038'])
    c = c * (0.82 + 0.36 * fbm(4, 712, 5))[..., None]
    save('meadow', c, h * 0.8 + 0.2 * fbm(8, 714, 4), np.full((N, N), 0.95), 4.5, 0.55)


def t_dirt():
    f = fbm(6, 721, 8, 0.62)
    d, e, i, n = voronoi(900, 723, 1, 1.0)
    big = per(i, n, 724) > 0.74
    size = per(i, n, 725, 0.004, 0.013)
    st = ss(size, size * 0.55, d) * big
    dome = np.sqrt(np.clip(1 - (d / np.maximum(size, 1e-4)) ** 2, 0, 1)) * big
    c = ramp(f, '#4a3a27', '#69543a', '#85704f', '#97825e')
    c = c * (0.85 + 0.3 * fbm(120, 726, 3))[..., None]
    c = mix(c, ramp(per(i, n, 727), '#6d655a', '#958b7b', '#aca28f'), st)
    save('dirt', c, 0.55 * f + 0.10 * fbm(120, 728, 3) + 0.3 * dome, 0.95 - 0.15 * st, 5.5)


def crags(count, seed, stretch=1.0, slope=1.0, wx=0, wy=0, k=9):
    """Broken faces: every stone is a leaning pyramid, and the highest one shows."""
    r = rng(seed)
    p = r.random((count, 2)); tilt = r.normal(0, 0.55, (count, 2)); lift = r.random(count) * 0.55
    t = np.concatenate([p + (i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)])
    sc = np.array([1.0, stretch]); q = np.stack([(X + wx).ravel(), (Y + wy).ravel()], 1)
    _, idx = cKDTree(t * sc).query(q * sc, k=k)
    rad = 1 / np.sqrt(count)
    best = np.full(len(q), -9.0, np.float32)
    turn = r.random(count) * np.pi
    for j in range(k):
        i = idx[:, j]; m = i % count; d = (q - t[i]) * sc / rad
        c, s = np.cos(turn[m]), np.sin(turn[m]); u, v = d[:, 0] * c + d[:, 1] * s, -d[:, 0] * s + d[:, 1] * c
        h = lift[m] + (tilt[m] * d).sum(1) * 0.55 - np.maximum(np.abs(u) * 0.9, np.maximum(np.abs(v), (np.abs(u) + np.abs(v)) * 0.72)) * slope
        best = np.maximum(best, h.astype(np.float32))
    return best.reshape(N, N)


def t_rock():
    """Weathered cliff: slabs that have split along their beds, ledges, and rubble caught between."""
    wx, wy = (fbm(4, 731, 6) - 0.5) * 0.06, (fbm(4, 732, 6) - 0.5) * 0.06
    big = norm(crags(26, 733, 1.7, 0.8, wx, wy))
    mid = norm(crags(170, 734, 2.2, 0.9, wx * 0.7, wy * 0.7))
    small = norm(crags(1500, 735, 1.6, 0.9, wx * 0.4, wy * 0.4))
    beds = warp(fbm(2, 736, 7, 0.62, freq_y=22), wx * 1.6, wy * 1.6)
    grit = fbm(64, 737, 4, 0.6)
    h = 0.62 * big + 0.34 * mid + 0.13 * small + 0.20 * norm(beds) + 0.07 * grit
    hollow = np.clip((blur(h, 14) - h) * 3.2, 0, 1) + np.clip((blur(h, 4) - h) * 4.5, 0, 1) * 0.7
    t = 0.40 * norm(beds) + 0.30 * norm(h) + 0.30 * fbm(5, 738, 6, 0.55)
    c = ramp(norm(t), '#5a564f', '#77726a', '#8f897e', '#a49d90', '#b9b2a4') * (0.86 + 0.28 * fbm(80, 739, 4, 0.65))[..., None]
    c = mix(c, hexc('#8a7257') * np.ones((N, N, 1)), ss(0.56, 0.78, fbm(3, 740, 6, 0.55, freq_y=7)) * 0.42)
    c = mix(c, hexc('#2c2924') * np.ones((N, N, 1)), np.clip(hollow, 0, 1) * 0.72)
    save('rock', weather(c, 741, 0.25, 0.10), h, 0.95 - 0.10 * norm(h), 13, 0.7)


def t_gravel():
    d, e, i, n = voronoi(1500, 751, 1.1, 1.0)
    edge = ss(0.0, 0.006, e)
    dome = blur(np.sqrt(np.clip(e / 0.012, 0, 1)), 2.5)
    c = ramp(per(i, n, 752), '#57514a', '#7a7268', '#968d7f', '#aea595', '#6f6a66') * (0.85 + 0.3 * fbm(100, 753, 3))[..., None]
    save('gravel', mix(hexc('#3b342a') * np.ones((N, N, 1)), c, edge), edge * dome * 0.8 + per(i, n, 754, 0, 0.2), 0.92 - 0.15 * dome, 5.5)


def t_sand():
    rip = 0.5 + 0.5 * np.sin((Y * 22 + (fbm(4, 761, 5) - 0.5) * 7) * 2 * np.pi)
    f = fbm(5, 762, 7, 0.6)
    c = ramp(f * 0.6 + rip * 0.4, '#b08d5c', '#c8a672', '#dabd8b', '#e4cc9f') * (0.92 + 0.16 * fbm(200, 763, 2))[..., None]
    save('sand', c, 0.35 * rip + 0.35 * f + 0.06 * fbm(200, 764, 2), np.full((N, N), 0.95), 3, 0.4)


def t_snow():
    f = fbm(4, 771, 6, 0.5)
    drift = fbm(3, 773, 4, freq_y=9)
    c = ramp(f * 0.6 + drift * 0.4, '#bccad9', '#d2dde8', '#e4ebf2')
    spark = (rng(774).random((N, N)) > 0.9985)
    save('snow', c, 0.5 * f + 0.35 * drift + 0.04 * fbm(180, 775, 2), 0.72 - 0.45 * blur(spark.astype(np.float32), 0.6), 3, 0.35)


def t_litter():
    """Forest floor: fallen leaves over earth."""
    S = 2
    r = rng(781)
    im = Image.new('RGB', (N * S, N * S), (58, 44, 28))
    dp = Image.new('L', (N * S, N * S), 0)
    a, b = ImageDraw.Draw(im), ImageDraw.Draw(dp)
    pal = [hexc(c) for c in ('#5e4322', '#7c5a2b', '#94692f', '#6a5a2e', '#4d3a20', '#a67a3a', '#5b5a2c')]
    cnt = 5200
    for k in range(cnt):
        t = k / cnt
        x, y = r.random(2) * N * S
        an, ln = r.random() * 6.283, (12 + 14 * r.random()) * S
        wd = ln * (0.22 + 0.2 * r.random())
        ca, sa = np.cos(an), np.sin(an)
        prof = [(0, 0), (0.2, 0.75), (0.45, 1), (0.75, 0.62), (1, 0), (0.75, -0.62), (0.45, -1), (0.2, -0.75)]
        pts = [(x + ca * u * ln - sa * w * wd, y + sa * u * ln + ca * w * wd) for u, w in prof]
        col = pal[int(r.random() * len(pal))] * (0.4 + 0.75 * t) * (0.85 + 0.3 * r.random())
        f1 = tuple(int(np.clip(v, 0, 1) * 255) for v in col)
        f2 = tuple(int(np.clip(v * 0.7, 0, 1) * 255) for v in col)
        for ox in (-N * S, 0, N * S):
            for oy in (-N * S, 0, N * S):
                pp = [(px + ox, py + oy) for px, py in pts]
                if max(p[0] for p in pp) < 0 or min(p[0] for p in pp) > N * S or max(p[1] for p in pp) < 0 or min(p[1] for p in pp) > N * S:
                    continue
                a.polygon(pp, fill=f1)
                a.line([pp[0], pp[4]], fill=f2, width=S)
                b.polygon(pp, fill=int(30 + 225 * t))
    c = np.asarray(im.resize((N, N), Image.LANCZOS), np.float32) / 255
    h = np.asarray(dp.resize((N, N), Image.LANCZOS), np.float32) / 255
    c = c * (0.8 + 0.4 * fbm(5, 782, 5))[..., None]
    save('litter', c, h * 0.8 + 0.2 * fbm(9, 783, 4), np.full((N, N), 0.94), 4)


def t_ash():
    """Cooled lava: dark ropy crust with cracks that the shader can make glow."""
    wx, wy = (fbm(4, 791, 5) - 0.5) * 0.12, (fbm(4, 792, 5) - 0.5) * 0.12
    d, e, i, n = voronoi(70, 793, 1, 1.0, wx, wy)
    rope = 0.5 + 0.5 * np.sin((fbm(5, 794, 5) * 16) * 2 * np.pi)
    crack = ss(0.016, 0.002, e)
    h = 0.4 + 0.18 * rope + 0.3 * fbm(8, 795, 6, 0.6) - 0.5 * crack + per(i, n, 796, -0.08, 0.08)
    c = ramp(fbm(9, 797, 6, 0.6), '#1d1a1b', '#322d2d', '#474040', '#5b5250')
    save('ash', mix(c, hexc('#0c0909') * np.ones((N, N, 1)), crack), h, 0.82 - 0.22 * rope + (0.18 + 0.22 * rope) * ss(0.012, 0.003, e), 7)


def t_mud():
    f = fbm(5, 801, 7, 0.55)
    pud = ss(0.42, 0.34, fbm(4, 802, 5))
    c = ramp(f, '#33291c', '#4b3e2a', '#5f5239') * (0.85 + 0.3 * fbm(90, 803, 3))[..., None]
    save('mud', mix(c, hexc('#2a2a22') * np.ones((N, N, 1)), pud * 0.6), (0.6 * f + 0.1 * fbm(70, 804, 4)) * (1 - 0.8 * pud), 0.85 - 0.65 * pud, 5)


def paint(name):
    ALL[name]()


ALL = {k[2:]: v for k, v in list(globals().items()) if k.startswith('t_')}

if __name__ == '__main__':
    names = [a for a in sys.argv[1:] if not a.startswith('-')] or list(ALL)
    from multiprocessing import Pool
    with Pool(min(4, os.cpu_count() or 1)) as pool:
        pool.map(paint, names, chunksize=1)
