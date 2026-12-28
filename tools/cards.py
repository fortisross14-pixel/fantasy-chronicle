"""Paints the cut-out pictures: leaf sprays, grass and flowers, ivy, and the smoke/fire/spark sheet.

    python3 tools/cards.py      # writes public/tex/leaves.webp, sprites.webp, moon.webp
"""
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi

from textures import OUT, fbm, ridged, ss, norm  # noqa: F401

S = 2
C = 512


def leaf(draw, x, y, an, ln, wd, col, vein):
    ca, sa = np.cos(an), np.sin(an)
    prof = [(0, 0), (.12, .45), (.3, .92), (.5, 1), (.72, .7), (.9, .28), (1, 0), (.9, -.28), (.72, -.7), (.5, -1), (.3, -.92), (.12, -.45)]
    p = [(x + ca * u * ln - sa * w * wd, y + sa * u * ln + ca * w * wd) for u, w in prof]
    f = tuple(int(np.clip(v, 0, 1) * 255) for v in col) + (255,)
    draw.polygon(p, fill=f)
    half = p[:7]
    draw.polygon(half, fill=tuple(int(np.clip(v * 1.13, 0, 1) * 255) for v in col) + (255,))
    draw.line([p[0], p[6]], fill=tuple(int(np.clip(v * vein, 0, 1) * 255) for v in col) + (255,), width=2)


