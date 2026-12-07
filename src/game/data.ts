// Static game data: races, resources, ages, buildings, research, units, heroes, world map, missions.

export type RaceId = 'human' | 'elf' | 'dwarf' | 'orc' | 'goblin';
export const RACE_IDS: RaceId[] = ['human', 'elf', 'dwarf', 'orc', 'goblin'];

export interface Race {
  id: RaceId; name: string; plural: string; color: string; skin: number; tax: number; food: number;
  /** What a city gains from having this race living in it (scaled by their share of the people). */
  perk: string;
}

export const RACES: Record<RaceId, Race> = {
  human: { id: 'human', name: 'Human', plural: 'Humans', color: '#5b8fd6', skin: 0xe0b48c, tax: 1.0, food: 1.0, perk: 'Farms and hunters yield more' },
  elf: { id: 'elf', name: 'Elf', plural: 'Elves', color: '#55b985', skin: 0xf0d9c0, tax: 1.3, food: 0.7, perk: 'More lore, research is faster' },
  dwarf: { id: 'dwarf', name: 'Dwarf', plural: 'Dwarves', color: '#d39545', skin: 0xd9a27c, tax: 1.1, food: 1.1, perk: 'Quarries, mines and smelters yield more' },
  orc: { id: 'orc', name: 'Orc', plural: 'Orcs', color: '#c0564a', skin: 0x6f9a4a, tax: 0.6, food: 1.3, perk: 'Troops are cheaper to raise and feed' },
  goblin: { id: 'goblin', name: 'Goblin', plural: 'Goblins', color: '#a9b83f', skin: 0x9bbf52, tax: 0.8, food: 0.6, perk: 'Markets and trade bring more gold' },
};

// ---------- Resources ----------

export type Res = 'gold' | 'food' | 'wood' | 'stone' | 'ore' | 'iron' | 'arms' | 'lore';
export const RES: Res[] = ['gold', 'food', 'wood', 'stone', 'ore', 'iron', 'arms', 'lore'];
export const RES_META: Record<Res, { name: string; glyph: string }> = {
  gold: { name: 'Gold', glyph: '🪙' }, food: { name: 'Food', glyph: '🍞' }, wood: { name: 'Wood', glyph: '🪵' }, stone: { name: 'Stone', glyph: '🪨' },
  ore: { name: 'Ore', glyph: '⛏️' }, iron: { name: 'Iron', glyph: '🔩' }, arms: { name: 'Arms', glyph: '⚔️' }, lore: { name: 'Lore', glyph: '📜' },
};
export type Cost = Partial<Record<Res, number>>;

export const AGES = ['', 'Settlement', 'Township', 'Kingdom', 'Empire'];
/** Gold buys 50 of a resource at the town hall or a market: a way out when one runs short. The price climbs with each purchase and eases back over time. */
export const TRADE_LOT = 50;
export const TRADE_PRICE: Partial<Record<Res, number>> = { wood: 40, food: 30, stone: 50 };
/** Regiments each military building can quarter. Regiments are people: raising one takes its soldiers from your homes. */
export const QUARTERS: Record<string, number> = { barracks: 3, range: 2, stables: 2, warpens: 1, citadel: 2 };
/** A house grows in steps as services reach it: base, then half again, then double. */
export const HOUSE_TIERS = [1, 1.5, 2];
export const TIER_NAMES = ['Cottages', 'Townhouses', 'Burgher houses'];

// ---------- Buildings ----------

export type BuildingCat = 'road' | 'housing' | 'food' | 'industry' | 'civic' | 'military';
export const CATS: { id: BuildingCat; name: string }[] = [
  { id: 'road', name: 'Roads' }, { id: 'housing', name: 'Homes' }, { id: 'food', name: 'Food' },
  { id: 'industry', name: 'Industry' }, { id: 'civic', name: 'Town' }, { id: 'military', name: 'Military' },
];

export interface BuildingDef {
  id: string; name: string; glyph: string; cat: BuildingCat; age: number;
  /** Footprint in tiles. */
  w: number; h: number;
  cost: Cost; jobs: number;
  /** Per minute at full staffing. */
  out?: Cost; uses?: Cost;
  house?: { race: RaceId; cap: number };
  appeal?: Partial<Record<RaceId, number>>; radius?: number;
  max?: number; desc: string;
  /** Special building of one people, opened by that people's legacy level. */
  race?: RaceId; lvl?: number; model?: string;
}

