import { Mason, V, type Opt } from './mason';

const PLASTER = ['#fff4e0', '#f3d9b4', '#e8c9a8', '#dfe3da', '#f0e0c8', '#d9b99a'];
type RoofKind = 'thatch' | 'clay' | 'slate';

/** Timber-framed wall panel facing +z at the origin: posts, rails and braces. */
function frame(m: Mason, w: number, h: number, bays: number, z: number, y = 0) {
  const X = w / 2, t = 0.17;
  for (let i = 0; i <= bays; i++) m.beam(-X + (i / bays) * w, y, z, -X + (i / bays) * w, y + h, z, t);
  for (const q of [0.06, 0.46, 0.97]) m.beam(-X, y + h * q, z, X, y + h * q, z, t);
  for (const i of [0, bays - 1]) { const a = -X + (i / bays) * w, b = a + w / bays; if (i === 0) m.beam(a, y + h * 0.06, z, b, y + h * 0.46, z, t * 0.8); else m.beam(b, y + h * 0.06, z, a, y + h * 0.46, z, t * 0.8); }
}
interface Cot { w: number; d: number; h: number; rh: number; roof: RoofKind; tint: string; floors?: 1 | 2; jetty?: number; base?: 'rubble' | 'ashlar'; deep: number; chim?: boolean; dormer?: boolean; frame?: boolean; roofTint?: string }
/** One dwelling: stone footing, framed walls, steep roof. The door is on +z. */
function cottage(m: Mason, c: Cot) {
  const X = c.w / 2, Z = c.d / 2, base = c.base ?? 'rubble', fl = c.floors ?? 1, j = c.jetty ?? 0.32;
  m.box(0, -c.deep, 0, c.w + 0.24, c.deep + 0.55, c.d + 0.24, base, m.st());
  const wall = (y: number, h: number, w: number, d: number, stone: boolean, door: boolean) => {
    m.box(0, y, 0, w, h, d, stone ? base : 'plaster', stone ? m.st() : { tint: c.tint });
    for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * Math.PI) / 2, () => {
      const side = i % 2 === 1, W = side ? d : w, D = (side ? w : d) / 2, bays = Math.max(2, Math.round(W / 1.5));
      if (!stone && c.frame !== false) frame(m, W, h, bays, D + 0.02, y);
      const hw = 0.72, n = Math.max(1, Math.floor(W / 2.1));
      for (let k = 0; k < n; k++) { const x = -W / 2 + ((k + 0.5) / n) * W; if (door && i === 0 && Math.abs(x) < 1.0) continue; m.window(x, y + h * 0.42, D, 0, hw, h * 0.36, stone ? 'arch' : 'shutter'); if (!side && m.rnd() < 0.6) { m.box(x, y + h * 0.42 - 0.3, D + 0.2, 0.95, 0.2, 0.26, 'planks'); flowers(m, x, y + h * 0.42 - 0.06, D + 0.22, 0.42, 7); } }
      if (!stone) for (const s of [-1, 1]) m.beam((s * W) / 2, y, D, (s * W) / 2, y + h, D, 0.24);
    });
  };
  let y = 0.5, w = c.w, d = c.d;
  if (fl === 2) { wall(y, c.h, w, d, true, true); y += c.h; w += j * 2; d += j * 2; m.box(0, y - 0.05, 0, w + 0.1, 0.24, d + 0.1, 'timber', { skip: '', lie: true }); for (let i = 0; i <= 5; i++) for (const s of [-1, 1]) m.beam(-X + (i / 5) * c.w, y - 0.4, s * Z, -X + (i / 5) * c.w, y, s * (Z + j), 0.14); y += 0.15; wall(y, c.h, w, d, false, false); y += c.h; }
  else { wall(y, c.h, w, d, false, true); y += c.h; }
  m.gable(0, y, 0, w, d, c.rh, { roof: c.roof, tint: c.roofTint ?? (c.roof === 'slate' ? m.style.roofTint : undefined), end: 'plaster', endTint: c.tint, timber: true, over: 0.55, sag: c.roof === 'thatch' ? 0.22 : 0.08 });
  for (const s of [-1, 1]) m.window(0, y + c.rh * 0.22, (s * d) / 2, s > 0 ? 0 : Math.PI, 0.6, 0.85, 'plain');
  m.door(0, 0.5, Z + 0.02, 0, 1.0, 1.95, 1); m.at(0, 0.5 + 2.15, Z, 0, () => { m.face([V(-0.9, 0, 0.75), V(0.9, 0, 0.75), V(0.9, 0.5, 0), V(-0.9, 0.5, 0)], c.roof === 'thatch' ? 'planks' : c.roof, {}); for (const s of [-1, 1]) m.beam(s * 0.8, -0.5, 0.02, s * 0.8, 0.02, 0.7, 0.09); });
  if (c.chim !== false) m.chimney(w * 0.24, y - 0.6, -d * 0.2, c.rh + 1.5, 0.75);
  if (c.dormer) for (const s of [-1, 1]) m.at(s * w * 0.3, y + c.rh * 0.32, d * 0.12, (s * Math.PI) / 2, () => m.dormer(1.0, 1.0, w * 0.24));
}
export function flowers(m: Mason, x: number, y: number, z: number, w: number, n: number, cols = ['#d23b46', '#f2c14e', '#efe9f7', '#a24bb8', '#e8739a']) {
  for (let i = 0; i < n; i++) { const a = x + (m.rnd() - 0.5) * 2 * w, b = z + (m.rnd() - 0.5) * 0.24, h = m.rnd() * 0.12, s = 0.055 + m.rnd() * 0.035; m.lathe(a, b, [[0.01, y + h], [s, y + h + 0.07], [0.0, y + h + 0.1]], 5, 'cloth', { tint: cols[Math.floor(m.rnd() * cols.length)] }); }
  for (let i = 0; i < n * 0.7; i++) m.bush(x + (m.rnd() - 0.5) * 2 * w, y, z, 0.16, 3);
}
function clutter(m: Mason, x: number, z: number) { const k = Math.floor(m.rnd() * 4); if (k === 0) { m.barrel(x, 0, z, 0.9); m.barrel(x + 0.7, 0, z + 0.2, 0.75); } else if (k === 1) { m.crate(x, 0, z, 0.75, m.rnd()); m.crate(x + 0.15, 0.75, z, 0.5, m.rnd()); } else if (k === 2) m.logs(x, 0, z, 9, 1.4, 0.11, m.rnd()); else m.hay(x, 0, z, 0.55); }
function fence(m: Mason, pts: [number, number][]) { for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.5)); for (let k = 0; k <= n; k++) { const f = k / n, x = ax + (bx - ax) * f, z = az + (bz - az) * f; m.beam(x, -0.5, z, x + (m.rnd() - 0.5) * 0.06, 1.0, z, 0.13); } for (const y of [0.45, 0.82]) m.beam(ax, y, az, bx, y + (m.rnd() - 0.5) * 0.08, bz, 0.08); } }

