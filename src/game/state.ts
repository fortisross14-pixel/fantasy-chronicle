// Campaign state and rules: economy, population, armies, rivals.
import {
  BUILDING, BUILDINGS, CITIES, CITY_DEF, FACTION, FACTIONS, GATE, GRID_H, GRID_W, HERO_CLASSES, HERO_NAMES, ITEM_NOUN,
  ITEM_PREFIX, MAX_REGS, NEIGHBOURS, RACES, RACE_IDS, TIER_COST, UNIT, UNITS, ownerName,
  type HeroClass, type RaceId,
} from './data';

export interface Regiment { id: number; unit: string; men: number; xp: number; wt: number; at: number }
export interface Item { id: number; name: string; slot: 'weapon' | 'armor' | 'trinket'; might: number; command: number; arcana: number }
export interface Hero {
  id: number; name: string; cls: HeroClass; level: number; xp: number;
  might: number; command: number; arcana: number; points: number; wounded: number; items: Item[];
}
export interface Army { id: number; owner: string; hero: Hero; regs: Regiment[]; at: string; path: string[]; prog: number }
export interface Building { def: string; pop: number }
export interface City { id: string; owner: string; garrison: Regiment[]; grid: (Building | null)[] | null; tax: number }
export interface FactionState { id: string; gold: number; war: boolean; truceUntil: number; alive: boolean; respawn: number; rest: number; rel: number; trade: boolean; ally: boolean; asked: number }
export interface Pending { armyId: number; cityId: string; playerAttacks: boolean }
export interface Report { title: string; won: boolean; lines: string[] }
export interface LogEntry { id: number; day: number; text: string; tone: 'good' | 'bad' | 'info' }

export interface Game {
  v: number; day: number; frac: number; speed: number;
  gold: number; food: number; ore: number; hungry: boolean;
  cities: Record<string, City>; armies: Army[]; factions: Record<string, FactionState>;
  stash: Item[]; log: LogEntry[]; pending: Pending | null; report: Report | null;
  nextId: number; over: null | 'won' | 'lost';
  slot: number; tut: number; done: Record<string, number>;
}

const SAVE_KEY = 'citadels-legions-slot-';
const SAVE_V = 2;
export const SLOTS = [1, 2, 3];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// ---------- helpers ----------

export function say(g: Game, text: string, tone: LogEntry['tone'] = 'info') {
  g.log.push({ id: g.nextId++, day: g.day, text, tone });
  if (g.log.length > 40) g.log.shift();
}

export function mkReg(g: Game, unit: string, tier = 0): Regiment {
  return { id: g.nextId++, unit, men: UNIT[unit].men, xp: 0, wt: tier, at: tier };
}

export function mkHero(g: Game, cls: HeroClass, name?: string, level = 1): Hero {
  const b = HERO_CLASSES[cls].base;
  const extra = level - 1;
  return {
    id: g.nextId++, name: name ?? pick(HERO_NAMES), cls, level, xp: 0,
    might: b.might + Math.floor(extra * 0.5), command: b.command + Math.floor(extra * 0.5), arcana: b.arcana + Math.floor(extra * 0.5),
    points: 0, wounded: 0, items: [],
  };
}

export function heroStat(h: Hero, k: 'might' | 'command' | 'arcana'): number {
  return h[k] + h.items.reduce((s, it) => s + it[k], 0);
}

export function regLevel(r: Regiment): number { return Math.min(5, Math.floor(r.xp / 60)); }

export function regPower(r: Regiment): number {
  const d = UNIT[r.unit];
  const q = (d.ma + d.md + d.wd * 2 + d.ar / 2 + d.rdmg * 2.5) / 100;
  return r.men * (d.hp / 10) * q * (1 + 0.15 * r.wt + 0.15 * r.at) * (1 + 0.05 * regLevel(r));
}
export const regsPower = (regs: Regiment[]) => regs.reduce((s, r) => s + regPower(r), 0);
export const armyPower = (a: Army) => regsPower(a.regs) * (a.hero.wounded > 0 ? 1 : 1 + 0.03 * (a.hero.level + heroStat(a.hero, 'command')));

export function armiesAt(g: Game, cityId: string, owner?: string): Army[] {
  return g.armies.filter((a) => a.at === cityId && a.path.length === 0 && (owner === undefined || a.owner === owner));
}

export function defenders(g: Game, cityId: string): { regs: Regiment[]; hero: Hero | null } {
  const city = g.cities[cityId];
  const arms = armiesAt(g, cityId, city.owner);
  const regs = [...city.garrison, ...arms.flatMap((a) => a.regs)];
  const heroes = arms.map((a) => a.hero).filter((h) => h.wounded <= 0).sort((a, b) => b.level - a.level);
  return { regs, hero: heroes[0] ?? null };
}

export function hasBuilding(city: City, def: string): boolean {
  if (!city.grid) return false;
  const linked = linkedPlots(city.grid);
  return city.grid.some((b, i) => b?.def === def && linked[i]);
}
export function cityHasWalls(city: City): boolean {
  if (city.owner === 'player') return hasBuilding(city, 'walls');
  return FACTIONS.some((f) => f.id === city.owner); // rival cities are walled, independents are not
}
export function defencePower(g: Game, cityId: string): number {
  const d = defenders(g, cityId);
  return regsPower(d.regs) * (cityHasWalls(g.cities[cityId]) ? 1.3 : 1) * (d.hero ? 1.15 : 1);
}

// ---------- city grid & population ----------

function emptyGrid(): (Building | null)[] { return new Array(GRID_W * GRID_H).fill(null); }

