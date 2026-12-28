import { Mason, V, type Opt } from './mason';

export type TowerKind = 'archer' | 'ballista' | 'mangonel' | 'mage' | 'frost' | 'ember';

/** Plain round shaft: sloping foot, bands, slits up a turning stair. */
export function shaft(m: Mason, x: number, z: number, r: number, h: number, deep: number, o: { foot?: number; bands?: number[]; slits?: number; sides?: number; batter?: number } = {}) {
  const f = o.foot ?? 2.2, n = o.sides ?? 26;
  m.lathe(x, z, [[r + (o.batter ?? 0.85) * (1 + deep * 0.2), -deep], [r + 0.02, f], [r, h]], n, m.stone, m.st());
  m.band(x, f - 0.12, z, r, 0.12, 0.28, n);
  for (const b of o.bands ?? []) m.band(x, b, z, r, 0.12, 0.26, n);
  for (let i = 0; i < (o.slits ?? 4); i++) { const a = i * 1.9 + 0.4, y = f + 0.9 + (i * (h - f - 3)) / Math.max(1, (o.slits ?? 4) - 0.5); m.window(x + Math.sin(a) * r, y, z + Math.cos(a) * r, a, 0.2, 1.2, 'slit'); }
}

function ballistaEngine(m: Mason, s: number, lv: number) {
  m.part('aim', 0, 0, 0, (p) => p.at(0, 0, 0, 0, () => {
    p.drum(0, 0, 0, 0.75, 0.7, 0.35, 12, 'planks', { cap: 'planks' }); p.box(0, 0.3, 0, 0.34, 0.75, 0.34, 'timber');
    for (const q of [-1, 1]) p.beam(q * 0.6, 0.3, 0, 0, 1.0, 0, 0.14);
    p.beam(0, 1.12, -1.5, 0, 1.25, 1.55, 0.26); p.beam(0, 1.27, -1.3, 0, 1.4, 1.5, 0.1, 'iron');
    for (const q of [-1, 1]) {
      p.box(q * 0.42, 0.95, 1.1, 0.26, 0.75, 0.3, 'timber'); p.box(q * 0.42, 0.9, 1.1, 0.3, 0.1, 0.36, 'iron'); p.box(q * 0.42, 1.65, 1.1, 0.3, 0.1, 0.36, 'iron');
      p.beam(q * 0.5, 1.33, 1.1, q * 1.35, 1.33, 0.85, 0.16); p.beam(q * 1.32, 1.33, 0.87, q * 1.85, 1.33, 0.38, 0.11);
      p.beam(q * 1.83, 1.33, 0.4, 0, 1.34, -0.7, 0.035, 'cloth', { tint: '#d8cbaa' });
    }
    p.box(0, 1.7, 1.1, 1.15, 0.14, 0.34, 'timber', { skip: '' });
    p.beam(0, 1.42, -0.7, 0, 1.52, 1.95, 0.07, 'timber');
    p.beam(0, 1.52, 1.95, 0, 1.535, 2.25, 0.12, lv > 2 ? 'gilt' : 'iron');
    if (lv > 1) for (const q of [-1, 1]) p.box(q * 0.95, 0.75, 1.5, 0.75, 1.2, 0.07, 'planks', { tint: m.style.cloth, skip: '' });
  }, s));
}
function mangonelEngine(m: Mason, s: number) {
  m.part('aim', 0, 0, 0, (p) => p.at(0, 0, 0, 0, () => {
    for (const q of [-1, 1]) {
      p.beam(q * 0.85, 0.2, -1.9, q * 0.85, 0.2, 1.7, 0.28); p.beam(q * 0.85, 0.3, -0.9, q * 0.85, 2.3, 0.35, 0.2); p.beam(q * 0.85, 0.3, 1.35, q * 0.85, 2.3, 0.35, 0.2);
      for (const zz of [-1.5, 1.4]) p.at(q * 1.12, 0.38, zz, 0, () => p.tilt('z', Math.PI / 2, () => p.drum(0, -0.08, 0, 0.42, 0.42, 0.16, 12, 'planks', { cap: 'planks' })));
    }
    for (const zz of [-1.8, 0.1, 1.6]) p.beam(-0.95, 0.22, zz, 0.95, 0.22, zz, 0.24);
    p.beam(-0.95, 2.35, 0.35, 0.95, 2.35, 0.35, 0.3); p.beam(-0.9, 0.55, -0.2, 0.9, 0.55, -0.2, 0.34, 'cloth', { tint: '#b59b6a' });
    p.part('arm', 0, 0.55, -0.2, (q) => { q.beam(0, 0, 0, 0, 2.9, 0, 0.22); q.lathe(0, 0, [[0.1, 2.75], [0.42, 2.9], [0.46, 3.15], [0.3, 3.0], [0, 2.95]], 10, 'planks'); q.dome(0, 2.98, 0, 0.34, 0.4, 'rubble', {}, 9); });
    p.barrel(1.5, 0, -0.4, 0.8); for (const [x, z] of [[-1.5, 0.3], [-1.6, -0.4], [-1.35, -0.1]]) p.dome(x, 0, z, 0.3, 0.42, 'rubble', {}, 8);
  }, s));
}

