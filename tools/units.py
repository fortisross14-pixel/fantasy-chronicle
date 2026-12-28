#!/usr/bin/env python3
"""Builds every soldier, monster and boss of the game into public/units/ (units.bin + units.json).

The people come from the 3d-assets repository (strategy/bodies_light and strategy/troops, vertex colours, 1 unit tall,
facing +z). They get a skeleton here, new skins for orcs and goblins, and helmets, weapons and armour. Creatures are
sculpted from smooth blobs and thinned to a few thousand triangles.

  python3 tools/units.py [--sheet out.jpg] [names...]     (3d-assets must be checked out at ../3d-assets)
"""
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from glbread import read, parts

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A3D = os.environ.get('ASSETS3D', os.path.join(ROOT, '..', '3d-assets')) + '/strategy/'
V = lambda *a: np.array(a, float)
def srgb(h):
    h = h.lstrip('#'); c = np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)

# ------------------------------------------------------------------ skeletons: name, parent, joint
HUMAN = [('hips', None, (0, .33, -.02)), ('chest', 'hips', (0, .45, -.02)), ('head', 'chest', (0, .67, -.03)),
         ('uaA', 'chest', (.185, .62, -.04)), ('faA', 'uaA', (.30, .47, -.02)), ('haA', 'faA', (.40, .31, .02)),
         ('uaB', 'chest', (-.185, .62, -.04)), ('faB', 'uaB', (-.30, .47, -.02)), ('haB', 'faB', (-.40, .31, .02)),
         ('thA', 'hips', (.105, .29, -.02)), ('shA', 'thA', (.12, .16, -.02)), ('thB', 'hips', (-.105, .29, -.02)), ('shB', 'thB', (-.12, .16, -.02)),
         ('cape', 'chest', (0, .66, -.13)), ('wA', 'chest', (.07, .58, -.15)), ('wA2', 'wA', (.55, .82, -.20)), ('wB', 'chest', (-.07, .58, -.15)), ('wB2', 'wB', (-.55, .82, -.20)),
         ('tail', 'hips', (0, .33, -.16))]
HSEG = {'hips': ((0, .27, -.02), (0, .40, -.02)), 'chest': ((0, .45, -.02), (0, .62, -.03)), 'head': ((0, .72, -.02), (0, .95, -.02)),
        'uaA': ((.185, .62, -.04), (.30, .47, -.02)), 'faA': ((.30, .47, -.02), (.42, .27, .02)), 'uaB': ((-.185, .62, -.04), (-.30, .47, -.02)), 'faB': ((-.30, .47, -.02), (-.42, .27, .02)),
        'thA': ((.105, .27, -.02), (.12, .16, -.02)), 'shA': ((.12, .15, -.02), (.13, .03, .03)), 'thB': ((-.105, .27, -.02), (-.12, .16, -.02)), 'shB': ((-.12, .15, -.02), (-.13, .03, .03))}

class Model:
    def __init__(s, name, rig, bones, height=1.0, **meta):
        s.name, s.rig, s.bones, s.meta = name, rig, bones, dict(height=height, **meta)
        s.ix = {b[0]: i for i, b in enumerate(bones)}; s.p, s.n, s.c, s.x, s.b, s.w, s.f, s.k = [], [], [], [], [], [], [], 0
    def add(s, P, F, col, bone=None, N=None, W=None, metal=0., rough=.8, team=0., glow=0., smooth=None, sway=0):
        """bone: one name for rigid pieces; W: (indices n×2, weights n) for soft ones."""
        P = np.asarray(P, float); F = np.asarray(F, int)
        if N is None:
            fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
            if smooth is None:  # flat: every corner its own
                col = np.asarray(col, float); col = col[F.ravel()] if col.ndim == 2 else col
                if W is not None: W = (W[0][F.ravel()], W[1][F.ravel()])
                if np.ndim(glow): glow = np.asarray(glow)[F.ravel()]
                if np.ndim(team): team = np.asarray(team)[F.ravel()]
                P = P[F.ravel()]; N = np.repeat(fn, 3, 0); F = np.arange(len(P)).reshape(-1, 3)
            else:
                N = np.zeros_like(P); [np.add.at(N, F[:, i], fn) for i in range(3)]
        N = N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12); n = len(P)
        col = np.asarray(col, float); s.p.append(P); s.n.append(N); s.c.append(np.broadcast_to(col, (n, 3)).copy())
        x = np.zeros((n, 4)); x[:, 0], x[:, 1], x[:, 2], x[:, 3] = metal, rough, team, glow; s.x.append(x)
        if W is None: s.b.append(np.tile([s.ix[bone], s.ix[bone]], (n, 1))); s.w.append(np.ones(n))
        else: s.b.append(W[0]); s.w.append(W[1])
        s.f.append(F + s.k); s.k += n
        return s
    def done(s):
        for k in 'pncxbwf': setattr(s, k, np.concatenate(getattr(s, k)))
        return s

# ------------------------------------------------------------------ simple solids (y up), returned as (P, F)
def lathe(prof, n=8, squash=1.0):
    P, F = [], []
    for r, y in prof: P += [(np.cos(t) * r, y, np.sin(t) * r * squash) for t in np.arange(n) / n * 2 * np.pi]
    for i in range(len(prof) - 1):
        for j in range(n):
            a, b, c, d = i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j; F += [(a, c, b), (a, d, c)]
    return clean(np.array(P), np.array(F))
def clean(P, F):
    t = P[F]; ar = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1); return P, F[ar > 1e-10]
def box(x, y, z, w, h, d, tx=0, tz=0):
    X, Z = w / 2, d / 2; P = V([x - X, y, z - Z], [x + X, y, z - Z], [x + X, y, z + Z], [x - X, y, z + Z], [x - X + tx, y + h, z - Z + tz], [x + X - tx, y + h, z - Z + tz], [x + X - tx, y + h, z + Z - tz], [x - X + tx, y + h, z + Z - tz])
    return P, np.array([(0, 1, 2), (0, 2, 3), (4, 6, 5), (4, 7, 6), (0, 5, 1), (0, 4, 5), (1, 6, 2), (1, 5, 6), (2, 7, 3), (2, 6, 7), (3, 4, 0), (3, 7, 4)])
def tube(pts, rad, n=6):
    pts = np.asarray(pts, float); P, F = [], []
    for i, p in enumerate(pts):
        d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]; d /= np.linalg.norm(d); a = V(0, 0, 1) if abs(d[2]) < .9 else V(1, 0, 0); u = np.cross(d, a); u /= np.linalg.norm(u); v = np.cross(u, d)
        P += [p + rad[i] * (np.cos(t) * u + np.sin(t) * v) for t in np.arange(n) / n * 2 * np.pi]
    for i in range(len(pts) - 1):
        for j in range(n): a, b, c, d = i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j; F += [(a, b, c), (a, c, d)]
    k = len(P); P += [pts[0], pts[-1]]; m = (len(pts) - 1) * n
    for j in range(n): F += [(k, (j + 1) % n, j), (k + 1, m + j, m + (j + 1) % n)]
    P, F = np.array(P), np.array(F)
    # make sure it faces outward
    t = P[F]; c = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); mid = t.mean(1); o = np.array([pts[np.argmin(np.linalg.norm(pts - q, axis=1))] for q in mid])
    if ((mid - o) * c).sum() < 0: F = F[:, ::-1]
    return clean(P, F)
def plate(outline, t, z=0):
    """Flat shape in the x-y plane with thickness t (corners in counter-clockwise order)."""
    o = np.asarray(outline, float); n = len(o); P = np.concatenate([np.c_[o, np.full(n, z + t / 2)], np.c_[o, np.full(n, z - t / 2)]]); F = []
    for i in range(1, n - 1): F += [(0, i, i + 1), (n, n + i + 1, n + i)]
    for i in range(n): j = (i + 1) % n; F += [(i, n + i, n + j), (i, n + j, j)]
    return P, np.array(F)
def ball(r, c=(0, 0, 0), n=8, m=5): P, F = lathe([(np.sin(t) * r, -np.cos(t) * r) for t in np.linspace(0, np.pi, m + 1)], n); return P + V(*c), F
def rot(ax, a):
    c, s = np.cos(a), np.sin(a); return {'x': V([1, 0, 0], [0, c, -s], [0, s, c]), 'y': V([c, 0, s], [0, 1, 0], [-s, 0, c]), 'z': V([c, -s, 0], [s, c, 0], [0, 0, 1])}[ax]
def mv(pf, t=(0, 0, 0), R=None, s=1.0): P, F = pf; P = P * np.asarray(s, float); P = P @ R.T if R is not None else P; return P + V(*t), (F if np.prod(np.broadcast_to(s, 3)) > 0 else F[:, ::-1])
def flip(pf): P, F = pf; return P * V(-1, 1, 1), F[:, ::-1]
def horn(a, b, bend, r, n=6, k=5):
    a, b, bend = V(*a), V(*b), V(*bend); t = np.linspace(0, 1, k); pts = [a + (b - a) * q + bend * 4 * q * (1 - q) for q in t]
    return tube(pts, [r * (1 - q) ** .8 + .0015 for q in t], n)

IRON, STEEL, DARK, GOLD, WOOD, LEATHER, BONE = map(srgb, ('#74777c', '#b9bec5', '#2e3036', '#d9a02c', '#7a4d28', '#4a2f1d', '#d9cfb4'))

# ------------------------------------------------------------------ people
def soft(P, seg, ix, sig=.035):
    names = list(seg); D = []
    for n in names:
        a, b = V(*seg[n][0]), V(*seg[n][1]); d = b - a; t = np.clip(((P - a) @ d) / (d @ d), 0, 1); D.append(np.linalg.norm(P - (a + t[:, None] * d), axis=1))
    D = np.array(D).T; w = np.exp(-(D - D.min(1, keepdims=True)) / sig); o = np.argsort(-w, 1)[:, :2]; r = np.arange(len(P)); a, b = w[r, o[:, 0]], w[r, o[:, 1]]
    I = np.array([ix[n] for n in names]); return I[o], a / (a + b)

def limit(P, W, ix):
    """Keep head, trunk and arms apart where they come close."""
    b, w = W; b = b.copy(); w = w.copy(); y, x = P[:, 1], np.abs(P[:, 0])
    hd = (y > .70) & (x < .185); b[hd] = ix['head']; w[hd] = 1
    for s, sg in (('A', 1), ('B', -1)):
        arm = (P[:, 0] * sg > .27) & (y > .20) & (y < .60); lo = ix['fa' + s]; up = ix['ua' + s]; f = np.clip((.50 - y) / .07, 0, 1); ok = arm
        b[ok] = np.c_[np.full(ok.sum(), lo), np.full(ok.sum(), up)]; w[ok] = f[ok]
        bad = (P[:, 0] * sg < .20) & (y < .55); m = bad & ((b[:, 0] == lo) | (b[:, 0] == up)); b[m, 0] = ix['chest']; m = bad & ((b[:, 1] == lo) | (b[:, 1] == up)); b[m, 1] = b[m, 0]
    # cross-side legs never mix
    for s, o in (('A', 1), ('B', -1)):
        for part in ('th', 'sh'):
            k = ix[part + s]
            for c in (0, 1): m = (b[:, c] == k) & (P[:, 0] * o < -.005); b[m, c] = ix['hips']
    return b, w

_bodies = {}
def body(kind):
    if kind not in _bodies: _bodies[kind] = read(A3D + f'bodies_light/male_{kind}.glb')
    return _bodies[kind]

def human(name, kind, skin='#e0a878', cloth=None, colours=None, team=True, bald=True, brows=True, glow_eyes=None, rough_skin=.62, armour=None, gut=1.0, head=1.0, **meta):
    m = Model(name, 'human', HUMAN, **meta); colours = colours or {}
    for g in body(kind):
        nm = g['name']; P = g['P'].copy(); W = limit(P, soft(P, HSEG, m.ix), m.ix); o = dict(rough=.85)
        c = g['base'][:3]
        if nm == 'skin': c = srgb(skin); o['rough'] = rough_skin; c = c * (0.86 + .22 * np.clip(P[:, 1:2], 0, 1)) if np.ndim(c) == 1 else c
        elif nm.endswith('_team'):
            if cloth: c = srgb(cloth)
            else: o['team'] = 1.; c = srgb('#c9c9c9')
        elif nm == 'armour': c = srgb(armour) if armour else STEEL; o.update(metal=.85, rough=.38)
        elif nm == 'white' and glow_eyes: c = srgb(glow_eyes); o['glow'] = 1.
        if nm in colours: c = srgb(colours[nm])
        if nm == 'eyebrows' and not brows: continue
        if gut != 1.0: k = np.exp(-((P[:, 1] - .42) / .13) ** 2) * (np.abs(P[:, 0]) < .27); P[:, 2] += k * np.maximum(P[:, 2] + .05, 0) * (gut - 1)
        if head != 1.0: h = P[:, 1] > .69; f = np.clip((P[:, 1] - .64) / .08, 0, 1) * (np.abs(P[:, 0]) < .19); P += (P - V(0, .68, -.02)) * (head - 1) * f[:, None]
        m.add(P, g['F'], c, N=g['N'], W=W, **o)
    m.head = head
    return m