function seedGrid(cityId: string, start: boolean): (Building | null)[] {
  const grid = emptyGrid();
  const def = CITY_DEF[cityId];
  const top = [...RACE_IDS].sort((a, b) => def.bias[b] - def.bias[a]);
  const houseOf = (r: RaceId) => BUILDINGS.find((b) => b.house?.race === r)!.id;
  const cx = Math.floor(GRID_W / 2), cy = Math.floor(GRID_H / 2);
  const put = (dx: number, dy: number, id: string, fill = start ? 0.85 : 0.5) => {
    const b = BUILDING[id];
    grid[(cy + dy) * GRID_W + cx + dx] = { def: id, pop: b.house ? Math.round(b.house.cap * fill) : 0 };
  };
  for (let y = 1; y < GRID_H; y++) grid[y * GRID_W + cx] = { def: 'road', pop: 0 };
  for (let dx = -4; dx <= 4; dx++) put(dx, 0, 'road');
  put(1, -1, 'tavern');
  put(-1, -1, houseOf(top[0]));
  put(-2, -1, houseOf(top[0]));
  put(2, -1, houseOf(top[0] === 'human' ? top[1] : 'human'));
  put(-1, 1, houseOf(top[0]));
  put(-3, 1, 'farm');
  put(-4, 1, 'farm');
  if (start) put(3, 1, 'barracks');
  return grid;
}

/** Which plots touch a road that leads to the gate (roads themselves: part of that network). */
export function linkedPlots(grid: (Building | null)[]): boolean[] {
  const net = new Array<boolean>(grid.length).fill(false);
  const out = new Array<boolean>(grid.length).fill(false);
  if (grid[GATE]?.def !== 'road') return out;
  const q = [GATE];
  net[GATE] = true;
  const nb = (i: number) => {
    const x = i % GRID_W, r: number[] = [];
    if (x > 0) r.push(i - 1);
    if (x < GRID_W - 1) r.push(i + 1);
    if (i >= GRID_W) r.push(i - GRID_W);
    if (i < grid.length - GRID_W) r.push(i + GRID_W);
    return r;
  };
  while (q.length) for (const n of nb(q.pop()!)) if (!net[n] && grid[n]?.def === 'road') { net[n] = true; q.push(n); }
  for (let i = 0; i < grid.length; i++) out[i] = net[i] || nb(i).some((n) => net[n]);
  return out;
}

export interface RaceStat { pop: number; cap: number; appeal: number; wish: string }
export interface CityStats {
  races: Record<RaceId, RaceStat>; pop: number;
  tax: number; trade: number; upkeep: number; food: number; eat: number; ore: number; net: number; unlinked: number;
}

const TAX_MULT = [0.6, 1, 1.5];
const TAX_APPEAL = [0.15, 0, -0.2];
export const TAX_NAMES = ['Low', 'Fair', 'High'];

function inRange(a: number, b: number, r: number): boolean {
  const ax = a % GRID_W, ay = Math.floor(a / GRID_W), bx = b % GRID_W, by = Math.floor(b / GRID_W);
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by)) <= r;
}

/** Appeal (0..1) of the house at `idx`, plus which service types reach it. */
export function houseAppeal(g: Game, city: City, idx: number, linked: boolean[]): { appeal: number; near: Set<string> } {
  const grid = city.grid!;
  if (!linked[idx]) return { appeal: 0, near: new Set() };
  const house = grid[idx]!;
  const race = BUILDING[house.def].house!.race;
  const best: Record<string, number> = {};
  const near = new Set<string>();
  for (let i = 0; i < grid.length; i++) {
    const b = grid[i];
    if (!b || i === idx || !linked[i]) continue;
    const d = BUILDING[b.def];
    if (!d.appeal || !inRange(i, idx, d.radius ?? 1)) continue;
    near.add(d.id);
    const v = d.appeal[race];
    if (v !== undefined) best[d.id] = v;
  }
  let a = 0.3 + TAX_APPEAL[city.tax] + (g.hungry ? -0.3 : 0);
  for (const k in best) a += best[k];
  return { appeal: clamp(a * CITY_DEF[city.id].bias[race], 0, 1), near };
}

export function cityStats(g: Game, city: City): CityStats {
  const races = {} as Record<RaceId, RaceStat>;
  for (const r of RACE_IDS) races[r] = { pop: 0, cap: 0, appeal: 0, wish: '' };
  const s: CityStats = { races, pop: 0, tax: 0, trade: 0, upkeep: 0, food: 0, eat: 0, ore: 0, net: 0, unlinked: 0 };
  if (!city.grid) return s;
  const linked = linkedPlots(city.grid);
  const cut: Record<RaceId, boolean> = { human: false, elf: false, dwarf: false, orc: false, goblin: false };
  const missing: Record<RaceId, Record<string, number>> = { human: {}, elf: {}, dwarf: {}, orc: {}, goblin: {} };
  let markets = 0;
  city.grid.forEach((b, i) => {
    if (!b) return;
    const d = BUILDING[b.def];
    s.upkeep += d.upkeep;
    if (d.id === 'road') return;
    if (!linked[i]) { s.unlinked++; if (d.house) { races[d.house.race].pop += b.pop; races[d.house.race].cap += d.house.cap; cut[d.house.race] = true; } return; }
    s.trade += d.gold ?? 0;
    s.food += d.food ?? 0;
    s.ore += d.oreOut ?? 0;
    if (d.id === 'market') markets++;
    if (d.house) {
      const rs = races[d.house.race];
      const { appeal, near } = houseAppeal(g, city, i, linked);
      rs.pop += b.pop;
      rs.cap += d.house.cap;
      rs.appeal += appeal * d.house.cap;
      for (const sv of BUILDINGS) {
        const v = sv.appeal?.[d.house.race] ?? 0;
        if (v >= 0.15 && !near.has(sv.id)) missing[d.house.race][sv.id] = (missing[d.house.race][sv.id] ?? 0) + v;
      }
    }
  });
  for (const r of RACE_IDS) {
    const rs = races[r];
    if (rs.cap > 0) {
      rs.appeal /= rs.cap;
      const m = Object.entries(missing[r]).sort((a, b) => b[1] - a[1])[0];
      rs.wish = cut[r] ? 'Some homes have no road' : rs.appeal > 0.95 ? 'Content' : m ? `Wants a ${BUILDING[m[0]].name} nearby` : g.hungry ? 'Hungry' : city.tax === 2 ? 'Taxes too high' : 'Settling in';
    } else rs.wish = 'No homes';
    s.pop += rs.pop;
    s.tax += rs.pop * RACES[r].tax * 0.12 * TAX_MULT[city.tax];
    s.eat += rs.pop * RACES[r].food * 0.08;
  }
  s.tax *= 1 + 0.1 * Math.min(3, markets);
  s.net = s.tax + s.trade - s.upkeep;
  return s;
}

