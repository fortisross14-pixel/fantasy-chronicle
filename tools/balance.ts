// A robot player: plays a level from first stone to boss and reports. Usage: npm run balance -- <level> [skill 0..1] [verbose or -] [rank 0..2] [seed]. A Legend is played with every gift of the game
import { tidy, units, type PartKind } from '../src/castle/parts';
import { BUILDS, FIRST, HARDER, LEVELS, ranked, type Rank, TOWERS, WALLS, type Unlock, type SquadKind, type PowerKind } from '../src/game/data';
import { FORK, GUESTS, SPOILS } from '../src/game/loop';
import type { FeatureKind } from '../src/castle/plan';
import type { TowerKind } from '../src/castle/towers';
import { Sim } from '../src/game/sim';
import { Land } from '../src/world/land';
import { MAPS } from '../src/world/maps';
import type { Struct } from '../src/game/types';

const [, , lvArg = '1', skArg = '0.7', vArg = '', rkArg = '0', seedArg = '1'] = process.argv, level = Number(lvArg), skill = Number(skArg), loud = !!vArg && vArg !== '-', rank = Number(rkArg) as Rank, levelOf = (n: number) => ranked(n, rank); if (process.env.HARD && rank) HARDER[level - 1][rank - 1] = Number(process.env.HARD);
const has = new Set<Unlock>(FIRST); for (let i = 0; i < (rank > 1 ? 10 : rank ? level : level - 1); i++) LEVELS[i].gift.forEach((u) => has.add(u));
const land = new Land(MAPS[levelOf(level).map]), sim = new Sim(land, level, has, undefined, Number(seedArg), rank, false, (process.env.PLANS ?? '').split(',').filter(Boolean)), DT = 1 / 20, t0 = Date.now();
const angles = 10, ring: [number, number][] = [];
for (let i = 0; i < angles; i++) { const a = (i / angles) * Math.PI * 2 + 0.3; let r = 33; for (; r > 17; r -= 1.5) { const x = Math.sin(a) * r, z = Math.cos(a) * r; if (land.buildable(x, z) && land.slope(x, z, 3) < 0.5) break; } ring.push([Math.sin(a) * r, Math.cos(a) * r]); }
const cnt = (k: string) => [...sim.structs.values()].filter((s) => s.kind === k && !s.ruin).length;
let seed = 4 + Number(seedArg); const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function put(kind: FeatureKind): boolean {
  if (!has.has(`build:${kind}` as Unlock)) return false;
  for (let i = 0; i < 160; i++) {
    const need = BUILDS[kind].needs; let x = 0, z = 0;
    if (need === 'stone' || need === 'gold') { const n = land.nodes.filter((q) => q.kind === need).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[i]; if (!n) return false; x = n.x; z = n.z; }
    else { const a = rnd() * 6.283, r = need === 'trees' ? 34 + rnd() * 26 : 14 + rnd() * 16; x = Math.sin(a) * r; z = Math.cos(a) * r; if (need === 'trees' && land.trees.filter((t) => t.alive && Math.hypot(t.x - x, t.z - z) < 24).length < 10) continue; }
    if (sim.addBuild(kind, x, z, Math.floor(rnd() * 4) * Math.PI / 2)) return true;
  }
  return false;
}
function tower(front: number): boolean {
  const r = sim.routes([front])[0]; if (!r) return false;
  const kinds = (['archer', 'ballista', 'mangonel', 'mage', 'frost', 'ember'] as TowerKind[]).filter((k) => sim.has.has(`tower:${k}`) && (!process.env.ONLY || k === process.env.ONLY)); const fly = levelOf(level).pool.some((p) => p[0] === 'gargoyle');
  const got = kinds.map((k) => ({ k, n: cnt(k) / ({ archer: fly ? 2.4 : 1.6, ballista: 1.2, mangonel: 1, mage: 1.6, frost: 0.5, ember: 0.7 }[k]) })).sort((a, b) => a.n - b.n);
  const near = r.pts.filter(([x, z]) => Math.hypot(x, z) < 42 && Math.hypot(x, z) > 14); if (!near.length) return false;
  const [px, pz] = near[Math.floor(near.length * 0.4)];
  const spots: [number, number][] = [...sim.posts.values()].filter((p) => !sim.towerAt(p.id)).map((p) => [p.x, p.z] as [number, number]).filter(([x, z]) => Math.hypot(x - px, z - pz) < 26).sort((a, b) => Math.hypot(a[0] - px, a[1] - pz) - Math.hypot(b[0] - px, b[1] - pz));
  for (let i = 0; i < 14; i++) { const a = Math.atan2(px, pz) + (rnd() - 0.5) * 1.1, q = 17 + rnd() * 14; spots.push([Math.sin(a) * q, Math.cos(a) * q]); }
  for (const { k } of got) { if (!sim.can(TOWERS[k].levels[0].cost)) { if (k === got[0].k && rnd() < 0.8) return false; continue; } for (const [x, z] of spots) if (sim.addTower(k, x, z)) return true; }
  return false;
}
const walls = (): boolean => { // close the ring, worst side first
  const lv = sim.attack >= 3 || level > 3 ? 2 : 1, front = land.map.gates[sim.plan.fronts[0]], order = ring.map((_, i) => i).sort((a, b) => Math.hypot(ring[a][0] - front.x, ring[a][1] - front.z) - Math.hypot(ring[b][0] - front.x, ring[b][1] - front.z));
  for (const i of order) { const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % angles], a = sim.snap(ax, az), b = sim.snap(bx, bz); if (a.post && b.post && linkedNear(a.post, b.post)) continue; if (sim.addWall(ax, az, bx, bz, lv)) return true; }
  return false;
};
function linkedNear(a: number, b: number) { // is there a chain of walls straight between the two ring points
  const seen = new Set([a]), q = [a]; const A = sim.posts.get(a)!, B = sim.posts.get(b)!; const L = Math.hypot(A.x - B.x, A.z - B.z);
  while (q.length) { const p = q.pop()!; if (p === b) return true; for (const w of sim.wallsAt(p)) { const o = w.a === p ? w.b : w.a, P = sim.posts.get(o)!; if (!seen.has(o) && Math.hypot(P.x - A.x, P.z - A.z) <= L + 1 && Math.hypot(P.x - B.x, P.z - B.z) <= L + 1) { seen.add(o); q.push(o); } } } return false;
}
const step2 = (list: Struct[]) => { for (const s of list) { const n = sim.next(s); if (n && !n.why) { const f = FORK[s.kind as TowerKind], w = (process.env.WAY ?? '').split(','); sim.upgrade(s, f && (f.find((q) => w.includes(q)) ?? f[rnd() < 0.5 ? 0 : 1])); return true; } } return false; };
const RESOF: Record<string, ('gold' | 'wood' | 'stone')[]> = { quarry: ['stone'], mine: ['gold'], farm: ['gold'], lumber: ['wood'] };
const took: Record<string, number> = {}, stay: string[] = [];
/** What a sensible player would take, with some whim in it. */
function choose() {
  if (sim.offer.length) { const worth: Record<string, number> = { stone: 1 + (sim.res.stone < 250 ? 1 : 0), wagons: 0.9 + (sim.res.wood < 200 ? 1 : 0), captive: 1.2 + (sim.plan.boss ? 0.4 : 0), freed: sim.people.have - sim.people.used < 4 ? 2 : 0.7, hands: 0.6, edges: 1.2, shards: sim.res.essence < 60 ? 1.7 : 0.8, stores: 1.2, masons: 0.5 * sim.ruins.length }; const w = process.env.SPOIL, id = w && sim.offer.includes(w) ? w : [...sim.offer].sort((a, b) => worth[b] * (0.6 + rnd() * 0.8) - worth[a] * (0.6 + rnd() * 0.8))[0]; took[id] = (took[id] ?? 0) + 1; sim.spoil(id); }
  if (sim.asking.length) { const w = process.env.GUEST, id = w && sim.asking.includes(w) ? w : sim.asking[rnd() < 0.5 ? 0 : 1]; stay.push(id); sim.welcome(id); }
}
function think() {
  choose();
  { const q = sim.people; if (sim.attack > 1 && q.have - q.used < 3 && sim.can(BUILDS.house.cost) && ![...sim.structs.values()].some((s) => s.kind === 'house' && s.built < 1) && rnd() < skill && put('house')) return; }
  const n = sim.attack, inc = sim.income, slowBuild = rnd() > skill; if (slowBuild) return;
  if (cnt('market')) { const R = ['gold', 'wood', 'stone'] as const, hi = R.reduce((a, b) => (sim.res[a] > sim.res[b] ? a : b)), lo = R.reduce((a, b) => (sim.res[a] < sim.res[b] ? a : b)); if (sim.res[hi] > 420 && sim.res[lo] < 150) sim.trade(hi, lo, 200); else if (sim.res[hi] > sim.cap * 0.6 && sim.res[lo] < sim.cap * 0.45) sim.trade(hi, lo, 300); }
  for (const s of sim.ruins) if (sim.rebuild(s)) return;
  const want: [FeatureKind, number][] = [['lumber', 1], ['house', 1], ['quarry', 1], ['mine', 1], ['farm', 1], ['house', 2], ['market', n > 1 ? 1 : 0], ['lumber', 2], ['quarry', n > 2 ? 2 : 1], ['mine', n > 3 ? 2 : 1], ['farm', n > 2 ? 2 : 1], ['house', 2 + Math.floor(n * 0.7)], ['arcanum', n > 1 ? 1 : 0], ['barracks', n > 2 ? 1 : 0], ['archery', n > 3 ? 1 : 0], ['smith', n > 4 ? 1 : 0], ['store', n > 4 ? 1 : 0], ['chapel', n > 5 ? 1 : 0], ['arcanum', n > 6 ? 2 : 0], ['garden', n > 5 ? 3 : 0], ['well', 2]];
  const p = sim.people;
  // short of one thing while the rest piles up: more hands for that
  if (n > 1 && Math.max(sim.res.gold, sim.res.stone) > 350 && sim.res.wood < 90 && cnt('lumber') < 4) { if (p.used + 3 > p.have) { if (sim.can(BUILDS.house.cost)) put('house'); } else if (sim.can(BUILDS.lumber.cost)) put('lumber'); return; }
  const guard = sim.routes(sim.plan.fronts), weak = guard.sort((a, b) => a.grade - b.grade)[0];
  if (weak && weak.grade < (cnt('lumber') ? 2 : 1)) { if (cnt('lumber') && cnt('quarry')) { if (tower(weak.front)) return; } else if (n === 1 && sim.clock < 60 && tower(weak.front)) return; }
  for (const [k, c] of want) if (cnt(k) < c) { if ((BUILDS[k].people ?? 0) < 0 && p.used - BUILDS[k].people! > p.have) { if (sim.can(BUILDS.house.cost)) put('house'); return; } if (sim.can(BUILDS[k].cost)) { if (put(k)) return; } else if (rnd() < 0.6) break; }
  { const ks = (['guard', 'knight', 'archer', 'pikeman', 'swordsman'] as SquadKind[]).filter((k) => has.has(`squad:${k}`)); for (const k of ks) { const q = sim.hire(k); if (q) { return; } } }
  if (n >= 2 && walls()) return;
  if (n >= 3 && sim.keep.level < Math.min(5, 1 + Math.floor(n / 2)) && step2([sim.keep])) return;
  // halls and towers on the keep, the useful ones first
  if (n >= 2 && !process.env.NOPARTS) {
    const like: PartKind[] = ['round', 'guard', 'round', 'treasury', 'square', 'library', 'bell', 'great'], seen = new Map<PartKind, number>();
    for (const k of like) { const i = seen.get(k) ?? 0, p = sim.parts.filter((q) => q.kind === k)[i]; seen.set(k, i + 1); if (!p) { const q = sim.room.used < sim.room.have ? sim.offerPart(k) : null; if (q && !sim.whyNotPart(q)) { sim.putPart(q); return; } } else if (p.built >= 1 && rnd() < 0.3) { const q = tidy(rnd() < 0.5 ? { ...p, floors: p.floors + 1 } : { ...p, w: p.w + 2, d: p.d + 0.4 }, sim.keep.level); if (units(q) > units(p) && !sim.whyNotPart(q, p)) { sim.putPart(q, p); return; } } }
  }
  if (n >= 3 && rnd() < 0.5) { const w = [...sim.structs.values()]; if (step2(w.filter((s) => s.type === 'tower').sort((a, b) => a.level - b.level))) return; if (step2(w.filter((s) => ['quarry', 'mine', 'lumber', 'farm', 'barracks', 'archery', 'smith', 'arcanum', 'house'].includes(s.kind) && !RESOF[s.kind]?.some((r) => sim.res[r] > sim.cap * 0.55)).sort((a, b) => a.level - b.level))) return; if (step2(w.filter((s) => s.type === 'wall').sort((a, b) => a.level - b.level))) return; }
  // stores full: more towers where the big one will come
  if (weak && Math.min(sim.res.gold, sim.res.stone, sim.res.wood) > 1500 && cnt('archer') + cnt('ballista') + cnt('mangonel') + cnt('mage') < 26 && tower(sim.plan.fronts[0])) return;
  if (weak && rnd() < 0.5) tower(sim.plan.fronts[Math.floor(rnd() * sim.plan.fronts.length)]);
  void inc; void WALLS; void SPOILS; void GUESTS;
}
const fullT = { gold: 0, wood: 0, stone: 0, essence: 0 }; let idle = 0, mendWood = 0;
let staked = 0;
/** Late in the day, wood that is left over goes on the roads. */
function stakes() { if (sim.phase !== 'day' || sim.clock > 14 || rnd() > skill) return; for (const f of sim.plan.fronts.slice(0, sim.plan.fronts.length - sim.plan.hidden)) if (!sim.stakes.some((q) => q.front === f) && sim.res.wood > sim.stakePrice + 150 && !sim.stake(f)) staked++; }
const met: Record<string, number> = {}; let acc = 0, castT = 0, last = 0, log = '';
const limit = 60 * 120;
while (!sim.lost && sim.time < limit && !(sim.phase === 'night' && sim.since > 400)) {
  sim.step(DT); acc += DT;
  { const c = sim.cap; for (const r of ['gold', 'wood', 'stone', 'essence'] as const) if (sim.res[r] > c * 0.9) fullT[r] += DT; const q = sim.people; idle += Math.max(0, 1 - q.used / q.have) * DT; }
  if (acc > 1.3) { acc = 0; if (sim.phase === 'day') { think(); stakes(); } for (const q of sim.squads) if (sim.phase === 'dusk' && sim.since < 1.5) { const g = land.map.gates[sim.plan.fronts[q.id % sim.plan.fronts.length]], L = Math.hypot(g.x, g.z), r = q.kind === 'archer' ? 24 : 27; sim.order(q, (g.x / L) * r, (g.z / L) * r); } }
  if (sim.phase === 'night' && (castT -= DT) < 0) { castT = 3; if (!(sim.wait.masons! > 0) && rnd() < skill) { const w = [...sim.structs.values()].filter((s) => !s.ruin && s.built >= 1 && s.type !== 'build' && s.hp < s.max * 0.55).sort((a, b) => a.hp / a.max - b.hp / b.max)[0]; if (w && sim.res.wood > 60) { const v = sim.res.wood; if (!sim.cast('masons', w.x, w.z)) mendWood += v - sim.res.wood; } } for (const p of ['meteor', 'lightning', 'volley', 'frost'] as PowerKind[]) if (has.has(`power:${p}`) && !(sim.wait[p]! > 0) && rnd() < skill) { const f = sim.foes.filter((q) => !q.dead && Math.hypot(q.x, q.z) < 80); let b = null, bv = 3; for (const q of f) { const v = sim.around(q.x, q.z, 8).length + (q.boss ? 6 : 0); if (v > bv) { bv = v; b = q; } } if (b) sim.cast(p, b.x, b.z); } }
  for (const e of sim.events) if (e.k === 'phase' && e.phase === 'dusk') { for (const a of sim.plan.answers) met[a] = (met[a] ?? 0) + 1; if (sim.plan.set) met[sim.plan.set] = (met[sim.plan.set] ?? 0) + 1; }
  for (const e of sim.events) { if (loud && (e.k === 'fall' || e.k === 'boss' || e.k === 'bossdown')) log += ` ${e.k}${e.k === 'fall' ? ':' + e.s.type + ':' + e.s.kind : ''}`; if (e.k === 'phase' && loud) { if (e.phase === 'night') console.log(`#${sim.attack} night t=${(sim.time / 60).toFixed(1)}m towers ${[...sim.structs.values()].filter((s) => s.type === 'tower').map((s) => s.kind[0] + s.level).join(' ')} walls ${[...sim.structs.values()].filter((s) => s.type === 'wall').length} keep${sim.keep.level} res ${Object.values(sim.res).map(Math.round).join('/')} inc ${JSON.stringify(sim.income).replace(/(\.\d)\d+/g,'$1')} ppl ${sim.people.used}/${sim.people.have} L${[...sim.structs.values()].filter((q) => q.kind === 'lumber').map((q) => q.yield.toFixed(1)).join(',')} splend ${sim.splendour} fronts ${sim.plan.fronts} ${JSON.stringify(sim.plan.count)} ${sim.plan.boss ?? ''} guard ${sim.routes(sim.plan.fronts).map((r) => r.grade + ':' + (r.guard / r.need).toFixed(2))}`); if (e.phase === 'dawn') { console.log(`   dawn after ${(sim.time - last).toFixed(0)}s keep ${(sim.keep.hp / sim.keep.max * 100).toFixed(0)}% low ${(sim.stats.lowKeep * 100).toFixed(0)}% lost ${sim.stats.lostWalls}${log}`); log = ''; } if (e.phase === 'night') last = sim.time; } }
  sim.events.length = 0;
  if (sim.won) break;
}
if (sim.lost && loud) console.log(log, 'boss', sim.boss ? `${Math.round(sim.boss.hp)}/${sim.boss.max} at ${Math.hypot(sim.boss.x, sim.boss.z).toFixed(0)}` : '-', 'foes', sim.foes.filter((f) => !f.dead).length);
if (loud && !sim.won) console.log(sim.foes.filter((f) => !f.dead).slice(0, 5).map((f) => `${f.kind} ${f.x.toFixed(0)},${f.z.toFixed(0)} y${f.y.toFixed(0)} ${f.act} goal ${f.goal?.type}${f.goal?.kind} fly ${f.fly.toFixed(1)} mark ${f.mark?.kind}`).join('\n'));
console.log(`L${level} rank ${rank} seed ${seedArg} skill ${skill}: ${sim.won ? 'WON' : sim.lost ? 'LOST' : 'TIMEOUT'} at attack ${sim.attack}/${levelOf(level).attacks}, ${(sim.time / 60).toFixed(1)} min played, keep low ${(sim.stats.lowKeep * 100).toFixed(0)}%, lost ${sim.stats.lostWalls}, splendour ${sim.splendour}/${levelOf(level).splendour}, ${((Date.now() - t0) / 1000).toFixed(1)}s real, full ${Object.entries(fullT).map(([k, v]) => `${k[0]}${Math.round((v / sim.time) * 100)}`).join(' ')}%, idle hands ${Math.round((idle / sim.time) * 100)}% mended for ${Math.round(mendWood)} wood, end ${sim.people.used}/${sim.people.have}, stakes ${staked}, met ${Object.entries(met).map((q) => q.join(' ')).join(' ')}, took ${Object.entries(took).map((q) => q.join(' ')).join(' ')}, guests ${stay.join(' ')}`);