_troop = {}
def troop(name):
    if name not in _troop:
        g = read(A3D + f'troops/male_{name}.glb')[0]; _troop[name] = (g['P'], g['F'], g['C'][:, :3], g['N'], parts(g['P'], g['F']))
    return _troop[name]
def lift(m, name, ids, bone, at=None, frm=None, R=None, s=1.0, cmap=None, team_red=True, metal=None, **o):
    """Take pieces of a dressed troop and fix them to a bone. frm → at moves the piece."""
    P, F, C, N, L = troop(name)
    for i in ids:
        f = F[L == i]; u, inv = np.unique(f, return_inverse=True); p, c, n = P[u].copy(), C[u].copy(), N[u].copy()
        if frm is not None: p = p - V(*frm)
        p = p * s
        if R is not None: p = p @ R.T; n = n @ R.T
        if at is not None: p = p + V(*at)
        red = (c[:, 0] > .25) & (c[:, 1] < .14) & (c[:, 2] < .14); grey = np.ptp(c, axis=1) < .12; gold = (c[:, 0] > .4) & (c[:, 2] < .12) & ~red
        if cmap: c = np.broadcast_to(srgb(cmap), c.shape).copy(); red[:] = False
        elif team_red: c[red] = srgb('#c9c9c9') * (c[red].max(1, keepdims=True) / .65)
        me = np.where(gold | (grey & (c.max(1) > .1)), .85, 0.) if metal is None else np.full(len(p), metal)
        k = m.k; m.add(p, inv.reshape(-1, 3), c, bone=bone, N=n, **o); m.x[-1][:, 0] = me; m.x[-1][:, 1] = np.where(me > .5, .36, .8); m.x[-1][:, 2] = red * (1. if team_red else 0.)
    return m

HAND = V(.405, .295, .035)
TOZ = V([1, 0, 0], [0, 0, -1], [0, 1, 0])          # blade (+y) points forward (+z), its front (+z) points down
def held(m, pf, col, side='A', s=1.0, tilt=0.0, **o):
    """A piece with its grip at the origin and its blade along +y, put into a hand."""
    P, F = mv(pf, s=s, R=TOZ @ rot('x', tilt)); P = P + HAND
    if side == 'B': P, F = flip((P, F))
    m.add(P, F, col, bone='ha' + side, **o); return m

def sword(m, L=.52, s=1.0, col=STEEL, hilt=GOLD, side='A', wide=.032):
    held(m, box(0, -.05, 0, .018, .11, .018), LEATHER, side, s); held(m, box(0, .055, 0, .13, .018, .022), hilt, side, s, metal=.9, rough=.3); held(m, ball(.017, (0, -.06, 0), 6, 4), hilt, side, s, metal=.9, rough=.3)
    held(m, plate([(-wide, .07), (wide, .07), (wide * .8, L * .86), (0, L), (-wide * .8, L * .86)], .012), col, side, s, metal=.9, rough=.25); held(m, plate([(-wide * .25, .07), (wide * .25, .07), (0, L * .8)], .018), col * .8, side, s, metal=.9, rough=.3); return m
def axe(m, L=.5, s=1.0, two=False, col=IRON, side='A'):
    held(m, lathe([(.014, -.12), (.015, L)], 6), WOOD, side, s); hd = [(.01, L - .15), (.13, L - .20), (.165, L - .09), (.13, L + .02), (.01, L - .03)]
    held(m, mv(plate(hd, .022), R=rot('y', -np.pi / 2)), col, side, s, metal=.8, rough=.4); 
    if two: held(m, mv(plate(hd, .022), R=rot('y', np.pi / 2)), col, side, s, metal=.8, rough=.4)
    else: held(m, mv(box(0, L - .12, 0, .03, .06, .07), (0, 0, -.03)), col, side, s, metal=.8, rough=.4)
    return m
def club(m, L=.55, r=.06, s=1.0, spikes=0, col=WOOD, side='A'):
    held(m, lathe([(.0, -.08), (.018, -.07), (.02, .08), (r * .8, L * .6), (r, L * .85), (r * .7, L), (0, L + .01)], 7), col, side, s)
    for i in range(spikes): a = i * 2.4; y = L * (.55 + .4 * i / max(1, spikes)); held(m, tube([(np.cos(a) * r * .7, y, np.sin(a) * r * .7), (np.cos(a) * (r + .06), y + .01, np.sin(a) * (r + .06))], [.014, .001], 5), IRON, side, s, metal=.8, rough=.4)
    return m
def spear(m, L=1.1, back=.45, s=1.0, head=.15, flag=False, side='A', col=STEEL):
    held(m, lathe([(.012, -back), (.012, L)], 6), WOOD, side, s); held(m, plate([(-.008, L - .02), (.008, L - .02), (.03, L + head * .35), (0, L + head), (-.03, L + head * .35)], .014), col, side, s, metal=.9, rough=.3)
    if flag: held(m, plate([(0.0, L - .22), (.16, L - .12), (0, L - .04)], .006), srgb('#c9c9c9'), side, s, team=1.)
    return m
def halberd(m, L=1.0, s=1.0):
    spear(m, L, .45, s, .17); held(m, mv(plate([(.0, L - .16), (.12, L - .20), (.145, L - .10), (.11, L - .01), (0, L - .05)], .018), R=rot('y', -np.pi / 2)), STEEL, 'A', s, metal=.9, rough=.3); held(m, mv(plate([(0, L - .12), (.09, L - .13), (0, L - .06)], .016), R=rot('y', np.pi / 2)), STEEL, 'A', s, metal=.9, rough=.3); return m
def hammer(m, s=1.0, L=.55, w=.2, col=IRON):
    held(m, lathe([(.016, -.1), (.017, L)], 6), WOOD, 'A', s); held(m, box(0, L - .06, 0, .11, .12, w), col, 'A', s, metal=.6, rough=.5); return m
def bow(m, s=1.0, col=WOOD):
    # held in hand B, string towards the archer
    pts = [(0, y, .10 * (1 - (y / .36) ** 2) - .03) for y in np.linspace(-.36, .36, 9)]
    held(m, tube(pts, [.006, .011, .014, .016, .018, .016, .014, .011, .006], 5), col, 'B', s); held(m, tube([(0, -.36, -.03), (0, .36, -.03)], [.003, .003], 3), srgb('#d8cda8'), 'B', s); return m
def quiver(m):
    R = rot('z', .5); m.add(*mv(lathe([(.035, 0), (.045, .24), (.03, .24), (.03, .05)], 7), (.08, .40, -.21), R), LEATHER, bone='chest')
    for i in range(4): a = i * 1.57; m.add(*mv(box(np.cos(a) * .018, .22, np.sin(a) * .018, .012, .10, .012), (.08, .40, -.21), R), srgb('#d8d2c0'), bone='chest')
def staff(m, orb='#7fe07a', s=1.0, L=.75):
    held(m, tube([(0, -.42, 0), (.01, 0, 0), (-.01, .4, 0), (0, L, 0)], [.014, .017, .015, .02], 6), WOOD * .7, 'A', s)
    for i in range(4): a = i * 1.571; held(m, tube([(0, L - .04, 0), (np.cos(a) * .06, L + .04, np.sin(a) * .06), (np.cos(a) * .035, L + .15, np.sin(a) * .035)], [.014, .011, .002], 5), WOOD * .7, 'A', s)
    held(m, ball(.042, (0, L + .075, 0), 7, 5), srgb(orb), 'A', s, glow=1., rough=.2); return m
def shieldB(m, pf, col, **o): m.add(*mv(pf, (-.435, .37, .02), rot('y', -np.pi / 2)), col, bone='haB', **o); return m     # made facing +z, worn facing outward
def disc(r, d, n=12): return lathe([(0, d), (r * .6, d * .75), (r, 0), (r * .97, -.012), (0, -.01)][::-1], n)
def roundshield(m, r=.21, col=WOOD, rim=IRON, boss=IRON, team=0.):
    X = rot('x', np.pi / 2); shieldB(m, mv(disc(r, .05), R=X), col, team=team); shieldB(m, mv(lathe([(r * .92, .0), (r * 1.02, .0), (r * 1.02, .025), (r * .92, .025)], 12), R=X), rim, metal=.7, rough=.45); shieldB(m, mv(lathe([(.06, .04), (.045, .075), (0, .09)], 8), R=X), boss, metal=.8, rough=.4); return m
def kite(m, s=1.0, col=None, rim=STEEL):
    o = [(-.17, .20), (0, .24), (.17, .20), (.17, .0), (.10, -.17), (0, -.30), (-.10, -.17), (-.17, .0)][::-1]; q = lambda k, t, z: mv(plate([(x * k, y * k) for x, y in o][::-1], t, z), s=s)
    shieldB(m, q(1.06, .02, -.005), rim, metal=.85, rough=.35); shieldB(m, q(.97, .02, .006), srgb('#c9c9c9') if col is None else srgb(col), team=1. if col is None else 0.); shieldB(m, mv(box(0, -.22, .02, .035, .42, .012), s=s), GOLD, metal=.9, rough=.3); shieldB(m, mv(box(0, .02, .02, .28, .035, .012), s=s), GOLD, metal=.9, rough=.3); return m
def towershield(m, col='#3a3d44', s=1.0):
    P, F = box(0, -.34, 0, .42, .72, .03); P[:, 2] -= (P[:, 0] / .21) ** 2 * .05; shieldB(m, mv((P, F), s=s), srgb(col), metal=.6, rough=.5)
    for x in (-.17, 0, .17): shieldB(m, mv(box(x, -.36, .012 - (x / .21) ** 2 * .05, .035, .76, .03), s=s), IRON, metal=.8, rough=.4)
    for i in range(3): shieldB(m, mv(tube([(0, -.2 + i * .2, .03), (0, -.2 + i * .2, .13)], [.025, .002], 6), s=s), IRON, metal=.85, rough=.35)
    return m

# head gear; the skull of the bodies is about .16 wide and reaches y = 1.0
def hd(m, pf, col, **o):
    P, F = pf; h = getattr(m, 'head', 1.0); m.add((P - V(0, .68, -.02)) * h + V(0, .68, -.02), F, col, bone='head', **o); return m
def cap(m, col, r=.168, y0=.86, y1=1.03, z=-.03, **o): hd(m, mv(lathe([(r * 1.02, y0), (r, y0 + .05), (r * .82, y1 - .05), (r * .4, y1 - .005), (0, y1)], 10, 1.05), (0, 0, z)), col, **o); return m
def horned(m, col=IRON, horn_col=BONE, size=1.0):
    cap(m, col, metal=.8, rough=.42); hd(m, mv(lathe([(.18, .855), (.18, .90), (.165, .905)], 10, 1.05), (0, 0, -.03)), LEATHER)
    for s in (1, -1): pf = horn((.13, .93, -.03), (.30 * size, 1.13 * (1 if size < 1.2 else 1.05), .02), (.07, -.05, 0), .042 * size); hd(m, pf if s > 0 else flip(pf), horn_col)
    hd(m, mv(box(0, .80, 0, .035, .10, .02), (0, 0, .135)), col, metal=.8, rough=.42); return m
def greathelm(m, col=STEEL, trim=GOLD):
    hd(m, mv(lathe([(.150, .68), (.175, .74), (.178, .92), (.155, 1.0), (.09, 1.045), (0, 1.05)], 10, 1.12), (0, 0, .0)), col, metal=.9, rough=.33); hd(m, box(0, .845, .195, .26, .022, .02), DARK * .2); hd(m, box(0, .70, .197, .03, .31, .016), trim, metal=.9, rough=.3); hd(m, box(0, .868, .197, .30, .02, .018), trim, metal=.9, rough=.3)
    for x in (-.06, -.03, .03, .06): hd(m, box(x, .74, .198, .010, .05, .012), DARK * .2)
    return m
def plume(m, col='#c9c9c9', team=1., y=1.03, h=.16, back=.2): hd(m, tube([(0, y - .02, -.02), (0, y + h * .8, -.04), (0, y + h, -.12), (0, y + h * .5, -.12 - back), (0, y - .06, -.15 - back)], [.018, .045, .055, .045, .008], 6), srgb(col), team=team)
def hood(m, col, peak=.08, **o):
    """A cowl with a mantle on the shoulders and one clean opening for the face."""
    c = srgb(col); n = 14; P, F = [], []; k = n + 1
    rows = [(.565, .262, 0, 0), (.64, .215, 0, 0), (.705, .168, 0, .012), (.735, .186, .62, .01), (.79, .200, .86, .0), (.87, .200, .92, -.004), (.94, .186, .80, -.004), (.985, .155, .0, .012), (1.04, .085, 0, -.02), (1.06, .004, 0, -.05)]
    for y, r, g, dz in rows:
        for i in range(k):
            a = g + (6.2832 - 2 * g) * i / n; back = max(0., -np.cos(a)); lip = .018 if g and i in (0, n) else 0
            P.append((np.sin(a) * (r + lip), y + (.012 * np.cos(i * 3.14159) if y < .57 else 0), np.cos(a) * r * 1.12 - .035 + dz + lip * 1.6 - back * max(0, y - .90) * peak * 9))
    for q in range(len(rows) - 1):
        for i in range(n): a, b, d, e = q * k + i, q * k + i + 1, (q + 1) * k + i + 1, (q + 1) * k + i; F += [(a, b, d), (a, d, e)]
    P, F = clean(np.array(P), np.array(F)); w = np.clip((P[:, 1] - .64) / .08, 0, 1); W = (np.tile([m.ix['head'], m.ix['chest']], (len(P), 1)), w)
    m.add(P, F, c, W=W, **o); m.add(P * V(.955, .99, .955), F[:, ::-1], c * .3, W=W); return m
