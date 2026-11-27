// Game state and rules: one city on a fine grid, resource chains, ages and research,
// savage raids on a timer, rival nations, tributary cities and mission goals.
import {
  ARMY_CAP, BUILDING, BUILDINGS, CITIES, CITY_DEF, FACTION, FACTIONS, GATE, GRID_H, GRID_W, HERO_CLASSES, HERO_NAMES, ITEM_NOUN, ITEM_PREFIX,
  LAIRS, MAX_REGS, MISSION, NEIGHBOURS, RACES, RACE_IDS, RAID_UNITS, RES, SUPPLY_POP, TECH, TIER_COST, TIER_TECH, UNIT, UNITS, ownerName,
  type Cost, type HeroClass, type Objective, type RaceId, type Res,
} from './data';

export interface Regiment { id: number; unit: string; men: number; xp: number; wt: number; at: number }
export interface Item { id: number; name: string; slot: 'weapon' | 'armor' | 'trinket'; might: number; command: number; arcana: number }
export interface Hero { id: number; name: string; cls: HeroClass; level: number; xp: number; might: number; command: number; arcana: number; points: number; wounded: number; items: Item[] }
export interface Army { id: number; owner: string; hero: Hero; regs: Regiment[]; at: string; path: string[]; prog: number }
export interface Bld { id: number; def: string; x: number; y: number; w: number; h: number; pop: number }
/** `occ`: 0 empty, -1 road, otherwise a building id. */
export interface Town { occ: number[]; bl: Bld[] }
export interface City { id: string; owner: string; garrison: Regiment[] }
export interface FactionState { id: string; gold: number; war: boolean; truceUntil: number; alive: boolean; respawn: number; rest: number; rel: number; trade: boolean; ally: boolean; asked: number; passive: boolean }
export interface Lair { id: string; alive: boolean; guards: Regiment[] }
export interface Pending { armyId: number; cityId: string; playerAttacks: boolean; lair?: string; raid?: boolean }
export interface Report { title: string; won: boolean; lines: string[] }
export interface LogEntry { id: number; day: number; text: string; tone: 'good' | 'bad' | 'info' }

export interface Game {
  v: number; mission: string; slot: number;
  /** Seconds of game time; `day` is the strategic tick (4 s). */
  t: number; day: number; frac: number; speed: number;
  res: Record<Res, number>; hungry: boolean; tax: number;
  race: RaceId; home: string; age: number; tech: Record<string, number>; research: { id: string; left: number; total: number } | null;
  town: Town; cities: Record<string, City>; armies: Army[]; factions: Record<string, FactionState>;
  lairs: Record<string, Lair>; raid: { next: number; wave: number; won: number; from: string };
  stash: Item[]; log: LogEntry[]; pending: Pending | null; report: Report | null;
  nextId: number; over: null | 'won' | 'lost'; tut: number; done: Record<string, number>;
}

