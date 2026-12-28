// The parts of the main building: shapes and places. What they cost and do is in game/data.ts.
export type WingKind = 'great' | 'store' | 'guard' | 'chapel' | 'treasury' | 'library' | 'royal';
export type TurretKind = 'round' | 'square' | 'bell' | 'wizard' | 'lantern';
export type CrownKind = 'roof' | 'battle' | 'spire' | 'dome';
export type PartKind = WingKind | TurretKind | CrownKind;
/** Any size and any angle. x, z and ry are seen from the keep, whose front is at +z. Towers are as wide as they are deep; a crown has no size. */
export interface Shape { kind: PartKind; x: number; z: number; ry: number; w: number; d: number; floors: number }
export interface Part extends Shape { id: number; /** how much of it works already, see units() */ done: number; /** 0..1 while going up */ built: number; fresh: boolean; paid: { gold?: number; wood?: number; stone?: number; essence?: number } }

/** Height of the terrace at each level of the keep. */
export const BASE = [0.5, 0.8, 1.1, 1.5, 2.0];
export const CORE = 9, FLOOR = 4.0, /** half the terrace of the core */ TERRACE = 9.5;
export const HALL = { w: 8.7, d: 4.8, floor: 3.8 }, TOWER = { r: 2.4, floor: 4.0, foot: 4.0 };
/** The number of the crown, which sits on the core. */
export const TOP = 0;
const TURRET = ['round', 'square', 'bell', 'wizard', 'lantern'], CROWN = ['roof', 'battle', 'spire', 'dome'];
export const typeOf = (k: PartKind): 'wing' | 'turret' | 'crown' => (CROWN.includes(k) ? 'crown' : TURRET.includes(k) ? 'turret' : 'wing');
/** Smallest and largest a part can be on a keep of this level. */
export const limits = (k: PartKind, level: number): { w: [number, number]; d: [number, number]; floors: [number, number] } => (typeOf(k) === 'turret' ? { w: [4, 5 + level * 0.8], d: [4, 5 + level * 0.8], floors: [1, level + 3] } : { w: [HALL.w, 11.7 + level * 3], d: [4.3, 5.8 + level], floors: [1, level + 1] });
/** What a part does, against the smallest: bigger is more, but not quite as much more as it costs. */
export const units = (p: Shape) => { const t = typeOf(p.kind); return t === 'crown' ? 1 : p.floors * (t === 'wing' ? ((p.w * p.d) / (HALL.w * HALL.d)) ** 0.85 : (p.w / (TOWER.r * 2)) ** 1.7); };
/** A hall is its middle, or its middle with room for windows on both sides: nothing in between. */
export const tidy = (p: Shape, level: number): Shape => {
  const l = limits(p.kind, level), c = (v: number, [a, b]: [number, number]) => Math.max(a, Math.min(b, v)), t = typeOf(p.kind); let w = c(p.w, l.w); if (t === 'wing') { const e = Math.round((w - HALL.w) * 2) / 2; w = HALL.w + (e < 1 ? 0 : Math.max(2, e)); } else w = Math.round(w * 5) / 5;
  return { ...p, w, d: t === 'wing' ? Math.round(c(p.d, l.d) * 5) / 5 : w, floors: c(Math.round(p.floors), l.floors) };
};
export const heightOf = (p: Shape) => (typeOf(p.kind) === 'wing' ? p.floors * HALL.floor + 5 : p.floors * TOWER.floor + TOWER.foot + 7);