const B = (d: BuildingDef) => d;
export const BUILDINGS: BuildingDef[] = [
  B({ id: 'road', name: 'Road', glyph: '🛣️', cat: 'road', age: 1, w: 1, h: 1, cost: { wood: 1 }, jobs: 0, desc: 'Buildings only work beside a road that leads to the gate.' }),

  // homes: 4x4
  B({ id: 'cottage', name: 'Cottage', glyph: '🏠', cat: 'housing', age: 1, w: 4, h: 4, cost: { wood: 25 }, jobs: 0, house: { race: 'human', cap: 24 }, desc: 'Home for 24 humans.' }),
  B({ id: 'treehouse', name: 'Treehouse', glyph: '🌳', cat: 'housing', age: 1, w: 4, h: 4, cost: { wood: 35 }, jobs: 0, house: { race: 'elf', cap: 20 }, desc: 'Home for 20 elves.' }),
  B({ id: 'stonehall', name: 'Stone Lodge', glyph: '🏛️', cat: 'housing', age: 1, w: 4, h: 4, cost: { wood: 15, stone: 12 }, jobs: 0, house: { race: 'dwarf', cap: 22 }, desc: 'Home for 22 dwarves.' }),
  B({ id: 'longhouse', name: 'Longhouse', glyph: '🛖', cat: 'housing', age: 1, w: 4, h: 4, cost: { wood: 22 }, jobs: 0, house: { race: 'orc', cap: 28 }, appeal: { elf: -0.15, human: -0.05 }, radius: 5, desc: 'Home for 28 orcs. Elves dislike them nearby.' }),
  B({ id: 'burrow', name: 'Burrow', glyph: '🕳️', cat: 'housing', age: 1, w: 4, h: 4, cost: { wood: 18 }, jobs: 0, house: { race: 'goblin', cap: 32 }, appeal: { elf: -0.1, dwarf: -0.05 }, radius: 5, desc: 'Home for 32 goblins.' }),

  // food
  B({ id: 'hunter', name: "Hunter's Lodge", glyph: '🦌', cat: 'food', age: 1, w: 5, h: 5, cost: { wood: 35 }, jobs: 6, out: { food: 11 }, max: 2, desc: '+11 food a minute. At most two.' }),
  B({ id: 'farm', name: 'Farm', glyph: '🌾', cat: 'food', age: 1, w: 6, h: 8, cost: { wood: 40 }, jobs: 10, out: { food: 9 }, max: 3, desc: '+9 food a minute, doubled when a Mill grinds its grain. At most 3 in the city: large farms belong in outposts.' }),
  B({ id: 'mill', name: 'Windmill', glyph: '🌬️', cat: 'food', age: 2, w: 5, h: 5, cost: { wood: 70, stone: 30 }, jobs: 6, desc: 'Grinds the grain of up to three farms: their food doubles.' }),
  B({ id: 'bakery', name: 'Bakery', glyph: '🥖', cat: 'food', age: 3, w: 5, h: 5, cost: { wood: 80, stone: 60 }, jobs: 6, desc: 'Bakes the flour of one mill: +50% more food from its farms.' }),

  // industry
  B({ id: 'lumber', name: 'Lumber Camp', glyph: '🪓', cat: 'industry', age: 1, w: 6, h: 6, cost: { wood: 10, gold: 20, stone: 5 }, jobs: 10, out: { wood: 24 }, max: 2, desc: '+24 wood a minute. At most 2 in the city: lumberjacks belong in outposts.' }),
  B({ id: 'quarry', name: 'Quarry', glyph: '🪨', cat: 'industry', age: 1, w: 6, h: 6, cost: { wood: 55 }, jobs: 10, out: { stone: 13 }, max: 2, appeal: { dwarf: 0.1 }, radius: 8, desc: '+13 stone a minute. At most 2 in the city.' }),
  B({ id: 'mine', name: 'Mine', glyph: '⛏️', cat: 'industry', age: 2, w: 6, h: 6, cost: { wood: 90, stone: 30 }, jobs: 12, out: { ore: 12 }, max: 2, appeal: { dwarf: 0.2, goblin: 0.1, elf: -0.2 }, radius: 8, desc: '+12 ore a minute, at most 2 in the city. Ore must be smelted.' }),
  B({ id: 'smelter', name: 'Smelter', glyph: '🔥', cat: 'industry', age: 2, w: 5, h: 6, cost: { wood: 70, stone: 50 }, jobs: 8, uses: { ore: 12 }, out: { iron: 12 }, appeal: { elf: -0.15 }, radius: 7, desc: 'Turns 12 ore into 12 iron a minute.' }),
  B({ id: 'forge', name: 'Forge', glyph: '⚒️', cat: 'industry', age: 2, w: 6, h: 6, cost: { wood: 80, stone: 60 }, jobs: 8, uses: { iron: 8 }, out: { arms: 8 }, appeal: { dwarf: 0.25, elf: -0.1 }, radius: 8, desc: 'Turns 8 iron into 8 arms a minute. Troops need arms.' }),

  // town
  B({ id: 'townhall', name: 'Town Hall', glyph: '🏰', cat: 'civic', age: 1, w: 8, h: 8, cost: {}, jobs: 0, out: { gold: 8, wood: 6, food: 4 }, max: 1, appeal: { human: 0.1, elf: 0.1, dwarf: 0.1, orc: 0.1, goblin: 0.1 }, radius: 12, desc: 'The heart of your city. Advance to the next age here.' }),
  B({ id: 'well', name: 'Well', glyph: '⛲', cat: 'civic', age: 1, w: 3, h: 3, cost: { stone: 20 }, jobs: 0, appeal: { human: 0.15, elf: 0.1, dwarf: 0.1, orc: 0.1, goblin: 0.1 }, radius: 8, desc: 'Every race likes fresh water close by.' }),
  B({ id: 'tavern', name: 'Tavern', glyph: '🍺', cat: 'civic', age: 1, w: 6, h: 6, cost: { wood: 60 }, jobs: 6, out: { gold: 5 }, appeal: { human: 0.25, dwarf: 0.3, orc: 0.2, goblin: 0.15 }, radius: 10, desc: 'Humans, dwarves and orcs love it. Heroes for hire.' }),
  B({ id: 'grove', name: 'Moon Grove', glyph: '🌙', cat: 'civic', age: 1, w: 6, h: 6, cost: { wood: 50 }, jobs: 0, appeal: { elf: 0.4, human: 0.1, goblin: -0.1 }, radius: 10, desc: 'Elves will not settle without one.' }),
  B({ id: 'arena', name: 'Fighting Pit', glyph: '🏟️', cat: 'civic', age: 1, w: 8, h: 8, cost: { wood: 70 }, jobs: 4, out: { gold: 3 }, appeal: { orc: 0.4, goblin: 0.3, human: 0.05, elf: -0.25 }, radius: 11, desc: 'Orcs and goblins flock to it. Elves leave.' }),
  B({ id: 'market', name: 'Market', glyph: '🛒', cat: 'civic', age: 2, w: 8, h: 8, cost: { wood: 100, stone: 50 }, jobs: 8, out: { gold: 12 }, appeal: { human: 0.15, elf: 0.1, dwarf: 0.15, orc: 0.1, goblin: 0.3 }, radius: 11, desc: '+12 gold a minute and +10% tax.' }),
  B({ id: 'temple', name: 'Temple', glyph: '⛪', cat: 'civic', age: 2, w: 8, h: 10, cost: { wood: 120, stone: 90 }, jobs: 6, appeal: { human: 0.3, elf: 0.15, dwarf: 0.1, orc: -0.1 }, radius: 13, desc: 'Draws humans and elves. Blessings for your troops.' }),
  B({ id: 'library', name: 'Library', glyph: '📚', cat: 'civic', age: 2, w: 6, h: 6, cost: { wood: 100, stone: 60 }, jobs: 6, out: { lore: 8 }, appeal: { elf: 0.2, human: 0.1 }, radius: 9, desc: '+8 lore a minute. Lore pays for research.' }),
  B({ id: 'bank', name: 'Counting House', glyph: '🏦', cat: 'civic', age: 3, w: 6, h: 6, cost: { wood: 100, stone: 150 }, jobs: 6, out: { gold: 18 }, appeal: { dwarf: 0.1, goblin: 0.15 }, radius: 8, desc: '+18 gold a minute.' }),
  B({ id: 'magetower', name: 'Mage Tower', glyph: '🔮', cat: 'civic', age: 3, w: 6, h: 6, cost: { stone: 150, gold: 100 }, jobs: 6, out: { lore: 12 }, appeal: { elf: 0.25, human: 0.15, orc: -0.1 }, radius: 12, desc: '+12 lore a minute. Stronger hero magic.' }),
  B({ id: 'academy', name: 'Academy', glyph: '🎓', cat: 'civic', age: 4, w: 8, h: 8, cost: { wood: 200, stone: 300 }, jobs: 10, out: { lore: 20 }, max: 1, appeal: { elf: 0.2, human: 0.2, dwarf: 0.1 }, radius: 12, desc: '+20 lore a minute. Research is a quarter faster.' }),
  B({ id: 'grandtemple', name: 'Grand Temple', glyph: '🕍', cat: 'civic', age: 4, w: 10, h: 12, cost: { stone: 400, gold: 200 }, jobs: 8, max: 1, appeal: { human: 0.35, elf: 0.3, dwarf: 0.25, orc: 0.2, goblin: 0.2 }, radius: 18, desc: 'Every race is drawn to it from far across the city.' }),
  B({ id: 'monument', name: 'Great Monument', glyph: '🗿', cat: 'civic', age: 4, w: 10, h: 10, cost: { stone: 900, gold: 500, iron: 250 }, jobs: 0, max: 1, desc: 'A wonder of the age. Some missions are won by raising it.' }),

  // special buildings, one pair per people, earned through the legacy
  B({ id: 'granary', name: 'Granary', glyph: '🌽', cat: 'food', age: 1, w: 5, h: 5, cost: { wood: 80 }, jobs: 4, max: 1, race: 'human', lvl: 2, model: 'stables', desc: 'People and troops eat a fifth less.' }),
  B({ id: 'guildhall', name: 'Guildhall', glyph: '⚜️', cat: 'civic', age: 2, w: 8, h: 8, cost: { wood: 200, stone: 150 }, jobs: 8, out: { gold: 10 }, max: 1, race: 'human', lvl: 6, model: 'bank', desc: 'Every workshop yields 15% more. +10 gold.' }),
  B({ id: 'eldertree', name: 'Elder Tree', glyph: '🌲', cat: 'civic', age: 1, w: 6, h: 6, cost: { wood: 90 }, jobs: 0, out: { lore: 6 }, max: 1, race: 'elf', lvl: 2, model: 'treehouse', appeal: { elf: 0.3 }, radius: 14, desc: '+6 lore. Elves gather round it from far off.' }),
  B({ id: 'moonwell', name: 'Moonwell', glyph: '🌕', cat: 'military', age: 2, w: 6, h: 6, cost: { stone: 150, gold: 100 }, jobs: 4, max: 1, race: 'elf', lvl: 6, model: 'grove', desc: 'Wounded regiments recover twice as fast.' }),
  B({ id: 'wardrums', name: 'War Drums', glyph: '🥁', cat: 'military', age: 1, w: 3, h: 3, cost: { wood: 70 }, jobs: 2, max: 1, race: 'orc', lvl: 2, model: 'watchtower', desc: '+1 regiment.' }),
  B({ id: 'bloodarena', name: 'Blood Arena', glyph: '🩸', cat: 'military', age: 2, w: 8, h: 8, cost: { wood: 180, stone: 120 }, jobs: 6, out: { gold: 6 }, max: 1, race: 'orc', lvl: 6, model: 'arena', appeal: { orc: 0.2 }, radius: 12, desc: 'New regiments start as veterans.' }),
  B({ id: 'deepvault', name: 'Deep Vault', glyph: '⛰️', cat: 'industry', age: 1, w: 6, h: 6, cost: { wood: 90 }, jobs: 6, max: 1, race: 'dwarf', lvl: 2, model: 'mine', desc: '+30% stone and ore.' }),
  B({ id: 'greatforge', name: 'Great Forge', glyph: '🔨', cat: 'industry', age: 2, w: 8, h: 8, cost: { wood: 150, stone: 200 }, jobs: 10, max: 1, race: 'dwarf', lvl: 6, model: 'forge', desc: 'Forges work half again as fast. Gear costs a third less.' }),
  B({ id: 'scrapyard', name: 'Scrap Yard', glyph: '♻️', cat: 'industry', age: 1, w: 5, h: 5, cost: { wood: 60 }, jobs: 6, out: { wood: 8, iron: 3 }, max: 1, race: 'goblin', lvl: 2, model: 'lumber', desc: '+8 wood and +3 iron from scavenging.' }),
  B({ id: 'blackmarket', name: 'Black Market', glyph: '🎭', cat: 'civic', age: 2, w: 6, h: 6, cost: { wood: 150, stone: 80 }, jobs: 6, out: { gold: 20 }, max: 1, race: 'goblin', lvl: 6, model: 'market', desc: '+20 gold. Troops cost 15% less.' }),

  // military
  B({ id: 'watchtower', name: 'Watchtower', glyph: '🗼', cat: 'military', age: 1, w: 3, h: 3, cost: { wood: 30, stone: 30 }, jobs: 2, max: 6, desc: 'Adds a band of tower archers when the city is attacked.' }),
  B({ id: 'barracks', name: 'Barracks', glyph: '🛡️', cat: 'military', age: 1, w: 8, h: 6, cost: { wood: 80, stone: 20 }, jobs: 8, appeal: { orc: 0.15 }, radius: 9, desc: 'Recruit and drill infantry.' }),
  B({ id: 'walls', name: 'Gatehouse & Walls', glyph: '🧱', cat: 'military', age: 2, w: 4, h: 4, cost: { wood: 120, stone: 110 }, jobs: 4, max: 1, desc: 'Rings the city. Attackers must break the gate.' }),
  B({ id: 'range', name: 'Archery Range', glyph: '🎯', cat: 'military', age: 2, w: 8, h: 6, cost: { wood: 90, stone: 30 }, jobs: 6, appeal: { elf: 0.05 }, radius: 8, desc: 'Recruit missile troops.' }),
  B({ id: 'stables', name: 'Stables', glyph: '🐴', cat: 'military', age: 3, w: 8, h: 8, cost: { wood: 150, stone: 80 }, jobs: 8, desc: 'Recruit cavalry.' }),
  B({ id: 'runesmith', name: 'Runesmith', glyph: '💠', cat: 'military', age: 3, w: 6, h: 6, cost: { stone: 150, iron: 80 }, jobs: 8, max: 1, appeal: { dwarf: 0.2 }, radius: 10, desc: 'Runed weapons and plate armour.' }),
  B({ id: 'warpens', name: 'War Pens', glyph: '🐗', cat: 'military', age: 3, w: 8, h: 8, cost: { wood: 200, stone: 150, iron: 60 }, jobs: 8, max: 1, desc: 'House the great war-beasts: trolls, treants and golems.' }),
  B({ id: 'citadel', name: 'Citadel', glyph: '🏯', cat: 'military', age: 4, w: 10, h: 10, cost: { stone: 500, iron: 200, gold: 300 }, jobs: 12, max: 1, desc: '+2 regiments, an elite guard in every defence.' }),
];
export const BUILDING: Record<string, BuildingDef> = Object.fromEntries(BUILDINGS.map((b) => [b.id, b]));

