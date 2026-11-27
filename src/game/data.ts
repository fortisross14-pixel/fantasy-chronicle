// Static game data: races, buildings, units, heroes, world map.

export type RaceId = 'human' | 'elf' | 'dwarf' | 'orc' | 'goblin';
export const RACE_IDS: RaceId[] = ['human', 'elf', 'dwarf', 'orc', 'goblin'];

export interface Race {
  id: RaceId;
  name: string;
  plural: string;
  color: string;
  skin: number;
  tax: number;
  food: number;
}

export const RACES: Record<RaceId, Race> = {
  human: { id: 'human', name: 'Human', plural: 'Humans', color: '#5b8fd6', skin: 0xe0b48c, tax: 1.0, food: 1.0 },
  elf: { id: 'elf', name: 'Elf', plural: 'Elves', color: '#55b985', skin: 0xf0d9c0, tax: 1.5, food: 0.7 },
  dwarf: { id: 'dwarf', name: 'Dwarf', plural: 'Dwarves', color: '#d39545', skin: 0xd9a27c, tax: 1.2, food: 1.1 },
  orc: { id: 'orc', name: 'Orc', plural: 'Orcs', color: '#c0564a', skin: 0x6f9a4a, tax: 0.6, food: 1.3 },
  goblin: { id: 'goblin', name: 'Goblin', plural: 'Goblins', color: '#a9b83f', skin: 0x9bbf52, tax: 0.7, food: 0.6 },
};

// ---------- Buildings ----------

export type BuildingCat = 'road' | 'housing' | 'service' | 'economy' | 'military';

export interface BuildingDef {
  id: string;
  name: string;
  cat: BuildingCat;
  cost: number;
  ore?: number;
  upkeep: number;
  house?: { race: RaceId; cap: number };
  /** Appeal change for houses of each race within `radius` plots. */
  appeal?: Partial<Record<RaceId, number>>;
  radius?: number;
  food?: number;
  oreOut?: number;
  gold?: number;
  unique?: boolean;
  needs?: string;
  desc: string;
}

export const BUILDINGS: BuildingDef[] = [
  { id: 'road', name: 'Road', cat: 'road', cost: 5, upkeep: 0, desc: 'Buildings only work beside a road that leads to the gate.' },
  { id: 'cottage', name: 'Cottages', cat: 'housing', cost: 60, upkeep: 0, house: { race: 'human', cap: 40 }, desc: 'Homes for 40 humans.' },
  { id: 'treehouse', name: 'Treehouses', cat: 'housing', cost: 90, upkeep: 0, house: { race: 'elf', cap: 30 }, desc: 'Homes for 30 elves.' },
  { id: 'stonehall', name: 'Stone Hall', cat: 'housing', cost: 80, upkeep: 0, house: { race: 'dwarf', cap: 35 }, desc: 'Homes for 35 dwarves.' },
  { id: 'longhouse', name: 'Longhouse', cat: 'housing', cost: 50, upkeep: 0, house: { race: 'orc', cap: 45 }, appeal: { elf: -0.15, human: -0.05 }, radius: 1, desc: 'Homes for 45 orcs. Elves dislike them next door.' },
  { id: 'burrow', name: 'Burrows', cat: 'housing', cost: 40, upkeep: 0, house: { race: 'goblin', cap: 60 }, appeal: { elf: -0.1, dwarf: -0.05 }, radius: 1, desc: 'Homes for 60 goblins.' },

  { id: 'tavern', name: 'Tavern', cat: 'service', cost: 120, upkeep: 2, gold: 4, appeal: { human: 0.25, dwarf: 0.3, orc: 0.2, goblin: 0.1 }, radius: 2, desc: 'Humans, dwarves and orcs love it. Heroes for hire.' },
  { id: 'temple', name: 'Temple', cat: 'service', cost: 180, upkeep: 3, appeal: { human: 0.3, elf: 0.15, dwarf: 0.1, orc: -0.1 }, radius: 2, desc: 'Draws humans and elves.' },
  { id: 'grove', name: 'Moon Grove', cat: 'service', cost: 150, upkeep: 2, appeal: { elf: 0.4, human: 0.1, goblin: -0.1 }, radius: 2, desc: 'Elves will not settle without one.' },
  { id: 'arena', name: 'Fighting Pit', cat: 'service', cost: 160, upkeep: 3, gold: 3, appeal: { orc: 0.4, goblin: 0.25, human: 0.05, elf: -0.25 }, radius: 2, desc: 'Orcs and goblins flock to it. Elves leave.' },
  { id: 'magetower', name: 'Mage Tower', cat: 'service', cost: 260, upkeep: 5, appeal: { elf: 0.25, human: 0.15, orc: -0.1 }, radius: 3, desc: 'Learning draws elves and humans.' },
  { id: 'market', name: 'Market', cat: 'economy', cost: 200, upkeep: 2, gold: 10, appeal: { human: 0.15, elf: 0.1, dwarf: 0.15, orc: 0.1, goblin: 0.3 }, radius: 2, desc: '+10 gold a day and +10% tax. Goblins love trade.' },

  { id: 'farm', name: 'Farm', cat: 'economy', cost: 70, upkeep: 1, food: 30, appeal: { human: 0.05 }, radius: 1, desc: '+30 food a day.' },
  { id: 'mine', name: 'Mine', cat: 'economy', cost: 140, upkeep: 2, oreOut: 6, appeal: { dwarf: 0.2, goblin: 0.15, elf: -0.2 }, radius: 2, desc: '+6 ore a day. Dwarves like it, elves do not.' },

  { id: 'barracks', name: 'Barracks', cat: 'military', cost: 200, upkeep: 4, appeal: { orc: 0.15 }, radius: 2, desc: 'Lets you recruit infantry.' },
  { id: 'range', name: 'Archery Range', cat: 'military', cost: 220, upkeep: 4, appeal: { elf: 0.05 }, radius: 2, desc: 'Lets you recruit missile troops.' },
  { id: 'stables', name: 'Stables', cat: 'military', cost: 280, upkeep: 5, desc: 'Lets you recruit cavalry.' },
  { id: 'forge', name: 'Forge', cat: 'military', cost: 240, ore: 20, upkeep: 4, appeal: { dwarf: 0.3, elf: -0.15 }, radius: 2, desc: 'Steel weapons and mail armour.' },
  { id: 'runesmith', name: 'Runesmith', cat: 'military', cost: 480, ore: 80, upkeep: 8, needs: 'forge', unique: true, appeal: { dwarf: 0.2 }, radius: 3, desc: 'Runed weapons and plate armour.' },
  { id: 'walls', name: 'City Walls', cat: 'military', cost: 400, ore: 40, upkeep: 6, unique: true, desc: 'Defenders fight much harder.' },
];

