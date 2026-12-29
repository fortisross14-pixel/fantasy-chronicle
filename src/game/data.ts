import type { CrownKind, PartKind, TurretKind, WingKind } from '../castle/parts';
import type { FeatureKind } from '../castle/plan';
import type { TowerKind } from '../castle/towers';

export type Res = 'gold' | 'wood' | 'stone' | 'essence';
export type Bag = Partial<Record<Res, number>>;
export const RES: Res[] = ['gold', 'wood', 'stone', 'essence'];
export const RES_NAME: Record<Res, string> = { gold: 'Gold', wood: 'Wood', stone: 'Stone', essence: 'Essence' };
export const times = (b: Bag, k: number): Bag => { const o: Bag = {}; for (const r of RES) if (b[r]) o[r] = Math.round(b[r]! * k); return o; };
export const plus = (a: Bag, b: Bag): Bag => { const o: Bag = { ...a }; for (const r of RES) if (b[r]) o[r] = (o[r] ?? 0) + b[r]!; return o; };

/** What strikes: arrows and blades are blunted by armour, magic is not. */
export type Hurt = 'blade' | 'pierce' | 'heavy' | 'magic' | 'fire' | 'frost';

export interface TowerLevel { range: number; min?: number; every: number; dmg: number; shots?: number; splash?: number; hp: number; cost: Bag }
export interface TowerDef { name: string; line: string; hurt: Hurt; air: boolean; ground: boolean; shotY: [number, number, number]; levels: [TowerLevel, TowerLevel, TowerLevel] }
export const TOWERS: Record<TowerKind, TowerDef> = {
  archer: { name: 'Archer tower', line: 'Quick arrows at anything, on the ground or in the air.', hurt: 'pierce', air: true, ground: true, shotY: [8, 11, 14], levels: [
    { range: 27, every: 1.0, dmg: 13, shots: 2, hp: 480, cost: { wood: 50, stone: 40, gold: 40 } }, { range: 31, every: 0.85, dmg: 17, shots: 3, hp: 900, cost: { wood: 60, stone: 110, gold: 90 } }, { range: 35, every: 0.75, dmg: 24, shots: 4, hp: 1500, cost: { wood: 90, stone: 230, gold: 270 } }] },
  ballista: { name: 'Ballista', line: 'One great bolt that goes through a whole line. Made for trolls.', hurt: 'heavy', air: true, ground: true, shotY: [8, 10, 12], levels: [
    { range: 38, every: 3.0, dmg: 95, hp: 520, cost: { wood: 80, stone: 60, gold: 100 } }, { range: 42, every: 2.7, dmg: 165, hp: 950, cost: { wood: 100, stone: 130, gold: 170 } }, { range: 47, every: 2.4, dmg: 270, hp: 1600, cost: { wood: 140, stone: 260, gold: 400 } }] },
  mangonel: { name: 'Mangonel', line: 'Hurls stone into crowds. Cannot hit what is close, or what flies.', hurt: 'heavy', air: false, ground: true, shotY: [8, 9, 10], levels: [
    { range: 46, min: 13, every: 5.2, dmg: 62, splash: 5.5, hp: 560, cost: { wood: 100, stone: 110, gold: 110 } }, { range: 50, min: 13, every: 4.8, dmg: 108, splash: 6.2, hp: 1000, cost: { wood: 120, stone: 190, gold: 190 } }, { range: 55, min: 13, every: 4.3, dmg: 180, splash: 7, hp: 1700, cost: { wood: 170, stone: 330, gold: 450 } }] },
  mage: { name: 'Mage tower', line: 'Lightning that leaps from one foe to the next. Armour does not help them.', hurt: 'magic', air: true, ground: true, shotY: [11, 14, 17], levels: [
    { range: 29, every: 2.0, dmg: 46, shots: 3, hp: 440, cost: { stone: 110, gold: 90, essence: 40 } }, { range: 32, every: 1.8, dmg: 72, shots: 4, hp: 820, cost: { stone: 190, gold: 160, essence: 70 } }, { range: 36, every: 1.6, dmg: 112, shots: 5, hp: 1350, cost: { stone: 330, gold: 390, essence: 130 } }] },
  frost: { name: 'Frost spire', line: 'Does little harm but slows everything near it to a crawl.', hurt: 'frost', air: true, ground: true, shotY: [10, 13, 16], levels: [
    { range: 24, every: 2.2, dmg: 12, splash: 24, hp: 460, cost: { stone: 90, gold: 80, essence: 40 } }, { range: 27, every: 2.0, dmg: 20, splash: 27, hp: 860, cost: { stone: 160, gold: 140, essence: 70 } }, { range: 31, every: 1.8, dmg: 32, splash: 31, hp: 1400, cost: { stone: 290, gold: 340, essence: 120 } }] },
  ember: { name: 'Ember tower', line: 'A furnace that sprays fire over the ground below. Short reach, terrible heat.', hurt: 'fire', air: false, ground: true, shotY: [7, 8, 9], levels: [
    { range: 18, every: 0.5, dmg: 13, splash: 4, hp: 620, cost: { wood: 90, stone: 120, gold: 110, essence: 20 } }, { range: 20, every: 0.45, dmg: 20, splash: 4.5, hp: 1100, cost: { wood: 110, stone: 210, gold: 190, essence: 40 } }, { range: 23, every: 0.4, dmg: 30, splash: 5, hp: 1850, cost: { wood: 150, stone: 340, gold: 430, essence: 80 } }] },
};