export const HOUSE_VARIANTS = 6;
export function house(m: Mason, lv: number, v: number, deep: number) {
  const tint = PLASTER[v % PLASTER.length], roof: RoofKind = lv === 1 ? 'thatch' : v % 3 === 1 ? 'slate' : 'clay';
  if (lv === 1) { cottage(m, { w: 4.6 + (v % 3) * 0.3, d: 5.4 - (v % 2) * 0.5, h: 2.3, rh: 3.1, roof, tint, deep }); clutter(m, -2.9, 1.4); if (v % 2) clutter(m, 2.9, -1); fence(m, [[-3.4, 3.4], [-1.2, 3.6]]); }
  else if (lv === 2) { cottage(m, { w: 4.6, d: 5.6, h: 2.4, rh: 3.6, roof, tint, floors: 2, deep, dormer: v % 2 === 0 }); clutter(m, 2.9, 1.4); }
  else {
    cottage(m, { w: 5.0, d: 6.0, h: 2.7, rh: 4.2, roof, tint, floors: 2, deep, base: 'ashlar', dormer: true });
    // corner stair turret
    const x = v % 2 ? 2.7 : -2.7; m.lathe(x, 2.8, [[1.2, -deep], [1.05, 1], [1.05, 7.4]], 14, m.stone, m.st()); m.band(x, 3.2, 2.8, 1.05, 0.1, 0.22, 14); m.window(x, 4.4, 3.85, 0, 0.45, 1.1, 'arch'); m.window(x, 1.6, 3.85, 0, 0.45, 1.1, 'arch'); m.spire(x, 7.4, 2.8, 1.05, 3.6, { over: 0.35, sides: 14, flag: v % 3 === 0 }); m.ivy(x > 0 ? -1.6 : 1.6, 0, 3.1, 0, 1.6, 4, 26);
  }
  m.box(0, 2.0, (lv === 1 ? 2.7 : 3) + 0.1, 0.02, 0.02, 0.02, 'iron');
}
export function farm(m: Mason, lv: number, deep: number) {
  m.at(-3.4, 0, -2.4, Math.PI / 2, () => cottage(m, { w: 4.4, d: 5.4, h: 2.4, rh: 3.2, roof: lv > 1 ? 'clay' : 'thatch', tint: '#cf7d56', deep, chim: lv > 1 }));
  // field rows
  const crop = (x: number, z: number, w: number, d: number, kind: number) => {
    m.box(x, -deep, z, w, deep + 0.16, d, 'thatch', { tint: '#5a3d24' });
    const n = Math.round(d / 0.62); for (let i = 0; i < n; i++) { const zz = z - d / 2 + ((i + 0.5) / n) * d; if (kind === 0) for (let k = 0; k < w / 0.42; k++) { const xx = x - w / 2 + (k + 0.5) * 0.42, h = 0.75 + m.rnd() * 0.25; m.lathe(xx + (m.rnd() - 0.5) * 0.15, zz + (m.rnd() - 0.5) * 0.15, [[0.10, 0.1], [0.20, h * 0.8], [0.02, h * 1.1]], 5, 'thatch', { tint: '#ffd879', sway: 0.0 }); } else for (let k = 0; k < w / 0.6; k++) { const xx = x - w / 2 + (k + 0.5) * 0.6; m.bush(xx, 0.32, zz, 0.27, 4); if (kind === 2) m.dome(xx + 0.1, 0.18, zz + 0.12, 0.17, 0.26, 'cloth', { tint: '#e07a1f' }, 7); } }
  };
  crop(2.4, -2.6, 5.2, 4.4, 0); crop(2.4, 2.7, 5.2, 4.2, 2); if (lv > 1) crop(-3.4, 3.4, 4.6, 3.6, 1);
  fence(m, [[-6, 5.6], [5.4, 5.6], [5.4, -5.4], [-0.6, -5.4]]);
  m.hay(-0.7, 0, 0.4, 0.7); m.hay(-1.3, 0, 1.4, 0.55); m.barrel(-0.6, 0, -1.0, 0.8);
  // scarecrow
  m.beam(4.5, 0, 0.1, 4.5, 2.0, 0.1, 0.09); m.beam(3.8, 1.5, 0.1, 5.2, 1.5, 0.1, 0.07); m.box(4.5, 1.0, 0.1, 0.5, 0.65, 0.2, 'cloth', { tint: '#8a4030' }); m.dome(4.5, 1.7, 0.1, 0.2, 0.32, 'thatch', {}, 8); m.lathe(4.5, 0.1, [[0.4, 1.92], [0.16, 1.98], [0.02, 2.4]], 8, 'thatch', { tint: '#a08050' });
  if (lv > 2) windmill(m, -4.2, 3.4, deep);
}
function windmill(m: Mason, x: number, z: number, deep: number) {
  m.at(x, 0, z, 0, () => {
    m.lathe(0, 0, [[2.5, -deep], [2.2, 1], [1.55, 7.2]], 12, 'plaster', { tint: '#fff4e4' }); m.lathe(0, 0, [[2.56, -deep], [2.26, 1.2]], 12, 'rubble', {}); m.lathe(0, 0, [[1.55, 7.2], [1.95, 7.1], [1.98, 7.3]], 12, 'timber'); m.lathe(0, 0, [[1.98, 7.25], [1.3, 8.6], [0.05, 9.7]], 12, m.roofS, m.rf()); m.finial(0, 9.6, 0, 0.6);
    m.door(0, 0.1, 2.2, 0, 1, 1.9, 1); m.window(0, 3.6, 1.95, 0, 0.6, 0.9, 'shutter'); m.lathe(0, 0, [[2.05, 4.9], [2.7, 4.95]], 12, 'planks'); m.beam(0, 7.7, 0.5, 0, 7.75, 2.5, 0.3);
    m.part('sails', 0, 7.75, 2.5, (p) => { for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.3, c = Math.cos(a), s = Math.sin(a), q = (r: number, o: number, zz = 0) => V(c * r - s * o, s * r + c * o, zz); p.beam(0, 0, 0, c * 5, s * 5, 0, 0.15); for (let k = 0; k < 7; k++) { const u = q(1.1 + k * 0.62, 0), v = q(1.1 + k * 0.62, 1.15); p.beam(u.x, u.y, 0.03, v.x, v.y, 0.03, 0.05); } const A = q(1.0, 1.15), B = q(4.9, 1.15); p.beam(A.x, A.y, 0.03, B.x, B.y, 0.03, 0.06); const f = [q(1.1, 0.1, 0.06), q(4.85, 0.1, 0.06), q(4.85, 1.12, 0.12), q(1.1, 1.12, 0.12)]; p.face(f, 'cloth', { tint: '#e9ddc3' }); p.face([...f].reverse(), 'cloth', { tint: '#d8ccb2' }); } p.beam(0, 0, -0.2, 0, 0, 0.3, 0.4); });
  });
}
export function lumber(m: Mason, lv: number, deep: number) {
  // open saw shed
  m.box(0, -deep, -1, 7, deep + 0.15, 5.4, 'planks', { lie: true });
  for (const x of [-3.2, 0, 3.2]) for (const z of [-3.4, 1.4]) m.log(x, -0.4, z, x, 3.0, z, 0.17); m.gable(0, 3.0, -1, 5.4, 7, 2.2, { roof: 'planks', tint: '#a58a6c', ends: 'none', over: 0.5 });
  m.log(-2.4, 1.05, -1, 1.6, 1.05, -1, 0.34); for (const x of [-2.2, 1.2]) { m.beam(x - 0.5, 0.1, -1.6, x + 0.1, 1.0, -0.6, 0.14); m.beam(x + 0.5, 0.1, -1.6, x - 0.1, 1.0, -0.6, 0.14); }
  m.at(2.6, 0.9, -1, 0, () => m.tilt('x', Math.PI / 2, () => { m.lathe(0, 0, [[0.75, -0.02], [0.75, 0.02], [0, 0.02]], 20, 'iron'); m.lathe(0, 0, [[0, -0.02], [0.75, -0.02]], 20, 'iron'); }));
  m.logs(-4.6, 0, 3.2, 14, 4.0, 0.26, Math.PI / 2 + 0.1); m.logs(3.4, 0, 4, lv > 1 ? 14 : 6, 3.4, 0.24, 1.3); for (let i = 0; i < 4 + lv * 2; i++) m.box(4.9, 0.1 + i * 0.14, -1.6, 0.9, 0.1, 3.4, 'planks', { tint: '#ffdfae', lie: true });
  m.lathe(-0.6, 3.6, [[0.42, 0], [0.38, 0.5], [0, 0.5]], 10, 'timber'); m.beam(-0.6, 0.5, 3.6, -0.2, 1.25, 3.8, 0.06); m.box(-0.62, 0.42, 3.6, 0.10, 0.3, 0.26, 'iron');
  if (lv > 1) m.at(-5.0, 0, -2.2, 0.2, () => cottage(m, { w: 3.6, d: 4.2, h: 2.2, rh: 2.6, roof: 'thatch', tint: '#e8c9a8', deep })); if (lv > 2) { crane(m, 5.4, 2.6, 6); }
  m.torch(3.2, 2.0, 1.55, 0);
}
function crane(m: Mason, x: number, z: number, h: number) { m.at(x, 0, z, 0.5, () => { m.box(0, 0, 0, 1.6, 0.3, 1.6, 'timber'); m.beam(0, 0, 0, 0, h, 0, 0.32); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) m.beam(a * 0.8, 0.2, b * 0.8, 0, 1.8, 0, 0.16); m.beam(-1.2, h - 0.5, 0, 3.6, h + 0.6, 0, 0.24); m.beam(0, h * 0.62, 0, 2.2, h + 0.2, 0, 0.16); m.beam(3.5, h + 0.55, 0, 3.5, h * 0.42, 0, 0.05, 'cloth', { tint: '#c8b083' }); m.box(3.5, h * 0.42 - 0.9, 0, 1.0, 0.8, 0.8, 'ashlar', m.st({ skip: '' } as Opt)); m.lathe(-0.9, 0, [[0.5, 1.2], [0.5, 1.5]], 10, 'planks'); }); }
export function quarry(m: Mason, lv: number, deep: number, gold: boolean) {
  // cut faces
  for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.36, r = 4.3 + m.rnd() * 0.6, h = 2.0 + m.rnd() * 1.6 + (4 - Math.abs(i - 4)) * 0.5; m.crag(Math.cos(a) * r, -deep, Math.sin(a) * r + 0.4, 1.35 + m.rnd() * 0.5, h + deep, gold ? { tint: '#b8a184' } : {}); }
  m.lathe(0, 0, [[4.4, 0.06], [0, 0.10]], 14, 'cobble', { tint: '#d8cbb5' });
  if (gold) { m.at(0, 0, -3.2, 0, () => { m.crag(-1.9, -deep, -0.8, 1.5, deep + 3.6, { tint: '#b8a184' }); m.crag(1.9, -deep, -0.8, 1.5, deep + 3.9, { tint: '#b8a184' }); m.crag(0, 2.6, -0.8, 2.0, 2.6, { tint: '#b8a184' }); for (const q of [-1, 1]) m.log(q * 1.1, 0, 0.35, q * 1.0, 2.7, 0.35, 0.2); m.log(-1.5, 2.75, 0.35, 1.5, 2.75, 0.35, 0.22); m.box(0, 0, 0.12, 1.95, 2.6, 0.08, 'iron', { tint: '#080605' }); m.torch(1.6, 1.9, 0.2, 0, 1.2); m.torch(-1.6, 1.9, 0.2, 0, 1.2); }); for (const q of [-0.45, 0.45]) m.beam(q, 0.14, -2.8, q + 0.3, 0.14, 4.2, 0.1, 'iron'); for (let i = 0; i < 9; i++) m.box(0.02 + i * 0.03, 0.06, -2.4 + i * 0.75, 1.5, 0.09, 0.2, 'timber');
    m.at(0.2, 0.2, 1.2, 0.04, () => { m.box(0, 0.28, 0, 1.1, 0.75, 1.5, 'planks', { taper: [-0.12, -0.12] }); m.dome(0, 0.98, 0, 0.55, 0.42, 'gilt', {}, 8); for (const a of [-1, 1]) for (const b of [-1, 1]) m.at(a * 0.55, 0.2, b * 0.45, 0, () => m.tilt('z', Math.PI / 2, () => m.drum(0, -0.05, 0, 0.22, 0.22, 0.1, 10, 'iron', { cap: 'iron' }))); }); for (let i = 0; i < 6; i++) m.dome(2.2 + m.rnd() * 1.2, 0, 0.5 + m.rnd() * 2, 0.24 + m.rnd() * 0.2, 0.35, i % 2 ? 'gilt' : 'rock', {}, 6); }
  else { for (let i = 0; i < 5 + lv * 3; i++) { const row = Math.floor(i / 4); m.at(-1.8 + (i % 4) * 1.15 + row * 0.2, row * 0.72, 2.4 + (row % 2) * 0.2, (m.rnd() - 0.5) * 0.14, () => m.box(0, 0, 0, 1.05, 0.7, 0.8, 'ashlar', m.st())); } m.at(1.6, 0, -0.6, 0.5, () => m.box(0, 0, 0, 1.6, 1.1, 1.1, 'ashlar', m.st())); }
  crane(m, -3.2, 1.8, 4.6 + lv * 0.6); if (lv > 1) m.at(4.4, 0, 3.0, -0.6, () => { m.box(0, 0, 0, 3.2, 2.2, 2.6, 'planks'); m.gable(0, 2.2, 0, 3.2, 2.6, 1.5, { roof: 'thatch', end: 'planks' }); m.door(0, 0, 1.32, 0, 0.9, 1.8); });
  m.barrel(3.0, 0, -1.4, 0.8); m.crate(3.8, 0, -0.6, 0.7, 0.3);
}
export function market(m: Mason, lv: number, deep: number) {
  m.box(0, -deep, 0, 11.4, deep + 0.18, 10.4, 'cobble');
  const cl = ['#b2352c', '#2f6aa8', '#d9982b', '#3f7d4a', '#7a3f8c'];
  const stall = (x: number, z: number, ry: number, i: number) => m.at(x, 0.18, z, ry, () => {
    for (const a of [-1.2, 1.2]) for (const b of [-0.8, 0.8]) m.beam(a, 0, b, a, b > 0 ? 2.05 : 2.5, b, 0.1); m.box(0, 0.75, 0.5, 2.6, 0.12, 0.9, 'planks', { skip: '', lie: true }); m.box(0, 0, 0.85, 2.6, 0.78, 0.06, 'planks');
    const n = 7; for (let k = 0; k < n; k++) { const a = -1.4 + (k / n) * 2.8, b = a + 2.8 / n, t = k % 2 ? '#f2ead8' : cl[i % 5]; const f = [V(a, 2.0, 1.25), V(b, 2.0, 1.25), V(b, 2.65, -0.95), V(a, 2.65, -0.95)]; m.face(f, 'cloth', { tint: t }); m.face([...f].reverse(), 'cloth', { tint: t, shade: 0.6 }); m.face([V(a, 1.72, 1.26), V(b, 1.72, 1.26), V(b, 2.0, 1.25), V(a, 2.0, 1.25)], 'cloth', { tint: t, sway: 0.1, seed: k / n }); }
    for (let k = 0; k < 9; k++) { const xx = -1.05 + k * 0.26, c = ['#c23a2c', '#e2a12d', '#7ea03a', '#d9c7a0'][(k + i) % 4]; m.dome(xx, 0.86, 0.35 + (k % 3) * 0.18, 0.13, 0.2, 'cloth', { tint: c }, 7); } m.crate(-0.9, 0, -0.3, 0.6, 0.2); m.barrel(0.8, 0, -0.35, 0.7);
  });
  stall(-3.6, 2.6, 0, 0); stall(0, 3.0, 0, 1); stall(3.6, 2.6, 0, 2); stall(-3.8, -1.4, Math.PI / 2, 3); stall(3.8, -1.4, -Math.PI / 2, 4);
  // market hall
  m.at(0, 0.18, -2.8, 0, () => { const w = lv > 1 ? 5.4 : 4.2; for (const x of [-w / 2, 0, w / 2]) for (const z of [-1.6, 1.6]) { m.box(x, 0, z, 0.5, 0.6, 0.5, 'trim', m.tr()); m.beam(x, 0.5, z, x, 2.9, z, 0.3); if (x) m.beam(x, 2.1, z, x * 0.7, 2.9, z, 0.15); } if (lv > 1) { m.box(0, 2.9, 0, w + 0.6, 2.3, 4.0, 'plaster', { tint: '#f3dfc0', skip: '' }); for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * Math.PI) / 2, () => { const W = i % 2 ? 4.0 : w + 0.6; frame(m, W, 2.3, i % 2 ? 3 : 4, (i % 2 ? w + 0.6 : 4.0) / 2 + 0.02, 2.9); m.windows(-W / 2 + 0.3, W / 2 - 0.3, 3.7, (i % 2 ? w + 0.6 : 4.0) / 2, i % 2 ? 2 : 3, 0.7, 1.05, 'shutter'); }); m.at(0, 5.2, 0, Math.PI / 2, () => m.gable(0, 0, 0, 4.0, w + 0.6, 3.0, { timber: true, roof: 'clay' })); if (lv > 2) { m.box(0, 6.8, 0, 1.5, 2.4, 1.5, 'plaster'); for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * Math.PI) / 2, () => { m.window(0, 8.4, 0.78, 0, 0.85, 0, 'rose'); }); m.hip(0, 9.2, 0, 1.5, 1.5, 2.8, { over: 0.35 }); m.finial(0, 11.9, 0, 0.7, true); } } else m.at(0, 2.9, 0, Math.PI / 2, () => m.gable(0, 0, 0, 4.0, w + 0.6, 2.4, { roof: 'thatch', ends: 'none' })); });
  for (const x of [-5.2, 5.2]) lantern(m, x, 4.6);
}
export function smith(m: Mason, lv: number, deep: number) {
  m.at(-1.8, 0, -0.6, 0, () => cottage(m, { w: 4.4, d: 5.6, h: 2.5, rh: 3.0, roof: lv > 1 ? 'slate' : 'thatch', tint: '#d9b99a', deep, chim: false }));
  m.box(2.6, -deep, 0, 4.4, deep + 0.15, 5.2, 'cobble'); for (const z of [-2.3, 0, 2.3]) m.beam(4.6, 0, z, 4.6, 2.5, z, 0.22); m.face([V(0.3, 3.7, 2.8), V(5.1, 2.4, 2.8), V(5.1, 2.4, -2.8), V(0.3, 3.7, -2.8)], lv > 1 ? 'slate' : 'planks', m.rf()); m.face([V(0.3, 3.6, -2.8), V(5.1, 2.3, -2.8), V(5.1, 2.3, 2.8), V(0.3, 3.6, 2.8)], 'planks', { shade: 0.5 });
  m.box(2.2, 0.1, -1.8, 2.2, 1.0, 1.4, 'rubble'); m.box(2.2, 1.1, -2.2, 1.9, 1.4, 0.7, 'rubble', { taper: [0.3, 0.05] }); m.chimney(2.2, 2.4, -2.2, 3.8, 0.95); m.box(2.2, 1.05, -1.6, 1.5, 0.14, 0.8, 'glass', { tint: '#ff6a1c', seed: 2.8 }); m.flame(2.2, 1.3, -1.6, 1.2);
  m.lathe(3.0, 0.7, [[0.34, 0.1], [0.3, 0.6], [0, 0.6]], 9, 'timber'); m.box(3.0, 0.6, 0.7, 0.26, 0.16, 0.5, 'iron'); m.box(3.0, 0.76, 0.7, 0.34, 0.2, 0.95, 'iron'); m.barrel(1.3, 0.1, 1.6, 0.8); for (let i = 0; i < 4; i++) { m.beam(4.5, 0.2, -1.6 + i * 0.4, 4.6, 1.9, -1.6 + i * 0.4, 0.05, 'iron'); }
  for (let i = 0; i < 3; i++) m.at(0.42, 1.5, -0.6 + i * 0.9 + 0.8, Math.PI / 2, () => m.tilt('x', Math.PI / 2, () => m.dome(0, 0, 0, 0.36, 0.14, i % 2 ? 'gilt' : 'iron', {}, 12)));
}
export function chapel(m: Mason, lv: number, deep: number) {
  const st = m.stone, s = m.st(), h = 3.8 + lv * 0.8, w = 5.2, d = 8.4;
  m.box(0, -deep, -0.6, w + 0.5, deep + 0.5, d + 0.5, st, s); m.box(0, 0.4, -0.6, w, h, d, st, s); m.box(0, h + 0.1, -0.6, w + 0.36, 0.3, d + 0.36, 'trim', { ...m.tr(), skip: '' });
  for (const q of [1, -1]) m.at(0, 0, -0.6, (q * Math.PI) / 2, () => { m.windows(-d / 2 + 0.4, d / 2 - 0.4, 1.2, w / 2, 4, 0.9, h * 0.66, 'gothic'); for (let i = 0; i <= 4; i++) m.buttress(-d / 2 + 0.4 + (i / 4) * (d - 0.8), -deep, w / 2, 0, 0.5, deep + h * 0.95, 0.85); });
  m.gable(0, h + 0.4, -0.6, w, d, 4.2, { end: st, endTint: m.style.stoneTint }); m.window(0, h + 1.6, d / 2 - 0.58, 0, 1.9, 0, 'rose'); m.door(0, 0.4, d / 2 - 0.58, 0, 1.5, 2.6, 2);
  // apse
  m.lathe(0, -0.6 - d / 2, [[2.1, -deep], [2.0, 0.6], [2.0, h - 0.4]], 16, st, { ...s, arc: [Math.PI * 0, Math.PI] }); m.lathe(0, -0.6 - d / 2, [[2.35, h - 0.5], [0.05, h + 1.9]], 16, m.roofS, { ...m.rf(), arc: [0, Math.PI] });
  const x = -w / 2 - 0.9, th = 8 + lv * 2.2; m.box(x, -deep, d / 2 - 2.0, 2.7, deep + th, 2.7, st, s); for (let i = 0; i < 4; i++) m.at(x, 0, d / 2 - 2.0, (i * Math.PI) / 2, () => { m.window(0, th - 2.8, 1.35, 0, 1.0, 2.2, 'gothic'); m.window(0, 3, 1.35, 0, 0.5, 1.4, 'gothic'); m.at(0, th, 0, 0, () => m.gable(0, 0, 0.6, 2.7, 1.5, 1.9, { end: st, endTint: m.style.stoneTint, ends: 'front', over: 0.2 })); }); m.box(x, th - 0.3, d / 2 - 2.0, 3.0, 0.3, 3.0, 'trim', { ...m.tr(), skip: '' }); m.hip(x, th + 0.3, d / 2 - 2.0, 2.3, 2.3, 4.6 + lv * 1.3, { over: 0.25, flare: 0.1 }); m.finial(x, th + 4.7 + lv * 1.3, d / 2 - 2.0, 0.9);
  for (const q of [-1, 1]) m.torch(q * 1.3, 1.8, d / 2 - 0.58, 0); m.bush(2.0, 0.4, 4.2, 0.55, 9); if (lv > 1) m.ivy(1.6, 0.4, d / 2 - 0.6, 0, 1.4, 3.4, 30);
}
export function barracks(m: Mason, lv: number, deep: number) {
  const st = lv > 1 ? m.stone : ('rubble' as const);
  m.at(0, 0, -2.4, Math.PI / 2, () => { m.box(0, -deep, 0, 4.8, deep + 3.2, 9.6, st, m.st()); if (lv > 1) m.box(0, 3.2, 0, 5.4, 2.4, 10.2, 'plaster', { tint: '#ead9bd', skip: '' }); const y = lv > 1 ? 5.6 : 3.2; for (const s of [1, -1]) m.at(0, 0, 0, (s * Math.PI) / 2, () => { m.windows(-4.4, 4.4, 1.3, 2.4, 4, 0.55, 1.2, 'arch'); if (lv > 1) { frame(m, 10.2, 2.4, 6, 2.72, 3.2); m.windows(-4.8, 4.8, 4.0, 2.7, 5, 0.7, 1.05, 'shutter'); } }); m.gable(0, y, 0, lv > 1 ? 5.4 : 4.8, lv > 1 ? 10.2 : 9.6, 3.4, { timber: true, end: 'plaster', roof: lv > 1 ? undefined : 'thatch' }); m.chimney(1, y, 2.6, 4, 0.8); });
  m.door(-2.4, 0.05, 0.02, 0, 1.4, 2.3, 1);
  if (lv > 1) { m.lathe(5.0, -2.4, [[1.8, -deep], [1.5, 1.5], [1.5, 8 + lv]], 18, m.stone, m.st()); m.crown(5.0, 8 + lv, -2.4, 1.5, { h: 0.8 }); if (lv > 2) m.spire(5.0, 8.1 + lv + 1.6, -2.4, 1.2, 4, { flag: true }); else m.flag(5.0, 8 + lv, -2.4, 3.4); for (const a of [0, 1.6, -1.6]) m.window(5 + Math.sin(a) * 1.5, 5.6, -2.4 + Math.cos(a) * 1.5, a, 0.5, 1.2, 'arch'); m.banner(5, 7.2 + lv, -0.88, 1.0, 3.2); } else m.flag(4.9, 0, -0.4, 5.4);
  // drill yard
  m.lathe(0.4, 3.0, [[3.6, 0.05], [0, 0.08]], 16, 'thatch', { tint: '#8c7350' });
  for (const x of [-1.6, 0.4, 2.4]) { m.beam(x, 0, 3.6, x, 1.9, 3.6, 0.14); m.beam(x - 0.6, 1.35, 3.6, x + 0.6, 1.35, 3.6, 0.1); m.lathe(x, 3.6, [[0.12, 0.7], [0.26, 1.0], [0.28, 1.4], [0.1, 1.6]], 9, 'thatch'); m.dome(x, 1.72, 3.6, 0.17, 0.3, 'cloth', { tint: '#c8ab7a' }, 8); m.at(x - 0.55, 1.2, 3.72, 0, () => m.tilt('x', Math.PI / 2, () => m.dome(0, 0, 0, 0.34, 0.1, 'planks', { tint: '#c05040' }, 12))); }
  for (const z of [2.0, 4.6]) m.at(-4.3, 0, z, Math.PI / 2, () => { m.beam(-0.9, 0, 0, -0.9, 1.3, 0, 0.1); m.beam(0.9, 0, 0, 0.9, 1.3, 0, 0.1); m.beam(-1, 1.1, 0, 1, 1.1, 0, 0.1); for (let i = 0; i < 6; i++) { m.beam(-0.7 + i * 0.28, 0, 0.35, -0.7 + i * 0.28, 2.2, -0.08, 0.05); m.beam(-0.7 + i * 0.28, 2.18, -0.08, -0.7 + i * 0.28, 2.5, -0.14, 0.07, 'iron'); } });
  fence(m, [[-5.2, 6], [5.2, 6]]); m.brazier(4.6, 0, 4.8, 0.9);
}
/** A shooting hall with an open gallery, and the butts it shoots at. */
export function archery(m: Mason, lv: number, deep: number) {
  const st = lv > 1 ? m.stone : ('rubble' as const), Z = -4.2, W = 9.6;
  m.box(0, -deep, Z, W + 0.4, deep + 0.4, 4.4, st, m.st()); m.box(0, 0.4, Z - 0.9, W, 2.7, 2.4, lv > 1 ? st : 'plaster', lv > 1 ? m.st() : { tint: '#e8d3ac' });
  if (lv === 1) m.at(0, 0, Z - 0.9, Math.PI, () => frame(m, W, 2.7, 6, 1.22, 0.4)); m.at(0, 0, Z - 0.9, Math.PI, () => m.windows(-W / 2 + 0.5, W / 2 - 0.5, 1.5, 1.2, 4, 0.6, 1.1, 'arch')); m.door(0, 0.4, Z + 0.32, 0, 1.3, 2.2, 0);
  // the gallery, with bows on the wall
  for (let i = 0; i <= 4; i++) { const x = -W / 2 + 0.15 + (i / 4) * (W - 0.3); m.beam(x, 0.4, Z + 2.0, x, 3.1, Z + 2.0, 0.24); if (i) m.beam(x, 2.3, Z + 2.0, x - 0.7, 3.1, Z + 2.0, 0.14); if (i < 4) m.beam(x, 2.3, Z + 2.0, x + 0.7, 3.1, Z + 2.0, 0.14); } m.beam(-W / 2, 3.1, Z + 2.0, W / 2, 3.1, Z + 2.0, 0.28);
  for (const x of [-3.6, -2.5, 2.5, 3.6]) { m.beam(x, 0.9, Z + 0.42, x + 0.28, 1.6, Z + 0.42, 0.06, 'timber', { tint: '#c98a4a' }); m.beam(x + 0.28, 1.6, Z + 0.42, x, 2.3, Z + 0.42, 0.06, 'timber', { tint: '#c98a4a' }); m.beam(x, 0.9, Z + 0.42, x, 2.3, Z + 0.42, 0.025, 'cloth', { tint: '#efe6d0' }); }
  m.at(0, 3.1, Z, Math.PI / 2, () => m.gable(0, 0, 0, 4.5, W + 0.2, lv > 1 ? 3.2 : 2.7, { timber: true, end: 'planks', roof: lv > 1 ? undefined : 'thatch' }));
  for (const x of [-3.2, 3.2]) m.banner(x, 3.0, Z + 2.2, 0.7, 1.7);
  if (lv > 1) { const x = 4.6, z = -3.4; m.lathe(x, z, [[1.5, -deep], [1.25, 1.2], [1.25, 6.6 + lv]], 16, m.stone, m.st()); m.crown(x, 6.6 + lv, z, 1.25, { h: 0.7 }); for (const a of [0, 1.57]) { m.window(x + Math.sin(a) * 1.25, 4.6, z + Math.cos(a) * 1.25, a, 0.4, 1.3, 'slit'); } if (lv > 2) m.spire(x, 9.6 + 1.0, z, 1.0, 3.8, { flag: true }); else m.flag(x, 6.6 + lv, z, 3.0); } else m.flag(-5.0, 0, -1.4, 5);
  // the lanes: trodden earth, straw butts before the hall, a line to shoot from
  m.box(0, -deep, 2.2, W, deep + 0.05, 8.0, 'cobble', { tint: '#d8bd92' }); m.beam(-W / 2 + 0.3, 0.08, 4.6, W / 2 - 0.3, 0.08, 4.6, 0.14, 'planks', { tint: '#efe0c0' });
  for (const [i, x] of [-3.2, 0, 3.2].entries()) {
    const z = -0.6 + (i % 2) * 0.9; for (const s of [-0.7, 0.7]) m.beam(x + s, 0, z + 0.15, x + s * 0.5, 2.5, z - 0.2, 0.13); m.beam(x, 0, z - 1.0, x, 2.3, z - 0.2, 0.13);
    m.at(x, 1.45, z, 0, () => m.tilt('x', Math.PI / 2, () => { for (const [r, h, c] of [[1.05, 0.24, '#ffe9ad'], [0.86, 0.29, '#f4ecd8'], [0.64, 0.33, '#b8352b'], [0.42, 0.37, '#f4ecd8'], [0.2, 0.41, '#d9a441']] as [number, number, string][]) m.lathe(0, 0, [[r, 0], [r, h], [0, h]], 20, r > 1 ? 'thatch' : 'cloth', { tint: c }); }));
    for (let k = 0; k < 3; k++) { const ax = x + (m.rnd() - 0.5) * 0.9, ay = 1.45 + (m.rnd() - 0.5) * 0.9; m.beam(ax, ay, z + 0.2, ax + 0.04, ay + 0.1, z + 1.1, 0.05, 'timber', { tint: '#e6cfa0' }); m.box(ax + 0.04, ay + 0.04, z + 1.05, 0.13, 0.13, 0.22, 'cloth', { tint: '#f4f0e4' }); }
    if (i < 2) { for (let k = 0; k < 4; k++) m.beam(x + 1.6, 0, 0.2 + k * 1.35, x + 1.6, 0.7, 0.2 + k * 1.35, 0.1); m.beam(x + 1.6, 0.62, 0, x + 1.6, 0.62, 4.4, 0.09); }
  }
  for (const x of [-1.6, 1.6]) { m.barrel(x, 0.05, 5.2, 0.75); for (let k = 0; k < 5; k++) m.beam(x + (k - 2) * 0.07, 0.5, 5.2, x + (k - 2) * 0.12, 1.25, 5.25 + (k % 2) * 0.1, 0.045, 'timber', { tint: '#e6cfa0' }); } m.hay(-4.2, 0.05, 5.2, 0.6);
}
export function store(m: Mason, lv: number, deep: number) {
  m.box(0, -deep, 0, 7.4, deep + 0.7, 6, 'rubble'); m.box(0, 0.7, 0, 7, 2.8 + lv * 0.4, 5.6, lv > 1 ? m.stone : 'planks', lv > 1 ? m.st() : {}); const y = 3.5 + lv * 0.4;
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * Math.PI) / 2, () => { const W = i % 2 ? 5.6 : 7, D = (i % 2 ? 7 : 5.6) / 2; for (const s of [-1, 1]) m.beam((s * W) / 2, 0.7, D, (s * W) / 2, y, D, 0.3); if (lv > 1) m.windows(-W / 2 + 0.5, W / 2 - 0.5, 2.1, D, 3, 0.6, 1.0, 'arch'); else for (const q of [0.35, 0.8]) m.beam(-W / 2, 0.7 + q * 2.8, D + 0.03, W / 2, 0.7 + q * 2.8, D + 0.03, 0.18); });
  m.at(0, y, 0, Math.PI / 2, () => m.gable(0, 0, 0, 5.6, 7, 3.4, { timber: true, end: 'planks', roof: lv > 1 ? 'clay' : 'thatch' })); m.at(0, 0, 2.8, 0, () => { m.box(0, 0.7, 0.05, 2.4, 2.4, 0.14, 'planks', { tint: '#b58a62' }); m.beam(-1.2, 0.8, 0.16, 1.2, 3.0, 0.16, 0.14); m.beam(1.2, 0.8, 0.16, -1.2, 3.0, 0.16, 0.14); m.box(0, -deep, 1.0, 2.6, deep + 0.4, 1.8, 'rubble', { top: 'planks' }); m.beam(0, y + 1.6, -0.2, 0, y + 1.6, 1.2, 0.18); m.beam(0, y + 1.6, 1.1, 0, y - 0.6, 1.1, 0.04, 'cloth', { tint: '#c8b083' }); m.barrel(0, y - 1.4, 1.1, 0.8); });
  m.barrel(4.3, 0, 1.4, 1); m.barrel(4.4, 0, 0.5, 0.9); m.crate(-4.3, 0, 1.2, 0.9, 0.2); m.crate(-4.2, 0.9, 1.2, 0.65, 0.5); for (let i = 0; i < 5; i++) m.dome(3.0 + (i % 3) * 0.55, 0, 3.6 + (i > 2 ? 0.5 : 0), 0.32, 0.6, 'cloth', { tint: '#c9ae7c' }, 8);
}
/** House of learning: gathers essence. */
export function arcanum(m: Mason, lv: number, deep: number) {
  const st = 'marble' as const, blue = '#79bcff';
  m.lathe(0, 0, [[4.6, -deep], [4.4, 0.4], [0, 0.4]], 8, 'trim', { ...m.tr(), flat: true, turn: Math.PI / 8 }); m.lathe(0, 0, [[3.7, 0.4], [3.5, 4.8]], 8, st, { flat: true, turn: Math.PI / 8 }); m.lathe(0, 0, [[3.6, 4.6], [3.95, 4.8], [3.95, 5.1], [3.0, 5.15]], 8, 'gilt', { flat: true, turn: Math.PI / 8 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; m.at(Math.sin(a) * 3.38, 0, Math.cos(a) * 3.38, a, () => { if (i) m.window(0, 1.3, -0.04, 0, 1.1, 2.7, 'gothic'); }); const b = a + Math.PI / 8; m.beam(Math.sin(b) * 3.72, 0.4, Math.cos(b) * 3.72, Math.sin(b) * 3.55, 4.8, Math.cos(b) * 3.55, 0.3, 'trim', m.tr()); }
  m.dome(0, 5.1, 0, 3.15, 3.0, m.roofS, m.rf(), 24); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.39; for (let k = 0; k < 6; k++) { const u = (k / 6) * 1.35, v = ((k + 1) / 6) * 1.35; m.beam(Math.sin(a) * Math.cos(u) * 3.18, 5.1 + Math.sin(u) * 3.04, Math.cos(a) * Math.cos(u) * 3.18, Math.sin(a) * Math.cos(v) * 3.18, 5.1 + Math.sin(v) * 3.04, Math.cos(a) * Math.cos(v) * 3.18, 0.13, 'gilt'); } }
  m.lathe(0, 0, [[0.9, 7.9], [0.75, 9.0], [1.0, 9.1], [1.0, 9.3], [0, 9.35]], 8, st, { flat: true }); m.part('crystal', 0, 10.4, 0, (p) => p.crystal(0, -0.8, 0, 0.4 + lv * 0.05, 1.7, blue, 2.4)); m.flame(0, 10.4, 0, 0.9, 'arcane');
  m.door(0, 0.4, 3.42, 0, 1.4, 2.6, 2); if (lv > 1) m.part('orbit', 0, 10.2, 0, (p) => { for (let i = 0; i < lv * 2; i++) { const a = (i / (lv * 2)) * 6.283; p.crystal(Math.cos(a) * 1.6, -0.3, Math.sin(a) * 1.6, 0.13, 0.65, blue, 2.2); } });
  if (lv > 2) for (const s of [-1, 1]) { m.lathe(s * 3.9, -1.2, [[1.2, -deep], [0.95, 1], [0.95, 8.6]], 12, st); m.window(s * 3.9, 6, -0.25, 0, 0.5, 1.5, 'gothic'); m.spire(s * 3.9, 8.6, -1.2, 0.95, 3.8, { over: 0.35, flag: true }); }
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.5; m.crystal(Math.cos(a) * 4.7, 0, Math.sin(a) * 4.7, 0.2, 0.8 + m.rnd() * 0.7, blue, 2.0); }
}

