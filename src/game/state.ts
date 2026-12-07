// Game state and rules: one city on a fine grid, resource chains, ages and research,
// savage raids on a timer, rival nations, tributary cities and mission goals.
import { adjacency } from './geo';
import { DEPLOY_SECS, RAID_WARN, SPIRE_GUARDS, SPIRE_NAME, type LairDef, GATHER_CREW, TRADE_LOT, TRADE_PRICE, FOUND, HOUSE_TIERS, LANDS, PROV_SIZE, QUARTERS, type ProvKind, type ProvSize, type SiteKind } from './data';
import {
 BUILDING, BUILDINGS, CITIES, CITY_DEF, FACTION, FACTIONS, GATE, GRID_H, GRID_W, HERO_CLASSES, HERO_NAMES, ITEM_NOUN, ITEM_PREFIX,
  FORKS, FOUND_COST, HABITS, LAIRS, MAP, MAX_REGS, POST_DEFS, POST_H, POST_W, RELICS, SETTLERS, SITES, SITE_KIND, SUBURB_TAX, GATHER_KIND, isSite, RACES, RACE_IDS, RAID_UNITS, RARITIES, RES, TECH, TIER_COST, TIER_TECH, UNIT, UNITS, ownerName,
  type Cost, type HeroClass, type RaceId, type Res,
} from './data';
import { award, heroSlots, loadLegacy, maxRarity, raceLevel, type Reward } from './legacy';

export interface Regiment { id: number; unit: string; men: number; xp: number; wt: number; at: number }
export interface Item { id: number; name: string; slot: 'weapon' | 'armor' | 'trinket'; might: number; command: number; arcana: number; relic?: string }
export interface Hero { id: number; name: string; cls: HeroClass; level: number; xp: number; might: number; command: number; arcana: number; points: number; wounded: number; items: Item[]; rar: number; fork?: number }
export interface Army {
  id: number; owner: string; hero: Hero; regs: Regiment[]; at: string; path: string[]; prog: number;
  /** Game time until which the army is out of its town (on an expedition), and the lair it is bound for. */
  away?: number; quest?: string;
  /** A rival's announced next move: the town it will march on, and when. */
  intent?: { to: string; day: number };
}
export interface Job { id: string; left: number; total: number }
export interface Bld { id: number; def: string; x: number; y: number; w: number; h: number; pop: number; left?: number; total?: number; model?: string; tier?: number }
/** `occ`: 0 empty, -1 road, otherwise a building id. */
export interface Town { occ: number[]; bl: Bld[] }
/** An outpost on a claimed site: the buildings on its plots and the villagers living there. */
export interface Post { town: Town; pop: number; arrive: number; kind?: ProvKind }
export interface City { id: string; owner: string; garrison: Regiment[]; post?: Post }
export interface FactionState { id: string; gold: number; war: boolean; truceUntil: number; alive: boolean; respawn: number; rest: number; rel: number; trade: boolean; ally: boolean; asked: number; passive: boolean; absent: boolean; team: number }
export interface Lair { id: string; alive: boolean; guards: Regiment[]; regrow?: number }
/** `stage`: 'field' = their army meets you outside the walls; 'walls' = the guards remain. */
export interface Pending { armyId: number; cityId: string; playerAttacks: boolean; lair?: string; raid?: boolean; stage?: 'field' | 'walls'; after?: string[] }
/** The opening decision: secure a nearby town, or strike the nearest raider lair. */
export interface Opening { stage: 'brief' | 'town' | 'lair' | 'done'; town: string; lair: string; until: number }
export type Priority = 'balanced' | 'food' | 'industry';
export interface Report { title: string; won: boolean; lines: string[] }
export interface LogEntry { id: number; day: number; text: string; tone: 'good' | 'bad' | 'info' }

export interface Game {
  v: number; mission: string; slot: number;
  /** Seconds of game time; `day` is the strategic tick (4 s). */
  t: number; day: number; frac: number; speed: number;
  res: Record<Res, number>; hungry: boolean; tax: number;
  race: RaceId; home: string; age: number; tech: Record<string, number>;
  /** Research under way, one for each kind of building (the town hall, the library, the barracks...). */
  labs: Record<string, Job>;
  /** Regiments in training, a queue for each military building: key "home|<building id>" or "<province>|<building id>". */
  train: Record<string, (Job & { unit: string })[]>;
  town: Town; cities: Record<string, City>; armies: Army[]; factions: Record<string, FactionState>;
  lairs: Record<string, Lair>; raid: { next: number; wave: number; won: number; from: string; plan: string[]; lost: number; target?: string; warned?: boolean };
  /** Regiments on their way between barracks and guard posts. */
  transit: { id: number; regs: Regiment[]; from: string; to: string; at: number }[];
  /** The raiders' stronghold, once revealed: where it stands and how strong it began. */
  spire?: { x: number; y: number; max: number };
  priority: Priority; opening: Opening | null; relicOffer: { ids: string[]; hero: number } | null;
  stash: Item[]; log: LogEntry[]; pending: Pending | null; report: Report | null;
  nextId: number; over: null | 'won' | 'lost'; tut: number; done: Record<string, number>;
  /** Legacy level of your people when the game began, and what the game earned at its end. */
  lvl: number; reward: Reward | null;
  /** Wall-clock time of the last save, and a counter that only goes up. */
  savedAt: number; rev: number;
  /** Aftermath of a field win, carried into the walls decision. */
  fieldNote?: string[];
}

const SAVE_KEY = 'citadels-legions-slot-';
const SAVE_V = 11;
export const SLOTS = [1, 2, 3];
export const DAY_SECONDS = 4;
const DM = DAY_SECONDS / 60; // minutes per strategic tick
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const has = (g: Game, tech: string) => !!g.tech[tech];

// ---------- helpers ----------

export function say(g: Game, text: string, tone: LogEntry['tone'] = 'info') {
  g.log.push({ id: g.nextId++, day: g.day, text, tone });
  if (g.log.length > 40) g.log.shift();
}
export function mark(g: Game, key: string) { g.done[key] = (g.done[key] ?? 0) + 1; }
export function canPay(g: Game, c: Cost): Res | null {
  for (const r of RES) if ((c[r] ?? 0) > g.res[r] + 0.001) return r;
  return null;
}
function pay(g: Game, c: Cost) { for (const r of RES) g.res[r] -= c[r] ?? 0; }
export function costText(c: Cost): string {
  return RES.filter((r) => c[r]).map((r) => `${Math.round(c[r]!)} ${r}`).join(' · ') || 'free';
}
export function mkReg(g: Game, unit: string, tier = 0): Regiment { return { id: g.nextId++, unit, men: UNIT[unit].men, xp: 0, wt: tier, at: tier }; }
export function mkHero(g: Game, cls: HeroClass, name?: string, level = 1, rar = 0): Hero {
  const b = HERO_CLASSES[cls].base, e = Math.floor((level - 1) * 0.5) + RARITIES[rar].bonus;
  return { id: g.nextId++, name: name ?? pick(HERO_NAMES), cls, level, xp: 0, might: b.might + e, command: b.command + e, arcana: b.arcana + e, points: 0, wounded: 0, items: [], rar };
}
export function heroStat(h: Hero, k: 'might' | 'command' | 'arcana'): number { return h[k] + h.items.reduce((s, it) => s + it[k], 0); }
export function regLevel(r: Regiment): number { return Math.min(5, Math.floor(r.xp / 40)); }
export function regPower(r: Regiment): number {
  const d = UNIT[r.unit];
  const q = (d.ma + d.md + d.wd * 2 + d.ar / 2 + d.rdmg * 2.5) / 100;
  return r.men * (d.hp / 10) * q * (1 + 0.15 * r.wt + 0.15 * r.at) * (1 + 0.05 * regLevel(r));
}
export const regsPower = (regs: Regiment[]) => regs.reduce((s, r) => s + regPower(r), 0);
export const armyPower = (a: Army) => regsPower(a.regs) * (a.hero.wounded > 0 ? 1 : 1 + 0.03 * (a.hero.level + heroStat(a.hero, 'command')));
/** Towns only (not claimed land). */
export const townsOf = (g: Game, owner: string) => Object.values(g.cities).filter((c) => c.owner === owner && !isSite(c.id));
export const sitesOf = (g: Game, owner: string) => Object.values(g.cities).filter((c) => c.owner === owner && isSite(c.id));
/** Roads out of a city, on this map. */
/** Provinces bordering this one on the current map. */
export const nb = (g: Game, id: string): string[] => adjacency(Object.keys(g.cities))[id] ?? [];
export function armiesAt(g: Game, cityId: string, owner?: string): Army[] {
  return g.armies.filter((a) => a.at === cityId && a.path.length === 0 && !((a.away ?? 0) > g.t) && (owner === undefined || a.owner === owner));
}

// ---------- the town grid ----------

const tx = (i: number) => i % GRID_W, ty = (i: number) => Math.floor(i / GRID_W);
export function bldOf(t: Town, id: number): Bld | undefined { return t.bl.find((b) => b.id === id); }
export function countOf(t: Town, def: string): number { return t.bl.reduce((n, b) => n + (b.def === def && !b.left ? 1 : 0), 0); }
const countAll = (t: Town, def: string) => t.bl.reduce((n, b) => n + (b.def === def ? 1 : 0), 0);
/** Seconds a building takes to raise with one crew of builders: bigger, dearer buildings take longer. */
export function buildSecs(defId: string): number {
  const c = BUILDING[defId].cost, total = RES.reduce((a, r) => a + (c[r] ?? 0), 0);
  return Math.round(Math.max(6, Math.min(200, 6 + total / 5)));
}
/** Builder crews: the town hall keeps one, and every 120 people add another, up to four. */
export const crews = (g: Game) => Math.min(4, 1 + Math.floor(racePop(g, null) / 120)) + (has(g, 'masonry') ? 1 : 0);
export const sites = (g: Game) => g.town.bl.filter((b) => (b.left ?? 0) > 0);

/** Road tiles reachable from the gate, and which buildings touch them. */
export function links(t: Town): { net: boolean[]; ok: Set<number> } {
  const net = new Array<boolean>(t.occ.length).fill(false);
  const ok = new Set<number>();
  const raw = new Set(t.bl.filter((b) => b.left).map((b) => b.id));
  if (t.occ[GATE] !== -1) return { net, ok };
  const q = [GATE];
  net[GATE] = true;
  while (q.length) {
    const i = q.pop()!, x = tx(i);
    for (const n of [x > 0 ? i - 1 : -1, x < GRID_W - 1 ? i + 1 : -1, i - GRID_W, i + GRID_W]) {
      if (n < 0 || n >= t.occ.length) continue;
      if (t.occ[n] === -1) { if (!net[n]) { net[n] = true; q.push(n); } }
      else if (t.occ[n] > 0 && !raw.has(t.occ[n])) ok.add(t.occ[n]);
    }
  }
  return { net, ok };
}

/** What a building costs this city (oaths can change it). */
export function buildCost(g: Game, defId: string): Cost {
  const c = BUILDING[defId].cost;
  if (defId === 'watchtower' && has(g, 'roadforts')) { const o: Cost = {}; for (const r of RES) if (c[r]) o[r] = Math.ceil(c[r]! / 2); return o; }
  return c;
}
/** What a research costs this city. */
export function techCost(g: Game, id: string): Cost {
  const c = TECH[id].cost;
  if (id === 'age2' && has(g, 'grainstores')) return { ...c, food: Math.round((c.food ?? 0) * 0.75) };
  return c;
}
const earlyIron = (g: Game, defId: string) => has(g, 'ironworks') && (defId === 'mine' || defId === 'smelter');
/** Whether a footprint is free (a building being moved may overlap itself) and, for buildings, beside a road. */
function fits(t: Town, x: number, y: number, w: number, h: number, road: boolean, self = 0): string | null {
  if (x < 0 || y < 0 || x + w > GRID_W || y + h > GRID_H) return 'Outside the city';
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { const o = t.occ[j * GRID_W + i]; if (o !== 0 && o !== self) return 'Something is in the way'; }
  if (!road) return null;
  // every building needs a road to the gate along one of its sides
  const { net } = links(t);
  let touch = false;
  for (let i = x; i < x + w && !touch; i++) touch = (y > 0 && net[(y - 1) * GRID_W + i]) || (y + h < GRID_H && net[(y + h) * GRID_W + i]);
  for (let j = y; j < y + h && !touch; j++) touch = (x > 0 && net[j * GRID_W + x - 1]) || (x + w < GRID_W && net[j * GRID_W + x + w]);
  return touch ? null : 'Must touch a road';
}
/** Pick a building up and set it down elsewhere, free, keeping everything about it (its people, its progress). */
export function moveBlock(g: Game, id: number, x: number, y: number, w: number, h: number): string | null {
  const b = bldOf(g.town, id);
  if (!b) return 'Nothing to move';
  if (b.x === x && b.y === y && b.w === w && b.h === h) return 'Already here';
  return fits(g.town, x, y, w, h, true, id);
}
export function moveBuilding(g: Game, id: number, x: number, y: number, w: number, h: number): string | null {
  const e = moveBlock(g, id, x, y, w, h);
  if (e) return e;
  const t = g.town, b = bldOf(t, id)!;
  for (let i = 0; i < t.occ.length; i++) if (t.occ[i] === id) t.occ[i] = 0;
  b.x = x; b.y = y; b.w = w; b.h = h;
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) t.occ[j * GRID_W + i] = id;
  mark(g, 'moved');
  return null;
}
export function placeBlock(g: Game, defId: string, x: number, y: number, w: number, h: number): string | null {
  const d = BUILDING[defId], t = g.town;
  if (d.age > g.age && !earlyIron(g, defId)) return `Needs the ${['', '', 'Township', 'Kingdom', 'Empire'][d.age]} age`;
  if (d.race && (d.race !== g.race || g.lvl < (d.lvl ?? 0))) return d.race !== g.race ? `Only ${RACES[d.race].plural.toLowerCase()} build this` : `Unlocks at ${RACES[d.race].name} level ${d.lvl}`;
  if (d.max && countAll(t, defId) >= d.max) return d.max === 1 ? 'Already built' : `At most ${d.max}`;
  const e = fits(t, x, y, w, h, defId !== 'road');
  if (e) return e;
  const short = canPay(g, buildCost(g, defId));
  if (short) return `Not enough ${short}`;
  return null;
}
export function place(g: Game, defId: string, x: number, y: number, w: number, h: number): boolean {
  if (placeBlock(g, defId, x, y, w, h)) return false;
  const d = BUILDING[defId], t = g.town;
  pay(g, buildCost(g, defId));
  if (defId === 'road') { t.occ[y * GRID_W + x] = -1; return true; }
  const secs = buildSecs(defId);
  const b: Bld = { id: g.nextId++, def: defId, x, y, w, h, pop: 0, left: secs, total: secs };
  t.bl.push(b);
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) t.occ[j * GRID_W + i] = b.id;
  mark(g, d.cat === 'housing' ? 'home' : defId);
  if (d.appeal && d.cat === 'civic') mark(g, 'service');
  return true;
}
export function demolish(g: Game, idx: number) {
  const t = g.town, v = t.occ[idx];
  if (v === -1) { if (idx !== GATE) t.occ[idx] = 0; return; }
  const b = bldOf(t, v);
  if (!b || b.def === 'townhall') return;
  // a site not yet built gives everything back
  for (const r of RES) g.res[r] += Math.floor((BUILDING[b.def].cost[r] ?? 0) * (b.left ? 1 : 0.5));
  t.bl.splice(t.bl.indexOf(b), 1);
  for (let i = 0; i < t.occ.length; i++) if (t.occ[i] === v) t.occ[i] = 0;
}

function seedTown(g: Game): Town {
  const t: Town = { occ: new Array(GRID_W * GRID_H).fill(0), bl: [] };
  const cx = Math.floor(GRID_W / 2), cy = Math.floor(GRID_H / 2);
  const put = (def: string, x: number, y: number, pop = 0) => {
    const d = BUILDING[def];
    const b: Bld = { id: g.nextId++, def, x, y, w: d.w, h: d.h, pop };
    t.bl.push(b);
    for (let j = y; j < y + d.h; j++) for (let i = x; i < x + d.w; i++) t.occ[j * GRID_W + i] = b.id;
  };
  for (let y = cy + 2; y < GRID_H; y++) t.occ[y * GRID_W + cx] = -1;
  for (let x = cx - 12; x <= cx + 12; x++) t.occ[(cy + 2) * GRID_W + x] = -1;
  put('townhall', cx - 4, cy - 6);
  put('barracks', cx + 5, cy - 4);
  const home = BUILDINGS.find((b) => b.house?.race === g.race)!;
  for (const x of [cx - 13, cx - 9, cx - 5, cx + 2, cx + 6, cx + 10]) put(home.id, x, cy + 3, home.house!.cap * 0.8);
  return t;
}

// ---------- economy ----------