function woodTower(m: Mason, h: number, deep: number, w: number, roof: boolean) {
  const X = w / 2;
  for (const a of [-1, 1]) for (const b of [-1, 1]) m.log(a * X * 1.28, -deep, b * X * 1.28, a * X, h + (roof ? 2.9 : 1.2), b * X, 0.24);
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * Math.PI) / 2, () => { const f = 1.2, g = 1.12; m.beam(-X * f, 0.8, X * f, X * g, h * 0.55, X * g, 0.17); m.beam(X * f, 0.8, X * f, -X * g, h * 0.55, X * g, 0.17); m.beam(-X * g, h * 0.55, X * g, X * g, h * 0.55, X * g, 0.2); m.beam(-X * 1.1, h * 0.57, X * g, X * 1.05, h - 0.2, X * 1.05, 0.15); });
  m.box(0, h - 0.25, 0, w + 1.5, 0.3, w + 1.5, 'planks', { skip: '' });
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * Math.PI) / 2, () => { const n = 9, W = w + 1.4; for (let k = 0; k < n; k++) m.box(-W / 2 + ((k + 0.5) / n) * W, h, W / 2, (W / n) * 0.93, 1.0 + (k % 2) * 0.22 + m.rnd() * 0.08, 0.09, 'planks', { shade: 0.85 + m.rnd() * 0.2 }); m.beam(-W / 2, h + 0.85, W / 2 - 0.1, W / 2, h + 0.85, W / 2 - 0.1, 0.13); });
  if (roof) m.hip(0, h + 2.9, 0, w, w, 2.7, { roof: 'thatch', over: 0.9 });
  // ladder
  for (const s of [-1, 1]) m.beam(s * 0.3, 0, -X * 1.75, s * 0.3, h, -X * 1.05, 0.09); for (let i = 1; i < h / 0.45; i++) { const f = (i * 0.45) / h; m.beam(-0.3, f * h, -X * (1.75 - 0.7 * f), 0.3, f * h, -X * (1.75 - 0.7 * f), 0.06); }
  m.torch(X + 0.75, h - 1.2, 0, Math.PI / 2);
}

function archer(m: Mason, lv: number, deep: number): number {
  if (lv === 1) { woodTower(m, 6.4, deep, 3.0, true); m.finial(0, 11.9, 0, 0.7, true); return 7.2; }
  const r = lv === 2 ? 2.65 : 2.95, h = lv === 2 ? 9.6 : 13.2;
  shaft(m, 0, 0, r, h, deep, { bands: lv === 2 ? [6.2] : [5.6, 9.4], slits: lv === 2 ? 4 : 6 });
  m.door(0, 0.3, -r - 0.35, Math.PI, 1.1, 2.1, 1);
  m.crown(0, h, 0, r, { machic: true });
  if (lv === 2) {
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; m.beam(Math.cos(a) * 1.95, h + 0.1, Math.sin(a) * 1.95, Math.cos(a) * 1.95, h + 3, Math.sin(a) * 1.95, 0.2); }
    m.spire(0, h + 3, 0, 2.15, 5.2, { flag: true, over: 0.85 });
    m.window(0, 7.2, r, 0, 0.8, 1.5, 'arch');
  } else {
    m.drum(0, h + 0.1, 0, 2.05, 2.05, 3.1, 22, m.stone, m.st()); m.band(0, h + 2.7, 0, 2.05, 0.16, 0.4, 22);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; m.window(Math.sin(a) * 2.05, h + 0.9, Math.cos(a) * 2.05, a, 0.62, 1.4, 'arch'); }
    m.spire(0, h + 3.2, 0, 2.05, 7.6, { flag: true, over: 0.8, dormers: 3 });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283; m.window(Math.sin(a) * r, 10.1, Math.cos(a) * r, a, 0.85, 1.7, 'gothic'); if (i % 2 === 0) m.banner(Math.sin(a) * (r + 0.02), 9.2, Math.cos(a) * (r + 0.02), 1.2, 3.8, a); }
    // hanging side turret
    const bx = Math.cos(0.7) * r, bz = Math.sin(0.7) * r; m.lathe(bx, bz, [[0.15, 7.4], [0.95, 9.2], [1.0, 9.5], [1.0, h + 1.8]], 14, m.stone, m.st()); m.spire(bx, h + 1.8, bz, 1.0, 3.6, { over: 0.35 }); m.window(bx + Math.sin(0.9) * 1.0, h + 0.2, bz + Math.cos(0.9) * 1.0, 0.9, 0.4, 0.9, 'arch');
  }
  for (const a of [0.8, 3.9]) m.torch(Math.sin(a) * r, 4.4, Math.cos(a) * r, a, 1.2);
  if (m.rnd() < 0.5) m.ivy(Math.sin(2.2) * (r + 0.2), 0, Math.cos(2.2) * (r + 0.2), 2.2, 2.2, 6, 50);
  return h + 1;
}