// ---------- Research ----------

export interface TechDef {
  id: string; name: string; at: string; age: number; cost: Cost; secs: number; desc: string; needs?: string;
  /** A founding oath: only this people may take it, and only one of the pair. */
  race?: RaceId; rival?: string;
}
const T = (d: TechDef) => d;
export const TECHS: TechDef[] = [
  T({ id: 'age2', name: 'Advance to Township', at: 'townhall', age: 1, cost: { food: 300, wood: 250 }, secs: 45, desc: 'Unlocks mills, mines, forges, markets, temples, archers.' }),
  T({ id: 'age3', name: 'Advance to Kingdom', at: 'townhall', age: 2, cost: { food: 500, wood: 400, stone: 300, gold: 250 }, secs: 50, desc: 'Unlocks cavalry, war-beasts, runesmiths, mage towers.' }),
  T({ id: 'age4', name: 'Advance to Empire', at: 'townhall', age: 3, cost: { food: 900, stone: 600, iron: 300, gold: 600 }, secs: 60, desc: 'Unlocks the citadel, academy, grand temple and monument.' }),
  // founding oaths: one choice of two for each people, taken in the first age
  T({ id: 'grainstores', name: 'Oath of the Granary', at: 'townhall', age: 1, cost: { wood: 60, food: 40 }, secs: 20, race: 'human', rival: 'roadforts', desc: 'People eat 15% less, and the Township costs a quarter less food.' }),
  T({ id: 'roadforts', name: 'Oath of the Road', at: 'townhall', age: 1, cost: { wood: 60, stone: 30 }, secs: 20, race: 'human', rival: 'grainstores', desc: 'Watchtowers cost half. Every town you take keeps two extra militia.' }),
  T({ id: 'swiftoath', name: 'Oath of Swiftness', at: 'townhall', age: 1, cost: { wood: 50, food: 50 }, secs: 20, race: 'elf', rival: 'sacredgrove', desc: 'Your heroes gain 2 arcana and their abilities recover a quarter faster.' }),
  T({ id: 'sacredgrove', name: 'Oath of the Grove', at: 'townhall', age: 1, cost: { wood: 70 }, secs: 20, race: 'elf', rival: 'swiftoath', desc: 'Elves settle more readily, and an elf regiment needs only 18 elves.' }),
  T({ id: 'warband', name: 'Oath of the Warband', at: 'townhall', age: 1, cost: { food: 80 }, secs: 20, race: 'orc', rival: 'ironworks', desc: 'Orc regiments cost 30% less to raise, but half again as much upkeep.' }),
  T({ id: 'ironworks', name: 'Oath of Iron', at: 'townhall', age: 1, cost: { wood: 70, stone: 20 }, secs: 20, race: 'orc', rival: 'warband', desc: 'Mines and smelters open in the first age. Workshops yield 15% more.' }),
  T({ id: 'deepdelving', name: 'Oath of the Deep', at: 'townhall', age: 1, cost: { wood: 70 }, secs: 20, race: 'dwarf', rival: 'shieldoath', desc: 'Quarries and mines yield a quarter more.' }),
  T({ id: 'shieldoath', name: 'Oath of the Shield', at: 'townhall', age: 1, cost: { food: 60, stone: 20 }, secs: 20, race: 'dwarf', rival: 'deepdelving', desc: 'Infantry defend 6 points better.' }),
  T({ id: 'lootrights', name: 'Oath of Plunder', at: 'townhall', age: 1, cost: { food: 50 }, secs: 20, race: 'goblin', rival: 'swarmoath', desc: 'Gold plundered after battles is doubled.' }),
  T({ id: 'swarmoath', name: 'Oath of the Swarm', at: 'townhall', age: 1, cost: { food: 70 }, secs: 20, race: 'goblin', rival: 'lootrights', desc: 'You may keep one more regiment.' }),
  T({ id: 'timber', name: 'Timber Homes', at: 'townhall', age: 2, cost: { wood: 150, gold: 60 }, secs: 30, desc: 'Every home holds half again as many people.' }),
  T({ id: 'stonehomes', name: 'Stone Homes', at: 'townhall', age: 3, cost: { stone: 250, gold: 120 }, secs: 35, desc: 'Homes hold twice their first size.', needs: 'timber' }),
  T({ id: 'barrows', name: 'Wheelbarrows', at: 'townhall', age: 2, cost: { wood: 100, food: 100 }, secs: 25, desc: 'Workers do 15% more.' }),
  T({ id: 'axes', name: 'Two-man Saws', at: 'lumber', age: 1, cost: { food: 60, wood: 40 }, secs: 20, desc: '+25% wood.' }),
  T({ id: 'plough', name: 'Heavy Plough', at: 'farm', age: 1, cost: { food: 50, wood: 60 }, secs: 20, desc: '+25% food from farms.' }),
  T({ id: 'masonry', name: 'Masonry', at: 'quarry', age: 2, cost: { wood: 100, stone: 60 }, secs: 25, desc: '+25% stone. Tower archers hit harder.' }),
  T({ id: 'shafts', name: 'Deep Shafts', at: 'mine', age: 2, cost: { wood: 120, gold: 60 }, secs: 25, desc: '+25% ore.' }),
  T({ id: 'bellows', name: 'Great Bellows', at: 'smelter', age: 2, cost: { wood: 80, stone: 80 }, secs: 25, desc: 'Smelters work 25% faster.' }),
  T({ id: 'steel', name: 'Steel-making', at: 'forge', age: 2, cost: { iron: 60, gold: 80 }, secs: 30, desc: 'Regiments can be given steel weapons and mail.' }),
  T({ id: 'coinage', name: 'Coinage', at: 'market', age: 2, cost: { gold: 120 }, secs: 25, desc: '+20% tax.' }),
  T({ id: 'sermons', name: 'Battle Blessings', at: 'temple', age: 2, cost: { gold: 100, lore: 60 }, secs: 30, desc: 'All your troops stand firmer.' }),
  T({ id: 'scribes', name: 'Scribes', at: 'library', age: 2, cost: { gold: 80, lore: 40 }, secs: 25, desc: '+25% lore.' }),
  T({ id: 'drill', name: 'Drill', at: 'barracks', age: 1, cost: { food: 80, gold: 40 }, secs: 25, desc: 'Infantry attack and defend better.' }),
  T({ id: 'levy', name: 'Conscription', at: 'barracks', age: 3, cost: { food: 200, gold: 150 }, secs: 30, desc: '+2 regiments.' }),
  T({ id: 'fletching', name: 'Fletching', at: 'range', age: 2, cost: { wood: 100, gold: 60 }, secs: 25, desc: 'Missiles hit 20% harder.' }),
  T({ id: 'barding', name: 'Barding', at: 'stables', age: 3, cost: { iron: 80, gold: 100 }, secs: 30, desc: 'Cavalry is better armoured.' }),
  T({ id: 'runes', name: 'Rune-craft', at: 'runesmith', age: 3, cost: { iron: 100, lore: 100 }, secs: 35, desc: 'Regiments can be given runed weapons and plate.', needs: 'steel' }),
  T({ id: 'sorcery', name: 'High Sorcery', at: 'magetower', age: 3, cost: { gold: 150, lore: 150 }, secs: 35, desc: 'Hero abilities are a third stronger.' }),
  T({ id: 'beasts', name: 'Beast-taming', at: 'warpens', age: 3, cost: { food: 250, gold: 150 }, secs: 35, desc: 'Lets you raise great war-beasts.' }),
  T({ id: 'strategy', name: 'Grand Strategy', at: 'academy', age: 4, cost: { gold: 250, lore: 250 }, secs: 40, desc: '+2 regiments.' }),
  T({ id: 'siege', name: 'Siegecraft', at: 'academy', age: 4, cost: { wood: 200, iron: 100, lore: 150 }, secs: 35, desc: 'Gates fall twice as fast to your troops.' }),
  T({ id: 'guard', name: 'Royal Guard', at: 'citadel', age: 4, cost: { gold: 300, arms: 100 }, secs: 40, desc: 'All regiments are tougher.' }),
];
export const TECH: Record<string, TechDef> = Object.fromEntries(TECHS.map((t) => [t.id, t]));

