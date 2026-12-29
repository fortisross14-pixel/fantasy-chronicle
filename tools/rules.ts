import { buried, cling, joined, tidy, TOP, units, type PartKind, type Shape } from '../src/castle/parts';
// Checks the rules without a screen: npm test
import { BUILDS, crewOf, FIRST, FULL, PARTS, LEVELS, levelOf, ranked, TOWERS, TROOPS, POWERS, RES, type Unlock } from '../src/game/data';
import type { FeatureKind } from '../src/castle/plan';
import { full, Sim, type Save } from '../src/game/sim';
import { fromKey, keyOf } from '../src/game/store';
import { showcase } from '../src/game/showcase';
import { cellAt } from '../src/game/nav';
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
  const finite = [...two.foes, ...two.men].every((u) => Number.isFinite(u.x + u.y + u.z + u.hp)); ok(`${name}: a night runs after loading`, (two.phase !== 'day' || two.stats.nights > sim.stats.nights) && finite, `${two.phase}, ${two.stats.nights} nights, ${two.stats.kills} fallen`);
}
{ // the Yard, and one step back
  const land = new Land(MAPS[LEVELS[0].map]), y = new Sim(land, 1, new Set(FIRST), undefined, 1, 0, true), res = JSON.stringify(y.res), gates = land.map.gates.map((_, i) => i);
  ok('yard: every road is open at first', y.plan.fronts.length === gates.length && y.routes(gates).every((r) => r.grade === 0));
  const r0 = y.routes([0])[0], [px, pz] = r0.pts.find(([x, z]) => Math.hypot(x, z) < 34)!, shape = () => JSON.stringify([...y.structs.values()].map((s) => [s.type, s.kind, s.level, s.x, s.z, s.a, s.b, s.post, s.parts?.length]).sort()) + JSON.stringify([...y.posts.values()].map((p) => [p.id, p.x, p.z]).sort()) + [...y.nav.occ].map((o) => (o ? 1 : 0)).join('') + land.trees.map((t) => +t.alive).join('');
  let at: [number, number] | null = null; for (let i = 0; i < 400 && !at; i++) { const a = i * 2.4, r = 4 + i * 0.05, x = px + Math.sin(a) * r, z = pz + Math.cos(a) * r; if (!y.whyNotTower('archer', x, z, 0, 0)) at = [x, z]; }
  const zero = shape(), dream = y.imagine([{ type: 'tower', kind: 'archer', level: 1, x: at![0], z: at![1] }], () => y.routes([0])[0].guard); ok('yard: a tower can be imagined', dream > r0.guard && shape() === zero && Math.abs(y.routes([0])[0].guard - r0.guard) < 1e-6);
  const t = y.remember(() => y.addTower('archer', at![0], at![1]))!; for (let i = 0; i < 15; i++) y.step(1 / 30); ok('yard: it stands in half a second and costs nothing', t.built === 1 && JSON.stringify(y.res) === res); const one = shape();
  const L = (x: number, z: number, u: number, v: number) => y.remember(() => y.addWall(x, z, u, v, 2)), n = y.structs.size; let laid = 0; for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, b = ((i + 1) / 10) * 6.283; if (L(Math.sin(a) * 27, Math.cos(a) * 27, Math.sin(b) * 27, Math.cos(b) * 27)) laid++; } ok('yard: walls go up', laid > 5 && y.structs.size > n);
  const w = [...y.structs.values()].find((s) => { if (s.type !== 'wall') return false; const q = y.towerSpot(s.x, s.z); return !y.whyNotTower('archer', q.x, q.z, q.post, q.wall); })!, walls = shape(); ok('yard: a tower on the wall', !!y.remember(() => y.addTower('archer', w.x, w.z))); y.remember(() => { for (const s of [...y.structs.values()]) if (s.type === 'wall') { s.built = 1; } y.sell([...y.structs.values()].find((s) => s.type === 'wall')!); }); const p = y.offerPart('great')!; y.remember(() => y.putPart(p)); for (let i = 0; i < 90; i++) y.step(1 / 30);
  y.remember(() => y.upgrade(y.keep)); ok('yard: the keep can be raised', y.keep.level === 2); y.undo(); ok('one step back: the keep is lower', y.keep.level === 1 && y.keep.hp <= y.keep.max); y.undo(); y.undo(); y.undo(); ok('one step back: tower on a wall, sale and hall', shape() === walls); for (let i = 0; i < laid; i++) y.undo(); ok('one step back: all the walls', shape() === one); y.undo(); ok('one step back: as it was at first', shape() === zero && y.undo() !== null);
  const s2 = new Sim(new Land(MAPS[LEVELS[0].map]), 1, new Set(FIRST), JSON.parse(JSON.stringify(y.save()))); ok('yard: saved as a yard', s2.yard && s2.held); for (let i = 0; i < 9000; i++) s2.step(1 / 10); ok('yard: night never falls', s2.phase === 'day' && !s2.foes.length);
  const c = new Sim(new Land(MAPS[LEVELS[0].map]), 1, new Set(FIRST), undefined, 1), before = { ...c.res }; c.remember(() => c.addTower('archer', at![0], at![1])); const paid = c.res.gold < before.gold; c.undo(); ok('castle: the price comes back, the tree wood does not stay', paid && RES.every((r) => Math.abs(c.res[r] - before[r]) < 1e-6)); c.remember(() => c.addTower('archer', at![0], at![1])); c.clock = 0.01; c.step(1 / 30); ok('castle: no step back once the sun is down', !c.undoable && c.undo() !== null);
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
  const base = (kind: PartKind, o: Partial<Shape> = {}): Shape => ({ ...s.offerPart(kind)!, ...o }), people = s.people.have; ok('a chapel needs a bigger keep', /level 2/.test(s.whyNotPart(base('chapel')) ?? '')); ok('a part must touch the keep', /touch/.test(s.whyNotPart(base('great', { x: 0, z: 14 })) ?? '')); ok('and not sink into it', /one place/.test(s.whyNotPart(base('great', { x: 0, z: 3 })) ?? ''));
  const hall = s.putPart(base('great'))!, tw = s.putPart(base('square'))!; ok('a hall and a tower go up', !!hall && !!tw && hall.id !== tw.id); ok('a new hall is empty until it stands', s.people.have === people); const hp = s.keep.max; run(20); ok('a great hall gives homes', s.people.have === people + PARTS.great.each && hall.built === 1); ok('a strong tower gives strength', s.keep.max === hp + PARTS.square.each && Math.abs(s.keep.hp - s.keep.max) < 1);
  ok('a small keep has small parts', /bigger keep/.test(s.whyNotPart({ ...hall, floors: 4 }, hall) ?? '')); s.res.gold = 9e4; s.res.wood = 9e4; s.res.stone = 9e4; ok('a small keep carries three', !!s.putPart(base('store')) && /Raise the keep/.test(s.whyNotPart(base('round')) ?? '')); run(20); ok('the keep can be raised', s.upgrade(s.keep)); run(60);
  { const c = (o: Partial<Shape>) => s.partCost({ ...hall, ...o }).wood!; ok('every floor costs more than the last', [2, 3, 4, 5].every((f) => c({ floors: f + 1 }) - c({ floors: f }) > c({ floors: f }) - c({ floors: f - 1 }))); ok('every metre costs more than the last', [12, 14, 16, 18].every((w) => c({ w: w + 2 }) - c({ w }) > c({ w }) - c({ w: w - 2 }))); const g = (w: number) => units({ ...hall, w }); ok('and gives more', g(12) > g(10) && g(20) > g(12)); }
  const homes = s.people.have, big = tidy({ ...hall, w: 13, floors: 2 }, 2); ok('a hall can grow', !!s.putPart(big, hall) && s.people.have === homes && hall.w > 12); run(40); ok('and then holds more', s.people.have === homes - 5 + Math.round(5 * units(big)), `${homes} ${s.people.have}`);
  ok('a chapel makes essence', !!s.putPart(base('chapel'))); run(20); ok('  once it stands', s.income.essence === PARTS.chapel.each); ok('battlements replace the roof', !!s.putPart(base('battle')) && s.parts.filter((p) => p.id === TOP).length === 1 && !s.putPart(base('battle'))); run(20);
  { // turned, moved, on top of others, and in the way
    const t0 = s.parts.find((p) => p.kind === 'store')!, turned = cling({ ...t0, ry: t0.ry + Math.PI / 6 }, s.parts.filter((p) => p !== t0)); ok('a hall can be turned', !!s.putPart(turned, t0) && s.partOf(t0.id)!.ry === turned.ry); run(20);
    for (let i = 0; i < 40; i++) { const a = i * 0.7, others = s.parts.filter((p) => p !== tw), q = cling({ ...tw, x: Math.sin(a) * 25, z: Math.cos(a) * 25 }, others); if (buried(q, others) || !joined([...others, q])) { ok(`slides round the building ${i}`, false, `${q.x} ${q.z}`); break; } } ok('a tower slides all the way round', true);
    const far = cling({ kind: 'round', x: hall.x + hall.w, z: hall.z + 1, ry: 0, w: 4.8, d: 4.8, floors: 1 }, s.parts); s.res = { gold: 5000, wood: 5000, stone: 5000, essence: 500 }; const leaf = s.putPart(far); ok('a tower at the end of a hall', !!leaf, s.whyNotPart(far) ?? ''); const [x, z] = s.outward(far.x, far.z); ok('  covers the ground', s.gap(s.keep, x, z) === 0 && s.nav.occ[cellAt(x, z)] === s.keep.id); run(20);
    if (leaf && !joined(s.parts.filter((p) => p !== hall))) ok('what others lean on stays', !!s.whyNotDrop(hall)); s.keep.level = 5; const wide = tidy({ ...hall, w: 20 }, 5), [bx, bz] = s.outward(hall.x + 13 * Math.cos(hall.ry), hall.z - 13 * Math.sin(hall.ry)); s.res = { gold: 5000, wood: 5000, stone: 5000, essence: 500 }; if (leaf) s.dropPart(leaf);
    const b = s.addBuild('statue', bx, bz, 0); s.res = { gold: 5000, wood: 5000, stone: 5000, essence: 500 }; const longer = { ...wide, w: 26.7, x: hall.x, z: hall.z }; ok('something in the way stops it', !b || /Statue/.test(s.whyNotPart(longer, hall) ?? ''), `${!!b} ${s.whyNotPart(longer, hall)}`); if (b) s.sell(b); const w0 = s.res.wood; ok('smaller gives something back', !!s.putPart({ ...hall, floors: 1 }, hall) && s.res.wood > w0); run(30); ok('no part is stuck', s.parts.every((p) => p.id === TOP || !buried(p, s.parts.filter((q) => q !== p)))); ok('nobody is walled in', [...s.men].every((m) => s.gap(s.keep, m.x, m.z) > 0)); s.keep.level = 2; s.setParts([...s.parts]);
  }
  const a = JSON.parse(JSON.stringify(s.save())) as Save, t = mk(a); ok('the parts are saved', JSON.stringify(t.parts) === JSON.stringify(s.parts) && t.keep.max === s.keep.max); s.res.gold = 0; { const why = s.whyNotDrop(tw); ok('pulled down', s.dropPart(tw) && !s.partOf(tw.id) && s.keep.max === t.keep.max - PARTS.square.each, `${why} ${s.keep.max} ${t.keep.max}`); }
  for (let l = 1; l <= 5; l++) { const f = full(l); ok(`the finished keep ${l} holds together`, joined(f) && f.every((p) => p.id === TOP || (!buried(p, f.filter((q) => q !== p)) && JSON.stringify(tidy(p, l)) === JSON.stringify(p))), f.filter((p) => p.id && (buried(p, f.filter((q) => q !== p)) || JSON.stringify(tidy(p, l)) !== JSON.stringify(p))).map((p) => p.kind).join()); }
  for (const q of a.structs) if (q.type === 'keep') { delete q.parts; q.level = 4; } const old = mk(a); ok('castles from before get a finished keep', old.parts.length === FULL[3].length && old.keep.hp <= old.keep.max);
  s.keep.parts = [{ id: 1, kind: 'round', x: 6.5, z: 6.5, ry: 0, w: 4.8, d: 4.8, floors: 2, done: 2, built: 1, fresh: false, paid: {} }]; s.attack = 1; s.clock = 0.01; let shots = 0; for (let i = 0; i < 6000 && !s.lost; i++) { s.step(1 / 30); shots += s.shots.filter((q) => q.kind === 'arrow' && !q.foe).length; } ok('round towers shoot at night', shots > 0);
}
{ // a gate in a new wall, a ruin, and rebuilding it
  const land = new Land(MAPS.vale), s = new Sim(land, 1, all, undefined, 1); s.res = { gold: 5000, wood: 5000, stone: 5000, essence: 500 };
  ok('a wall goes up', !!s.addWall(-14, 26, 14, 26, 1)); const n = s.structs.size; ok('a gate splits it', !!s.addGate(0, 26) && s.structs.size > n);
  const w = [...s.structs.values()].find((q) => q.type === 'wall')!; w.built = 1; w.hp = 0; w.ruin = true; ok('a ruin can be rebuilt', !!s.rebuild(w) && !w.ruin);
  s.res = { gold: 500, wood: 500, stone: 500, essence: 0 }; const gold = s.res.gold, t = s.addBuild('garden' as FeatureKind, 18, 0, 0); ok('a garden costs', !!t && s.res.gold < gold); if (t) { s.sell(t); ok('undo gives it all back', s.res.gold === gold); }
}
{ // the three ranks
  ok('Squire is the castle as told', LEVELS.every((_, i) => ranked(i + 1, 0) === LEVELS[i]) && ranked(0, 2) === levelOf(0));
  ok('each rank is harder than the last', LEVELS.every((l, i) => { const [k, g] = [ranked(i + 1, 1), ranked(i + 1, 2)]; return l.size < k.size && k.size < g.size && l.strong < k.strong && k.strong < g.strong && g.pool.length === l.pool.length && g.fronts[0][0] === 1; }));
  ok('keys go both ways', ['0', '3', '10', '3r1', '10r2'].every((k) => keyOf(...fromKey(k)) === k));
  for (const lv of [1, 4, 10]) {
    const land = new Land(MAPS[levelOf(lv).map]), mk = (save?: Save) => new Sim(land, lv, all, save, 1, save ? undefined : 2), s = mk(), g = s.def.guest!, p = s.makePlan(g.at), l = s.makePlan(s.def.attacks);
    ok(`castle ${lv}: an old enemy halfway`, p.boss === g.boss && !p.last && l.last && l.boss === s.def.boss && !s.makePlan(1).boss);
    ok(`castle ${lv}: the rank is saved`, mk(JSON.parse(JSON.stringify(s.save())) as Save).rank === 2);
    const slay = (n: number) => { s.attack = n; s.plan = s.makePlan(n); s.horn(); for (let i = 0; i < 6000 && !s.boss; i++) { s.keep.hp = s.keep.max; for (const f of s.foes) if (!f.boss) s.hurt(f, 1e6, 'magic'); s.step(0.05); } const b = s.boss; if (b) s.hurt(b, 1e7, 'magic'); return b; };
    const b = slay(g.at); ok(`castle ${lv}: beating the guest wins nothing yet`, !!b && !s.won); for (let i = 0; i < 400 && s.phase !== 'day'; i++) s.step(0.05); ok(`castle ${lv}: the day comes after`, s.phase === 'day' && s.attack === g.at + 1); slay(s.def.attacks); ok(`castle ${lv}: the last boss wins it`, s.won);
  }
}
{ // people in towers, wood for mending, the horn
  const s = new Sim(new Land(MAPS[LEVELS[0].map]), 1, all); s.res = { gold: 9000, wood: 5000, stone: 9000, essence: 900 }; const go = (n: number) => { for (let i = 0; i < n * 20; i++) { s.step(0.05); s.events.length = 0; } }, free = () => s.people.have - s.people.used;
  const f0 = free(), t = (() => { for (let i = 0; i < 400; i++) { const a = i * 2.4, r = 14 + (i % 20), q = s.addTower('archer', Math.sin(a) * r, Math.cos(a) * r); if (q) return q; } return null; })()!; ok('a tower takes its crew', !!t && free() === f0 - crewOf('archer'));
  s.keep.level = 3; t.built = 1; const f1 = free(); ok('a higher tower takes one more', s.upgrade(t) && free() === f1 - 1);
  let n = 0; for (let i = 0; i < 900 && s.addTower('ballista', Math.sin(i * 2.4) * (12 + (i % 60)), Math.cos(i * 2.4) * (12 + (i % 60))) !== undefined; i++) n = i; void n; ok('no crew, no tower', free() >= 0 && free() < 2 && [...s.structs.values()].some((q) => q.kind === 'ballista'), `${free()} free`);
  t.built = 1; ok('and no raising either', free() > 0 || /hand/.test(s.next(t)?.why ?? ''), s.next(t)?.why ?? 'none');
  for (const q of s.structs.values()) { q.built = 1; q.hp = q.max; } ok('masons do not work for nothing', /broken/.test(s.cast('masons', t.x, t.z) ?? '')); const w = s.res.wood; t.hp = t.max * 0.2; const m = s.mending(t.x, t.z); ok('mending costs wood', !s.cast('masons', t.x, t.z) && m.wood > 0 && Math.abs(w - s.res.wood - m.wood) < 0.01 && Math.abs(t.hp / t.max - 0.7) < 0.01);
  s.wait = {}; s.res.wood = 5; t.hp = t.max * 0.2; ok('with little wood they mend a little', !s.cast('masons', t.x, t.z) && s.res.wood < 0.01 && t.hp > t.max * 0.2 && t.hp < t.max * 0.5);
  const g = s.res.gold, dare = s.dare; ok('the horn promises stone, not gold', s.horn() === dare && dare > 0 && s.res.gold === g); const kept = new Sim(new Land(MAPS[LEVELS[0].map]), 1, all, s.save()); ok('the promise is kept over a break', kept.early === dare);
  s.attack = 1; for (let i = 0; i < 9000 && s.phase !== 'dawn'; i++) { for (const f of s.foes) if (!f.dead) s.hurt(f, 1e6, 'magic'); s.step(0.05); } ok('and paid at dawn', s.phase === 'dawn' && (s.tribute.stone ?? 0) >= dare + 38 && s.early === 0, `${s.tribute.stone} ${dare}`); void go;
}
console.log(bad ? `${bad} wrong` : 'all right'); process.exit(bad ? 1 : 0);