def crown(m, col=GOLD, y=.95, r=.165, n=8, h=.13):
    hd(m, mv(lathe([(r, y), (r * 1.06, y + .05), (r * .98, y + .05), (r * .94, y)], 12, 1.05), (0, 0, -.03)), col, metal=.95, rough=.25)
    for i in range(n): a = i / n * 2 * np.pi; c, s = np.cos(a), np.sin(a); hd(m, tube([(c * r * 1.03, y + .04, s * r * 1.05 - .03), (c * r * 1.15, y + h, s * r * 1.18 - .03)], [.022, .001], 5), col, metal=.95, rough=.25)
def tusks(m, s=1.0):
    for q in (1, -1): pf = horn((.05, .745, .13), (.075, .835, .185), (.01, 0, .03), .018 * s, 5, 4); hd(m, pf if q > 0 else flip(pf), BONE)
def ears(m, skin, L=.2, up=.05):
    for q in (1, -1): P, F = plate([(0, -.03), (L * .5, -.015), (L, up), (L * .45, .055), (0, .045)], .02); pf = mv((P, F), (.13, .845, -.02), rot('y', .45)); hd(m, pf if q > 0 else flip(pf), srgb(skin))
def longnose(m, skin): hd(m, horn((0, .825, .13), (0, .755, .30), (0, .025, .02), .035, 6, 5), srgb(skin) * .92)
def pads(m, col=IRON, spikes=True, team=0., s=1.0):
    for q, b in ((1, 'uaA'), (-1, 'uaB')):
        pf = mv(lathe([(.105, -.05), (.10, .0), (.07, .055), (0, .075)], 8), (.225, .635, -.035), rot('z', -.75), s); m.add(*(pf if q > 0 else flip(pf)), col, bone=b, metal=.8 * (1 - team), rough=.42, team=team)
        if spikes:
            pf = tube([(.265, .665, -.035), (.355, .765, -.035)], [.028, .001], 5); m.add(*(pf if q > 0 else flip(pf)), BONE, bone=b)
def cape(m, col=None, L=.5, tatter=True, w=.19, glow=0.):
    n, k = 7, 6; P, F = [], []
    for j in range(k):
        f = j / (k - 1)
        for i in range(n): x = (i / (n - 1) - .5) * 2; P.append((x * w * (1 + f * .45), .67 - f * L - (.05 * ((i * 7) % 3) / 2 if tatter and j == k - 1 else 0), -.205 - f * .10 + .05 * x * x * (1 - f) - .02 * np.cos(x * 5)))
    for j in range(k - 1):
        for i in range(n - 1): a = j * n + i; F += [(a, a + 1, a + n + 1), (a, a + n + 1, a + n)]
    P, F = np.array(P), np.array(F); f = np.clip((.67 - P[:, 1]) / L, 0, 1); W = (np.tile([m.ix['cape'], m.ix['chest']], (len(P), 1)), np.clip(f * 2.2, 0, 1)); c = srgb(col) if col else srgb('#c9c9c9'); te = 0. if col else 1.
    P2 = P + V(0, 0, -.006); m.add(P, F[:, ::-1], c * .8, W=W, smooth=1, team=te); m.add(P2, F, c, W=W, smooth=1, team=te); return m
def beard(m, col='#8a8f96', L=.22): hd(m, mv(lathe([(.0, -L), (.05, -L * .7), (.115, -.03), (.125, .03), (.08, .06), (0, .06)], 9, .75), (0, .74, .07)), srgb(col))
def loin(m, col): m.add(*mv(lathe([(.24, .14), (.22, .30), (.205, .38)], 11, .95), (0, 0, -.02)), srgb(col), bone='hips')
def belt(m, col=LEATHER, y=.37, r=.235): m.add(*mv(lathe([(r, y), (r * 1.03, y + .02), (r, y + .05)], 12, .98), (0, 0, -.015)), col, bone='hips'); m.add(*box(0, y - .005, r * .97 - .03, .07, .06, .03), GOLD, bone='hips', metal=.9, rough=.3)
def tail(m, col, L=.5, tip=True):
    t = np.linspace(0, 1, 6); m.add(*tube([(0, .33 - .16 * q + .25 * q * q, -.15 - L * q) for q in t], [.045 * (1 - q) + .008 for q in t], 6), srgb(col), bone='tail')
    if tip: m.add(*mv(plate([(-.06, 0), (0, -.10), (.06, 0), (0, .05)], .015), (0, .42, -.15 - L), rot('x', np.pi / 2)), srgb(col) * .6, bone='tail')
def batwings(m, col, mem, span=1.05, arm='wA'):
    root, wrist = V(.07, .58, -.15), V(.55, .82, -.20); tips = [V(span + .1, .92, -.22), V(span, .50, -.26), V(span * .72, .28, -.27), V(.36, .26, -.25)]
    for q in (1, -1):
        sd = 'A' if q > 0 else 'B'; f = (lambda pf: pf) if q > 0 else flip; w1, w2 = 'w' + sd, 'w' + sd + '2'
        m.add(*f(tube([root, wrist], [.035, .022], 6)), srgb(col), bone=w1)
        for t in tips[:3]: m.add(*f(tube([wrist, (wrist + t) / 2 + V(0, .02, -.02), t], [.018, .012, .003], 5)), srgb(col), bone=w2)
        P = np.array([root, wrist, *tips, V(.10, .36, -.20)]); F = np.array([(1, 3, 2), (1, 4, 3), (1, 5, 4), (0, 5, 1), (0, 6, 5)]); W = (np.array([[m.ix[w1], m.ix[w1]], [m.ix[w1], m.ix[w2]], *[[m.ix[w2], m.ix[w2]]] * 3, [m.ix[w1], m.ix[w2]], [m.ix[w1], m.ix[w1]]]), np.array([1, .5, 1, 1, 1, .6, 1.]))
        if q < 0: P = P * V(-1, 1, 1); F = F[:, ::-1]
        m.add(P, F, srgb(mem), W=W, rough=.7); m.add(P + V(0, 0, -.004), F[:, ::-1], srgb(mem) * .8, W=W, rough=.7)
    return m
def keg(m):
    R = rot('z', np.pi / 2); at = (0, .56, -.30); m.add(*mv(lathe([(0, -.17), (.11, -.17), (.145, -.06), (.145, .06), (.11, .17), (0, .17)], 9), at, R), WOOD, bone='chest')
    for y in (-.1, .1): m.add(*mv(lathe([(.135, y - .012), (.146, y - .012), (.146, y + .012), (.135, y + .012)], 9), at, R), IRON, bone='chest', metal=.8, rough=.4)
    m.add(*tube([(.02, .70, -.30), (.05, .78, -.32), (.03, .84, -.30)], [.008, .008, .006], 5), srgb('#c9b98a'), bone='chest'); m.add(*ball(.022, (.03, .85, -.30), 6, 4), srgb('#ffb040'), bone='chest', glow=1.); return m
def warbanner(m, col=None):
    m.add(*tube([(0, .4, -.2), (0, 1.75, -.24)], [.016, .014], 6), WOOD, bone='chest'); m.add(*tube([(-.2, 1.68, -.235), (.2, 1.68, -.235)], [.011, .011], 5), WOOD, bone='chest'); c = srgb(col) if col else srgb('#c9c9c9')
    m.add(*plate([(-.18, 1.67), (-.18, 1.2), (0, 1.1), (.18, 1.2), (.18, 1.67)], .01, -.235), c, bone='chest', team=0. if col else 1.); m.add(*ball(.03, (0, 1.77, -.24), 7, 4), GOLD, bone='chest', metal=.9, rough=.3)