export interface RaceStat { pop: number; cap: number; appeal: number; wish: string }
const FOOD_JOBS = new Set(['farm', 'hunter', 'mill', 'bakery', 'granary']);
const WORK_JOBS = new Set(['lumber', 'quarry', 'mine', 'smelter', 'forge', 'deepvault', 'greatforge', 'scrapyard']);
export const jobGroup = (def: string) => (FOOD_JOBS.has(def) ? 'food' : WORK_JOBS.has(def) ? 'industry' : 'town');
/** How far (in tiles, centre to centre) a mill reaches its farms, and a bakery its mills' farms. */
export const MILL_REACH = 12;
const near = (a: Bld, b: Bld, r: number) => Math.max(Math.abs(a.x + a.w / 2 - b.x - b.w / 2), Math.abs(a.y + a.h / 2 - b.y - b.h / 2)) <= r;
/** Which farms each connected mill grinds for (up to three, nearest first), and which of those a bakery serves. */
export function foodLinks(g: Game, ok: Set<number>): { milled: Set<number>; baked: Set<number>; byMill: Map<number, number[]> } {
  const farms = g.town.bl.filter((b) => b.def === 'farm' && ok.has(b.id));
  const milled = new Set<number>(), baked = new Set<number>(), byMill = new Map<number, number[]>();
  const dist = (a: Bld, b: Bld) => Math.max(Math.abs(a.x + a.w / 2 - b.x - b.w / 2), Math.abs(a.y + a.h / 2 - b.y - b.h / 2));
  for (const m of g.town.bl.filter((b) => b.def === 'mill' && ok.has(b.id))) {
    const got = farms.filter((f) => !milled.has(f.id) && near(m, f, MILL_REACH)).sort((a, b) => dist(m, a) - dist(m, b)).slice(0, 3);
    got.forEach((f) => milled.add(f.id));
    byMill.set(m.id, got.map((f) => f.id));
  }
  for (const k of g.town.bl.filter((b) => b.def === 'bakery' && ok.has(b.id))) {
    const got = farms.filter((f) => milled.has(f.id) && !baked.has(f.id) && near(k, f, MILL_REACH)).sort((a, b) => dist(k, a) - dist(k, b)).slice(0, 3);
    got.forEach((f) => baked.add(f.id));
    byMill.set(k.id, got.map((f) => f.id));
  }
  return { milled, baked, byMill };
}

export interface Stats {
  races: Record<RaceId, RaceStat>; pop: number; cap: number;
  jobs: number; workers: number; eff: number; unlinked: number;
  /** Staffing of each kind of work after the city's worker priority. */
  effFood: number; effWork: number; effTown: number; jobsBy: Record<'food' | 'industry' | 'town', number>;
  /** Net change per minute. Processed goods assume their inputs are in stock. */
  net: Record<Res, number>; tax: number; upkeep: number; eat: number;
  farms: number; milled: number; baked: number;
  /** Gold a minute spent keeping outposts, and how many are cut off from the capital. */
  landUpkeep: number; landCut: number;
}
const TAX_MULT = [0.6, 1, 1.5];
const TAX_APPEAL = [0.15, 0, -0.2];
export const TAX_NAMES = ['Low', 'Fair', 'High'];
const centre = (b: Bld) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

export function houseCap(g: Game, b: Bld): number {
  return Math.round(BUILDING[b.def].house!.cap * HOUSE_TIERS[(b.tier ?? 1) - 1] * (1 + (has(g, 'timber') ? 0.25 : 0) + (has(g, 'stonehomes') ? 0.25 : 0)));
}
const SOCIAL = ['tavern', 'grove', 'arena', 'eldertree', 'bloodarena'];
const FAITH = ['temple', 'grandtemple', 'magetower'];
/** What a house needs nearby to grow: a well and a gathering place, then a market and a temple too. */
export function houseTier(near: Set<string>): { tier: number; wants: string[] } {
  const w: string[] = [];
  if (!near.has('well')) w.push('well');
  if (!SOCIAL.some((x) => near.has(x))) w.push('tavern');
  if (w.length) return { tier: 1, wants: w };
  if (!near.has('market')) w.push('market');
  if (!FAITH.some((x) => near.has(x))) w.push('temple');
  return { tier: w.length ? 2 : 3, wants: w };
}

export function houseAppeal(g: Game, b: Bld, ok: Set<number>): { appeal: number; near: Set<string> } {
  const near = new Set<string>();
  if (!ok.has(b.id)) return { appeal: 0, near };
  const race = BUILDING[b.def].house!.race, c = centre(b);
  const best: Record<string, number> = {};
  for (const s of g.town.bl) {
    const d = BUILDING[s.def];
    if (s === b || !d.appeal || !ok.has(s.id)) continue;
    const sc = centre(s);
    if (Math.max(Math.abs(sc.x - c.x), Math.abs(sc.y - c.y)) > (d.radius ?? 6)) continue;
    near.add(d.id);
    const v = d.appeal[race];
    if (v !== undefined) best[d.id] = v;
  }
  // the people who founded the city settle readily; others need more persuading
  let a = 0.42 + (race === g.race ? 0.18 : 0) + (race === 'elf' && has(g, 'sacredgrove') ? 0.15 : 0) + TAX_APPEAL[g.tax] + (g.hungry ? -0.3 : 0);
  for (const k in best) a += best[k];
  return { appeal: clamp(a * (race === g.race ? Math.max(1, CITY_DEF[g.home].bias[race]) : CITY_DEF[g.home].bias[race]), 0, 1), near };
}

export function playerRegs(g: Game): Regiment[] {
  return [...g.cities[g.home].garrison, ...g.armies.filter((a) => a.owner === 'player').flatMap((a) => a.regs)];
}
export function armyCap(g: Game): number {
  let n = 0;
  for (const b of g.town.bl) if (!b.left) n += QUARTERS[b.def] ?? 0;
  for (const c of sitesOf(g, 'player')) n += 2 * postDone(c, 'barracks');
  return n + (has(g, 'levy') ? 2 : 0) + (has(g, 'strategy') ? 2 : 0) + (countOf(g.town, 'wardrums') ? 1 : 0) + (has(g, 'swarmoath') ? 1 : 0);
}
/** Every regiment you keep anywhere: armies, the capital's garrison and guards in your provinces. */
export function allRegs(g: Game): Regiment[] {
  return [...playerRegs(g), ...sitesOf(g, 'player').flatMap((c) => c.garrison)];
}
/** People of a race free to be called up (a few always stay home). */
export const spare = (g: Game, race: RaceId | null) => Math.max(0, racePop(g, race) - 10);
/** Soldiers return home (to homes with room) when a regiment is sent home. */
export function sendHome(g: Game, r: Regiment) {
  let n = r.men;
  for (const b of g.town.bl) {
    const h = BUILDING[b.def].house;
    if (!h || b.left || (h.race !== UNIT[r.unit].race && UNIT[r.unit].id !== 'militia')) continue;
    const room = houseCap(g, b) - b.pop, k = Math.min(room, n);
    if (k > 0) { b.pop += k; n -= k; }
    if (n <= 0) break;
  }
}
export function tradeIncome(g: Game): number {
  let n = 0;
  for (const f of Object.values(g.factions)) if (f.trade && f.alive) n += 10 + 4 * townsOf(g, f.id).length;
  return n;
}

export function stats(g: Game): Stats {
  const races = {} as Record<RaceId, RaceStat>;
  for (const r of RACE_IDS) races[r] = { pop: 0, cap: 0, appeal: 0, wish: '' };
  const net = {} as Record<Res, number>;
  for (const r of RES) net[r] = 0;
  const s: Stats = { races, pop: 0, cap: 0, jobs: 0, workers: 0, eff: 1, unlinked: 0, effFood: 1, effWork: 1, effTown: 1, jobsBy: { food: 0, industry: 0, town: 0 }, net, tax: 0, upkeep: 0, eat: 0, farms: 0, milled: 0, baked: 0, landUpkeep: 0, landCut: 0 };
  const { ok } = links(g.town);
  const missing: Record<RaceId, Record<string, number>> = { human: {}, elf: {}, dwarf: {}, orc: {}, goblin: {} };
  const cut: Record<RaceId, boolean> = { human: false, elf: false, dwarf: false, orc: false, goblin: false };
  const n: Record<string, number> = {};
  for (const b of g.town.bl) {
    const d = BUILDING[b.def];
    if (b.left) continue; // still being built
    if (d.house) {
      const rs = races[d.house.race], cap = houseCap(g, b);
      rs.pop += b.pop; rs.cap += cap;
      if (!ok.has(b.id)) { s.unlinked++; cut[d.house.race] = true; continue; }
      const { appeal, near } = houseAppeal(g, b, ok);
      rs.appeal += appeal * cap;
      for (const sv of BUILDINGS) {
        const v = sv.appeal?.[d.house.race] ?? 0;
        if (v >= 0.15 && sv.age <= g.age && !near.has(sv.id)) missing[d.house.race][sv.id] = (missing[d.house.race][sv.id] ?? 0) + v;
      }
      continue;
    }
    if (!ok.has(b.id)) { s.unlinked++; continue; }
    n[b.def] = (n[b.def] ?? 0) + 1;
    s.jobs += d.jobs;
    s.jobsBy[jobGroup(b.def)] += d.jobs;
  }
  for (const r of RACE_IDS) {
    const rs = races[r];
    if (rs.cap > 0) {
      rs.appeal /= rs.cap;
      const m = Object.entries(missing[r]).sort((a, b) => b[1] - a[1])[0];
      rs.wish = cut[r] ? 'Some homes have no road' : rs.appeal > 0.95 ? 'Content' : m ? `Wants a ${BUILDING[m[0]].name} nearby` : g.hungry ? 'Hungry' : g.tax === 2 ? 'Taxes too high' : 'Settling in';
    } else rs.wish = 'No homes';
    s.pop += rs.pop; s.cap += rs.cap;
    s.tax += rs.pop * RACES[r].tax * 0.075 * TAX_MULT[g.tax];
    s.eat += rs.pop * RACES[r].food * 0.0325;
  }
  const share = (r: RaceId) => (s.pop > 0 ? races[r].pop / s.pop : 0);
  s.workers = s.pop * 0.6 * (has(g, 'barrows') ? 1.15 : 1);
  s.eff = s.jobs > 0 ? Math.min(1, s.workers / s.jobs) : 1;
  // workers go to the city's priority first; whatever is left is shared by the rest
  const J = s.jobsBy;
  if (g.priority === 'balanced') s.effFood = s.effWork = s.effTown = s.eff;
  else {
    const order: ('food' | 'industry' | 'town')[] = g.priority === 'food' ? ['food', 'industry', 'town'] : ['industry', 'food', 'town'];
    let left = s.workers;
    const eff: Record<string, number> = {};
    for (const k of order) { eff[k] = J[k] > 0 ? Math.min(1, left / J[k]) : 1; left = Math.max(0, left - J[k] * eff[k]); }
    s.effFood = eff.food; s.effWork = eff.industry; s.effTown = eff.town;
  }
  const bonus = n.guildhall ? 1.15 : 1;
  const effOf = (def: string) => (jobGroup(def) === 'food' ? s.effFood : jobGroup(def) === 'industry' ? s.effWork * (has(g, 'ironworks') ? 1.15 : 1) : s.effTown) * bonus;
  const e = s.effFood * bonus;
  const out = (def: string, res: Res) => (n[def] ?? 0) * (BUILDING[def].out?.[res] ?? 0) * effOf(def);
  const earth = (1 + 0.3 * share('dwarf')) * (n.deepvault ? 1.3 : 1) * (has(g, 'deepdelving') ? 1.25 : 1), green = 1 + 0.25 * share('human'), coin = 1 + 0.4 * share('goblin');

  s.farms = n.farm ?? 0;
  const fl = foodLinks(g, ok);
  s.milled = fl.milled.size;
  s.baked = fl.baked.size;
  const farmFood = 9 * e * (s.farms + s.milled + s.baked) * (has(g, 'plough') ? 1.25 : 1);
  // townsfolk around the town hall always gather a little wood and food, so a city is never stuck
  const hall = (n.townhall ?? 0) > 0 ? 1 : 0;
  net.food = (farmFood + out('hunter', 'food')) * green + hall * (BUILDING.townhall.out?.food ?? 0);
  net.wood = out('lumber', 'wood') * (has(g, 'axes') ? 1.25 : 1) + out('scrapyard', 'wood') + hall * (BUILDING.townhall.out?.wood ?? 0);
  net.stone = out('quarry', 'stone') * (has(g, 'masonry') ? 1.25 : 1) * earth;
  const oreIn = out('mine', 'ore') * (has(g, 'shafts') ? 1.25 : 1) * earth;
  const smelt = (n.smelter ?? 0) * 12 * effOf('smelter') * (has(g, 'bellows') ? 1.25 : 1);
  const forge = (n.forge ?? 0) * 8 * effOf('forge') * (n.greatforge ? 1.5 : 1);
  net.ore = oreIn - smelt;
  net.iron = smelt * earth - forge + out('scrapyard', 'iron');
  net.arms = forge;
  net.lore = (out('library', 'lore') + out('magetower', 'lore') + out('academy', 'lore') + out('eldertree', 'lore')) * (has(g, 'scribes') ? 1.25 : 1) * (1 + 0.5 * share('elf'));
  s.tax *= (1 + 0.1 * Math.min(3, n.market ?? 0)) * (has(g, 'coinage') ? 1.2 : 1);
  const trade = (out('market', 'gold') + out('bank', 'gold') + out('blackmarket', 'gold') + out('guildhall', 'gold') + out('bloodarena', 'gold') + tradeIncome(g)) * coin;
  const regs = playerRegs(g);
  const thrift = 1 - 0.25 * share('orc');
  const warband = (r: Regiment) => (has(g, 'warband') && UNIT[r.unit].race === 'orc' && UNIT[r.unit].needs ? 1.5 : 1);
  s.upkeep = regs.reduce((a, r) => a + UNIT[r.unit].upkeep * (r.men / UNIT[r.unit].men) * warband(r), 0) * thrift;
  net.gold = s.tax + trade + out('townhall', 'gold') + out('tavern', 'gold') + out('arena', 'gold') - s.upkeep;
  s.eat += regs.reduce((a, r) => a + r.men, 0) * 0.05 * thrift; // soldiers eat too
  if (n.granary) s.eat *= 0.8;
  if (has(g, 'grainstores')) s.eat *= 0.85;
  net.food -= s.eat;
  // tribute from towns you hold, and the work of your land
  const linked = supplied(g);
  s.landUpkeep = 0; s.landCut = 0;
  for (const c of Object.values(g.cities)) {
    if (c.owner !== 'player' || c.id === g.home) continue;
    if (isSite(c.id)) {
        s.landUpkeep += c.post ? c.post.town.bl.filter((b) => b.def !== 'hall' && b.def !== 'square' && b.def !== 'townhouse' && b.def !== 'house' && b.def !== 'post').length : 0;
      if (!linked.has(c.id)) { s.landCut++; continue; }
      const y = siteYield(g, c);
      for (const r of RES) net[r] += y.out[r] ?? 0;
      if (postKind(c) === 'town') { const e = Math.floor(c.post?.pop ?? 0) * 0.0325; net.food -= e; s.eat += e; }
      continue;
    }
    const tr = CITY_DEF[c.id].tribute;
    for (const r of RES) net[r] += tr[r] ?? 0;
  }
  net.gold -= s.landUpkeep;
  return s;
}

function economyTick(g: Game) {
  const s = stats(g);
  for (const r of RES) g.res[r] += s.net[r] * DM;
  // processors stall without input
  if (g.res.ore < 0) { g.res.iron += g.res.ore; g.res.ore = 0; }
  if (g.res.iron < 0) { g.res.arms += g.res.iron; g.res.iron = 0; }
  if (g.res.arms < 0) g.res.arms = 0;
  if (g.res.food <= 0) {
    g.res.food = 0;
    if (!g.hungry) say(g, 'Your people are starving. Build farms or a hunter\'s lodge.', 'bad');
    g.hungry = true;
  } else g.hungry = false;
  if (g.res.gold < 0) {
    g.res.gold = 0;
    if (g.day % 15 === 0) say(g, 'No gold for wages. Soldiers are deserting.', 'bad');
    for (const r of playerRegs(g)) r.men = Math.max(4, Math.floor(r.men * 0.985));
  }
  const { ok } = links(g.town);
  for (const b of g.town.bl) {
    if (!BUILDING[b.def].house || b.left) continue;
    const ha = houseAppeal(g, b, ok);
    b.tier = houseTier(ha.near).tier;
    const target = houseCap(g, b) * ha.appeal;
    const diff = target - b.pop;
    if (Math.abs(diff) > 0.05) b.pop = clamp(b.pop + Math.sign(diff) * Math.max(0.4, Math.abs(diff) * 0.12), 0, houseCap(g, b));
  }
}

