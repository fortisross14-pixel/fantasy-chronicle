import { HALF, type Land } from '../world/land';

/** Path grid: two-metre cells over the whole field. */
export const CELL = 2;
export const N = (HALF * 2) / CELL;
const S2 = Math.SQRT2;
export const cellAt = (x: number, z: number) => { const i = Math.floor((x + HALF) / CELL), j = Math.floor((z + HALF) / CELL); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; };
export const cellX = (c: number) => ((c % N) + 0.5) * CELL - HALF;
export const cellZ = (c: number) => (Math.floor(c / N) + 0.5) * CELL - HALF;

export interface Flow { dist: Float32Array; next: Int32Array }

/** Small heap of cells ordered by distance. */
class Heap {
  private k: number[] = []; private v: number[] = [];
  get size() { return this.k.length; }
  push(key: number, val: number) { const { k, v } = this; let i = k.length; k.push(key); v.push(val); while (i) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; } k[i] = key; v[i] = val; }
  pop(): number { const { k, v } = this, r = v[0], key = k.pop()!, val = v.pop()!, n = k.length; if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= key) break; k[i] = k[c]; v[i] = v[c]; i = c; } k[i] = key; v[i] = val; } return r; }
}

export class Nav {
  /** walking cost of the bare ground; 0 is impassable */
  readonly ground = new Float32Array(N * N);
  /** ground for things that climb or float: only the edge of the map stops them */
  readonly rough = new Float32Array(N * N);
  /** what stands in a cell (id of a structure), 0 for nothing */
  readonly occ = new Int32Array(N * N);
  constructor(readonly land: Land) {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const c = j * N + i, x = cellX(c), z = cellZ(c), s = land.slope(x, z);
      if (land.walkable(x, z)) { const wet = land.liquid && land.map.liquid !== 'ice' && land.y(x, z) < 0; this.ground[c] = 1 + s * s * 3 + (wet ? 1.1 : 0); }
      if (Math.abs(x) < HALF - 6 && Math.abs(z) < HALF - 6) this.rough[c] = 1 + s * 0.4 + (land.y(x, z) < -1 ? 0.6 : 0);
    }
  }
  /**
   * Shortest ways to `goals` from everywhere. `through` gives the cost of entering a cell with a structure in it
   * (Infinity closes it), `extra` adds cost to open cells, such as the danger from towers.
   */
  flow(goals: number[], through: (id: number) => number, extra: Float32Array | null = null, base = this.ground): Flow {
    const dist = new Float32Array(N * N).fill(Infinity), next = new Int32Array(N * N).fill(-1), h = new Heap(), occ = this.occ, done = new Uint8Array(N * N);
    for (const g of goals) if (g >= 0) { dist[g] = 0; next[g] = g; h.push(0, g); }
    while (h.size) {
      const c = h.pop();
      if (done[c]) continue;
      done[c] = 1;
      const i = c % N, j = (c / N) | 0, d0 = dist[c], o = occ[c];
      const here = d0 === 0 ? 1 : o ? through(o) + 1 : base[c] + (extra ? extra[c] : 0);
      if (here === Infinity) continue;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= N || b >= N) continue;
        const q = b * N + a;
        if (done[q] || !base[q]) continue;
        if (di && dj) { // no squeezing past corners
          const p1 = j * N + a, p2 = b * N + i;
          if (!base[p1] || !base[p2] || ((occ[p1] || occ[p2]) && !o && !occ[q])) continue;
          if (o || occ[q]) continue;
        }
        const nd = d0 + here * (di && dj ? S2 : 1);
        if (nd < dist[q]) { dist[q] = nd; next[q] = c; h.push(nd, q); }
      }
    }
    return { dist, next };
  }
  /** Nearest cell with open ground around a point. */
  open(x: number, z: number, r = 10): number {
    let best = -1, bd = 1e9;
    const R = Math.ceil(r / CELL), c0 = cellAt(x, z), i0 = c0 % N, j0 = (c0 / N) | 0;
    for (let j = Math.max(0, j0 - R); j <= Math.min(N - 1, j0 + R); j++) for (let i = Math.max(0, i0 - R); i <= Math.min(N - 1, i0 + R); i++) {
      const c = j * N + i;
      if (!this.ground[c] || this.occ[c]) continue;
      const d = (cellX(c) - x) ** 2 + (cellZ(c) - z) ** 2;
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  /** Mark or clear the cells under a line with some thickness. */
  line(id: number, ax: number, az: number, bx: number, bz: number, half: number, put: boolean) {
    const L = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / L, uz = (bz - az) / L;
    this.box((ax + bx) / 2, (az + bz) / 2, L / 2 + half + 2, (x, z) => { const u = (x - ax) * ux + (z - az) * uz, v = Math.abs(-(x - ax) * uz + (z - az) * ux); return u > -half && u < L + half && v < half; }, id, put);
  }
  rect(id: number, x: number, z: number, w: number, d: number, ry: number, put: boolean) {
    const c = Math.cos(ry), s = Math.sin(ry);
    this.box(x, z, Math.hypot(w, d) / 2 + 2, (px, pz) => { const dx = px - x, dz = pz - z; return Math.abs(dx * c - dz * s) < w / 2 + 0.2 && Math.abs(dx * s + dz * c) < d / 2 + 0.2; }, id, put);
  }
  private box(x: number, z: number, r: number, inside: (x: number, z: number) => boolean, id: number, put: boolean) {
    const i0 = Math.max(0, Math.floor((x - r + HALF) / CELL)), i1 = Math.min(N - 1, Math.ceil((x + r + HALF) / CELL)), j0 = Math.max(0, Math.floor((z - r + HALF) / CELL)), j1 = Math.min(N - 1, Math.ceil((z + r + HALF) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = j * N + i; if (!inside(cellX(c), cellZ(c))) continue; if (put) { if (!this.occ[c]) this.occ[c] = id; } else if (this.occ[c] === id) this.occ[c] = 0; }
  }
}