function growCity(g: Game, city: City) {
  if (!city.grid) return;
  const linked = linkedPlots(city.grid);
  city.grid.forEach((b, i) => {
    if (!b) return;
    const d = BUILDING[b.def];
    if (!d.house) return;
    const target = d.house.cap * houseAppeal(g, city, i, linked).appeal;
    const diff = target - b.pop;
    if (Math.abs(diff) < 0.5) return;
    b.pop = clamp(b.pop + Math.sign(diff) * Math.max(1, Math.abs(diff) * 0.12), 0, d.house.cap);
  });
}

export function racePop(city: City, race: RaceId | null): number {
  let n = 0;
  city.grid?.forEach((b) => {
    if (b && BUILDING[b.def].house && (race === null || BUILDING[b.def].house!.race === race)) n += b.pop;
  });
  return Math.floor(n);
}

function takePop(city: City, race: RaceId | null, n: number) {
  const total = racePop(city, race);
  if (total <= 0) return;
  const f = clamp(1 - n / total, 0, 1);
  city.grid?.forEach((b) => {
    if (b && BUILDING[b.def].house && (race === null || BUILDING[b.def].house!.race === race)) b.pop *= f;
  });
}

// ---------- new game / save ----------

export function newGame(startCity: string, heroCls: HeroClass, slot = 1): Game {
  const g: Game = {
    slot, tut: 0, done: {},
    v: SAVE_V, day: 1, frac: 0, speed: 1, gold: 700, food: 200, ore: 30, hungry: false,
    cities: {}, armies: [], factions: {}, stash: [], log: [], pending: null, report: null, nextId: 1, over: null,
  };
  for (const f of FACTIONS) g.factions[f.id] = { id: f.id, gold: 100, war: false, truceUntil: 0, alive: true, respawn: 0, rest: 35 + Math.floor(Math.random() * 20), rel: Math.floor(Math.random() * 20) - 10, trade: false, ally: false, asked: 0 };
  for (const c of CITIES) {
    const owner = c.id === startCity ? 'player' : c.owner === 'start' ? 'neutral' : c.owner;
    const city: City = { id: c.id, owner, garrison: [], grid: null, tax: 1 };
    g.cities[c.id] = city;
    if (owner === 'player') {
      city.grid = seedGrid(c.id, true);
      g.armies.push({ id: g.nextId++, owner: 'player', hero: mkHero(g, heroCls), regs: [mkReg(g, 'footmen'), mkReg(g, 'footmen'), mkReg(g, 'spearmen')], at: c.id, path: [], prog: 0 });
      city.garrison.push(mkReg(g, 'militia'));
    } else if (owner === 'neutral') {
      const pool = neutralUnits(c.id);
      const n = 4 + Math.floor(Math.random() * 2);
      for (let i = 0; i < n; i++) city.garrison.push(mkReg(g, pool[i % pool.length]));
    } else {
      const f = FACTION[owner];
      for (let i = 0; i < 4; i++) city.garrison.push(mkReg(g, f.units[i % f.units.length]));
      g.armies.push({ id: g.nextId++, owner, hero: mkHero(g, f.heroClass, f.heroName, 2), regs: [0, 1, 2, 3].map((i) => mkReg(g, f.units[i % f.units.length])), at: c.id, path: [], prog: 0 });
    }
  }
  say(g, `Your rule of ${CITY_DEF[startCity].name} begins.`, 'good');
  return g;
}

function neutralUnits(cityId: string): string[] {
  const bias = CITY_DEF[cityId].bias;
  const top = [...RACE_IDS].sort((a, b) => bias[b] - bias[a]).slice(0, 2);
  const pool = UNITS.filter((x) => top.includes(x.race) && x.kind !== 'cav' && x.id !== 'militia').map((x) => x.id);
  return ['militia', ...pool];
}

export function saveGame(g: Game) {
  try { localStorage.setItem(SAVE_KEY + g.slot, JSON.stringify(g)); } catch { /* storage may be unavailable */ }
}
export function loadGame(slot: number): Game | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY + slot);
    if (!raw) return null;
    const g = JSON.parse(raw) as Game;
    return g.v === SAVE_V ? g : null;
  } catch { return null; }
}
export function clearSave(slot: number) {
  try { localStorage.removeItem(SAVE_KEY + slot); } catch { /* ignore */ }
}
/** Count something the player did (used by the advisor's goals). */
export function mark(g: Game, key: string) { g.done[key] = (g.done[key] ?? 0) + 1; }

// ---------- player actions ----------