export function racePop(g: Game, race: RaceId | null): number {
  let n = 0;
  for (const b of g.town.bl) { const h = BUILDING[b.def].house; if (h && (race === null || h.race === race)) n += b.pop; }
  return Math.floor(n);
}

// ---------- research ----------

/** What 50 of a resource costs now: each purchase in the last few minutes adds a fifth. */
export function tradePrice(g: Game, r: Res): number {
  const base = TRADE_PRICE[r] ?? 0, recent = g.done[`buy_${r}`] ?? 0;
  return Math.round(base * (1 + 0.2 * recent));
}
export function buyGoods(g: Game, r: Res): string | null {
  const price = tradePrice(g, r);
  if (!price) return 'Not for sale';
  if (g.res.gold < price) return 'Not enough gold';
  g.res.gold -= price; g.res[r] += TRADE_LOT;
  g.done[`buy_${r}`] = (g.done[`buy_${r}`] ?? 0) + 1;
  return null;
}
/** Prices ease back a step every two minutes. */
function tradeTick(g: Game) {
  if (g.day % 30) return;
  for (const r of Object.keys(TRADE_PRICE)) if (g.done[`buy_${r}`]) g.done[`buy_${r}`]--;
}
export function researchBlock(g: Game, id: string): string | null {
  const t = TECH[id];
  if (has(g, id)) return 'Done';
  if (t.race && t.race !== g.race) return `Only ${RACES[t.race].plural.toLowerCase()} swear this oath`;
  if (t.rival && has(g, t.rival)) return `You swore the ${TECH[t.rival].name}`;
  const busy = Object.values(g.labs);
  if (t.rival && busy.some((j) => j.id === t.rival)) return 'You are swearing the other oath';
  if (busy.some((j) => j.id === id)) return 'Researching';
  if (g.labs[t.at]) return `The ${BUILDING[t.at].name} is busy with ${TECH[g.labs[t.at].id].name}`;
  if (t.age > g.age) return `Needs the ${['', '', 'Township', 'Kingdom', 'Empire'][t.age]} age`;
  if (t.needs && !has(g, t.needs)) return `Needs ${TECH[t.needs].name}`;
  const { ok } = links(g.town);
  if (!g.town.bl.some((b) => b.def === t.at && ok.has(b.id))) return `Needs a ${BUILDING[t.at].name}`;
  if (id.startsWith('age')) { const need = [0, 0, 120, 280, 500][t.age + 1]; if (racePop(g, null) < need) return `Needs ${need} people`; }
  const short = canPay(g, techCost(g, id));
  return short ? `Not enough ${short}` : null;
}
export function startResearch(g: Game, id: string): string | null {
  const e = researchBlock(g, id);
  if (e) return e;
  pay(g, techCost(g, id));
  g.labs[TECH[id].at] = { id, left: TECH[id].secs, total: TECH[id].secs };
  return null;
}
/** Crews work the oldest sites first; each crew raises one building at the normal pace. */
function buildTick(g: Game, secs: number) {
  const list = sites(g).slice(0, crews(g));
  for (const b of list) {
    b.left = Math.max(0, (b.left ?? 0) - secs);
    if (b.left > 0) continue;
    delete b.left; delete b.total;
    const d = BUILDING[b.def];
    if (d.cat !== 'housing') say(g, `The ${d.name} is finished.`, 'good');
    mark(g, `built_${b.def}`);
  }
}
function researchTick(g: Game, secs: number) {
  for (const [at, r] of Object.entries(g.labs)) {
  const pop = racePop(g, null);
  r.left -= secs * (countOf(g.town, 'academy') ? 1.25 : 1) * (1 + 0.3 * (pop ? racePop(g, 'elf') / pop : 0));
  if (r.left > 0) continue;
  g.tech[r.id] = 1;
  delete g.labs[at];
  if (r.id.startsWith('age')) { g.age = Number(r.id[3]); say(g, `Your city is now a ${['', '', 'Township', 'Kingdom', 'Empire'][g.age]}. New buildings are open.`, 'good'); }
  else say(g, `${TECH[r.id].name} researched.`, 'good');
  mark(g, 'research');
  }
}
/** Research running anywhere (for the top bar and the advisor). */
export const researching = (g: Game) => Object.values(g.labs);

// ---------- armies ----------

function unitCost(g: Game, unitId: string): Cost {
  const c = UNIT[unitId].cost, pop = racePop(g, null);
  const k = (1 - 0.25 * (pop ? racePop(g, 'orc') / pop : 0)) * (countOf(g.town, 'blackmarket') ? 0.85 : 1) * (has(g, 'warband') && UNIT[unitId].race === 'orc' && UNIT[unitId].needs ? 0.7 : 1);
  const o: Cost = {};
  for (const r of RES) if (c[r]) o[r] = Math.round(c[r]! * k);
  return o;
}
export const recruitCost = unitCost;

/** People of a race needed for each of its regiments. */
export const supplyPer = (g: Game, race: RaceId) => (race === 'elf' && has(g, 'sacredgrove') ? 24 : 35);
export function canRecruit(g: Game, unitId: string, target: Regiment[]): string | null {
  const d = UNIT[unitId];
  const { ok } = links(g.town);
  if (d.age > g.age) return `Needs the ${['', '', 'Township', 'Kingdom', 'Empire'][d.age]} age`;
  if (d.needs && !g.town.bl.some((b) => b.def === d.needs && ok.has(b.id))) return `Needs ${BUILDING[d.needs]?.name ?? d.needs}`;
  if (d.lvl && (d.race !== g.race || g.lvl < d.lvl)) return d.race !== g.race ? `Only a ${RACES[d.race].name.toLowerCase()} city raises these` : `Unlocks at ${RACES[d.race].name} level ${d.lvl}`;
  if (d.tech && !has(g, d.tech)) return `Needs ${TECH[d.tech].name}`;
  if (target.length >= MAX_REGS) return 'This army is full';
  const all = allRegs(g);
  if (all.length + training(g).length >= armyCap(g)) return armyCap(g) ? `Every barracks is full (${armyCap(g)} regiments). Build another, here or in a province` : 'Build a barracks first';
  const race = recruitRace(g, unitId);
  if (spare(g, race) < d.men) return `Needs ${d.men} ${RACES[race].plural.toLowerCase()} to call up (${spare(g, race)} can go)`;
  const short = canPay(g, unitCost(g, unitId));
  return short ? `Not enough ${short}` : null;
}
// ----- training: regiments are raised inside military buildings, one at a time each -----

/** The kind of building that trains a unit. */
export const trainedAt = (unitId: string) => UNIT[unitId].needs || 'barracks';
export function trainSecs(g: Game, unitId: string): number {
  const d = UNIT[unitId], c = RES.reduce((a, r) => a + (d.cost[r] ?? 0), 0);
  return Math.round((20 + d.men * 0.5 + c / 10) * (has(g, 'drill') ? 0.8 : 1));
}
export const training = (g: Game) => Object.values(g.train).flat();
export const trainKey = (place: string, bldId: number) => `${place}|${bldId}`;
/** Military buildings that can train, in the city and in your provinces. */
export function drillYards(g: Game): { place: string; b: Bld; def: string; name: string }[] {
  const { ok } = links(g.town);
  const out = g.town.bl.filter((b) => QUARTERS[b.def] !== undefined && b.def !== 'citadel' && ok.has(b.id)).map((b) => ({ place: 'home', b, def: b.def, name: BUILDING[b.def].name }));
  for (const c of sitesOf(g, 'player')) for (const b of c.post?.town.bl ?? []) if (b.def === 'barracks' && !b.left) out.push({ place: c.id, b, def: 'barracks', name: `Barracks at ${CITY_DEF[c.id].name}` });
  return out;
}
export function trainBlock(g: Game, place: string, bldId: number, unitId: string): string | null {
  const yard = drillYards(g).find((y) => y.place === place && y.b.id === bldId);
  if (!yard) return 'That building cannot train';
  if (trainedAt(unitId) !== yard.def) return `Trained at the ${BUILDING[trainedAt(unitId)]?.name ?? trainedAt(unitId)}`;
  if ((g.train[trainKey(place, bldId)]?.length ?? 0) >= 3) return 'Its queue is full (3)';
  const d = UNIT[unitId];
  if (d.age > g.age) return `Needs the ${['', '', 'Township', 'Kingdom', 'Empire'][d.age]} age`;
  if (d.lvl && (d.race !== g.race || g.lvl < d.lvl)) return d.race !== g.race ? `Only a ${RACES[d.race].name.toLowerCase()} city raises these` : `Unlocks at ${RACES[d.race].name} level ${d.lvl}`;
  if (d.tech && !has(g, d.tech)) return `Needs ${TECH[d.tech].name}`;
  if (allRegs(g).length + training(g).length >= armyCap(g)) return `Every barracks is full (${armyCap(g)} regiments). Build another, here or in a province`;
  const race = recruitRace(g, unitId);
  if (spare(g, race) < d.men) return `Needs ${d.men} ${RACES[race].plural.toLowerCase()} to call up (${spare(g, race)} can go)`;
  const short = canPay(g, unitCost(g, unitId));
  return short ? `Not enough ${short}` : null;
}
/** Pay, call up the soldiers and put the regiment in the building's queue. */
export function startTraining(g: Game, place: string, bldId: number, unitId: string): string | null {
  const e = trainBlock(g, place, bldId, unitId);
  if (e) return e;
  pay(g, unitCost(g, unitId));
  takePop(g, UNIT[unitId].men, recruitRace(g, unitId));
  const secs = trainSecs(g, unitId), k = trainKey(place, bldId);
  (g.train[k] ??= []).push({ id: `${g.nextId++}`, unit: unitId, left: secs, total: secs });
  mark(g, 'recruit');
  return null;
}
/** Cancel a regiment in training: the soldiers go home and the cost comes back. */
export function cancelTraining(g: Game, key: string, i: number) {
  const q = g.train[key];
  const j = q?.[i];
  if (!j) return;
  q.splice(i, 1);
  for (const r of RES) g.res[r] += unitCost(g, j.unit)[r] ?? 0;
  sendHome(g, { id: 0, unit: j.unit, men: UNIT[j.unit].men, xp: 0, wt: 0, at: 0 });
}
function trainTick(g: Game, secs: number) {
  for (const [k, q] of Object.entries(g.train)) {
    const j = q[0];
    if (!j) continue;
    const [place, id] = k.split('|');
    // a building lost, or a province lost, ends its training
    if (!drillYards(g).some((y) => y.place === place && y.b.id === Number(id))) { delete g.train[k]; continue; }
    j.left -= secs;
    if (j.left > 0) continue;
    q.shift();
    const reg = mkReg(g, j.unit);
    if (countOf(g.town, 'bloodarena')) reg.xp = 80;
    if (place === 'home') {
      const army = armiesAt(g, g.home, 'player').find((a) => a.regs.length < MAX_REGS);
      (army ? army.regs : g.cities[g.home].garrison).push(reg);
      say(g, `${UNIT[j.unit].name} have finished training${army ? ` and join ${army.hero.name}` : ' and guard the city'}.`, 'good');
    } else {
      g.cities[place].garrison.push(reg);
      say(g, `${UNIT[j.unit].name} have finished training and guard ${CITY_DEF[place].name}.`, 'good');
    }
  }
}
/** Militia are raised from the founding people; every other regiment from its own people. */
export const recruitRace = (g: Game, unitId: string): RaceId => (unitId === 'militia' ? g.race : UNIT[unitId].race);
export function recruit(g: Game, unitId: string, target: Regiment[]): boolean {
  if (canRecruit(g, unitId, target)) return false;
  pay(g, unitCost(g, unitId));
  takePop(g, UNIT[unitId].men, recruitRace(g, unitId));
  const reg = mkReg(g, unitId);
  if (countOf(g.town, 'bloodarena')) reg.xp = 80;
  target.push(reg);
  mark(g, 'recruit');
  return true;
}
export function refillCost(g: Game, r: Regiment): Cost {
  const d = UNIT[r.unit], k = ((d.men - r.men) / d.men) * 0.7, c = unitCost(g, r.unit), o: Cost = {};
  for (const x of RES) if (c[x]) o[x] = Math.ceil(c[x]! * k);
  return o;
}
export function refill(g: Game, r: Regiment): string | null {
  if (r.men >= UNIT[r.unit].men) return 'Already full';
  const c = refillCost(g, r), short = canPay(g, c);
  if (short) return `Not enough ${short}`;
  const need = UNIT[r.unit].men - r.men, race = recruitRace(g, r.unit);
  if (spare(g, race) < need) return `Needs ${need} ${RACES[race].plural.toLowerCase()} to fill the ranks`;
  pay(g, c);
  takePop(g, need, race);
  r.men = UNIT[r.unit].men;
  return null;
}
export function tierCost(g: Game, t: number): Cost {
  const k = countOf(g.town, 'greatforge') ? 0.67 : 1, o: Cost = {};
  for (const r of RES) if (TIER_COST[t][r]) o[r] = Math.round(TIER_COST[t][r]! * k);
  return o;
}
export function equipBlock(g: Game, r: Regiment, which: 'wt' | 'at'): string | null {
  const t = r[which] + 1;
  if (t > 2) return 'Best tier';
  if (!has(g, TIER_TECH[t])) return `Research ${TECH[TIER_TECH[t]].name}`;
  const short = canPay(g, tierCost(g, t));
  return short ? `Not enough ${short}` : null;
}
export function equip(g: Game, r: Regiment, which: 'wt' | 'at'): boolean {
  if (equipBlock(g, r, which)) return false;
  pay(g, tierCost(g, r[which] + 1));
  r[which]++;
  mark(g, 'equip');
  return true;
}
export function disband(list: Regiment[], r: Regiment, g?: Game) { const i = list.indexOf(r); if (i >= 0) { list.splice(i, 1); if (g) sendHome(g, r); } }
export function transfer(from: Regiment[], to: Regiment[], r: Regiment): boolean {
  const i = from.indexOf(r);
  if (i < 0 || to.length >= MAX_REGS) return false;
  from.splice(i, 1);
  to.push(r);
  return true;
}
export const HERO_COST = 250;
function rollRarity(lvl: number): number {
  const top = maxRarity(lvl), w = [60, 28, 10, 3].slice(0, top + 1);
  let x = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i <= top; i++) { x -= w[i]; if (x < 0) return i; }
  return 0;
}
export function hireHero(g: Game, cls: HeroClass): string | null {
  const { ok } = links(g.town);
  if (!g.town.bl.some((b) => b.def === 'tavern' && ok.has(b.id))) return 'Needs a Tavern';
  const count = g.armies.filter((a) => a.owner === 'player').length;
  if (count >= heroSlots(g.lvl)) return count >= 3 ? 'You have every hero you may lead' : `A ${count === 1 ? 'second' : 'third'} hero unlocks at ${RACES[g.race].name} level ${count === 1 ? 4 : 8}`;
  const cost = HERO_COST * count;
  if (g.res.gold < cost) return 'Not enough gold';
  g.res.gold -= cost;
  const hero = mkHero(g, cls, undefined, 1, rollRarity(g.lvl));
  g.armies.push({ id: g.nextId++, owner: 'player', hero, regs: [], at: g.home, path: [], prog: 0 });
  say(g, `${hero.name}, a ${RARITIES[hero.rar].name.toLowerCase()} ${HERO_CLASSES[cls].name.toLowerCase()}, joins you.`, 'good');
  return null;
}
export function pickFork(h: Hero, f: number) { if (h.level >= 3 && !h.fork) h.fork = f; }
export const forkOf = (h: Hero) => (h.fork ? FORKS[h.cls][h.fork - 1] : null);
export const hasRelic = (h: Hero | null | undefined, id: string) => !!h?.items.some((i) => i.relic === id);
/** Take one of the two relics offered after a lair falls; it goes straight to the hero who earned it. */
export function pickRelic(g: Game, id: string) {
  const o = g.relicOffer;
  if (!o || !o.ids.includes(id)) return;
  const h = g.armies.find((a) => a.hero.id === o.hero)?.hero;
  const it: Item = { id: g.nextId++, name: RELICS[id].name, slot: 'trinket', might: 0, command: 0, arcana: 0, relic: id };
  if (h) { const old = h.items.findIndex((x) => x.slot === 'trinket'); if (old >= 0) g.stash.push(...h.items.splice(old, 1)); h.items.push(it); }
  else g.stash.push(it);
  g.relicOffer = null;
  say(g, `${RELICS[id].name} is yours.`, 'good');
}
export function spendPoint(h: Hero, k: 'might' | 'command' | 'arcana') { if (h.points > 0) { h.points--; h[k]++; } }
export function equipItem(g: Game, h: Hero, it: Item) {
  const i = g.stash.indexOf(it);
  if (i < 0) return;
  g.stash.splice(i, 1);
  const old = h.items.findIndex((x) => x.slot === it.slot);
  if (old >= 0) g.stash.push(...h.items.splice(old, 1));
  h.items.push(it);
}

