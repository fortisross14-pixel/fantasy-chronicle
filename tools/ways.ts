// Both ways of every level 3 tower against the same enemies: npm run ways. Numbers are harm done in 40 seconds, and what a wall beside them lost.
import { FIRST, FOES, LEVELS, levelOf, type FoeKind, type Unlock } from '../src/game/data';
import { FORK } from '../src/game/loop';
import { Sim } from '../src/game/sim';
import { Land } from '../src/world/land';
import { MAPS } from '../src/world/maps';
const all = new Set<Unlock>([...FIRST, ...LEVELS.flatMap((l) => l.gift)]), land = new Land(MAPS[levelOf(3).map]);
const FIELD: Record<string, [FoeKind, number][]> = { crowd: [['goblin', 24], ['orc', 14]], armour: [['orc_brute', 8], ['dark_knight', 5]], giants: [['troll', 8]], flyers: [['gargoyle', 14]] };
for (const k of Object.keys(FORK) as (keyof typeof FORK)[]) for (const way of [undefined, ...FORK[k]]) {
  const out: string[] = [];
  for (const [name, l] of Object.entries(FIELD)) {
    const s = new Sim(land, 3, all, undefined, 5, 1); s.res = { gold: 9e5, wood: 9e5, stone: 9e5, essence: 9e5 }; s.keep.level = 3; s.freed = 90; const g = land.map.gates[0], a = Math.atan2(g.x, g.z), P = (r: number, q: number): [number, number] => [Math.sin(a) * r + Math.cos(a) * q, Math.cos(a) * r - Math.sin(a) * q];
    s.addWall(...P(34, -14), ...P(34, 14), 2); for (const q of [-9, 0, 9]) for (let i = 0; i < 8 && !s.addTower(k, ...P(34 - i, q)); i++); s.addTower('archer', ...P(20, 16)); s.addTower('archer', ...P(20, -16));
    for (const t of s.structs.values()) { if (t.type === 'tower' && t.kind === k) { t.level = 3; t.mastery = way; t.max = t.hp = s.strength(t); } t.built = 1; t.hp = t.max; }
    s.phase = 'night'; for (const [f, n] of l) for (let i = 0; i < n; i++) s.call(f, ...P(50 + i * 0.7, ((i * 7) % 15) - 7), k === 'mangonel' || k === 'ember' || k === 'ballista' ? 3 : 2); for (const u of s.foes) { u.max *= 1.5; u.hp = u.max; } void FOES; const all0 = [...s.foes], hp = all0.reduce((q, u) => q + u.hp, 0), full = s.keep.hp + [...s.structs.values()].reduce((q, t) => q + t.hp, 0);
    let t = 0; for (; t < 45 && s.foes.some((f) => !f.dead); t += 0.05) { s.keep.hp = Math.max(s.keep.hp, 200); s.step(0.05); }
    out.push(`${name} ${Math.round((1 - all0.reduce((q, u) => q + (u.dead ? 0 : u.hp), 0) / hp) * 100)}% in ${t.toFixed(0)}s, lost ${Math.round(full - s.keep.hp - [...s.structs.values()].reduce((q, t) => q + t.hp, 0))}`);
  }
  console.log(`${k.padEnd(9)} ${String(way ?? 'none').padEnd(10)} ${out.join(' | ')}`);
}
