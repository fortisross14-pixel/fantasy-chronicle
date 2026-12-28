import { Mason, V, type Opt } from './mason';

/** Shape of a stretch of wall: length, how high its top stands at each end above the middle ground, how deep the footing goes. */
export interface Span { len: number; y0: number; y1: number; deep: number; seed: number }
export interface WallDim { h: number; t: number; walk: number; post: number }
export const WALL: Record<1 | 2 | 3, WallDim> = {
  1: { h: 4.0, t: 0.9, walk: 2.9, post: 0.9 },
  2: { h: 6.4, t: 2.6, walk: 6.4, post: 1.95 },
  3: { h: 8.6, t: 3.2, walk: 8.6, post: 2.4 },
};

/** Pointed logs with a plank walk behind them. */
function palisade(m: Mason, s: Span) {
  const L = s.len, n = Math.max(3, Math.round(L / 0.5)), y = (x: number) => s.y0 + ((x + L / 2) / L) * (s.y1 - s.y0), walk = WALL[1].walk - WALL[1].h;
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + ((i + 0.5) / n) * L, r = 0.25 + m.rnd() * 0.035, h = y(x) + (m.rnd() - 0.4) * 0.5;
    m.loose(0.35 + m.rnd() * 0.75, () => m.log(x, -s.deep, 0.1 + m.rnd() * 0.06, x + (m.rnd() - 0.5) * 0.06, h, 0.02, r, true));
  }
  for (const f of [-0.9, -2.7]) m.beam(-L / 2, y(-L / 2) + f, -0.26, L / 2, y(L / 2) + f, -0.26, 0.2);
  // walk
  const a = y(-L / 2) + walk, b = y(L / 2) + walk;
  m.face([V(-L / 2, a, -0.3), V(L / 2, b, -0.3), V(L / 2, b, -1.7), V(-L / 2, a, -1.7)], 'planks', { lie: true });
  m.face([V(-L / 2, a - 0.14, -1.7), V(L / 2, b - 0.14, -1.7), V(L / 2, b, -1.7), V(-L / 2, a, -1.7)].reverse(), 'timber', { lie: true });
  m.face([V(-L / 2, a - 0.14, -0.3), V(L / 2, b - 0.14, -0.3), V(L / 2, b - 0.14, -1.7), V(-L / 2, a - 0.14, -1.7)].reverse(), 'planks', { lie: true, shade: 0.5 });
  const k = Math.max(1, Math.round(L / 3));
  for (let i = 0; i < k; i++) { const x = -L / 2 + ((i + 0.5) / k) * L, h = y(x) + walk; m.beam(x, -s.deep, -1.55, x, h, -1.55, 0.24); m.beam(x, h - 1.3, -0.3, x, h - 0.1, -1.5, 0.16); m.beam(x, h, -1.62, x, h + 0.95, -1.62, 0.12); }
  m.beam(-L / 2, a + 0.95, -1.62, L / 2, b + 0.95, -1.62, 0.1);
  if (m.rnd() < 0.55) m.torch(0, y(0) - 1.2, 0.3);
}