// ---------- Units ----------

export type UnitKind = 'sword' | 'spear' | 'bow' | 'cav';

export interface UnitDef {
  id: string; name: string; race: RaceId; kind: UnitKind; men: number;
  hp: number; ma: number; md: number; wd: number; ar: number; speed: number; charge: number;
  range: number; rdmg: number; ammo: number; lead: number;
  /** Raising cost and per-minute upkeep (gold). */
  cost: Cost; upkeep: number;
  needs: string; age: number; tech?: string; scale: number; big?: boolean; desc: string;
  /** Special unit: only for the people who own it, from this legacy level. */
  lvl?: number;
}

const u = (d: Partial<UnitDef> & Pick<UnitDef, 'id' | 'name' | 'race' | 'kind' | 'men' | 'cost'>): UnitDef => ({
  hp: 10, ma: 28, md: 28, wd: 10, ar: 20, speed: 7, charge: 6, range: 0, rdmg: 0, ammo: 0,
  lead: 60, upkeep: 3, needs: 'barracks', age: 1, scale: 1, desc: '', ...d,
});

export const UNITS: UnitDef[] = [
  u({ id: 'militia', name: 'Militia', race: 'human', kind: 'spear', men: 30, hp: 8, ma: 20, md: 22, wd: 8, ar: 10, lead: 45, cost: { food: 30 }, upkeep: 1, needs: '', desc: 'Townsfolk with spears. Any race.' }),
  u({ id: 'footmen', name: 'Footmen', race: 'human', kind: 'sword', men: 40, ma: 32, md: 34, ar: 35, lead: 62, cost: { food: 50, gold: 25 }, upkeep: 3, desc: 'Reliable line infantry.' }),
  u({ id: 'spearmen', name: 'Spearmen', race: 'human', kind: 'spear', men: 40, ma: 26, md: 38, wd: 9, ar: 30, lead: 60, cost: { food: 45, gold: 20 }, upkeep: 3, desc: 'Hold the line. Strong against cavalry.' }),
  u({ id: 'knights', name: 'Knights', race: 'human', kind: 'cav', men: 20, hp: 22, ma: 40, md: 30, wd: 16, ar: 60, speed: 14, charge: 30, lead: 75, cost: { food: 90, gold: 80, arms: 40 }, upkeep: 7, needs: 'stables', age: 3, scale: 1.05, desc: 'Heavy cavalry. Devastating charge.' }),
  u({ id: 'rangers', name: 'Rangers', race: 'elf', kind: 'bow', men: 30, hp: 8, ma: 18, md: 18, wd: 7, ar: 10, speed: 8, range: 95, rdmg: 9, ammo: 22, lead: 62, cost: { food: 50, wood: 40, gold: 20 }, upkeep: 4, needs: 'range', age: 2, desc: 'Long-range archers.' }),
  u({ id: 'bladedancers', name: 'Bladedancers', race: 'elf', kind: 'sword', men: 30, ma: 42, md: 30, wd: 13, ar: 20, speed: 9.5, charge: 12, lead: 70, cost: { food: 60, gold: 40 }, upkeep: 4, desc: 'Fast, deadly, lightly armoured.' }),
  u({ id: 'ironbreakers', name: 'Ironbreakers', race: 'dwarf', kind: 'sword', men: 35, hp: 13, ma: 34, md: 46, wd: 11, ar: 75, speed: 5.5, charge: 2, lead: 80, cost: { food: 60, gold: 30, arms: 25 }, upkeep: 5, age: 2, scale: 0.85, desc: 'Slow wall of armour. Almost never run.' }),
  u({ id: 'thunderers', name: 'Thunderers', race: 'dwarf', kind: 'bow', men: 25, hp: 11, ma: 24, md: 26, wd: 9, ar: 45, speed: 5.5, range: 70, rdmg: 17, ammo: 16, lead: 72, cost: { food: 50, gold: 40, arms: 25 }, upkeep: 5, needs: 'range', age: 2, scale: 0.85, desc: 'Short range, punches through armour.' }),
  u({ id: 'brutes', name: 'Brutes', race: 'orc', kind: 'sword', men: 30, hp: 16, ma: 38, md: 22, wd: 16, ar: 20, speed: 7.5, charge: 18, lead: 58, cost: { food: 60, gold: 15 }, upkeep: 3, scale: 1.25, desc: 'Big, angry shock infantry.' }),
  u({ id: 'wolfriders', name: 'Wolf Riders', race: 'orc', kind: 'cav', men: 22, hp: 15, ma: 32, md: 22, wd: 12, ar: 20, speed: 16, charge: 20, lead: 55, cost: { food: 80, gold: 40 }, upkeep: 5, needs: 'stables', age: 3, desc: 'Fast raiders. Hunt archers.' }),
  u({ id: 'rabble', name: 'Goblin Rabble', race: 'goblin', kind: 'spear', men: 60, hp: 6, ma: 18, md: 16, wd: 7, ar: 5, speed: 8, charge: 3, lead: 38, cost: { food: 40 }, upkeep: 2, scale: 0.75, desc: 'A cheap, cowardly swarm.' }),
  u({ id: 'slingers', name: 'Slingers', race: 'goblin', kind: 'bow', men: 40, hp: 5, ma: 12, md: 12, wd: 5, ar: 5, speed: 8, range: 60, rdmg: 5, ammo: 20, lead: 35, cost: { food: 35, gold: 10 }, upkeep: 2, needs: 'range', age: 2, scale: 0.75, desc: 'Many stones, little courage.' }),
  // great war-beasts: few, huge, need the War Pens and Beast-taming
  u({ id: 'trolls', name: 'Trolls', race: 'orc', kind: 'sword', men: 8, hp: 95, ma: 46, md: 30, wd: 46, ar: 40, speed: 7, charge: 26, lead: 78, cost: { food: 220, gold: 100 }, upkeep: 9, needs: 'warpens', age: 3, tech: 'beasts', scale: 2.3, big: true, lvl: 3, desc: 'Eight monsters that scatter whole regiments.' }),
  u({ id: 'treants', name: 'Treants', race: 'elf', kind: 'sword', men: 8, hp: 110, ma: 40, md: 40, wd: 40, ar: 65, speed: 5, charge: 10, lead: 95, cost: { food: 120, wood: 250, lore: 80 }, upkeep: 8, needs: 'warpens', age: 3, tech: 'beasts', scale: 2.5, big: true, lvl: 3, desc: 'Walking oaks. Slow, and nearly unbreakable.' }),
  u({ id: 'golems', name: 'Rune Golems', race: 'dwarf', kind: 'sword', men: 8, hp: 120, ma: 38, md: 44, wd: 42, ar: 110, speed: 4.5, charge: 4, lead: 100, cost: { stone: 200, iron: 120, lore: 60 }, upkeep: 8, needs: 'warpens', age: 3, tech: 'beasts', scale: 2.3, big: true, lvl: 3, desc: 'Stone giants that shrug off arrows.' }),
  u({ id: 'paladins', name: 'Paladins', race: 'human', kind: 'cav', men: 16, hp: 30, ma: 48, md: 40, wd: 20, ar: 90, speed: 13, charge: 36, lead: 92, cost: { food: 140, gold: 160, arms: 80 }, upkeep: 10, needs: 'stables', age: 3, scale: 1.15, lvl: 3, desc: 'The finest heavy horse in the realm.' }),
  u({ id: 'wargs', name: 'Great Wargs', race: 'goblin', kind: 'cav', men: 24, hp: 14, ma: 30, md: 18, wd: 13, ar: 15, speed: 17, charge: 18, lead: 50, cost: { food: 90, gold: 30 }, upkeep: 4, needs: 'warpens', age: 3, tech: 'beasts', scale: 0.95, lvl: 3, desc: 'Goblin wolf-pack. Very fast.' }),
  // elite companies, the second special unit of each people
  u({ id: 'halberdiers', name: 'Royal Halberdiers', race: 'human', kind: 'spear', men: 36, hp: 13, ma: 40, md: 44, wd: 14, ar: 70, lead: 85, cost: { food: 80, gold: 60, arms: 40 }, upkeep: 6, age: 3, lvl: 7, desc: 'Plate-clad polearms. Nothing on horseback gets through.' }),
  u({ id: 'starbows', name: 'Star Archers', race: 'elf', kind: 'bow', men: 26, hp: 9, ma: 24, md: 22, wd: 9, ar: 20, speed: 8.5, range: 115, rdmg: 14, ammo: 28, lead: 78, cost: { food: 70, wood: 60, gold: 60, lore: 30 }, upkeep: 6, needs: 'range', age: 3, lvl: 7, desc: 'The longest reach on any field.' }),
  u({ id: 'blackguard', name: 'Blackguard', race: 'orc', kind: 'sword', men: 30, hp: 20, ma: 46, md: 34, wd: 20, ar: 65, speed: 7, charge: 20, lead: 80, cost: { food: 90, gold: 40, arms: 40 }, upkeep: 6, age: 3, scale: 1.3, lvl: 7, desc: 'The warboss\'s own. Armoured and merciless.' }),
  u({ id: 'hammerers', name: 'Hammerers', race: 'dwarf', kind: 'sword', men: 30, hp: 15, ma: 44, md: 46, wd: 18, ar: 95, speed: 5.5, charge: 4, lead: 95, cost: { food: 80, gold: 60, arms: 50 }, upkeep: 7, age: 3, scale: 0.88, lvl: 7, desc: 'The king\'s guard. They do not break.' }),
  u({ id: 'firepots', name: 'Fire-pot Throwers', race: 'goblin', kind: 'bow', men: 30, hp: 6, ma: 12, md: 12, wd: 5, ar: 5, speed: 8, range: 55, rdmg: 22, ammo: 12, lead: 45, cost: { food: 50, gold: 40, iron: 20 }, upkeep: 4, needs: 'range', age: 3, scale: 0.75, lvl: 7, desc: 'Short range, terrible burns.' }),
  // only ever raised by towers
  u({ id: 'towerguard', name: 'Tower Archers', race: 'human', kind: 'bow', men: 14, hp: 9, ma: 18, md: 22, wd: 7, ar: 25, speed: 7, range: 100, rdmg: 10, ammo: 30, lead: 75, cost: {}, upkeep: 0, needs: 'never', desc: '' }),
];
export const UNIT: Record<string, UnitDef> = Object.fromEntries(UNITS.map((x) => [x.id, x]));