/** Who stands in a tower: heavy engines and magic take more hands, and every level one more. */
const CREW: Record<TowerKind, number> = { archer: 1, ballista: 2, mangonel: 2, mage: 2, frost: 2, ember: 2 };
export const crewOf = (k: TowerKind, level = 1) => CREW[k] + level - 1;

/** Walls: price per metre, strength per stretch. */
export const WALLS: Record<1 | 2 | 3, { name: string; hp: number; per: Bag; up: Bag; gate: Bag; gateHp: number }> = {
  1: { name: 'Palisade', hp: 300, per: { wood: 3 }, up: {}, gate: { wood: 60 }, gateHp: 420 },
  2: { name: 'Stone wall', hp: 950, per: { stone: 5, wood: 1 }, up: { stone: 5 }, gate: { stone: 110, wood: 40 }, gateHp: 1250 },
  3: { name: 'Great wall', hp: 2200, per: { stone: 11, gold: 3, wood: 1 }, up: { stone: 7, gold: 3 }, gate: { stone: 260, gold: 120, wood: 40 }, gateHp: 2900 },
};

export interface KeepLevel { hp: number; cost: Bag; people: number; store: number }
export const KEEPS: KeepLevel[] = [
  { hp: 1500, cost: {}, people: 10, store: 900 },
  { hp: 2600, cost: { wood: 200, stone: 180, gold: 140 }, people: 16, store: 1500 },
  { hp: 4200, cost: { wood: 280, stone: 440, gold: 320 }, people: 24, store: 2400 },
  { hp: 6400, cost: { wood: 380, stone: 800, gold: 680, essence: 50 }, people: 34, store: 3600 },
  { hp: 9500, cost: { wood: 600, stone: 1500, gold: 1400, essence: 140 }, people: 46, store: 5600 },
];

/** The parts of the main building. `each` is what one floor gives. */
export interface PartDef { name: string; line: string; cost: Bag; /** keep level needed */ from: number; each: number; splendour: number; gain: (n: number) => string }
export const PARTS: Record<PartKind, PartDef> = {
  great: { name: 'Great hall', line: 'Long tables, warm beds.', cost: { wood: 110, stone: 90, gold: 40 }, from: 1, each: 5, splendour: 6, gain: (n) => `Homes for ${n} more` },
  store: { name: 'Storehall', line: 'Timber lofts over a stone cellar.', cost: { wood: 100, stone: 50 }, from: 1, each: 450, splendour: 3, gain: (n) => `Room for ${n} more of everything` },
  guard: { name: 'Guard hall', line: 'Thick walls, sharp swords.', cost: { wood: 60, stone: 130, gold: 80 }, from: 1, each: 8, splendour: 4, gain: (n) => `Soldiers hit ${n}% harder` },
  chapel: { name: 'Chapel', line: 'Light through a rose of glass.', cost: { wood: 60, stone: 130, gold: 90 }, from: 2, each: 5, splendour: 11, gain: (n) => `${n} essence a minute` },
  treasury: { name: 'Treasury', line: 'A golden dome over a heavy door.', cost: { wood: 40, stone: 170, gold: 120 }, from: 2, each: 13, splendour: 8, gain: (n) => `${n} gold a minute` },
  library: { name: 'Library', line: 'Old books on how arrows fly.', cost: { wood: 110, stone: 140, gold: 130 }, from: 3, each: 4, splendour: 9, gain: (n) => `Towers hit ${n}% harder` },
  royal: { name: 'Royal rooms', line: 'Marble arches and bay windows.', cost: { wood: 90, stone: 180, gold: 200 }, from: 3, each: 0, splendour: 24, gain: () => '' },
  round: { name: 'Round tower', line: 'Archers under a pointed roof.', cost: { wood: 60, stone: 90, gold: 40 }, from: 1, each: 1, splendour: 5, gain: (n) => `${n} ${n === 1 ? 'archer shoots' : 'archers shoot'} from it` },
  square: { name: 'Strong tower', line: 'The last place to fall.', cost: { wood: 30, stone: 140 }, from: 1, each: 450, splendour: 4, gain: (n) => `${n} more strength` },
  bell: { name: 'Bell tower', line: 'It calls everyone to work.', cost: { wood: 80, stone: 110, gold: 80 }, from: 2, each: 4, splendour: 8, gain: (n) => `Workshops bring ${n}% more` },
  wizard: { name: 'Wizard spire', line: 'Something hums at the top.', cost: { stone: 130, gold: 110, essence: 15 }, from: 2, each: 7, splendour: 9, gain: (n) => `Powers return ${n}% sooner` },
  lantern: { name: 'Lantern tower', line: 'Its fire is seen for miles.', cost: { wood: 40, stone: 130, gold: 130 }, from: 2, each: 0, splendour: 17, gain: () => '' },
  roof: { name: 'Steep roofs', line: 'As every keep begins.', cost: {}, from: 1, each: 0, splendour: 0, gain: () => 'Costs nothing' },
  battle: { name: 'Battlements', line: 'Teeth, turrets and a watch fire.', cost: { wood: 40, stone: 130 }, from: 1, each: 500, splendour: 6, gain: (n) => `${n} more strength` },
  spire: { name: 'Great spire', line: 'You will see it from every road.', cost: { wood: 160, stone: 320, gold: 260 }, from: 3, each: 0, splendour: 38, gain: () => '' },
  dome: { name: 'Golden dome', line: 'Marble columns under gilded copper.', cost: { stone: 480, gold: 620 }, from: 4, each: 0, splendour: 58, gain: () => '' },
};
export const WINGS: WingKind[] = ['great', 'store', 'guard', 'chapel', 'treasury', 'library', 'royal'], TURRETS: TurretKind[] = ['round', 'square', 'bell', 'wizard', 'lantern'], CROWNS: CrownKind[] = ['roof', 'battle', 'spire', 'dome'];
/** How many halls and towers a keep of each level can carry. */
export const ROOM = [3, 6, 9, 12, 16];
/** A finished look for each level: for show castles, and for castles built before the keep came in parts. The turn is in quarters. */
export const FULL: [kind: PartKind, x: number, z: number, turn: number, floors: number, w?: number, d?: number][][] = [
  [['roof', 0, 0, 0, 1]],
  [['roof', 0, 0, 0, 1], ['great', 0, 6.7, 0, 1], ['store', 6.7, 0, 1, 1], ['round', -6.5, 6.5, 0, 1]],
  [['roof', 0, 0, 0, 1], ['great', 0, 6.9, 0, 1, 12.7, 5.2], ['chapel', 6.7, 0, 1, 2], ['round', -7.9, 6.6, 0, 3], ['square', 6.5, -6.5, 0, 1], ['store', -6.7, 0, 3, 1]],
  [['spire', 0, 0, 0, 1], ['great', 0, 6.9, 0, 2, 12.7, 5.2], ['chapel', 6.7, 0, 1, 2], ['royal', -6.7, 0, 3, 2], ['round', -7.9, 6.6, 0, 3, 5.2], ['round', 7.9, 6.6, 0, 2], ['wizard', 6.4, -6.4, 0, 4], ['bell', -6.4, -6.4, 0, 3]],
  [['spire', 0, 0, 0, 1], ['royal', 0, 7, 0, 3, 13.7, 5.4], ['chapel', 6.8, -0.4, 1, 3, 10.7, 5], ['library', 0, -6.7, 2, 2], ['great', -6.8, -0.4, 3, 3, 10.7, 5], ['lantern', 8.4, 6.8, 0, 3, 5], ['wizard', 6.9, -7, 0, 5, 5.2], ['bell', -7, -7, 0, 4, 5.4], ['round', -8.4, 6.8, 0, 4, 5.6]],
];