/** Dressed stone with a sloping foot, corbels and battlements; level 3 stands taller, with a timber gallery or a row of arches. */
function curtain(m: Mason, s: Span, lv: 2 | 3) {
  const L = s.len, t = WALL[lv].t, Z = t / 2, y = (x: number) => s.y0 + ((x + L / 2) / L) * (s.y1 - s.y0), a = s.y0, b = s.y1, x0 = -L / 2, x1 = L / 2, st = m.stone, foot = lv === 3 ? 2.4 : 1.7, out = lv === 3 ? 0.8 : 0.55, d = s.deep;
  const f = (p: [number, number, number][], sf = st, o: Opt = m.st()) => m.face(p.map(([q, w, e]) => V(q, w, e)), sf, o);
  const g0 = a - WALL[lv].h, g1 = b - WALL[lv].h; // ground at each end
  f([[x0, g0 - d, Z + out * 1.6], [x1, g1 - d, Z + out * 1.6], [x1, g1 + foot, Z], [x0, g0 + foot, Z]]);
  f([[x0, g0 + foot, Z], [x1, g1 + foot, Z], [x1, b, Z], [x0, a, Z]]);
  f([[x1, g1 - d, -Z], [x0, g0 - d, -Z], [x0, a, -Z], [x1, b, -Z]]);
  f([[x0, a + 0.02, Z], [x1, b + 0.02, Z], [x1, b + 0.02, -Z], [x0, a + 0.02, -Z]], 'cobble', {});
  f([[x0, g0 - d, -Z], [x0, g0 - d, Z + out], [x0, a, Z], [x0, a, -Z]]); f([[x1, g1 - d, Z + out], [x1, g1 - d, -Z], [x1, b, -Z], [x1, b, Z]]);
  // string courses
  for (const h of lv === 3 ? [foot, WALL[3].h * 0.62] : [foot]) f([[x0, g0 + h - 0.12, Z + 0.1], [x1, g1 + h - 0.12, Z + 0.1], [x1, g1 + h + 0.14, Z + 0.1], [x0, g0 + h + 0.14, Z + 0.1]], 'trim', m.tr()), f([[x0, g0 + h + 0.14, Z + 0.1], [x1, g1 + h + 0.14, Z + 0.1], [x1, g1 + h + 0.2, Z], [x0, g0 + h + 0.2, Z]], 'trim', m.tr());
  const gallery = lv === 3 && L > 7 && m.rnd() < 0.42, over = lv === 3 ? 0.62 : 0.32;
  m.parapet(x0, a, x1, b, Z + over, { corbel: true, h: lv === 3 ? 1.05 : 0.95, thick: 0.5, gapW: lv === 3 ? 1.9 : 1.75 });
  // low inner parapet
  f([[x1, b, -Z], [x0, a, -Z], [x0, a + 0.75, -Z], [x1, b + 0.75, -Z]]); f([[x0, a, -Z + 0.3], [x1, b, -Z + 0.3], [x1, b + 0.75, -Z + 0.3], [x0, a + 0.75, -Z + 0.3]]); f([[x0, a + 0.75, -Z + 0.3], [x1, b + 0.75, -Z + 0.3], [x1, b + 0.75, -Z], [x0, a + 0.75, -Z]], 'trim', m.tr());
  const n = Math.max(1, Math.round(L / 3.4));
  for (let i = 0; i < n; i++) { const x = x0 + ((i + 0.5) / n) * L; m.window(x, y(x) - WALL[lv].h * (lv === 3 ? 0.62 : 0.5), Z, 0, 0.2, 1.15, 'slit'); }
  const bn = Math.floor(L / 5.5);
  for (let i = 1; i <= bn; i++) { const x = x0 + (i / (bn + 1)) * L, gy = y(x) - WALL[lv].h; m.buttress(x, gy - d, Z - 0.1, 0, lv === 3 ? 1.3 : 1.05, d + WALL[lv].h * 0.72, out + 0.75); }
  if (gallery) {
    // roofed timber gallery hung on the outside
    const gl = L * 0.62;
    m.loose(0.55, () => {
      const p0 = -gl / 2, p1 = gl / 2, ya = y(p0) + 0.2, yb = y(p1) + 0.2, zo = Z + over + 1.15, zi = Z + over;
      m.face([V(p0, ya, zo), V(p1, yb, zo), V(p1, yb + 2.0, zo), V(p0, ya + 2.0, zo)], 'planks');
      for (const [x, yy, q] of [[p0, ya, -1], [p1, yb, 1]] as const) m.face(q < 0 ? [V(x, yy, zi), V(x, yy, zo), V(x, yy + 2, zo), V(x, yy + 2.9, zi - 0.6)] : [V(x, yy, zo), V(x, yy, zi), V(x, yy + 2.9, zi - 0.6), V(x, yy + 2, zo)], 'planks');
      m.face([V(p0, ya, zi), V(p1, yb, zi), V(p1, yb, zo), V(p0, ya, zo)].reverse(), 'planks', { shade: 0.45 });
      m.face([V(p0 - 0.35, ya + 1.8, zo + 0.4), V(p1 + 0.35, yb + 1.8, zo + 0.4), V(p1 + 0.35, yb + 3.5, zi - 1.7), V(p0 - 0.35, ya + 3.5, zi - 1.7)], m.roofS, m.rf());
      m.face([V(p0 - 0.35, ya + 1.7, zo + 0.4), V(p1 + 0.35, yb + 1.7, zo + 0.4), V(p1 + 0.35, yb + 3.4, zi - 1.7), V(p0 - 0.35, ya + 3.4, zi - 1.7)].reverse(), 'planks', { shade: 0.5 });
      const k = Math.max(2, Math.round(gl / 1.5));
      for (let i = 0; i <= k; i++) { const x = p0 + (i / k) * gl, yy = y(x) + 0.2; m.beam(x, yy, zo + 0.03, x, yy + 2, zo + 0.03, 0.16); m.beam(x, yy - 1.3, Z, x, yy, zo, 0.18); if (i < k) m.window(x + gl / k / 2, yy + 0.75, zo + 0.01, 0, 0.55, 0.5, 'slit'); }
      m.beam(p0, ya + 0.05, zo + 0.04, p1, yb + 0.05, zo + 0.04, 0.2); m.beam(p0, ya + 0.7, zo + 0.04, p1, yb + 0.7, zo + 0.04, 0.14);
    });
  } else if (lv === 3 && L > 6) m.banner(0, y(0) - 1.4, Z + 0.05, 1.5, 4.2);
  if (m.rnd() < 0.62 || L > 11) { const x = (m.rnd() - 0.5) * L * 0.4 + (lv === 3 && !gallery ? 1.7 : 0); m.torch(x, y(x) - 1.9, Z + 0.02, 0, 1.15); }
  if (m.rnd() < 0.5) { const x = (m.rnd() - 0.5) * L * 0.6; m.torch(x, y(x) - 1.7, -Z, Math.PI, 0.9); }
  if (m.rnd() < 0.42) { const x = (m.rnd() - 0.5) * (L - 3); m.ivy(x, y(x) - WALL[lv].h, Z + 0.12, 0, 2.6 + m.rnd() * 2, WALL[lv].h * (0.55 + m.rnd() * 0.4), 60); }
  // stair on the inner side
  if (L > 8.5 && m.rnd() < 0.5) {
    const h = WALL[lv].h, run = Math.min(L * 0.8, h * 1.05), k = Math.round(h / 0.42), sx = -run / 2;
    for (let i = 0; i < k; i++) { const x = sx + ((i + 0.5) / k) * run, top = y(x) - (1 - (i + 1) / k) * h; m.box(x, y(x) - h - 0.6, -Z - 0.65, run / k + 0.01, top - (y(x) - h - 0.6), 1.3, st, m.st({ skip: 'bf' } as Opt)); }
  }
}