export const WEAPON_TIERS = ['Iron', 'Steel', 'Runed'];
export const ARMOUR_TIERS = ['Padded', 'Mail', 'Plate'];
export const TIER_COST: Cost[] = [{}, { arms: 30, gold: 30 }, { arms: 60, gold: 80, lore: 30 }];
export const TIER_TECH = ['', 'steel', 'runes'];
export const MAX_REGS = 10;

// ---------- Heroes ----------

export type HeroClass = 'warlord' | 'archmage' | 'paladin' | 'ranger';
export interface AbilityDef { id: string; name: string; glyph: string; cd: number; target: 'ground' | 'self'; radius: number; range: number; desc: string }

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

export interface HeroClassDef { id: HeroClass; name: string; glyph: string; ranged: boolean; abilities: [string, string]; base: { might: number; command: number; arcana: number }; desc: string }
export const HERO_CLASSES: Record<HeroClass, HeroClassDef> = {
  warlord: { id: 'warlord', name: 'Warlord', glyph: '⚔️', ranged: false, abilities: ['warcry', 'cleave'], base: { might: 6, command: 4, arcana: 1 }, desc: 'Fights in the front rank.' },
  archmage: { id: 'archmage', name: 'Archmage', glyph: '🔮', ranged: true, abilities: ['fireball', 'blizzard'], base: { might: 1, command: 3, arcana: 7 }, desc: 'Destroys regiments from afar.' },
  paladin: { id: 'paladin', name: 'Paladin', glyph: '🛡️', ranged: false, abilities: ['heal', 'rally'], base: { might: 4, command: 6, arcana: 3 }, desc: 'Keeps the army standing.' },
  ranger: { id: 'ranger', name: 'Ranger', glyph: '🏹', ranged: true, abilities: ['volley', 'snare'], base: { might: 4, command: 3, arcana: 4 }, desc: 'Controls the field from range.' },
};
export const RARITIES = [
  { name: 'Common', color: '#c9d3df', bonus: 0 }, { name: 'Rare', color: '#58a6ff', bonus: 2 },
  { name: 'Epic', color: '#c98aff', bonus: 4 }, { name: 'Legendary', color: '#ffb84a', bonus: 7 },
];
/** Hero level-3 specialisations: each changes how one ability plays. */
export const FORKS: Record<HeroClass, [{ name: string; desc: string }, { name: string; desc: string }]> = {
  warlord: [{ name: 'Rampage', desc: 'Cleave recovers in 15 seconds instead of 25.' }, { name: 'Banner Lord', desc: 'War Cry reaches 60% further and lasts twice as long.' }],
  archmage: [{ name: 'Far Sight', desc: 'Spells reach half again as far.' }, { name: 'Deep Frost', desc: 'Blizzard and Fireball cover 40% more ground.' }],
  paladin: [{ name: 'Shepherd', desc: 'Rally reaches 50% further, and rallied troops return steadier.' }, { name: 'Bulwark', desc: 'Mend also hardens the healed troops for 15 seconds.' }],
  ranger: [{ name: 'Eagle Eye', desc: 'Arrow Storm reaches 40% further and hits a fifth harder.' }, { name: 'Trapper', desc: 'Snare lasts twice as long and holds tighter.' }],
};
/** Relics change one interaction rather than adding stats. Offered as a choice of two. */
export const RELICS: Record<string, { name: string; desc: string }> = {
  horn: { name: "Warden's Horn", desc: 'Troops that break near your hero rally at once, the first time.' },
  charm: { name: 'Bonechain Charm', desc: 'Your hero is never wounded after a battle and slowly heals while fighting.' },
  banner: { name: 'Standard of the Ford', desc: 'Regiments near your hero cannot be flanked.' },
  lantern: { name: 'Pathfinder Lantern', desc: 'Your armies march a third faster on the world map.' },
};
export const HERO_NAMES = ['Aldric', 'Seraphine', 'Thorgrim', 'Lyanna', 'Garruk', 'Isolde', 'Brann', 'Maelis', 'Korvath', 'Elowen', 'Durgan', 'Sylas', 'Ysolde', 'Ragnar', 'Nimue', 'Hakon', 'Vexa', 'Torin'];
export const ITEM_PREFIX = ['Ember', 'Frost', 'Storm', 'Dawn', 'Shadow', 'Iron', 'Moon', 'Blood', 'Star', 'Thorn'];
export const ITEM_NOUN = { weapon: ['Blade', 'Hammer', 'Staff', 'Bow', 'Axe', 'Spear'], armor: ['Plate', 'Mantle', 'Aegis', 'Hauberk', 'Cloak'], trinket: ['Ring', 'Amulet', 'Horn', 'Banner', 'Crown'] } as const;