/** Towns your armies may stand in or pass through: your own and your allies'. */
export const friendly = (g: Game, owner: string, cityId: string) => {
  const o = g.cities[cityId]?.owner;
  if (o === owner) return true;
  return owner === 'player' && !!o && g.factions[o]?.team === 0 && !!g.factions[o]?.alive;
};
/** Empty, unclaimed land: anyone may march across it without a fight. */
const openLand = (g: Game, id: string) => isSite(id) && g.cities[id]?.owner === 'neutral' && !g.cities[id].garrison.length;
const passable = (g: Game, owner: string, id: string) => friendly(g, owner, id) || openLand(g, id);
function findPath(g: Game, army: Army, dest: string): string[] | null {
  const prev: Record<string, string> = {}, seen = new Set([army.at]), q = [army.at];
  while (q.length) {
    const c = q.shift()!;
    if (c === dest) break;
    for (const n of nb(g, c)) {
      if (seen.has(n) || (n !== dest && !passable(g, army.owner, n))) continue;
      seen.add(n); prev[n] = c; q.push(n);
    }
  }
  if (!seen.has(dest)) return null;
  const path: string[] = [];
  for (let c = dest; c !== army.at; c = prev[c]) path.unshift(c);
  return path;
}
export function moveTargets(g: Game, army: Army): string[] {
  if (army.path.length || (army.away ?? 0) > g.t) return [];
  const out = new Set<string>(nb(g, army.at));
  const seen = new Set([army.at]), q = [army.at];
  while (q.length) {
    const c = q.shift()!;
    for (const n of nb(g, c)) { if (seen.has(n) || !passable(g, army.owner, n)) continue; seen.add(n); out.add(n); q.push(n); }
  }
  out.delete(army.at);
  return [...out];
}
export function orderMove(g: Game, army: Army, dest: string): boolean {
  if (army.path.length || dest === army.at || (army.away ?? 0) > g.t) return false;
  const path = findPath(g, army, dest);
  if (!path) return false;
  army.path = path; army.prog = 0;
  mark(g, 'march');
  return true;
}
const marchSpeed = (a: Army) => MARCH_SPEED * (hasRelic(a.hero, 'lantern') ? 1.33 : 1);
/** Seconds of game time (at normal speed) an army needs to reach a town. */
export function travelSecs(g: Game, army: Army, dest: string): number {
  const path = findPath(g, army, dest);
  if (!path) return Infinity;
  let at = army.at, len = 0;
  for (const c of path) { len += edgeLen(at, c); at = c; }
  return (len / marchSpeed(army)) * DAY_SECONDS;
}

// ---------- land ----------

/** Nodes joined to the capital by an unbroken chain of your own towns and land. */
export function supplied(g: Game): Set<string> {
  const seen = new Set([g.home]), q = [g.home];
  while (q.length) for (const n of nb(g, q.shift()!)) if (!seen.has(n) && g.cities[n].owner === 'player') { seen.add(n); q.push(n); }
  return seen;
}
/** The clearing a province's buildings stand in (older saves keep the grid they were laid out on). */
export function clearing(c: City): { w: number; h: number } {
  const d = postDims(c.id), n = c.post?.town.occ.length ?? 0;
  if (!n || n === d.w * d.h) return d;
  // grids of earlier versions, largest first
  const old = [[52, 36], [40, 28], [30, 20], [28, 20], [26, 18]].find(([w, h]) => w * h === n);
  return old ? { w: old[0], h: old[1] } : d;
}
/** A province's size, and its clearing in tiles. */
export const provSize = (id: string): ProvSize => CITY_DEF[id]?.size ?? 'medium';
export const postDims = (id: string) => PROV_SIZE[provSize(id)];
export const emptyPost = (id?: string): Town => { const d = id ? postDims(id) : { w: POST_W, h: POST_H }; return { occ: new Array(d.w * d.h).fill(0), bl: [] }; };
/** Finished buildings of one kind at an outpost. */
export const postDone = (c: City, def: string) => c.post?.town.bl.filter((b) => b.def === def && !b.left).length ?? 0;
export const postBuilding = (c: City) => c.post?.town.bl.find((b) => (b.left ?? 0) > 0);
/** Villagers busy building rather than working. */
const builders = (c: City) => (postBuilding(c) ? Math.min(10, Math.floor(c.post!.pop)) : 0);
export const kindsOf = (id: string) => CITY_DEF[id].kinds ?? (CITY_DEF[id].site ? [CITY_DEF[id].site!] : []);
/** Every province can cut wood and grow food; its own resources come first and give the most. */
export const workable = (id: string): SiteKind[] => [...new Set<SiteKind>([...kindsOf(id), 'wood', 'food'])];
/** Wood and food from a province that is not known for them come at this share. */
export const OFF_LAND = 0.6;
export const yieldShare = (id: string, k: SiteKind) => (kindsOf(id).includes(k) ? 1 : OFF_LAND);
const isGather = (def: string) => def in GATHER_KIND;
/** What a province sends home each minute: its gatherers, staffed by villagers not busy building, and tax from the rest. */
export function siteYield(g: Game, c: City): { out: Partial<Record<Res, number>>; total: number; staffed: number; workers: number; gatherers: number; builders: number; tax: number; idle: number } {
  const done = c.post?.town.bl.filter((b) => !b.left && isGather(b.def)) ?? [];
  const all = Math.floor(c.post?.pop ?? 0), bu = builders(c), free = all - bu;
  const gatherers = done.length;
  const staffed = gatherers ? Math.min(1, free / (GATHER_CREW * gatherers)) : 0;
  const out: Partial<Record<Res, number>> = {};
  for (const b of done) { const kind = GATHER_KIND[b.def], k = SITE_KIND[kind]; out[k.res] = (out[k.res] ?? 0) + k.out * staffed * yieldShare(c.id, kind); }
  const idle = Math.max(0, free - GATHER_CREW * gatherers);
  const town = postKind(c) === 'town';
  const tax = town ? (postDone(c, 'square') ? all * 0.075 * (1 + 0.15 * (townTier(c) - 1)) + 5 * postDone(c, 'tavern') + 12 * postDone(c, 'market') : 0) : postDone(c, 'hall') ? idle * SUBURB_TAX : 0;
  if (tax) out.gold = (out.gold ?? 0) + tax;
  const total = Object.values(out).reduce((x, y) => x + (y ?? 0), 0);
  return { out, total, staffed, workers: all, gatherers, builders: bu, tax, idle };
}
/** Room for villagers: the settlers' own camp, then 6 a house. */
export const postCap = (c: City) => (postKind(c) === 'town' ? FOUND.town.settlers + Math.round(24 * HOUSE_TIERS[townTier(c) - 1]) * postDone(c, 'townhouse') : SETTLERS + 20 * postDone(c, 'house'));
export const postModel = (g: Game, _c: City, def: string) => (def === 'house' || def === 'townhouse' ? raceHome(g.race) : POST_DEFS[def].model ?? def);
const raceHome = (race: RaceId) => Object.values(BUILDING).find((d) => d.house?.race === race && d.age === 1)?.id ?? 'cottage';
export const postName = (_c: City, def: string) => POST_DEFS[def]?.name ?? def;
const TOWN_ONLY = new Set(['square', 'townhouse', 'well', 'tavern', 'market', 'temple']);
const OUTPOST_ONLY = new Set(['hall', 'house']);
export const postKind = (c: City): ProvKind => c.post?.kind ?? 'outpost';
/** The building a province must start with. */
export const firstOf = (c: City) => (postKind(c) === 'town' ? 'square' : 'hall');
/** Whether a building belongs in this kind of province, and how many may stand there. */
export function postMaxOf(g: Game, c: City, def: string): number {
  const kind = postKind(c), sz = PROV_SIZE[provSize(c.id)];
  if (kind === 'town' ? OUTPOST_ONLY.has(def) : TOWN_ONLY.has(def)) return 0;
  if (def === 'house') return 99; // only the room in the clearing limits an outpost
  if (def === 'townhouse') return sz.townHouses;
  if (def in GATHER_KIND) return kind === 'town' ? 1 : 99;
  return POST_DEFS[def].max;
}
export const postMax = (g: Game, def: string, c?: City) => (c ? postMaxOf(g, c, def) : def === 'house' ? (g.age >= 3 ? 6 : 4) : POST_DEFS[def].max);
/** Buildings offered in a province, in order. */
export function postMenu(c: City): string[] {
  const gath = workable(c.id).map((x) => SITE_KIND[x].def);
  return postKind(c) === 'town' ? ['square', 'townhouse', 'well', 'tavern', 'market', 'temple', ...gath, 'barracks', 'post', 'palisade', 'tower'] : ['hall', 'house', ...gath, 'barracks', 'post', 'palisade', 'tower'];
}
/** A town's homes grow as its services stand: a well and a tavern, then a market and a temple too. */
export function townTier(c: City): number {
  if (postKind(c) !== 'town') return 1;
  if (!postDone(c, 'well') || !postDone(c, 'tavern')) return 1;
  return postDone(c, 'market') && postDone(c, 'temple') ? 3 : 2;
}
/** Whether a free site can be settled from here without an army: unguarded, and next to land or a town you hold. */
export function foundBlock(g: Game, id: string, kind: ProvKind = 'outpost'): string | null {
  const c = g.cities[id];
  if (!c || !isSite(id)) return 'Not land that can be claimed';
  if (c.owner !== 'neutral') return c.owner === 'player' ? 'Already yours' : `Held by ${ownerName(c.owner)}`;
  if (c.garrison.length) return 'Guarded: march an army there';
  if (!nb(g, id).some((n) => g.cities[n].owner === 'player') && !armiesAt(g, id, 'player').length) return 'Must border a town or land you hold';
  const f = FOUND[kind];
  if (racePop(g, null) < f.need) return `Needs ${f.settlers} settlers to spare (at least ${f.need} people in the city)`;
  const short = canPay(g, f.cost);
  return short ? `Not enough ${short}` : null;
}
/** Seconds the settlers walk from your nearest holding. */
export function settlerWalk(g: Game, id: string): number {
  const H = CITY_DEF[id];
  const d = Math.min(...nb(g, id).filter((n) => g.cities[n].owner === 'player').map((n) => Math.hypot(CITY_DEF[n].x - H.x, CITY_DEF[n].y - H.y)), 200);
  return Math.round(Math.max(8, d / 12));
}
/** Send settlers out. They walk to the site, then build what you lay out for them. */
export function foundOutpost(g: Game, id: string, kind: ProvKind = 'outpost'): string | null {
  const e = foundBlock(g, id, kind);
  if (e) return e;
  const f = FOUND[kind];
  pay(g, f.cost);
  takePop(g, f.settlers);
  const c = g.cities[id];
  c.owner = 'player'; c.garrison = [];
  c.post = { town: emptyPost(id), pop: f.settlers, arrive: g.t + settlerWalk(g, id), kind };
  mark(g, 'land');
  if (kind === 'town') mark(g, 'newtown');
  if (id === 'ashford' && g.t < 900) mark(g, 'toll');
  openingTown(g, id);
  say(g, `${f.settlers} settlers set out to found a ${f.name.toLowerCase()} at ${CITY_DEF[id].name}.`, 'good');
  return null;
}
/** Gatherers that work the woods, rock or ore must stand at the edge of the clearing. */
const needsEdge = (_c: City, def: string) => def === 'woodcutter' || def === 'quarry' || def === 'mine';
export function postPlaceBlock(g: Game, id: string, def: string, x: number, y: number, w: number, h: number): string | null {
  const c = g.cities[id], d = POST_DEFS[def];
  if (!c || c.owner !== 'player' || !c.post || !d) return 'Not your outpost';
  const t = c.post.town;
  const first = firstOf(c), hall = t.bl.some((b) => b.def === first);
  if (!postMaxOf(g, c, def)) return postKind(c) === 'town' ? 'Not built in a town' : 'Not built in an outpost';
  if (!hall && def !== first) return `Lay out the ${POST_DEFS[first].name.toLowerCase()} first`;
  if (isGather(def) && !workable(id).includes(GATHER_KIND[def])) return `There is no ${SITE_KIND[GATHER_KIND[def]].res} to work here`;
  const mx = postMaxOf(g, c, def);
  if (t.bl.filter((b) => b.def === def).length >= mx) return mx === 1 ? 'Already built' : def === 'house' && g.age < 3 ? `At most ${mx} (2 more in the Kingdom age)` : `At most ${mx} in a ${PROV_SIZE[provSize(c.id)].name.toLowerCase()} province`;
  const { w: PW, h: PH } = clearing(c);
  if (x < 0 || y < 0 || x + w > PW || y + h > PH) return 'Outside the clearing';
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (t.occ[j * PW + i] !== 0) return 'Something is in the way';
  if (needsEdge(c, def) && x > 1 && y > 1 && x + w < PW - 1 && y + h < PH - 1) return `The ${postName(c, def).toLowerCase()} must stand at the edge, by the ${def === 'woodcutter' ? 'trees' : 'rock'}`;
  const short = canPay(g, d.cost);
  return short ? `Not enough ${short}` : null;
}
export function postPlace(g: Game, id: string, def: string, x: number, y: number, w: number, h: number, done = false): string | null {
  const e = done ? null : postPlaceBlock(g, id, def, x, y, w, h);
  if (e) return e;
  const c = g.cities[id], t = c.post!.town, d = POST_DEFS[def];
  if (!done) pay(g, d.cost);
  const b: Bld = { id: g.nextId++, def, x, y, w, h, pop: 0, model: postModel(g, c, def), ...(done ? {} : { left: d.secs, total: d.secs }) };
  t.bl.push(b);
  const PW = clearing(c).w;
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) t.occ[j * PW + i] = b.id;
  if (!done) mark(g, 'postbuild');
  return null;
}
/** Move a building inside a province: free, keeping its progress. */
export function postMoveBlock(g: Game, id: string, bldId: number, x: number, y: number): string | null {
  const c = g.cities[id], b = c?.post?.town.bl.find((q) => q.id === bldId);
  if (!c?.post || !b || c.owner !== 'player') return 'Nothing to move';
  const { w: PW, h: PH } = clearing(c);
  if (x < 0 || y < 0 || x + b.w > PW || y + b.h > PH) return 'Outside the clearing';
  for (let j = y; j < y + b.h; j++) for (let i = x; i < x + b.w; i++) { const o = c.post.town.occ[j * PW + i]; if (o !== 0 && o !== bldId) return 'Something is in the way'; }
  if (needsEdge(c, b.def) && x > 1 && y > 1 && x + b.w < PW - 1 && y + b.h < PH - 1) return `The ${postName(c, b.def).toLowerCase()} must stand at the edge`;
  return null;
}
export function postMove(g: Game, id: string, bldId: number, x: number, y: number): string | null {
  const e = postMoveBlock(g, id, bldId, x, y);
  if (e) return e;
  const c = g.cities[id], t = c.post!.town, b = t.bl.find((q) => q.id === bldId)!, PW = clearing(c).w;
  for (let i = 0; i < t.occ.length; i++) if (t.occ[i] === bldId) t.occ[i] = 0;
  b.x = x; b.y = y;
  for (let j = y; j < y + b.h; j++) for (let i = x; i < x + b.w; i++) t.occ[j * PW + i] = bldId;
  return null;
}
/** Lay buildings out by themselves (rival outposts, older saves, tests). */
export function autoPost(g: Game, c: City, defs: string[]) {
  for (const def of defs) {
    const d = POST_DEFS[def];
    if (!d || c.post!.town.bl.filter((b) => b.def === def).length >= postMaxOf(g, c, def)) continue;
    const edge = needsEdge(c, def);
    let best: { x: number; y: number; s: number } | null = null;
    const { w: PW, h: PH } = clearing(c);
    for (let y = 0; y + d.h <= PH; y++) for (let x = 0; x + d.w <= PW; x++) {
      if (edge && x > 1 && y > 1 && x + d.w < PW - 1 && y + d.h < PH - 1) continue;
      let free = true;
      for (let j = y; j < y + d.h && free; j++) for (let i = x; i < x + d.w && free; i++) if (c.post!.town.occ[j * PW + i] !== 0) free = false;
      if (!free) continue;
      const sc = Math.hypot(x + d.w / 2 - PW / 2, y + d.h / 2 - PH / 2) * (edge ? -1 : 1);
      if (!best || sc < best.s) best = { x, y, s: sc };
    }
    if (best) postPlace(g, c.id, def, best.x, best.y, d.w, d.h, true);
  }
}
/** Pull a building down; half its cost comes back. The hall stays. */
export function postRemove(g: Game, id: string, bldId: number) {
  const c = g.cities[id];
  if (!c?.post || c.owner !== 'player') return;
  const t = c.post.town, b = t.bl.find((x) => x.id === bldId);
  if (!b || b.def === 'hall') return;
  for (const r of RES) g.res[r] += Math.floor((POST_DEFS[b.def].cost[r] ?? 0) * (b.left ? 1 : 0.5));
  dropPostBld(t, b);
  c.post.pop = Math.min(c.post.pop, postCap(c));
}
function dropPostBld(t: Town, b: Bld) {
  t.bl.splice(t.bl.indexOf(b), 1);
  for (let i = 0; i < t.occ.length; i++) if (t.occ[i] === b.id) t.occ[i] = 0;
}
/** Villagers build one thing at a time, in the order you laid it out. Four builders work at the normal pace. */
function postTick(g: Game, dt: number) {
  for (const c of Object.values(g.cities)) {
    if (!c.post || c.owner !== 'player' || g.t < c.post.arrive) continue;
    const b = postBuilding(c);
    if (!b) continue;
    const n = Math.min(10, Math.floor(c.post.pop));
    b.left = Math.max(0, (b.left ?? 0) - dt * (n / 10));
    if (b.left <= 0) {
      delete b.left; delete b.total;
      say(g, `${CITY_DEF[c.id].name}: the ${postName(c, b.def).toLowerCase()} is finished.`, 'good');
    }
  }
}
function takePop(g: Game, n: number, race: RaceId | null = null) {
  const homes = g.town.bl.filter((b) => BUILDING[b.def].house && b.pop > 0 && (race === null || BUILDING[b.def].house!.race === race));
  const total = homes.reduce((a, b) => a + b.pop, 0);
  if (!total) return;
  for (const b of homes) b.pop = Math.max(0, b.pop - (b.pop / total) * n);
}
// ----- deployment: troops move between barracks and guard posts in twenty seconds -----