export const BUILDING: Record<string, BuildingDef> = Object.fromEntries(BUILDINGS.map((b) => [b.id, b]));

// ---------- Units ----------

export type UnitKind = 'sword' | 'spear' | 'bow' | 'cav';

export interface UnitDef {
  id: string;
  name: string;
  race: RaceId;
  kind: UnitKind;
  men: number;
  hp: number;
  ma: number; // melee attack
  md: number; // melee defence
  wd: number; // weapon damage
  ar: number; // armour
  speed: number;
  charge: number;
  range: number;
  rdmg: number;
  ammo: number;
  lead: number; // leadership / base morale
  cost: number;
  upkeep: number;
  needs: string;
  scale: number;
  desc: string;
}

const u = (d: Partial<UnitDef> & Pick<UnitDef, 'id' | 'name' | 'race' | 'kind' | 'men'>): UnitDef => ({
  hp: 10, ma: 28, md: 28, wd: 10, ar: 20, speed: 7, charge: 6, range: 0, rdmg: 0, ammo: 0,
  lead: 60, cost: 150, upkeep: 3, needs: 'barracks', scale: 1, desc: '', ...d,
});

export const UNITS: UnitDef[] = [
  u({ id: 'militia', name: 'Militia', race: 'human', kind: 'spear', men: 60, hp: 8, ma: 20, md: 22, wd: 8, ar: 10, lead: 45, cost: 60, upkeep: 1, needs: '', desc: 'Townsfolk with spears.' }),
  u({ id: 'footmen', name: 'Footmen', race: 'human', kind: 'sword', men: 80, ma: 32, md: 34, ar: 35, lead: 62, cost: 180, upkeep: 4, desc: 'Reliable line infantry.' }),
  u({ id: 'spearmen', name: 'Spearmen', race: 'human', kind: 'spear', men: 80, ma: 26, md: 38, wd: 9, ar: 30, lead: 60, cost: 160, upkeep: 3, desc: 'Hold the line. Strong against cavalry.' }),
  u({ id: 'knights', name: 'Knights', race: 'human', kind: 'cav', men: 40, hp: 22, ma: 40, md: 30, wd: 16, ar: 60, speed: 14, charge: 30, lead: 75, cost: 420, upkeep: 9, needs: 'stables', scale: 1.05, desc: 'Heavy cavalry. Devastating charge.' }),
  u({ id: 'rangers', name: 'Rangers', race: 'elf', kind: 'bow', men: 60, hp: 8, ma: 18, md: 18, wd: 7, ar: 10, speed: 8, range: 95, rdmg: 9, ammo: 22, lead: 62, cost: 260, upkeep: 5, needs: 'range', desc: 'Long-range archers.' }),
  u({ id: 'bladedancers', name: 'Bladedancers', race: 'elf', kind: 'sword', men: 60, ma: 42, md: 30, wd: 13, ar: 20, speed: 9.5, charge: 12, lead: 70, cost: 280, upkeep: 5, desc: 'Fast, deadly, lightly armoured.' }),
  u({ id: 'ironbreakers', name: 'Ironbreakers', race: 'dwarf', kind: 'sword', men: 70, hp: 13, ma: 34, md: 46, wd: 11, ar: 75, speed: 5.5, charge: 2, lead: 80, cost: 320, upkeep: 6, scale: 0.85, desc: 'Slow wall of armour. Almost never run.' }),
  u({ id: 'thunderers', name: 'Thunderers', race: 'dwarf', kind: 'bow', men: 50, hp: 11, ma: 24, md: 26, wd: 9, ar: 45, speed: 5.5, range: 70, rdmg: 17, ammo: 16, lead: 72, cost: 300, upkeep: 6, needs: 'range', scale: 0.85, desc: 'Short range, punches through armour.' }),
  u({ id: 'brutes', name: 'Brutes', race: 'orc', kind: 'sword', men: 60, hp: 16, ma: 38, md: 22, wd: 16, ar: 20, speed: 7.5, charge: 18, lead: 58, cost: 200, upkeep: 4, scale: 1.25, desc: 'Big, angry shock infantry.' }),
  u({ id: 'wolfriders', name: 'Wolf Riders', race: 'orc', kind: 'cav', men: 45, hp: 15, ma: 32, md: 22, wd: 12, ar: 20, speed: 16, charge: 20, lead: 55, cost: 280, upkeep: 6, needs: 'stables', desc: 'Fast raiders. Hunt archers.' }),
  u({ id: 'rabble', name: 'Goblin Rabble', race: 'goblin', kind: 'spear', men: 120, hp: 6, ma: 18, md: 16, wd: 7, ar: 5, speed: 8, charge: 3, lead: 38, cost: 110, upkeep: 2, scale: 0.75, desc: 'A cheap, cowardly swarm.' }),
  u({ id: 'slingers', name: 'Slingers', race: 'goblin', kind: 'bow', men: 80, hp: 5, ma: 12, md: 12, wd: 5, ar: 5, speed: 8, range: 60, rdmg: 5, ammo: 20, lead: 35, cost: 120, upkeep: 2, needs: 'range', scale: 0.75, desc: 'Many stones, little courage.' }),
];

