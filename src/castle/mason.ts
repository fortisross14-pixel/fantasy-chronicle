import * as THREE from 'three';
import { mulberry } from '../world/noise';
import { ARCH, type Surf } from '../world/stage';
import { Cards } from '../world/trees';

type V3 = THREE.Vector3;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** How many metres one tile of each surface covers. */
const SIZE: Record<Surf, number> = {
  ashlar: 3.3, rubble: 3.3, trim: 3.0, dark: 3.4, marble: 4.2, slate: 3.1, clay: 3.0, thatch: 3.6, planks: 2.5, timber: 1.7, plaster: 4.5, iron: 2, gilt: 1.6, cloth: 3, glass: 1.5, cobble: 4, rock: 5.5,
};

const BASE: Partial<Record<Surf, string>> = { marble: '#c3bfb5', timber: '#ffffff' };

/** The look a player picks for a whole castle. */
export interface Style { stone: Surf; stoneTint: string; trimTint: string; roof: Surf; roofTint: string; cloth: string; accent: string }
export const DEFAULT_STYLE: Style = { stone: 'ashlar', stoneTint: '#ebe9e6', trimTint: '#dedad0', roof: 'slate', roofTint: '#b3c4de', cloth: '#1f4f9c', accent: '#e3b04b' };

export interface Opt {
  tint?: string; shade?: number; sway?: number; seed?: number; scale?: number;
  /** turn the surface a quarter: planks and beams that lie flat */
  lie?: boolean;
}
export interface BoxOpt extends Opt { taper?: [number, number]; skip?: string; top?: Surf }
export interface Flame { x: number; y: number; z: number; s: number; kind: 'fire' | 'arcane' | 'frost' }
export interface Built { geo: THREE.BufferGeometry; green: THREE.BufferGeometry | null; flames: Flame[]; smokes: [number, number, number][]; height: number; tris: number }

const cache = new Map<string, [number, number, number]>();
const rgb = (s: string) => { let c = cache.get(s); if (!c) { const k = new THREE.Color(s); c = [k.r, k.g, k.b]; cache.set(s, c); } return c; };

/** Lays stone, timber and tile. Everything in the castle is built from these few moves. */
export class Mason {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private mat: number[] = []; private col: number[] = []; private idx: number[] = [];
  readonly green = new Cards();
  readonly flames: Flame[] = [];
  readonly smokes: [number, number, number][] = [];
  /** Moving parts with their own pivot: engines, sails, floating crystals, the portcullis. */
  readonly parts: { name: string; x: number; y: number; z: number; ry: number; m: Mason }[] = [];
  private brk: number[] = [];
  /** Pieces laid while this is above 0 fall off once damage passes it. */
  breaks = 0;
  private M = new THREE.Matrix4();
  private N = new THREE.Matrix3();
  readonly rnd: () => number;
  top = 0;
  constructor(readonly style: Style = DEFAULT_STYLE, seed = 1) { this.rnd = mulberry(seed); }

  get stone(): Surf { return this.style.stone; }
  get roofS(): Surf { return this.style.roof; }
  /** Options for the castle's own stone. */
  st(o: Opt = {}): Opt { return { tint: this.style.stoneTint, ...o }; }
  tr(o: Opt = {}): Opt { return { tint: this.style.trimTint, ...o }; }
  rf(o: Opt = {}): Opt { return { tint: this.style.roofTint, ...o }; }

