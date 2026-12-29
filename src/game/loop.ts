import type { TowerKind } from '../castle/towers';
import type { Hurt } from './data';
import type { Sim } from './sim';

/** What ties one day to the next: answers of the enemy, spoils at dawn, guests, masteries and plans. See docs/LOOPS.md. */

// ------------------------------------------------------------ the enemy answers
export type Answer = 'shields' | 'loose' | 'hexed' | 'sappers' | 'flank';
export interface AnswerDef { name: string; line: string; way: string; pic: string; /** the harm it blunts */ blunts?: Hurt[] }
export const ANSWERS: Record<Answer, AnswerDef> = {
  shields: { name: 'Shields', line: 'Your arrows did most of the work, so half of them carry shields.', way: 'Bolts, stones, magic or swords.', pic: 'foe/orc_brute', blunts: ['pierce'] },
  loose: { name: 'Loose ranks', line: 'Your engines did most of the work, so half of them walk wide apart.', way: 'Arrows, magic or swords.', pic: 'foe/goblin', blunts: ['heavy'] },
  hexed: { name: 'Cold iron', line: 'Your magic did most of the work, so half of them wear cold iron.', way: 'Arrows, bolts and stones.', pic: 'foe/dark_knight', blunts: ['magic', 'fire', 'frost'] },
  sappers: { name: 'Sappers', line: 'Your walls held, so they bring kegs for them.', way: 'Shoot them early, or meet them outside.', pic: 'foe/sapper' },
  flank: { name: 'The weak side', line: 'One side is far stronger, so the main blow comes at the other.', way: 'Even out your towers, or keep riders ready.', pic: 'foe/wolf_rider' },
};
/** What is left of a strike that an answer blunts. */
export const BLUNT = 0.42;

// ------------------------------------------------------------ spoils at dawn
export interface SpoilDef { name: string; line: (s: Sim) => string; pic: string; weight: (s: Sim) => number; take: (s: Sim) => void }
const bigger = (s: Sim) => s.level * 14 + s.attack * 16 + s.bounty * 40;
export const SPOILS: Record<string, SpoilDef> = {
  stone: { name: 'Their siege stones', line: (s) => `${90 + bigger(s)} stone`, pic: 'build/quarry', weight: () => 1.2, take: (s) => s.gain({ stone: 90 + bigger(s) }) },
  wagons: { name: 'Their wagons', line: (s) => `${130 + bigger(s)} wood and ${60 + bigger(s)} gold`, pic: 'build/lumber', weight: (s) => (s.res.wood > s.cap * 0.5 ? 0.1 : 1), take: (s) => s.gain({ wood: 130 + bigger(s), gold: 60 + bigger(s) }) },
  captive: { name: 'A captive who talks', line: () => 'Shows every road tonight. A fifth of them never arrive.', pic: 'foe/goblin', weight: () => 1, take: (s) => { s.talk(); s.thin(0.8); } },
  freed: { name: 'Freed prisoners', line: () => '3 people join you for good', pic: 'build/house', weight: (s) => (s.people.have - s.people.used < 4 ? 1.4 : 0.6), take: (s) => { s.freed += 3; } },
  hands: { name: 'A quiet morning', line: () => 'Everything goes up twice as fast today', pic: 'unit/mason', weight: () => 0.7, take: (s) => { s.blessed = s.time + 150; } },
  edges: { name: 'Their whetstones', line: () => 'Towers and soldiers hit a fifth harder tonight', pic: 'build/smith', weight: () => 0.8, take: (s) => { s.honed = s.attack; } },
  shards: { name: 'Charms and bones', line: (s) => `${25 + s.level * 4} essence`, pic: 'build/arcanum', weight: (s) => (s.has.has('build:arcanum') ? 1 : 0), take: (s) => s.gain({ essence: 25 + s.level * 4 }) },
  stores: { name: 'Burn their stores', line: (s) => `They must do without: ${ANSWERS[s.answers[0]?.id ?? 'shields'].name.toLowerCase()}`, pic: 'foe/sapper', weight: (s) => (s.answers.length ? 0.7 : 0), take: (s) => { s.answers = s.answers.slice(1); s.remake(); } },
  masons: { name: 'Their own masons', line: (s) => { const n = Math.min(4, s.ruins.length); return n === 1 ? 'They rebuild your ruin for free' : `They rebuild ${n} ruins for free`; }, pic: 'wall/2', weight: (s) => Math.min(4, s.ruins.length) * 0.4, take: (s) => { for (const q of [...s.ruins].sort((a, b) => b.level * b.max - a.level * a.max).slice(0, 4)) s.rebuild(q, true); } },
};