export const UNIT: Record<string, UnitDef> = Object.fromEntries(UNITS.map((x) => [x.id, x]));

export const WEAPON_TIERS = ['Iron', 'Steel', 'Runed'];
export const ARMOUR_TIERS = ['Padded', 'Mail', 'Plate'];
export const TIER_COST = [
  { gold: 0, ore: 0 },
  { gold: 120, ore: 20 },
  { gold: 260, ore: 50 },
];
export const MAX_REGS = 14;

// ---------- Heroes ----------

export type HeroClass = 'warlord' | 'archmage' | 'paladin' | 'ranger';

export interface AbilityDef {
  id: string;
  name: string;
  glyph: string;
  cd: number;
  target: 'ground' | 'self';
  radius: number;
  range: number;
  desc: string;
}

export const ABILITIES: Record<string, AbilityDef> = {
  warcry: { id: 'warcry', name: 'War Cry', glyph: '📯', cd: 45, target: 'self', radius: 55, range: 0, desc: 'Nearby troops hit harder and take heart.' },
  cleave: { id: 'cleave', name: 'Cleave', glyph: '🪓', cd: 25, target: 'self', radius: 14, range: 0, desc: 'Cut down enemies around the hero.' },
  fireball: { id: 'fireball', name: 'Fireball', glyph: '🔥', cd: 30, target: 'ground', radius: 15, range: 130, desc: 'Blast an area.' },
  blizzard: { id: 'blizzard', name: 'Blizzard', glyph: '❄️', cd: 50, target: 'ground', radius: 28, range: 130, desc: 'Slow and freeze a wide area.' },
  heal: { id: 'heal', name: 'Mend', glyph: '✨', cd: 40, target: 'self', radius: 45, range: 0, desc: 'Wounded soldiers nearby stand back up.' },
  rally: { id: 'rally', name: 'Rally', glyph: '🚩', cd: 60, target: 'self', radius: 80, range: 0, desc: 'Fleeing troops turn and fight.' },
  volley: { id: 'volley', name: 'Arrow Storm', glyph: '🏹', cd: 30, target: 'ground', radius: 20, range: 150, desc: 'Rain arrows on an area.' },
  snare: { id: 'snare', name: 'Snare', glyph: '🕸️', cd: 45, target: 'ground', radius: 24, range: 130, desc: 'Pin enemies in place.' },
};