/** Places troops can be sent to and from: the capital with a barracks, and provinces with a barracks or a guard post. */
export function deployNodes(g: Game): string[] {
  const out: string[] = [];
  if (g.cities[g.home].owner === 'player' && countOf(g.town, 'barracks')) out.push(g.home);
  for (const c of Object.values(g.cities)) if (c.owner === 'player' && c.id !== g.home && (postDone(c, 'barracks') || postDone(c, 'post'))) out.push(c.id);
  return out;
}
export function deployBlock(g: Game, from: string, to: string, n: number): string | null {
  const nodes = deployNodes(g);
  if (!nodes.includes(from)) return `${CITY_DEF[from].name} has no barracks or guard post`;
  if (!nodes.includes(to)) return `${CITY_DEF[to].name} has no barracks or guard post`;
  if (from === to) return 'Already there';
  if (!g.cities[from].garrison.length || n < 1) return 'No troops stationed there';
  return null;
}
/** Send up to n regiments of a garrison to another barracks or guard post. They arrive in twenty seconds. */
export function deploy(g: Game, from: string, to: string, n = 99): string | null {
  const e = deployBlock(g, from, to, n);
  if (e) return e;
  const regs = g.cities[from].garrison.splice(0, n);
  g.transit.push({ id: g.nextId++, regs, from, to, at: g.t + DEPLOY_SECS });
  mark(g, 'deploy');
  return null;
}
function transitTick(g: Game) {
  g.transit = g.transit.filter((tr) => {
    if (g.t < tr.at) return true;
    // if the post was lost on the way, they fall back to the capital
    const dest = g.cities[tr.to]?.owner === 'player' ? tr.to : g.home;
    g.cities[dest].garrison.push(...tr.regs);
    say(g, `${tr.regs.length} regiment${tr.regs.length > 1 ? 's' : ''} reach${tr.regs.length > 1 ? '' : 'es'} ${CITY_DEF[dest].name}.`, 'info');
    return false;
  });
}
/** Leave one regiment of an army to guard where it stands, or take one back. */
export function stationReg(g: Game, army: Army, r: Regiment): string | null {
  const c = g.cities[army.at];
  if (!c || c.owner !== 'player' || army.path.length) return 'The army must stand in a place you hold';
  if (c.garrison.length >= 4) return 'At most four regiments guard one place';
  return transfer(army.regs, c.garrison, r) ? null : 'Could not move it';
}
export function unstationReg(g: Game, army: Army, r: Regiment): string | null {
  const c = g.cities[army.at];
  if (!c || army.path.length) return 'The army must stand there';
  return transfer(c.garrison, army.regs, r) ? null : 'The army is full';
}
/** How exposed a place is: the strongest hostile force within two roads, against what defends it. */
export function exposure(g: Game, id: string): { level: 'safe' | 'watch' | 'danger'; threat: number; guard: number; who: string } {
  const guard = defencePower(g, id);
  const near = new Set([id]);
  let ring = [id];
  for (let i = 0; i < 2; i++) { const nx: string[] = []; for (const r of ring) for (const n of nb(g, r)) if (!near.has(n)) { near.add(n); nx.push(n); } ring = nx; }
  let threat = 0, who = '';
  for (const a of g.armies) {
    if (a.owner === 'player' || !near.has(a.at)) continue;
    const f = g.factions[a.owner];
    if (f && (f.team === 0 || !f.war)) continue;
    const pw = armyPower(a);
    if (pw > threat) { threat = pw; who = ownerName(a.owner); }
  }
  const H = CITY_DEF[id];
  const lairNear = Object.values(g.lairs).some((l) => l.alive && (() => { const L = lairOf(g, l.id); return Math.hypot(L.x - H.x, L.y - H.y) < 420; })());
  if (lairNear && Number.isFinite(g.raid.next) && g.raid.next - g.t < 180) {
    const rp = regsPower(g.raid.plan.map((u) => ({ id: 0, unit: u, men: UNIT[u].men, xp: 0, wt: 0, at: 0 })));
    if (rp > threat) { threat = rp; who = 'Raiders'; }
  }
  const level = threat === 0 ? 'safe' : guard >= threat * 1.1 ? 'watch' : 'danger';
  return { level, threat, guard, who };
}

// ---------- defence ----------

export function cityHasWalls(g: Game, city: City): boolean {
  if (city.post) return postDone(city, 'palisade') > 0;
  if (isSite(city.id)) return false;
  if (city.owner === 'player') return city.id === g.home && countOf(g.town, 'walls') > 0;
  return FACTIONS.some((f) => f.id === city.owner);
}
/** Regiments that fight for a city. The capital's towers and citadel add free guards. */
export function defenders(g: Game, cityId: string): { regs: Regiment[]; hero: Hero | null } {
  const city = g.cities[cityId];
  const arms = armiesAt(g, cityId, city.owner);
  const regs = [...city.garrison, ...arms.flatMap((a) => a.regs)];
  if (city.owner === 'player' && cityId === g.home) {
    const { ok } = links(g.town);
    const towers = g.town.bl.filter((b) => (b.def === 'watchtower' || b.def === 'citadel') && ok.has(b.id));
    for (const b of towers) for (let i = 0; i < (b.def === 'citadel' ? 2 : 1); i++) regs.push({ id: -b.id * 2 - i, unit: 'towerguard', men: UNIT.towerguard.men, xp: 0, wt: has(g, 'masonry') ? 1 : 0, at: 0 });
  }
  for (let i = 0; i < postDone(city, 'tower'); i++) regs.push({ id: -1000 - i, unit: 'towerguard', men: UNIT.towerguard.men, xp: 0, wt: has(g, 'masonry') ? 1 : 0, at: 0 });
  const heroes = arms.map((a) => a.hero).filter((h) => h.wounded <= 0).sort((a, b) => b.level - a.level);
  return { regs, hero: heroes[0] ?? null };
}
export function defencePower(g: Game, cityId: string): number {
  const d = defenders(g, cityId);
  return regsPower(d.regs) * (cityHasWalls(g, g.cities[cityId]) ? 1.3 : 1) * (d.hero ? 1.15 : 1);
}
/** Bonuses your research gives every regiment in battle. */
export function battleBuffs(g: Game): { lead: number; inf: number; infDef: number; missile: number; cavAr: number; hp: number; magic: number; siege: number; cd: number; arc: number } {
  return { lead: has(g, 'sermons') ? 10 : 0, inf: has(g, 'drill') ? 4 : 0, infDef: has(g, 'shieldoath') ? 6 : 0, missile: has(g, 'fletching') ? 1.2 : 1, cavAr: has(g, 'barding') ? 20 : 0, hp: has(g, 'guard') ? 1.15 : 1, magic: has(g, 'sorcery') ? 1.33 : 1, siege: has(g, 'siege') ? 2 : 1, cd: has(g, 'swiftoath') ? 0.75 : 1, arc: has(g, 'swiftoath') ? 2 : 0 };
}

// ---------- new game / saves / progress ----------

export function newGame(mapId: string, race: RaceId, heroCls: HeroClass, slot = 1): Game {
  const m = MAP[mapId], home = m.home;
  const legacy = loadLegacy(), lvl = raceLevel(legacy, race);
  const g: Game = {
    v: SAVE_V, mission: mapId, slot, t: 0, day: 1, frac: 0, speed: 1,
    res: { gold: 150, food: 280, wood: 400, stone: 80, ore: 0, iron: 0, arms: 0, lore: 0 }, hungry: false, tax: 1,
    race, home, age: 1, tech: {}, labs: {}, train: {}, transit: [], town: { occ: [], bl: [] }, cities: {}, armies: [], factions: {}, lairs: {},
    raid: { next: m.raidFirst || Infinity, wave: 0, won: 0, from: '', plan: [], lost: 0 },
    stash: [], log: [], pending: null, report: null, nextId: 1, over: null, tut: legacy.games === 0 ? 0 : -2, done: {},
    lvl, reward: null, savedAt: 0, rev: 0, priority: 'balanced', opening: null, relicOffer: null,
  };
  g.town = seedTown(g);
  FACTIONS.forEach((f, i) => {
    const ally = m.allies.includes(f.id), enemy = m.enemies.includes(f.id);
    // teams: you and your allies are 0; in a team game the enemies share a team, otherwise each stands alone
    const team = ally ? 0 : m.allies.length ? 9 : i + 1;
    g.factions[f.id] = {
      id: f.id, gold: 80, war: enemy && m.allies.length > 0, truceUntil: 0, alive: ally || enemy, respawn: 0, rest: 150 + Math.floor(Math.random() * 40),
      rel: ally ? 100 : enemy && m.allies.length ? -80 : Math.floor(Math.random() * 20) - 10, trade: ally, ally, asked: 0, passive: false, absent: !ally && !enemy, team,
    };
  });
  for (const id of m.cities) {
    const c = CITY_DEF[id];
    const nation = g.factions[c.owner];
    const owner = id === home ? 'player' : nation && !nation.absent ? c.owner : 'neutral';
    const city: City = { id, owner, garrison: [] };
    g.cities[id] = city;
    if (owner === 'player') {
      const basic = { human: 'footmen', elf: 'bladedancers', dwarf: 'footmen', orc: 'brutes', goblin: 'rabble' }[race];
      g.armies.push({ id: g.nextId++, owner: 'player', hero: mkHero(g, heroCls, undefined, 1, maxRarity(lvl)), regs: [mkReg(g, basic), mkReg(g, basic)], at: id, path: [], prog: 0 });
      city.garrison.push(mkReg(g, 'militia'));
    } else if (owner === 'neutral' && isSite(id)) {
      // empty land: nobody guards it
    } else if (owner === 'neutral') {
      const pool = neutralUnits(id);
      for (let i = 0; i < 3 + Math.floor(Math.random() * 2); i++) city.garrison.push(mkReg(g, pool[i % pool.length]));
    } else {
      const f = FACTION[owner];
      for (let i = 0; i < 4; i++) city.garrison.push(mkReg(g, f.units[i % f.units.length]));
      g.armies.push({ id: g.nextId++, owner, hero: mkHero(g, f.heroClass, f.heroName, 2), regs: [0, 1, 2].map((i) => mkReg(g, f.units[i % f.units.length])), at: id, path: [], prog: 0 });
    }
  }
  for (const st of SITES) {
    const near = CITIES.reduce((b, c) => (Math.hypot(c.x - st.x, c.y - st.y) < Math.hypot(b.x - st.x, b.y - st.y) ? c : b));
    if (!m.cities.includes(near.id)) continue;
    g.cities[st.id] = { id: st.id, owner: 'neutral', garrison: [] };
  }
  const H = CITY_DEF[home];
  const near = [...LAIRS].sort((a, b) => Math.hypot(a.x - H.x, a.y - H.y) - Math.hypot(b.x - H.x, b.y - H.y)).slice(0, m.lairs);
  for (const l of near) g.lairs[l.id] = { id: l.id, alive: true, guards: [mkReg(g, 'rabble'), mkReg(g, 'slingers'), mkReg(g, 'brutes')] };
  g.raid.from = near[0]?.id ?? '';
  planRaid(g);
  say(g, `${m.name}: your rule of ${H.name} begins.`, 'good');
  return g;
}
function neutralUnits(cityId: string): string[] {
  const b = CITY_DEF[cityId].bias;
  const top = [...RACE_IDS].sort((x, y) => b[y] - b[x]).slice(0, 2);
  return ['militia', ...UNITS.filter((x) => top.includes(x.race) && x.age <= 2 && !x.big && !x.lvl && x.needs !== 'never' && x.id !== 'militia').map((x) => x.id)];
}

// ----- saving -----
// Each slot keeps the game itself plus a small "meta" record (revision, time, and which open tab owns it).
// The tab that opened a slot last owns it; an older tab stops saving instead of overwriting newer progress.
const META = (slot: number) => `${SAVE_KEY}${slot}-meta`;
const SID = Math.random().toString(36).slice(2);
interface Meta { rev: number; savedAt: number; sid: string }
function readMeta(slot: number): Meta | null {
  try { return JSON.parse(localStorage.getItem(META(slot)) ?? 'null') as Meta | null; } catch { return null; }
}
/** Slots this tab may no longer write because another tab took them over. */
export const staleSlots = new Set<number>();
export function saveGame(g: Game): boolean {
  if (staleSlots.has(g.slot)) return false;
  try {
    const m = readMeta(g.slot);
    if (m && m.sid !== SID && m.rev >= g.rev) { staleSlots.add(g.slot); return false; }
    g.rev = Math.max(g.rev, m?.rev ?? 0) + 1;
    g.savedAt = Date.now();
    localStorage.setItem(SAVE_KEY + g.slot, JSON.stringify(g));
    localStorage.setItem(META(g.slot), JSON.stringify({ rev: g.rev, savedAt: g.savedAt, sid: SID }));
    return true;
  } catch { return false; }
}
/** Read a slot without taking it over (for the title screen). */
export function peekGame(slot: number): Game | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY + slot);
    if (!raw) return null;
    const g = migrate(JSON.parse(raw) as Game, slot);
    if (!g) return null;
    const m = readMeta(slot);
    if (m) { g.rev = Math.max(g.rev, m.rev); g.savedAt = g.savedAt || m.savedAt; }
    return g;
  } catch { return null; }
}
/** Open a slot to play: this tab becomes its owner. */
export function loadGame(slot: number): Game | null {
  const g = peekGame(slot);
  if (!g) return null;
  staleSlots.delete(slot);
  try { localStorage.setItem(META(slot), JSON.stringify({ rev: g.rev, savedAt: g.savedAt, sid: SID })); } catch { /* ignore */ }
  return g;
}
/** Bring an older save up to date, filling in fields added since it was written. */
function migrate(g: Game, slot: number): Game | null {
  if (!g || typeof g !== 'object') return null;
  if (g.v === 4) {
    g.savedAt = 0; // unknown: sorts behind anything saved since
    g.rev = 0;
    g.v = 5;
  }
  if (g.v === 5) g.v = 6; // land arrived in v6; older maps simply have none
  if (g.v === 6) { // v6 outposts were a list of plots: lay them out as finished buildings
    for (const c of Object.values(g.cities) as City[]) {
      const old = c.post as unknown as { b?: string[]; pop: number } | undefined;
      if (old?.b) { c.post = { town: emptyPost(), pop: old.pop, arrive: 0 }; autoPost(g, c, ['hall', ...old.b.map((d) => (d === 'gatherer' ? SITE_KIND[CITY_DEF[c.id].site!].def : d))]); }
    }
    g.v = 7;
  }
  if (g.v === 7) { // one 'gatherer' per outpost became a building for each kind of land
    for (const c of Object.values(g.cities) as City[]) for (const b of c.post?.town.bl ?? []) if (b.def === 'gatherer') b.def = SITE_KIND[CITY_DEF[c.id].site!].def;
    g.v = 8;
  }
  if (g.v === 8) { // research and training moved into buildings
    const old = (g as unknown as { research?: { id: string; left: number; total: number } | null }).research;
    g.labs = {};
    if (old && TECH[old.id]) g.labs[TECH[old.id].at] = old;
    g.train = {};
    g.v = 9;
  }
  if (g.v === 9) { // free towns became provinces; outposts carry their kind
    for (const c of Object.values(g.cities) as City[]) if (c.post && !c.post.kind) c.post.kind = 'outpost';
    g.v = 10;
  }
  if (g.v === 10) { g.transit = []; g.v = 11; } // raids name their target; troops redeploy between posts
  if (g.v !== SAVE_V) return null;
  g.slot = slot;
  if (g.raid.next === null) g.raid.next = Infinity; // JSON cannot store Infinity
  g.raid.plan ??= [];
  g.raid.lost ??= 0;
  g.priority ??= 'balanced';
  g.opening ??= null;
  g.relicOffer ??= null;
  for (const a of g.armies) a.away ??= 0;
  for (const l of Object.values(g.lairs)) l.regrow ??= 0;
  return g;
}
export function clearSave(slot: number) { try { localStorage.removeItem(SAVE_KEY + slot); localStorage.removeItem(META(slot)); } catch { /* ignore */ } }