const SAVE_KEY = 'citadels-legions-slot-';
const PROGRESS_KEY = 'citadels-legions-progress';
const SAVE_V = 3;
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
export function mkHero(g: Game, cls: HeroClass, name?: string, level = 1): Hero {
  const b = HERO_CLASSES[cls].base, e = Math.floor((level - 1) * 0.5);
  return { id: g.nextId++, name: name ?? pick(HERO_NAMES), cls, level, xp: 0, might: b.might + e, command: b.command + e, arcana: b.arcana + e, points: 0, wounded: 0, items: [] };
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
export function armiesAt(g: Game, cityId: string, owner?: string): Army[] {
  return g.armies.filter((a) => a.at === cityId && a.path.length === 0 && (owner === undefined || a.owner === owner));
}

// ---------- the town grid ----------

const tx = (i: number) => i % GRID_W, ty = (i: number) => Math.floor(i / GRID_W);
export function bldOf(t: Town, id: number): Bld | undefined { return t.bl.find((b) => b.id === id); }
export function countOf(t: Town, def: string): number { return t.bl.reduce((n, b) => n + (b.def === def ? 1 : 0), 0); }

/** Road tiles reachable from the gate, and which buildings touch them. */
export function links(t: Town): { net: boolean[]; ok: Set<number> } {
  const net = new Array<boolean>(t.occ.length).fill(false);
  const ok = new Set<number>();
  if (t.occ[GATE] !== -1) return { net, ok };
  const q = [GATE];
  net[GATE] = true;
  while (q.length) {
    const i = q.pop()!, x = tx(i);
    for (const n of [x > 0 ? i - 1 : -1, x < GRID_W - 1 ? i + 1 : -1, i - GRID_W, i + GRID_W]) {
      if (n < 0 || n >= t.occ.length) continue;
      if (t.occ[n] === -1) { if (!net[n]) { net[n] = true; q.push(n); } }
      else if (t.occ[n] > 0) ok.add(t.occ[n]);
    }
  }
  return { net, ok };
}

export function placeBlock(g: Game, defId: string, x: number, y: number, w: number, h: number): string | null {
  const d = BUILDING[defId], t = g.town;
  if (d.age > g.age) return `Needs the ${['', '', 'Township', 'Kingdom', 'Empire'][d.age]} age`;
  if (d.max && countOf(t, defId) >= d.max) return d.max === 1 ? 'Already built' : `At most ${d.max}`;
  if (x < 0 || y < 0 || x + w > GRID_W || y + h > GRID_H) return 'Outside the city';
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (t.occ[j * GRID_W + i] !== 0) return 'Something is in the way';
  const short = canPay(g, d.cost);
  if (short) return `Not enough ${short}`;
  return null;
}
export function place(g: Game, defId: string, x: number, y: number, w: number, h: number): boolean {
  if (placeBlock(g, defId, x, y, w, h)) return false;
  const d = BUILDING[defId], t = g.town;
  pay(g, d.cost);
  if (defId === 'road') { t.occ[y * GRID_W + x] = -1; return true; }
  const b: Bld = { id: g.nextId++, def: defId, x, y, w, h, pop: 0 };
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
  for (const r of RES) g.res[r] += Math.floor((BUILDING[b.def].cost[r] ?? 0) * 0.5);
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
  const home = BUILDINGS.find((b) => b.house?.race === g.race)!;
  put(home.id, cx - 9, cy + 3, home.house!.cap * 0.8);
  put(home.id, cx - 5, cy + 3, home.house!.cap * 0.8);
  put(home.id, cx + 2, cy + 3, home.house!.cap * 0.8);
  return t;
}

// ---------- economy ----------

export interface RaceStat { pop: number; cap: number; appeal: number; wish: string }
export interface Stats {
  races: Record<RaceId, RaceStat>; pop: number; cap: number;
  jobs: number; workers: number; eff: number; unlinked: number;
  /** Net change per minute. Processed goods assume their inputs are in stock. */
  net: Record<Res, number>; tax: number; upkeep: number; eat: number;
  farms: number; milled: number; baked: number;
}
const TAX_MULT = [0.6, 1, 1.5];
const TAX_APPEAL = [0.15, 0, -0.2];
export const TAX_NAMES = ['Low', 'Fair', 'High'];
const centre = (b: Bld) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

export function houseCap(g: Game, b: Bld): number {
  return Math.round(BUILDING[b.def].house!.cap * (1 + (has(g, 'timber') ? 0.5 : 0) + (has(g, 'stonehomes') ? 0.5 : 0)));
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
  let a = 0.42 + (race === g.race ? 0.18 : 0) + TAX_APPEAL[g.tax] + (g.hungry ? -0.3 : 0);
  for (const k in best) a += best[k];
  return { appeal: clamp(a * (race === g.race ? Math.max(1, CITY_DEF[g.home].bias[race]) : CITY_DEF[g.home].bias[race]), 0, 1), near };
}

export function playerRegs(g: Game): Regiment[] {
  return [...g.cities[g.home].garrison, ...g.armies.filter((a) => a.owner === 'player').flatMap((a) => a.regs)];
}
export function armyCap(g: Game): number {
  return ARMY_CAP[g.age] + (has(g, 'levy') ? 2 : 0) + (has(g, 'strategy') ? 2 : 0) + (countOf(g.town, 'citadel') ? 2 : 0);
}
export function tradeIncome(g: Game): number {
  let n = 0;
  for (const f of Object.values(g.factions)) if (f.trade && f.alive) n += 10 + 4 * Object.values(g.cities).filter((c) => c.owner === f.id).length;
  return n;
}

export function stats(g: Game): Stats {
  const races = {} as Record<RaceId, RaceStat>;
  for (const r of RACE_IDS) races[r] = { pop: 0, cap: 0, appeal: 0, wish: '' };
  const net = {} as Record<Res, number>;
  for (const r of RES) net[r] = 0;
  const s: Stats = { races, pop: 0, cap: 0, jobs: 0, workers: 0, eff: 1, unlinked: 0, net, tax: 0, upkeep: 0, eat: 0, farms: 0, milled: 0, baked: 0 };
  const { ok } = links(g.town);
  const missing: Record<RaceId, Record<string, number>> = { human: {}, elf: {}, dwarf: {}, orc: {}, goblin: {} };
  const cut: Record<RaceId, boolean> = { human: false, elf: false, dwarf: false, orc: false, goblin: false };
  const n: Record<string, number> = {};
  for (const b of g.town.bl) {
    const d = BUILDING[b.def];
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
  }
  for (const r of RACE_IDS) {
    const rs = races[r];
    if (rs.cap > 0) {
      rs.appeal /= rs.cap;
      const m = Object.entries(missing[r]).sort((a, b) => b[1] - a[1])[0];
      rs.wish = cut[r] ? 'Some homes have no road' : rs.appeal > 0.95 ? 'Content' : m ? `Wants a ${BUILDING[m[0]].name} nearby` : g.hungry ? 'Hungry' : g.tax === 2 ? 'Taxes too high' : 'Settling in';
    } else rs.wish = 'No homes';
    s.pop += rs.pop; s.cap += rs.cap;
    s.tax += rs.pop * RACES[r].tax * 0.15 * TAX_MULT[g.tax];
    s.eat += rs.pop * RACES[r].food * 0.065;
  }
  const share = (r: RaceId) => (s.pop > 0 ? races[r].pop / s.pop : 0);
  s.workers = s.pop * 0.6 * (has(g, 'barrows') ? 1.15 : 1);
  s.eff = s.jobs > 0 ? Math.min(1, s.workers / s.jobs) : 1;
  const e = s.eff;
  const out = (def: string, res: Res) => (n[def] ?? 0) * (BUILDING[def].out?.[res] ?? 0) * e;
  const earth = 1 + 0.3 * share('dwarf'), green = 1 + 0.25 * share('human'), coin = 1 + 0.4 * share('goblin');

  s.farms = n.farm ?? 0;
  s.milled = Math.min(s.farms, 3 * (n.mill ?? 0));
  s.baked = Math.min(s.milled, 3 * (n.bakery ?? 0));
  const farmFood = 9 * e * (s.farms + s.milled + s.baked) * (has(g, 'plough') ? 1.25 : 1);
  net.food = (farmFood + out('hunter', 'food')) * green;
  net.wood = out('lumber', 'wood') * (has(g, 'axes') ? 1.25 : 1);
  net.stone = out('quarry', 'stone') * (has(g, 'masonry') ? 1.25 : 1) * earth;
  const oreIn = out('mine', 'ore') * (has(g, 'shafts') ? 1.25 : 1) * earth;
  const smelt = (n.smelter ?? 0) * 12 * e * (has(g, 'bellows') ? 1.25 : 1);
  const forge = (n.forge ?? 0) * 8 * e;
  net.ore = oreIn - smelt;
  net.iron = smelt * earth - forge;
  net.arms = forge;
  net.lore = (out('library', 'lore') + out('magetower', 'lore') + out('academy', 'lore')) * (has(g, 'scribes') ? 1.25 : 1) * (1 + 0.5 * share('elf'));
  s.tax *= (1 + 0.1 * Math.min(3, n.market ?? 0)) * (has(g, 'coinage') ? 1.2 : 1);
  const trade = (out('market', 'gold') + out('bank', 'gold') + tradeIncome(g)) * coin;
  const regs = playerRegs(g);
  const thrift = 1 - 0.25 * share('orc');
  s.upkeep = regs.reduce((a, r) => a + UNIT[r.unit].upkeep * (r.men / UNIT[r.unit].men), 0) * thrift;
  net.gold = s.tax + trade + out('townhall', 'gold') + out('tavern', 'gold') + out('arena', 'gold') - s.upkeep;
  s.eat += regs.length * 2 * thrift;
  net.food -= s.eat;
  // tribute from cities you hold
  for (const c of Object.values(g.cities)) {
    if (c.owner !== 'player' || c.id === g.home) continue;
    const tr = CITY_DEF[c.id].tribute;
    for (const r of RES) net[r] += tr[r] ?? 0;
  }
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
    if (!BUILDING[b.def].house) continue;
    const target = houseCap(g, b) * houseAppeal(g, b, ok).appeal;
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

export function researchBlock(g: Game, id: string): string | null {
  const t = TECH[id];
  if (has(g, id)) return 'Done';
  if (g.research) return g.research.id === id ? 'Researching' : 'Something else is being researched';
  if (t.age > g.age) return `Needs the ${['', '', 'Township', 'Kingdom', 'Empire'][t.age]} age`;
  if (t.needs && !has(g, t.needs)) return `Needs ${TECH[t.needs].name}`;
  const { ok } = links(g.town);
  if (!g.town.bl.some((b) => b.def === t.at && ok.has(b.id))) return `Needs a ${BUILDING[t.at].name}`;
  if (id.startsWith('age')) { const need = [0, 0, 60, 140, 250][t.age + 1]; if (racePop(g, null) < need) return `Needs ${need} people`; }
  const short = canPay(g, t.cost);
  return short ? `Not enough ${short}` : null;
}
export function startResearch(g: Game, id: string): string | null {
  const e = researchBlock(g, id);
  if (e) return e;
  pay(g, TECH[id].cost);
  g.research = { id, left: TECH[id].secs, total: TECH[id].secs };
  return null;
}
function researchTick(g: Game, secs: number) {
  const r = g.research;
  if (!r) return;
  const pop = racePop(g, null);
  r.left -= secs * (countOf(g.town, 'academy') ? 1.25 : 1) * (1 + 0.3 * (pop ? racePop(g, 'elf') / pop : 0));
  if (r.left > 0) return;
  g.tech[r.id] = 1;
  g.research = null;
  if (r.id.startsWith('age')) { g.age = Number(r.id[3]); say(g, `Your city is now a ${['', '', 'Township', 'Kingdom', 'Empire'][g.age]}. New buildings are open.`, 'good'); }
  else say(g, `${TECH[r.id].name} researched.`, 'good');
  mark(g, 'research');
}

// ---------- armies ----------

function unitCost(g: Game, unitId: string): Cost {
  const c = UNIT[unitId].cost, pop = racePop(g, null);
  const k = 1 - 0.25 * (pop ? racePop(g, 'orc') / pop : 0);
  const o: Cost = {};
  for (const r of RES) if (c[r]) o[r] = Math.round(c[r]! * k);
  return o;
}
export const recruitCost = unitCost;

export function canRecruit(g: Game, unitId: string, target: Regiment[]): string | null {
  const d = UNIT[unitId];
  const { ok } = links(g.town);
  if (d.age > g.age) return `Needs the ${['', '', 'Township', 'Kingdom', 'Empire'][d.age]} age`;
  if (d.needs && !g.town.bl.some((b) => b.def === d.needs && ok.has(b.id))) return `Needs ${BUILDING[d.needs]?.name ?? d.needs}`;
  if (d.tech && !has(g, d.tech)) return `Needs ${TECH[d.tech].name}`;
  if (target.length >= MAX_REGS) return 'This army is full';
  const all = playerRegs(g);
  if (all.length >= armyCap(g)) return `Regiment limit reached (${armyCap(g)})`;
  if (d.needs) {
    const mine = all.filter((r) => UNIT[r.unit].needs && UNIT[r.unit].race === d.race).length;
    const pop = racePop(g, d.race);
    if ((mine + 1) * SUPPLY_POP > pop + g.done[`start_${d.race}`] * SUPPLY_POP) return `Needs ${(mine + 1) * SUPPLY_POP} ${RACES[d.race].plural.toLowerCase()} in the city (${pop} now)`;
  }
  const short = canPay(g, unitCost(g, unitId));
  return short ? `Not enough ${short}` : null;
}
export function recruit(g: Game, unitId: string, target: Regiment[]): boolean {
  if (canRecruit(g, unitId, target)) return false;
  pay(g, unitCost(g, unitId));
  target.push(mkReg(g, unitId));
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
  pay(g, c);
  r.men = UNIT[r.unit].men;
  return null;
}
export function equipBlock(g: Game, r: Regiment, which: 'wt' | 'at'): string | null {
  const t = r[which] + 1;
  if (t > 2) return 'Best tier';
  if (!has(g, TIER_TECH[t])) return `Research ${TECH[TIER_TECH[t]].name}`;
  const short = canPay(g, TIER_COST[t]);
  return short ? `Not enough ${short}` : null;
}
export function equip(g: Game, r: Regiment, which: 'wt' | 'at'): boolean {
  if (equipBlock(g, r, which)) return false;
  pay(g, TIER_COST[r[which] + 1]);
  r[which]++;
  mark(g, 'equip');
  return true;
}
export function disband(list: Regiment[], r: Regiment) { const i = list.indexOf(r); if (i >= 0) list.splice(i, 1); }
export function transfer(from: Regiment[], to: Regiment[], r: Regiment): boolean {
  const i = from.indexOf(r);
  if (i < 0 || to.length >= MAX_REGS) return false;
  from.splice(i, 1);
  to.push(r);
  return true;
}
export const HERO_COST = 250;
export function hireHero(g: Game, cls: HeroClass): string | null {
  const { ok } = links(g.town);
  if (!g.town.bl.some((b) => b.def === 'tavern' && ok.has(b.id))) return 'Needs a Tavern';
  const cost = HERO_COST * g.armies.filter((a) => a.owner === 'player').length;
  if (g.res.gold < cost) return 'Not enough gold';
  g.res.gold -= cost;
  const hero = mkHero(g, cls);
  g.armies.push({ id: g.nextId++, owner: 'player', hero, regs: [], at: g.home, path: [], prog: 0 });
  say(g, `${hero.name} the ${HERO_CLASSES[cls].name} joins you.`, 'good');
  return null;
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

export function moveTargets(g: Game, army: Army): string[] {
  if (army.path.length) return [];
  const out = new Set<string>(NEIGHBOURS[army.at]);
  const seen = new Set([army.at]), q = [army.at];
  while (q.length) {
    const c = q.shift()!;
    for (const n of NEIGHBOURS[c]) { if (seen.has(n) || g.cities[n].owner !== army.owner) continue; seen.add(n); out.add(n); q.push(n); }
  }
  return [...out];
}
export function orderMove(g: Game, army: Army, dest: string): boolean {
  if (army.path.length || dest === army.at) return false;
  const prev: Record<string, string> = {}, seen = new Set([army.at]), q = [army.at];
  while (q.length) {
    const c = q.shift()!;
    if (c === dest) break;
    for (const n of NEIGHBOURS[c]) {
      if (seen.has(n) || (n !== dest && g.cities[n].owner !== army.owner)) continue;
      seen.add(n); prev[n] = c; q.push(n);
    }
  }
  if (!seen.has(dest)) return false;
  const path: string[] = [];
  for (let c = dest; c !== army.at; c = prev[c]) path.unshift(c);
  army.path = path; army.prog = 0;
  mark(g, 'march');
  return true;
}

// ---------- defence ----------

export function cityHasWalls(g: Game, city: City): boolean {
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
  const heroes = arms.map((a) => a.hero).filter((h) => h.wounded <= 0).sort((a, b) => b.level - a.level);
  return { regs, hero: heroes[0] ?? null };
}
export function defencePower(g: Game, cityId: string): number {
  const d = defenders(g, cityId);
  return regsPower(d.regs) * (cityHasWalls(g, g.cities[cityId]) ? 1.3 : 1) * (d.hero ? 1.15 : 1);
}
/** Bonuses your research gives every regiment in battle. */
export function battleBuffs(g: Game): { lead: number; inf: number; missile: number; cavAr: number; hp: number; magic: number; siege: number } {
  return { lead: has(g, 'sermons') ? 10 : 0, inf: has(g, 'drill') ? 4 : 0, missile: has(g, 'fletching') ? 1.2 : 1, cavAr: has(g, 'barding') ? 20 : 0, hp: has(g, 'guard') ? 1.15 : 1, magic: has(g, 'sorcery') ? 1.33 : 1, siege: has(g, 'siege') ? 2 : 1 };
}

// ---------- new game / saves / progress ----------

export function newGame(missionId: string, home: string, race: RaceId, heroCls: HeroClass, slot = 1): Game {
  const m = MISSION[missionId];
  const g: Game = {
    v: SAVE_V, mission: missionId, slot, t: 0, day: 1, frac: 0, speed: 1,
    res: { gold: 150, food: 280, wood: 400, stone: 80, ore: 0, iron: 0, arms: 0, lore: 0 }, hungry: false, tax: 1,
    race, home, age: 1, tech: {}, research: null, town: { occ: [], bl: [] }, cities: {}, armies: [], factions: {}, lairs: {},
    raid: { next: m.raidFirst || Infinity, wave: 0, won: 0, from: '' },
    stash: [], log: [], pending: null, report: null, nextId: 1, over: null, tut: m.guided ? 0 : -2, done: {},
  };
  for (const r of RACE_IDS) g.done[`start_${r}`] = 0;
  g.town = seedTown(g);
  for (const f of FACTIONS) g.factions[f.id] = { id: f.id, gold: 80, war: false, truceUntil: 0, alive: true, respawn: 0, rest: 110 + Math.floor(Math.random() * 40), rel: Math.floor(Math.random() * 20) - 10, trade: false, ally: false, asked: 0, passive: !m.rivals.includes(f.id) };
  for (const c of CITIES) {
    const owner = c.id === home ? 'player' : c.owner === 'start' ? 'neutral' : c.owner;
    const city: City = { id: c.id, owner, garrison: [] };
    g.cities[c.id] = city;
    if (owner === 'player') {
      const basic = { human: 'footmen', elf: 'bladedancers', dwarf: 'footmen', orc: 'brutes', goblin: 'rabble' }[race];
      g.armies.push({ id: g.nextId++, owner: 'player', hero: mkHero(g, heroCls), regs: [mkReg(g, basic), mkReg(g, basic)], at: c.id, path: [], prog: 0 });
      g.done[`start_${UNIT[basic].race}`] = 2; // the founding companies need no homes
      city.garrison.push(mkReg(g, 'militia'));
    } else if (owner === 'neutral') {
      const pool = neutralUnits(c.id);
      for (let i = 0; i < 3 + Math.floor(Math.random() * 2); i++) city.garrison.push(mkReg(g, pool[i % pool.length]));
    } else {
      const f = FACTION[owner];
      for (let i = 0; i < 4; i++) city.garrison.push(mkReg(g, f.units[i % f.units.length]));
      g.armies.push({ id: g.nextId++, owner, hero: mkHero(g, f.heroClass, f.heroName, 2), regs: [0, 1, 2].map((i) => mkReg(g, f.units[i % f.units.length])), at: c.id, path: [], prog: 0 });
    }
  }
  const H = CITY_DEF[home];
  const near = [...LAIRS].sort((a, b) => Math.hypot(a.x - H.x, a.y - H.y) - Math.hypot(b.x - H.x, b.y - H.y)).slice(0, m.lairs);
  for (const l of near) g.lairs[l.id] = { id: l.id, alive: true, guards: [mkReg(g, 'rabble'), mkReg(g, 'slingers'), mkReg(g, 'brutes')] };
  g.raid.from = near[0]?.id ?? '';
  say(g, `${m.name}: your rule of ${H.name} begins.`, 'good');
  return g;
}
function neutralUnits(cityId: string): string[] {
  const b = CITY_DEF[cityId].bias;
  const top = [...RACE_IDS].sort((x, y) => b[y] - b[x]).slice(0, 2);
  return ['militia', ...UNITS.filter((x) => top.includes(x.race) && x.age <= 2 && !x.big && x.needs !== 'never' && x.id !== 'militia').map((x) => x.id)];
}

export function saveGame(g: Game) { try { localStorage.setItem(SAVE_KEY + g.slot, JSON.stringify(g)); } catch { /* storage may be unavailable */ } }
export function loadGame(slot: number): Game | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY + slot);
    if (!raw) return null;
    const g = JSON.parse(raw) as Game;
    if (g.v !== SAVE_V) return null;
    if (g.raid.next === null) g.raid.next = Infinity; // JSON cannot store Infinity
    return g;
  } catch { return null; }
}
export function clearSave(slot: number) { try { localStorage.removeItem(SAVE_KEY + slot); } catch { /* ignore */ } }
/** Best finishing time in minutes for each mission won. */
export function progress(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? '{}') as Record<string, number>; } catch { return {}; }
}
function recordWin(g: Game) {
  const p = progress(), mins = g.t / 60;
  if (!p[g.mission] || mins < p[g.mission]) p[g.mission] = Math.round(mins * 10) / 10;
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)); } catch { /* ignore */ }
}