/** Square tower, open on top for a machine. */
function squareTower(m: Mason, w: number, h: number, deep: number, o: { turrets?: boolean; bands?: number[] }) {
  const X = w / 2, st = m.stone, k = m.st();
  m.box(0, -deep, 0, w + 1.7, deep + 2, w + 1.7, st, { ...k, taper: [0.8, 0.8], skip: 'bt' }); m.box(0, 2, 0, w + 0.24, 0.28, w + 0.24, 'trim', m.tr());
  m.box(0, 2, 0, w, h - 2, w, st, { ...k, skip: 'b', top: 'cobble' });
  for (const b of o.bands ?? []) m.box(0, b, 0, w + 0.26, 0.26, w + 0.26, 'trim', { ...m.tr(), skip: '' });
  // corner stones
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (let i = 0; i < (h - 2) / 0.62 - 1; i++) { const l = i % 2 ? 0.95 : 0.6, q = i % 2 ? 0.6 : 0.95; m.box(a * (X - l / 2 + 0.05), 2.25 + i * 0.62, b * (X - q / 2 + 0.05), l, 0.58, q, 'trim', m.tr()); }
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * Math.PI) / 2, () => {
    m.parapet(-X - 0.5, h, X + 0.5, h, X + 0.6, { corbel: true });
    for (const x of [-X * 0.45, X * 0.45]) m.window(x, 3.6, X, 0, 0.2, 1.3, 'slit');
    if (i !== 2) m.window(0, h * 0.62, X, 0, 1.0, 1.9, 'gothic');
  });
  if (o.turrets) for (const a of [-1, 1]) for (const b of [-1, 1]) { const x = a * (X + 0.1), z = b * (X + 0.1); m.lathe(x, z, [[0.12, h - 3.6], [0.95, h - 1.8], [1.05, h - 1.5], [1.05, h + 2.2]], 14, st, k); m.band(x, h - 1.6, z, 1.02, 0.12, 0.24, 14); m.window(x + a * 0.74, h + 0.6, z + b * 0.74, Math.atan2(a, b), 0.36, 0.8, 'arch'); m.spire(x, h + 2.2, z, 1.05, 3.4, { over: 0.35, sides: 14, flag: a === b }); }
}