  /** Work in a moved and turned frame. */
  at(x: number, y: number, z: number, ry: number, fn: () => void, s = 1) {
    const old = this.M.clone();
    this.M.multiply(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(s, s, s)));
    this.N.setFromMatrix4(this.M).invert().transpose();
    fn();
    this.M.copy(old);
    this.N.setFromMatrix4(this.M).invert().transpose();
  }
  tilt(axis: 'x' | 'z', a: number, fn: () => void) {
    const old = this.M.clone();
    this.M.multiply(axis === 'x' ? new THREE.Matrix4().makeRotationX(a) : new THREE.Matrix4().makeRotationZ(a));
    this.N.setFromMatrix4(this.M).invert().transpose();
    fn();
    this.M.copy(old); this.N.setFromMatrix4(this.M).invert().transpose();
  }
  private p = V(0, 0, 0);
  vert(p: V3, n: V3, u: number, v: number, s: Surf, o: Opt): number {
    const q = this.p.copy(p).applyMatrix4(this.M);
    this.pos.push(q.x, q.y, q.z);
    if (q.y > this.top) this.top = q.y;
    q.copy(n).applyMatrix3(this.N).normalize();
    this.nor.push(q.x, q.y, q.z);
    this.uv.push(u, v);
    this.mat.push(ARCH.indexOf(s), o.seed ?? 0, o.shade ?? 1, o.sway ?? 0);
    this.col.push(...rgb(o.tint ?? BASE[s] ?? '#ffffff'));
    this.brk.push(this.breaks);
    return this.pos.length / 3 - 1;
  }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }

  /** Flat panel, corners counter-clockwise seen from outside. The surface keeps its real size whatever the shape. */
  face(pts: V3[], s: Surf, o: Opt = {}) {
    const a = pts[0], n = V(0, 0, 0).crossVectors(pts[1].clone().sub(a), pts[pts.length - 1].clone().sub(a));
    if (n.lengthSq() < 1e-10 && pts.length > 3) n.crossVectors(pts[2].clone().sub(pts[1]), pts[3].clone().sub(pts[1]));
    n.normalize();
    const u = V(0, 0, 0), v = V(0, 0, 0);
    if (Math.abs(n.y) > 0.96) { u.set(1, 0, 0); v.set(0, 0, -Math.sign(n.y)); u.addScaledVector(n, -u.dot(n)).normalize(); v.crossVectors(n, u); }
    else { u.crossVectors(V(0, 1, 0), n).normalize(); v.crossVectors(n, u); }
    const k = 1 / (o.scale ?? SIZE[s]);
    const id = pts.map((p) => { const x = p.dot(u) * k, y = p.dot(v) * k; return this.vert(p, n, o.lie ? y : x, o.lie ? x : y, s, o); });
    for (let i = 1; i < id.length - 1; i++) this.tri(id[0], id[i], id[i + 1]);
  }
  /** Block standing on y. `taper` narrows the top on each side. skip: b(ottom) t(op) f(ront +z) k(back) l r */
  box(x: number, y: number, z: number, w: number, h: number, d: number, s: Surf, o: BoxOpt = {}) {
    const [tx, tz] = o.taper ?? [0, 0], X = w / 2, Z = d / 2, sk = o.skip ?? 'b';
    const a = [V(x - X, y, z + Z), V(x + X, y, z + Z), V(x + X, y, z - Z), V(x - X, y, z - Z)];
    const b = [V(x - X + tx, y + h, z + Z - tz), V(x + X - tx, y + h, z + Z - tz), V(x + X - tx, y + h, z - Z + tz), V(x - X + tx, y + h, z - Z + tz)];
    if (!sk.includes('f')) this.face([a[0], a[1], b[1], b[0]], s, o);
    if (!sk.includes('r')) this.face([a[1], a[2], b[2], b[1]], s, o);
    if (!sk.includes('k')) this.face([a[2], a[3], b[3], b[2]], s, o);
    if (!sk.includes('l')) this.face([a[3], a[0], b[0], b[3]], s, o);
    if (!sk.includes('t')) this.face(b, o.top ?? s, o);
    if (!sk.includes('b')) this.face([a[3], a[2], a[1], a[0]], s, { ...o, shade: 0.55 });
  }
  /** Beam from a to b with a square section. */
  beam(ax: number, ay: number, az: number, bx: number, by: number, bz: number, t: number, s: Surf = 'timber', o: Opt = {}) {
    const a = V(ax, ay, az), b = V(bx, by, bz), d = b.clone().sub(a).normalize(), up = Math.abs(d.y) > 0.9 ? V(0, 0, 1) : V(0, 1, 0);
    const r = V(0, 0, 0).crossVectors(d, up).normalize().multiplyScalar(t / 2), q = V(0, 0, 0).crossVectors(r, d).normalize().multiplyScalar(t / 2);
    const A = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => a.clone().addScaledVector(r, i).addScaledVector(q, j)), B = A.map((p) => p.clone().sub(a).add(b));
    const L = a.distanceTo(b) / SIZE[s];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, n = V(0, 0, 0).crossVectors(B[i].clone().sub(A[i]), A[j].clone().sub(A[i])).normalize(), e = { seed: 0, ...o }, w = t / SIZE[s];
      const k = [this.vert(A[j], n, 0, 0, s, e), this.vert(A[i], n, w, 0, s, e), this.vert(B[i], n, w, L, s, e), this.vert(B[j], n, 0, L, s, e)];
      this.tri(k[0], k[1], k[2]); this.tri(k[0], k[2], k[3]);
    }
    const n1 = d.clone().negate();
    const e1 = A.map((p, i) => this.vert(p, n1, [1, 0, 0, 1][i] * 0.1, [1, 1, 0, 0][i] * 0.1, s, o)), e2 = B.map((p, i) => this.vert(p, d, [1, 0, 0, 1][i] * 0.1, [1, 1, 0, 0][i] * 0.1, s, o));
    this.tri(e1[0], e1[1], e1[2]); this.tri(e1[0], e1[2], e1[3]); this.tri(e2[0], e2[2], e2[1]); this.tri(e2[0], e2[3], e2[2]);
  }
  /** Turned shape: rings of [radius, height] from bottom to top. */
  lathe(x: number, z: number, prof: [number, number][], sides: number, s: Surf, o: Opt & { smooth?: boolean; arc?: [number, number]; flat?: boolean; turn?: number } = {}) {
    const k = 1 / (o.scale ?? SIZE[s]), [a0, a1] = o.arc ?? [0, Math.PI * 2], tn = o.turn ?? 0;
    const R = Math.max(...prof.map((p) => p[0])), reps = Math.max(1, Math.round((a1 - a0) * R * 0.82 * k));
    let v = prof[0][1] * k;
    const norm = (i: number) => { const a = prof[i], b = prof[i + 1]; const dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l] as const; };
    for (let i = 0; i < prof.length - 1; i++) {
      const [r0, y0] = prof[i], [r1, y1] = prof[i + 1], L = Math.hypot(r1 - r0, y1 - y0);
      if (L < 1e-5) continue;
      let na = norm(i), nb = na;
      if (o.smooth) {
        if (i > 0) { const p = norm(i - 1); na = [(na[0] + p[0]) / 2, (na[1] + p[1]) / 2]; }
        if (i < prof.length - 2) { const p = norm(i + 1); nb = [(nb[0] + p[0]) / 2, (nb[1] + p[1]) / 2]; }
      }
      const lie = Math.abs(y1 - y0) < 1e-4;
      const ring: [number, number][] = [];
      for (let j = 0; j <= sides; j++) {
        const f = j / sides, a = a0 + (a1 - a0) * f + tn, c = Math.cos(a), q = Math.sin(a);
        const mk = (r: number, y: number, n: readonly [number, number], vv: number, am: number) => {
          const cc = Math.cos(am), qq = Math.sin(am);
          return this.vert(V(x + c * r, y, z - q * r), V(cc * n[0], n[1], -qq * n[0]), lie ? c * r * k : f * reps, lie ? q * r * k : vv, s, o);
        };
        if (o.flat) {
          if (j === sides) break;
          const am = a0 + (a1 - a0) * ((j + 0.5) / sides) + tn, a2 = a0 + (a1 - a0) * ((j + 1) / sides) + tn, c2 = Math.cos(a2), q2 = Math.sin(a2), w0 = 2 * r0 * Math.sin((a1 - a0) / sides / 2) * k, w1 = 2 * r1 * Math.sin((a1 - a0) / sides / 2) * k, cm = Math.cos(am), qm = Math.sin(am);
          const n = V(cm * na[0], na[1], -qm * na[0]);
          const e = [this.vert(V(x + c * r0, y0, z - q * r0), n, -w0 / 2, v, s, o), this.vert(V(x + c2 * r0, y0, z - q2 * r0), n, w0 / 2, v, s, o), this.vert(V(x + c2 * r1, y1, z - q2 * r1), n, w1 / 2, v + L * k, s, o), this.vert(V(x + c * r1, y1, z - q * r1), n, -w1 / 2, v + L * k, s, o)];
          this.tri(e[0], e[1], e[2]); if (r1 > 1e-4) this.tri(e[0], e[2], e[3]);
        } else ring.push([mk(r0, y0, na, v, a), mk(r1, y1, nb, v + L * k, a)]);
      }
      if (!o.flat) for (let j = 0; j < sides; j++) { const [a, b] = ring[j], [c, d] = ring[j + 1]; if (r0 > 1e-4) this.tri(a, c, d); if (r1 > 1e-4) this.tri(a, d, b); }
      v += L * k;
    }
  }
  drum(x: number, y: number, z: number, r0: number, r1: number, h: number, sides: number, s: Surf, o: Opt & { cap?: Surf } = {}) {
    this.lathe(x, z, [[r0, y], [r1, y + h]], sides, s, o);
    if (o.cap) this.lathe(x, z, [[r1, y + h], [0, y + h]], sides, o.cap, { ...o, tint: undefined });
  }
  /** A moulded band around a drum. */
  band(x: number, y: number, z: number, r: number, out = 0.16, h = 0.28, sides = 24, s: Surf = 'trim') {
    this.lathe(x, z, [[r, y], [r + out, y + h * 0.35], [r + out, y + h * 0.75], [r, y + h]], sides, s, this.tr());
  }

  /** Something that moves by itself. It is laid around its own pivot. */
  part(name: string, x: number, y: number, z: number, fn: (m: Mason) => void, ry = 0) {
    const m = new Mason(this.style, Math.floor(this.rnd() * 1e6)); fn(m);
    const p = V(x, y, z).applyMatrix4(this.M), e = this.M.elements;
    this.parts.push({ name, x: p.x, y: p.y, z: p.z, ry: ry + Math.atan2(e[8], e[10]), m });
  }
  /** Lay something that breaks off when badly hurt. */
  loose(at: number, fn: () => void) { const o = this.breaks; this.breaks = at; fn(); this.breaks = o; }

  // ---------------------------------------------------------------- battlements

  merlon(x: number, y: number, z: number, w: number, h: number, d: number, ry = 0) {
    this.loose(0.3 + this.rnd() * 0.65, () => this.at(x, y, z, ry, () => {
      this.box(0, 0, 0, w, h * 0.82, d, this.stone, this.st({ skip: 'bt' } as Opt));
      const W = w / 2 + 0.07, D = d / 2 + 0.07, y0 = h * 0.82, y1 = y0 + 0.1, y2 = h + 0.12, o = this.tr();
      this.box(0, y0, 0, W * 2, 0.1, D * 2, 'trim', { ...o, skip: 't' });
      this.face([V(-W, y1, D), V(W, y1, D), V(W, y2, 0), V(-W, y2, 0)], 'trim', o);
      this.face([V(W, y1, -D), V(-W, y1, -D), V(-W, y2, 0), V(W, y2, 0)], 'trim', o);
      this.face([V(W, y1, D), V(W, y1, -D), V(W, y2, 0)], 'trim', o);
      this.face([V(-W, y1, -D), V(-W, y1, D), V(-W, y2, 0)], 'trim', o);
    }));
  }
  /** Parapet around a tower top, with teeth. */
  crown(x: number, y: number, z: number, r: number, o: { h?: number; teeth?: number; skip?: (a: number) => boolean; machic?: boolean } = {}) {
    const h = o.h ?? 1.0, out = o.machic ? 0.62 : 0.24, R = r + out, n = o.teeth ?? Math.max(6, Math.round((R * 6.283) / 1.75)), y0 = y;
    if (o.machic) {
      const c = Math.max(10, Math.round((r * 6.283) / 0.95));
      for (let i = 0; i < c; i++) {
        const a = (i / c) * 6.283;
        this.at(x + Math.cos(a) * r, y0 - 1.25, z + Math.sin(a) * r, -a + Math.PI / 2, () => {
          this.box(0, 0, 0.10, 0.32, 0.42, 0.30, 'trim', this.tr()); this.box(0, 0.42, 0.22, 0.34, 0.42, 0.55, 'trim', this.tr()); this.box(0, 0.84, 0.32, 0.36, 0.42, 0.74, 'trim', this.tr());
        });
      }
      this.lathe(x, z, [[r - 0.05, y0 - 0.02], [R, y0 - 0.02]], 28, 'trim', this.tr({ shade: 0.45 }));
    } else this.lathe(x, z, [[r, y0 - 0.5], [R, y0]], 28, 'trim', this.tr());
    this.lathe(x, z, [[R, y0], [R, y0 + 0.95]], 28, this.stone, this.st());
    this.lathe(x, z, [[R, y0 + 0.95], [R - 0.5, y0 + 0.95]], 28, 'trim', this.tr());
    this.lathe(x, z, [[R - 0.5, y0 + 0.95], [R - 0.5, y0 + 0.1]], 28, this.stone, this.st({ shade: 0.85 }));
    this.lathe(x, z, [[R - 0.5, y0 + 0.1], [0, y0 + 0.1]], 28, 'cobble', {});
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * 6.283;
      if (o.skip?.(a)) continue;
      this.merlon(x + Math.cos(a) * (R - 0.25), y0 + 0.95, z + Math.sin(a) * (R - 0.25), ((R * 6.283) / n) * 0.55, h, 0.5, -a + Math.PI / 2);
    }
  }
  /** Straight parapet with teeth, from (x0) to (x1) at depth z, facing +z. y may slope. */
  parapet(x0: number, y0: number, x1: number, y1: number, z: number, o: { h?: number; thick?: number; low?: number; corbel?: boolean; gapW?: number } = {}) {
    const L = x1 - x0, low = o.low ?? 0.9, th = o.thick ?? 0.48, n = Math.max(1, Math.round(L / (o.gapW ?? 1.8))), slope = (y1 - y0) / L, y = (x: number) => y0 + (x - x0) * slope;
    const f = (a: V3[], s: Surf, q: Opt = {}) => this.face(a, s, q);
    f([V(x0, y0, z), V(x1, y1, z), V(x1, y1 + low, z), V(x0, y0 + low, z)], this.stone, this.st());
    f([V(x1, y1, z - th), V(x0, y0, z - th), V(x0, y0 + low, z - th), V(x1, y1 + low, z - th)], this.stone, this.st({ shade: 0.9 }));
    f([V(x0, y0 + low, z), V(x1, y1 + low, z), V(x1, y1 + low, z - th), V(x0, y0 + low, z - th)], 'trim', this.tr());
    f([V(x0, y0, z - th), V(x1, y1, z - th), V(x1, y1, z), V(x0, y0, z)].reverse(), 'trim', this.tr({ shade: 0.5 }));
    f([V(x1, y1, z), V(x1, y1, z - th), V(x1, y1 + low, z - th), V(x1, y1 + low, z)], this.stone, this.st());
    f([V(x0, y0, z - th), V(x0, y0, z), V(x0, y0 + low, z), V(x0, y0 + low, z - th)], this.stone, this.st());
    for (let i = 0; i < n; i++) { const x = x0 + ((i + 0.5) / n) * L; this.merlon(x, y(x) + low - Math.abs(slope) * 0.5, z - th / 2, (L / n) * 0.56, (o.h ?? 1) + Math.abs(slope) * 0.5, th); }
    if (o.corbel) {
      const c = Math.max(2, Math.round(L / 1.0));
      for (let i = 0; i < c; i++) { const x = x0 + ((i + 0.5) / c) * L, yy = y(x); this.box(x, yy - 1.0, z - 0.50, 0.32, 0.36, 0.34, 'trim', this.tr()); this.box(x, yy - 0.64, z - 0.40, 0.34, 0.34, 0.54, 'trim', this.tr()); this.box(x, yy - 0.30, z - 0.30, 0.36, 0.30, 0.74, 'trim', this.tr()); }
    }
  }

  // ---------------------------------------------------------------- roofs

  /** Pointed round roof with a flared skirt. */
  spire(x: number, y: number, z: number, r: number, h: number, o: { flag?: boolean; sides?: number; over?: number; dormers?: number; ball?: boolean } = {}) {
    const R = r + (o.over ?? 0.55), n = o.sides ?? 20;
    this.lathe(x, z, [[r * 0.9, y + 0.02], [R, y - 0.18]], n, 'planks', { shade: 0.5 });
    this.lathe(x, z, [[R, y - 0.18], [R + 0.03, y - 0.04]], n, 'timber', {});
    this.lathe(x, z, [[R + 0.03, y - 0.04], [R * 0.82, y + h * 0.10], [R * 0.60, y + h * 0.32], [R * 0.34, y + h * 0.62], [0.07, y + h]], n, this.roofS, this.rf({ smooth: true } as Opt));
    this.finial(x, y + h - 0.12, z, 0.7 + r * 0.12, o.flag);
    const d = o.dormers ?? 0;
    for (let i = 0; i < d; i++) { const a = (i / d) * 6.283 + 0.6, rr = R * 0.66; this.at(x + Math.cos(a) * rr, y + h * 0.14, z + Math.sin(a) * rr, -a + Math.PI / 2, () => this.dormer(0.8, 0.95, R * 0.42)); }
  }
  dormer(w: number, h: number, d: number) {
    this.box(0, 0, -d / 2 + 0.1, w, h, d, 'plaster', {});
    this.window(0, h * 0.2, 0.1, 0, w * 0.55, h * 0.62, 'plain');
    this.gable(0, h, -d / 2 + 0.1, w, d, w * 0.62, { over: 0.16 });
  }
  finial(x: number, y: number, z: number, s: number, flag = false) {
    this.lathe(x, z, [[0.09 * s, y], [0.20 * s, y + 0.12 * s], [0.07 * s, y + 0.3 * s], [0.21 * s, y + 0.55 * s], [0.18 * s, y + 0.68 * s], [0.045 * s, y + 0.85 * s], [0.012, y + 1.9 * s]], 8, 'gilt', { tint: this.style.accent === '#e3b04b' ? undefined : this.style.accent, smooth: true });
    if (flag) this.flag(x, y + 1.0 * s, z, 1.9 * s + 0.6);
  }
  /** Pole with a waving pennant. */
  flag(x: number, y: number, z: number, h: number, w = 1.9) {
    this.beam(x, y, z, x, y + h, z, 0.075, 'timber');
    this.cloth(V(x, y + h - 0.95, z), V(1, 0, 0), V(0, 1, 0), w, 0.85, 8, this.style.cloth, true);
  }
  /** Cloth strip starting at o, running along u; loose = flies like a flag, otherwise hangs from its top. */
  cloth(o: V3, u: V3, v: V3, w: number, h: number, seg: number, tint: string, loose: boolean, tail = 0.45) {
    const n = V(0, 0, 0).crossVectors(u, v).normalize(), rows = loose ? 1 : seg, cols = loose ? seg : 2;
    for (const side of [1, -1]) {
      const id: number[][] = [];
      for (let j = 0; j <= rows; j++) {
        id.push([]);
        for (let i = 0; i <= cols; i++) {
          const a = i / cols, b = j / rows;
          let bb = b;
          if (loose) bb = 0.5 + (b - 0.5) * (1 - a * tail * 1.9);
          const cut = !loose && j === 0 ? (a === 0.5 ? h * 0.13 : 0) : 0;
          const p = o.clone().addScaledVector(u, a * w).addScaledVector(v, bb * h + cut);
          id[j].push(this.vert(p, n.clone().multiplyScalar(side), a * w * 0.3, b * h * 0.3, 'cloth', { tint, sway: loose ? a : (1 - b) * 0.35, seed: a }));
        }
      }
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const a = id[j][i], b = id[j][i + 1], c = id[j + 1][i + 1], d = id[j + 1][i];
        if (side > 0) { this.tri(a, b, c); this.tri(a, c, d); } else { this.tri(a, c, b); this.tri(a, d, c); }
      }
    }
  }
  /** Long banner hanging on a wall, facing +z, with a gold emblem. */
  banner(x: number, y: number, z: number, w: number, h: number, ry = 0) {
    this.at(x, y, z, ry, () => {
      this.beam(-w * 0.62, 0, 0.14, w * 0.62, 0, 0.14, 0.09, 'gilt');
      this.cloth(V(-w / 2, -h, 0.16), V(1, 0, 0), V(0, 1, 0), w, h, 6, this.style.cloth, false);
      const c = V(0, -Math.min(h * 0.40, w * 1.1), 0.20), s = w * 0.30;
      // a small shield in gold, moving with the cloth
      const pts = [V(c.x - s, c.y + s * 0.2, c.z), V(c.x - s * 0.62, c.y - s * 0.7, c.z), V(c.x, c.y - s * 1.2, c.z), V(c.x + s * 0.62, c.y - s * 0.7, c.z), V(c.x + s, c.y + s * 0.2, c.z), V(c.x + s, c.y + s, c.z), V(c.x - s, c.y + s, c.z)];
      const id = pts.map((p) => this.vert(p, V(0, 0, 1), p.x, p.y, 'gilt', { sway: (-p.y / h) * 0.35 + 0.001, seed: (p.x + w / 2) / w }));
      for (let i = 1; i < id.length - 1; i++) this.tri(id[0], id[i], id[i + 1]);
    });
  }
  /** Pitched roof, ridge along z. Walls below are yours; the triangles at each end are filled. */
  gable(x: number, y: number, z: number, w: number, d: number, h: number, o: { over?: number; end?: Surf; endTint?: string; roof?: Surf; tint?: string; timber?: boolean; ends?: 'both' | 'front' | 'none'; sag?: number } = {}) {
    const ov = o.over ?? 0.45, X = w / 2, Z = d / 2, L = Math.hypot(X, h), ex = X + (ov * X) / L, ey = y - (ov * h) / L, zz = Z + ov * 0.8, t = 0.16, rs = o.roof ?? this.roofS, ro: Opt = o.roof ? { tint: o.tint } : this.rf();
    const sag = o.sag ?? 0, ym = y + h - sag;
    for (const s of [1, -1]) {
      const A = V(x + s * ex, ey, z + zz), B = V(x + s * ex, ey, z - zz), C = V(x, y + h, z - zz), D = V(x, y + h, z + zz), M = V(x, ym, z), E = V(x + s * ex, ey - sag * 0.4, z);
      const up = V(s * h, X, 0).normalize().multiplyScalar(t);
      const top = [A, B, C, D, M, E].map((p) => p.clone().add(up));
      if (sag) {
        const f = (q: V3[]) => this.face(s > 0 ? q : [...q].reverse(), rs, ro);
        f([top[0], top[5], top[4], top[3]]); f([top[5], top[1], top[2], top[4]]);
      } else this.face(s > 0 ? [top[0], top[1], top[2], top[3]] : [top[1], top[0], top[3], top[2]], rs, ro);
      this.face(s > 0 ? [B, A, D, C] : [A, B, C, D], 'planks', { shade: 0.45 });
      this.face(s > 0 ? [B, top[1], top[0], A] : [A, top[0], top[1], B], 'timber', { lie: true });
      this.face(s > 0 ? [A, top[0], top[3], D] : [D, top[3], top[0], A], 'timber', { lie: true });
      this.face(s > 0 ? [C, top[2], top[1], B] : [B, top[1], top[2], C], 'timber', { lie: true });
    }
    // ridge
    this.beam(x, y + h + t * 1.05, z + zz, x, y + h + t * 1.05, z - zz, 0.2, rs === 'thatch' ? 'thatch' : 'trim', { shade: 0.9 });
    const es = o.end ?? 'plaster', e: Opt = { tint: o.endTint };
    if (o.ends !== 'none') {
      this.face([V(x - X, y, z + Z), V(x + X, y, z + Z), V(x, y + h, z + Z)], es, e);
      if (o.ends !== 'front') this.face([V(x + X, y, z - Z), V(x - X, y, z - Z), V(x, y + h, z - Z)], es, e);
      if (o.timber) for (const s of [1, -1]) { this.beam(x - X, y + 0.06, z + s * (Z + 0.03), x + X, y + 0.06, z + s * (Z + 0.03), 0.2); this.beam(x, y, z + s * (Z + 0.03), x, y + h * 0.92, z + s * (Z + 0.03), 0.18); this.beam(x - X * 0.55, y, z + s * (Z + 0.03), x, y + h * 0.55, z + s * (Z + 0.03), 0.14); this.beam(x + X * 0.55, y, z + s * (Z + 0.03), x, y + h * 0.55, z + s * (Z + 0.03), 0.14); }
    }
  }
  /** Four-sided roof coming to a point or a short ridge. */
  hip(x: number, y: number, z: number, w: number, d: number, h: number, o: { over?: number; ridge?: number; roof?: Surf; tint?: string; flare?: number } = {}) {
    const ov = o.over ?? 0.5, X = w / 2 + ov, Z = d / 2 + ov, r = (o.ridge ?? 0) / 2, rs = o.roof ?? this.roofS, ro: Opt = o.roof ? { tint: o.tint } : this.rf(), fl = o.flare ?? 0.12;
    const y0 = y - ov * 0.45, ym = y + h * fl, k = 0.80, a = [V(x - X, y0, z + Z), V(x + X, y0, z + Z), V(x + X, y0, z - Z), V(x - X, y0, z - Z)], m = [V(x - X * k, ym, z + Z * k), V(x + X * k, ym, z + Z * k), V(x + X * k, ym, z - Z * k), V(x - X * k, ym, z - Z * k)];
    const along = d >= w, p = along ? [V(x, y + h, z + r), V(x, y + h, z - r)] : [V(x + r, y + h, z), V(x - r, y + h, z)];
    this.face([a[3], a[2], a[1], a[0]], 'planks', { shade: 0.45 });
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.face([a[i], a[j], m[j], m[i]], rs, ro); }
    const F = (q: V3[]) => this.face(q, rs, ro);
    if (r === 0) for (let i = 0; i < 4; i++) F([m[i], m[(i + 1) % 4], p[0]]);
    else if (along) { F([m[0], m[1], p[0]]); F([m[1], m[2], p[1], p[0]]); F([m[2], m[3], p[1]]); F([m[3], m[0], p[0], p[1]]); }
    else { F([m[0], m[1], p[0], p[1]]); F([m[1], m[2], p[0]]); F([m[2], m[3], p[1], p[0]]); F([m[3], m[0], p[1]]); }
    if (r) this.beam(p[0].x, p[0].y, p[0].z, p[1].x, p[1].y, p[1].z, 0.2, 'trim');
  }
  dome(x: number, y: number, z: number, r: number, h: number, s: Surf, o: Opt = {}, sides = 24) {
    const p: [number, number][] = [];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI * 0.5; p.push([Math.cos(a) * r, y + Math.sin(a) * h]); }
    this.lathe(x, z, p, sides, s, { ...o, smooth: true });
  }

  // ---------------------------------------------------------------- openings

  /** Window set on a wall that faces +z after turning by ry. */
  window(x: number, y: number, z: number, ry: number, w: number, h: number, kind: 'slit' | 'plain' | 'arch' | 'gothic' | 'rose' | 'shutter' = 'arch') {
    this.at(x, y, z, ry, () => {
      const seed = 0.02 + this.rnd() * 0.95, g: Opt = { seed }, W = w / 2;
      if (kind === 'slit') { this.box(0, 0, 0.02, w, h, 0.06, 'iron', { tint: '#0c0c0e', skip: 'b' }); this.box(0, -0.12, 0.05, w + 0.34, 0.12, 0.14, 'trim', this.tr()); this.box(0, h, 0.05, w + 0.34, 0.16, 0.14, 'trim', this.tr()); return; }
      if (kind === 'rose') {
        const n = 20, c: V3[] = [];
        for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; c.push(V(Math.cos(a) * W, Math.sin(a) * W, 0.05)); }
        this.face(c, 'glass', { seed, tint: '#ffd9a8' });
        for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, b = ((i + 1) / n) * 6.283; this.beam(Math.cos(a) * W, Math.sin(a) * W, 0.08, Math.cos(b) * W, Math.sin(b) * W, 0.08, w * 0.09, 'trim', this.tr()); if (i % 2 === 0) this.beam(0, 0, 0.09, Math.cos(a) * W, Math.sin(a) * W, 0.09, w * 0.035, 'trim', this.tr()); }
        this.beam(-0.001, 0, 0.05, 0.001, 0, 0.16, w * 0.16, 'trim', this.tr());
        return;
      }
      const rise = kind === 'gothic' ? w * 0.95 : kind === 'arch' ? W : 0, s = h - rise, seg = kind === 'gothic' ? 5 : 6;
      const L: V3[] = [];
      if (rise) for (let i = 0; i <= seg; i++) {
        if (kind === 'arch') { const a = Math.PI - (i / seg) * Math.PI; L.push(V(Math.cos(a) * W, s + Math.sin(a) * W, 0)); }
        else { const f = i / seg; L.push(f <= 0.5 ? V(-W + W * (f * 2) ** 1.35, s + rise * Math.sin(f * Math.PI) ** 0.9, 0) : V(W - W * ((1 - f) * 2) ** 1.35, s + rise * Math.sin(f * Math.PI) ** 0.9, 0)); }
      } else L.push(V(-W, s, 0), V(W, s, 0));
      const off = (p: V3, dz: number) => V(p.x, p.y, dz);
      this.face([V(-W, 0, 0.04), V(W, 0, 0.04), ...[...L].reverse().map((p) => off(p, 0.04))], 'glass', g);
      const t = Math.min(0.2, 0.09 + w * 0.08), fr: Surf = kind === 'shutter' || kind === 'plain' ? 'timber' : 'trim', fo = fr === 'trim' ? this.tr() : {};
      this.beam(-W, 0, 0.07, -W, s, 0.07, t, fr, fo); this.beam(W, 0, 0.07, W, s, 0.07, t, fr, fo);
      for (let i = 0; i < L.length - 1; i++) this.beam(L[i].x, L[i].y, 0.07, L[i + 1].x, L[i + 1].y, 0.07, t, fr, fo);
      this.box(0, -0.14, 0.1, w + 0.42, 0.14, 0.26, fr, fo);
      if (w > 0.75) { this.beam(0, 0, 0.07, 0, kind === 'gothic' ? s + rise * 0.8 : h - 0.05, 0.07, 0.07, fr, fo); this.beam(-W, s * 0.55, 0.07, W, s * 0.55, 0.07, 0.06, fr, fo); }
      if (kind === 'shutter') for (const q of [-1, 1]) this.box(q * (W + w * 0.27), 0, 0.09, w * 0.48, h, 0.06, 'planks', { tint: '#9db0a0' });
    });
  }
  /** Row of windows across a wall. */
  windows(x0: number, x1: number, y: number, z: number, n: number, w: number, h: number, kind: Parameters<Mason['window']>[6] = 'arch') { for (let i = 0; i < n; i++) this.window(x0 + ((i + 0.5) / n) * (x1 - x0), y, z, 0, w, h, kind); }

  door(x: number, y: number, z: number, ry: number, w: number, h: number, steps = 0) {
    this.at(x, y, z, ry, () => {
      const W = w / 2, s = h - W, n = 7;
      const arc: V3[] = [];
      for (let i = 0; i <= n; i++) { const a = Math.PI - (i / n) * Math.PI; arc.push(V(Math.cos(a) * W, s + Math.sin(a) * W, 0.05)); }
      this.face([V(-W, 0, 0.05), V(W, 0, 0.05), ...[...arc].reverse()], 'planks', { tint: '#b58a62' });
      this.beam(0, 0, 0.07, 0, h - 0.1, 0.07, 0.04, 'iron');
      for (const f of [0.25, 0.68]) this.box(0, s * f, 0.07, w * 0.96, 0.09, 0.05, 'iron');
      const t = 0.22;
      for (const q of [-1, 1]) for (let i = 0; i < 4; i++) this.box(q * (W + t * 0.4), (i * s) / 4, 0.06, t + (i % 2 ? 0.10 : 0), s / 4 - 0.02, 0.22, 'trim', this.tr());
      for (let i = 0; i < n; i++) this.beam(arc[i].x * 1.1, s + (arc[i].y - s) * 1.1, 0.1, arc[i + 1].x * 1.1, s + (arc[i + 1].y - s) * 1.1, 0.1, t, 'trim', this.tr());
      for (let i = 0; i < steps; i++) this.box(0, -0.2 * (i + 1), 0.25 + i * 0.32, w + 0.8 + i * 0.3, 0.2, 0.5 + i * 0.05, 'trim', this.tr());
    });
  }
  /** Wall panel (facing +z) with an arched way through it. Returns nothing; depth goes back to -d. */
  gateway(w: number, h: number, ow: number, oh: number, d: number, s: Surf, o: Opt = {}) {
    const W = w / 2, A = ow / 2, sp = oh - A * 0.9, n = 10, arc: [number, number][] = [];
    for (let i = 0; i <= n; i++) { const a = Math.PI - (i / n) * Math.PI; arc.push([Math.cos(a) * A, sp + Math.sin(a) * A * 0.9]); }
    for (const [z, f] of [[0, 1], [-d, -1]] as const) {
      const q = (p: [number, number][]) => { const v = p.map(([x, y]) => V(x, y, z)); this.face(f > 0 ? v : v.reverse(), s, o); };
      q([[-W, 0], [-A, 0], [-A, h], [-W, h]]); q([[A, 0], [W, 0], [W, h], [A, h]]);
      q([[-A, sp], [arc[0][0], arc[0][1]], [arc[0][0], h], [-A, h]]);
      for (let i = 0; i < n; i++) q([arc[i], arc[i + 1], [arc[i + 1][0], h], [arc[i][0], h]]);
      for (let i = 0; i < n; i++) { const k = 1.09; this.beam(arc[i][0] * k, sp + (arc[i][1] - sp) * k, z + f * 0.05, arc[i + 1][0] * k, sp + (arc[i + 1][1] - sp) * k, z + f * 0.05, 0.4, 'trim', this.tr()); }
      for (const e of [-1, 1]) for (let i = 0; i < 5; i++) this.box(e * (A + 0.16), (i * sp) / 5, z + f * 0.05, 0.4 + (i % 2) * 0.16, sp / 5 - 0.03, 0.3, 'trim', this.tr());
    }
    this.face([V(-A, 0, 0), V(-A, 0, -d), V(-A, sp, -d), V(-A, sp, 0)], s, { ...o, shade: 0.6 });
    this.face([V(A, 0, -d), V(A, 0, 0), V(A, sp, 0), V(A, sp, -d)], s, { ...o, shade: 0.6 });
    for (let i = 0; i < n; i++) this.face([V(arc[i][0], arc[i][1], 0), V(arc[i][0], arc[i][1], -d), V(arc[i + 1][0], arc[i + 1][1], -d), V(arc[i + 1][0], arc[i + 1][1], 0)], s, { ...o, shade: 0.45 });
  }
  portcullis(x: number, y: number, z: number, w: number, h: number) {
    const n = Math.round(w / 0.55), m = Math.round(h / 0.6);
    for (let i = 0; i <= n; i++) this.beam(x - w / 2 + (i / n) * w, y, z, x - w / 2 + (i / n) * w, y + h, z, 0.1, 'iron');
    for (let i = 1; i <= m; i++) this.beam(x - w / 2, y + (i / m) * h, z, x + w / 2, y + (i / m) * h, z, 0.09, 'iron');
  }

  // ---------------------------------------------------------------- details

  torch(x: number, y: number, z: number, ry = 0, s = 1) {
    this.at(x, y, z, ry, () => {
      this.beam(0, -0.1, 0, 0, 0.25, 0.34, 0.08, 'iron'); this.beam(0, 0.12, 0.34, 0, 0.5, 0.36, 0.1, 'timber');
      this.box(0, 0.44, 0.36, 0.22, 0.14, 0.22, 'iron');
      this.flame(0, 0.62, 0.36, 0.42 * s);
    });
  }
  flame(x: number, y: number, z: number, s: number, kind: Flame['kind'] = 'fire') { const p = V(x, y, z).applyMatrix4(this.M); this.flames.push({ x: p.x, y: p.y, z: p.z, s, kind }); }
  brazier(x: number, y: number, z: number, s = 1) {
    this.lathe(x, z, [[0.30 * s, y], [0.10 * s, y + 0.25 * s], [0.10 * s, y + 0.7 * s], [0.5 * s, y + 0.95 * s], [0.55 * s, y + 1.15 * s], [0.42 * s, y + 1.12 * s], [0, y + 1.0 * s]], 10, 'iron');
    this.flame(x, y + 1.25 * s, z, 0.8 * s);
  }
  chimney(x: number, y: number, z: number, h: number, w = 0.7) {
    this.box(x, y, z, w, h, w, 'rubble'); this.box(x, y + h, z, w + 0.18, 0.18, w + 0.18, 'trim', this.tr()); this.box(x, y + h + 0.18, z, w * 0.55, 0.35, w * 0.55, 'clay');
    const p = V(x, y + h + 0.7, z).applyMatrix4(this.M); this.smokes.push([p.x, p.y, p.z]);
  }
  buttress(x: number, y: number, z: number, ry: number, w: number, h: number, d: number) {
    this.at(x, y, z, ry, () => {
      this.box(0, 0, d / 2, w, h * 0.55, d, this.stone, this.st()); const y1 = h * 0.55, d2 = d * 0.55, W = w / 2;
      this.face([V(-W, y1, d), V(W, y1, d), V(W, y1 + (d - d2) * 1.3, d2), V(-W, y1 + (d - d2) * 1.3, d2)], 'trim', this.tr());
      this.box(0, y1, d2 / 2, w, h * 0.33, d2, this.stone, this.st({ skip: 'bt' } as Opt)); const y2 = h * 0.88;
      this.face([V(-W, y2, d2), V(W, y2, d2), V(W, h, 0), V(-W, h, 0)], 'trim', this.tr());
      for (const s of [-1, 1]) this.face(s < 0 ? [V(-W, y2, 0), V(-W, y2, d2), V(-W, h, 0)] : [V(W, y2, d2), V(W, y2, 0), V(W, h, 0)], this.stone, this.st());
    });
  }
  /** Barrels, crates and sacks to make a place look used. */
  barrel(x: number, y: number, z: number, s = 1) { this.lathe(x, z, [[0.26 * s, y], [0.34 * s, y + 0.4 * s], [0.26 * s, y + 0.85 * s], [0, y + 0.85 * s]], 10, 'planks', { smooth: true, scale: 1.2 }); this.lathe(x, z, [[0.31 * s, y + 0.18 * s], [0.33 * s, y + 0.25 * s]], 10, 'iron'); this.lathe(x, z, [[0.33 * s, y + 0.6 * s], [0.31 * s, y + 0.67 * s]], 10, 'iron'); }
  crate(x: number, y: number, z: number, s = 0.8, ry = 0) { this.at(x, y, z, ry, () => { this.box(0, 0, 0, s, s, s, 'planks', { scale: 1.3 }); for (const a of [-1, 1]) for (const b of [-1, 1]) this.box((a * s) / 2, 0, (b * s) / 2, 0.09, s + 0.02, 0.09, 'timber'); }); }
  logs(x: number, y: number, z: number, n: number, len: number, r = 0.24, ry = 0) {
    this.at(x, y, z, ry, () => { let k = 0; for (let row = 0; k < n; row++) { const c = Math.max(1, 5 - row); for (let i = 0; i < c && k < n; i++, k++) { const xx = (i - (c - 1) / 2) * r * 2.05, yy = r + row * r * 1.75; this.log(xx, yy, -len / 2, xx, yy, len / 2, r); } if (row > 5) break; } });
  }
  log(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, point = false) {
    const a = V(ax, ay, az), b = V(bx, by, bz), d = b.clone().sub(a), L = d.length(); d.normalize();
    const u = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0), e = V(0, 0, 0).crossVectors(d, u).normalize(), f = V(0, 0, 0).crossVectors(d, e), n = 7, k: number[][] = [];
    for (let j = 0; j <= n; j++) { const t = (j / n) * 6.283, m = e.clone().multiplyScalar(Math.cos(t)).addScaledVector(f, Math.sin(t)); k.push([this.vert(a.clone().addScaledVector(m, r), m, (j / n) * 0.8, 0, 'timber', {}), this.vert(b.clone().addScaledVector(m, r * 0.93), m, (j / n) * 0.8, L / 1.7, 'timber', {})]); }
    for (let j = 0; j < n; j++) { this.tri(k[j][0], k[j + 1][0], k[j + 1][1]); this.tri(k[j][0], k[j + 1][1], k[j][1]); }
    const tip = point ? b.clone().addScaledVector(d, r * 2.6) : b, cap = (c: V3, dir: V3, s: number, at: V3) => { const m = this.vert(at, dir, 0.1, 0.1, 'planks', { tint: '#e8cfa0' }); const ring: number[] = []; for (let j = 0; j <= n; j++) { const t = (j / n) * 6.283, q = e.clone().multiplyScalar(Math.cos(t)).addScaledVector(f, Math.sin(t)); ring.push(this.vert(c.clone().addScaledVector(q, r * s), point && dir === d ? q.clone().add(dir.clone().multiplyScalar(0.4)).normalize() : dir, 0.1 + Math.cos(t) * 0.08, 0.1 + Math.sin(t) * 0.08, 'planks', { tint: '#e8cfa0' })); } for (let j = 0; j < n; j++) if (dir === d) this.tri(m, ring[j], ring[j + 1]); else this.tri(m, ring[j + 1], ring[j]); };
    cap(b, d, 0.93, tip); cap(a, d.clone().negate(), 1, a);
  }
  /** Rough natural rock. */
  crag(x: number, y: number, z: number, r: number, h: number, o: Opt = {}) {
    const n = 7, ph = this.rnd() * 6.283, ring = (k: number) => Array.from({ length: n }, (_, i) => { const a = ph + (i / n) * 6.283, f = [1.12, 0.98, 0.72, 0.34][k], q = r * f * (0.78 + this.rnd() * 0.42); return V(x + Math.cos(a) * q, y + h * [0, 0.42, 0.8, 1][k] * (k ? 0.86 + this.rnd() * 0.24 : 1), z - Math.sin(a) * q); });
    const R = [ring(0), ring(1), ring(2), ring(3)], top = V(x, y + h * 1.04, z);
    for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.face([R[k][i], R[k][j], R[k + 1][j]], 'rock', o); this.face([R[k][i], R[k + 1][j], R[k + 1][i]], 'rock', o); }
    for (let i = 0; i < n; i++) this.face([R[3][i], R[3][(i + 1) % n], top], 'rock', o);
  }
  hay(x: number, y: number, z: number, r = 0.8) { this.lathe(x, z, [[r, y], [r * 1.05, y + r * 0.5], [r * 0.75, y + r * 1.25], [0, y + r * 1.7]], 10, 'thatch', { smooth: true, tint: '#ffe9ad' }); }
  /** A crystal of light: blue for magic, pale for frost. */
  crystal(x: number, y: number, z: number, r: number, h: number, tint = '#7cc8ff', seed = 2) { this.lathe(x, z, [[0, y], [r, y + h * 0.38], [r * 0.82, y + h * 0.62], [0, y + h]], 6, 'glass', { flat: true, tint, seed, scale: 9 }); }

  /** Leafy bush or climbing ivy, drawn with the trees' leaf cards. */
  bush(x: number, y: number, z: number, r: number, n = 9, cell = 6) {
    const c = V(x, y, z), rd = this.rnd;
    for (let i = 0; i < n; i++) {
      const a = i * 2.399, t = Math.acos(1 - (i + 0.5) / n), d = V(Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)), o = c.clone().addScaledVector(d, r * 0.6);
      const u = V(rd() - 0.5, rd() * 0.4, rd() - 0.5).cross(d).normalize(), w = d.clone().cross(u).normalize().addScaledVector(d, 0.3), s = r * (0.55 + rd() * 0.25);
      this.leafQuad(o, u.multiplyScalar(s), w.multiplyScalar(s), cell, d, 0.55 + 0.45 * d.y);
    }
  }
  leafQuad(o: V3, u: V3, w: V3, cell: number, n: V3, shade: number) {
    const m3 = this.N, A = o.clone().applyMatrix4(this.M), B = u.clone().applyMatrix4(this.M).sub(V(0, 0, 0).applyMatrix4(this.M)), C = w.clone().applyMatrix4(this.M).sub(V(0, 0, 0).applyMatrix4(this.M)), nn = n.clone().applyMatrix3(m3).normalize();
    this.green.quad(A, B, C, cell, () => nn, () => Math.max(0.3, shade), 0.12);
  }
  /** Ivy creeping up a wall that faces +z. */
  ivy(x: number, y: number, z: number, ry: number, w: number, h: number, n: number) {
    this.at(x, y, z, ry, () => { for (let i = 0; i < n; i++) { const f = this.rnd(), yy = h * f * f, ww = w * (1 - yy / h) * 0.5 + 0.2, xx = (this.rnd() - 0.5) * 2 * ww, s = 0.42 + this.rnd() * 0.4, a = this.rnd() * 6.28; this.leafQuad(V(xx, yy, 0.10 + this.rnd() * 0.12), V(Math.cos(a) * s, Math.sin(a) * s, 0), V(-Math.sin(a) * s, Math.cos(a) * s, 0.12), 6, V((this.rnd() - 0.5) * 0.5, 0.35, 1).normalize(), 0.55 + this.rnd() * 0.45); } });
  }

  build(): Built {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aM', new THREE.Float32BufferAttribute(this.mat, 4));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aB', new THREE.Float32BufferAttribute(this.brk, 1));
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return { geo: g, green: this.green.idx.length ? this.green.geometry() : null, flames: this.flames, smokes: this.smokes, height: this.top, tris: this.idx.length / 3 };
  }
}
export { V };