export interface HeroClassDef {
  id: HeroClass;
  name: string;
  glyph: string;
  ranged: boolean;
  abilities: [string, string];
  base: { might: number; command: number; arcana: number };
  desc: string;
}

export const HERO_CLASSES: Record<HeroClass, HeroClassDef> = {
  warlord: { id: 'warlord', name: 'Warlord', glyph: '⚔️', ranged: false, abilities: ['warcry', 'cleave'], base: { might: 6, command: 4, arcana: 1 }, desc: 'Fights in the front rank.' },
  archmage: { id: 'archmage', name: 'Archmage', glyph: '🔮', ranged: true, abilities: ['fireball', 'blizzard'], base: { might: 1, command: 3, arcana: 7 }, desc: 'Destroys regiments from afar.' },
  paladin: { id: 'paladin', name: 'Paladin', glyph: '🛡️', ranged: false, abilities: ['heal', 'rally'], base: { might: 4, command: 6, arcana: 3 }, desc: 'Keeps the army standing.' },
  ranger: { id: 'ranger', name: 'Ranger', glyph: '🏹', ranged: true, abilities: ['volley', 'snare'], base: { might: 4, command: 3, arcana: 4 }, desc: 'Controls the field from range.' },
};

export const HERO_NAMES = ['Aldric', 'Seraphine', 'Thorgrim', 'Lyanna', 'Garruk', 'Isolde', 'Brann', 'Maelis', 'Korvath', 'Elowen', 'Durgan', 'Sylas', 'Ysolde', 'Ragnar', 'Nimue', 'Hakon', 'Vexa', 'Torin'];
export const ITEM_PREFIX = ['Ember', 'Frost', 'Storm', 'Dawn', 'Shadow', 'Iron', 'Moon', 'Blood', 'Star', 'Thorn'];
export const ITEM_NOUN = {
  weapon: ['Blade', 'Hammer', 'Staff', 'Bow', 'Axe', 'Spear'],
  armor: ['Plate', 'Mantle', 'Aegis', 'Hauberk', 'Cloak'],
  trinket: ['Ring', 'Amulet', 'Horn', 'Banner', 'Crown'],
} as const;

// ---------- World ----------

export type Biome = 'plains' | 'forest' | 'mountain' | 'snow' | 'desert' | 'swamp' | 'badlands' | 'coast';

export interface CityDef {
  id: string;
  name: string;
  x: number;
  y: number;
  biome: Biome;
  bias: Record<RaceId, number>;
  owner: string; // 'neutral' | faction id | 'start' (player option)
}

const bias = (human: number, elf: number, dwarf: number, orc: number, goblin: number): Record<RaceId, number> => ({ human, elf, dwarf, orc, goblin });

export const MAP_W = 1600;
export const MAP_H = 1000;