function ballista(m: Mason, lv: number, deep: number): number {
  const h = lv === 1 ? 5.4 : lv === 2 ? 8.6 : 11.6;
  if (lv === 1) { m.box(0, -deep, 0, 4.7, deep + 2.4, 4.7, 'rubble', { taper: [0.35, 0.35] }); woodTower(m, h, 0, 3.4, false); }
  else { squareTower(m, lv === 2 ? 5.2 : 5.6, h, deep, { turrets: lv === 3, bands: lv === 3 ? [6.4] : [] }); m.door(0, 0.2, -(lv === 2 ? 2.6 : 2.8) - 0.5, Math.PI, 1.1, 2.1, 1); if (lv === 3) for (const a of [0, Math.PI / 2, -Math.PI / 2]) m.banner(Math.sin(a) * 2.83, 6.1, Math.cos(a) * 2.83, 1.4, 3.6, a); for (const s of [-1, 1]) m.torch(s * 1.7, 3.6, (lv === 2 ? 2.6 : 2.8), 0, 1.2); }
  m.at(0, h + 0.05, 0, 0, () => ballistaEngine(m, lv === 1 ? 0.95 : lv === 2 ? 1.1 : 1.3, lv));
  return h + 1.4;
}
function mangonel(m: Mason, lv: number, deep: number): number {
  const r = 3.5, h = lv === 1 ? 4.2 : lv === 2 ? 6.6 : 9;
  if (lv === 1) { m.lathe(0, 0, [[r + 0.8, -deep], [r, 1.8], [r, h]], 14, 'rubble', { flat: true }); m.lathe(0, 0, [[r, h], [0, h]], 14, 'planks'); for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283; if (Math.abs(a - 4.71) > 0.3) m.log(Math.cos(a) * (r - 0.15), h - 1.2, Math.sin(a) * (r - 0.15), Math.cos(a) * (r - 0.05), h + 1 + m.rnd() * 0.2, Math.sin(a) * (r - 0.05), 0.2, true); } for (const a of [0.5, 2.6, 4.6]) m.torch(Math.sin(a) * r, 2.6, Math.cos(a) * r, a); }
  else {
    shaft(m, 0, 0, r, h, deep, { bands: lv === 3 ? [5.4] : [], slits: 5, sides: 30 }); m.crown(0, h, 0, r, { machic: true });
    if (lv === 3) for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.3; m.buttress(Math.sin(a) * (r - 0.05), -0.6, Math.cos(a) * (r - 0.05), a, 1.0, 6.2, 1.3); }
    for (const a of [0, 2.1, 4.2]) { m.window(Math.sin(a + 0.8) * r, 3.4, Math.cos(a + 0.8) * r, a + 0.8, 0.85, 1.6, 'arch'); if (lv === 3) m.banner(Math.sin(a + 0.8) * r, h - 1.5, Math.cos(a + 0.8) * r, 1.2, 2.6, a + 0.8); m.torch(Math.sin(a + 0.3) * r, 3.4, Math.cos(a + 0.3) * r, a + 0.3, 1.2); }
    m.door(0, 0.2, -r - 0.4, Math.PI, 1.2, 2.2, 1);
  }
  m.at(0, h + 0.1, 0, 0, () => mangonelEngine(m, lv === 1 ? 0.95 : 1.1));
  return h + 3;
}