// ------------------------------------------------------------ guests
export interface GuestDef { name: string; line: string; pic: string }
export const GUESTS: Record<string, GuestDef> = {
  mason: { name: 'Master mason', line: 'Mending at night takes half the wood.', pic: 'unit/mason' },
  falconer: { name: 'Falconer', line: 'No hidden roads, no hidden plans, and towers see through fog.', pic: 'unit/archer' },
  abbess: { name: 'Abbess', line: 'Soldiers who fall are back at midnight, not at dawn.', pic: 'build/chapel' },
  captain: { name: 'Captain of the watch', line: 'Every tower needs one person less, but never none.', pic: 'unit/swordsman' },
  bard: { name: 'Bard', line: 'You choose from one spoil more every dawn.', pic: 'unit/hero' },
  architect: { name: 'Architect', line: 'Whatever you pull down gives its full price back.', pic: 'keep/3' },
};
/** Shares of the splendour goal at which somebody asks to stay. */
export const MARKS = [0.5, 1, 1.5];

// ------------------------------------------------------------ masteries
export type Mastery = 'flares' | 'hoardings' | 'chain' | 'net' | 'firepots' | 'rubble' | 'ward' | 'leap' | 'ice' | 'shatter' | 'oil' | 'bellows';
export const MASTERY: Record<Mastery, { name: string; line: string }> = {
  flares: { name: 'Flares', line: 'Marks the strongest foe. Everyone aims at it, and hits it a quarter harder.' },
  hoardings: { name: 'Hoardings', line: 'Also drops stones on whoever stands at its foot.' },
  chain: { name: 'Chain bolt', line: 'Pins trolls and other giants for two seconds.' },
  net: { name: 'Nets', line: 'Pulls flyers down, where everyone can hit them.' },
  firepots: { name: 'Fire pots', line: 'The ground burns where they fall.' },
  rubble: { name: 'Rubble', line: 'Leaves broken ground that nobody crosses quickly.' },
  ward: { name: 'Ward', line: 'Walls and towers near it take a third less harm.' },
  leap: { name: 'Long leap', line: 'Lightning jumps three times more, and further.' },
  ice: { name: 'Black ice', line: 'Slows them to almost nothing.' },
  shatter: { name: 'Shatter', line: 'Slowed foes break when they are nearly dead.' },
  oil: { name: 'Oil ditch', line: 'The ground below keeps burning.' },
  bellows: { name: 'Bellows', line: 'Half as far again, in a narrow flame.' },
};
export const FORK: Record<TowerKind, [Mastery, Mastery]> = { archer: ['flares', 'hoardings'], ballista: ['chain', 'net'], mangonel: ['firepots', 'rubble'], mage: ['ward', 'leap'], frost: ['ice', 'shatter'], ember: ['oil', 'bellows'] };
/** To learn the other way later, or one at all in a tower from an older castle. */
export const RELEARN = { gold: 180 };

// ------------------------------------------------------------ plans, bought with crowns
export interface PlanDef { name: string; line: string; but: string; crowns: number; pic: string }
export const PLANS: Record<string, PlanDef> = {
  ring: { name: 'Old ring', line: 'A ruined stone wall stands around the hill. Rebuild it for half, or clear it for stone.', but: 'It decides where your walls go.', crowns: 2, pic: 'wall/2' },
  trade: { name: 'River trade', line: 'The market stands from the first day.', but: 'No gold mines.', crowns: 2, pic: 'build/market' },
  road: { name: 'Bad roads', line: 'They come by one road only, for the first half.', but: 'Then by one more than usual.', crowns: 2, pic: 'foe/ram' },
  exiles: { name: 'Exiles', line: 'Two squads of bowmen are with you from the start.', but: 'Homes for 4 people fewer.', crowns: 3, pic: 'unit/archer' },
  fires: { name: 'Watch fires', line: 'Every road is shown, and fog never blinds you.', but: 'They always find your weakest side.', crowns: 3, pic: 'part/lantern' },
  hermit: { name: 'The hermit', line: 'Mage towers and 160 essence from the first day.', but: 'You start with half the stone.', crowns: 3, pic: 'tower/mage1' },
  abbey: { name: 'Abbey land', line: 'A chapel stands from the first day, and guests ask to stay at a third less splendour.', but: 'No gold for enemies who fall.', crowns: 4, pic: 'build/chapel' },
  forest: { name: 'Crown forest', line: 'Palisades and wooden gates are free.', but: 'Stone walls cost a third more.', crowns: 4, pic: 'wall/1' },
};
/** How many plans come along to a castle. */
export const handSize = (done: Record<string, number>) => 2 + (done[5] ? 1 : 0) + (done[10] ? 1 : 0);
/** Crowns are never stored: won minus spent, so that the two cannot drift apart. */
export const crowns = (done: Record<string, number>, plans: string[]) => Object.values(done).reduce((a, n) => a + n, 0) - plans.reduce((a, p) => a + (PLANS[p]?.crowns ?? 0), 0);