export type Group = 'defend' | 'work' | 'town' | 'beauty';
export interface BuildDef {
  name: string; line: string; group: Group; cost: Bag; hp: number;
  /** people housed; negative: people who work here */
  people?: number;
  /** earned each minute, first level */
  make?: Bag;
  splendour: number; max?: number;
  /** what each next level costs, as a share of the first */
  up?: [number, number];
  needs?: 'trees' | 'stone' | 'gold';
}
export const BUILDS: Record<FeatureKind, BuildDef> = {
  house: { name: 'House', line: 'Homes for 6 people, who pay a little tax.', group: 'work', cost: { wood: 40, gold: 25 }, hp: 260, people: 6, make: { gold: 7 }, splendour: 3, up: [1.6, 3] },
  lumber: { name: 'Woodcutters', line: 'Wood. Best set among trees.', group: 'work', cost: { wood: 40, gold: 30 }, hp: 260, people: -3, make: { wood: 125 }, splendour: 1, needs: 'trees', up: [2, 4] },
  quarry: { name: 'Quarry', line: 'Stone. Only on grey rock.', group: 'work', cost: { wood: 80, gold: 30 }, hp: 320, people: -4, make: { stone: 80 }, splendour: 1, needs: 'stone', up: [2, 4] },
  mine: { name: 'Gold mine', line: 'Gold. Only on a glittering seam.', group: 'work', cost: { wood: 100, stone: 40 }, hp: 320, people: -4, make: { gold: 62 }, splendour: 1, needs: 'gold', up: [2, 4] },
  farm: { name: 'Farm', line: 'Gold from grain. Wants a flat field.', group: 'work', cost: { wood: 55, gold: 30 }, hp: 260, people: -2, make: { gold: 26 }, splendour: 4, up: [1.6, 3] },
  arcanum: { name: 'Arcanum', line: 'Draws essence from the air, for magic towers and spells.', group: 'work', cost: { wood: 80, stone: 120, gold: 120 }, hp: 420, people: -3, make: { essence: 24 }, splendour: 10, max: 2, up: [1.7, 3.2] },
  market: { name: 'Market', line: 'Trade one thing for another. All gold +12% a level.', group: 'town', cost: { wood: 60, stone: 50, gold: 100 }, hp: 420, people: -2, splendour: 9, max: 1, up: [1.6, 3] },
  store: { name: 'Storehouse', line: 'Room for 700 more of everything a level.', group: 'town', cost: { wood: 70, stone: 60 }, hp: 420, people: -1, splendour: 2, max: 3, up: [1.5, 2.5] },
  barracks: { name: 'Barracks', line: 'Trains swordsmen. Better soldiers with a smithy or a range.', group: 'defend', cost: { wood: 90, stone: 70, gold: 100 }, hp: 640, people: -2, splendour: 6, max: 2, up: [1.7, 3.2] },
  archery: { name: 'Archery range', line: 'Trains bowmen, here and in the barracks. One squad a level.', group: 'defend', cost: { wood: 110, gold: 90 }, hp: 420, people: -2, splendour: 6, max: 2, up: [1.7, 3.2] },
  smith: { name: 'Smithy', line: 'All hit 12% harder a level. Arms pikemen, later knights.', group: 'defend', cost: { wood: 80, stone: 80, gold: 100 }, hp: 420, people: -3, splendour: 4, max: 1, up: [1.7, 3.2] },
  chapel: { name: 'Chapel', line: 'Masons mend twice as fast near it, and it lifts the heart.', group: 'town', cost: { wood: 80, stone: 160, gold: 120 }, hp: 560, people: -1, splendour: 22, max: 1, up: [1.7, 3] },
  well: { name: 'Well', line: 'Puts out fires close by.', group: 'beauty', cost: { stone: 25, wood: 10 }, hp: 120, splendour: 4 },
  lantern: { name: 'Lantern', line: 'Warm light at night.', group: 'beauty', cost: { wood: 5, gold: 10 }, hp: 40, splendour: 2 },
  banner: { name: 'Banner', line: 'Your colours in the wind.', group: 'beauty', cost: { wood: 10, gold: 15 }, hp: 40, splendour: 3 },
  hedge: { name: 'Hedge', line: 'A clipped green line.', group: 'beauty', cost: { gold: 10 }, hp: 40, splendour: 2 },
  topiary: { name: 'Topiary', line: 'A tree with manners.', group: 'beauty', cost: { gold: 15 }, hp: 40, splendour: 3 },
  garden: { name: 'Garden', line: 'Beds of flowers.', group: 'beauty', cost: { gold: 45, wood: 15 }, hp: 80, splendour: 8 },
  statue: { name: 'Statue', line: 'Somebody worth remembering.', group: 'beauty', cost: { stone: 90, gold: 60 }, hp: 200, splendour: 13 },
  fountain: { name: 'Fountain', line: 'Water that leaps for joy.', group: 'beauty', cost: { stone: 140, gold: 110 }, hp: 240, splendour: 22 },
  column: { name: 'Column', line: 'Tall, white, pointless, lovely.', group: 'beauty', cost: { stone: 110, gold: 90 }, hp: 240, splendour: 14 },
  arch: { name: 'Rose arch', line: 'To walk under.', group: 'beauty', cost: { stone: 30, gold: 30 }, hp: 120, splendour: 7 },
};