export function canBuild(g: Game, city: City, defId: string): string | null {
  const d = BUILDING[defId];
  if (g.gold < d.cost) return 'Not enough gold';
  if ((d.ore ?? 0) > g.ore) return 'Not enough ore';
  if (d.unique && city.grid?.some((b) => b?.def === d.id)) return 'Already built';
  if (d.needs && !hasBuilding(city, d.needs)) return `Needs a ${BUILDING[d.needs].name}`;
  return null;
}

export function build(g: Game, city: City, idx: number, defId: string): boolean {
  if (!city.grid || city.grid[idx] || canBuild(g, city, defId)) return false;
  const d = BUILDING[defId];
  g.gold -= d.cost;
  g.ore -= d.ore ?? 0;
  city.grid[idx] = { def: defId, pop: 0 };
  mark(g, d.cat === 'housing' ? 'home' : d.cat === 'service' || d.id === 'market' ? 'service' : d.id);
  return true;
}

export function demolish(g: Game, city: City, idx: number) {
  if (!city.grid?.[idx] || idx === GATE) return;
  g.gold += Math.floor(BUILDING[city.grid[idx]!.def].cost * 0.3);
  city.grid[idx] = null;
}

export function canRecruit(g: Game, city: City, unitId: string, target: Regiment[]): string | null {
  const d = UNIT[unitId];
  if (d.needs && !hasBuilding(city, d.needs)) return `Needs ${BUILDING[d.needs].name}`;
  if (target.length >= MAX_REGS) return 'Army is full';
  if (g.gold < d.cost) return 'Not enough gold';
  const pop = racePop(city, d.needs ? d.race : null);
  if (pop < d.men) return d.needs ? `Needs ${d.men} ${RACES[d.race].plural.toLowerCase()} (${pop} here)` : `Needs ${d.men} people`;
  return null;
}

export function recruit(g: Game, city: City, unitId: string, target: Regiment[]): boolean {
  if (canRecruit(g, city, unitId, target)) return false;
  const d = UNIT[unitId];
  g.gold -= d.cost;
  takePop(city, d.needs ? d.race : null, d.men);
  target.push(mkReg(g, unitId));
  mark(g, 'recruit');
  return true;
}

export function refillCost(r: Regiment): number {
  const d = UNIT[r.unit];
  return Math.ceil(((d.men - r.men) / d.men) * d.cost * 0.8);
}
export function refill(g: Game, city: City, r: Regiment): string | null {
  const d = UNIT[r.unit];
  const need = d.men - r.men;
  if (need <= 0) return 'Already full';
  const cost = refillCost(r);
  if (g.gold < cost) return 'Not enough gold';
  const race = d.needs ? d.race : null;
  if (racePop(city, race) < need) return `Not enough ${race ? RACES[race].plural.toLowerCase() : 'people'} here`;
  g.gold -= cost;
  takePop(city, race, need);
  r.men = d.men;
  return null;
}

export function equipBlock(g: Game, city: City, r: Regiment, which: 'wt' | 'at'): string | null {
  const t = r[which] + 1;
  if (t > 2) return 'Best tier';
  if (t === 1 && !hasBuilding(city, 'forge')) return 'Needs a Forge';
  if (t === 2 && !hasBuilding(city, 'runesmith')) return 'Needs a Runesmith';
  if (g.gold < TIER_COST[t].gold) return 'Not enough gold';
  if (g.ore < TIER_COST[t].ore) return 'Not enough ore';
  return null;
}
export function equip(g: Game, city: City, r: Regiment, which: 'wt' | 'at'): boolean {
  if (equipBlock(g, city, r, which)) return false;
  const t = r[which] + 1;
  g.gold -= TIER_COST[t].gold;
  g.ore -= TIER_COST[t].ore;
  r[which] = t;
  mark(g, 'equip');
  return true;
}

export function disband(g: Game, list: Regiment[], r: Regiment) {
  const i = list.indexOf(r);
  if (i >= 0) list.splice(i, 1);
}

export function transfer(from: Regiment[], to: Regiment[], r: Regiment): boolean {
  const i = from.indexOf(r);
  if (i < 0 || to.length >= MAX_REGS) return false;
  from.splice(i, 1);
  to.push(r);
  return true;
}

export const HERO_COST = 500;
export function hireHero(g: Game, city: City, cls: HeroClass): string | null {
  if (!hasBuilding(city, 'tavern')) return 'Needs a Tavern';
  const count = g.armies.filter((a) => a.owner === 'player').length;
  const cost = HERO_COST * count;
  if (g.gold < cost) return 'Not enough gold';
  g.gold -= cost;
  const hero = mkHero(g, cls);
  g.armies.push({ id: g.nextId++, owner: 'player', hero, regs: [], at: city.id, path: [], prog: 0 });
  say(g, `${hero.name} the ${HERO_CLASSES[cls].name} joins you.`, 'good');
  return null;
}

export function spendPoint(h: Hero, k: 'might' | 'command' | 'arcana') {
  if (h.points <= 0) return;
  h.points--;
  h[k]++;
}

export function equipItem(g: Game, h: Hero, it: Item) {
  const i = g.stash.indexOf(it);
  if (i < 0) return;
  g.stash.splice(i, 1);
  const old = h.items.findIndex((x) => x.slot === it.slot);
  if (old >= 0) g.stash.push(...h.items.splice(old, 1));
  h.items.push(it);
}

/** Cities this army may march to right now. */
export function moveTargets(g: Game, army: Army): string[] {
  if (army.path.length) return [];
  const out = new Set<string>(NEIGHBOURS[army.at]);
  // any friendly city reachable through friendly cities
  const seen = new Set([army.at]);
  const q = [army.at];
  while (q.length) {
    const c = q.shift()!;
    for (const n of NEIGHBOURS[c]) {
      if (seen.has(n) || g.cities[n].owner !== army.owner) continue;
      seen.add(n);
      out.add(n);
      q.push(n);
    }
  }
  return [...out];
}