// -------------------------------------------------------------------- decorations

export function lantern(m: Mason, x: number, z: number, y = 0) { m.at(x, y, z, 0, () => { m.lathe(0, 0, [[0.26, -0.4], [0.24, 0.3], [0.09, 0.5], [0.07, 2.5]], 8, 'iron'); m.beam(0, 2.5, 0, 0.45, 2.75, 0, 0.06, 'iron'); m.box(0.45, 2.2, 0, 0.28, 0.4, 0.28, 'glass', { tint: '#ffd9a0', seed: 0.02, skip: '' }); m.hip(0.45, 2.6, 0, 0.3, 0.3, 0.26, { roof: 'iron', over: 0.05 }); m.flame(0.45, 2.32, 0, 0.18); }); }
export function fountain(m: Mason, lv: number, deep: number) {
  const g: Opt = { tint: '#e4e0d6' };
  m.lathe(0, 0, [[3.6, -deep], [3.6, 0.14], [0, 0.16]], 8, 'cobble', { flat: true }); m.lathe(0, 0, [[2.5, 0.1], [2.65, 0.3], [2.5, 0.75], [2.72, 0.85], [2.72, 1.0], [2.25, 1.0], [2.2, 0.35], [0, 0.35]], 24, 'marble', g); m.lathe(0, 0, [[2.24, 0.8], [0, 0.8]], 24, 'glass', { seed: 3 });
  m.lathe(0, 0, [[0.6, 0.4], [0.35, 1.0], [0.3, 1.9], [0.5, 2.1], [1.35, 2.4], [1.4, 2.55], [1.2, 2.5], [0, 2.4]], 18, 'marble', { ...g, smooth: true }); m.lathe(0, 0, [[1.24, 2.52], [0, 2.52]], 18, 'glass', { seed: 3 });
  m.lathe(0, 0, [[0.22, 2.4], [0.16, 3.2], [0.3, 3.3], [0.62, 3.5], [0.64, 3.6], [0, 3.55]], 14, 'marble', { ...g, smooth: true }); m.finial(0, 3.6, 0, 0.55); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; m.lathe(Math.cos(a) * 1.34, Math.sin(a) * 1.34, [[0.05, 0.85], [0.03, 2.5]], 5, 'glass', { seed: 3 }); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.39; m.box(Math.cos(a) * 3.1, 0.14, Math.sin(a) * 3.1, 0.55, 0.45, 0.55, 'marble', g); m.bush(Math.cos(a) * 3.1, 0.75, Math.sin(a) * 3.1, 0.34, 7); flowers(m, Math.cos(a) * 3.1, 0.85, Math.sin(a) * 3.1, 0.2, 5); } void lv;
}
/** Marble hero on a plinth: 0 knight, 1 king, 2 rearing lion. */
export function statue(m: Mason, v: number, deep: number) {
  const g: Opt = { tint: '#dcd8ce' }, S = 'marble' as const;
  m.box(0, -deep, 0, 2.6, deep + 0.3, 2.6, 'trim', m.tr()); m.box(0, 0.3, 0, 2.1, 0.3, 2.1, 'trim', m.tr()); m.box(0, 0.6, 0, 1.6, 1.7, 1.6, S, { ...g, taper: [0.1, 0.1] }); m.box(0, 2.3, 0, 1.8, 0.24, 1.8, 'trim', m.tr()); m.box(0, 1.0, 0.76, 0.9, 0.7, 0.06, 'gilt');
  m.at(0, 2.54, 0, 0, () => {
    if (v === 2) { m.at(0, 0, 0, 0, () => { for (const s of [-1, 1]) { m.lathe(s * 0.28, -0.35, [[0.2, 0], [0.16, 0.5], [0.26, 1.0], [0.1, 1.3]], 9, S, { ...g, smooth: true }); m.beam(s * 0.25, 1.9, 0.3, s * 0.32, 2.2, 0.95, 0.2, S, g); } m.beam(0, 0.9, -0.35, 0, 2.2, 0.15, 0.62, S, g); m.dome(0, 2.0, 0.2, 0.55, 0.8, S, g, 12); m.lathe(0, 0.28, [[0.2, 1.75], [0.55, 2.1], [0.5, 2.5], [0, 2.85]], 11, S, { ...g, smooth: true }); m.box(0, 2.15, 0.75, 0.36, 0.32, 0.4, S, g); m.beam(0, 0.7, -0.6, 0, 1.6, -1.1, 0.12, S, g); }); return; }
    for (const s of [-1, 1]) { m.lathe(s * 0.24, 0.04, [[0.2, 0], [0.15, 0.2], [0.2, 0.55], [0.17, 0.8], [0.25, 1.35]], 9, S, { ...g, smooth: true }); m.box(s * 0.24, 0, 0.16, 0.28, 0.16, 0.5, S, g); m.dome(s * 0.52, 2.2, 0, 0.26, 0.3, S, g, 10); }
    m.lathe(0, 0, [[0.34, 1.2], [0.48, 1.35], [0.36, 1.7], [0.52, 2.2], [0.42, 2.45], [0.14, 2.55], [0.15, 2.65]], 12, S, { ...g, smooth: true }); m.lathe(0, 0, [[0.18, 2.6], [0.27, 2.85], [0.24, 3.1], [0, 3.25]], 11, S, { ...g, smooth: true }); m.lathe(0, 0, [[0.55, 0.9], [0.5, 1.3], [0.4, 1.5]], 10, S, g);
    if (v === 0) { m.beam(0.58, 2.1, 0.05, 0.6, 1.45, 0.5, 0.2, S, g); m.beam(-0.58, 2.1, 0.05, -0.2, 1.5, 0.6, 0.2, S, g); m.beam(0.15, 0.05, 0.62, 0.15, 1.75, 0.62, 0.12, 'gilt'); m.beam(-0.2, 1.42, 0.62, 0.5, 1.42, 0.62, 0.1, 'gilt'); m.beam(0, 3.2, 0, 0, 3.45, -0.3, 0.09, S, g); }
    else { m.beam(0.58, 2.1, 0.05, 1.0, 2.7, 0.35, 0.2, S, g); m.beam(1.0, 2.7, 0.35, 1.05, 4.2, 0.4, 0.09, 'gilt'); m.beam(-0.58, 2.1, 0.05, -0.62, 1.3, 0.3, 0.2, S, g); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; m.beam(Math.cos(a) * 0.25, 3.05, Math.sin(a) * 0.25, Math.cos(a) * 0.29, 3.4, Math.sin(a) * 0.29, 0.09, 'gilt'); } }
    const c = [V(-0.55, 2.35, -0.2), V(0.55, 2.35, -0.2), V(0.8, 0.05, -0.72), V(-0.8, 0.05, -0.72)]; m.face(c, S, g); m.face([...c].reverse(), S, g);
  });
}
export function garden(m: Mason, v: number, deep: number) {
  m.box(0, -deep, 0, 6.4, deep + 0.1, 6.4, 'cobble');
  for (const a of [-1, 1]) for (const b of [-1, 1]) m.at(a * 1.75, 0, b * 1.75, 0, () => { m.box(0, 0, 0, 2.4, 0.34, 2.4, 'trim', m.tr()); m.box(0, 0.3, 0, 2.1, 0.1, 2.1, 'thatch', { tint: '#4b3220' }); for (let i = 0; i < 14; i++) { const x = (m.rnd() - 0.5) * 1.8, z = (m.rnd() - 0.5) * 1.8; m.bush(x, 0.5, z, 0.26, 4); } for (let i = 0; i < 6; i++) flowers(m, (m.rnd() - 0.5) * 1.2, 0.62, (m.rnd() - 0.5) * 1.8, 0.45, 5, v % 2 ? ['#d8283a', '#f05a6a', '#ffffff'] : undefined); });
  m.box(0, 0.1, 0, 0.9, 0.5, 0.9, 'marble', { tint: '#dcd8ce' }); m.lathe(0, 0, [[0.18, 0.6], [0.14, 1.2], [0.45, 1.5], [0.5, 1.62], [0, 1.55]], 12, 'marble', { tint: '#dcd8ce', smooth: true }); m.bush(0, 1.75, 0, 0.42, 9); flowers(m, 0, 1.95, 0, 0.3, 8);
}
export function hedge(m: Mason, deep: number) { m.box(0, -deep, 0, 4.0, deep + 0.3, 1.0, 'trim', m.tr()); for (let i = 0; i < 9; i++) m.bush(-1.7 + i * 0.425, 0.75, 0, 0.52, 8); for (const s of [-1, 1]) m.bush(s * 1.7, 1.45, 0, 0.42, 9); }
export function topiary(m: Mason, deep: number) { m.box(0, -deep, 0, 1.2, deep + 0.7, 1.2, 'marble', { tint: '#dcd8ce', taper: [-0.08, -0.08] }); m.box(0, 0.7, 0, 1.45, 0.14, 1.45, 'trim', { ...m.tr(), skip: '' }); m.log(0, 0.7, 0, 0, 1.6, 0, 0.08); for (let i = 0; i < 7; i++) m.bush(0, 1.3 + i * 0.42, 0, 0.66 - i * 0.075, 9); }
export function well(m: Mason, deep: number) { m.lathe(0, 0, [[1.05, -deep], [1.0, 0.95], [0.72, 0.95], [0.7, 0]], 14, 'rubble'); m.lathe(0, 0, [[0.74, 0.35], [0, 0.35]], 14, 'glass', { seed: 3 }); for (const s of [-1, 1]) m.beam(s * 0.85, 0.7, 0, s * 0.85, 2.3, 0, 0.16); m.beam(-0.95, 1.95, 0, 1.1, 1.95, 0, 0.12); m.beam(0, 1.95, 0, 0, 1.2, 0, 0.04, 'cloth', { tint: '#c8b083' }); m.lathe(0, 0, [[0.16, 0.95], [0.2, 1.25]], 9, 'planks'); m.at(0, 2.3, 0, Math.PI / 2, () => m.gable(0, 0, 0, 1.9, 2.3, 1.0, { roof: 'clay', end: 'planks', over: 0.25 })); }
export function pole(m: Mason, deep: number) { m.lathe(0, 0, [[0.6, -deep], [0.55, 0.3], [0.25, 0.5]], 8, 'trim', m.tr()); m.beam(0, 0.3, 0, 0, 7.4, 0, 0.13); m.finial(0, 7.3, 0, 0.6); m.beam(-0.9, 6.7, 0.12, 0.9, 6.7, 0.12, 0.08, 'gilt'); m.banner(0, 6.7, 0, 1.5, 4.2); }
export function column(m: Mason, deep: number) { const g: Opt = { tint: '#dcd8ce' }; m.box(0, -deep, 0, 3.4, deep + 0.35, 3.4, 'trim', m.tr()); m.box(0, 0.35, 0, 2.6, 0.35, 2.6, 'trim', m.tr()); m.box(0, 0.7, 0, 1.9, 1.6, 1.9, 'marble', g); m.lathe(0, 0, [[0.95, 2.3], [0.72, 2.6], [0.62, 9.4], [0.9, 9.8], [1.0, 10.1], [0, 10.15]], 20, 'marble', g); for (const y of [4, 6, 8]) m.band(0, y, 0, 0.7, 0.05, 0.3, 20, 'gilt'); m.at(0, 10.15, 0, 0, () => { m.lathe(0, 0, [[0.45, 0], [0.2, 0.4], [0.26, 1.1], [0.42, 1.7], [0.12, 1.95], [0.22, 2.2], [0, 2.5]], 10, 'gilt', { smooth: true }); for (const s of [-1, 1]) { const w = [V(s * 0.2, 1.7, -0.1), V(s * 1.5, 2.7, -0.4), V(s * 1.25, 1.6, -0.35), V(s * 0.25, 0.9, -0.15)]; m.face(w, 'gilt'); m.face([...w].reverse(), 'gilt'); } m.beam(0.3, 1.6, 0.1, 0.55, 2.8, 0.3, 0.12, 'gilt'); }); m.box(0, 1.1, 0.96, 1.2, 0.8, 0.05, 'gilt'); }
export function arch(m: Mason, deep: number) { for (const s of [-1, 1]) { m.box(s * 1.5, -deep, 0, 0.8, deep + 0.6, 0.8, 'trim', m.tr()); m.lathe(s * 1.5, 0, [[0.28, 0.6], [0.24, 2.6], [0.36, 2.8]], 12, 'marble', { tint: '#dcd8ce' }); } const n = 9; for (let i = 0; i < n; i++) { const a = Math.PI * (i / n), b = Math.PI * ((i + 1) / n); m.beam(Math.cos(a) * 1.5, 2.8 + Math.sin(a) * 1.4, 0, Math.cos(b) * 1.5, 2.8 + Math.sin(b) * 1.4, 0, 0.36, 'marble', { tint: '#dcd8ce' }); } for (let i = 0; i < 16; i++) { const a = Math.PI * (i / 15); m.bush(Math.cos(a) * 1.55, (i === 0 || i === 15 ? 1.6 : 2.85) + Math.sin(a) * 1.45, 0, 0.42, 6); flowers(m, Math.cos(a) * 1.55, 2.9 + Math.sin(a) * 1.5, 0.2, 0.2, 4, ['#f07c9c', '#ffffff', '#d23b46']); } }