export type SquadKind = 'swordsman' | 'pikeman' | 'archer' | 'knight' | 'guard';
/** Who is trained where, and what has to stand first. */
export const SQUADS: SquadKind[] = ['swordsman', 'pikeman', 'archer', 'knight', 'guard'];
export const TRAIN: Record<SquadKind, { at: ('barracks' | 'archery')[]; level?: number; needs?: ['smith' | 'archery', number] }> = {
  swordsman: { at: ['barracks'] },
  pikeman: { at: ['barracks'], needs: ['smith', 1] },
  archer: { at: ['archery', 'barracks'], needs: ['archery', 1] },
  knight: { at: ['barracks'], level: 2, needs: ['smith', 2] },
  guard: { at: ['barracks'], level: 3, needs: ['smith', 3] },
};
export interface FighterDef { name: string; line: string; hp: number; dmg: number; every: number; speed: number; armour: number; reach: number; size: number; clip: string; big?: number; mount?: string; cleave?: number }
export const TROOPS: Record<SquadKind | 'hero', FighterDef & { count: number; cost: Bag }> = {
  swordsman: { name: 'Swordsmen', line: 'Six steady shields to stand in a gate.', hp: 150, dmg: 15, every: 1.1, speed: 3.8, armour: 4, reach: 1.9, size: 0.7, clip: 'slash', count: 6, cost: { gold: 90 } },
  pikeman: { name: 'Pikemen', line: 'Five long pikes. Double harm to riders, trolls and beasts.', hp: 135, dmg: 18, every: 1.25, speed: 3.6, armour: 3, reach: 3.0, size: 0.7, clip: 'thrust', big: 2.2, count: 5, cost: { gold: 110, wood: 40 } },
  archer: { name: 'Bowmen', line: 'Five bows. Send them up on a wall and they reach further.', hp: 85, dmg: 14, every: 1.3, speed: 3.8, armour: 1, reach: 24, size: 0.7, clip: 'shoot', count: 5, cost: { gold: 120, wood: 60 } },
  knight: { name: 'Knights', line: 'Four riders who arrive where you point before the trouble does.', hp: 300, dmg: 34, every: 1.2, speed: 8.2, armour: 7, reach: 3.2, size: 1.1, clip: 'ridehit', mount: 'horse', count: 4, cost: { gold: 260 } },
  guard: { name: 'Royal guard', line: 'Four gilded halberds. They do not step back.', hp: 420, dmg: 42, every: 1.25, speed: 3.6, armour: 10, reach: 3.0, size: 0.8, clip: 'thrust', cleave: 2, count: 4, cost: { gold: 380, essence: 30 } },
  hero: { name: 'Your lord', line: 'Fights where the flag is. Back on their feet at dawn.', hp: 760, dmg: 46, every: 0.95, speed: 4.6, armour: 7, reach: 2.5, size: 0.8, clip: 'slash', cleave: 3, count: 1, cost: {} },
};

export type FoeKind = 'goblin' | 'goblin_archer' | 'wolf' | 'wolf_rider' | 'orc' | 'sapper' | 'orc_brute' | 'shaman' | 'spider' | 'troll' | 'ram' | 'catapult' | 'gargoyle' | 'skeleton' | 'skeleton_archer' | 'wraith' | 'dark_knight' | 'dark_rider'
  | 'boss_whelp' | 'boss_ogre' | 'boss_troll' | 'boss_rider' | 'boss_golem' | 'boss_jarl' | 'boss_wyvern' | 'boss_hydra' | 'boss_behemoth' | 'boss_lich' | 'boss_dragon';