export function orderMove(g: Game, army: Army, dest: string): boolean {
  if (army.path.length || dest === army.at) return false;
  const prev: Record<string, string> = {};
  const seen = new Set([army.at]);
  const q = [army.at];
  while (q.length) {
    const c = q.shift()!;
    if (c === dest) break;
    for (const n of NEIGHBOURS[c]) {
      if (seen.has(n)) continue;
      if (n !== dest && g.cities[n].owner !== army.owner) continue;
      seen.add(n);
      prev[n] = c;
      q.push(n);
    }
  }
  if (!seen.has(dest)) return false;
  const path: string[] = [];
  for (let c = dest; c !== army.at; c = prev[c]) path.unshift(c);
  army.path = path;
  army.prog = 0;
  mark(g, 'march');
  return true;
}

export function peaceCost(g: Game, fid: string): number {
  const cities = Object.values(g.cities).filter((c) => c.owner === fid).length;
  return 200 + cities * 120 + Math.floor(g.day * 1.5);
}
export function suePeace(g: Game, fid: string): string | null {
  const f = g.factions[fid];
  const cost = peaceCost(g, fid);
  if (g.gold < cost) return 'Not enough gold';
  g.gold -= cost;
  f.war = false;
  f.rel = Math.max(f.rel, -20);
  f.truceUntil = g.day + 45;
  for (const a of g.armies) if (a.owner === fid && a.path.length && g.cities[a.path[a.path.length - 1]].owner === 'player') { a.path = []; a.prog = 0; }
  say(g, `Truce with the ${FACTION[fid].name} for 45 days.`, 'good');
  return null;
}

// ---------- diplomacy ----------