// ---------- mission goals ----------

export function goalState(g: Game, o: Objective): { text: string; done: boolean } {
  const mine = Object.values(g.cities).filter((c) => c.owner === 'player').length;
  const lairsLeft = Object.values(g.lairs).filter((l) => l.alive).length;
  switch (o.k) {
    case 'age': return { text: `Reach the ${['', '', 'Township', 'Kingdom', 'Empire'][o.n]} age`, done: g.age >= o.n };
    case 'pop': { const p = racePop(g, null); return { text: `${Math.min(p, o.n)} / ${o.n} people`, done: p >= o.n }; }
    case 'raids': return { text: `Beat off ${Math.min(g.raid.won, o.n)} / ${o.n} raids`, done: g.raid.won >= o.n };
    case 'lairs': return { text: `Destroy the raider lairs (${lairsLeft} left)`, done: lairsLeft === 0 };
    case 'cities': return { text: `Hold ${Math.min(mine, o.n)} / ${o.n} cities`, done: mine >= o.n };
    case 'defeat': return { text: `Destroy the ${FACTION[o.f].name}`, done: !g.factions[o.f].alive };
    case 'build': return { text: `Build the ${BUILDING[o.def].name}`, done: countOf(g.town, o.def) > 0 };
    case 'stock': return { text: `${Math.min(Math.floor(g.res[o.res]), o.n)} / ${o.n} ${o.res} in store`, done: g.res[o.res] >= o.n };
    case 'pacts': { const n = Object.values(g.factions).filter((f) => f.trade).length; return { text: `${Math.min(n, o.n)} / ${o.n} trade pacts`, done: n >= o.n }; }
    case 'regs': { const n = playerRegs(g).length; return { text: `${Math.min(n, o.n)} / ${o.n} regiments`, done: n >= o.n }; }
  }
}
function checkOver(g: Game) {
  if (g.over) return;
  if (g.cities[g.home].owner !== 'player') { g.over = 'lost'; return; }
  if (MISSION[g.mission].goals.every((o) => goalState(g, o).done)) { g.over = 'won'; recordWin(g); }
}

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
  if (g.hungry || s.net.food < 0) return { title: 'Grow more food', hint: s.farms > s.milled && g.age >= 2 ? 'A Windmill doubles your farms.' : 'Build farms beside a road.' };
  if (s.unlinked) return { title: 'Buildings without a road', hint: 'Red buildings touch no road and do nothing.' };
  if (s.eff < 0.9) return { title: 'Not enough workers', hint: `${Math.round(s.workers)} workers for ${s.jobs} jobs. Build homes.` };
  if (s.net.gold < 0) return { title: 'You are losing gold', hint: 'Raise taxes, build a market, or disband a regiment.' };
  if (s.net.wood < 12) return { title: 'Wood is short', hint: 'Build another Lumber Camp.' };
  if (!g.research && g.age < 4 && !researchBlock(g, `age${g.age + 1}`)) return { title: 'Ready for the next age', hint: 'Tap the Town Hall and advance.' };
  if (s.pop > s.cap * 0.9) return { title: 'Homes are full', hint: 'Build more homes to grow.' };
  if (g.stash.length) return { title: 'Unused treasure', hint: 'Equip looted items on a hero in the Army tab.' };
  if (!g.research) return { title: 'Nothing is being researched', hint: 'Tap a building to see what it can teach.' };
  const next = MISSION[g.mission].goals.map((o) => goalState(g, o)).find((x) => !x.done);
  return { title: 'Mission', hint: next?.text ?? 'All goals met.' };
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
    const gold = 80 + 40 * Object.values(g.cities).filter((c) => c.owner === fid).length;
    g.res.gold += gold;
    f.rel = Math.max(-100, f.rel - 25);
    say(g, `The ${FACTION[fid].name} pays ${gold} gold in tribute.`, 'good');
    return null;
  }
  f.rel = Math.max(-100, f.rel - 10);
  return 'They laugh. Your armies do not frighten them.';
}
export function declareWarOn(g: Game, fid: string) { declareWar(g, fid, true); }
export function peaceCost(g: Game, fid: string): number { return 150 + Object.values(g.cities).filter((c) => c.owner === fid).length * 80 + Math.floor(g.t / 20); }
export function suePeace(g: Game, fid: string): string | null {
  const f = g.factions[fid], cost = peaceCost(g, fid);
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
  city.garrison = owner === 'player' ? [mkReg(g, 'militia'), mkReg(g, 'militia')] : [];
  if (owner === 'player') say(g, `${CITY_DEF[city.id].name} now sends you ${costText(CITY_DEF[city.id].tribute)} a minute.`, 'good');
  const f = g.factions[old];
  if (f && !Object.values(g.cities).some((c) => c.owner === old)) {
    f.alive = false; f.war = false; f.trade = false; f.ally = false;
    g.armies = g.armies.filter((a) => a.owner !== old);
    say(g, `The ${FACTION[old].name} is destroyed.`, 'good');
  }
}
function retreatTarget(g: Game, from: string, owner: string): string | null {
  return NEIGHBOURS[from].find((n) => g.cities[n].owner === owner) ?? Object.values(g.cities).find((c) => c.owner === owner && c.id !== from)?.id ?? null;
}
const prune = (list: Regiment[]) => { for (let i = list.length - 1; i >= 0; i--) if (list[i].men < 3) list.splice(i, 1); };