export interface FoeDef extends FighterDef {
  /** how much of an attack it takes up */ worth: number; gold: number;
  /** harm to walls and buildings, times dmg */ siege: number;
  way?: 'ground' | 'climb' | 'ghost' | 'fly';
  model?: string; resist?: Partial<Record<Hurt, number>>; scale?: number; boss?: boolean; tip?: string; shot?: string;
}
const foe = (d: Partial<FoeDef> & Pick<FoeDef, 'name' | 'line' | 'hp' | 'dmg' | 'speed' | 'worth'>): FoeDef => ({ every: 1.1, armour: 0, reach: 1.9, size: 0.7, clip: 'slash', gold: Math.max(1, Math.round(d.worth * 1.6)), siege: 1, ...d });
export const FOES: Record<FoeKind, FoeDef> = {
  goblin: foe({ name: 'Goblin raiders', line: 'Weak, quick and many.', hp: 46, dmg: 6, speed: 3.5, worth: 1, size: 0.55 }),
  goblin_archer: foe({ name: 'Goblin archers', line: 'Pick off soldiers on the wall.', hp: 38, dmg: 7, speed: 3.1, worth: 1.4, reach: 17, clip: 'shoot', size: 0.55, siege: 0.6, every: 1.7 }),
  wolf: foe({ name: 'Wolves', line: 'Fast enough to run past a tower.', hp: 55, dmg: 7, speed: 6.4, worth: 1.5, clip: 'hit', size: 0.8, siege: 0.5, every: 0.95 }),
  wolf_rider: foe({ name: 'Wolf riders', line: 'Fast, and they look for the open side.', hp: 105, dmg: 11, speed: 5.9, worth: 2.7, clip: 'ridehit', mount: 'wolf', reach: 2.6, size: 0.9, siege: 0.8 }),
  orc: foe({ name: 'Orcs', line: 'The body of any horde. Good with an axe on a gate.', hp: 135, dmg: 12, speed: 2.8, worth: 2.8, armour: 2, siege: 1.4 }),
  sapper: foe({ name: 'Sappers', line: 'A goblin with a keg. Kill them before the wall.', hp: 58, dmg: 300, speed: 4.0, worth: 3, siege: 1, size: 0.55, tip: 'boom' }),
  orc_brute: foe({ name: 'Orc shieldbearers', line: 'Iron all over. Arrows bounce off; bolts and magic do not.', hp: 330, dmg: 17, speed: 2.2, worth: 6, armour: 9, siege: 1.6, size: 0.9, every: 1.4 }),
  shaman: foe({ name: 'Shamans', line: 'Mend the wounded around them. Take them first.', hp: 150, dmg: 8, speed: 2.7, worth: 5, reach: 14, clip: 'cast', every: 2.6, siege: 0.5, shot: 'hex' }),
  spider: foe({ name: 'Wall spiders', line: 'Walls mean nothing to them. Towers do.', hp: 190, dmg: 15, speed: 4.3, worth: 5, clip: 'hit', way: 'climb', size: 1.5, reach: 2.6 }),
  troll: foe({ name: 'Trolls', line: 'Slow, huge, and very bad for walls.', hp: 980, dmg: 42, speed: 2.1, worth: 14, armour: 3, siege: 2.6, clip: 'smash', every: 2.2, reach: 3.2, size: 1.5, cleave: 3 }),
  ram: foe({ name: 'Battering rams', line: 'Goes for a gate. Arrows stick in its roof.', hp: 760, dmg: 95, speed: 1.9, worth: 9, siege: 1, every: 2.4, reach: 3.4, size: 2, clip: 'hit', resist: { pierce: 0.15, fire: 1.8, frost: 0.4 } }),
  catapult: foe({ name: 'Catapults', line: 'Out-reaches most towers. Send riders, or a ballista.', hp: 360, dmg: 85, speed: 1.7, worth: 10, siege: 1, every: 6.5, reach: 44, size: 2, clip: 'hit', resist: { pierce: 0.4, fire: 1.8 }, shot: 'boulder' }),
  gargoyle: foe({ name: 'Gargoyles', line: 'Fly over everything. Mangonels and embers cannot touch them.', hp: 150, dmg: 14, speed: 5.4, worth: 5, armour: 2, way: 'fly', clip: 'flyhit', siege: 1.2, size: 1 }),
  skeleton: foe({ name: 'The dead', line: 'They were here before. Arrows slip between the ribs.', hp: 82, dmg: 9, speed: 2.7, worth: 1.7, resist: { pierce: 0.6, fire: 1.4 } }),
  skeleton_archer: foe({ name: 'Dead archers', line: 'Still good shots.', hp: 66, dmg: 9, speed: 2.6, worth: 2, reach: 18, clip: 'shoot', every: 1.7, siege: 0.6, resist: { pierce: 0.6, fire: 1.4 } }),
  wraith: foe({ name: 'Wraiths', line: 'Walk through stone. Only magic, fire and frost truly hurt them.', hp: 170, dmg: 20, speed: 3.2, worth: 6, way: 'ghost', resist: { pierce: 0.3, heavy: 0.3, magic: 1.4 }, reach: 2.4 }),
  dark_knight: foe({ name: 'Black knights', line: 'Slow, silent, armoured to the eyes.', hp: 520, dmg: 32, speed: 2.7, worth: 10, armour: 12, siege: 1.6, size: 0.8 }),
  dark_rider: foe({ name: 'Black riders', line: 'As above, but not slow.', hp: 430, dmg: 32, speed: 6.4, worth: 10, armour: 9, clip: 'ridehit', mount: 'warhorse', reach: 3.4, size: 1.2 }),
  boss_whelp: foe({ name: 'Crumb', line: "Gorm's little brother. A big club, and no plan at all.", hp: 1500, dmg: 34, speed: 2.1, worth: 0, gold: 120, armour: 2, siege: 1.6, clip: 'smash', every: 2.2, reach: 3.4, size: 1.5, cleave: 3, boss: true, model: 'boss_ogre', scale: 0.62 }),
  boss_ogre: foe({ name: 'Gorm the Belly', line: 'The ogre who ate the last castle here.', hp: 5200, dmg: 90, speed: 2.0, worth: 0, gold: 300, armour: 4, siege: 2.4, clip: 'smash', every: 2.4, reach: 4.4, size: 2.2, cleave: 5, boss: true }),
  boss_troll: foe({ name: 'Old Mother Weed', line: 'The river troll. Her wounds close while you watch; fire stops that.', hp: 8200, dmg: 105, speed: 2.1, worth: 0, gold: 400, armour: 4, siege: 2.4, clip: 'smash', every: 2.3, reach: 4.8, size: 2.3, cleave: 5, boss: true, resist: { fire: 1.7 } }),
  boss_rider: foe({ name: 'The Black Rider', line: 'He rides the whole wall first, looking for the gap.', hp: 9000, dmg: 120, speed: 5.4, worth: 0, gold: 500, armour: 12, siege: 1.8, clip: 'ridehit', every: 1.3, reach: 5, size: 2, cleave: 4, boss: true, model: 'dark_rider', mount: 'warhorse', scale: 1.75 }),
  boss_golem: foe({ name: 'The Quarry King', line: 'A hill that got up. Throws pieces of itself at towers.', hp: 10000, dmg: 190, speed: 1.7, worth: 0, gold: 600, armour: 16, siege: 2.6, clip: 'smash', every: 2.8, reach: 5.4, size: 2.8, cleave: 6, boss: true, resist: { pierce: 0.6, magic: 1.3 } }),
  boss_jarl: foe({ name: 'Hrim, Jarl of Ice', line: 'His breath stops towers mid-shot.', hp: 18500, dmg: 190, speed: 2.2, worth: 0, gold: 700, armour: 14, siege: 2.4, clip: 'smash', every: 2.3, reach: 5.2, size: 2.4, cleave: 6, boss: true, resist: { frost: 0, fire: 1.6 } }),
  boss_wyvern: foe({ name: 'Stormwing', line: 'Circles out of reach, then lightning.', hp: 17000, dmg: 150, speed: 9, worth: 0, gold: 800, armour: 8, siege: 2, way: 'fly', clip: 'breath', every: 2.0, reach: 7, size: 4, cleave: 6, boss: true }),
  boss_hydra: foe({ name: 'The Threefold', line: 'Three heads, three opinions, one appetite.', hp: 30000, dmg: 150, speed: 1.9, worth: 0, gold: 900, armour: 12, siege: 2.6, clip: 'hit', every: 1.7, reach: 7, size: 3.6, cleave: 7, boss: true, resist: { fire: 1.4 } }),
  boss_behemoth: foe({ name: 'Behemoth', line: 'Does not go around things.', hp: 23800, dmg: 420, speed: 2.4, worth: 0, gold: 1000, armour: 18, siege: 1.5, clip: 'hit', every: 2.4, reach: 8, size: 4.6, cleave: 8, boss: true, resist: { pierce: 0.7 } }),
  boss_lich: foe({ name: 'Vael the Unburied', line: 'What you kill, he calls back.', hp: 34000, dmg: 240, speed: 1.9, worth: 0, gold: 1200, armour: 10, siege: 2.4, way: 'ghost', clip: 'cast', every: 2.4, reach: 16, size: 2, boss: true, shot: 'hex', resist: { pierce: 0.7, heavy: 0.8 } }),
  boss_dragon: foe({ name: 'Ashmaw', line: 'It was here first, and it has waited for a castle worth burning.', hp: 60000, dmg: 420, speed: 10, worth: 0, gold: 3000, armour: 16, siege: 2.2, way: 'fly', clip: 'breath', every: 2.0, reach: 9, size: 5, cleave: 9, boss: true, resist: { fire: 0, frost: 1.4 } }),
};