# ------------------------------------------------------------------ sculpting creatures from blobs
class Sculpt:
    def __init__(s): s.q = []
    def blob(s, a, b, ra, rb, bone, col, sq=(1, 1, 1), both=False):
        """Round limb from a to b. sq widens it along an axis. both = also on the other side (names end in A → B)."""
        s.q.append((V(*a), V(*b), ra, rb, bone, srgb(col) if isinstance(col, str) else col, V(*sq)))
        if both: s.q.append((V(*a) * V(-1, 1, 1), V(*b) * V(-1, 1, 1), ra, rb, bone.replace('A', 'B'), srgb(col) if isinstance(col, str) else col, V(*sq)))
        return s
    def dist(s, P):
        D = np.empty((len(s.q), len(P)), np.float32)
        for i, (a, b, ra, rb, _, _, sq) in enumerate(s.q):
            p, A, B = P / sq, a / sq, b / sq; d = B - A; L = d @ d; t = np.clip(((p - A) @ d) / L, 0, 1) if L > 1e-12 else np.zeros(len(p)); D[i] = (np.linalg.norm(p - A - t[:, None] * d, axis=1) - (ra + (rb - ra) * t)) * sq.min()
        return D
    def field(s, D, k): m = D.min(0); return m - k * np.log(np.exp(-(D - m) / k).sum(0))
    def mesh(s, m, k=.03, cell=.03, tris=3000, paint=None, rough=.75, sig=None, metal=0.):
        import fast_simplification
        from skimage.measure import marching_cubes
        ends = np.array([[np.minimum(q[0], q[1]) - max(q[2], q[3]) * q[6].max(), np.maximum(q[0], q[1]) + max(q[2], q[3]) * q[6].max()] for q in s.q]); lo, hi = ends[:, 0].min(0) - k * 3 - cell, ends[:, 1].max(0) + k * 3 + cell
        ax = [np.arange(lo[i], hi[i] + cell, cell) for i in range(3)]; G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3); f = np.concatenate([s.field(s.dist(g), k) for g in np.array_split(G, max(1, len(G) // 200000))]).reshape([len(a) for a in ax])
        P, F, _, _ = marching_cubes(f, 0, spacing=(cell,) * 3); P = P + lo; F = F[:, ::-1]
        if len(F) > tris: P, F = fast_simplification.simplify(P.astype(np.float32), F.astype(np.int32), 1 - tris / len(F)); P = P.astype(float)
        P, F = clean(P, F); t = P[F]; fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); N = np.zeros_like(P); [np.add.at(N, F[:, i], fn) for i in range(3)]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
        D = s.dist(P); e = 1e-3
        if (np.sign(s.field(s.dist(P[:200] + N[:200] * .01), k) - s.field(D[:, :200], k)).mean()) < 0: F = F[:, ::-1]; N = -N
        w = np.exp(-(D - D.min(0)) / (k * 1.1)); C = np.einsum('ij,ik->jk', w, np.array([q[5] for q in s.q])) / w.sum(0)[:, None]
        names = sorted({q[4] for q in s.q}); bd = np.array([np.min([D[i] for i, q in enumerate(s.q) if q[4] == n], 0) for n in names]).T; bw = np.exp(-(bd - bd.min(1, keepdims=True)) / (sig or k * 1.3)); o = np.argsort(-bw, 1)[:, :2]; r = np.arange(len(P)); wa = bw[r, o[:, 0]]; wb = bw[r, o[:, 1]] if len(names) > 1 else 0 * wa
        if len(names) < 2: o = np.c_[o[:, 0], o[:, 0]]
        ao = np.clip(s.field(s.dist(P + N * k * 4), k) / (k * 4), 0, 1); C = C * (.45 + .55 * ao[:, None]); C = paint(P, N, C) if paint else C
        m.add(P, F, np.clip(C, 0, 1), N=N, W=(np.array([m.ix[n] for n in names])[o], wa / (wa + wb + 1e-9)), rough=rough, metal=metal); return m
def mottled(a, b, belly=None, sc=4.0, seed=1, stripe=None):
    a, b = srgb(a), srgb(b); r = np.random.RandomState(seed); K = r.normal(size=(7, 3)) * sc; ph = r.rand(7) * 6.28
    def f(P, N, C):
        v = np.sin(P @ K.T + ph).sum(1) / 4; t = np.clip(.5 + v * .6, 0, 1)[:, None]; k = a * (1 - t) + b * t; lum = C.mean(1, keepdims=True) / max(1e-3, C.mean()); c = C * .5 + k * .5 * np.clip(lum, .4, 1.3)
        if belly is not None: u = np.clip(-N[:, 1:2] * 1.3 - .15, 0, 1); c = c * (1 - u) + srgb(belly) * u * np.clip(lum, .5, 1.2)
        if stripe is not None: u = np.clip(N[:, 1:2] - .55, 0, 1) * 2 * (np.abs(P[:, :1]) < .22 * np.abs(P[:, 0]).max()); c = c * (1 - u * .7) + srgb(stripe) * u * .7
        return c
    return f

def quad(j): # joints of a four-legged animal
    return [('body', None, j['body']), ('front', 'body', j['front']), ('neck', 'front', j['neck']), ('head', 'neck', j['head']), ('jaw', 'head', j['jaw'])] + \
        [x for s, q in (('A', 1), ('B', -1)) for x in (('f1' + s, 'front', (j['f1'][0] * q, *j['f1'][1:])), ('f2' + s, 'f1' + s, (j['f2'][0] * q, *j['f2'][1:])), ('b1' + s, 'body', (j['b1'][0] * q, *j['b1'][1:])), ('b2' + s, 'b1' + s, (j['b2'][0] * q, *j['b2'][1:])))] + \
        [('t1', 'body', j['t1']), ('t2', 't1', j['t2'])]

# ------------------------------------------------------------------ rosters
SKIN = '#e0a878'
def kettle(m, col=None): lift(m, 'medieval_archer', [3, 7], 'head'); return m
def conical(m): lift(m, 'classical_age_swordsman', [3, 4, 5, 10], 'head'); return m
def morion(m): lift(m, 'renaissance_swordsman', [4, 6, 8, 13, 14], 'head', at=(0, 0, -.02)); return m
def visor(m): lift(m, 'medieval_knight', [13, 17, 18, 34, 36], 'head', at=(0, -.505, -.005)); return m
def straw(m): lift(m, 'medieval_worker', [1, 2], 'head'); return m
def moustache(m): lift(m, 'medieval_archer', [13], 'head', at=(0, 0, .01)); return m

def swordsman(): m = human('swordsman', 'medieval', height=2.2); kettle(m); sword(m); return kite(m)
def pikeman(): m = human('pikeman', 'medieval', height=2.2, skin='#cf9468'); conical(m); return halberd(m, 1.05)
def archer(): m = human('archer', 'bronze_age', height=2.15, colours={'cream': '#7a5a3a', 'leather': '#3a2618'}); hood(m, '#c9c9c9', team=1.); quiver(m); return bow(m, 1.15)
def guard(): m = human('guard', 'medieval', height=2.35, armour='#d8b45a'); visor(m); halberd(m, 1.05); return cape(m, tatter=False)
def knight(): m = human('knight', 'medieval', height=2.2); greathelm(m); plume(m); kite(m, .9); return spear(m, 1.35, .5, 1., .16, True)
def hero(): m = human('hero', 'medieval', height=2.65, armour='#e6e9ee', colours={'leather': '#5a3a1c'}); crown(m, y=.93); beard(m, '#6a4326', .10); sword(m, .66, 1.1, srgb('#dfe9f5')); pads(m, GOLD, False); cape(m, tatter=False, L=.55); return kite(m, 1.05)
def worker(): m = human('worker', 'bronze_age', height=2.05, cloth='#8a6b42', colours={'cream': '#c9b48a'}); straw(m); moustache(m); return hammer(m, 1., .42, .16)
def woodsman(): m = human('woodsman', 'bronze_age', height=2.05, cloth='#4f6b3c', colours={'cream': '#c9b48a'}, skin='#c98a5e'); lift(m, 'medieval_archer', [10, 11], 'head'); beard(m, '#5a3418', .12); return axe(m, .44)
def villager(): m = human('villager', 'bronze_age', height=2.0, colours={'leather': '#4a2f1d'}, skin='#e6b48a'); lift(m, 'renaissance_swordsman', [7, 9], 'head', at=(0, 0, -.02)); return m

G1, G2, ORC, ORC2 = '#7d9e3a', '#93ad48', '#6f8a4a', '#5c7350'
def goblin(name='goblin', skin=G1, **k): m = human(name, 'stone_age', skin=skin, cloth='#6b3a24', colours={'fur': '#4a3524', 'eyebrows': '#26300f'}, height=1.5, gut=.8, head=1.22, glow_eyes='#ffe27a', **k); ears(m, skin); longnose(m, skin); return m
def gob_raider(): m = goblin(); cap(m, IRON * .8, metal=.7, rough=.5); axe(m, .40, 1.1); return roundshield(m, .19)
def gob_archer(): m = goblin('goblin_archer', G2); hood(m, '#5a3b2a'); quiver(m); return bow(m, 1.1, WOOD * .6)
def sapper(): m = goblin('sapper', '#a3a83e'); cap(m, LEATHER, y0=.88); keg(m); held(m, lathe([(.016, -.08), (.02, .30)], 6), WOOD); held(m, ball(.05, (0, .33, 0), 6, 4), srgb('#ff8a2a'), glow=1.); return m
def wolfrider(): m = goblin('wolf_rider', '#6f8f3a'); horned(m, IRON, size=.8); spear(m, .85, .35, 1.05); return cape(m, '#3a2a20', .4)
def orc(name='orc', skin=ORC, h=2.35, **k): m = human(name, 'stone_age', skin=skin, cloth='#7a2a1e', colours={'fur': '#3a2a1e', 'eyebrows': '#20280f'}, height=h, gut=1.15, glow_eyes='#ffd34a', **k); tusks(m); return m
def orc_grunt(): m = orc(); horned(m, size=.85); pads(m); axe(m, .50, 1.15); return roundshield(m, .23, srgb('#6a2f22'))
def orc_brute(): m = human('orc_brute', 'medieval', skin=ORC2, cloth='#4a1c16', armour='#4b4e54', glow_eyes='#ffd34a', height=2.75); tusks(m, 1.2); horned(m, DARK * 1.4, size=1.0); pads(m, DARK * 1.4); club(m, .52, .055, 1.15, 9, DARK * 1.6); return towershield(m)
def shaman():
    m = orc('shaman', '#7f8f5c', 2.3); hd(m, mv(lathe([(.10, .78), (.15, .86), (.16, .97), (.10, 1.05), (0, 1.06)], 9, 1.1), (0, 0, .03)), BONE)
    for x in (-.055, .055): hd(m, ball(.035, (x, .885, .185), 6, 4), DARK * .15)
    for s in (1, -1): pf = horn((.10, 1.0, 0), (.24, 1.34, -.06), (.08, 0, 0), .03); hd(m, pf if s > 0 else flip(pf), BONE * .9)
    staff(m, '#8dff6a', 1.1); cape(m, '#3c2a4a', .55); loin(m, '#3c2a4a')
    for i in range(7): a = -1.2 + i * .4; m.add(*mv(lathe([(.0, -.04), (.012, -.02), (.009, .02), (0, .03)], 5), (np.sin(a) * .20, .56 - .05 * np.cos(a), .12 + np.cos(a) * .05)), BONE, bone='chest')
    return m
def troll():
    m = human('troll', 'stone_age', skin='#6d8a86', cloth='#4a3a2a', colours={'fur': '#3b3424', 'eyebrows': '#23302e'}, height=4.6, gut=1.35, head=.86, glow_eyes='#ffb84a'); tusks(m, 1.5); longnose(m, '#6d8a86')
    for s in (1, -1): pf = horn((.10, .97, -.02), (.17, 1.10, .04), (.03, 0, 0), .03); hd(m, pf if s > 0 else flip(pf), BONE * .8)
    club(m, .62, .085, 1.15, 5, WOOD * .7); r = np.random.RandomState(3)
    for i in range(14): a = r.uniform(-1.9, 1.9); y = r.uniform(.45, .68); m.add(*mv(lathe([(.05, 0), (.03, .03), (0, .04)], 6), (np.sin(a) * .20, y, -.16 - .02 * np.cos(a)), rot('x', -1.4)), srgb('#4d6b2a'), bone='chest')
    return m
def dark_knight(): m = human('dark_knight', 'medieval', skin='#8a7a70', cloth='#5a1220', armour='#33353c', height=2.65, glow_eyes='#ff4a2a'); greathelm(m, DARK * 1.5, srgb('#8a1f24')); hd(m, box(0, .845, .197, .24, .014, .018), srgb('#ff3a1a'), glow=1.); plume(m, '#7a1420', 0.); pads(m, DARK * 1.5); cape(m, '#4a0f1a', .55); sword(m, .74, 1.12, DARK * 2.4, srgb('#8a1f24')); return m
def dark_rider(): m = human('dark_rider', 'medieval', skin='#8a7a70', cloth='#5a1220', armour='#33353c', height=2.4, glow_eyes='#ff4a2a'); greathelm(m, DARK * 1.5, srgb('#8a1f24')); hd(m, box(0, .845, .197, .24, .014, .018), srgb('#ff3a1a'), glow=1.); pads(m, DARK * 1.5); cape(m, '#4a0f1a', .5); return spear(m, 1.3, .5, 1.05, .2, False, col=DARK * 2.4)

def bones_man(name, h=2.15, col=BONE, eye='#6fe0ff', **k):
    m = Model(name, 'human', HUMAN, height=h, **k); c = np.array(col); A = lambda pf, b, cc=None, **o: m.add(*pf, c if cc is None else cc, bone=b, **o)
    m.head = 1.0; A(mv(lathe([(.05, .72), (.09, .76), (.135, .84), (.14, .92), (.10, .985), (0, 1.0)], 10, 1.12), (0, 0, -.02)), 'head'); A(box(0, .70, .075, .13, .05, .07), 'head'); A(box(0, .755, .115, .12, .02, .02), 'head', c * .75)
    for s in (1, -1): A(ball(.036, (s * .052, .855, .115), 7, 5), 'head', DARK * .15); A(ball(.014, (s * .052, .855, .145), 5, 4), 'head', srgb(eye), glow=1.)
    A(plate([(-.014, .79), (.014, .79), (0, .825)], .02, .135), 'head', DARK * .15)
    for i in range(6): A(ball(.028, (0, .40 + i * .05, -.05), 6, 4), 'chest' if i > 1 else 'hips')
    for i in range(5):
        y = .60 - i * .045; w = .135 - abs(i - 1.5) * .012
        for s in (1, -1): pf = tube([(0, y, -.06), (w * .8, y + .012, -.05), (w, y - .012, .02), (w * .6, y - .03, .085), (.012, y - .035, .095)], [.012, .013, .013, .011, .009], 5); A(pf if s > 0 else flip(pf), 'chest')
    A(box(0, .42, .088, .026, .17, .014), 'chest'); A(tube([(-.18, .635, -.03), (0, .62, .03), (.18, .635, -.03)], [.014, .012, .014], 5), 'chest'); A(tube([(-.10, .34, -.02), (0, .31, -.05), (.10, .34, -.02)], [.035, .03, .035], 6), 'hips')
    for s, sd in ((1, 'A'), (-1, 'B')):
        f = (lambda q: q) if s > 0 else flip
        for a, b, bn, r in ((V(.185, .62, -.04), V(.30, .47, -.02), 'ua', .02), (V(.30, .47, -.02), V(.40, .315, .02), 'fa', .017), (V(.105, .29, -.02), V(.12, .165, -.02), 'th', .023), (V(.12, .16, -.02), V(.13, .04, -.01), 'sh', .019)):
            A(f(tube([a, a + (b - a) * .15, a + (b - a) * .85, b], [r * 1.6, r, r * .9, r * 1.5], 6)), bn + sd)
        A(f(box(.13, 0, .03, .06, .035, .16, .008, .03)), 'sh' + sd); A(f(ball(.03, (.405, .295, .03), 6, 4)), 'fa' + sd)
    return m
def skeleton(): m = bones_man('skeleton'); cap(m, IRON * .7, r=.150, y0=.90, y1=1.02, z=-.02, metal=.7, rough=.55); sword(m, .50, 1.05, IRON * .9, IRON); return roundshield(m, .20, WOOD * .7)
def skel_archer(): m = bones_man('skeleton_archer'); hood(m, '#3d3a44'); quiver(m); return bow(m, 1.15, BONE * .7)
def wraith():
    m = Model('wraith', 'human', HUMAN, height=2.6, ghost=1); c = '#23303a'; m.head = 1.0; hood(m, c, .12)
    for s in (1, -1): hd(m, ball(.022, (s * .055, .85, .11), 6, 4), srgb('#8ffff0'), glow=1.)
    n = 12; ys = [.72, .60, .45, .30, .14, -.02]; rs = [.10, .20, .19, .21, .24, .20]; P, F = [], []
    for j, (y, q) in enumerate(zip(ys, rs)):
        for i in range(n): a = i / n * 6.283; P.append((np.cos(a) * q, y - (.10 * (i % 2) if j == 5 else 0), np.sin(a) * q * .8 - .03 - j * .012))
    for j in range(len(ys) - 1):
        for i in range(n): a, b = j * n + i, j * n + (i + 1) % n; F += [(a, b + n, b), (a, a + n, b + n)]
    P, F = np.array(P), np.array(F); t = np.clip((.55 - P[:, 1]) / .5, 0, 1); W = (np.tile([m.ix['tail'], m.ix['chest']], (len(P), 1)), t); gl = np.clip(.12 - P[:, 1], 0, 1) * 1.2; cc = srgb(c) * (1 - t[:, None]) + srgb('#3f8f95') * t[:, None]; m.add(P, F[:, ::-1], cc, W=W, smooth=1, glow=gl); m.add(P * V(.97, 1, .97), F, cc * .3, W=W, smooth=1)
    for s, sd in ((1, 'A'), (-1, 'B')):
        f = (lambda q: q) if s > 0 else flip; m.add(*f(tube([(.17, .62, -.04), (.30, .47, -.02)], [.075, .07], 8)), srgb(c), bone='ua' + sd); m.add(*f(tube([(.29, .48, -.02), (.40, .31, .02)], [.06, .10], 8)), srgb(c), bone='fa' + sd); m.add(*f(tube([(.39, .32, .02), (.42, .26, .04)], [.03, .012], 5)), srgb('#9fd8d8'), bone='fa' + sd, glow=.35)
    held(m, lathe([(.014, -.5), (.014, .62)], 6), WOOD * .4); held(m, mv(plate([(0, .60), (.14, .66), (.30, .60), (.42, .46), (.28, .53), (.13, .56), (0, .54)], .012), R=rot('y', -np.pi / 2)), srgb('#aef5ee'), metal=.7, rough=.25, glow=.25); return cape(m, c, .62)
def gargoyle():
    m = human('gargoyle', 'stone_age', skin='#7b7f86', cloth='#54575e', colours={'fur': '#5b5e66', 'eyebrows': '#3d4046', 'tongue': '#8a4a3a'}, height=2.3, gut=.85, glow_eyes='#ff7a3a', rough_skin=.9); ears(m, '#7b7f86', .15, .10); tusks(m, 1.1); batwings(m, '#6a6d74', '#4a3f48'); tail(m, '#7b7f86')
    for s in (1, -1): pf = horn((.09, .95, .0), (.16, 1.20, -.10), (.06, .02, .03), .036); hd(m, pf if s > 0 else flip(pf), DARK * 1.8)
    return m
# ---- bosses made from people
def ogre():
    m = human('boss_ogre', 'stone_age', skin='#a88a5a', cloth='#8a2a1a', colours={'fur': '#4a321e', 'eyebrows': '#2a1a0c'}, height=6.4, gut=1.45, head=.9, glow_eyes='#ffcf4a'); tusks(m, 1.7); horned(m, IRON, size=1.35); pads(m, IRON, True, s=1.15); belt(m, r=.262); club(m, .66, .10, 1.12, 14, WOOD * .75); cape(m, '#5a3a22', .5)
    m.add(*mv(ball(.05, (0, .33, .27), 8, 6)), BONE, bone='hips'); warbanner(m, '#8a2018'); return m
def river_troll():
    m = human('boss_troll', 'stone_age', skin='#5f8f7a', cloth='#3a4a2a', colours={'fur': '#3f5a2c', 'eyebrows': '#1f3a2a'}, height=7.0, gut=1.5, head=.82, glow_eyes='#c8ff5a'); tusks(m, 1.9); longnose(m, '#5f8f7a'); ears(m, '#5f8f7a', .20, .06); r = np.random.RandomState(8)
    for i in range(46):
        a = r.uniform(-2.2, 2.2); y = r.uniform(.42, .72); L = r.uniform(.08, .20); p = V(np.sin(a) * .215, y, -.03 - np.cos(a) * .19) if abs(a) < 1.9 else V(np.sin(a) * .2, y, .02); m.add(*tube([p, p + V(np.sin(a) * .03, -L * .5, -.02), p + V(np.sin(a) * .03, -L, -.01)], [.022, .018, .002], 4), srgb('#4d7a2e') * r.uniform(.6, 1.2), bone='chest')
    for i in range(12): a = i * .52; hd(m, tube([(np.cos(a) * .12, .97, np.sin(a) * .12 - .03), (np.cos(a) * .19, .90, np.sin(a) * .19 - .03), (np.cos(a) * .20, .74 - .05 * (i % 3), np.sin(a) * .20 - .03)], [.02, .022, .003], 4), srgb('#3f6a28')) if not 1 < i < 5 else None
    club(m, .72, .11, 1.2, 0, srgb('#5a4a34')); held(m, ball(.07, (.05, .52, .05), 6, 4), srgb('#4d7a2e'), 'A', 1.2); return m
def jarl():
    m = human('boss_jarl', 'medieval', skin='#8fb4c9', cloth='#2f4a6a', armour='#8fa6b8', height=7.2, glow_eyes='#aef4ff'); beard(m, '#eaf6ff', .30); horned(m, srgb('#8fa6b8'), srgb('#d8f2ff'), 1.4); cape(m, '#e4eef4', .58); axe(m, .74, 1.25, True, srgb('#bfe9ff'))
    for s, b in ((1, 'uaA'), (-1, 'uaB')):
        for i in range(5): pf = tube([(.21 + i * .012, .67, -.10 + i * .035), (.27 + i * .03, .83 - abs(i - 2) * .03, -.13 + i * .05)], [.03, .001], 5); m.add(*(pf if s > 0 else flip(pf)), srgb('#c9f1ff'), bone=b, glow=.18, rough=.15)
    m.add(*mv(lathe([(.20, .60), (.25, .66), (.23, .73), (.16, .74)], 11, .95), (0, 0, -.04)), srgb('#dfe9ee'), bone='chest', rough=.95); return m
def lich():
    m = bones_man('boss_lich', 6.6, srgb('#cfd3c2'), '#9a5cff'); crown(m, srgb('#caa24a'), .95, .15, 9, .20); c = '#2a1a3c'
    n = 14; ys = [.40, .28, .14, .0]; rs = [.17, .22, .28, .34]; P, F = [], []
    for j, (y, q) in enumerate(zip(ys, rs)):
        for i in range(n): a = i / n * 6.283; P.append((np.cos(a) * q, y - (.06 * (i % 2) if j == 3 else 0), np.sin(a) * q * .85 - .03))
    for j in range(3):
        for i in range(n): a, b = j * n + i, j * n + (i + 1) % n; F += [(a, a + n, b + n), (a, b + n, b)]
    P, F = np.array(P), np.array(F); m.add(P, F[:, ::-1], srgb(c), bone='hips', smooth=1); m.add(P * .97, F, srgb(c) * .4, bone='hips', smooth=1); cape(m, c, .66, w=.24); pads(m, srgb('#caa24a'), True); staff(m, '#a86bff', 1.25, .95)
    for i in range(10): a = i * .628; m.add(*mv(lathe([(.03, 0), (.035, .10), (0, .16)], 5), (np.cos(a) * .19, .60, np.sin(a) * .15 - .04), rot('z', -np.cos(a) * .8) @ rot('x', np.sin(a) * .8)), srgb('#caa24a'), bone='chest', metal=.9, rough=.35)
    return m

# ---- golem: loose rocks on its own long-armed frame
GOLEM = [('hips', None, (0, .36, 0)), ('chest', 'hips', (0, .48, 0)), ('head', 'chest', (0, .82, .10)), ('uaA', 'chest', (.27, .74, 0)), ('faA', 'uaA', (.40, .50, .02)), ('haA', 'faA', (.44, .22, .05)), ('uaB', 'chest', (-.27, .74, 0)), ('faB', 'uaB', (-.40, .50, .02)), ('haB', 'faB', (-.44, .22, .05)),
         ('thA', 'hips', (.13, .34, 0)), ('shA', 'thA', (.15, .18, 0)), ('thB', 'hips', (-.13, .34, 0)), ('shB', 'thB', (-.15, .18, 0)), ('cape', 'chest', (0, .7, -.2)), ('wA', 'chest', (.1, .7, -.2)), ('wA2', 'wA', (.3, .9, -.2)), ('wB', 'chest', (-.1, .7, -.2)), ('wB2', 'wB', (-.3, .9, -.2)), ('tail', 'hips', (0, .36, -.2))]
def rock(c, r, seed, n=1):
    import trimesh
    q = trimesh.creation.icosphere(n, 1.0); g = np.random.RandomState(seed); P = q.vertices.copy()
    for _ in range(9): d = g.normal(size=3); d /= np.linalg.norm(d); h = g.uniform(.62, .86); k = P @ d; P -= np.outer(np.maximum(k - h, 0), d)
    return P * np.asarray(r) + V(*c), q.faces.copy()
def golem():
    m = Model('boss_golem', 'golem', GOLEM, height=7.4); r = np.random.RandomState(5); sd = [0]
    def R(c, s, b, both=False, tone=1., **o):
        sd[0] += 1; col = srgb('#8d8a84') * r.uniform(.72, 1.1) * tone; pf = rock(c, s, sd[0], 2); m.add(*pf, col, bone=b, rough=.95, **o)
        if both: m.add(*flip(rock(c, s, sd[0] + 50, 2)), col * .95, bone=b.replace('A', 'B'), rough=.95, **o)
    R((0, .40, 0), (.17, .10, .13), 'hips'); R((0, .56, .0), (.21, .14, .17), 'chest'); R((0, .72, -.02), (.29, .16, .20), 'chest'); R((.13, .84, -.08), (.13, .10, .12), 'chest', True); R((0, .84, -.12), (.14, .12, .12), 'chest'); R((0, .87, .13), (.105, .095, .10), 'head'); R((0, .81, .19), (.085, .04, .05), 'head', tone=.85); R((0, .925, .17), (.10, .03, .05), 'head', tone=.8)
    R((.30, .76, 0), (.13, .12, .13), 'uaA', True); R((.36, .62, .01), (.085, .11, .09), 'uaA', True); R((.41, .47, .03), (.10, .12, .10), 'faA', True); R((.44, .32, .05), (.125, .14, .12), 'faA', True); R((.45, .18, .07), (.14, .11, .13), 'haA', True)
    R((.14, .28, 0), (.10, .10, .10), 'thA', True); R((.16, .14, .0), (.095, .09, .10), 'shA', True); R((.16, .045, .04), (.12, .05, .15), 'shA', True)
    E = srgb('#ff8a2a')
    for s in (1, -1): m.add(*ball(.022, (s * .042, .885, .222), 6, 4), E, bone='head', glow=1.)
    for c, b in (((0, .64, .165), 'chest'), ((.10, .60, .15), 'chest'), ((-.12, .66, .16), 'chest'), ((.05, .74, .185), 'chest'), ((-.05, .52, .15), 'chest')): m.add(*rock(c, (.035, .022, .02), sd[0] + 9, 1), E, bone=b, glow=1.)
    for s, b in ((1, 'faA'), (-1, 'faB')): m.add(*rock((s * .43, .40, .13), (.03, .03, .02), 77, 1), E, bone=b, glow=1.)
    for i in range(16): a = r.uniform(0, 6.28); m.add(*mv(lathe([(.05, 0), (.03, .035), (0, .045)], 6), (np.cos(a) * r.uniform(.05, .26), .86 + r.uniform(-.02, .05), -.05 + np.sin(a) * .10)), srgb('#5a7a34') * r.uniform(.7, 1.1), bone='chest')
    return m

# ---- animals and beasts, in metres
def horse(name='horse', coat=None, cloth=True, h=2.3, barding=None):
    J = quad(dict(body=(0, .55, -.22), front=(0, .56, .08), neck=(0, .66, .26), head=(0, .90, .52), jaw=(0, .84, .56), f1=(.08, .46, .25), f2=(.08, .24, .25), b1=(.08, .46, -.26), b2=(.08, .24, -.26), t1=(0, .64, -.40), t2=(0, .45, -.48))); m = Model(name, name, J, height=h); P, F, C, N, L = troop('medieval_knight')
    seg = {'body': ((0, .52, -.34), (0, .52, -.08)), 'front': ((0, .54, .02), (0, .56, .22)), 'neck': ((0, .64, .32), (0, .84, .46)), 'head': ((0, .92, .52), (0, .82, .74))}
    def part(ids, bone=None, col=None, team=False, **o):
        for i in ids:
            f = F[L == i]; u, inv = np.unique(f, return_inverse=True); p, c = P[u].copy(), C[u].copy(); red = (c[:, 0] > .25) & (c[:, 1] < .14); pale = (np.ptp(c, 1) < .12) & (c.max(1) > .25); gold = (c[:, 0] > .4) & (c[:, 2] < .12) & ~red
            if col is not None: c = srgb(col) * (c.mean(1, keepdims=True) / max(1e-3, c.mean()) * .3 + .7)
            if team: c[pale | red] = srgb('#c9c9c9') * (c[pale | red].max(1, keepdims=True) / .7)
            if bone == 'leg': s = 'A' if p[:, 0].mean() > 0 else 'B'; q = ('f' if p[:, 2].mean() > 0 else 'b'); w = np.clip((p[:, 1] - .19) / .10, 0, 1); W = (np.tile([m.ix[q + '1' + s], m.ix[q + '2' + s]], (len(p), 1)), w); m.add(p, inv.reshape(-1, 3), c, N=N[u], W=W, **o)
            elif bone is None: m.add(p, inv.reshape(-1, 3), c, N=N[u], W=soft(p, seg, m.ix, .06), **o)
            else: m.add(p, inv.reshape(-1, 3), c, N=N[u], bone=bone, **o)
            if team: m.x[-1][:, 2] = pale | red; m.x[-1][:, 0] = gold * .8
    part([7], None, coat); part([11, 12, 38, 39], 'leg', coat); part([24, 41, 35], 'head', coat); part([37], None, '#1a120c' if coat != '#d9d4c8' else '#efe9dc'); part([31], 't1', '#1a120c' if coat != '#d9d4c8' else '#efe9dc'); part([20, 45, 22, 46, 33, 40], 'head'); part([19, 25, 29], 'body', '#4a2f1d')
    if cloth: part([6, 4, 5, 8, 9, 10], None, None if barding is None else barding, team=barding is None)
    return m
def wolf(name='wolf', a='#5b5f66', b='#3c3f45', belly='#9a9a96', h=1.0, eye='#ffd34a'):
    J = quad(dict(body=(0, 1.05, -.45), front=(0, 1.10, .25), neck=(0, 1.25, .62), head=(0, 1.55, 1.02), jaw=(0, 1.45, 1.15), f1=(.22, 1.0, .45), f2=(.24, .52, .42), b1=(.22, .98, -.62), b2=(.25, .55, -.80), t1=(0, 1.15, -.92), t2=(0, 1.05, -1.4))); m = Model(name, name, J, height=h); s = Sculpt(); c = a
    s.blob((0, 1.05, -.6), (0, 1.02, -.1), .27, .29, 'body', c).blob((0, 1.05, .0), (0, 1.12, .42), .33, .36, 'front', c).blob((0, 1.2, .52), (0, 1.5, .90), .29, .20, 'neck', c).blob((0, 1.56, 1.0), (0, 1.54, 1.1), .20, .17, 'head', c).blob((0, 1.52, 1.15), (0, 1.46, 1.50), .115, .075, 'head', c).blob((0, 1.42, 1.12), (0, 1.38, 1.42), .07, .05, 'jaw', c)
    s.blob((.20, 1.05, .45), (.24, .55, .40), .15, .085, 'f1A', c, both=True).blob((.24, .52, .42), (.24, .10, .46), .08, .06, 'f2A', c, both=True).blob((.24, .07, .48), (.24, .06, .60), .075, .06, 'f2A', c, both=True).blob((.20, 1.02, -.62), (.25, .62, -.55), .20, .11, 'b1A', c, both=True).blob((.25, .58, -.60), (.25, .32, -.88), .085, .06, 'b2A', c, both=True).blob((.25, .30, -.88), (.25, .06, -.78), .055, .06, 'b2A', c, both=True).blob((.25, .06, -.76), (.25, .06, -.64), .07, .055, 'b2A', c, both=True)
    s.blob((0, 1.12, -.9), (0, 1.0, -1.35), .09, .14, 't1', c).blob((0, 1.0, -1.38), (0, .82, -1.75), .14, .03, 't2', b); s.mesh(m, .05, .045, 2300, mottled(a, b, belly, 3.5, 2, b))
    for q in (1, -1):
        f = (lambda z: z) if q > 0 else flip; m.add(*f(tube([(.10, 1.70, .98), (.15, 1.93, .94)], [.07, .004], 4)), srgb(a) * .7, bone='head'); m.add(*f(ball(.028, (.095, 1.60, 1.19), 6, 4)), srgb(eye), bone='head', glow=1.)
        for i in range(3): m.add(*f(tube([(.055 - i * .006, 1.42, 1.30 + i * .06), (.055 - i * .006, 1.34 + i * .01, 1.31 + i * .06)], [.014, .001], 4)), BONE, bone='head')
    m.add(*ball(.035, (0, 1.50, 1.56), 6, 4), DARK * .4, bone='head'); r = np.random.RandomState(4)
    for i in range(26): z = r.uniform(-.7, .75); x = r.uniform(-.16, .16); y = 1.30 + (.12 if z > 0 else 0) + max(0, z - .4) * .6; m.add(*tube([(x, y, z), (x * 1.3, y + .13, z - .16)], [.05, .002], 4), srgb(b) * r.uniform(.8, 1.4), bone='front' if z > 0 else 'body')
    return m
def spider():
    B = [('body', None, (0, .85, .15)), ('ab', 'body', (0, .95, -.15))]; legs = [(.9, .95, .50), (1.15, .55, .22), (1.15, -.05, .02), (1.0, -.75, -.12)]
    for i, (x, z, rz) in enumerate(legs):
        for s, q in (('A', 1), ('B', -1)): B += [(f'u{i}{s}', 'body', (.20 * q, .85, .28 - i * .13)), (f'l{i}{s}', f'u{i}{s}', (x * .62 * q, 1.45, (.28 - i * .13) * .4 + z * .6))]
    m = Model('spider', 'spider', B, height=1.0); s = Sculpt(); c = '#4a3a4e'
    s.blob((0, .85, .05), (0, .85, .35), .27, .24, 'body', c).blob((0, .82, .48), (0, .78, .58), .16, .13, 'body', c).blob((0, 1.0, -.45), (0, 1.12, -.95), .42, .48, 'ab', c).blob((0, 1.05, -1.3), (0, .98, -1.5), .28, .06, 'ab', c)
    for i, (x, z, rz) in enumerate(legs): z0 = .28 - i * .13; k = V(x * .62, 1.45, z0 * .4 + z * .6); s.blob((.2, .85, z0), k, .085, .055, f'u{i}A', c, both=True).blob(k, (x * 1.15, .55, z0 * .2 + z * 1.05), .06, .04, f'l{i}A', c, both=True).blob((x * 1.15, .55, z0 * .2 + z * 1.05), (x * 1.35, .02, z * 1.25), .04, .012, f'l{i}A', '#2a1f2c', both=True)
    def paint(P, N, C):
        C = mottled('#4a3a4e', '#2b2230', None, 3, 6)(P, N, C); ab = (P[:, 2] < -.3) & (P[:, 1] > .8); v = ab & (np.abs(np.abs(P[:, 0]) - .10 - .10 * np.sin(P[:, 2] * 9)) < .05) & (N[:, 1] > .2); C[v] = srgb('#d8452a') * .9; j = (np.sin(np.linalg.norm(P[:, [0, 2]], axis=1) * 9) > .55) & ~ab & (np.abs(P[:, 0]) > .4); C[j] = C[j] * .5 + srgb('#a8762e') * .4; return C
    s.mesh(m, .035, .04, 2600, paint, rough=.45)
    for x, y, z, q in ((.07, .92, .68, .04), (.14, .90, .63, .03), (.05, .99, .64, .026), (.17, .97, .55, .022)):
        for g in (1, -1): m.add(*ball(q, (x * g, y, z), 6, 4), srgb('#ff3a2a'), bone='body', glow=.9)
    for g in (1, -1): pf = horn((.07, .74, .66), (.03, .48, .74), (.05, 0, .06), .045); m.add(*(pf if g > 0 else flip(pf)), DARK * .7, bone='body', rough=.3)
    return m
def behemoth():
    J = quad(dict(body=(0, 3.2, -1.2), front=(0, 3.3, .9), neck=(0, 3.4, 1.9), head=(0, 3.3, 2.7), jaw=(0, 2.7, 3.1), f1=(1.05, 2.8, 1.3), f2=(1.15, 1.35, 1.35), b1=(1.05, 2.7, -1.6), b2=(1.15, 1.35, -1.7), t1=(0, 3.3, -2.7), t2=(0, 2.6, -3.5))); m = Model('boss_behemoth', 'behemoth', J, height=1.35); s = Sculpt(); c = '#7a6a5a'
    s.blob((0, 3.1, -1.7), (0, 3.2, .0), 1.35, 1.55, 'body', c).blob((0, 3.3, .3), (0, 3.4, 1.4), 1.6, 1.45, 'front', c).blob((0, 3.5, 1.7), (0, 3.4, 2.5), 1.15, .95, 'neck', c).blob((0, 3.3, 2.7), (0, 2.75, 3.7), .85, .50, 'head', c).blob((0, 2.5, 3.0), (0, 2.25, 3.7), .42, .30, 'jaw', c).blob((0, 2.9, 3.7), (0, 3.05, 3.95), .38, .25, 'head', c)
    s.blob((1.0, 2.9, 1.3), (1.15, 1.5, 1.35), .75, .52, 'f1A', c, both=True).blob((1.15, 1.35, 1.35), (1.15, .35, 1.4), .50, .52, 'f2A', c, both=True).blob((1.15, .22, 1.45), (1.15, .2, 1.65), .55, .48, 'f2A', '#5a4c40', both=True).blob((1.0, 2.8, -1.6), (1.15, 1.5, -1.6), .82, .55, 'b1A', c, both=True).blob((1.15, 1.35, -1.7), (1.15, .35, -1.65), .50, .52, 'b2A', c, both=True).blob((1.15, .22, -1.6), (1.15, .2, -1.4), .55, .46, 'b2A', '#5a4c40', both=True).blob((0, 3.3, -2.7), (0, 2.5, -3.4), .40, .20, 't1', c).blob((0, 2.5, -3.4), (0, 1.7, -3.7), .18, .22, 't2', '#3a3028')
    s.mesh(m, .16, .14, 3400, mottled('#7a6a5a', '#54483d', '#9a8a74', 1.1, 3), rough=.9)
    for q in (1, -1):
        f = (lambda z: z) if q > 0 else flip; m.add(*f(horn((.55, 2.6, 3.4), (.95, 3.7, 5.3), (.45, -.5, .2), .26, 8, 7)), BONE, bone='head'); m.add(*f(horn((.6, 3.9, 2.8), (1.6, 4.6, 3.0), (.1, .3, .1), .22, 7, 6)), BONE * .8, bone='head'); m.add(*f(ball(.11, (.62, 3.35, 3.35), 7, 5)), srgb('#ff5a2a'), bone='head', glow=1.)
    m.add(*horn((0, 3.25, 3.9), (0, 4.4, 4.7), (0, -.1, .3), .24, 8, 6), BONE, bone='head')
    # war harness and tower
    for z, r in ((-1.5, 1.52), (-.3, 1.72), (.8, 1.78)): m.add(*mv(lathe([(r, -.14), (r * 1.03, 0), (r, .14)], 16), (0, 3.2, z), rot('x', np.pi / 2)), LEATHER, bone='body' if z < .5 else 'front')
    m.add(*mv(box(0, 0, 0, 2.7, .25, 2.9), (0, 4.75, -.6)), WOOD, bone='body')
    for x in (-1.2, 1.2):
        for z in (-1.9, .7): m.add(*tube([(x, 4.9, z), (x, 7.6, z)], [.11, .10], 6), WOOD * .8, bone='body')
    for z, w in ((-1.95, 0), (.75, 0)): m.add(*box(0, 4.95, z, 2.6, 1.0, .12), srgb('#6a2f22'), bone='body')
    for x in (-1.25, 1.25): m.add(*box(x, 4.95, -.6, .12, 1.0, 2.7), srgb('#6a2f22'), bone='body'); [m.add(*mv(tube([(0, 0, 0), (.45 * np.sign(x), .05, 0)], [.10, .005], 5), (x, 5.4, z)), IRON, bone='body', metal=.8, rough=.4) for z in (-1.5, -.6, .3)]
    m.add(*mv(lathe([(2.1, 7.4), (1.1, 8.3), (.05, 9.2)], 4), (0, 0, -.6), rot('y', np.pi / 4) * 1.0), srgb('#7a2018'), bone='body'); m.add(*tube([(0, 9.1, -.6), (0, 10.6, -.6)], [.06, .05], 5), WOOD, bone='body'); m.add(*mv(plate([(0, 0), (1.6, .35), (0, .8)], .05), (0, 9.7, -.6)), srgb('#8a2018'), bone='body')
    m.add(*mv(lathe([(.95, -.05), (.75, .25), (.3, .4), (0, .42)], 8), (0, 4.0, 3.0), rot('x', .75)), IRON * .8, bone='head', metal=.8, rough=.45); return m

def membrane(m, ribs, col, sag=.10, sub=3):
    """Skin stretched between ribs: each rib is a list of (point, bone, bone, weight)."""
    P, B, W, F = [], [], [], []; k = len(ribs[0]); n = 0
    for a, b in zip(ribs[:-1], ribs[1:]):
        for j in range(sub + 1):
            t = j / sub
            for (p, b0, b1, w), (q, c0, c1, v) in zip(a, b):
                x = p * (1 - t) + q * t; d = np.linalg.norm(p - q); x = x + V(0, -1, 0) * sag * d * 4 * t * (1 - t); P.append(x); s = (b0, b1, w) if t < .5 else (c0, c1, v); B.append((m.ix[s[0]], m.ix[s[1]])); W.append(s[2])
        for j in range(sub):
            for i in range(k - 1): o = n + j * k + i; F += [(o, o + 1, o + k + 1), (o, o + k + 1, o + k)]
        n += (sub + 1) * k
    P, F = np.array(P), np.array(F); P, F = clean(P, F); W = (np.array(B), np.array(W)); c = srgb(col); t = np.array([i % k for i in range(len(P))]) / (k - 1); cc = c * (1.15 - .55 * t[:, None]); up = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])[:, 1].sum()
    if up < 0: F = F[:, ::-1]
    m.add(P, F, cc, W=W, smooth=1, rough=.6); m.add(P - V(0, .02, 0), F[:, ::-1], cc * .75, W=W, smooth=1, rough=.6)
def dragon(name='boss_dragon', a='#9a2418', b='#4a120e', belly='#d8a05a', mem='#8a2f1c', eye='#ffd34a', h=1.0, horns=BONE * .8, spine='#2a1512'):
    J = [('body', None, (0, 2.6, -.8)), ('front', 'body', (0, 2.8, .8)), ('n1', 'front', (0, 3.1, 1.8)), ('n2', 'n1', (0, 4.0, 2.7)), ('n3', 'n2', (0, 5.0, 3.3)), ('head', 'n3', (0, 5.6, 4.0)), ('jaw', 'head', (0, 5.35, 4.3)), ('t1', 'body', (0, 2.6, -2.2)), ('t2', 't1', (0, 2.1, -4.2)), ('t3', 't2', (0, 1.6, -6.4))]
    for s, q in (('A', 1), ('B', -1)): J += [('f1' + s, 'front', (.85 * q, 2.5, 1.2)), ('f2' + s, 'f1' + s, (1.05 * q, 1.3, .9)), ('b1' + s, 'body', (.85 * q, 2.4, -1.4)), ('b2' + s, 'b1' + s, (1.25 * q, 1.35, -.9)), ('w1' + s, 'front', (.6 * q, 3.5, .9)), ('w2' + s, 'w1' + s, (3.0 * q, 5.2, .3)), ('w3' + s, 'w2' + s, (5.6 * q, 5.0, .9))]
    m = Model(name, 'dragon', J, height=h, fly=1); s = Sculpt(); c = a
    s.blob((0, 2.6, -1.6), (0, 2.6, -.2), .95, 1.12, 'body', c).blob((0, 2.7, .1), (0, 2.95, 1.2), 1.15, 1.0, 'front', c).blob((0, 3.1, 1.6), (0, 3.9, 2.55), .82, .60, 'n1', c).blob((0, 4.0, 2.7), (0, 4.9, 3.2), .56, .46, 'n2', c).blob((0, 5.0, 3.3), (0, 5.55, 3.9), .45, .42, 'n3', c).blob((0, 5.65, 4.0), (0, 5.6, 4.4), .52, .42, 'head', c).blob((0, 5.55, 4.6), (0, 5.35, 5.6), .33, .23, 'head', c, sq=(1.15, .9, 1)).blob((0, 5.25, 4.45), (0, 5.02, 5.45), .22, .15, 'jaw', c, sq=(1.25, .8, 1)).blob((.17, 5.5, 5.55), (.17, 5.55, 5.65), .10, .08, 'head', c, both=True).blob((.24, 5.92, 4.35), (.30, 5.90, 4.62), .12, .08, 'head', c, both=True)
    s.blob((0, 2.55, -2.2), (0, 2.1, -4.0), .82, .48, 't1', c).blob((0, 2.1, -4.2), (0, 1.6, -6.2), .46, .24, 't2', c).blob((0, 1.6, -6.4), (0, 1.5, -8.6), .23, .07, 't3', c)
    s.blob((.75, 2.6, 1.2), (1.05, 1.4, .85), .50, .28, 'f1A', c, both=True).blob((1.05, 1.3, .9), (1.05, .35, 1.35), .25, .18, 'f2A', c, both=True).blob((1.05, .2, 1.45), (1.05, .15, 1.85), .22, .14, 'f2A', b, both=True)
    s.blob((.80, 2.5, -1.4), (1.25, 1.5, -.85), .72, .40, 'b1A', c, both=True).blob((1.25, 1.35, -.9), (1.2, .75, -1.7), .32, .20, 'b2A', c, both=True).blob((1.2, .72, -1.7), (1.2, .22, -1.25), .19, .20, 'b2A', c, both=True).blob((1.2, .2, -1.2), (1.2, .15, -.75), .24, .15, 'b2A', b, both=True)
    s.blob((.5, 3.3, .8), (1.3, 4.0, .7), .42, .26, 'w1A', c, both=True).blob((1.3, 4.0, .7), (3.0, 5.2, .3), .25, .17, 'w1A', c, both=True).blob((3.0, 5.2, .3), (5.6, 5.0, .9), .16, .10, 'w2A', c, both=True)
    s.mesh(m, .10, .10, 6000, mottled(a, b, belly, .9, 7, b), rough=.5)
    for q in (1, -1):
        f = (lambda z: z) if q > 0 else flip; sd = 'A' if q > 0 else 'B'; X = lambda x, y, z: V(x * q, y, z); w1, w2, w3 = 'w1' + sd, 'w2' + sd, 'w3' + sd
        tips = [X(9.6, 4.6, -.6), X(8.8, 3.8, -3.2), X(6.6, 3.2, -4.6), X(4.2, 3.0, -4.4)]; wrist = X(5.6, 5.0, .9)
        for t in tips: mid = (wrist + t) / 2 + V(0, .25, 0); m.add(*tube([wrist, mid, t], [.10, .07, .015], 5), srgb(b), bone=w3)
        root, el = X(.5, 3.4, .5), X(3.0, 5.2, .3); K = 5; rib = lambda A, B, f0, f1: [(A + (B - A) * t + V(0, np.sin(t * np.pi) * .25, 0), *(f0(t))) for t in np.linspace(0, 1, K)]
        ribs = [rib(wrist, t, lambda t: (w3, w3, 1.), None) for t in tips] + [rib(el, X(2.2, 2.9, -3.6), lambda t: (w2, w1, .5), None), rib(root, X(.55, 2.9, -2.4), lambda t: (w1, 'body', 1 - t * .9), None)]
        membrane(m, ribs, mem, .07)
        m.add(*f(horn((.28, 5.98, 4.05), (.62, 6.9, 2.7), (.18, -.10, -.05), .16, 7, 7)), horns, bone='head'); m.add(*f(horn((.42, 5.7, 4.0), (.85, 5.9, 3.2), (.08, 0, 0), .10, 6, 5)), horns, bone='head'); m.add(*f(horn((.38, 5.4, 4.2), (.70, 5.2, 3.6), (.05, 0, 0), .08, 6, 5)), horns, bone='head'); m.add(*f(ball(.085, (.335, 5.80, 4.66), 7, 5)), srgb(eye), bone='head', glow=1.); m.add(*f(horn((3.0, 5.25, .3), (3.0, 5.9, .5), (0, 0, .1), .08, 5, 4)), horns, bone=w2); m.add(*f(horn((5.6, 5.05, .9), (5.7, 5.5, 1.5), (0, .1, 0), .09, 5, 4)), horns, bone=w3)
        for i in range(6): z = 4.75 + i * .155; m.add(*f(tube([(.24 - i * .016, 5.34 - i * .022, z), (.24 - i * .016, 5.14 - i * .018, z + .02)], [.035, .002], 4)), BONE, bone='head'); m.add(*f(tube([(.20 - i * .015, 5.16 - i * .03, z - .05), (.20 - i * .015, 5.32 - i * .03, z - .03)], [.03, .002], 4)), BONE, bone='jaw')
        for (x, z), bn in (((1.05, 1.85), 'f2'), ((1.2, -.75), 'b2')):
            for i in (-1, 0, 1): m.add(*f(tube([(x + i * .12, .14, z), (x + i * .15, .03, z + .32)], [.07, .004], 5)), DARK, bone=bn + sd, rough=.35)
    line = [((0, 6.12, 4.0), 'head', .30), ((0, 5.95, 3.6), 'n3', .36), ((0, 5.5, 3.15), 'n3', .40), ((0, 4.95, 2.8), 'n2', .44), ((0, 4.45, 2.45), 'n2', .46), ((0, 4.1, 1.95), 'n1', .50), ((0, 3.95, 1.35), 'front', .55), ((0, 3.9, .6), 'front', .60), ((0, 3.75, -.2), 'body', .60), ((0, 3.6, -1.0), 'body', .58), ((0, 3.45, -1.8), 'body', .54), ((0, 3.15, -2.6), 't1', .50), ((0, 2.8, -3.4), 't1', .45), ((0, 2.5, -4.2), 't2', .40), ((0, 2.2, -5.0), 't2', .35), ((0, 1.95, -5.8), 't2', .30), ((0, 1.78, -6.6), 't3', .26), ((0, 1.68, -7.4), 't3', .22)]
    for (p, bn, L) in line: p = V(*p); m.add(*plate_x([(p[2] + L * .45, p[1] - .15), (p[2] - L * .9, p[1] + L), (p[2] - L * .5, p[1] - .15)], .07), srgb(spine), bone=bn)
    m.add(*plate_x([(-8.3, 1.55), (-9.1, 2.1), (-9.7, 1.5), (-9.1, .95)], .08), srgb(spine), bone='t3'); return m
def plate_x(o, t): P, F = plate([(z, y) for z, y in o], t); P = np.c_[P[:, 2], P[:, 1], P[:, 0]]; n = np.cross(P[F[0, 1]] - P[F[0, 0]], P[F[0, 2]] - P[F[0, 0]]); return P, (F if n[0] * P[F[0, 0], 0] > 0 else F[:, ::-1])
def wyvern(): return dragon('boss_wyvern', '#3f6f8f', '#1f3a55', '#c9d6d8', '#5a8fae', '#e9ff7a', .82, BONE, '#1a2c40')
def hydra():
    J = [('body', None, (0, 1.8, -.6)), ('t1', 'body', (0, 1.4, -2.6)), ('t2', 't1', (0, .9, -4.6))]; hs = [('L', 1, 1.0), ('M', 0, 1.15), ('R', -1, 1.0)]; pts = {}
    for n, q, k in hs: p = [V(.65 * q, 2.5, 1.2), V(1.25 * q, 3.7 * k, 2.0), V(1.75 * q, 5.0 * k, 2.3), V(2.05 * q, 5.7 * k, 3.1)]; pts[n] = p; J += [('n1' + n, 'body', tuple(p[0])), ('n2' + n, 'n1' + n, tuple(p[1])), ('n3' + n, 'n2' + n, tuple(p[2])), ('h' + n, 'n3' + n, tuple(p[3])), ('j' + n, 'h' + n, tuple(p[3] + V(.04 * q, -.2, .15)))]
    J += [('fA', 'body', (1.2, 1.4, .8)), ('fB', 'body', (-1.2, 1.4, .8)), ('bA', 'body', (1.2, 1.3, -1.4)), ('bB', 'body', (-1.2, 1.3, -1.4))]
    m = Model('boss_hydra', 'hydra', J, height=1.15); s = Sculpt(); c = '#4f7a4a'
    s.blob((0, 1.75, -1.5), (0, 1.9, .2), 1.35, 1.5, 'body', c).blob((0, 2.1, .4), (0, 2.4, 1.0), 1.45, 1.05, 'body', c).blob((0, 1.4, -2.6), (0, .9, -4.4), 1.0, .55, 't1', c).blob((0, .9, -4.6), (0, .5, -7.2), .52, .10, 't2', c)
    for n, q, k in hs:
        p = pts[n]; s.blob(p[0], p[1], .72, .52, 'n1' + n, c).blob(p[1], p[2], .50, .42, 'n2' + n, c).blob(p[2], p[3], .41, .40, 'n3' + n, c); h = p[3]; s.blob(h, h + V(.05 * q, -.02, .35), .46, .38, 'h' + n, c).blob(h + V(.06 * q, -.05, .5), h + V(.13 * q, -.25, 1.25), .30, .20, 'h' + n, c, sq=(1.2, .85, 1)).blob(h + V(.05 * q, -.38, .35), h + V(.12 * q, -.58, 1.12), .20, .13, 'j' + n, c, sq=(1.25, .8, 1))
    for g, z in (('f', .8), ('b', -1.4)): s.blob((1.1, 1.5, z), (1.75, .75, z + .1), .60, .42, g + 'A', c, both=True).blob((1.75, .7, z + .1), (1.85, .2, z + .3), .36, .34, g + 'A', c, both=True).blob((1.85, .15, z + .5), (1.9, .12, z + .85), .28, .2, g + 'A', '#33502f', both=True)
    s.mesh(m, .11, .11, 6000, mottled('#4f7a4a', '#2a4a34', '#b8b878', .9, 9, '#25402c'), rough=.4)
    for n, q, k in hs:
        h = pts[n][3]
        for g in (1, -1):
            m.add(*ball(.075, h + V(.05 * q + g * .30, .16, .55), 7, 5), srgb('#ffe04a'), bone='h' + n, glow=1.); a = h + V(g * .22, .32, .0); m.add(*horn(a, a + V(g * .30, .45, -.75), (g * .05, .05, 0), .10, 6, 5), BONE * .7, bone='h' + n)
            for i in range(4): t = i / 3; b0 = h + V(.07 * q + g * (.27 - .08 * t), -.22 - .14 * t, .62 + .5 * t); m.add(*tube([b0, b0 + V(0, -.19, .02)], [.035, .002], 4), BONE, bone='h' + n)
        P = np.array([h + V(-.42, -.25, -.12), h + V(-.75, .35, -.35), h + V(-.25, .75, -.30), h + V(0, .95, -.32), h + V(.25, .75, -.30), h + V(.75, .35, -.35), h + V(.42, -.25, -.12), h + V(0, .1, .0)]); F = np.array([(7, i, i + 1) for i in range(6)]); m.add(P, F, srgb('#c9703a'), bone='h' + n, rough=.6); m.add(P, F[:, ::-1], srgb('#c9703a') * .8, bone='h' + n, rough=.6)
    for i in range(13): z = 1.0 - i * .62; y = 3.45 - max(0, i - 2) * .12 - max(0, i - 5) * .16; L = .55 - .03 * i; b = 'body' if i < 6 else 't1' if i < 9 else 't2'; m.add(*plate_x([(z + L * .5, max(.3, y) - .25), (z - L * .8, max(.3, y) + L), (z - L * .5, max(.3, y) - .25)], .08), srgb('#c9703a') * .8, bone=b)
    return m

# ---- engines of war, in metres
ENGINE = [('body', None, (0, 1.0, 0)), ('wF', 'body', (0, .55, 1.3)), ('wB', 'body', (0, .55, -1.3)), ('arm', 'body', (0, 1.75, .1))]
def wheels(m, x, zs, r=.55):
    for z, b in zs:
        for q in (1, -1): m.add(*mv(lathe([(0, -.09), (r, -.09), (r, .09), (0, .09)], 12), (x * q, r, z), rot('z', np.pi / 2)), WOOD * .85, bone=b); m.add(*mv(lathe([(r * 1.03, -.11), (r * 1.06, 0), (r * 1.03, .11)], 12), (x * q, r, z), rot('z', np.pi / 2)), IRON * .7, bone=b, metal=.8, rough=.5); m.add(*mv(lathe([(.13, -.16), (.13, .16), (0, .17)], 7), (x * q, r, z), rot('z', np.pi / 2)), IRON, bone=b, metal=.8, rough=.5); [m.add(*mv(tube([(0, -r * .86, 0), (0, r * .86, 0)], [.06, .06], 4), (x * q + .10 * q, r, z), rot('x', a)), WOOD * .55, bone=b) for a in (0, 1.05, 2.1)]
        m.add(*tube([(-x, r, z), (x, r, z)], [.08, .08], 6), WOOD * .5, bone=b)
def ram():
    m = Model('ram', 'engine', ENGINE, height=1.); wheels(m, 1.15, ((1.45, 'wF'), (-1.45, 'wB'))); W = WOOD
    for x in (-.9, .9):
        m.add(*box(x, .75, 0, .2, .24, 4.3), W, bone='body')
        for z in (-1.9, 0, 1.9): m.add(*tube([(x, .9, z), (0, 3.05, z)], [.10, .08], 5), W * .9, bone='body')
    m.add(*tube([(0, 3.05, -2.2), (0, 3.05, 2.3)], [.10, .10], 5), W, bone='body')
    for q in (1, -1):
        for i in range(6):
            z = -2.05 + i * .78; pf = plate([(-.42, 0), (.42, 0), (.40, 2.05), (-.40, 2.05)], .07); pf = mv(pf, (0, 0, 0), rot('y', np.pi / 2)); pf = mv(pf, (1.28 * q, 1.35, z + .1), rot('z', .62 * q)); m.add(*pf, (srgb('#5a3a26') if i % 2 else srgb('#6b4830')), bone='body', rough=.95)
    m.add(*tube([(0, 1.45, -2.3), (0, 1.45, -1), (0, 1.45, 1.8), (0, 1.45, 2.5)], [.24, .29, .28, .26], 8), W * 1.1, bone='arm'); m.add(*tube([(0, 1.45, 2.4), (0, 1.47, 2.75), (0, 1.42, 3.15), (0, 1.35, 3.30)], [.30, .33, .20, .03], 8), IRON, bone='arm', metal=.85, rough=.4)
    for q in (1, -1): m.add(*(lambda pf: pf if q > 0 else flip(pf))(horn((.16, 1.6, 2.6), (.55, 1.5, 2.75), (.10, .25, -.1), .11, 6, 6)), IRON * 1.2, bone='arm', metal=.85, rough=.4)
    for z in (-1.2, 1.2): m.add(*tube([(0, 3.0, z), (0, 1.7, z)], [.035, .035], 4), srgb('#a08a5a'), bone='arm')
    m.add(*mv(ball(.18, (0, 2.95, 2.3), 7, 5)), BONE, bone='body'); return m
def catapult():
    m = Model('catapult', 'engine', ENGINE, height=1.); wheels(m, 1.2, ((1.5, 'wF'), (-1.5, 'wB'))); W = WOOD
    for x in (-.85, .85):
        m.add(*box(x, .75, 0, .22, .30, 4.4), W, bone='body'); m.add(*tube([(x, .95, -.35), (x, 2.7, .25)], [.13, .12], 5), W * .95, bone='body'); m.add(*tube([(x, .95, 1.6), (x, 2.7, .25)], [.12, .11], 5), W * .9, bone='body'); m.add(*mv(lathe([(.30, -.12), (.30, .12)], 8), (x * 1.18, 1.5, 0), rot('z', np.pi / 2)), IRON, bone='body', metal=.8, rough=.45)
    for z in (-1.9, -.6, .7, 1.9): m.add(*box(0, .78, z, 1.7, .2, .22), W * .8, bone='body')
    m.add(*tube([(-1.0, 2.7, .25), (1.0, 2.7, .25)], [.16, .16], 7), srgb('#8a6a3a'), bone='body'); m.add(*tube([(-.9, 1.5, 0), (.9, 1.5, 0)], [.24, .24], 8), srgb('#b59a62'), bone='body')
    m.add(*tube([(0, 1.5, 0), (0, 1.7, -1.4), (0, 1.75, -2.8)], [.14, .12, .10], 6), W * 1.15, bone='arm'); m.add(*mv(lathe([(.05, 0), (.34, .05), (.42, .26), (.36, .24), (.05, .10)], 9), (0, 1.80, -2.95)), W * .8, bone='arm'); m.add(*rock((0, 2.05, -2.95), (.32, .28, .32), 4, 1), srgb('#7d7a74'), bone='arm')
    m.add(*mv(plate([(0, 0), (.9, .2), (0, .5)], .04), (.95, 2.7, .2)), srgb('#7a2018'), bone='body'); m.add(*tube([(.95, 2.6, .2), (.95, 3.4, .2)], [.04, .03], 5), W, bone='body'); return m

def crow(): # small bird for the sky and the scouts
    J = [('body', None, (0, .5, 0)), ('wA', 'body', (.06, .55, 0)), ('wB', 'body', (-.06, .55, 0))]; m = Model('crow', 'crow', J, height=1.); c = srgb('#1a1b20'); m.add(*tube([(0, .5, -.35), (0, .5, -.05), (0, .54, .20), (0, .58, .34), (0, .55, .48)], [.02, .09, .08, .055, .004], 6), c, bone='body')
    for q in (1, -1): P = V([.05 * q, .55, .10], [.55 * q, .60, .12], [.85 * q, .58, -.10], [.5 * q, .56, -.18], [.05 * q, .54, -.14]); F = np.array([(0, 1, 2), (0, 2, 3), (0, 3, 4)]); m.add(P, F, c, bone='wA' if q > 0 else 'wB'); m.add(P, F[:, ::-1], c, bone='wA' if q > 0 else 'wB')
    return m

ALL = dict(swordsman=swordsman, pikeman=pikeman, archer=archer, guard=guard, knight=knight, hero=hero, worker=worker, woodsman=woodsman, villager=villager, horse=lambda: horse('horse', '#7a4a28'), warhorse=lambda: horse('warhorse', '#1d1a1c', True, 2.7, '#5a1220'),
           goblin=gob_raider, goblin_archer=gob_archer, sapper=sapper, wolf_rider=wolfrider, wolf=wolf, orc=orc_grunt, orc_brute=orc_brute, shaman=shaman, troll=troll, dark_knight=dark_knight, dark_rider=dark_rider, skeleton=skeleton, skeleton_archer=skel_archer, wraith=wraith, gargoyle=gargoyle, spider=spider,
           boss_ogre=ogre, boss_troll=river_troll, boss_golem=golem, boss_jarl=jarl, boss_wyvern=wyvern, boss_hydra=hydra, boss_behemoth=behemoth, boss_lich=lich, boss_dragon=dragon, ram=ram, catapult=catapult, crow=crow)

def thin(m, target):
    """A lighter copy for far away."""
    import fast_simplification
    from scipy.spatial import cKDTree
    F = m.f; P = m.p; u, inv = np.unique(np.round(P, 4), axis=0, return_inverse=True); inv = inv.ravel(); f = inv[F]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    if len(f) <= target: return m
    q, g = fast_simplification.simplify(u.astype(np.float32), f.astype(np.int32), 1 - target / len(f), agg=5); q = q.astype(float); g = np.asarray(g); q, g = clean(q, g)
    cen = q[g].mean(1); fn = np.cross(q[g[:, 1]] - q[g[:, 0]], q[g[:, 2]] - q[g[:, 0]]); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
    oc = P[F].mean(1); on = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); on /= np.linalg.norm(on, axis=1, keepdims=True) + 1e-12
    _, nf = cKDTree(np.c_[oc, on * .06]).query(np.c_[cen, fn * .06]); src = F[nf][:, 0]; _, nv = cKDTree(P).query(q)
    r = Model(m.name, m.rig, m.bones, **m.meta); r.p, r.n = q[g].reshape(-1, 3), np.repeat(fn, 3, 0); r.c, r.x = np.repeat(m.c[src], 3, 0), np.repeat(m.x[src], 3, 0); r.b, r.w = m.b[nv][g].reshape(-1, 2), m.w[nv][g].reshape(-1); r.f = np.arange(len(r.p)).reshape(-1, 3); return r