function mage(m: Mason, lv: number, deep: number): number {
  const r = lv === 1 ? 1.9 : lv === 2 ? 2.1 : 2.3, h = lv === 1 ? 8.5 : lv === 2 ? 11.5 : 15.5, n = 8, blue = '#6fb8ff';
  m.lathe(0, 0, [[r + 1.5, -deep], [r + 1.4, 0.35], [r + 1.0, 0.35], [r + 0.95, 0.9], [r + 0.55, 0.9], [r, 3.2], [r * 0.86, h - 1.2], [r * 0.92, h - 0.6], [r * 1.35, h]], n, 'marble', { flat: true, turn: Math.PI / 8 });
  m.lathe(0, 0, [[r * 1.35, h], [r * 1.45, h + 0.1], [r * 1.45, h + 0.4], [r * 1.2, h + 0.4], [0, h + 0.4]], n, 'trim', { flat: true, turn: Math.PI / 8 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + Math.PI / 8, c = Math.cos(a), s = -Math.sin(a);
    m.beam(c * (r + 0.02), 3.2, s * (r + 0.02), c * r * 0.88, h - 1.2, s * r * 0.88, 0.2, 'gilt');
    const mid = a + Math.PI / 8;
    if (i % 2 === 0) { const R = r * 0.93; for (let k = 0; k < (lv === 1 ? 2 : 3); k++) { const y = 3.8 + k * ((h - 5.4) / (lv === 1 ? 2 : 3)); m.at(Math.cos(mid) * R * (0.985 - k * 0.03), y, -Math.sin(mid) * R * (0.985 - k * 0.03), mid + Math.PI / 2, () => { m.window(0, 0, 0, 0, 0.5, 1.7, 'gothic'); m.box(0, -0.7, 0.05, 0.12, 0.5, 0.08, 'glass', { tint: blue, seed: 2.0 }); }); } }
  }
  for (const y of [3.0, h * 0.55]) m.lathe(0, 0, [[r * 1.0, y], [r * 1.06 + 0.1, y + 0.1], [r * 1.06 + 0.1, y + 0.3], [r * 0.98, y + 0.4]], n, 'gilt', { flat: true, turn: Math.PI / 8 });
  // claws that hold the stone of light
  const claws = lv === 1 ? 4 : lv === 2 ? 4 : 6;
  for (let i = 0; i < claws; i++) { const a = (i / claws) * 6.283 + 0.4, c = Math.cos(a), s = Math.sin(a), R = r * 1.2; m.loose(0.7, () => { m.beam(c * R, h + 0.3, s * R, c * R * 1.15, h + 1.9, s * R * 1.15, 0.3, 'marble'); m.beam(c * R * 1.15, h + 1.85, s * R * 1.15, c * R * 0.75, h + 3.4, s * R * 0.75, 0.22, 'gilt'); m.beam(c * R * 0.75, h + 3.35, s * R * 0.75, c * R * 0.42, h + 4.1, s * R * 0.42, 0.12, 'gilt'); }); }
  m.part('crystal', 0, h + 2.6, 0, (p) => { p.crystal(0, -1.35, 0, 0.72 + lv * 0.08, 2.9, blue, 2.4); });
  m.flame(0, h + 2.6, 0, 1.5 + lv * 0.3, 'arcane');
  if (lv > 1) m.part('orbit', 0, h + 2.4, 0, (p) => { for (let i = 0; i < lv * 2; i++) { const a = (i / (lv * 2)) * 6.283; p.crystal(Math.cos(a) * (r + 1.1), -0.45, Math.sin(a) * (r + 1.1), 0.18, 0.9, blue, 2.2); } });
  m.door(0, 0.9, r * 0.98 + 0.5, 0, 1.0, 2.0, 3);
  for (let i = 0; i < 5; i++) { const a = i * 1.256 + 0.9; m.crystal(Math.cos(a) * (r + 1.15), 0.1, Math.sin(a) * (r + 1.15), 0.2 + m.rnd() * 0.12, 0.9 + m.rnd() * 0.8, blue, 2.0); }
  if (lv === 3) for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.785, x = Math.cos(a) * r * 1.25, z = Math.sin(a) * r * 1.25; m.lathe(x, z, [[0.1, h - 5.6], [0.62, h - 4.4], [0.62, h - 2.2]], 8, 'marble', { flat: true }); m.spire(x, h - 2.2, z, 0.62, 2.4, { over: 0.22, sides: 8 }); }
  return h + 2.6;
}
function frost(m: Mason, lv: number, deep: number): number {
  const h = 6.5 + lv * 2.2, ice = '#a9e4ff', w = 1.9 + lv * 0.15;
  for (let i = 0; i < 3; i++) m.lathe(0, 0, [[3.3 - i * 0.7, i === 0 ? -deep : i * 0.45], [3.3 - i * 0.7, 0.45 + i * 0.45], [0, 0.45 + i * 0.45]], 8, 'trim', { flat: true, tint: '#cfdcea', turn: Math.PI / 8 });
  m.box(0, 1.35, 0, w + 0.5, 0.6, w + 0.5, 'marble'); m.box(0, 1.9, 0, w, h, w, 'marble', { taper: [w * 0.24, w * 0.24] });
  m.at(0, 1.9 + h, 0, 0, () => { m.box(0, 0, 0, w * 0.52, w * 0.55, w * 0.52, 'marble', { taper: [w * 0.255, w * 0.255] }); });
  for (let s = 0; s < 4; s++) m.at(0, 0, 0, (s * Math.PI) / 2, () => { for (let i = 0; i < 4 + lv; i++) { const y = 2.6 + i * ((h - 1.4) / (4 + lv)), z = (w / 2) * (1 - ((y - 1.9) / h) * 0.48) + 0.02, k = i % 3; m.box(0, y, z, 0.10, 0.62, 0.06, 'glass', { tint: ice, seed: 2.05 }); if (k < 2) m.box(k ? 0.16 : -0.16, y + 0.3, z, 0.3, 0.09, 0.06, 'glass', { tint: ice, seed: 2.05 }); if (k === 2) { m.box(0, y + 0.1, z, 0.42, 0.09, 0.06, 'glass', { tint: ice, seed: 2.05 }); m.box(0, y + 0.42, z, 0.42, 0.09, 0.06, 'glass', { tint: ice, seed: 2.05 }); } } for (const y of [2.1, 1.9 + h * 0.97]) m.box(0, y, (w / 2) * (1 - ((y - 1.9) / h) * 0.48), w * (1 - ((y - 1.9) / h) * 0.48) + 0.12, 0.2, 0.12, 'gilt', { tint: '#dfe8f5' }); });
  for (let i = 0; i < 5 + lv * 2; i++) { const a = i * 2.39, R = 1.9 + (i % 3) * 0.4; m.at(Math.cos(a) * R, 0.5, Math.sin(a) * R, a, () => m.tilt('x', 0.35, () => m.crystal(0, -0.2, 0, 0.24 + m.rnd() * 0.2, 1.4 + m.rnd() * 1.6, ice, 2.0))); }
  m.part('crystal', 0, 1.9 + h + w * 0.55 + 1.5, 0, (p) => { p.crystal(0, -0.8, 0, 0.42 + lv * 0.06, 1.8, ice, 2.3); });
  m.flame(0, 1.9 + h + 2, 0, 1.1 + lv * 0.2, 'frost');
  return h + 3.4;
}
function ember(m: Mason, lv: number, deep: number): number {
  const h = 4.6 + lv * 1.6, r = 2.4, dk: Opt = { tint: '#d9cfca' };
  m.lathe(0, 0, [[r + 1.2, -deep], [r + 0.9, 0.8], [r, 2.4], [r * 0.9, h - 1], [r * 1.25, h]], 8, 'dark', { ...dk, flat: true, turn: Math.PI / 8 });
  m.lathe(0, 0, [[r * 1.25, h], [r * 1.35, h + 0.15], [r * 1.35, h + 0.55], [0, h + 0.55]], 8, 'dark', { ...dk, flat: true, turn: Math.PI / 8 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + Math.PI / 8, c = Math.cos(a), s = -Math.sin(a), R = r * 1.3; m.beam(c * R, h + 0.4, s * R, c * R * 1.12, h + 2.2, s * R * 1.12, 0.28, 'iron'); m.beam(c * R * 1.12, h + 2.15, s * R * 1.12, c * R * 0.85, h + 3.1, s * R * 0.85, 0.16, 'iron'); if (i % 2) { const q = a + Math.PI / 8; m.at(Math.cos(q) * r * 0.93, 2.7, -Math.sin(q) * r * 0.93, q + Math.PI / 2, () => m.window(0, 0, 0.02, 0, 0.6, 1.5, 'gothic')); } }
  m.lathe(0, 0, [[0.7, h + 0.5], [0.55, h + 0.9], [1.5, h + 1.6], [1.85, h + 2.1], [1.7, h + 2.15], [0, h + 1.8]], 16, 'iron', { smooth: true }); m.lathe(0, 0, [[1.8, h + 2.0], [1.95, h + 2.1], [1.95, h + 2.2], [1.75, h + 2.2]], 16, 'gilt');
  m.lathe(0, 0, [[1.65, h + 1.95], [0, h + 2.25]], 12, 'glass', { tint: '#ff7a2a', seed: 2.6 });
  m.flame(0, h + 2.4, 0, 2.0 + lv * 0.35);
  if (lv > 1) for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283, c = Math.cos(a), s = Math.sin(a); m.beam(c * r, h - 1.4, s * r, c * (r + 1.2), h - 1.0, s * (r + 1.2), 0.34, 'iron'); m.lathe(c * (r + 1.3), s * (r + 1.3), [[0.1, h - 1.2], [0.36, h - 0.95], [0.4, h - 0.7], [0, h - 0.75]], 8, 'iron'); m.flame(c * (r + 1.3), h - 0.55, s * (r + 1.3), 0.7); }
  if (lv > 2) for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.785; m.at(Math.sin(a) * r * 0.92, h - 1.2, Math.cos(a) * r * 0.92, a, () => m.banner(0, 0, 0.15, 1.0, 3)); }
  m.door(0, 0.4, -r - 0.42, Math.PI, 1.1, 2.1, 2);
  return h + 2.4;
}

/** Builds a tower; the number returned is how high its shots start. */
export function tower(m: Mason, kind: TowerKind, level: number, deep: number): number {
  const lv = Math.max(1, Math.min(3, level));
  return { archer, ballista, mangonel, mage, frost, ember }[kind](m, lv, deep);
}
export { V };