export type PowerKind = 'volley' | 'masons' | 'lightning' | 'frost' | 'meteor';
export interface PowerDef { name: string; line: string; wait: number; radius: number; cost: Bag }
export const POWERS: Record<PowerKind, PowerDef> = {
  volley: { name: 'Arrow storm', line: 'Every bow in the castle at one spot.', wait: 38, radius: 8, cost: {} },
  masons: { name: 'Masons, now!', line: 'Mends the circle by half, for wood. The worse it is, the more wood.', wait: 14, radius: 11, cost: {} },
  lightning: { name: 'Thunderbolt', line: 'Great harm to a few. Loves armour.', wait: 45, radius: 5, cost: { essence: 15 } },
  frost: { name: 'Killing frost', line: 'Stops everything in the circle for 5 seconds.', wait: 70, radius: 13, cost: { essence: 25 } },
  meteor: { name: 'Falling star', line: 'You wanted that field gone.', wait: 100, radius: 11, cost: { essence: 50 } },
};

export type StoneLook = 'ashlar' | 'rubble' | 'dark' | 'marble';
export type RoofLook = 'slate' | 'clay' | 'thatch' | 'copper' | 'gilt';
/** Anything a level can give. */
export type Unlock = `tower:${TowerKind}` | `build:${FeatureKind}` | `squad:${SquadKind}` | `power:${PowerKind}` | `wall:3` | `rank:3` | `keep:4` | `keep:5` | `stone:${StoneLook}` | `roof:${RoofLook}` | 'endless';
export const FIRST: Unlock[] = ['tower:archer', 'build:house', 'build:lumber', 'build:quarry', 'build:mine', 'build:farm', 'build:market', 'build:store', 'build:barracks', 'build:archery', 'build:smith', 'build:well', 'build:lantern', 'build:banner', 'build:hedge', 'build:garden', 'squad:swordsman', 'squad:pikeman', 'squad:archer', 'power:volley', 'power:masons', 'stone:ashlar', 'stone:rubble', 'roof:slate', 'roof:clay'];