def spray(seed, n, size, aspect, twigs=7, spread=1.0, tone=(0.5, 1.0)):
    """A round tuft of leaves on twigs; grey-green so the game can tint it."""
    r = np.random.default_rng(seed)
    im = Image.new('RGBA', (C * S, C * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c0 = C * S / 2
    for k in range(twigs):
        a = k / twigs * 6.283 + r.random() * 0.5
        e = (c0 + np.cos(a) * c0 * .72, c0 + np.sin(a) * c0 * .72)
        d.line([(c0, c0), e], fill=(70, 52, 34, 255), width=int(5 * S))
    for k in range(n):
        t = k / n
        rad = np.sqrt(r.random()) * c0 * 0.84 * spread * (1 - t * 0.25)
        a = r.random() * 6.283
        x, y = c0 + np.cos(a) * rad, c0 + np.sin(a) * rad
        an = a + (r.random() - .5) * 1.7
        ln = size * S * (.7 + .6 * r.random())
        b = (tone[0] + (tone[1] - tone[0]) * t) * (.8 + .4 * r.random())
        g = np.array([b * .93, b, b * .80])
        leaf(d, x, y, an, ln, ln * aspect, g, .72)
    return im


def needles(seed, droop=0.35, snow=False):
    """One fir branch, stem at the bottom middle, growing upwards."""
    r = np.random.default_rng(seed)
    im = Image.new('RGBA', (C * S, C * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    W = C * S

    def twig(x0, y0, a, ln, w):
        x1, y1 = x0 + np.cos(a) * ln, y0 + np.sin(a) * ln
        d.line([(x0, y0), (x1, y1)], fill=(64, 46, 32, 255), width=max(2, int(w)))
        n = int(ln / 5)
        for i in range(n):
            t = i / n
            x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            for sgn in (-1, 1):
                aa = a + sgn * (0.75 + .3 * r.random())
                l2 = (26 + 14 * r.random()) * S * .55 * (1 - .45 * t)
                b = .45 + .5 * r.random()
                d.line([(x, y), (x + np.cos(aa) * l2, y + np.sin(aa) * l2)], fill=(int(b * 215), int(b * 245), int(b * 205), 255), width=3)

    up = -np.pi / 2
    for i in range(15):
        t = i / 15
        y = W * (.97 - .86 * t)
        ln = W * .44 * (1 - t) ** .8 + 26
        for sgn in (-1, 1):
            twig(W / 2, y, up + sgn * (1.05 - .25 * t + r.random() * .15), ln * (.85 + .25 * r.random()), 5)
    twig(W / 2, W * .99, up, W * .93, 9)
    return im


def bare(seed):
    r = np.random.default_rng(seed)
    im = Image.new('RGBA', (C * S, C * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    def go(x, y, a, ln, w, dep):
        x1, y1 = x + np.cos(a) * ln, y + np.sin(a) * ln
        b = int(95 + 50 * r.random())
        d.line([(x, y), (x1, y1)], fill=(b, int(b * .86), int(b * .72), 255), width=max(2, int(w)))
        if dep == 0:
            return
        for _ in range(3 if dep > 2 else 2):
            go(x + (x1 - x) * (.5 + .5 * r.random()), y + (y1 - y) * (.5 + .5 * r.random()), a + (r.random() - .5) * 1.5, ln * (.55 + .25 * r.random()), w * .6, dep - 1)
    go(C * S / 2, C * S * .98, -np.pi / 2, C * S * .36, 16, 6)
    return im


def willow(seed):
    """Hanging strands, attached at the top."""
    r = np.random.default_rng(seed)
    im = Image.new('RGBA', (C * S, C * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for k in range(17):
        x = C * S * (.08 + .84 * (k + r.random()) / 17)
        ln = C * S * (.55 + .42 * r.random())
        sw = (r.random() - .5) * 60
        n = 34
        for i in range(n):
            t = i / n
            px, py = x + sw * t * t, 8 + ln * t
            b = (.55 + .45 * r.random())
            for sgn in (-1, 1):
                leaf(d, px, py, np.pi / 2 + sgn * (.5 + .3 * r.random()), 44 * S * .5 * (1 - .4 * t) + 12, 7, np.array([b * .95, b, b * .7]), .8)
    return im


def tufts(seed, cols):
    r = np.random.default_rng(seed)
    im = Image.new('RGBA', (C * S, C * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    W = C * S
    for k in range(80):
        x = W * (.5 + (r.random() - .5) * .5)
        lean = (r.random() - .5) * W * .7
        h = W * (.45 + .5 * r.random())
        b = .4 + .6 * k / 80
        pts = [(x + lean * t * t, W - h * t) for t in np.linspace(0, 1, 7)]
        w0 = 9 * S * .5
        L = [(px - w0 * (1 - i / 6), py) for i, (px, py) in enumerate(pts)]
        R = [(px + w0 * (1 - i / 6), py) for i, (px, py) in enumerate(pts)]
        d.polygon(L + R[::-1], fill=(int(235 * b), int(245 * b), int(200 * b), 255))
    for k in range(cols):
        x, y = W * (.2 + .6 * r.random()), W * (.08 + .35 * r.random())
        for q in range(6):
            a = q / 6 * 6.283
            d.ellipse([x + np.cos(a) * 26 - 19, y + np.sin(a) * 26 - 19, x + np.cos(a) * 26 + 19, y + np.sin(a) * 26 + 19], fill=(255, 255, 255, 255))
        d.ellipse([x - 13, y - 13, x + 13, y + 13], fill=(240, 200, 90, 255))
    return im


def finish(im):
    """Shrink, and bleed colour under the transparent edge so no dark halo shows."""
    a = np.asarray(im.resize((C, C), Image.LANCZOS)).astype(np.float32)
    al = a[..., 3] / 255
    c = a[..., :3].copy()
    solid = al > .5
    i = ndi.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    c = c[i[0], i[1]]
    return np.dstack([c, np.clip((al - .5) * 1.6 + .5, 0, 1) * 255]).astype(np.uint8)


def sprites():
    """4 x 4 sheet: 0-3 smoke, 4-7 flame, 8 spark, 9 ring, 10 flake, 11 leaf, 12 glow, 13 rune, 14 chip, 15 streak."""
    q = 256
    y, x = np.mgrid[0:q, 0:q].astype(np.float32) / q * 2 - 1
    y += 1 / q
    x += 1 / q
    r = np.hypot(x, y)
    a = np.arctan2(y, x)
    out = np.zeros((q * 4, q * 4, 4), np.uint8)

    def nz(seed, f=4, o=5):
        return fbm(f, seed, o, .55)[:q * 4:4, :q * 4:4]

    def put(k, al, lum=None):
        l = np.ones_like(al) if lum is None else np.clip(lum, 0, 1)
        al = np.clip(al, 0, 1) * np.clip((1 - np.maximum(abs(x), abs(y))) * 14, 0, 1)
        out[(k // 4) * q:(k // 4 + 1) * q, (k % 4) * q:(k % 4 + 1) * q] = (np.dstack([l, l, l, al]) * 255).astype(np.uint8)

    for k in range(4):
        n, m = nz(900 + k * 9, 3, 6), nz(950 + k * 7, 5, 5)
        body = ss(.98, .15, r + (n - .5) * 1.25)
        lum = .55 + (m - .5) * .9 - y * .28
        put(k, body * (.55 + .7 * n), lum)
    for k in range(4):
        n, m = nz(1000 + k * 9, 4, 5), nz(1050 + k * 5, 7, 4)
        w = .62 * (1 - ((y * -.5 + .5) ** 1.3)) + .05
        xx = x + (n - .5) * 1.1 * (.5 - y * .5)
        f = ss(1.0, .2, abs(xx) / np.maximum(w, .05)) * ss(-1, -.55, -y) * ss(-.98, -.4, y + (m - .5) * .9)
        put(4 + k, f * (.4 + 1.1 * m), .55 + .6 * f * m + .15)
    put(8, np.clip(1 - r, 0, 1) ** 2.4 + np.exp(-(r * 9) ** 2))
    put(9, np.exp(-((r - .78) * 13) ** 2) + .25 * ss(.8, .3, r) * ss(.2, .75, r))
    arm = np.minimum(np.abs(np.sin(a * 3)), 1)
    put(10, ss(.30, .0, r * (arm * 1.8 + .28)) * ss(.95, .8, r) + np.exp(-(r * 6) ** 2))
    u, v = x * .8 + y * .6, -x * .6 + y * .8
    put(11, ss(.05, -.02, np.abs(v) - .36 * np.clip(1 - u * u * 1.25, 0, 1)), .8 + .3 * v - .4 * (np.abs(v) < .03))
    put(12, np.exp(-(r * 2.1) ** 2) * ss(1, .6, r))
    rune = np.exp(-((r - .8) * 22) ** 2) + np.exp(-((r - .55) * 26) ** 2)
    for t in range(3):
        for off in (0, np.pi):
            aa = off + t * 2.0944
            dd = np.abs(x * np.cos(aa) + y * np.sin(aa) - .4)
            rune += np.exp(-(dd * 26) ** 2) * (r < .8)
    put(13, rune * .9)
    chip = np.maximum(np.abs(x * .9 + y * .2), np.abs(y * 1.1 - x * .35))
    put(14, ss(.62, .56, chip + .06 * nz(77)), .55 + .3 * x - .3 * y)
    put(15, np.exp(-(x * 9) ** 2) * ss(1, .2, np.abs(y)))
    Image.fromarray(out).save(os.path.join(OUT, 'sprites.webp'), quality=88, method=6)


def moon():
    q = 512
    y, x = np.mgrid[0:q, 0:q].astype(np.float32) / q * 2 - 1
    r = np.hypot(x, y)
    n = fbm(3, 1200, 6, .55)[::2, ::2]
    m = fbm(9, 1210, 5, .6)[::2, ::2]
    sea = ss(.46, .60, n)
    c = .95 - .32 * sea + (m - .5) * .22
    g = np.random.default_rng(5)
    for _ in range(70):
        cx, cy, cr = g.random() * 2 - 1, g.random() * 2 - 1, .012 + .07 * g.random() ** 3
        d = np.hypot(x - cx, y - cy) / cr
        c += .12 * np.exp(-((d - 1) * 4) ** 2) - .07 * (d < 1)
    c *= np.sqrt(np.clip(1 - r * r * .55, 0, 1))
    al = ss(.985, .965, r)
    im = np.dstack([c, c * .985, c * .95, al])
    Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).save(os.path.join(OUT, 'moon.webp'), quality=86, method=6)


def leaves():
    cells = [
        spray(1, 210, 62, .42), spray(2, 330, 40, .5, 9), needles(3), needles(4, snow=True),
        bare(5), willow(6), spray(7, 260, 52, .62, 5, .95), tufts(8, 7),
    ]
    sheet = np.zeros((C * 2, C * 4, 4), np.uint8)
    for k, im in enumerate(cells):
        sheet[(k // 4) * C:(k // 4 + 1) * C, (k % 4) * C:(k % 4 + 1) * C] = finish(im)
    Image.fromarray(sheet).save(os.path.join(OUT, 'leaves.webp'), quality=86, method=6, exact=True)


if __name__ == '__main__':
    leaves()
    sprites()
    moon()