export function wall(m: Mason, s: Span, level: number) { if (level <= 1) palisade(m, s); else curtain(m, s, level >= 3 ? 3 : 2); }

/** Corner where stretches of wall meet. y = wall top above the ground here. */
export function post(m: Mason, level: number, h: number, deep: number) {
  if (level <= 1) {
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; m.log(Math.cos(a) * 0.42, -deep, Math.sin(a) * 0.42, Math.cos(a) * 0.38, h + 0.5 + m.rnd() * 0.3, Math.sin(a) * 0.38, 0.27, true); }
    m.log(0, -deep, 0, 0, h + 1.2, 0, 0.32, true); m.lathe(0, 0, [[0.72, h - 0.7], [0.74, h - 0.45]], 10, 'iron');
    return;
  }
  const lv = level >= 3 ? 3 : 2, r = WALL[lv].post, foot = lv === 3 ? 2.4 : 1.7;
  m.lathe(0, 0, [[r + 1.0, -deep], [r, foot], [r, h + 0.7]], 20, m.stone, m.st());
  m.band(0, foot - 0.1, 0, r, 0.12, 0.28, 20);
  m.crown(0, h + 0.7, 0, r, { teeth: lv === 3 ? 9 : 8, h: 0.95, machic: lv === 3 });
  if (lv === 3) m.brazier(0, h + 0.8, 0, 0.8);
}