export interface LevelDef {
  map: string; attacks: number; boss: FoeKind; epithet: string;
  /** size of the first attack and growth of each next one */
  size: number; grow: number; strong: number;
  /** who comes, and from which attack on */
  pool: [FoeKind, number, number][];
  fronts: [number, number][];
  start: Bag; day: number; gift: Unlock[]; splendour: number; cunning: number;
  /** harder ranks only: how much more the bosses take and deal */ might?: number;
  /** Legend only: an earlier boss comes halfway */ guest?: { at: number; boss: FoeKind };
}
/** Castle 0, where the game is taught. Three short nights, and a keep that cannot fall. */
export const LESSON: LevelDef = { map: 'glen', attacks: 3, boss: 'boss_whelp', epithet: 'How it is done', size: 5, grow: 1.5, strong: 0.75, pool: [['goblin', 1, 5], ['goblin_archer', 2, 2]], fronts: [[1, 1]], start: { gold: 240, wood: 400, stone: 180 }, day: 100, gift: [], splendour: 40, cunning: 0 };
/** Castles are counted from 0, the lesson, to 10. */
export const levelOf = (n: number): LevelDef => (n < 1 ? LESSON : LEVELS[n - 1]);
/** Ten castles. `pool`: who, from which attack, how often. `fronts`: from this attack on, this many sides at once. */
export const LEVELS: LevelDef[] = [
  { map: 'vale', attacks: 6, boss: 'boss_ogre', epithet: 'First stones', size: 8, grow: 1.34, strong: 1, pool: [['goblin', 1, 5], ['goblin_archer', 2, 2], ['orc', 3, 3], ['wolf', 4, 2]], fronts: [[1, 1], [4, 2]], start: { gold: 260, wood: 480, stone: 240 }, day: 120, gift: ['tower:ballista', 'build:fountain', 'build:topiary'], splendour: 120, cunning: 0.3 },
  { map: 'ford', attacks: 7, boss: 'boss_troll', epithet: 'The river remembers', size: 13, grow: 1.34, strong: 1.06, pool: [['goblin', 1, 5], ['goblin_archer', 1, 2], ['wolf', 2, 2], ['orc', 2, 3], ['sapper', 3, 1.5], ['wolf_rider', 5, 2], ['troll', 6, 1]], fronts: [[1, 1], [3, 2], [6, 3]], start: { gold: 300, wood: 520, stone: 280 }, day: 115, gift: ['tower:mangonel', 'build:statue', 'build:arch'], splendour: 150, cunning: 0.4 },
  { map: 'downs', attacks: 8, boss: 'boss_rider', epithet: 'Nowhere to hide', size: 16, grow: 1.33, strong: 1.12, pool: [['goblin', 1, 4], ['wolf', 1, 3], ['wolf_rider', 2, 3], ['orc', 2, 3], ['goblin_archer', 2, 2], ['sapper', 4, 1.5], ['ram', 5, 1], ['dark_rider', 7, 1.2]], fronts: [[1, 1], [3, 2], [6, 3], [8, 4]], start: { gold: 340, wood: 580, stone: 320 }, day: 115, gift: ['build:arcanum', 'tower:mage', 'power:lightning', 'roof:thatch'], splendour: 190, cunning: 0.55 },
  { map: 'pass', attacks: 9, boss: 'boss_golem', epithet: 'What the hill did', size: 17, grow: 1.31, strong: 1.2, pool: [['orc', 1, 4], ['goblin', 1, 3], ['goblin_archer', 1, 2], ['orc_brute', 3, 2], ['sapper', 3, 1.5], ['gargoyle', 4, 1.5], ['troll', 5, 1.2], ['ram', 5, 1], ['catapult', 7, 1]], fronts: [[1, 1], [3, 2], [7, 3]], start: { gold: 380, wood: 620, stone: 400 }, day: 115, gift: ['wall:3', 'rank:3', 'build:chapel'], splendour: 240, cunning: 0.65 },
  { map: 'frost', attacks: 10, boss: 'boss_jarl', epithet: 'The long night', size: 23, grow: 1.31, strong: 1.3, pool: [['wolf', 1, 3], ['orc', 1, 3], ['goblin_archer', 1, 2], ['wolf_rider', 2, 2], ['orc_brute', 3, 2], ['shaman', 4, 1.2], ['spider', 4, 1.5], ['troll', 5, 1.5], ['ram', 6, 1], ['catapult', 8, 1]], fronts: [[1, 1], [3, 2], [6, 3], [9, 4]], start: { gold: 420, wood: 680, stone: 450 }, day: 110, gift: ['tower:frost', 'power:frost', 'keep:4', 'stone:marble'], splendour: 300, cunning: 0.75 },
  { map: 'cliff', attacks: 11, boss: 'boss_wyvern', epithet: 'The sky has teeth', size: 27, grow: 1.3, strong: 1.42, pool: [['orc', 1, 3], ['goblin', 1, 3], ['goblin_archer', 1, 2], ['gargoyle', 2, 2.5], ['sapper', 3, 1.5], ['orc_brute', 3, 2], ['shaman', 4, 1.2], ['spider', 5, 1.5], ['troll', 6, 1.2], ['catapult', 7, 1], ['ram', 7, 1]], fronts: [[1, 1], [2, 2], [6, 3], [10, 4]], start: { gold: 460, wood: 740, stone: 500 }, day: 110, gift: ['squad:knight', 'roof:copper', 'build:column'], splendour: 360, cunning: 0.85 },
  { map: 'mire', attacks: 12, boss: 'boss_hydra', epithet: 'Something under the water', size: 30, grow: 1.285, strong: 1.56, pool: [['skeleton', 1, 4], ['skeleton_archer', 1, 2], ['spider', 2, 2], ['wraith', 3, 1.8], ['orc_brute', 4, 1.5], ['troll', 5, 1.5], ['shaman', 5, 1.2], ['gargoyle', 6, 1.5], ['catapult', 8, 1]], fronts: [[1, 1], [2, 2], [5, 3], [9, 4]], start: { gold: 500, wood: 800, stone: 560 }, day: 110, gift: ['tower:ember', 'power:meteor'], splendour: 420, cunning: 0.95 },
  { map: 'canyon', attacks: 13, boss: 'boss_behemoth', epithet: 'Four roads in', size: 26, grow: 1.28, strong: 1.7, pool: [['wolf_rider', 1, 3], ['orc', 1, 3], ['goblin_archer', 1, 2], ['orc_brute', 2, 2], ['ram', 4, 1.2], ['catapult', 5, 1.2], ['troll', 5, 1.6], ['dark_rider', 6, 1.6], ['gargoyle', 6, 1.5], ['shaman', 6, 1.2], ['sapper', 4, 1.5]], fronts: [[1, 2], [5, 3], [9, 4]], start: { gold: 700, wood: 900, stone: 700 }, day: 110, gift: ['keep:5', 'roof:gilt', 'stone:dark'], splendour: 480, cunning: 1.05 },
  { map: 'fork', attacks: 14, boss: 'boss_lich', epithet: 'The dead keep coming', size: 28, grow: 1.27, strong: 1.86, pool: [['skeleton', 1, 5], ['skeleton_archer', 1, 2.5], ['wraith', 2, 2], ['dark_knight', 3, 2], ['spider', 4, 1.5], ['gargoyle', 5, 2], ['dark_rider', 6, 1.6], ['troll', 7, 1.4], ['catapult', 7, 1.2], ['shaman', 6, 1.2]], fronts: [[1, 2], [4, 3], [9, 4]], start: { gold: 800, wood: 900, stone: 800 }, day: 105, gift: ['squad:guard'], splendour: 540, cunning: 1.15 },
  { map: 'crown', attacks: 15, boss: 'boss_dragon', epithet: 'A castle worth burning', size: 32, grow: 1.27, strong: 2.05, pool: [['orc', 1, 3], ['skeleton', 1, 3], ['goblin_archer', 1, 2], ['orc_brute', 2, 2], ['dark_knight', 3, 2], ['gargoyle', 3, 2], ['wraith', 4, 1.6], ['spider', 4, 1.6], ['troll', 5, 1.8], ['dark_rider', 6, 1.8], ['ram', 6, 1.2], ['catapult', 7, 1.4], ['shaman', 5, 1.4], ['sapper', 5, 1.5]], fronts: [[1, 2], [4, 3], [8, 4], [12, 5]], start: { gold: 900, wood: 900, stone: 900 }, day: 105, gift: ['endless'], splendour: 600, cunning: 1.25 },
];