export interface BattleOutcome { attackerWon: boolean; heroFell: [boolean, boolean]; lost: [number, number] }

function spoils(g: Game, heroes: Hero[], enemyLost: number, won: boolean, lines: string[]) {
  heroes.forEach((h) => giveXp(g, h, Math.round(enemyLost / 3) + (won ? 40 : 10)));
  if (!won) return;
  mark(g, 'win');
  const gold = 40 + Math.round(enemyLost * 0.7);
  g.res.gold += gold;
  lines.push(`Plunder: ${gold} gold.`);
  if (Math.random() < 0.6) { const it = mkItem(g, heroes[0]?.level ?? 1); g.stash.push(it); lines.push(`Found: ${it.name}.`); }
}

/** Apply the aftermath once regiment `men` values have been updated. */
export function concludeBattle(g: Game, o: BattleOutcome) {
  const p = g.pending;
  if (!p) return;
  const army = g.armies.find((a) => a.id === p.armyId)!;
  if (p.lair) finishLair(g, army, g.lairs[p.lair], o);
  else if (p.raid) finishRaid(g, army, o);
  else finishFight(g, army, g.cities[p.cityId], o);
  g.pending = null;
  checkOver(g);
}

function finishLair(g: Game, army: Army, lair: Lair, o: BattleOutcome) {
  prune(army.regs); prune(lair.guards);
  if (o.heroFell[0]) army.hero.wounded = 20;
  const lines = [`You lost ${o.lost[0]} soldiers. The savages lost ${o.lost[1]}.`];
  spoils(g, [army.hero], o.lost[1], o.attackerWon, lines);
  const name = LAIRS.find((l) => l.id === lair.id)!.name;
  if (o.attackerWon) {
    lair.alive = false; lair.guards = [];
    const left = Object.values(g.lairs).filter((l) => l.alive);
    if (!left.length) { g.raid.next = Infinity; lines.push('No lair remains. The raids are over.'); }
    else { g.raid.from = left[0].id; lines.push(`${left.length} lair${left.length > 1 ? 's' : ''} still send raiders.`); }
  }
  g.report = { title: o.attackerWon ? `${name} burns` : `Beaten back at ${name}`, won: o.attackerWon, lines };
}

