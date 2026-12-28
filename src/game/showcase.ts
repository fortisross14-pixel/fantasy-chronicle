import type { FeatureKind } from '../castle/plan';
import type { TowerKind } from '../castle/towers';
import { full, type Sim } from './sim';

/** A finished castle, for the title page and the pictures of the levels. */
export function showcase(sim: Sim, seed = 1, wall = 3, keep = 4) {
  let s = seed * 7919; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, k = sim.keep, land = sim.land;
  const rich = () => { for (const r of ['gold', 'wood', 'stone', 'essence'] as const) sim.res[r] = 1e7; }; rich();
  k.level = keep; sim.setParts(full(keep)); k.max = sim.strength(k); k.hp = k.max;
  const n = 9, face = k.ry, pts: [number, number][] = [];
  for (let i = 0; i < n; i++) { const a = face + ((i + 0.5) / n) * Math.PI * 2; let r = 30 + (rnd() - 0.4) * 5; for (; r > 18; r -= 1) { const x = Math.sin(a) * r, z = Math.cos(a) * r; if (land.buildable(x, z) && land.slope(x, z, 3) < 0.55) break; } pts.push([Math.sin(a) * r, Math.cos(a) * r]); }
  for (let i = 0; i < n; i++) sim.addWall(...pts[i], ...pts[(i + 1) % n], wall);
  const gm = [(pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2]; sim.addGate(gm[0], gm[1]);
  const kinds: TowerKind[] = ['archer', 'mage', 'archer', 'ballista', 'frost', 'archer', 'mangonel', 'mage', 'archer'];
  for (let i = 0; i < n; i++) sim.addTower(kinds[i % kinds.length], ...pts[i]);
  const put = (kind: FeatureKind, r0: number, r1: number, c: number, spread = 6.28) => { for (let i = 0, t = 0; i < c && t < 260; t++) { const a = face + (rnd() - 0.5) * spread, r = r0 + rnd() * (r1 - r0), x = Math.sin(a) * r, z = Math.cos(a) * r, ry = kind === 'house' || kind === 'chapel' ? Math.round((a + Math.PI) / (Math.PI / 4)) * (Math.PI / 4) : Math.round(a / (Math.PI / 4)) * (Math.PI / 4); rich(); if (sim.addBuild(kind, x, z, ry, Math.floor(rnd() * 6))) i++; } };
  put('chapel', 18, 24, 1, 3); put('garden', 14, 23, 2); put('fountain', 14, 20, 1, 1.6); put('house', 16, 25, 3); put('statue', 13, 20, 2, 2); put('topiary', 12, 22, 5); put('lantern', 12, 25, 7); put('well', 14, 24, 1);
  put('house', 40, 56, 9, 2.6); put('farm', 44, 66, 2, 4); put('market', 36, 48, 1, 1.4); put('smith', 38, 54, 1, 3); put('lumber', 48, 70, 1); put('barracks', 38, 54, 1, 4); put('banner', 34, 38, 4, 0.8); put('lantern', 36, 52, 8, 1.4); put('arcanum', 17, 26, 1); put('hedge', 14, 24, 4); put('archery', 38, 60, 1, 4);
  for (const q of sim.structs.values()) { if (q.type === 'tower') { q.level = wall === 3 ? 2 + (q.id % 2) : wall === 1 ? 1 : 2; q.max = sim.strength(q); } else if (q.type === 'build' && !['garden', 'fountain', 'statue', 'topiary', 'lantern', 'well', 'banner', 'hedge'].includes(q.kind)) { q.level = 1 + Math.floor(rnd() * 3); q.max = sim.strength(q); } q.built = 1; q.hp = q.max; }
  sim.events.length = 0;
}