// ---------- winning ----------

/** The enemies you must break, and the towns you could also take. */
export function goals(g: Game): { text: string; done: boolean }[] {
  const m = MAP[g.mission];
  const out = m.enemies.map((f) => ({ text: `Break the ${FACTION[f].name}`, done: !g.factions[f].alive }));
  const mine = sitesOf(g, 'player').length, total = Math.max(3, Math.round(Object.keys(g.cities).filter((k) => isSite(k)).length / 3));
  if (m.keepAlly) for (const a of m.allies) out.push({ text: `Keep the ${FACTION[a].name} alive`, done: g.factions[a].alive });
  out.push({ text: g.spire ? `Raze ${SPIRE_NAME} (${Math.round(spireShare(g) * 100)}% strength left)` : 'Then raze the raiders\' stronghold that rises', done: !!g.spire && !g.lairs.spire?.alive });
  out.push({ text: `${m.bonus.name}: ${m.bonus.text} (+${m.bonus.xp} legacy)`, done: bonusDone(g) });
  out.push({ text: `Settle ${total} provinces (${mine} / ${total})`, done: mine >= total });
  return out;
}
/** Whether the map's own optional goal has been met. */
export function bonusDone(g: Game): boolean {
  const m = MAP[g.mission];
  switch (m.bonus.id) {
    case 'toll': return !!g.done.toll;
    case 'clear': return !!g.done.clear;
    case 'unbroken': return g.raid.lost === 0 && g.raid.won >= 1;
    case 'kingmaker': return !!g.done.kingmaker;
    case 'shield': return m.allies.every((a) => g.factions[a].alive && Object.values(g.cities).some((c) => c.id === CITIES.find((x) => x.owner === a)?.id && c.owner === a));
    case 'monument': return countOf(g.town, 'monument') > 0;
  }
  return false;
}
function finishGame(g: Game, won: boolean) {
  g.over = won ? 'won' : 'lost';
  const mine = townsOf(g, 'player').length;
  const m = MAP[g.mission];
  g.reward = award(g.race, m, won, mine, g.t / 60, won && bonusDone(g) ? m.bonus.xp : 0);
  saveGame(g);
}
function checkOver(g: Game) {
  if (g.over) return;
  if (g.cities[g.home].owner !== 'player') finishGame(g, false);
  else if (MAP[g.mission].keepAlly && MAP[g.mission].allies.some((a) => !g.factions[a].alive)) { say(g, 'Your ally has fallen, and with it your cause.', 'bad'); finishGame(g, false); }
  else if (MAP[g.mission].enemies.every((f) => !g.factions[f].alive)) {
    if (!g.spire) revealSpire(g);
    else if (!g.lairs.spire?.alive) finishGame(g, true);
  }
}
/** With every rival broken, the raiders' own stronghold rises where the last of them stood. */
function revealSpire(g: Game) {
  const m = MAP[g.mission];
  const last = m.cities.map((id) => CITY_DEF[id]).filter((c) => m.enemies.includes(c.owner));
  const at = last.length ? last[last.length - 1] : CITY_DEF[g.home];
  const H = CITY_DEF[g.home], dx = at.x - H.x, dy = at.y - H.y, d = Math.hypot(dx, dy) || 1;
  const x = clamp(at.x + (dx / d) * 120, 120, 1480), y = clamp(at.y + (dy / d) * 90, 110, 890);
  const k = 1 + Math.min(1.5, g.raid.wave * 0.08);
  const guards = SPIRE_GUARDS.map((u, i) => mkReg(g, u, i % 3 === 0 && k > 1.4 ? 1 : 0));
  g.lairs.spire = { id: 'spire', alive: true, guards };
  g.spire = { x, y, max: regsPower(guards) };
  g.raid.from = 'spire';
  if (!Number.isFinite(g.raid.next)) g.raid.next = g.t + 240;
  planRaid(g);
  say(g, `${SPIRE_NAME} rises beyond the last rival's walls. The raids come from there now: every fight against it weakens them, and razing it wins the war.`, 'bad');
  g.report = { title: `${SPIRE_NAME} is revealed`, won: true, lines: ['Every rival has fallen, but the raids go on.', `Strike ${SPIRE_NAME} from your capital. Each battle there shrinks the raids it sends.`, 'Raze it to win the map.'] };
}
/** Give up: counts as a loss and still banks some legacy. */
export function concede(g: Game) { if (!g.over) finishGame(g, false); }

export interface Goal { title: string; hint: string; done: (g: Game) => boolean }
/** The guided first mission. */
export const GOALS: Goal[] = [
  { title: 'Visit your city', hint: 'Tap City in the top bar.', done: (g) => !!g.done.city },
  { title: 'Build two more homes', hint: 'Build tab → Homes. Tap beside a road.', done: (g) => (g.done.home ?? 0) >= 2 },
  { title: 'Cut timber', hint: 'Industry → Lumber Camp. Everything is built of wood.', done: (g) => !!g.done.lumber },
  { title: 'Feed your people', hint: 'Food → Farm or Hunter\'s Lodge.', done: (g) => !!g.done.farm || !!g.done.hunter },
  { title: 'Give them a reason to stay', hint: 'Town → Well or Tavern, close to the homes.', done: (g) => !!g.done.service },
  { title: 'Quarry stone', hint: 'Industry → Quarry. Towers and later ages need stone.', done: (g) => !!g.done.quarry },
  { title: 'Advance to Township', hint: 'Tap the Town Hall, then Advance. You need 60 people.', done: (g) => g.age >= 2 },
  { title: 'Ready your defence', hint: 'Military → Barracks or Watchtower. Raiders are coming.', done: (g) => !!g.done.barracks || !!g.done.watchtower },
];
export const GOAL_REWARD: Cost = { wood: 40, food: 30 };
export function checkGoals(g: Game): boolean {
  if (g.tut < 0 || g.tut >= GOALS.length || !GOALS[g.tut].done(g)) return false;
  g.tut++;
  for (const r of RES) g.res[r] += GOAL_REWARD[r] ?? 0;
  return true;
}
/** The single most useful thing to do next. */
export function advice(g: Game): { title: string; hint: string } {
  const s = stats(g);
  const threat = g.armies.find((a) => a.owner !== 'player' && a.path.length && g.cities[a.path[a.path.length - 1]].owner === 'player');
  if (threat) return { title: `Defend ${CITY_DEF[threat.path[threat.path.length - 1]].name}`, hint: `A ${ownerName(threat.owner)} army is marching on it.` };
  if (g.raid.next - g.t < 60 && playerRegs(g).length < 2) return { title: 'Raiders are close', hint: 'Recruit troops or build watchtowers now.' };
  if (g.raid.warned && g.raid.target) {
    const o = raidOdds(g);
    if (o.guard < o.raid) return { title: `Raid on ${CITY_DEF[g.raid.target].name} in ${clock(Math.max(0, g.raid.next - g.t))}`, hint: deployNodes(g).includes(g.raid.target) ? 'Send troops there from a barracks or guard post (20 s).' : 'March an army there: it has no guard post to deploy to.' };
  }
  if (g.hungry || s.net.food < 0) return { title: 'Grow more food', hint: s.farms > s.milled && g.age >= 2 ? 'A Windmill doubles your farms.' : 'Build farms beside a road.' };
  if (s.unlinked) return { title: 'Buildings without a road', hint: 'Red buildings touch no road and do nothing.' };
  if (!countOf(g.town, 'lumber') && !sites(g).some((b) => b.def === 'lumber')) return { title: 'Wood comes from lumber camps', hint: g.res.wood >= 10 ? 'Build a Lumber Camp (Industry) beside a road. It costs mostly gold and stone.' : 'Low on wood: buy some with gold at the Town Hall, then build a Lumber Camp.' };
  if (s.eff < 0.9) return { title: 'Not enough workers', hint: `${Math.round(s.workers)} workers for ${s.jobs} jobs. Build homes.` };
  if (s.net.gold < 0) return { title: 'You are losing gold', hint: 'Raise taxes, build a market, or disband a regiment.' };
  if (s.net.wood < 12) return { title: 'Wood is short', hint: 'Build another Lumber Camp.' };
  if (!g.labs.townhall && g.age < 4 && !researchBlock(g, `age${g.age + 1}`)) return { title: 'Ready for the next age', hint: 'Tap the Town Hall and advance.' };
  if (s.pop > s.cap * 0.9) return { title: 'Homes are full', hint: 'Build more homes to grow.' };
  const weak = sitesOf(g, 'player').find((c) => exposure(g, c.id).level === 'danger');
  if (weak) return { title: `${CITY_DEF[weak.id].name} is exposed`, hint: 'Station a regiment there, build a palisade, or accept the risk.' };
  if (s.landCut) return { title: 'Land cut off', hint: `${s.landCut} outpost${s.landCut > 1 ? 's are' : ' is'} not linked to your capital and sends nothing.` };
  const idle = sitesOf(g, 'player').find((c) => c.post && g.t >= c.post.arrive && !c.post.town.bl.some((b) => isGather(b.def)));
  if (idle) return { title: `Put ${CITY_DEF[idle.id].name} to work`, hint: idle.post!.town.bl.length ? `Lay out a ${SITE_KIND[CITY_DEF[idle.id].site!].gatherer.toLowerCase()} there.` : 'The settlers have arrived: lay out the outpost hall.' };
  if (g.t > 240 && !g.done.land && !sitesOf(g, 'player').length) return { title: 'Claim land', hint: 'World map → a resource site next to your town → Found outpost.' };
  if (g.stash.length) return { title: 'Unused treasure', hint: 'Equip looted items on a hero in the Army tab.' };
  if (!researching(g).length) return { title: 'Nothing is being researched', hint: 'Tap a building to see what it can teach.' };
  const next = goals(g).find((x) => !x.done);
  return { title: 'Conquest', hint: next?.text ?? 'All done.' };
}

// ---------- diplomacy ----------

export const GIFT_COST = 120;
export function relWord(rel: number): string { return rel >= 50 ? 'Friendly' : rel >= 15 ? 'Warm' : rel > -15 ? 'Wary' : rel > -50 ? 'Cold' : 'Hostile'; }
function declareWar(g: Game, fid: string, byPlayer: boolean) {
  const f = g.factions[fid];
  if (!f || f.war) return;
  f.war = true; f.truceUntil = 0; f.passive = false;
  if (byPlayer && (f.trade || f.ally)) {
    for (const o of Object.values(g.factions)) if (o.id !== fid) o.rel = Math.max(-100, o.rel - 25);
    say(g, 'You broke a pact. The other powers trust you less.', 'bad');
  }
  f.trade = false; f.ally = false;
  f.rel = Math.min(f.rel, byPlayer ? -70 : -40);
  say(g, byPlayer ? `You are now at war with the ${FACTION[fid].name}.` : `The ${FACTION[fid].name} declares war on you!`, 'bad');
}
export function sendGift(g: Game, fid: string): string | null {
  const f = g.factions[fid];
  if (f.war) return 'They refuse gifts while at war';
  if (g.res.gold < GIFT_COST) return 'Not enough gold';
  g.res.gold -= GIFT_COST;
  f.rel = Math.min(100, f.rel + 15);
  return null;
}
export function tradePact(g: Game, fid: string): string | null {
  const f = g.factions[fid];
  if (f.war) return 'You are at war';
  if (f.rel < 15) return 'They want warmer relations first';
  f.trade = true;
  say(g, `Trade pact signed with the ${FACTION[fid].name}.`, 'good');
  return null;
}
export function alliance(g: Game, fid: string): string | null {
  const f = g.factions[fid];
  if (!f.trade) return 'Sign a trade pact first';
  if (f.rel < 50) return 'They are not friendly enough yet';
  f.ally = true;
  say(g, `The ${FACTION[fid].name} is now your ally.`, 'good');
  return null;
}
export const playerPower = (g: Game) => g.armies.filter((a) => a.owner === 'player').reduce((s, a) => s + armyPower(a), 0);
export const factionPower = (g: Game, fid: string) => g.armies.filter((a) => a.owner === fid).reduce((s, a) => s + armyPower(a), 0);
export function demandTribute(g: Game, fid: string): string | null {
  const f = g.factions[fid];
  if (g.day < f.asked) return 'You asked too recently';
  f.asked = g.day + 120;
  if (playerPower(g) > factionPower(g, fid) * 1.5) {
    const gold = 80 + 40 * townsOf(g, fid).length;
    g.res.gold += gold;
    f.rel = Math.max(-100, f.rel - 25);
    say(g, `The ${FACTION[fid].name} pays ${gold} gold in tribute.`, 'good');
    return null;
  }
  f.rel = Math.max(-100, f.rel - 10);
  return 'They laugh. Your armies do not frighten them.';
}
export function declareWarOn(g: Game, fid: string) { if (g.factions[fid].team !== 0) declareWar(g, fid, true); }
export function peaceCost(g: Game, fid: string): number { return 150 + townsOf(g, fid).length * 80 + Math.floor(g.t / 20); }
export function suePeace(g: Game, fid: string): string | null {
  const f = g.factions[fid], cost = peaceCost(g, fid);
  if (MAP[g.mission].allies.length) return 'In this war there are no truces';
  if (g.res.gold < cost) return 'Not enough gold';
  g.res.gold -= cost;
  f.war = false; f.rel = Math.max(f.rel, -20); f.truceUntil = g.day + 120;
  for (const a of g.armies) if (a.owner === fid && a.path.length && g.cities[a.path[a.path.length - 1]].owner === 'player') { a.path = []; a.prog = 0; }
  say(g, `Truce with the ${FACTION[fid].name} for eight minutes.`, 'good');
  return null;
}

// ---------- battles ----------

function mkItem(g: Game, lvl: number): Item {
  const slot = pick(['weapon', 'armor', 'trinket'] as const);
  const it: Item = { id: g.nextId++, name: `${pick(ITEM_PREFIX)} ${pick(ITEM_NOUN[slot])}`, slot, might: 0, command: 0, arcana: 0 };
  const main = slot === 'weapon' ? 'might' : slot === 'armor' ? 'command' : 'arcana';
  for (let i = 0; i < 2 + Math.floor(lvl / 2) + Math.floor(Math.random() * 3); i++) it[Math.random() < 0.6 ? main : pick(['might', 'command', 'arcana'] as const)]++;
  return it;
}
function giveXp(g: Game, h: Hero, xp: number) {
  h.xp += xp;
  while (h.xp >= h.level * 100) { h.xp -= h.level * 100; h.level++; h.points++; say(g, `${h.name} reaches level ${h.level}.`, 'good'); }
}
function captureCity(g: Game, city: City, owner: string) {
  const old = city.owner;
  city.owner = owner;
  const land = isSite(city.id);
  city.garrison = owner === 'player' && !land ? [mkReg(g, 'militia'), mkReg(g, 'militia'), ...(has(g, 'roadforts') ? [mkReg(g, 'militia'), mkReg(g, 'militia')] : [])] : [];
  if (land) {
    // land changes hands with its villagers scattered; buildings stand
    if (city.post) { city.post.pop = owner === 'player' ? 2 : 6; city.post.arrive = 0; for (const b of city.post.town.bl) if (b.def === 'house') b.model = postModel(g, city, 'house'); }
    else { city.post = { town: emptyPost(city.id), pop: owner === 'player' ? SETTLERS : 6, arrive: 0, kind: 'outpost' }; if (owner !== 'player') autoPost(g, city, ['hall', 'house', SITE_KIND[CITY_DEF[city.id].site!].def]); }
    if (old === 'player') say(g, `${CITY_DEF[city.id].name} is lost to ${ownerName(owner)}.`, 'bad');
    else if (owner === 'player') say(g, `${CITY_DEF[city.id].name} is yours. Build houses and a ${SITE_KIND[CITY_DEF[city.id].site!].gatherer.toLowerCase()} there.`, 'good');
    return;
  }
  if (owner === 'player' && city.id === 'ashford' && g.t < 900) mark(g, 'toll');
  if (owner === 'player') openingTown(g, city.id);
  if (owner === 'player') say(g, `${CITY_DEF[city.id].name} now sends you ${costText(CITY_DEF[city.id].tribute)} a minute.`, 'good');
  const f = g.factions[old];
  if (f && !townsOf(g, old).length) {
    if (owner === 'player' && MAP[g.mission].enemies.some((e) => e !== old && g.factions[e].alive && g.factions[e].trade)) mark(g, 'kingmaker');
    f.alive = false; f.war = false; f.trade = false; f.ally = false;
    g.armies = g.armies.filter((a) => a.owner !== old);
    for (const c of sitesOf(g, old)) { c.owner = 'neutral'; c.garrison = []; }
    say(g, `The ${FACTION[old].name} is destroyed.`, 'good');
  }
}
function retreatTarget(g: Game, from: string, owner: string): string | null {
  return nb(g, from).find((n) => g.cities[n].owner === owner) ?? Object.values(g.cities).find((c) => c.owner === owner && c.id !== from)?.id ?? null;
}
const prune = (list: Regiment[]) => { for (let i = list.length - 1; i >= 0; i--) if (list[i].men < 3) list.splice(i, 1); };