type Poly = [number, number][];
/** The outline on the ground, `grow` metres larger all round. */
export function outline(p: Shape, grow = 0): Poly {
  if (typeOf(p.kind) === 'turret') return Array.from({ length: 8 }, (_, i) => { const a = p.ry + ((i + 0.5) / 8) * Math.PI * 2, r = (p.w / 2 + grow) / 0.96; return [p.x + Math.sin(a) * r, p.z + Math.cos(a) * r]; });
  const c = Math.cos(p.ry), s = Math.sin(p.ry), w = p.w / 2 + grow, d = p.d / 2 + grow; return ([[w, d], [w, -d], [-w, -d], [-w, d]] as Poly).map(([u, v]) => [p.x + u * c + v * s, p.z - u * s + v * c]);
}
const square = (h: number): Poly => [[h, h], [h, -h], [-h, -h], [-h, h]];
/** How far two outlines reach into each other; below zero when they are apart. */
function overlap(a: Poly, b: Poly): number {
  let best = Infinity; for (const q of [a, b]) for (let i = 0; i < q.length; i++) {
    const [x, z] = q[i], [X, Z] = q[(i + 1) % q.length], l = Math.hypot(X - x, Z - z), nx = (Z - z) / l, nz = -(X - x) / l; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [u, v] of a) { const t = u * nx + v * nz; a0 = Math.min(a0, t); a1 = Math.max(a1, t); } for (const [u, v] of b) { const t = u * nx + v * nz; b0 = Math.min(b0, t); b1 = Math.max(b1, t); } best = Math.min(best, a1 - b0, b1 - a0);
  } return best;
}
/** Metres from a point to an outline, 0 inside. */
export function off(q: Poly, x: number, z: number): number {
  let side = 0, best = Infinity; for (let i = 0; i < q.length; i++) { const [ax, az] = q[i], [bx, bz] = q[(i + 1) % q.length], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); side += Math.sign(dx * (z - az) - dz * (x - ax)); best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z)); }
  return Math.abs(side) === q.length ? 0 : best;
}
const solid = <T extends Shape>(l: T[]) => l.filter((p) => typeOf(p.kind) !== 'crown');
const JOIN = 0.1, touchesCore = (p: Shape) => overlap(outline(p), square(typeOf(p.kind) === 'turret' ? 5 : CORE / 2)) >= JOIN;
/** Does every part hold on to the main building, itself or through others? */
export function joined(parts: Shape[]): boolean {
  const l = solid(parts), o = l.map((p) => outline(p)), seen = new Set(l.map((p, i) => (touchesCore(p) ? i : -1)).filter((i) => i >= 0));
  for (const i of seen) for (let j = 0; j < l.length; j++) if (!seen.has(j) && overlap(o[i], o[j]) >= JOIN) seen.add(j); return seen.size === l.length;
}
/** Is the middle of this part inside another, or the other way round? Walls may run into each other, but not swallow one another. */
export function buried(p: Shape, others: Shape[]): boolean {
  const o = outline(p), wide = outline(p, 0.3); if (Math.max(Math.abs(p.x), Math.abs(p.z)) < CORE / 2 + 0.6 || !off(o, 0, 0)) return true;
  // a tower may rise out of a hall, as long as it is the taller of the two
  return solid(others).some((q) => { const a = typeOf(p.kind), b = typeOf(q.kind); if (a !== b && heightOf(a === 'turret' ? p : q) > heightOf(a === 'turret' ? q : p) + 1) return false; return !off(outline(q, 0.3), p.x, p.z) || !off(wide, q.x, q.z); });
}
/** The nearest place where the part leans on the building without disappearing in it. */
export function cling(p: Shape, others: Shape[]): Shape {
  const l = Math.hypot(p.x, p.z) || 1, ux = p.x / l || 0, uz = p.z / l || (p.x ? 0 : 1), at = (r: number): Shape => ({ ...p, x: ux * r, z: uz * r }); let r = l;
  while (r < 60 && buried(at(r), others)) r += 0.2; const start = r; while (r > 3 && !joined([...others, at(r)])) { r -= 0.2; if (buried(at(r), others)) return at(start); } return at(r);
}
/** Half the width and half the depth of all of it. */
export function spread(parts: Shape[]): [number, number] { let x = TERRACE, z = TERRACE; for (const p of solid(parts)) for (const [u, v] of outline(p, 0.8)) { x = Math.max(x, Math.abs(u)); z = Math.max(z, Math.abs(v)); } return [x, z]; }
const known = new WeakMap<Shape[], { o: Poly; x: number; z: number; r: number }[]>();
/** Metres from a spot, seen from the keep, to the ground it covers. Asked for every soldier, so the outlines are kept as long as the list of parts is the same. */
export function offKeep(parts: Shape[], x: number, z: number): number {
  let l = known.get(parts); if (!l) { l = solid(parts).map((p) => ({ o: outline(p, 0.8), x: p.x, z: p.z, r: Math.hypot(p.w, p.d) / 2 + 1.4 })); known.set(parts, l); }
  let g = Math.hypot(Math.max(0, Math.abs(x) - TERRACE), Math.max(0, Math.abs(z) - TERRACE)); for (const p of l) if (g > 0 && Math.hypot(x - p.x, z - p.z) - p.r < g) g = Math.min(g, off(p.o, x, z)); return g;
}
/** Which part a point in the air is inside of: its number, TOP for the core, or -1. y from the ground of the keep. */
export function partHit(parts: Part[], level: number, x: number, y: number, z: number): number {
  const b = BASE[level - 1]; for (const p of parts) if (p.id !== TOP && y < b + heightOf(p) && !off(outline(p, 0.2), x, z)) return p.id;
  return Math.max(Math.abs(x), Math.abs(z)) < CORE / 2 + 0.6 && y < b + level * FLOOR + 9 ? TOP : -1;
}