export const CITIES: CityDef[] = [
  { id: 'highmoor', name: 'Highmoor', x: 480, y: 560, biome: 'plains', bias: bias(1.3, 0.9, 0.9, 0.9, 0.9), owner: 'start' },
  { id: 'stonegate', name: 'Stonegate', x: 820, y: 300, biome: 'mountain', bias: bias(1.0, 0.6, 1.4, 0.9, 1.0), owner: 'start' },
  { id: 'greenhollow', name: 'Greenhollow', x: 340, y: 340, biome: 'forest', bias: bias(1.0, 1.4, 0.7, 0.7, 0.9), owner: 'start' },
  { id: 'kragmaw', name: 'Kragmaw', x: 1290, y: 650, biome: 'badlands', bias: bias(0.7, 0.4, 0.9, 1.5, 1.3), owner: 'horde' },
  { id: 'silvermere', name: 'Silvermere', x: 230, y: 170, biome: 'forest', bias: bias(0.9, 1.5, 0.6, 0.5, 0.7), owner: 'concord' },
  { id: 'karakdurn', name: 'Karak Durn', x: 1130, y: 190, biome: 'mountain', bias: bias(0.9, 0.5, 1.5, 0.8, 1.0), owner: 'hold' },
  { id: 'sunport', name: 'Sunport', x: 640, y: 810, biome: 'coast', bias: bias(1.3, 1.0, 0.9, 0.8, 1.2), owner: 'neutral' },
  { id: 'mirefen', name: 'Mirefen', x: 980, y: 790, biome: 'swamp', bias: bias(0.8, 0.7, 0.7, 1.1, 1.5), owner: 'neutral' },
  { id: 'ashford', name: 'Ashford', x: 730, y: 540, biome: 'plains', bias: bias(1.2, 1.0, 1.0, 1.0, 1.0), owner: 'neutral' },
  { id: 'wolfden', name: 'Wolfden', x: 1060, y: 480, biome: 'badlands', bias: bias(0.8, 0.6, 0.9, 1.4, 1.1), owner: 'neutral' },
  { id: 'frostwatch', name: 'Frostwatch', x: 610, y: 140, biome: 'snow', bias: bias(1.1, 0.8, 1.3, 0.9, 0.7), owner: 'neutral' },
  { id: 'thornwood', name: 'Thornwood', x: 180, y: 560, biome: 'forest', bias: bias(0.9, 1.3, 0.7, 0.9, 1.0), owner: 'neutral' },
  { id: 'dunmarch', name: 'Dunmarch', x: 1410, y: 380, biome: 'desert', bias: bias(1.1, 0.7, 1.0, 1.1, 1.2), owner: 'neutral' },
  { id: 'saltcliff', name: 'Saltcliff', x: 330, y: 800, biome: 'coast', bias: bias(1.2, 0.9, 0.9, 0.9, 1.2), owner: 'neutral' },
];

export const CITY_DEF: Record<string, CityDef> = Object.fromEntries(CITIES.map((c) => [c.id, c]));

export const ROADS: [string, string][] = [
  ['silvermere', 'greenhollow'], ['silvermere', 'frostwatch'], ['greenhollow', 'thornwood'], ['greenhollow', 'highmoor'],
  ['greenhollow', 'frostwatch'], ['thornwood', 'highmoor'], ['thornwood', 'saltcliff'], ['highmoor', 'saltcliff'],
  ['highmoor', 'ashford'], ['highmoor', 'sunport'], ['saltcliff', 'sunport'], ['frostwatch', 'stonegate'],
  ['stonegate', 'ashford'], ['stonegate', 'karakdurn'], ['stonegate', 'wolfden'], ['ashford', 'wolfden'],
  ['ashford', 'sunport'], ['ashford', 'mirefen'], ['sunport', 'mirefen'], ['mirefen', 'kragmaw'],
  ['wolfden', 'kragmaw'], ['wolfden', 'karakdurn'], ['karakdurn', 'dunmarch'], ['dunmarch', 'kragmaw'], ['wolfden', 'dunmarch'],
];

export const NEIGHBOURS: Record<string, string[]> = (() => {
  const n: Record<string, string[]> = {};
  for (const c of CITIES) n[c.id] = [];
  for (const [a, b] of ROADS) {
    n[a].push(b);
    n[b].push(a);
  }
  return n;
})();

export interface FactionDef {
  id: string;
  name: string;
  color: string;
  units: string[];
  heroClass: HeroClass;
  heroName: string;
}

export const PLAYER_COLOR = '#3f7fe0';
export const NEUTRAL_COLOR = '#e0d3a8';

export const FACTIONS: FactionDef[] = [
  { id: 'horde', name: 'Ironfang Horde', color: '#c8463c', units: ['brutes', 'brutes', 'rabble', 'wolfriders', 'slingers'], heroClass: 'warlord', heroName: 'Gorzak the Red' },
  { id: 'concord', name: 'Silverleaf Concord', color: '#3fa873', units: ['rangers', 'bladedancers', 'rangers', 'spearmen'], heroClass: 'archmage', heroName: 'Aelindra' },
  { id: 'hold', name: 'Deepforge Hold', color: '#d98a2b', units: ['ironbreakers', 'thunderers', 'ironbreakers', 'footmen'], heroClass: 'paladin', heroName: 'Thane Borin' },
];

export const FACTION: Record<string, FactionDef> = Object.fromEntries(FACTIONS.map((f) => [f.id, f]));

export function ownerColor(owner: string): string {
  if (owner === 'player') return PLAYER_COLOR;
  return FACTION[owner]?.color ?? NEUTRAL_COLOR;
}
export function ownerName(owner: string): string {
  if (owner === 'player') return 'You';
  return FACTION[owner]?.name ?? 'Independent';
}

export const GRID_W = 13;
export const GRID_H = 9;
/** The city gate: a fixed road tile every road network must reach. */
export const GATE = (GRID_H - 1) * GRID_W + Math.floor(GRID_W / 2);