// ---------- World ----------

export type Biome = 'plains' | 'forest' | 'mountain' | 'snow' | 'desert' | 'swamp' | 'badlands' | 'coast';
export interface CityDef {
  id: string; name: string; x: number; y: number; biome: Biome; bias: Record<RaceId, number>; owner: string;
  /** What a captured city sends home each minute. */
  tribute: Cost;
  /** A river runs past it: field battles here have a bridge and a ford. */
  river?: boolean;
  /** Set for land that can be claimed and worked, not a town. */
  /** Land provinces: the main kind, and every kind worked there. */
  site?: SiteKind; kinds?: SiteKind[]; size?: ProvSize;
}

// ---------- Land: resource sites between the towns ----------

export type SiteKind = 'wood' | 'stone' | 'ore' | 'food' | 'gold';
/** What a worked site of each kind gives at full staffing, per gatherer, per minute. */
export const SITE_KIND: Record<SiteKind, { name: string; res: Res; out: number; gatherer: string; icon: string; def: string }> = {
  wood: { name: 'Woodland', res: 'wood', out: 40, gatherer: 'Woodcutter', icon: 'lumber', def: 'woodcutter' },
  stone: { name: 'Stone hills', res: 'stone', out: 24, gatherer: 'Quarry', icon: 'quarry', def: 'quarry' },
  ore: { name: 'Ore seam', res: 'ore', out: 20, gatherer: 'Mine', icon: 'mine', def: 'mine' },
  food: { name: 'Fields', res: 'food', out: 36, gatherer: 'Farmstead', icon: 'farm', def: 'farmstead' },
  gold: { name: 'Crossroads', res: 'gold', out: 24, gatherer: 'Trading post', icon: 'market', def: 'tradepost' },
};
/** Provinces come in three sizes: the size of their clearing, and how much can be built there. */
export type ProvSize = 'small' | 'medium' | 'large';
export const PROV_SIZE: Record<ProvSize, { name: string; w: number; h: number; houses: number; gather: number; townHouses: number }> = {
  small: { name: 'Small', w: 36, h: 26, houses: 3, gather: 1, townHouses: 10 },
  medium: { name: 'Medium', w: 48, h: 34, houses: 5, gather: 2, townHouses: 20 },
  large: { name: 'Large', w: 60, h: 42, houses: 8, gather: 3, townHouses: 36 },
};
/** The largest clearing (older code and tests use these). */
export const POST_W = 40, POST_H = 28;
/** What you found on a province: an outpost works the land, a town grows people and pays taxes. */
export type ProvKind = 'outpost' | 'town';
export const FOUND: Record<ProvKind, { name: string; settlers: number; cost: Cost; need: number; desc: string }> = {
  outpost: { name: 'Outpost', settlers: 10, cost: { wood: 50, gold: 20 }, need: 60, desc: 'Woodcutters, mines and farms send what the land gives.' },
  town: { name: 'Town', settlers: 20, cost: { wood: 150, gold: 60, stone: 20 }, need: 80, desc: 'Homes, a well, a tavern and a market: people settle and pay taxes.' },
};
/** Gold a minute paid by each villager who has no work: a province of houses is a suburb. */
/** Idle villagers in an outpost pay nothing: taxes come from towns. */
export const SUBURB_TAX = 0;
/** Villagers one outpost yard needs to work at full pace. */
export const GATHER_CREW = 20;
/** The building that works each kind of land. */
export const GATHER_KIND: Record<string, SiteKind> = { woodcutter: 'wood', quarry: 'stone', mine: 'ore', farmstead: 'food', tradepost: 'gold' };
/** Buildings an outpost can hold, built by its villagers one at a time. `secs` is the time four villagers take. */
export interface PostDef { name: string; w: number; h: number; cost: Cost; secs: number; max: number; desc: string; icon: string; model?: string }
export const POST_DEFS: Record<string, PostDef> = {
  hall: { name: 'Outpost hall', w: 6, h: 6, cost: {}, secs: 30, max: 1, desc: 'The heart of the outpost. Build it first.', icon: 'townhall', model: 'townhall' },
  house: { name: 'House', w: 4, h: 4, cost: { wood: 30 }, secs: 18, max: 99, desc: 'Room for 20 villagers. Those without work pay tax.', icon: 'cottage' },
  barracks: { name: 'Barracks', w: 8, h: 6, cost: { wood: 80, stone: 20 }, secs: 40, max: 1, desc: 'Quarters 2 regiments and trains infantry who guard this province.', icon: 'barracks', model: 'barracks' },
  woodcutter: { name: 'Lumberjacks', w: 8, h: 8, cost: { wood: 10, gold: 25, stone: 10 }, secs: 30, max: 99, desc: 'A large lumber yard at the edge of the woods: 40 wood a minute with 20 villagers.', icon: 'lumber', model: 'lumber' },
  quarry: { name: 'Quarry', w: 8, h: 8, cost: { wood: 60, gold: 15 }, secs: 35, max: 99, desc: 'Cuts the rock at the edge: 24 stone a minute with 20 villagers.', icon: 'quarry', model: 'quarry' },
  mine: { name: 'Mine', w: 8, h: 8, cost: { wood: 80, gold: 20 }, secs: 40, max: 99, desc: 'Digs the ore seam at the edge: 20 ore a minute with 20 villagers.', icon: 'mine', model: 'mine' },
  farmstead: { name: 'Large farm', w: 8, h: 10, cost: { wood: 50 }, secs: 30, max: 99, desc: 'Wide fields and a barn: 36 food a minute with 20 villagers.', icon: 'farm', model: 'farm' },
  tradepost: { name: 'Trading post', w: 8, h: 8, cost: { wood: 60, gold: 25 }, secs: 35, max: 99, desc: 'Trades with passing caravans: 24 gold a minute with 20 villagers.', icon: 'market', model: 'market' },
  square: { name: 'Town square', w: 8, h: 8, cost: {}, secs: 40, max: 1, desc: 'The heart of the town. Build it first.', icon: 'townhall', model: 'townhall' },
  townhouse: { name: 'Town house', w: 4, h: 4, cost: { wood: 25 }, secs: 12, max: 36, desc: 'Home for 24. Grows with a well and a tavern, then a market and a temple.', icon: 'cottage' },
  well: { name: 'Well', w: 3, h: 3, cost: { stone: 20 }, secs: 10, max: 2, desc: 'Fresh water: homes grow to the next step with a tavern.', icon: 'well', model: 'well' },
  tavern: { name: 'Tavern', w: 6, h: 6, cost: { wood: 60 }, secs: 25, max: 1, desc: 'A place to gather: +5 gold, and homes grow.', icon: 'tavern', model: 'tavern' },
  market: { name: 'Market', w: 8, h: 8, cost: { wood: 100, stone: 50 }, secs: 35, max: 1, desc: '+12 gold, and homes grow to burgher houses with a temple.', icon: 'market', model: 'market' },
  temple: { name: 'Temple', w: 8, h: 10, cost: { wood: 120, stone: 90 }, secs: 45, max: 1, desc: 'Homes grow to burgher houses with a market.', icon: 'temple', model: 'temple' },
  post: { name: 'Guard post', w: 4, h: 4, cost: { wood: 20, stone: 30 }, secs: 20, max: 1, desc: 'Troops stationed at any barracks or guard post can be sent here in 20 seconds.', icon: 'watchtower', model: 'watchtower' },
  palisade: { name: 'Palisade', w: 3, h: 3, cost: { wood: 90 }, secs: 45, max: 1, desc: 'A wooden wall: attackers must break a gate.', icon: 'walls', model: 'walls' },
  tower: { name: 'Watchtower', w: 3, h: 3, cost: { wood: 35, stone: 35 }, secs: 25, max: 2, desc: 'Each adds a band of archers.', icon: 'watchtower', model: 'watchtower' },
};
export const SETTLERS = 10;
export const FOUND_COST: Cost = { wood: 50, gold: 20 };

