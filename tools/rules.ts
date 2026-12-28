// Checks the rules without a screen: npm test
import { BUILDS, FIRST, LEVELS, TOWERS, TROOPS, POWERS, type Unlock } from '../src/game/data';
import type { FeatureKind } from '../src/castle/plan';
import { Sim } from '../src/game/sim';
import { showcase } from '../src/game/showcase';
import { Land } from '../src/world/land';
import { MAPS } from '../src/world/maps';

let bad = 0; const ok = (name: string, v: boolean, more = '') => { if (!v) bad++; console.log(`${v ? 'ok  ' : 'FAIL'} ${name}${v ? '' : ` ${more}`}`); };
const all = new Set<Unlock>([...FIRST, ...LEVELS.flatMap((l) => l.gift)]);

// everything in the game is either there from the start or won somewhere, and won once
const gifts = LEVELS.flatMap((l) => l.gift); ok('no gift is given twice', new Set([...FIRST, ...gifts]).size === FIRST.length + gifts.length);
for (const k of Object.keys(TOWERS)) ok(`tower ${k} can be had`, all.has(`tower:${k}` as Unlock));
for (const k of Object.keys(BUILDS)) ok(`building ${k} can be had`, all.has(`build:${k}` as Unlock));
for (const k of Object.keys(TROOPS)) if (k !== 'hero') ok(`squad ${k} can be had`, all.has(`squad:${k}` as Unlock));
for (const k of Object.keys(POWERS)) ok(`power ${k} can be had`, all.has(`power:${k}` as Unlock));

for (let lv = 1; lv <= LEVELS.length; lv++) {
  const land = new Land(MAPS[LEVELS[lv - 1].map]), sim = new Sim(land, lv, all, undefined, 1), name = LEVELS[lv - 1].map;
  // wood, stone and gold within reach
  let wood = 0; for (let r = 24; r < 70; r += 4) for (let a = 0; a < 6.28; a += 6 / r) { const x = Math.sin(a) * r, z = Math.cos(a) * r; if (!sim.whyNotBuild('lumber', x, z, 0)) wood = Math.max(wood, sim.treesNear(x, z)); }
  ok(`${name}: woods near the keep`, wood >= 10, `best ${wood}`);
  for (const k of ['stone', 'gold']) ok(`${name}: ${k} near the keep`, land.nodes.some((n) => n.kind === k && Math.hypot(n.x, n.z) < 68));
  // every gate has a road to the keep, castle or no castle
  const gates = land.map.gates.map((_, i) => i); ok(`${name}: every road leads to the keep`, sim.routes(gates).every((r) => r.pts.length > 3));
  showcase(sim, 2, 2, 3); sim.res = { gold: 5000, wood: 5000, stone: 5000, essence: 500 };
  ok(`${name}: a walled castle can still be attacked`, sim.routes(gates).every((r) => r.pts.length > 3));
  sim.hire('swordsman'); for (let i = 0; i < 90; i++) sim.step(1 / 30);
  // put away and taken out again it is the same castle
  const a = JSON.parse(JSON.stringify(sim.save())), two = new Sim(new Land(MAPS[LEVELS[lv - 1].map]), lv, all, a, 1), b = JSON.parse(JSON.stringify(two.save())); a.nextId = b.nextId = 0; // only a counter
  ok(`${name}: saved and loaded is the same`, JSON.stringify(a) === JSON.stringify(b), Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).join(' '));
  ok(`${name}: same splendour, income and roads after loading`, two.splendour === sim.splendour && JSON.stringify(two.income) === JSON.stringify(sim.income) && JSON.stringify(two.routes(gates).map((r) => r.grade)) === JSON.stringify(sim.routes(gates).map((r) => r.grade)));
  two.res = { gold: 5000, wood: 5000, stone: 5000, essence: 500 }; two.clock = 0.01; for (let i = 0; i < 1500; i++) two.step(1 / 30);
  const finite = [...two.foes, ...two.men].every((u) => Number.isFinite(u.x + u.y + u.z + u.hp)); ok(`${name}: a night runs after loading`, two.phase !== 'day' && finite, two.phase);
}
{ // a gate in a new wall, a ruin, and rebuilding it
  const land = new Land(MAPS.vale), s = new Sim(land, 1, all, undefined, 1); s.res = { gold: 5000, wood: 5000, stone: 5000, essence: 500 };
  ok('a wall goes up', !!s.addWall(-14, 26, 14, 26, 1)); const n = s.structs.size; ok('a gate splits it', !!s.addGate(0, 26) && s.structs.size > n);
  const w = [...s.structs.values()].find((q) => q.type === 'wall')!; w.built = 1; w.hp = 0; w.ruin = true; ok('a ruin can be rebuilt', !!s.rebuild(w) && !w.ruin);
  s.res = { gold: 500, wood: 500, stone: 500, essence: 0 }; const gold = s.res.gold, t = s.addBuild('garden' as FeatureKind, 18, 0, 0); ok('a garden costs', !!t && s.res.gold < gold); if (t) { s.sell(t); ok('undo gives it all back', s.res.gold === gold); }
}
console.log(bad ? `${bad} wrong` : 'all right'); process.exit(bad ? 1 : 0);
