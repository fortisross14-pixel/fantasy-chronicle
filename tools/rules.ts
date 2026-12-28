// Checks the rules without a screen: npm test
import { BUILDS, FIRST, FULL, PARTS, LEVELS, levelOf, TOWERS, TROOPS, POWERS, type Unlock } from '../src/game/data';
import type { FeatureKind } from '../src/castle/plan';
import { Sim, type Save } from '../src/game/sim';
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

for (let lv = 0; lv <= LEVELS.length; lv++) {
  const land = new Land(MAPS[levelOf(lv).map]), sim = new Sim(land, lv, all, undefined, 1), name = levelOf(lv).map;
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
  const a = JSON.parse(JSON.stringify(sim.save())), two = new Sim(new Land(MAPS[levelOf(lv).map]), lv, all, a, 1), b = JSON.parse(JSON.stringify(two.save())); a.nextId = b.nextId = 0; // only a counter
  ok(`${name}: saved and loaded is the same`, JSON.stringify(a) === JSON.stringify(b), Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).join(' '));
  ok(`${name}: same splendour, income and roads after loading`, two.splendour === sim.splendour && JSON.stringify(two.income) === JSON.stringify(sim.income) && JSON.stringify(two.routes(gates).map((r) => r.grade)) === JSON.stringify(sim.routes(gates).map((r) => r.grade)));
  two.res = { gold: 5000, wood: 5000, stone: 5000, essence: 500 }; two.clock = 0.01; for (let i = 0; i < 1500; i++) two.step(1 / 30);
  const finite = [...two.foes, ...two.men].every((u) => Number.isFinite(u.x + u.y + u.z + u.hp)); ok(`${name}: a night runs after loading`, two.phase !== 'day' && finite, two.phase);
}
{ // soldiers: who is trained where
  const s = new Sim(new Land(MAPS.vale), 1, all, undefined, 1); const rich = () => { s.res = { gold: 9e5, wood: 9e5, stone: 9e5, essence: 9e5 }; };
  const put = (k: FeatureKind) => { for (let r = 22; r < 70; r += 2) for (let a = 0; a < 6.28; a += 0.2) { rich(); const b = s.addBuild(k, Math.sin(a) * r, Math.cos(a) * r, 0); if (b) { b.built = 1; return b; } } throw new Error(`no place for ${k}`); };
  for (let i = 0; i < 6; i++) put('house'); ok('no barracks, no soldiers', !s.hire('swordsman') && !s.hire('archer'));
  const b = put('barracks'); ok('barracks alone train swordsmen only', !!s.hire('swordsman', b) && !s.hire('pikeman', b) && !s.hire('archer', b));
  const f = put('smith'); ok('a smithy adds pikemen, not knights', !!s.hire('pikeman', b) && /smithy, level 2/.test(s.whyNotSquad('knight', b) ?? '')); ok('the barracks are full at two squads', /No room/.test(s.whyNotSquad('swordsman', b) ?? ''));
  const r = put('archery'); ok('a range trains bowmen and nobody else', !!s.whyNotSquad('swordsman', r) && !!s.hire('archer', r) && !s.hire('archer', r));
  b.level = 2; ok('with a range the barracks train bowmen too', s.hire('archer', b)?.home === b.id); b.level = 3; f.level = 2; ok('a better smithy adds knights', !s.whyNotSquad('knight', b) && !!s.whyNotSquad('guard', b)); f.level = 3; ok('the best smithy adds the royal guard', !!s.hire('guard', b));
  const n = s.squads.length; s.sell(r); ok('pull a range down and its bowmen leave', s.squads.length === n - 1 && /archery range/.test(s.whyNotSquad('archer', b) ?? ''));
}
{ // the main building, part by part
  const mk = (save?: Save) => new Sim(new Land(MAPS.vale), 1, all, save, 1), s = mk(); s.res = { gold: 9e4, wood: 9e4, stone: 9e4, essence: 9e4 }; const run = (n: number) => { s.clock = 1e4; for (let i = 0; i < n * 30; i++) s.step(1 / 30); s.res = { gold: 5000, wood: 5000, stone: 5000, essence: 500 }; };
  s.res = { gold: 800, wood: 800, stone: 800, essence: 0 };
  ok('halls go on sides, towers on corners', !s.addPart(0, 'round') && !s.addPart(4, 'great') && !s.addPart(0, 'spire')); ok('a chapel needs a bigger keep', /level 2/.test(s.whyNotPart(0, 'chapel') ?? ''));
  const people = s.people.have, hall = s.addPart(0, 'great')!, tw = s.addPart(7, 'square')!; ok('a new hall is empty until it stands', s.people.have === people); ok('a small keep carries two', /Raise the keep/.test(s.whyNotPart(1, 'store') ?? '')); const hp = s.keep.max; run(20);
  ok('a great hall gives homes', s.people.have === people + PARTS.great.each && hall.built === 1); ok('a strong tower gives strength', s.keep.max === hp + PARTS.square.each && Math.abs(s.keep.hp - s.keep.max) < 1); ok('no part is taller than the keep', /level 2/.test(s.nextFloor(hall)?.why ?? ''));
  ok('the keep can be raised', s.upgrade(s.keep)); run(60); ok('then the hall gets a second floor', s.raisePart(hall) && s.people.have === people + PARTS.great.each + 6); run(30); ok('which has room as well', s.people.have === people + PARTS.great.each * 2 + 6);
  ok('a chapel makes essence', !!s.addPart(1, 'chapel')); run(20); ok('  once it stands', s.income.essence === PARTS.chapel.each); ok('battlements replace the roof', !!s.addPart(8, 'battle') && s.parts.filter((p) => p.slot === 8).length === 1 && !s.addPart(8, 'battle')); run(20);
  const a = JSON.parse(JSON.stringify(s.save())) as Save, t = mk(a); ok('the parts are saved', JSON.stringify(t.parts) === JSON.stringify(s.parts) && t.keep.max === s.keep.max);
  s.res.gold = 0; s.dropPart(tw); ok('pulled down, the place is free again', !s.partAt(7) && s.keep.max === t.keep.max - PARTS.square.each);
  for (const q of a.structs) if (q.type === 'keep') { delete q.parts; q.level = 4; } const old = mk(a); ok('castles from before get a finished keep', old.parts.length === FULL[3].length && old.keep.hp <= old.keep.max);
  s.keep.parts = [{ slot: 7, kind: 'round', floors: 2, built: 1, fresh: false, paid: {} }]; s.attack = 1; s.clock = 0.01; let shots = 0; for (let i = 0; i < 6000 && !s.lost; i++) { s.step(1 / 30); shots += s.shots.filter((q) => q.kind === 'arrow' && !q.foe).length; } ok('round towers shoot at night', shots > 0);
}
{ // a gate in a new wall, a ruin, and rebuilding it
  const land = new Land(MAPS.vale), s = new Sim(land, 1, all, undefined, 1); s.res = { gold: 5000, wood: 5000, stone: 5000, essence: 500 };
  ok('a wall goes up', !!s.addWall(-14, 26, 14, 26, 1)); const n = s.structs.size; ok('a gate splits it', !!s.addGate(0, 26) && s.structs.size > n);
  const w = [...s.structs.values()].find((q) => q.type === 'wall')!; w.built = 1; w.hp = 0; w.ruin = true; ok('a ruin can be rebuilt', !!s.rebuild(w) && !w.ruin);
  s.res = { gold: 500, wood: 500, stone: 500, essence: 0 }; const gold = s.res.gold, t = s.addBuild('garden' as FeatureKind, 18, 0, 0); ok('a garden costs', !!t && s.res.gold < gold); if (t) { s.sell(t); ok('undo gives it all back', s.res.gold === gold); }
}
console.log(bad ? `${bad} wrong` : 'all right'); process.exit(bad ? 1 : 0);
