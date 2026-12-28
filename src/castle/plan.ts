import type { Land } from '../world/land';
import type { Spec } from './art';
import { core, corner, crown, flanks, footing, wing } from './keep';
import { BASE, FLOOR, HALL, off, outline, TERRACE, typeOf, type CrownKind, type Shape, type TurretKind, type WingKind } from './parts';
import * as T from './town';
import { tower, type TowerKind } from './towers';
import type { Mason } from './mason';
import { gate, post, wall, WALL } from './walls';

const lv = (n: number) => Math.max(1, Math.min(3, n)) as 1 | 2 | 3;
/** Lowest ground under a footprint, so footings reach it. */
export function under(land: Land, x: number, z: number, r: number): { mid: number; deep: number } {
  const mid = land.y(x, z); let lo = mid, sum = mid, n = 1, hi = mid;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; for (const q of [0.55, 1]) { const y = land.y(x + Math.cos(a) * r * q, z + Math.sin(a) * r * q); lo = Math.min(lo, y); hi = Math.max(hi, y); sum += y; n++; } }
  const base = Math.max(mid, sum / n, hi - 0.35);
  return { mid: base, deep: Math.ceil((base - lo + 0.8) * 2) / 2 };
}
export const wallTop = (land: Land, x: number, z: number, level: number) => land.y(x, z) + WALL[lv(level)].h;

export function wallSpec(land: Land, ax: number, az: number, bx: number, bz: number, level: number, seed: number): Spec {
  // outside is to the right hand when walking from a to b: local +z
  const len = Math.hypot(bx - ax, bz - az), x = (ax + bx) / 2, z = (az + bz) / 2, y = land.y(x, z), h = WALL[lv(level)].h;
  let lo = 0;
  for (let i = 0; i <= 8; i++) { const f = i / 8, line = land.y(ax, az) * (1 - f) + land.y(bx, bz) * f; lo = Math.max(lo, line - land.y(ax + (bx - ax) * f, az + (bz - az) * f)); }
  return { x, y, z, ry: Math.atan2(-(bz - az), bx - ax), w: len, d: 3.4, seed, lay: (m) => wall(m, { len, y0: land.y(ax, az) + h - y, y1: land.y(bx, bz) + h - y, deep: lo + 1.2, seed }, level) };
}
export function postSpec(land: Land, x: number, z: number, level: number): Spec {
  const u = under(land, x, z, 2.2), y = land.y(x, z), deep = Math.ceil(y - (u.mid - u.deep)) + 0.5;
  return { key: `post:${level}:${deep}`, x, y, z, w: 4, d: 4, lay: (m) => post(m, level, WALL[lv(level)].h, deep) };
}
export function gateSpec(land: Land, x: number, z: number, ry: number, level: number): Spec {
  const u = under(land, x, z, 5), y = Math.max(land.y(x, z), 0.2), deep = Math.ceil(y - (u.mid - u.deep)) + 0.5;
  return { key: `gate:${level}:${deep}`, x, y, z, ry, w: 11, d: 6, lay: (m) => gate(m, level, deep) };
}
export function towerSpec(land: Land, kind: TowerKind, level: number, x: number, z: number, ry: number, variant = 0): Spec {
  const u = under(land, x, z, 3), y = u.mid;
  return { key: `tower:${kind}:${level}:${u.deep}:${variant}`, x, y, z, ry, w: 7, d: 7, seed: 11 + variant, lay: (m) => { tower(m, kind, level, u.deep); } };
}
export function keepSpec(land: Land, level: number, x: number, z: number, ry: number, parts: Shape[] = []): Spec {
  const u = under(land, x, z, 10), l = parts.filter((p) => typeOf(p.kind) !== 'crown').map((p) => outline(p, 0.8)), covered = (a: number, b: number) => l.some((o) => !off(o, a, b)); let bits = covered(0, TERRACE + 0.6) ? 's' : '';
  if (level > 3) for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) { const c = [1, 0, -1, 0][i], s = [0, 1, 0, -1][i], q = (j - 3) * 2.66; bits += covered(q * c + TERRACE * s, TERRACE * c - q * s) ? 1 : 0; }
  return { key: `keep:${level}:${u.deep}:${bits}`, x, y: u.mid, z, ry, w: 11, d: 11, seed: 5, glow: 16, lay: (m) => core(m, level, u.deep, covered) };
}
/** A hall, tower or crown of the keep that stands at x, z. */
export function partSpec(land: Land, level: number, p: Shape, x: number, z: number, ry: number): Spec {
  const mid = under(land, x, z, 10).mid, c = Math.cos(ry), s = Math.sin(ry), base = BASE[level - 1], type = typeOf(p.kind), X = x + p.x * c + p.z * s, Z = z - p.x * s + p.z * c, spec = { x: X, z: Z, ry: ry + p.ry, seed: 7, glow: 9 };
  if (type === 'crown') return { ...spec, key: `crown:${p.kind}:${level}`, y: mid + base + level * FLOOR, w: 9, d: 9, lay: (m) => crown(m, p.kind as CrownKind, level) };
  const r = Math.hypot(p.w, p.d) / 2 + 1, g = under(land, X, Z, r), deep = Math.max(1, Math.ceil((mid - g.mid + g.deep) * 2) / 2), k = `${p.kind}:${p.floors}:${p.w.toFixed(1)}:${p.d.toFixed(1)}:${level}:${deep}`;
  if (type === 'turret') return { ...spec, key: `corner:${k}`, y: mid, w: p.w + 0.4, d: p.w + 0.4, lay: (m) => { footing(m, level, deep, base, p.w, p.w, true, false); corner(m, p.kind as TurretKind, p.floors, base, p.w / 2); } };
  // a door where it can be reached: from the steps of the keep, or from its own
  const fx = p.x + Math.sin(p.ry) * (p.d / 2), fz = p.z + Math.cos(p.ry) * (p.d / 2), own = Math.max(Math.abs(fx), Math.abs(fz)) > TERRACE + 0.3, door = own || (Math.abs(p.ry) < 0.2 && Math.abs(p.x) < 1.2 && p.z > 0), e = (p.w - HALL.w) / 2;
  return { ...spec, key: `wing:${k}:${own}:${door}`, y: mid, w: p.w, d: p.d, lay: (m) => { footing(m, level, deep, base, p.w, p.d, false, own); wing(m, p.kind as WingKind, p.floors, base, door, p.d); if (e > 0.4) flanks(m, p.kind as WingKind, p.floors, base, e, p.d); } };
}