/** Way through the wall. Stands along x, outside is +z. */
export function gate(m: Mason, level: number, deep: number) {
  if (level <= 1) {
    for (const s of [-1, 1]) {
      for (const [dx, dz, h] of [[0, 0, 6.6], [0.55, 0, 6], [0, -1.6, 6.2], [0.55, -1.6, 5.8]] as const) m.log(s * (2.3 + dx), -deep, dz + 0.8, s * (2.3 + dx), h, dz + 0.8, 0.32, true);
      m.beam(s * 2.3, 3.4, 0.8, s * 0.9, 4.7, 0.8, 0.2);
      for (let i = 0; i < 4; i++) m.log(s * (3.35 + i * 0.5), -deep, 0.05, s * (3.35 + i * 0.5), 4.0 + m.rnd() * 0.4, 0, 0.26, true);
      m.torch(s * 2.3, 2.6, 1.12);
    }
    m.box(0, 4.7, 0, 5.6, 0.3, 2.6, 'planks', { skip: '', lie: true }); m.beam(-3.1, 4.75, 1.15, 3.1, 4.75, 1.15, 0.34); m.beam(-3.1, 4.75, -1.15, 3.1, 4.75, -1.15, 0.34);
    for (let i = 0; i < 9; i++) m.box(-2.6 + i * 0.65, 5.0, 1.2, 0.5, 1.1 + (i % 2) * 0.12, 0.1, 'planks');
    m.gable(0, 7.1, 0, 3.4, 5.8, 1.7, { roof: 'thatch', over: 0.5, end: 'planks' });
    m.part('door', 0, 0, 0.4, (p) => { p.box(0, 0, 0, 4.0, 4.4, 0.2, 'planks', { skip: '' }); for (const y of [0.6, 2.2, 3.8]) p.box(0, y, 0.12, 4.0, 0.24, 0.1, 'timber', { lie: true }); p.beam(-1.8, 0.7, 0.14, 1.8, 3.9, 0.14, 0.2); });
    m.banner(0, 4.4 + 2.6, 1.28, 1.3, 2.2);
    return;
  }
  const lv = level >= 3 ? 3 : 2, r = lv === 3 ? 2.5 : 2.1, h = lv === 3 ? 12.5 : 9.4, wx = lv === 3 ? 4.5 : 4.0, body = lv === 3 ? 10.6 : 8.4, D = lv === 3 ? 6 : 4.8;
  m.at(0, 0, D / 2, 0, () => {
    m.gateway(wx * 2, body, 3.6, 4.7, D, m.stone, m.st());
    m.windows(-1.9, 1.9, 5.7, 0.02, lv === 3 ? 3 : 2, 0.7, 1.5, 'gothic');
  });
  m.box(0, -deep, 0, wx * 2, deep, D, m.stone, m.st({ skip: 'tb' } as Opt)); // footing
  m.face([V(-wx, body, D / 2), V(wx, body, D / 2), V(wx, body, -D / 2), V(-wx, body, -D / 2)], 'cobble');
  m.parapet(-wx, body, wx, body, D / 2 + (lv === 3 ? 0.62 : 0.34), { corbel: true, h: 1 });
  m.at(0, 0, 0, Math.PI, () => m.parapet(-wx, body, wx, body, D / 2 + 0.2, { h: 1 }));
  for (const s of [-1, 1]) {
    const x = s * wx, z = D / 2 - 0.6;
    m.lathe(x, z, [[r + 0.95, -deep], [r, 2.2], [r, h]], 24, m.stone, m.st()); m.band(x, 2.05, z, r); m.band(x, 6.6, z, r);
    for (const a of [0.15, 0.9, -0.6]) m.window(x + Math.sin(a * s) * r, 3.6, z + Math.cos(a) * r, a * s, 0.2, 1.3, 'slit');
    m.window(x, 7.4, z + r, 0, 0.75, 1.5, 'arch');
    m.crown(x, h, z, r, { machic: true });
    if (lv === 3) { m.drum(x, h + 0.1, z, 1.75, 1.75, 2.9, 20, m.stone, m.st()); m.window(x, h + 1.2, z + 1.75, 0, 0.6, 1.2, 'arch'); m.spire(x, h + 3, z, 1.75, 6.4, { flag: true, dormers: 0, over: 0.7 }); m.banner(x, h - 2.2, z + r + 0.02, 1.3, 4.6); }
    else { m.spire(x, h + 2.6, z, 1.7, 4.4, { flag: true }); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; m.beam(x + Math.cos(a) * 1.6, h, z + Math.sin(a) * 1.6, x + Math.cos(a) * 1.6, h + 2.6, z + Math.sin(a) * 1.6, 0.2); } m.banner(x, h - 1.5, z + r + 0.02, 1.15, 3.6); }
    m.torch(x - s * 1.05, 3.1, z + r * 0.9, -s * 0.4, 1.3);
  }
  m.part('portcullis', 0, 0, D / 2 - 0.5, (p) => p.portcullis(0, 0, 0, 3.5, 4.7));
  for (const s of [-1, 1]) m.box(s * 1.72, 0, -D / 2 + 0.95, 0.16, 4, 1.7, 'planks', { tint: '#b58a62', skip: 'b' });
  if (lv === 3) { m.at(0, body + 0.1, -0.6, 0, () => { m.box(0, 0, 0, 5, 3, 3.4, m.stone, m.st()); m.windows(-2.1, 2.1, 0.9, 1.72, 3, 0.6, 1.3, 'gothic'); m.at(0, 3, 0, Math.PI / 2, () => m.gable(0, 0, 0, 3.4, 5, 3.2, { end: m.stone, endTint: m.style.stoneTint })); }); }
}