def build(n):
    m = ALL[n]().done(); return m, thin(m, 700 if n.startswith('boss') else 420)
def weld(m):
    q = np.c_[np.round(m.p * 8192), np.round(m.n * 100), np.round(m.c * 255), np.round(m.x * 255), m.b, np.round(m.w * 255)].astype(np.int64); u, i, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); return i, inv[m.f]
def pack(blob, m):
    i, f = weld(m); p = (np.round(m.p[i] * 4096) / 4096).astype('<f4'); n8 = np.clip(np.round(m.n[i] * 127), -127, 127).astype(np.int8); c8 = np.clip(np.round(np.power(np.clip(m.c[i], 0, 1), 1 / 2.2) * 255), 0, 255).astype(np.uint8); x8 = np.clip(np.round(m.x[i] * 255), 0, 255).astype(np.uint8); w8 = np.clip(np.round(m.w[i] * 255), 0, 255).astype(np.uint8)
    rec = dict(v=len(i), t=len(f), at=len(blob)); blob += p.tobytes(); blob += np.c_[n8, np.zeros(len(i), np.int8)].tobytes(); blob += np.c_[c8, w8].tobytes(); blob += x8.tobytes(); blob += np.c_[m.b[i].astype(np.uint8), np.zeros((len(i), 2), np.uint8)].tobytes(); assert len(i) < 65536
    blob += f.astype('<u2').tobytes()
    while len(blob) % 4: blob += b'\0'
    return rec
