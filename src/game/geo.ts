// Provinces: every town and every piece of land owns the ground nearest to it.
// Two provinces border each other when their regions share an edge.
import { CITY_DEF, MAP_H, MAP_W } from './data';

type P = [number, number];

/** Clip a convex polygon by the half-plane of points nearer to a than to b. */
function clip(poly: P[], a: P, b: P): P[] {
  const nx = b[0] - a[0], ny = b[1] - a[1], c = (b[0] * b[0] + b[1] * b[1] - a[0] * a[0] - a[1] * a[1]) / 2;
  const side = (p: P) => p[0] * nx + p[1] * ny - c; // < 0: nearer a
  const res: P[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], sp = side(p), sq = side(q);
    if (sp <= 0) res.push(p);
    if ((sp < 0 && sq > 0) || (sp > 0 && sq < 0)) { const t = sp / (sp - sq); res.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return res;
}

/** The region of each province on this map, as an SVG path (the land outline clips it at draw time). */
interface Geo { cells: Record<string, string>; adj: Record<string, string[]> }
const cache = new Map<string, Geo>();
/** Provinces that share a stretch of border. */
export const adjacency = (ids: string[]) => geo(ids).adj;
export const provinceCells = (ids: string[]) => geo(ids).cells;
function geo(ids: string[]): Geo {
  const key = [...ids].sort().join(',');
  const hit = cache.get(key);
  if (hit) return hit;
  const out: Record<string, string> = {};
  const adj: Record<string, string[]> = {};
  for (const id of ids) {
    const A = CITY_DEF[id], a: P = [A.x, A.y];
    // regions reach at most this far, so a province at the coast does not swallow the sea
    const R = 330, box: P[] = [];
    for (let k = 0; k < 16; k++) { const t = (k / 16) * Math.PI * 2; box.push([Math.max(0, Math.min(MAP_W, a[0] + Math.cos(t) * R)), Math.max(0, Math.min(MAP_H, a[1] + Math.sin(t) * R))]); }
    let poly = box;
    for (const o of ids) if (o !== id) poly = clip(poly, a, [CITY_DEF[o].x, CITY_DEF[o].y]);
    out[id] = poly.length ? 'M' + poly.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' L') + 'Z' : '';
    // a neighbour is any place whose dividing line forms an edge of this region at least 25 units long
    adj[id] = ids.filter((o) => {
      if (o === id) return false;
      const B = CITY_DEF[o], nx = B.x - a[0], ny = B.y - a[1], c = (B.x * B.x + B.y * B.y - a[0] * a[0] - a[1] * a[1]) / 2, len = Math.hypot(nx, ny);
      const on = poly.filter((p) => Math.abs(p[0] * nx + p[1] * ny - c) / len < 0.5);
      let span = 0;
      for (const p of on) for (const q of on) span = Math.max(span, Math.hypot(p[0] - q[0], p[1] - q[1]));
      return span > 25;
    });
  }
  // keep it symmetric
  for (const id of ids) for (const o of adj[id]) if (!adj[o].includes(id)) adj[o].push(id);
  const g = { cells: out, adj };
  cache.set(key, g);
  return g;
}