/** Every castle but the lesson can be held three times over: 0 as told above, 1 Knight, 2 Legend. */
export type Rank = 0 | 1 | 2;
export const RANKS: { name: string; line: string }[] = [
  { name: 'Squire', line: 'A fair fight, while you learn the land.' },
  { name: 'Knight', line: 'More of them, sooner, from more sides. Plan every day.' },
  { name: 'Legend', line: 'An old enemy comes halfway. If the keep falls, you start over.' },
];
/** Per castle: how many times harder the attacks are as Knight and as Legend, half by number and half by strength. Found with the robot player, see docs/DESIGN.md. */
export const HARDER: [number, number][] = [[3.3, 6], [2.3, 4.8], [1.75, 3.2], [1.5, 3.2], [2.3, 3.6], [2.4, 3.2], [1.85, 2.7], [1.65, 2.45], [1.35, 1.95], [1.75, 2.5]];
/** The castle as it is met at this rank. */
export function ranked(level: number, rank: Rank): LevelDef {
  const d = levelOf(level); if (!rank || level < 1) return d;
  const sooner = <T extends [unknown, number, ...number[]]>(l: T[], by: number) => l.map((p) => [p[0], Math.max(1, p[1] - by), ...p.slice(2)] as unknown as T);
  const hard = HARDER[level - 1][rank - 1];
  return { ...d, size: d.size * hard ** 0.55, strong: d.strong * hard ** 0.45, cunning: d.cunning + rank * 0.25, might: hard ** 0.6,
    pool: sooner(d.pool, rank), fronts: d.fronts.map(([n, c]) => [c === d.fronts[0][1] ? n : Math.max(2, n - rank), c]),
    ...(rank > 1 ? { guest: { at: Math.ceil(d.attacks / 2), boss: level > 1 ? LEVELS[level - 2].boss : 'boss_whelp' } } : {}) };
}

export type NightKind = 'clear' | 'blood' | 'fog' | 'storm';
export const NIGHTS: Record<NightKind, { name: string; line: string }> = {
  clear: { name: 'Clear night', line: '' },
  blood: { name: 'Blood moon', line: 'A third more of them, and double tribute at dawn.' },
  fog: { name: 'Fog', line: 'Towers see one fifth less far.' },
  storm: { name: 'Storm', line: 'Lightning falls where it likes. Fires go out quickly.' },
};