export interface BattleOutcome { attackerWon: boolean; heroFell: [boolean, boolean]; lost: [number, number] }

function spoils(g: Game, heroes: Hero[], enemyLost: number, won: boolean, lines: string[]) {
  heroes.forEach((h) => giveXp(g, h, Math.round(enemyLost / 3) + (won ? 40 : 10)));
  if (!won) return;
  mark(g, 'win');
  const gold = (40 + Math.round(enemyLost * 0.7)) * (has(g, 'lootrights') ? 2 : 1);
  g.res.gold += gold;
  lines.push(`Plunder: ${gold} gold.`);
  if (Math.random() < 0.6) { const it = mkItem(g, heroes[0]?.level ?? 1); g.stash.push(it); lines.push(`Found: ${it.name}.`); }
}

/** Apply the aftermath once regiment `men` values have been updated. */
export function concludeBattle(g: Game, o: BattleOutcome) {
  const p = g.pending;
  if (!p) return;
  const army = g.armies.find((a) => a.id === p.armyId)!;
  if (p.stage === 'field') {
    // their army is beaten in the open; the guards on the walls are a second fight
    const city = g.cities[p.cityId];
    finishField(g, army, city, o);
    g.pending = o.attackerWon && army.regs.length && city.garrison.length ? { armyId: army.id, cityId: p.cityId, playerAttacks: true, stage: 'walls', after: g.fieldNote ?? [] } : null;
    g.fieldNote = undefined;
    if (o.attackerWon && !city.garrison.length) { captureCity(g, city, 'player'); army.at = city.id; army.path = []; army.prog = 0; }
    checkOver(g);
    return;
  }
  if (p.lair) finishLair(g, army, g.lairs[p.lair], o);
  else if (p.raid) finishRaid(g, army, o);
  else finishFight(g, army, g.cities[p.cityId], o);
  g.pending = null;
  checkOver(g);
}

function finishLair(g: Game, army: Army, lair: Lair, o: BattleOutcome) {
  prune(army.regs); prune(lair.guards);
  if (o.heroFell[0] && !hasRelic(army.hero, 'charm')) army.hero.wounded = 20;
  const lines = [`You lost ${o.lost[0]} soldiers. The savages lost ${o.lost[1]}.`];
  spoils(g, [army.hero], o.lost[1], o.attackerWon, lines);
  const name = lairOf(g, lair.id).name;
  army.quest = ''; army.away = g.t + 25; // the march home
  if (lair.id === 'spire') {
    if (o.attackerWon) { lair.alive = false; lair.guards = []; lines.push(`${SPIRE_NAME} falls. The raids are over.`); }
    else { lines.push(`${SPIRE_NAME} still stands, at ${Math.round(spireShare(g) * 100)}% of its strength. Its raids shrink with it.`); planRaid(g); }
    lines.push('The army is marching home.');
    g.report = { title: o.attackerWon ? `${SPIRE_NAME} is razed` : `Beaten back at ${SPIRE_NAME}`, won: o.attackerWon, lines };
    return;
  }
  if (o.attackerWon) {
    lair.alive = false; lair.guards = []; lair.regrow = g.t + LAIR_REGROW;
    if (g.raid.wave < 3) mark(g, 'clear');
    const left = Object.values(g.lairs).filter((l) => l.alive);
    if (!left.length) { g.raid.next = Infinity; lines.push(`No lair remains. The raids stop until the savages return in about ${Math.round(LAIR_REGROW / 60)} minutes.`); }
    else { g.raid.from = left[0].id; planRaid(g); lines.push(`${left.length} lair${left.length > 1 ? 's' : ''} still send raiders.`); }
    if (g.opening?.stage === 'lair' && g.opening.lair === lair.id) { g.opening.stage = 'done'; mark(g, 'opening'); }
    g.relicOffer = { ids: relicPair(), hero: army.hero.id };
    lines.push('Among the ashes lie two relics. Choose one.');
  }
  lines.push('The army is marching home.');
  g.report = { title: o.attackerWon ? `${name} burns` : `Beaten back at ${name}`, won: o.attackerWon, lines };
}

function finishRaid(g: Game, army: Army, o: BattleOutcome) {
  const at = g.pending?.cityId ?? g.home;
  const home = g.cities[at], arms = armiesAt(g, at, 'player');
  prune(home.garrison); arms.forEach((a) => prune(a.regs));
  if (o.heroFell[1]) { const h = arms.map((a) => a.hero).sort((a, b) => b.level - a.level)[0]; if (h && !hasRelic(h, 'charm')) h.wounded = 20; }
  const lines = [`You lost ${o.lost[1]} soldiers. The raiders lost ${o.lost[0]}.`];
  spoils(g, arms.map((a) => a.hero), o.lost[0], !o.attackerWon, lines);
  if (o.attackerWon) { if (at === g.home) pillage(g, lines); else burnPost(g, at, lines); g.raid.lost++; } else g.raid.won++;
  g.armies.splice(g.armies.indexOf(army), 1);
  g.report = { title: o.attackerWon ? (at === g.home ? 'The raiders sack your city' : `Raiders burn ${CITY_DEF[at].name}`) : 'The raid is beaten off', won: !o.attackerWon, lines };
}
/** Raiders wreck an outpost: a building burns and most villagers flee. The land stays yours. */
function burnPost(g: Game, id: string, lines: string[]) {
  const c = g.cities[id];
  if (!c.post) return;
  const bl = c.post.town.bl.filter((b) => b.def !== 'hall');
  const gone = bl.find((b) => isGather(b.def)) ?? bl[bl.length - 1];
  c.post.pop = Math.max(1, Math.floor(c.post.pop * 0.3));
  if (!gone) { lines.push('Most of the villagers flee.'); return; }
  dropPostBld(c.post.town, gone);
  lines.push(`The ${postName(c, gone.def).toLowerCase()} burns and most of the villagers flee.`);
}
function pillage(g: Game, lines: string[]) {
  for (const r of ['gold', 'food', 'wood'] as Res[]) g.res[r] = Math.floor(g.res[r] * 0.7);
  for (const b of g.town.bl) b.pop *= 0.92;
  lines.push('They carry off three tenths of your gold, food and wood, and some people flee.');
}

function finishField(g: Game, army: Army, city: City, o: BattleOutcome) {
  const foes = armiesAt(g, city.id, city.owner);
  prune(army.regs); foes.forEach((a) => prune(a.regs));
  if (o.heroFell[0] && !hasRelic(army.hero, 'charm')) army.hero.wounded = 20;
  const lines = [`You lost ${o.lost[0]} soldiers. The enemy lost ${o.lost[1]}.`];
  spoils(g, [army.hero], o.lost[1], o.attackerWon, lines);
  const name = CITY_DEF[city.id].name;
  if (o.attackerWon) {
    for (const a of foes) { g.armies.splice(g.armies.indexOf(a), 1); if (g.factions[a.owner]) g.factions[a.owner].respawn = g.day + 75; }
    const guards = city.garrison.reduce((n, r) => n + r.men, 0);
    lines.push(guards ? `${guards} guards still hold the walls. Storm them now, or fall back and recover.` : 'Nobody is left to hold the walls.');
    if (f(g, city.owner)) lines.push('They will raise a new army in about five minutes.');
  } else { army.path = []; army.prog = 0; }
  if (o.attackerWon && army.regs.length && city.garrison.length) { g.fieldNote = lines; return; }
  g.report = { title: o.attackerWon ? `Their army is destroyed at ${name}` : `Beaten in the field at ${name}`, won: o.attackerWon, lines };
}
const f = (g: Game, id: string): FactionState | undefined => g.factions[id];

function finishFight(g: Game, army: Army, city: City, o: BattleOutcome) {
  const defArmies = armiesAt(g, city.id, city.owner);
  const playerAtt = army.owner === 'player', playerDef = city.owner === 'player';
  const cityName = CITY_DEF[city.id].name;
  prune(army.regs); prune(city.garrison); defArmies.forEach((a) => prune(a.regs));
  if (o.heroFell[0] && !hasRelic(army.hero, 'charm')) army.hero.wounded = 20;
  if (o.heroFell[1]) { const h = defArmies.map((a) => a.hero).sort((a, b) => b.level - a.level)[0]; if (h && !hasRelic(h, 'charm')) h.wounded = 20; }
  if (playerAtt || playerDef) {
    const mine = playerAtt ? 0 : 1, won = playerAtt === o.attackerWon;
    const lines = [`You lost ${o.lost[mine]} soldiers. The enemy lost ${o.lost[1 - mine]}.`];
    spoils(g, playerAtt ? [army.hero] : defArmies.map((a) => a.hero), o.lost[1 - mine], won, lines);
    if (o.heroFell[mine]) lines.push('Your hero was wounded and needs time to recover.');
    g.report = { title: won ? (playerAtt ? `${cityName} is yours` : `${cityName} holds`) : playerAtt ? `Repelled at ${cityName}` : `${cityName} has fallen`, won, lines };
  }
  if (o.attackerWon) {
    for (const a of defArmies) {
      const to = a.owner === 'player' ? retreatTarget(g, city.id, a.owner) : null;
      if (to) { a.at = to; a.path = []; a.prog = 0; }
      else { g.armies.splice(g.armies.indexOf(a), 1); if (g.factions[a.owner]) g.factions[a.owner].respawn = g.day + 60; }
    }
    captureCity(g, city, army.owner);
    army.at = city.id; army.path = []; army.prog = 0;
    if (!playerAtt) {
      const f = FACTION[army.owner];
      city.garrison.push(mkReg(g, f.units[0]), mkReg(g, f.units[1]));
      if (!playerDef) say(g, `The ${f.name} takes ${cityName}.`, 'info');
    }
  } else {
    army.path = []; army.prog = 0;
    if (army.regs.length === 0 && !playerAtt) {
      g.armies.splice(g.armies.indexOf(army), 1);
      if (g.factions[army.owner]) g.factions[army.owner].respawn = g.day + 60;
    }
  }
}

function autoLoss(regs: Regiment[], frac: number): number {
  let lost = 0;
  for (const r of regs) { const n = Math.round(r.men * clamp(frac * rnd(0.8, 1.2), 0, 1)); r.men -= n; lost += n; }
  return lost;
}
function autoFight(attRegs: Regiment[], pa: number, defRegs: Regiment[], pd: number): BattleOutcome {
  const a = pa * rnd(0.85, 1.15), d = pd * rnd(0.85, 1.15);
  const attackerWon = a > d;
  const ratio = attackerWon ? d / Math.max(1, a) : a / Math.max(1, d);
  const winLoss = clamp(0.5 * Math.pow(ratio, 1.3), 0.04, 0.6), loseLoss = rnd(0.6, 0.9);
  return { attackerWon, heroFell: [!attackerWon && Math.random() < 0.4, attackerWon && Math.random() < 0.4], lost: [autoLoss(attRegs, attackerWon ? winLoss : loseLoss), autoLoss(defRegs, attackerWon ? loseLoss : winLoss)] };
}
export function pendingSides(g: Game): { att: Regiment[]; def: Regiment[]; attPower: number; defPower: number; army: Army; defHero: Hero | null } {
  const p = g.pending!, army = g.armies.find((a) => a.id === p.armyId)!;
  if (p.lair) { const def = g.lairs[p.lair].guards; return { att: army.regs, def, attPower: armyPower(army), defPower: regsPower(def), army, defHero: null }; }
  if (p.stage === 'field') {
    const foes = armiesAt(g, p.cityId, g.cities[p.cityId].owner);
    return { att: army.regs, def: foes.flatMap((a) => a.regs), attPower: armyPower(army), defPower: foes.reduce((n, a) => n + armyPower(a), 0), army, defHero: foes.find((a) => a.hero.wounded <= 0)?.hero ?? null };
  }
  const d = defenders(g, p.cityId);
  return { att: army.regs, def: d.regs, attPower: armyPower(army), defPower: defencePower(g, p.cityId), army, defHero: d.hero };
}
export function autoResolvePending(g: Game) {
  if (!g.pending) return;
  const s = pendingSides(g);
  concludeBattle(g, autoFight(s.att, s.attPower, s.def, s.defPower));
}
export function retreatPending(g: Game) {
  const p = g.pending;
  if (!p || !p.playerAttacks) return;
  const army = g.armies.find((a) => a.id === p.armyId)!;
  army.path = []; army.prog = 0;
  if (p.lair) { army.quest = ''; army.away = g.t + 20; }
  g.pending = null;
}
/** March out from the capital against a raider lair. The army is away (and the city without it) until it returns. */
export const LAIR_MARCH = 40;
export function attackLair(g: Game, army: Army, lairId: string): string | null {
  if (army.at !== g.home || army.path.length) return 'The army must be in your capital';
  if ((army.away ?? 0) > g.t) return 'The army is still away';
  if (!army.regs.length) return 'The army has no soldiers';
  army.away = g.t + LAIR_MARCH * (lairId === 'spire' ? 1.5 : 1); army.quest = lairId;
  say(g, `${army.hero.name} marches on ${lairOf(g, lairId).name}. The city stands without them for a while.`, 'info');
  return null;
}
const LAIR_REGROW = 540;
function relicPair(): string[] {
  const ids = Object.keys(RELICS).sort(() => Math.random() - 0.5);
  return ids.slice(0, 2);
}

// ----- the opening decision -----
/** After the first new building, the advisor offers two plans for the first minutes. */
function openingTick(g: Game) {
  // after your first building is finished (or two minutes in)
  if (g.opening || g.t > 420 || (!Object.keys(g.done).some((k) => k.startsWith('built_')) && g.t < 120)) return;
  const H = CITY_DEF[g.home];
  // the nearest free town, at most two provinces away
  const ring = new Set(nb(g, g.home));
  for (const n of [...ring]) for (const m of nb(g, n)) ring.add(m);
  const town = [...ring].filter((c) => c !== g.home && g.cities[c].owner === 'neutral' && (CITY_DEF[c].size ?? 'medium') !== 'small').sort((a, b) => edgeLen(g.home, a) - edgeLen(g.home, b))[0];
  const lair = Object.values(g.lairs).filter((l) => l.alive).map((l) => lairOf(g, l.id)).sort((a, b) => Math.hypot(a.x - H.x, a.y - H.y) - Math.hypot(b.x - H.x, b.y - H.y))[0];
  if (!town || !lair) { g.opening = { stage: 'done', town: '', lair: '', until: 0 }; return; }
  g.opening = { stage: 'brief', town, lair: lair.id, until: 0 };
}
export const OPENING_SECS = 720;
export function chooseOpening(g: Game, pick: 'town' | 'lair') {
  const o = g.opening;
  if (!o || o.stage !== 'brief') return;
  o.stage = pick; o.until = g.t + OPENING_SECS;
  say(g, pick === 'town' ? `Plan: take ${CITY_DEF[o.town].name} before ${clock(o.until)}.` : `Plan: burn ${lairOf(g, o.lair).name}.`, 'info');
}
function openingTown(g: Game, cityId: string) {
  const o = g.opening;
  if (!o || o.stage !== 'town' || o.town !== cityId) return;
  o.stage = 'done';
  mark(g, 'opening');
  g.res.gold += 150; g.res.food += 100;
  say(g, `${CITY_DEF[cityId].name}'s merchants welcome you with 150 gold and 100 food.`, 'good');
}
function openingDeadline(g: Game) {
  const o = g.opening;
  if (o && (o.stage === 'town' || o.stage === 'lair') && g.t > o.until) {
    o.stage = 'done';
    say(g, 'The opening plan ran out of time. The reward is gone, but the target is still there.', 'info');
  }
}
/** What the city could field without its army, against the next raid. */
export function homeCover(g: Game): { mine: number; raid: number } {
  const d = defenders(g, g.home);
  const armyRegs = new Set(armiesAt(g, g.home, 'player').flatMap((a) => a.regs));
  return { mine: regsPower(d.regs.filter((r) => !armyRegs.has(r))) * (cityHasWalls(g, g.cities[g.home]) ? 1.3 : 1), raid: regsPower(g.raid.plan.map((u) => mkRegGhost(u))) };
}
const mkRegGhost = (unit: string): Regiment => ({ id: 0, unit, men: UNIT[unit].men, xp: 0, wt: 0, at: 0 });