if __name__ == '__main__':
    from multiprocessing import Pool
    av = sys.argv[1:]; sheet_to = None
    if av and av[0] == '--sheet': sheet_to = av[1]; av = av[2:]
    names = av or list(ALL)
    with Pool(4) as pool: got = dict(zip(names, pool.map(build, names, 1)))
    if sheet_to:
        from peek import view, sheet
        ims = []
        for n in names:
            m, lo = got[n]
            for mm, y in ((m, -.5), (m, 2.4), (lo, -.5)): C = mm.c * (1 - .0 * mm.x[:, :1]) * np.where(mm.x[:, 2:3] > .5, srgb('#2f62b8') / .6, 1.); ims.append(view(mm.p, mm.f, C, y, .18, size=300))
        sheet(ims, 9, sheet_to)
    if not av:
        out = os.path.join(ROOT, 'public/units'); os.makedirs(out, exist_ok=True); blob = bytearray(); man = {}; rigs = {}
        for n in names:
            m, lo = got[n]; rigs[m.rig] = [[b[0], m.ix[b[1]] if b[1] else -1, *[round(float(v), 4) for v in b[2]]] for b in m.bones]; man[n] = dict(rig=m.rig, **m.meta, lod=[pack(blob, m), pack(blob, lo)], top=round(float(m.p[:, 1].max()), 3), wide=round(float(np.abs(m.p[:, [0, 2]]).max()), 3))
        import gzip
        z = gzip.compress(bytes(blob), 9, mtime=0); open(os.path.join(out, 'units.dat'), 'wb').write(z); json.dump(dict(rigs=rigs, units=man), open(os.path.join(out, 'units.json'), 'w'), separators=(',', ':'))
        print('units.dat', len(blob) // 1024, 'KB, packed', len(z) // 1024, 'KB')
    for n in names: print(n, len(got[n][0].f), len(got[n][1].f), end='; ')
    print()