const sb = { human: 1, elf: 1, dwarf: 1, orc: 1, goblin: 1 };
const site = (id: string, name: string, x: number, y: number, kind: SiteKind, also: SiteKind, size: ProvSize = 'medium', third?: SiteKind): CityDef => ({ id, name, x, y, biome: 'plains', bias: sb, owner: 'neutral', tribute: {}, site: kind, kinds: third ? [kind, also, third] : [kind, also], size });
export const SITES: CityDef[] = [
  site('oakvale', 'Oakvale', 395, 450, 'wood', 'food'),
  site('redfields', 'Redfields', 590, 535, 'food', 'gold'),
  site('brightmeadow', 'Brightmeadow', 380, 690, 'food', 'wood', 'small'),
  site('greystone', 'Greystone', 690, 410, 'stone', 'ore', 'small'),
  site('saltmarsh', 'Salt Marsh', 490, 790, 'gold', 'food', 'small'),
  site('fenwood', 'Fenwood', 830, 770, 'wood', 'food'),
  site('wolfpine', 'Wolfpine', 1010, 630, 'wood', 'stone'),
  site('dustfields', 'Dustfields', 1230, 470, 'food', 'gold', 'large', 'stone'),
  site('cinderpit', 'Cinder Pit', 1170, 590, 'ore', 'stone', 'small'),
  site('irondeep', 'Irondeep', 965, 250, 'ore', 'stone'),
  site('highpass', 'High Pass', 715, 215, 'stone', 'wood', 'small'),
  site('goldcrest', 'Goldcrest', 1300, 260, 'gold', 'ore'),
  site('frostpine', 'Frostpine', 430, 150, 'wood', 'stone'),
  site('ironhill', 'Ironhill', 470, 270, 'ore', 'wood', 'small'),
  site('ashgrove', 'Ashgrove', 130, 420, 'wood', 'food'),
];
export const isSite = (id: string) => !!CITY_DEF[id]?.site;
const bias = (human: number, elf: number, dwarf: number, orc: number, goblin: number): Record<RaceId, number> => ({ human, elf, dwarf, orc, goblin });

export const MAP_W = 1600;
export const MAP_H = 1000;

export const CITIES: CityDef[] = [
  { id: 'highmoor', name: 'Highmoor', x: 480, y: 560, biome: 'plains', bias: bias(1.3, 0.9, 0.9, 0.9, 0.9), owner: 'start', tribute: { food: 14, gold: 6 } },
  { id: 'stonegate', name: 'Stonegate', x: 820, y: 300, biome: 'mountain', bias: bias(1.0, 0.6, 1.4, 0.9, 1.0), owner: 'start', tribute: { stone: 10, ore: 6 } },
  { id: 'greenhollow', name: 'Greenhollow', x: 340, y: 340, biome: 'forest', bias: bias(1.0, 1.4, 0.7, 0.7, 0.9), owner: 'start', tribute: { wood: 14, lore: 4 } },
  { id: 'kragmaw', name: 'Kragmaw', x: 1290, y: 650, biome: 'badlands', bias: bias(0.7, 0.4, 0.9, 1.5, 1.3), owner: 'horde', tribute: { food: 10, arms: 4 } },
  { id: 'silvermere', name: 'Silvermere', x: 230, y: 170, biome: 'forest', bias: bias(0.9, 1.5, 0.6, 0.5, 0.7), owner: 'concord', tribute: { lore: 10, wood: 8 } },
  { id: 'karakdurn', name: 'Karak Durn', x: 1130, y: 190, biome: 'mountain', bias: bias(0.9, 0.5, 1.5, 0.8, 1.0), owner: 'hold', tribute: { iron: 8, gold: 8 } },
  { id: 'sunport', name: 'Sunport', x: 640, y: 810, biome: 'coast', bias: bias(1.3, 1.0, 0.9, 0.8, 1.2), owner: 'neutral', tribute: { gold: 16 } },
  { id: 'mirefen', name: 'Mirefen', x: 980, y: 790, biome: 'swamp', bias: bias(0.8, 0.7, 0.7, 1.1, 1.5), owner: 'neutral', tribute: { food: 10, wood: 6 }, river: true },
  { id: 'ashford', name: 'Ashford', x: 730, y: 540, biome: 'plains', bias: bias(1.2, 1.0, 1.0, 1.0, 1.0), owner: 'neutral', tribute: { food: 12, gold: 8 }, river: true },
  { id: 'wolfden', name: 'Wolfden', x: 1060, y: 480, biome: 'badlands', bias: bias(0.8, 0.6, 0.9, 1.4, 1.1), owner: 'neutral', tribute: { food: 8, arms: 3 } },
  { id: 'frostwatch', name: 'Frostwatch', x: 610, y: 140, biome: 'snow', bias: bias(1.1, 0.8, 1.3, 0.9, 0.7), owner: 'neutral', tribute: { stone: 8, iron: 4 } },
  { id: 'thornwood', name: 'Thornwood', x: 180, y: 560, biome: 'forest', bias: bias(0.9, 1.3, 0.7, 0.9, 1.0), owner: 'neutral', tribute: { wood: 16 } },
  { id: 'dunmarch', name: 'Dunmarch', x: 1410, y: 380, biome: 'desert', bias: bias(1.1, 0.7, 1.0, 1.1, 1.2), owner: 'neutral', tribute: { gold: 12, stone: 5 } },
  { id: 'saltcliff', name: 'Saltcliff', x: 330, y: 800, biome: 'coast', bias: bias(1.2, 0.9, 0.9, 0.9, 1.2), owner: 'neutral', tribute: { food: 10, gold: 8 } },
];
export const CITY_DEF: Record<string, CityDef> = Object.fromEntries([...CITIES, ...SITES].map((c) => [c.id, c]));
// The free towns of older versions are now empty provinces, larger than most, with the resources of their land.
const FREE_LAND: Record<string, [SiteKind, SiteKind, ProvSize, SiteKind | null]> = {
  sunport: ['gold', 'food', 'large', 'wood'],
  mirefen: ['food', 'wood', 'large', 'ore'],
  ashford: ['food', 'gold', 'large', 'wood'],
  wolfden: ['ore', 'stone', 'large', 'food'],
  frostwatch: ['stone', 'wood', 'large', null],
  thornwood: ['wood', 'food', 'large', null],
  dunmarch: ['gold', 'stone', 'large', 'food'],
  saltcliff: ['stone', 'gold', 'medium', 'food'],
};
for (const c of CITIES) {
  const f = FREE_LAND[c.id];
  if (!f) continue;
  c.site = f[0]; c.kinds = f[3] ? [f[0], f[1], f[3]] : [f[0], f[1]]; c.size = f[2]; c.tribute = {};
}
/** Every province that can be claimed. */
export const LANDS: CityDef[] = [...CITIES.filter((c) => c.site), ...SITES];