function arrive(g: Game, army: Army): boolean {
  const dest = army.path[0], city = g.cities[dest];
  // rivals claim empty land by marching onto it as their goal; everyone else just crosses it
  if (friendly(g, army.owner, dest) || (openLand(g, dest) && (army.owner === 'player' || army.path.length > 1))) { army.at = dest; army.path.shift(); army.prog = 0; return true; }
  const d = defenders(g, dest);
  if (army.owner === 'player') {
    declareWar(g, city.owner, true);
    if (d.regs.length === 0) { captureCity(g, city, 'player'); army.at = dest; army.path = []; army.prog = 0; checkOver(g); return true; }
    const field = armiesAt(g, dest, city.owner).some((a) => a.regs.length) && city.garrison.length > 0;
    g.pending = { armyId: army.id, cityId: dest, playerAttacks: true, stage: field ? 'field' : 'walls' };
    return false;
  }
  if (city.owner === 'player') {
    if (d.regs.length === 0) {
      say(g, `${CITY_DEF[dest].name} was undefended and fell to the ${ownerName(army.owner)}.`, 'bad');
      finishFight(g, army, city, { attackerWon: true, heroFell: [false, false], lost: [0, 0] });
      checkOver(g);
      return true;
    }
    g.pending = { armyId: army.id, cityId: dest, playerAttacks: false };
    return false;
  }
  finishFight(g, army, city, autoFight(army.regs, armyPower(army), d.regs, defencePower(g, dest)));
  return true;
}

// ---------- raids ----------

/** A lair's place and name; the stronghold stands wherever it rose. */
export function lairOf(g: Game, id: string): LairDef {
  if (id === 'spire' && g.spire) return { id, name: SPIRE_NAME, x: g.spire.x, y: g.spire.y, near: g.home };
  return LAIRS.find((l) => l.id === id) ?? { id, name: 'the wilds', x: CITY_DEF[g.home].x, y: CITY_DEF[g.home].y, near: g.home };
}
/** How much of its strength the stronghold still has (1 before it is found). */
export const spireShare = (g: Game) => (g.spire && g.lairs.spire ? Math.max(0.3, regsPower(g.lairs.spire.guards) / g.spire.max) : 1);
/** Every province the raiders could strike: the capital and every province you hold. */
const raidTargets = (g: Game) => Object.values(g.cities).filter((c) => c.owner === 'player').map((c) => c.id);
/** Raiders pick a target in advance: weak and rich provinces first, the capital now and then. */
function pickRaidTarget(g: Game): string {
  const list = raidTargets(g);
  if (list.length <= 1 || Math.random() < 0.3) return g.home;
  const scored = list.map((id) => ({ id, s: (id === g.home ? 0.6 : 1) * (1 + (g.cities[id].post?.town.bl.length ?? 0) / 6) / (1 + defencePower(g, id) / 150) }));
  const total = scored.reduce((a, b) => a + b.s, 0);
  let r = Math.random() * total;
  for (const x of scored) { r -= x.s; if (r <= 0) return x.id; }
  return g.home;
}
/** The strength of the coming raid, against what now stands at its target. */
export function raidOdds(g: Game): { raid: number; guard: number } {
  return { raid: regsPower(g.raid.plan.map((u) => mkRegGhost(u))), guard: defencePower(g, g.raid.target ?? g.home) };
}

/** Decide the next raid now, so the player can see what is coming. */
export function planRaid(g: Game) {
  const m = MAP[g.mission];
  const w = (g.raid.wave + 1) * m.raidGrow;
  // every fight against the stronghold leaves its raids smaller
  const n = clamp(Math.round((1.5 + w * 0.7) * spireShare(g)), 2, 14), reach = clamp(Math.round(1 + w * 1.1), 2, RAID_UNITS.length);
  g.raid.plan = Array.from({ length: n }, () => RAID_UNITS[Math.floor(Math.random() * reach)]);
  g.raid.target = pickRaidTarget(g);
  g.raid.warned = false;
}
/** Three minutes ahead, the scouts name the province the raid will strike. */
function raidWarning(g: Game) {
  if (g.raid.warned || !Number.isFinite(g.raid.next) || g.raid.next - g.t > RAID_WARN) return;
  if (!g.raid.target || g.cities[g.raid.target]?.owner !== 'player') g.raid.target = g.home;
  g.raid.warned = true;
  const o = raidOdds(g);
  say(g, `Scouts: raiders will strike ${CITY_DEF[g.raid.target].name} in 3 minutes${o.guard < o.raid ? '. It cannot hold them as it stands' : ''}.`, 'bad');
}
function raidTick(g: Game) {
  if (g.t < g.raid.next || g.pending) return;
  const lair = g.lairs[g.raid.from];
  if (!lair?.alive) { g.raid.next = Infinity; return; }
  if (!g.raid.plan.length) planRaid(g);
  g.raid.wave++;
  const m = MAP[g.mission];
  const w = g.raid.wave * m.raidGrow;
  const regs = g.raid.plan.map((u) => mkReg(g, u, w > 7 ? 1 : 0));
  const reach = clamp(Math.round(1 + w * 1.1), 2, RAID_UNITS.length);
  const army: Army = { id: g.nextId++, owner: 'savage', hero: mkHero(g, 'warlord', 'Savage chieftain', 1 + Math.floor(w / 2)), regs, at: g.home, path: [], prog: 0 };
  if (w < 3) army.hero.wounded = 1; // early raids come without a chieftain
  g.armies.push(army);
  g.raid.next = g.t + Math.max(150, m.raidEvery - g.raid.wave * 8);
  // lairs grow while they stand
  for (const l of Object.values(g.lairs)) if (l.alive && l.id !== 'spire' && l.guards.length < 9 && g.raid.wave % 2 === 0) l.guards.push(mkReg(g, RAID_UNITS[Math.floor(Math.random() * reach)]));
  const alive = Object.values(g.lairs).filter((l) => l.alive);
  const thisTarget = g.raid.target;
  g.raid.from = g.lairs.spire?.alive ? 'spire' : alive[g.raid.wave % alive.length].id;
  planRaid(g);
  const nextTarget = g.raid.target;
  g.raid.target = thisTarget;
  // the raid strikes the province the scouts named (the capital, if that province is no longer yours)
  const target = g.raid.target && g.cities[g.raid.target]?.owner === 'player' ? g.raid.target : g.home;
  army.at = target;
  if (defenders(g, target).regs.length === 0) {
    const lines = target === g.home ? ['Nobody stood on the walls.'] : ['Nobody guarded it.'];
    if (target === g.home) pillage(g, lines); else burnPost(g, target, lines);
    g.raid.lost++;
    g.armies.splice(g.armies.indexOf(army), 1);
    g.report = { title: target === g.home ? 'Raiders sack your undefended city' : `Raiders burn ${CITY_DEF[target].name}`, won: false, lines };
    g.raid.target = nextTarget; g.raid.warned = false;
    return;
  }
  if (target !== g.home) say(g, `Raiders fall on ${CITY_DEF[target].name}!`, 'bad');
  g.pending = { armyId: army.id, cityId: target, playerAttacks: false, raid: true };
  g.raid.target = nextTarget; g.raid.warned = false;
}
function lairTick(g: Game) {
  for (const l of Object.values(g.lairs)) {
    if (l.alive || !l.regrow || g.t < l.regrow) continue;
    l.alive = true; l.regrow = 0;
    l.guards = [mkReg(g, 'rabble'), mkReg(g, 'slingers'), mkReg(g, 'brutes'), mkReg(g, 'brutes')];
    say(g, `Savages have returned to ${lairOf(g, l.id).name}.`, 'bad');
    if (!Number.isFinite(g.raid.next)) { g.raid.next = g.t + 180; g.raid.from = l.id; planRaid(g); }
  }
}
/** Armies on an expedition: reach the lair and fight, or come home. */
function expeditionTick(g: Game) {
  if (g.pending) return;
  for (const a of g.armies) {
    if (!a.quest || (a.away ?? 0) > g.t) continue;
    const lair = g.lairs[a.quest];
    if (!lair?.alive) { a.quest = ''; a.away = g.t + 20; say(g, `${a.hero.name} finds the lair already burnt and turns home.`, 'info'); continue; }
    g.pending = { armyId: a.id, cityId: g.home, playerAttacks: true, lair: a.quest };
    return;
  }
}

// ---------- time ----------

const MARCH_SPEED = 65;


function edgeLen(a: string, b: string): number { const A = CITY_DEF[a], B = CITY_DEF[b]; return Math.hypot(A.x - B.x, A.y - B.y); }
export function armyPos(a: Army): { x: number; y: number } {
  const A = CITY_DEF[a.at];
  if (!a.path.length) return { x: A.x, y: A.y };
  const B = CITY_DEF[a.path[0]];
  return { x: A.x + (B.x - A.x) * a.prog, y: A.y + (B.y - A.y) * a.prog };
}

function dayTick(g: Game) {
  g.day++;
  economyTick(g);
  tradeTick(g);
  for (const a of g.armies) if (a.hero.wounded > 0) a.hero.wounded--;
  // regiments resting in a friendly town fill their ranks again, fastest at home
  // your own regiments fill up with new recruits from your homes; with no one to spare they stay thin
  const heal = (regs: Regiment[], rate: number, mine = false) => {
    for (const r of regs) {
      const max = UNIT[r.unit].men;
      if (r.men >= max) continue;
      let add = Math.min(max - r.men, Math.max(1, Math.round(max * rate)));
      if (mine) { const race = recruitRace(g, r.unit); add = Math.min(add, spare(g, race)); if (add > 0) takePop(g, add, race); }
      r.men += add;
    }
  };
  const well = countOf(g.town, 'moonwell') ? 2 : 1;
  for (const a of g.armies) {
    if (a.path.length || (a.away ?? 0) > g.t || !friendly(g, a.owner, a.at)) continue;
    heal(a.regs, a.owner === 'player' ? (a.at === g.home ? 0.04 : 0.02) * well : 0.015, a.owner === 'player');
  }
  heal(g.cities[g.home].garrison, 0.04 * well, true);
  lairTick(g);
  openingTick(g);
  const linked = supplied(g);
  for (const c of sitesOf(g, 'player')) {
    if (!c.post) continue;
    const cap = postCap(c);
    if (c.post.pop < cap && postDone(c, firstOf(c)) && linked.has(c.id) && !g.hungry) c.post.pop = Math.min(cap, c.post.pop + (postKind(c) === 'town' ? 2 : 1.6));
    if (c.post.pop > cap) c.post.pop = cap;
  }

  for (const fd of FACTIONS) {
    const f = g.factions[fd.id];
    if (!f.alive) continue;
    const cities = townsOf(g, f.id), land = sitesOf(g, f.id);
    f.gold += (3 + 2 * cities.length + 0.8 * land.length + g.day * 0.012) * (f.team === 0 ? 1.4 : 1); // an ally is kept strong enough to matter
    let army = g.armies.find((a) => a.owner === f.id);
    if (!army && g.day >= f.respawn) {
      army = { id: g.nextId++, owner: f.id, hero: mkHero(g, fd.heroClass, fd.heroName, 2 + Math.floor(g.day / 200)), regs: [], at: cities[0].id, path: [], prog: 0 };
      g.armies.push(army);
    }
    if (army && g.day % 8 === 0 && army.regs.length < Math.min(MAX_REGS, 4 + Math.floor(g.day / 110))) {
      const unit = UNIT[pick(fd.units)];
      if (f.gold >= 90) { f.gold -= 90; army.regs.push(mkReg(g, unit.id, Math.min(2, Math.floor(g.day / 300)))); }
    }
    f.rel = clamp(f.rel + (f.war ? -0.15 : f.trade ? 0.05 : f.rel < 0 ? 0.03 : -0.01), -100, 100);
    if (f.passive || f.team === 0) { if (f.passive) continue; }
    if (g.day % 30 === 0 && g.day >= 270 && !f.war && f.team !== 0 && g.day > f.truceUntil) {
      const borders = cities.some((c) => nb(g, c.id).some((n) => g.cities[n].owner === 'player'));
      const fear = townsOf(g, 'player').length >= 4 ? 2 : 1;
      const p = f.ally ? 0 : 0.15 * fear * clamp(1 - f.rel / 50, 0.1, 2.2) * (f.trade ? 0.4 : 1);
      if (borders && Math.random() < p) declareWar(g, f.id, false);
    }
    // an announced move is carried out once its warning time is up
    if (army?.intent && g.day >= army.intent.day) {
      const to = army.intent.to;
      army.intent = undefined;
      if (!army.path.length && g.cities[to] && g.cities[to].owner !== f.id) { army.path = [to]; army.prog = 0; f.rest = g.day + 100; }
    }
    const habit = f.team === 0 ? { ...HABITS[fd.id], edge: 1.15, town: true } : HABITS[fd.id];
    if (army && !army.intent && g.day % 10 === 0 && g.day >= f.rest && !army.path.length && army.regs.length >= 4) {
      const mine = armyPower(army);
      const playerCities = townsOf(g, 'player').length;
      const options = nb(g, army.at)
        .filter((n) => {
          const o = g.cities[n].owner;
          if (o === f.id) return false;
          if (o === 'player') {
            if (f.team === 0 || !f.war) return false;
            if (habit?.player === false && fd.id === 'concord' && playerCities <= cities.length) return false;
            if (fd.id === 'hold' && armiesAt(g, n, 'player').length) return false; // strikes only where your army is not
            return true;
          }
          if (o === 'neutral') return isSite(n) ? land.length < 2 + cities.length * 2 : habit?.town !== false || Math.random() < 0.35;
          const other = g.factions[o];
          if (!other || other.team === f.team) return false;
          if (f.team === 0 || other.team === 0) return true; // allies fight your enemies, and are fought by them
          if (f.ally && other.war) return true;
          return Math.random() < 0.2;
        })
        .map((n) => ({ n, d: defencePower(g, n) }))
        .filter((x) => mine > x.d * (g.cities[x.n].owner === 'player' ? Math.max(1.7, habit?.edge ?? 1.5) : habit?.edge ?? 1.5))
        .sort((a, b) => a.d - b.d);
      if (options.length) {
        // announce first: the player sees the threat (or the ally's plan) about half a minute before it happens
        const to = options[0].n, name = CITY_DEF[to].name;
        army.intent = { to, day: g.day + 8 };
        if (g.cities[to].owner === 'player') say(g, `Scouts: the ${fd.name} is gathering at ${CITY_DEF[army.at].name} to march on ${name}.`, 'bad');
        else if (f.team === 0) say(g, `Your ally the ${fd.name} will attack ${name} in about half a minute. March with them?`, 'info');
        else if (nb(g, to).some((n) => g.cities[n].owner === 'player')) say(g, `Scouts: the ${fd.name} is gathering to march on ${name}, next to your lands.`, 'info');
      }
    }
  }
  if (g.day % 20 === 0) {
    for (const c of Object.values(g.cities)) {
      if (c.owner === 'player') continue;
      if (isSite(c.id) && c.owner === 'neutral') continue;
      const cap = isSite(c.id) ? 1 + Math.floor(g.day / 300) : c.owner === 'neutral' ? 4 + Math.floor(g.day / 300) : 5 + Math.floor(g.day / 200);
      const weak = c.garrison.find((r) => r.men < UNIT[r.unit].men);
      if (weak) weak.men = UNIT[weak.unit].men;
      else if (c.garrison.length < Math.min(MAX_REGS, cap)) c.garrison.push(mkReg(g, pick(c.owner === 'neutral' ? neutralUnits(c.id) : FACTION[c.owner].units)));
    }
  }
  checkOver(g);
  if (g.day % 8 === 0) saveGame(g);
}

/** Advance the game by real seconds. */
export function advance(g: Game, dt: number) {
  if (g.pending || g.report || g.over || g.speed === 0) return;
  const secs = dt * g.speed, days = secs / DAY_SECONDS;
  g.t += secs;
  researchTick(g, secs);
  buildTick(g, secs);
  trainTick(g, secs);
  transitTick(g);
  raidWarning(g);
  postTick(g, secs);
  for (const a of [...g.armies]) {
    if (!a.path.length || !g.armies.includes(a)) continue;
    a.prog += (days * marchSpeed(a)) / edgeLen(a.at, a.path[0]);
    if (a.prog >= 1) { a.prog = 1; if (!arrive(g, a)) return; }
  }
  openingDeadline(g);
  expeditionTick(g);
  if (g.pending) return;
  raidTick(g);
  if (g.pending || g.report) return;
  g.frac += days;
  while (g.frac >= 1) { g.frac -= 1; dayTick(g); }
}

export const clock = (secs: number) => `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`;