/** Everything that is neither wall, tower, gate nor keep: size on the ground, levels, looks. */
export const FEATURES = {
  house: { w: 6.4, d: 7.2, levels: 3, looks: 6, glow: 9, lay: (m: Mason, l: number, v: number, d: number) => T.house(m, l, v, d) },
  farm: { w: 12, d: 11.6, levels: 3, looks: 1, glow: 7, lay: (m: Mason, l: number, _v: number, d: number) => T.farm(m, l, d) },
  lumber: { w: 11, d: 10, levels: 3, looks: 1, glow: 0, lay: (m: Mason, l: number, _v: number, d: number) => T.lumber(m, l, d) },
  quarry: { w: 11, d: 10, levels: 3, looks: 1, glow: 0, lay: (m: Mason, l: number, _v: number, d: number) => T.quarry(m, l, d, false) },
  mine: { w: 11, d: 10, levels: 3, looks: 1, glow: 0, lay: (m: Mason, l: number, _v: number, d: number) => T.quarry(m, l, d, true) },
  market: { w: 12, d: 11, levels: 3, looks: 1, glow: 12, lay: (m: Mason, l: number, _v: number, d: number) => T.market(m, l, d) },
  smith: { w: 9.4, d: 7, levels: 3, looks: 1, glow: 9, lay: (m: Mason, l: number, _v: number, d: number) => T.smith(m, l, d) },
  chapel: { w: 8.6, d: 12, levels: 3, looks: 1, glow: 10, lay: (m: Mason, l: number, _v: number, d: number) => T.chapel(m, l, d) },
  barracks: { w: 12, d: 12, levels: 3, looks: 1, glow: 10, lay: (m: Mason, l: number, _v: number, d: number) => T.barracks(m, l, d) },
  archery: { w: 11, d: 13, levels: 3, looks: 1, glow: 9, lay: (m: Mason, l: number, _v: number, d: number) => T.archery(m, l, d) },
  store: { w: 9.6, d: 8, levels: 3, looks: 1, glow: 0, lay: (m: Mason, l: number, _v: number, d: number) => T.store(m, l, d) },
  arcanum: { w: 9.6, d: 9.6, levels: 3, looks: 1, glow: 8, lay: (m: Mason, l: number, _v: number, d: number) => T.arcanum(m, l, d) },
  fountain: { w: 7, d: 7, levels: 1, looks: 1, glow: 0, lay: (m: Mason, l: number, _v: number, d: number) => T.fountain(m, l, d) },
  statue: { w: 3, d: 3, levels: 1, looks: 3, glow: 0, lay: (m: Mason, _l: number, v: number, d: number) => T.statue(m, v, d) },
  garden: { w: 6.6, d: 6.6, levels: 1, looks: 2, glow: 0, lay: (m: Mason, _l: number, v: number, d: number) => T.garden(m, v, d) },
  hedge: { w: 4.2, d: 1.4, levels: 1, looks: 1, glow: 0, lay: (m: Mason, _l: number, _v: number, d: number) => T.hedge(m, d) },
  topiary: { w: 1.6, d: 1.6, levels: 1, looks: 1, glow: 0, lay: (m: Mason, _l: number, _v: number, d: number) => T.topiary(m, d) },
  lantern: { w: 1, d: 1, levels: 1, looks: 1, glow: 0, lay: (m: Mason) => T.lantern(m, 0, 0) },
  well: { w: 2.6, d: 2.6, levels: 1, looks: 1, glow: 0, lay: (m: Mason, _l: number, _v: number, d: number) => T.well(m, d) },
  banner: { w: 1.6, d: 1.4, levels: 1, looks: 1, glow: 0, lay: (m: Mason, _l: number, _v: number, d: number) => T.pole(m, d) },
  column: { w: 3.6, d: 3.6, levels: 1, looks: 1, glow: 0, lay: (m: Mason, _l: number, _v: number, d: number) => T.column(m, d) },
  arch: { w: 4.2, d: 1.4, levels: 1, looks: 1, glow: 0, lay: (m: Mason, _l: number, _v: number, d: number) => T.arch(m, d) },
};
export type FeatureKind = keyof typeof FEATURES;
export function featureSpec(land: Land, kind: FeatureKind, level: number, x: number, z: number, ry: number, look = 0): Spec {
  const f = FEATURES[kind], u = under(land, x, z, Math.hypot(f.w, f.d) * 0.42), v = look % f.looks;
  return { key: `${kind}:${level}:${v}:${u.deep}`, x, y: u.mid, z, ry, w: f.w, d: f.d, seed: 31 + v * 7, glow: f.glow || undefined, lay: (m) => f.lay(m, level, v, u.deep) };
}