/** Kept for older references: towns that were joined by roads. Borders between provinces now decide who touches whom. */
export const ROADS: [string, string][] = [];

export interface FactionDef { id: string; name: string; color: string; units: string[]; heroClass: HeroClass; heroName: string }
export const PLAYER_COLOR = '#3f7fe0';
export const NEUTRAL_COLOR = '#e0d3a8';
export const SAVAGE_COLOR = '#7a3fae';
export const FACTIONS: FactionDef[] = [
  { id: 'horde', name: 'Ironfang Horde', color: '#c8463c', units: ['brutes', 'brutes', 'rabble', 'wolfriders', 'slingers'], heroClass: 'warlord', heroName: 'Gorzak the Red' },
  { id: 'concord', name: 'Silverleaf Concord', color: '#3fa873', units: ['rangers', 'bladedancers', 'rangers', 'spearmen'], heroClass: 'archmage', heroName: 'Aelindra' },
  { id: 'hold', name: 'Deepforge Hold', color: '#d98a2b', units: ['ironbreakers', 'thunderers', 'ironbreakers', 'footmen'], heroClass: 'paladin', heroName: 'Thane Borin' },
];
/** How each rival nation tends to fight, shown in diplomacy and used by its army. */
export const HABITS: Record<string, { text: string; edge: number; town: boolean; player: boolean }> = {
  horde: { text: 'Presses the weakest town it can reach, yours included', edge: 1.35, town: true, player: true },
  concord: { text: 'Takes free towns first; turns on you only when you outgrow it', edge: 1.5, town: true, player: false },
  hold: { text: 'Holds its passes and strikes back when your army is away', edge: 1.9, town: false, player: false },
};
export const FACTION: Record<string, FactionDef> = Object.fromEntries(FACTIONS.map((f) => [f.id, f]));

export function ownerColor(owner: string): string {
  if (owner === 'player') return PLAYER_COLOR;
  if (owner === 'savage') return SAVAGE_COLOR;
  return FACTION[owner]?.color ?? NEUTRAL_COLOR;
}
export function ownerName(owner: string): string {
  if (owner === 'player') return 'You';
  if (owner === 'savage') return 'Savage raiders';
  return FACTION[owner]?.name ?? 'Independent';
}

/** Raider lairs: where the savages come from. Each sits beside a city on the map. */
export interface LairDef { id: string; name: string; x: number; y: number; near: string }
export const LAIRS: LairDef[] = [
  { id: 'bonepit', name: 'The Bone Pit', x: 600, y: 660, near: 'highmoor' },
  { id: 'howling', name: 'Howling Caves', x: 900, y: 420, near: 'stonegate' },
  { id: 'blackfen', name: 'Blackfen Warren', x: 250, y: 440, near: 'greenhollow' },
  { id: 'ashpeak', name: 'Ashpeak Camp', x: 880, y: 640, near: 'ashford' },
];
/** Raid waves, weakest first. Later waves draw from further down the list. */
/** Seconds a regiment takes to move between any two of your barracks or guard posts. */
export const DEPLOY_SECS = 20;
/** Seconds of warning before a raid strikes the province it has picked. */
export const RAID_WARN = 180;
/** The raiders' stronghold that rises when every rival has fallen. */
export const SPIRE_NAME = 'The Black Spire';
export const SPIRE_GUARDS = ['brutes', 'brutes', 'brutes', 'trolls', 'trolls', 'wolfriders', 'wolfriders', 'slingers', 'slingers', 'rabble', 'rabble', 'trolls'];
export const RAID_UNITS = ['rabble', 'slingers', 'rabble', 'brutes', 'slingers', 'brutes', 'wolfriders', 'brutes', 'trolls', 'wolfriders', 'trolls'];

// ---------- City grid ----------

export const GRID_W = 64;
export const GRID_H = 48;
export const TILE = 2.5;
/** The city gate: a fixed road tile on the south edge that every road network must reach. */
export const GATE = (GRID_H - 1) * GRID_W + Math.floor(GRID_W / 2);

// ---------- Maps ----------

export interface MapDef {
  id: string; name: string; kind: string; brief: string;
  /** Wins needed to open it. */
  wins: number;
  home: string; cities: string[]; enemies: string[]; allies: string[];
  lairs: number; raidFirst: number; raidEvery: number; raidGrow: number;
  /** Minutes for the time bonus, and how much legacy a win is worth. */
  par: number; mult: number;
  /** A distinct optional goal for this map, with its reward in legacy. */
  bonus: { id: string; name: string; text: string; xp: number };
  /** In a team game, the game is lost if your ally is destroyed. */
  keepAlly?: boolean;
}

const WEST = ['highmoor', 'greenhollow', 'thornwood', 'saltcliff', 'frostwatch', 'silvermere'];
const MID = ['highmoor', 'ashford', 'sunport', 'mirefen', 'wolfden', 'kragmaw'];
const NORTH = ['stonegate', 'frostwatch', 'ashford', 'wolfden', 'dunmarch', 'karakdurn'];
const ALL = CITIES.map((c) => c.id);

export const MAPS: MapDef[] = [
  { id: 'duel_horde', name: 'The Red Marches', kind: '1 v 1', brief: 'You against the Ironfang Horde. Four free towns lie between you.', wins: 0, home: 'highmoor', cities: MID, enemies: ['horde'], allies: [], lairs: 1, raidFirst: 480, raidEvery: 320, raidGrow: 0.8, bonus: { id: 'toll', name: "Ashford's Toll", text: 'Hold Ashford before minute 15', xp: 70 }, par: 40, mult: 1 },
  { id: 'duel_concord', name: 'The Greenwood', kind: '1 v 1', brief: 'You against the Silverleaf Concord, through deep forest.', wins: 0, home: 'highmoor', cities: WEST, enemies: ['concord'], allies: [], lairs: 1, raidFirst: 480, raidEvery: 320, raidGrow: 0.8, bonus: { id: 'clear', name: 'Clear the Greenwood', text: 'Burn the raider lair before the third raid', xp: 70 }, par: 40, mult: 1 },
  { id: 'duel_hold', name: 'The High Passes', kind: '1 v 1', brief: 'You against Deepforge Hold, in the mountains.', wins: 0, home: 'stonegate', cities: NORTH, enemies: ['hold'], allies: [], lairs: 1, raidFirst: 480, raidEvery: 320, raidGrow: 0.8, bonus: { id: 'unbroken', name: 'Unbroken Walls', text: 'Never lose a raid', xp: 70 }, par: 40, mult: 1 },
  { id: 'ffa3', name: 'Three Crowns', kind: '3 all against all', brief: 'Horde and Concord each want the west, and so do you.', wins: 2, home: 'highmoor', cities: [...new Set([...WEST, ...MID])], enemies: ['horde', 'concord'], allies: [], lairs: 2, raidFirst: 450, raidEvery: 300, raidGrow: 1, bonus: { id: 'kingmaker', name: 'Kingmaker', text: 'Sign a trade pact with one rival, then break the other first', xp: 90 }, par: 48, mult: 1.5 },
  { id: 'team2', name: 'Sworn Allies', kind: '2 v 2', brief: 'You and the Silverleaf Concord against the Horde and the Hold. If the Concord falls, so do you.', wins: 4, home: 'highmoor', cities: ALL, enemies: ['horde', 'hold'], allies: ['concord'], lairs: 2, raidFirst: 450, raidEvery: 300, raidGrow: 1, keepAlly: true, bonus: { id: 'shield', name: 'Shield of the Concord', text: 'Win while your ally still holds its capital', xp: 110 }, par: 50, mult: 1.7 },
  { id: 'ffa4', name: 'War of Four Banners', kind: '4 all against all', brief: 'The whole continent, three rival nations, no friends unless you make them.', wins: 6, home: 'highmoor', cities: ALL, enemies: ['horde', 'concord', 'hold'], allies: [], lairs: 3, raidFirst: 420, raidEvery: 300, raidGrow: 1.1, bonus: { id: 'monument', name: 'Wonder of the Age', text: 'Raise the Great Monument', xp: 130 }, par: 55, mult: 2 },
];
export const MAP: Record<string, MapDef> = Object.fromEntries(MAPS.map((m) => [m.id, m]));