export const GIFT_COST = 150;
export function relWord(rel: number): string {
  return rel >= 50 ? 'Friendly' : rel >= 15 ? 'Warm' : rel > -15 ? 'Wary' : rel > -50 ? 'Cold' : 'Hostile';
}
export function sendGift(g: Game, fid: string): string | null {
  const f = g.factions[fid];
  if (f.war) return 'They refuse gifts while at war';
  if (g.gold < GIFT_COST) return 'Not enough gold';
  g.gold -= GIFT_COST;
  f.rel = Math.min(100, f.rel + 15);
  mark(g, 'gift');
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
export function playerPower(g: Game): number {
  return g.armies.filter((a) => a.owner === 'player').reduce((s, a) => s + armyPower(a), 0);
}
export function factionPower(g: Game, fid: string): number {
  return g.armies.filter((a) => a.owner === fid).reduce((s, a) => s + armyPower(a), 0);
}
export function demandTribute(g: Game, fid: string): string | null {
  const f = g.factions[fid];
  if (g.day < f.asked) return `Ask again after day ${f.asked}`;
  f.asked = g.day + 30;
  if (playerPower(g) > factionPower(g, fid) * 1.5) {
    const gold = 100 + 40 * Object.values(g.cities).filter((c) => c.owner === fid).length;
    g.gold += gold;
    f.rel = Math.max(-100, f.rel - 25);
    say(g, `The ${FACTION[fid].name} pays ${gold} gold in tribute.`, 'good');
    return null;
  }
  f.rel = Math.max(-100, f.rel - 10);
  return 'They laugh. Your armies do not frighten them.';
}
export function declareWarOn(g: Game, fid: string) { declareWar(g, fid, true); }
export function tradeIncome(g: Game): number {
  let n = 0;
  for (const f of Object.values(g.factions)) if (f.trade && f.alive) n += 8 + 4 * Object.values(g.cities).filter((c) => c.owner === f.id).length;
  return n;
}

// ---------- advisor goals ----------

export interface Goal { title: string; hint: string; done: (g: Game) => boolean }
export const GOALS: Goal[] = [
  { title: 'Visit your city', hint: 'Tap your city name in the top bar.', done: (g) => !!g.done.city },
  { title: 'Build homes', hint: 'Build tab: pick Cottages, then tap a free plot beside a road.', done: (g) => !!g.done.home },
  { title: 'Give them a reason to stay', hint: 'Build a Temple or Market within two plots of the homes.', done: (g) => !!g.done.service },
  { title: 'Raise a regiment', hint: 'Army tab: recruit a regiment. It is drawn from your people.', done: (g) => !!g.done.recruit },
  { title: 'March to war', hint: 'World map: tap your army, tap a ringed city, send it.', done: (g) => !!g.done.march },
  { title: 'Win a battle', hint: 'Fight it yourself or auto-resolve.', done: (g) => !!g.done.win },
  { title: 'Arm your troops', hint: 'Build a Mine and a Forge, then upgrade a regiment in the Army tab.', done: (g) => !!g.done.equip },
  { title: 'Make a friend', hint: 'Open Diplomacy in the top bar and send a gift.', done: (g) => Object.values(g.factions).some((f) => f.trade) || !!g.done.gift },
];
export const GOAL_REWARD = 60;
/** Returns true when a goal was just completed. */
export function checkGoals(g: Game): boolean {
  if (g.tut < 0 || g.tut >= GOALS.length || !GOALS[g.tut].done(g)) return false;
  g.tut++;
  g.gold += GOAL_REWARD;
  return true;
}
/** After the guided goals: the single most useful thing to do next. */
export function advice(g: Game): { title: string; hint: string } {
  const mine = Object.values(g.cities).filter((c) => c.owner === 'player');
  const inc = income(g);
  const threat = g.armies.find((a) => a.owner !== 'player' && a.path.length && g.cities[a.path[a.path.length - 1]].owner === 'player');
  if (threat) return { title: `Defend ${CITY_DEF[threat.path[threat.path.length - 1]].name}`, hint: `A ${ownerName(threat.owner)} army is marching on it.` };
  if (g.hungry || inc.food < 0) return { title: 'Grow more food', hint: 'Build Farms beside a road.' };
  if (inc.gold < 0) return { title: 'You are losing gold', hint: 'Add homes and services, or disband a regiment.' };
  for (const c of mine) if (cityStats(g, c).unlinked) return { title: `Roads needed in ${CITY_DEF[c.id].name}`, hint: 'Some buildings touch no road and do nothing.' };
  if (g.stash.length) return { title: 'Unused treasure', hint: 'Equip looted items on a hero in the Army tab.' };
  if (g.armies.some((a) => a.owner === 'player' && a.hero.points > 0)) return { title: 'Hero level up', hint: 'Spend the stat point in the Army tab.' };
  return { title: `Hold ${WIN_CITIES} cities or break every rival`, hint: `You hold ${mine.length}.` };
}
export const WIN_CITIES = 9;

// ---------- battles ----------

function declareWar(g: Game, fid: string, byPlayer: boolean) {
  const f = g.factions[fid];
  if (!f || f.war) return;
  f.war = true;
  f.truceUntil = 0;
  if (byPlayer && (f.trade || f.ally)) {
    for (const o of Object.values(g.factions)) if (o.id !== fid) o.rel = Math.max(-100, o.rel - 25);
    say(g, 'You broke a pact. The other powers trust you less.', 'bad');
  }
  f.trade = false; f.ally = false;
  f.rel = Math.min(f.rel, byPlayer ? -70 : -40);
  say(g, byPlayer ? `You are now at war with the ${FACTION[fid].name}.` : `The ${FACTION[fid].name} declares war on you!`, 'bad');
}

function mkItem(g: Game, lvl: number): Item {
  const slot = pick(['weapon', 'armor', 'trinket'] as const);
  const pts = 2 + Math.floor(lvl / 2) + Math.floor(Math.random() * 3);
  const it: Item = { id: g.nextId++, name: `${pick(ITEM_PREFIX)} ${pick(ITEM_NOUN[slot])}`, slot, might: 0, command: 0, arcana: 0 };
  const main = slot === 'weapon' ? 'might' : slot === 'armor' ? 'command' : 'arcana';
  for (let i = 0; i < pts; i++) it[Math.random() < 0.6 ? main : pick(['might', 'command', 'arcana'] as const)]++;
  return it;
}

function giveXp(g: Game, h: Hero, xp: number) {
  h.xp += xp;
  while (h.xp >= h.level * 100) {
    h.xp -= h.level * 100;
    h.level++;
    h.points++;
    say(g, `${h.name} reaches level ${h.level}.`, 'good');
  }
}

function captureCity(g: Game, city: City, owner: string) {
  const old = city.owner;
  city.owner = owner;
  city.garrison = [];
  if (owner === 'player') {
    if (!city.grid) city.grid = seedGrid(city.id, false);
    else city.grid.forEach((b) => { if (b) b.pop *= 0.5; });
    city.tax = 1;
  }
  const f = g.factions[old];
  if (f && !Object.values(g.cities).some((c) => c.owner === old)) {
    f.alive = false;
    f.war = false;
    g.armies = g.armies.filter((a) => a.owner !== old);
    say(g, `The ${FACTION[old].name} is destroyed.`, 'good');
  }
  checkOver(g);
}

function checkOver(g: Game) {
  const owned = Object.values(g.cities).filter((c) => c.owner === 'player').length;
  if (owned === 0) g.over = 'lost';
  else if (owned >= WIN_CITIES || FACTIONS.every((f) => !g.factions[f.id].alive)) g.over = 'won';
}

function retreatTarget(g: Game, from: string, owner: string): string | null {
  return NEIGHBOURS[from].find((n) => g.cities[n].owner === owner) ?? Object.values(g.cities).find((c) => c.owner === owner && c.id !== from)?.id ?? null;
}

export interface BattleOutcome { attackerWon: boolean; heroFell: [boolean, boolean]; lost: [number, number] }

/** Apply the aftermath once regiment `men` values have been updated. */
export function concludeBattle(g: Game, o: BattleOutcome) {
  const p = g.pending;
  if (!p) return;
  finishFight(g, g.armies.find((a) => a.id === p.armyId)!, g.cities[p.cityId], o);
  g.pending = null;
}

function finishFight(g: Game, army: Army, city: City, o: BattleOutcome) {
  const defArmies = armiesAt(g, city.id, city.owner);
  const defOwner = city.owner;
  const playerAtt = army.owner === 'player', playerDef = defOwner === 'player';
  const cityName = CITY_DEF[city.id].name;
  const prune = (list: Regiment[]) => { for (let i = list.length - 1; i >= 0; i--) if (list[i].men < 3) list.splice(i, 1); };
  prune(army.regs);
  prune(city.garrison);
  defArmies.forEach((a) => prune(a.regs));
  if (o.heroFell[0]) army.hero.wounded = 8;
  if (o.heroFell[1]) { const h = defArmies.map((a) => a.hero).sort((a, b) => b.level - a.level)[0]; if (h) h.wounded = 8; }

  const lines: string[] = [];
  if (playerAtt || playerDef) {
    const mine = playerAtt ? 0 : 1;
    lines.push(`You lost ${o.lost[mine]} soldiers. The enemy lost ${o.lost[1 - mine]}.`);
    const won = playerAtt === o.attackerWon;
    const heroes = playerAtt ? [army.hero] : defArmies.map((a) => a.hero);
    heroes.forEach((h) => giveXp(g, h, Math.round(o.lost[1 - mine] / 6) + (won ? 40 : 10)));
    if (won) {
      mark(g, 'win');
      const gold = 80 + Math.round(o.lost[1 - mine] * 0.6);
      g.gold += gold;
      lines.push(`Plunder: ${gold} gold.`);
      if (Math.random() < 0.65) {
        const it = mkItem(g, heroes[0]?.level ?? 1);
        g.stash.push(it);
        lines.push(`Found: ${it.name}.`);
      }
    }
    if (o.heroFell[mine]) lines.push('Your hero was wounded and needs 8 days to recover.');
    g.report = { title: won ? (playerAtt ? `${cityName} is yours` : `${cityName} holds`) : playerAtt ? `Repelled at ${cityName}` : `${cityName} has fallen`, won, lines };
  }

  if (o.attackerWon) {
    for (const a of defArmies) {
      const to = a.owner === 'player' ? retreatTarget(g, city.id, a.owner) : null;
      if (to) { a.at = to; a.path = []; a.prog = 0; a.regs.forEach((r) => (r.men = Math.max(3, Math.round(r.men * 0.8)))); }
      else { g.armies.splice(g.armies.indexOf(a), 1); if (g.factions[a.owner]) g.factions[a.owner].respawn = g.day + 20; }
    }
    captureCity(g, city, army.owner);
    army.at = city.id;
    army.path = [];
    army.prog = 0;
    if (!playerAtt) {
      const f = FACTION[army.owner];
      city.garrison.push(mkReg(g, f.units[0]), mkReg(g, f.units[1]));
      if (!playerDef) say(g, `The ${f.name} takes ${cityName}.`, 'info');
    }
  } else {
    army.path = [];
    army.prog = 0;
    if (army.regs.length === 0 && !playerAtt) {
      g.armies.splice(g.armies.indexOf(army), 1);
      if (g.factions[army.owner]) g.factions[army.owner].respawn = g.day + 20;
    }
  }
}

function autoLoss(regs: Regiment[], frac: number): number {
  let lost = 0;
  for (const r of regs) {
    const n = Math.round(r.men * clamp(frac * rnd(0.8, 1.2), 0, 1));
    r.men -= n;
    lost += n;
  }
  return lost;
}

function autoFight(g: Game, army: Army, city: City): BattleOutcome {
  const d = defenders(g, city.id);
  const pa = armyPower(army) * rnd(0.85, 1.15);
  const pd = defencePower(g, city.id) * rnd(0.85, 1.15);
  const attackerWon = pa > pd;
  const ratio = attackerWon ? pd / Math.max(1, pa) : pa / Math.max(1, pd);
  const winLoss = clamp(0.5 * Math.pow(ratio, 1.3), 0.04, 0.6);
  const loseLoss = rnd(0.6, 0.9);
  const la = autoLoss(army.regs, attackerWon ? winLoss : loseLoss);
  const ld = autoLoss(d.regs, attackerWon ? loseLoss : winLoss);
  return { attackerWon, heroFell: [!attackerWon && Math.random() < 0.4, attackerWon && Math.random() < 0.4], lost: [la, ld] };
}

export function autoResolvePending(g: Game) {
  const p = g.pending;
  if (!p) return;
  const army = g.armies.find((a) => a.id === p.armyId)!;
  concludeBattle(g, autoFight(g, army, g.cities[p.cityId]));
}

export function retreatPending(g: Game) {
  const p = g.pending;
  if (!p || !p.playerAttacks) return;
  const army = g.armies.find((a) => a.id === p.armyId)!;
  army.path = [];
  army.prog = 0;
  g.pending = null;
}

function arrive(g: Game, army: Army): boolean {
  const dest = army.path[0];
  const city = g.cities[dest];
  if (city.owner === army.owner) {
    army.at = dest;
    army.path.shift();
    army.prog = 0;
    return true;
  }
  const d = defenders(g, dest);
  if (army.owner === 'player') {
    declareWar(g, city.owner, true);
    if (d.regs.length === 0) {
      captureCity(g, city, 'player');
      army.at = dest; army.path = []; army.prog = 0;
      say(g, `${CITY_DEF[dest].name} surrenders without a fight.`, 'good');
      return true;
    }
    g.pending = { armyId: army.id, cityId: dest, playerAttacks: true };
    return false;
  }
  if (city.owner === 'player') {
    if (d.regs.length === 0) {
      say(g, `${CITY_DEF[dest].name} was undefended and fell to the ${ownerName(army.owner)}.`, 'bad');
      finishFight(g, army, city, { attackerWon: true, heroFell: [false, false], lost: [0, 0] });
      return true;
    }
    g.pending = { armyId: army.id, cityId: dest, playerAttacks: false };
    return false;
  }
  finishFight(g, army, city, autoFight(g, army, city));
  return true;
}

// ---------- time ----------

const MARCH_SPEED = 65; // map units per day

function edgeLen(a: string, b: string): number {
  const A = CITY_DEF[a], B = CITY_DEF[b];
  return Math.hypot(A.x - B.x, A.y - B.y);
}

export function armyPos(a: Army): { x: number; y: number } {
  const A = CITY_DEF[a.at];
  if (!a.path.length) return { x: A.x, y: A.y };
  const B = CITY_DEF[a.path[0]];
  return { x: A.x + (B.x - A.x) * a.prog, y: A.y + (B.y - A.y) * a.prog };
}

export function upkeepArmies(g: Game): number {
  let n = 0;
  for (const a of g.armies) if (a.owner === 'player') for (const r of a.regs) n += UNIT[r.unit].upkeep * (r.men / UNIT[r.unit].men);
  for (const c of Object.values(g.cities)) if (c.owner === 'player') for (const r of c.garrison) n += UNIT[r.unit].upkeep * 0.5 * (r.men / UNIT[r.unit].men);
  return n;
}

export function income(g: Game): { gold: number; food: number; ore: number; pop: number } {
  let gold = tradeIncome(g) - upkeepArmies(g), food = 0, ore = 0, pop = 0;
  for (const c of Object.values(g.cities)) {
    if (c.owner !== 'player') continue;
    const s = cityStats(g, c);
    gold += s.net; food += s.food - s.eat; ore += s.ore; pop += s.pop;
  }
  return { gold, food, ore, pop };
}

function dayTick(g: Game) {
  g.day++;
  const inc = income(g);
  g.gold += inc.gold;
  g.food += inc.food;
  g.ore += inc.ore;
  if (g.food <= 0) {
    g.food = 0;
    if (!g.hungry) say(g, 'Your people are starving. Build farms.', 'bad');
    g.hungry = true;
  } else g.hungry = false;
  if (g.gold < 0) {
    g.gold = 0;
    if (g.day % 5 === 0) say(g, 'No gold for wages. Soldiers are deserting.', 'bad');
    for (const a of g.armies) if (a.owner === 'player') a.regs.forEach((r) => (r.men = Math.max(5, Math.floor(r.men * 0.96))));
  }
  for (const c of Object.values(g.cities)) if (c.owner === 'player') growCity(g, c);
  for (const a of g.armies) if (a.hero.wounded > 0) a.hero.wounded--;

  // rivals
  for (const fd of FACTIONS) {
    const f = g.factions[fd.id];
    if (!f.alive) continue;
    const cities = Object.values(g.cities).filter((c) => c.owner === f.id);
    f.gold += 7 + 5 * cities.length + g.day * 0.04;
    let army = g.armies.find((a) => a.owner === f.id);
    if (!army && g.day >= f.respawn) {
      const home = cities[0];
      army = { id: g.nextId++, owner: f.id, hero: mkHero(g, fd.heroClass, fd.heroName, 2 + Math.floor(g.day / 60)), regs: [], at: home.id, path: [], prog: 0 };
      g.armies.push(army);
    }
    if (army && g.day % 4 === 0 && army.regs.length < 12) {
      const unit = UNIT[pick(fd.units)];
      if (f.gold >= unit.cost * 1.3) {
        f.gold -= unit.cost * 1.3;
        army.regs.push(mkReg(g, unit.id, Math.min(2, Math.floor(g.day / 100))));
      }
    }
    if (g.day % 10 === 0 && g.day >= 100 && !f.war && g.day > f.truceUntil) {
      const borders = cities.some((c) => NEIGHBOURS[c.id].some((n) => g.cities[n].owner === 'player'));
      // a dominant player makes the others close ranks
      const fear = Object.values(g.cities).filter((c) => c.owner === 'player').length >= 5 ? 2 : 1;
      const p = f.ally ? 0 : 0.15 * fear * clamp(1 - f.rel / 50, 0.1, 2.2) * (f.trade ? 0.4 : 1);
      if (borders && Math.random() < p) declareWar(g, f.id, false);
    }
    f.rel = clamp(f.rel + (f.war ? -0.4 : f.trade ? 0.15 : f.rel < 0 ? 0.08 : -0.03), -100, 100);
    if (army && g.day % 5 === 0 && g.day >= f.rest && !army.path.length && army.regs.length >= 5) {
      const mine = armyPower(army);
      const options = NEIGHBOURS[army.at]
        .filter((n) => {
          const o = g.cities[n].owner;
          if (o === f.id) return false;
          if (o === 'player') return f.war;
          if (o === 'neutral') return true;
          if (f.ally && g.factions[o]?.war) return true;
          return Math.random() < 0.25;
        })
        .map((n) => ({ n, d: defencePower(g, n) }))
        .filter((x) => mine > x.d * 1.5)
        .sort((a, b) => a.d - b.d);
      if (options.length) {
        army.path = [options[0].n];
        army.prog = 0;
        f.rest = g.day + 30;
        if (g.cities[options[0].n].owner === 'player') say(g, `A ${fd.name} army marches on ${CITY_DEF[options[0].n].name}!`, 'bad');
      }
    }
  }
  // garrisons of rivals and independents slowly recover
  if (g.day % 8 === 0) {
    for (const c of Object.values(g.cities)) {
      if (c.owner === 'player') continue;
      const cap = c.owner === 'neutral' ? 4 + Math.floor(g.day / 120) : 5 + Math.floor(g.day / 80);
      const weak = c.garrison.find((r) => r.men < UNIT[r.unit].men);
      if (weak) weak.men = UNIT[weak.unit].men;
      else if (c.garrison.length < Math.min(MAX_REGS, cap)) {
        const pool = c.owner === 'neutral' ? neutralUnits(c.id) : FACTION[c.owner].units;
        c.garrison.push(mkReg(g, pick(pool)));
      }
    }
  }
  if (g.day % 3 === 0) saveGame(g);
}

export const DAY_SECONDS = 4;

/** Advance the campaign by real seconds. */
export function advance(g: Game, dt: number) {
  if (g.pending || g.report || g.over || g.speed === 0) return;
  const days = (dt * g.speed) / DAY_SECONDS;
  for (const a of [...g.armies]) {
    if (!a.path.length || !g.armies.includes(a)) continue;
    a.prog += (days * MARCH_SPEED) / edgeLen(a.at, a.path[0]);
    if (a.prog >= 1) {
      a.prog = 1;
      if (!arrive(g, a)) return;
    }
  }
  g.frac += days;
  while (g.frac >= 1) {
    g.frac -= 1;
    dayTick(g);
  }
}