function finishRaid(g: Game, army: Army, o: BattleOutcome) {
  const home = g.cities[g.home], arms = armiesAt(g, g.home, 'player');
  prune(home.garrison); arms.forEach((a) => prune(a.regs));
  if (o.heroFell[1]) { const h = arms.map((a) => a.hero).sort((a, b) => b.level - a.level)[0]; if (h) h.wounded = 20; }
  const lines = [`You lost ${o.lost[1]} soldiers. The raiders lost ${o.lost[0]}.`];
  spoils(g, arms.map((a) => a.hero), o.lost[0], !o.attackerWon, lines);
  if (o.attackerWon) pillage(g, lines); else g.raid.won++;
  g.armies.splice(g.armies.indexOf(army), 1);
  g.report = { title: o.attackerWon ? 'The raiders sack your city' : 'The raid is beaten off', won: !o.attackerWon, lines };
}
function pillage(g: Game, lines: string[]) {
  for (const r of ['gold', 'food', 'wood'] as Res[]) g.res[r] = Math.floor(g.res[r] * 0.7);
  for (const b of g.town.bl) b.pop *= 0.92;
  lines.push('They carry off three tenths of your gold, food and wood, and some people flee.');
}

function finishFight(g: Game, army: Army, city: City, o: BattleOutcome) {
  const defArmies = armiesAt(g, city.id, city.owner);
  const playerAtt = army.owner === 'player', playerDef = city.owner === 'player';
  const cityName = CITY_DEF[city.id].name;
  prune(army.regs); prune(city.garrison); defArmies.forEach((a) => prune(a.regs));
  if (o.heroFell[0]) army.hero.wounded = 20;
  if (o.heroFell[1]) { const h = defArmies.map((a) => a.hero).sort((a, b) => b.level - a.level)[0]; if (h) h.wounded = 20; }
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
export function pendingSides(g: Game): { att: Regiment[]; def: Regiment[]; attPower: number; defPower: number; army: Army } {
  const p = g.pending!, army = g.armies.find((a) => a.id === p.armyId)!;
  if (p.lair) { const def = g.lairs[p.lair].guards; return { att: army.regs, def, attPower: armyPower(army), defPower: regsPower(def), army }; }
  const d = defenders(g, p.cityId);
  return { att: army.regs, def: d.regs, attPower: armyPower(army), defPower: defencePower(g, p.cityId), army };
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
  g.pending = null;
}
/** March out from the capital against a raider lair. */
export function attackLair(g: Game, army: Army, lairId: string): string | null {
  if (army.at !== g.home || army.path.length) return 'The army must be in your capital';
  if (!army.regs.length) return 'The army has no soldiers';
  g.pending = { armyId: army.id, cityId: g.home, playerAttacks: true, lair: lairId };
  return null;
}

function arrive(g: Game, army: Army): boolean {
  const dest = army.path[0], city = g.cities[dest];
  if (city.owner === army.owner) { army.at = dest; army.path.shift(); army.prog = 0; return true; }
  const d = defenders(g, dest);
  if (army.owner === 'player') {
    declareWar(g, city.owner, true);
    if (d.regs.length === 0) { captureCity(g, city, 'player'); army.at = dest; army.path = []; army.prog = 0; checkOver(g); return true; }
    g.pending = { armyId: army.id, cityId: dest, playerAttacks: true };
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

function raidTick(g: Game) {
  const m = MISSION[g.mission];
  if (g.t < g.raid.next || g.pending) return;
  const lair = g.lairs[g.raid.from];
  if (!lair?.alive) { g.raid.next = Infinity; return; }
  g.raid.wave++;
  const w = g.raid.wave * m.raidGrow;
  const n = clamp(Math.round(1.5 + w * 0.7), 2, 12), reach = clamp(Math.round(1 + w * 1.1), 2, RAID_UNITS.length);
  const regs: Regiment[] = [];
  for (let i = 0; i < n; i++) regs.push(mkReg(g, RAID_UNITS[Math.floor(Math.random() * reach)], w > 7 ? 1 : 0));
  const army: Army = { id: g.nextId++, owner: 'savage', hero: mkHero(g, 'warlord', 'Savage chieftain', 1 + Math.floor(w / 2)), regs, at: g.home, path: [], prog: 0 };
  if (w < 3) army.hero.wounded = 1; // early raids come without a chieftain
  g.armies.push(army);
  g.raid.next = g.t + Math.max(150, m.raidEvery - g.raid.wave * 8);
  // lairs grow while they stand
  for (const l of Object.values(g.lairs)) if (l.alive && l.guards.length < 9 && g.raid.wave % 2 === 0) l.guards.push(mkReg(g, RAID_UNITS[Math.floor(Math.random() * reach)]));
  const alive = Object.values(g.lairs).filter((l) => l.alive);
  g.raid.from = alive[g.raid.wave % alive.length].id;
  if (defenders(g, g.home).regs.length === 0) {
    const lines = ['Nobody stood on the walls.'];
    pillage(g, lines);
    g.armies.splice(g.armies.indexOf(army), 1);
    g.report = { title: 'Raiders sack your undefended city', won: false, lines };
    return;
  }
  g.pending = { armyId: army.id, cityId: g.home, playerAttacks: false, raid: true };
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
  for (const a of g.armies) if (a.hero.wounded > 0) a.hero.wounded--;

  for (const fd of FACTIONS) {
    const f = g.factions[fd.id];
    if (!f.alive) continue;
    const cities = Object.values(g.cities).filter((c) => c.owner === f.id);
    f.gold += 3 + 2 * cities.length + g.day * 0.012;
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
    if (f.passive) continue;
    if (g.day % 30 === 0 && g.day >= 270 && !f.war && g.day > f.truceUntil) {
      const borders = cities.some((c) => NEIGHBOURS[c.id].some((n) => g.cities[n].owner === 'player'));
      const fear = Object.values(g.cities).filter((c) => c.owner === 'player').length >= 4 ? 2 : 1;
      const p = f.ally ? 0 : 0.15 * fear * clamp(1 - f.rel / 50, 0.1, 2.2) * (f.trade ? 0.4 : 1);
      if (borders && Math.random() < p) declareWar(g, f.id, false);
    }
    if (army && g.day % 10 === 0 && g.day >= f.rest && !army.path.length && army.regs.length >= 4) {
      const mine = armyPower(army);
      const options = NEIGHBOURS[army.at]
        .filter((n) => {
          const o = g.cities[n].owner;
          if (o === f.id) return false;
          if (o === 'player') return f.war;
          if (o === 'neutral') return true;
          if (f.ally && g.factions[o]?.war) return true;
          return Math.random() < 0.2;
        })
        .map((n) => ({ n, d: defencePower(g, n) }))
        .filter((x) => mine > x.d * (g.cities[x.n].owner === 'player' ? 1.7 : 1.5))
        .sort((a, b) => a.d - b.d);
      if (options.length) {
        army.path = [options[0].n]; army.prog = 0; f.rest = g.day + 75;
        if (g.cities[options[0].n].owner === 'player') say(g, `A ${fd.name} army marches on ${CITY_DEF[options[0].n].name}!`, 'bad');
      }
    }
  }
  if (g.day % 20 === 0) {
    for (const c of Object.values(g.cities)) {
      if (c.owner === 'player') continue;
      const cap = c.owner === 'neutral' ? 4 + Math.floor(g.day / 300) : 5 + Math.floor(g.day / 200);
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
  for (const a of [...g.armies]) {
    if (!a.path.length || !g.armies.includes(a)) continue;
    a.prog += (days * MARCH_SPEED) / edgeLen(a.at, a.path[0]);
    if (a.prog >= 1) { a.prog = 1; if (!arrive(g, a)) return; }
  }
  raidTick(g);
  if (g.pending || g.report) return;
  g.frac += days;
  while (g.frac >= 1) { g.frac -= 1; dayTick(g); }
}

export const clock = (secs: number) => `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`;
