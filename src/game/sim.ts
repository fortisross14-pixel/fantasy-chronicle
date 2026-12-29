import { BASE, buried, cling, HALL, joined, offKeep, spread, TERRACE, tidy, TOP, TOWER, typeOf, units, type Part, type PartKind, type Shape } from '../castle/parts';
import { FEATURES, type FeatureKind } from '../castle/plan';
import type { TowerKind } from '../castle/towers';
import { WALL } from '../castle/walls';
import { HALF, type Land } from '../world/land';
import { clamp, mulberry } from '../world/noise';
import { crewOf, BUILDS, CROWNS, FOES, FULL, PARTS, ROOM, TURRETS, WINGS, KEEPS, LEVELS, ranked, type Rank, POWERS, RES, TOWERS, TRAIN, TROOPS, WALLS, plus, times, type Bag, type FighterDef, type FoeDef, type FoeKind, type Hurt, type LevelDef, type NightKind, type PowerKind, type Res, type SquadKind, type Unlock } from './data';
import { CELL, N, Nav, cellAt, cellX, cellZ, type Flow } from './nav';
import { bossStep, newBoss } from './boss';
import { ANSWERS, BLUNT, FORK, GUESTS, MARKS, RELEARN, SPOILS, type Answer, type Mastery } from './loop';
import type { Ev, Phase, Plan, Post, Pulse, Route, SetPiece, Stakes, Shot, Squad, Struct, StructType, Unit, Zone } from './types';

export const GATE_LEN = 11;
/** Each floor costs this much more than the one below. */
const FLOOR_UP = 1.45;
/** The archers in the round towers of the keep. */
const BOWS = { reach: 36, every: 1.5, dmg: 15 };
/** What guards a road well in the Yard: a few towers, not one and not ten. */
const YARD_NEED = 1400;
const TAU = Math.PI * 2;
const turn = (a: number, b: number, k: number) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + clamp(d, -k, k); };
export interface Save {
  v: 1; level: number; attack: number; res: Record<Res, number>; posts: Post[]; structs: Omit<Struct, 'cool' | 'aim' | 'stun' | 'burn'>[];
  squads: { kind: SquadKind | 'hero'; x: number; z: number; wall: number; home: number }[]; won: boolean; free: boolean; clock: number; stats: Sim['stats']; seed: number; nextId: number;
  /** castle 0 only: how far the lesson has got */ lesson?: number; /** 1 Knight, 2 Legend */ rank?: Rank; /** the Yard: building for its own sake */ yard?: boolean; /** stone promised for calling the night early */ early?: number;
  answers?: { id: Answer; left: number }[]; offer?: string[]; guests?: string[]; asking?: string[]; freed?: number; plans?: string[]; bounty?: number; honed?: number; bless?: number; stakes?: Stakes[]; /** tonight as it was told: which roads, how many fewer, nothing hidden */ told?: { n: number; fronts: number[] }; fewer?: { n: number; k: number }; talks?: number;
}
/** One step of building, kept so that it can be taken back the same day. */
interface Step { came: number[]; gone: Struct[]; were: Struct[]; posts: Post[]; back: Record<Res, number>; trees: number[]; squads: Squad[] }

/** Wood for each point of strength the masons put back. */
const MEND = 0.12;
/** An old enemy that returns halfway through a Legend has less left in it, the least in the last castles, where they are giants. */
const guestMight = (level: number) => 0.45 - level * 0.03;

export class Sim {
  readonly def: LevelDef;
  readonly nav: Nav;
  res: Record<Res, number>;
  phase: Phase = 'day';
  /** seconds left of the day */
  clock: number;
  /** how long this day was at sunrise */
  dayLen = 1;
  /** seconds since the phase began */
  since = 0;
  attack = 1;
  won = false; lost = false;
  /** after the victory: the night only comes when called */
  free = false;
  /** the lesson: how far it has got, and whether the sun waits for it */
  lesson = 0; held = false;
  plan!: Plan;
  readonly posts = new Map<number, Post>();
  readonly structs = new Map<number, Struct>();
  keep!: Struct;
  foes: Unit[] = [];
  men: Unit[] = [];
  squads: Squad[] = [];
  shots: Shot[] = [];
  zones: Zone[] = [];
  /** where foes fell, for those who raise them */
  graves: { x: number; z: number; t: number }[] = [];
  events: Ev[] = [];
  wait: Partial<Record<PowerKind, number>> = {};
  boss: Unit | null = null;
  stats = { kills: 0, lostWalls: 0, lowKeep: 1, nights: 0, spent: 0, play: 0 };
  time = 0;
  private nextId = 10;
  private rnd: () => number;
  private pulses: Pulse[] = [];
  private hash = new Map<number, Unit[]>();
  private foeFlow: Flow | null = null; private climbFlow: Flow | null = null;
  private squadFlow = new Map<number, Flow>();
  private dirty = true; private flowAge = 9;
  private danger = new Float32Array(N * N);
  private lateT = 0; private lastPulse = 0;
  private volleys: { x: number; z: number; r: number; n: number; t: number; dmg: number }[] = [];
  private stars: { x: number; z: number; r: number; t: number }[] = [];
  private warned = new Map<string, number>();
  nightKind: NightKind = 'clear';
  /** favours of the day: quick hands until, sharp edges and good cheer for one attack */
  blessed = 0; honed = 0; merry = 0;
  private stormT = 8;
  /** what the enemy has learned, and for how many nights more */ answers: { id: Answer; left: number }[] = [];
  /** harm done tonight, by what did it */ private harmed = { pierce: 0, heavy: 0, magic: 0 };
  /** spoils to choose from this day */ offer: string[] = []; /** answers met last night: better spoils */ bounty = 0;
  /** who stays with you, and who asks to */ guests: string[] = []; asking: string[] = []; /** people set free for good */ freed = 0;
  plans: string[] = [];
  /** roads with stakes across them tonight */ stakes: Stakes[] = [];
  private told: { n: number; fronts: number[] } | null = null; private fewer: { n: number; k: number } | null = null; private talks = 0; private midnight = false; private wards: Struct[] = []; private lostAt = 0;

  constructor(readonly land: Land, readonly level: number, public has: Set<Unlock>, save?: Save, readonly seed = 1, readonly rank: Rank = save?.rank ?? 0, /** everything is free, nobody comes, the sun stands still */ readonly yard: boolean = !!save?.yard, /** brought along, for a new castle */ plans: string[] = []) {
    if (!save && level > 0 && !yard) this.plans = [...plans]; else if (save?.plans) this.plans = [...save.plans]; if (this.plans.includes('hermit')) this.has = new Set([...has, 'tower:mage' as Unlock]);
    this.def = ranked(level, rank);
    this.nav = new Nav(land);
    this.rnd = mulberry(level * 977 + (save?.attack ?? 0) * 31 + seed);
    this.res = { gold: 0, wood: 0, stone: 0, essence: 0, ...this.def.start };
    this.clock = this.dayLen = this.def.day + 46 + this.level * 5;
    if (save) this.load(save); else {
      this.keep = this.make('keep', '', 1, 0, 0, this.facing(), { parts: full(1) });
      this.keep.built = 1; this.keep.hp = this.keep.max;
      this.squads.push({ id: 1, kind: 'hero', x: Math.sin(this.keep.ry) * 13, z: Math.cos(this.keep.ry) * 13, wall: 0, men: [], home: 0, level: 1, ry: this.keep.ry });
      this.opening(); this.fill(true);
    }
    this.plan = this.makePlan(this.attack); if (yard) { this.held = true; this.clock = this.dayLen * 0.62; }
  }
  /** The keep looks towards the first road. */
  private facing() { const g = this.land.map.gates[0]; return Math.round(Math.atan2(g.x, g.z) / (Math.PI / 4)) * (Math.PI / 4); }
  say(text: string, tone: 'warn' | 'good' | 'info' = 'info', x?: number, z?: number, id?: string, every = 25) {
    if (id) { const l = this.warned.get(id) ?? -1e9; if (this.time - l < every) return; this.warned.set(id, this.time); }
    this.events.push({ k: 'say', text, tone, x, z, id });
  }

  // ------------------------------------------------------------ money and people
  get cap(): number { let c = KEEPS[this.keep.level - 1].store + this.part('store'); for (const s of this.structs.values()) if (s.kind === 'store' && !s.ruin && s.built >= 1) c += 700 * s.level; return c; }
  get people(): { have: number; used: number } {
    let have = KEEPS[this.keep.level - 1].people + this.part('great') + this.freed - (this.plans.includes('exiles') ? 4 : 0), used = 0;
    for (const s of this.structs.values()) { if (s.ruin) continue; if (s.type === 'tower') used += this.crew(s.kind as TowerKind, s.level); if (s.type !== 'build') continue; const p = BUILDS[s.kind as FeatureKind].people ?? 0; if (p > 0) { if (s.built >= 1) have += p + (s.level - 1) * 4; } else used -= p; }
    for (const q of this.squads) if (q.kind !== 'hero' && q.home) used += 3;
    return { have: this.yard ? 999 : have, used };
  }
  /** People a tower needs. */
  crew(kind: TowerKind, level = 1) { return Math.max(1, crewOf(kind, level) - (this.guests.includes('captain') ? 1 : 0)); }
  can(b: Bag): boolean { return this.yard || RES.every((r) => (b[r] ?? 0) <= this.res[r] + 0.01); }
  lacks(b: Bag): Res | null { return RES.find((r) => (b[r] ?? 0) > this.res[r] + 0.01) ?? null; }
  pay(b: Bag) { if (this.yard) return; for (const r of RES) if (b[r]) { this.res[r] -= b[r]!; this.stats.spent += b[r]!; } }
  gain(b: Bag) { if (this.yard) return; const c = this.cap; for (const r of RES) if (b[r]) this.res[r] = Math.max(this.res[r], Math.min(Math.max(c, this.res[r]), this.res[r] + b[r]!)); }
  private count(kind: string) { let n = 0; for (const s of this.structs.values()) if (s.kind === kind && !s.ruin) n++; return n; }
  private best(kind: string) { let n = 0; for (const s of this.structs.values()) if (s.kind === kind && !s.ruin && s.built >= 1) n = Math.max(n, s.level); return n; }
  get power() { return (1 + this.best('smith') * 0.12) * (this.honed === this.attack ? 1.2 : 1); }
  /** Some of tonight's attackers never arrive. */
  thin(k: number) { this.fewer = { n: this.attack, k: k * (this.fewer?.n === this.attack ? this.fewer.k : 1) }; this.cut(this.plan, k); }
  /** Learned from a captive: every road and every plan of tonight. */
  talk() { this.talks = this.attack; this.plan.hidden = 0; this.plan.veiled = false; }
  /** Tonight thought over again. */
  remake() { this.told = null; this.plan = this.makePlan(this.attack); this.dirty = true; }
  private cut(p: Plan, k: number) { for (const q of p.pulses) if (!q.units.includes(p.boss!)) q.units = q.units.filter((_, i) => (i * 7) % 10 < k * 10); p.count = {}; for (const q of p.pulses) for (const u of q.units) if (u !== p.boss) p.count[u] = (p.count[u] ?? 0) + 1; }
  makes(s: Struct): Bag {
    if (s.type === 'keep') { const e = this.part('chapel'); return { gold: 14 + this.part('treasury'), wood: 22, stone: 8, ...(e ? { essence: e } : {}) }; } // enough never to be stuck
    const m = s.type === 'build' ? BUILDS[s.kind as FeatureKind].make : null;
    if (!m || s.ruin || s.built < 1) return {};
    const p = this.people, short = (p.used > p.have ? p.have / p.used : 1) * (1 + this.part('bell') / 100);
    return Object.fromEntries(RES.filter((r) => m[r]).map((r) => [r, m[r]! * (1 + (s.level - 1) * 0.75) * s.yield * short * (r === 'gold' ? 1 + this.best('market') * 0.12 : 1)]));
  }
  /** Earned each minute. */
  get income(): Record<Res, number> { const o = { gold: 0, wood: 0, stone: 0, essence: 0 }; for (const s of this.structs.values()) { const m = this.makes(s); for (const r of RES) o[r] += m[r] ?? 0; } return o; }
  get splendour(): number {
    const n = new Map<string, number>(); let t = [0, 12, 30, 60, 100, 160][this.keep.level]; for (const p of this.parts) t += PARTS[p.kind].splendour * p.done;
    for (const s of this.structs.values()) {
      if (s.ruin || s.built < 1) continue;
      if (s.type === 'build') { const k = `${s.kind}${s.look}`, c = n.get(k) ?? 0; n.set(k, c + 1); t += BUILDS[s.kind as FeatureKind].splendour * (1 + (s.level - 1) * 0.6) * Math.pow(0.88, c); }
      else if (s.type === 'tower') t += 3 + s.level * 2; else if (s.type === 'wall') t += [0, 0.4, 1.4, 2.6][s.level]; else if (s.type === 'gate') t += [0, 2, 8, 16][s.level];
    }
    return Math.round(t);
  }
  trade(from: Res, to: Res, n: number): boolean {
    const m = this.best('market'); if (!m || this.res[from] < n) return false;
    this.res[from] -= n; this.gain({ [to]: n * this.rate(from, to) }); return true;
  }
  rate(from: Res, to: Res) { const v = { gold: 1, wood: 0.8, stone: 1, essence: 3 }; return (v[from] / v[to]) * (0.5 + 0.08 * this.best('market')); }

  // ------------------------------------------------------------ things that stand
  private make(type: StructType, kind: Struct['kind'], level: number, x: number, z: number, ry: number, extra: Partial<Struct> = {}): Struct {
    const s: Struct = { id: this.nextId++, type, kind, level, look: 0, x, z, ry, a: 0, b: 0, post: 0, hp: 1, max: 1, built: 0, ruin: false, fresh: true, paid: {}, cool: 0, aim: ry, stun: 0, burn: 0, kills: 0, yield: 1, ...extra };
    s.max = this.strength(s); s.hp = s.max * 0.15;
    if (kind === 'lumber') s.yield = clamp(this.treesNear(x, z) / 13, 0.4, 1);
    this.structs.set(s.id, s); if (type === 'keep') this.keep = s;
    this.stamp(s, true); this.clearTrees(s); this.dirty = true;
    this.events.push({ k: 'add', s });
    return s;
  }
  strength(s: Struct): number {
    if (s.type === 'keep') return KEEPS[s.level - 1].hp + (s.parts ?? []).reduce((a, p) => a + (p.kind === 'square' || p.kind === 'battle' ? PARTS[p.kind].each * p.done : 0), 0);
    if (s.type === 'wall') return WALLS[s.level as 1].hp; if (s.type === 'gate') return WALLS[s.level as 1].gateHp;
    if (s.type === 'tower') return TOWERS[s.kind as TowerKind].levels[s.level - 1].hp;
    return BUILDS[s.kind as FeatureKind].hp * (1 + (s.level - 1) * 0.6);
  }
  ends(s: Struct): [number, number, number, number] {
    const a = this.posts.get(s.a)!, b = this.posts.get(s.b)!;
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, out = -(b.z - a.z) * mx + (b.x - a.x) * mz;
    return out >= 0 ? [a.x, a.z, b.x, b.z] : [b.x, b.z, a.x, a.z];
  }
  size(s: Struct): [number, number] { if (s.type === 'keep') { const [x, z] = spread(s.parts ?? []); return [x * 2, z * 2]; } if (s.type === 'tower') return [6.4, 6.4]; if (s.type === 'build') { const f = FEATURES[s.kind as FeatureKind]; return [f.w, f.d]; } return [0, 0]; }
  private stamp(s: Struct, put: boolean) {
    if (s.type === 'wall' || s.type === 'gate') { const a = this.posts.get(s.a)!, b = this.posts.get(s.b)!; this.nav.line(s.id, a.x, a.z, b.x, b.z, 1.15, put); }
    else if (s.type === 'keep') { this.nav.rect(s.id, s.x, s.z, TERRACE * 2, TERRACE * 2, s.ry, put); const c = Math.cos(s.ry), q = Math.sin(s.ry); for (const p of s.parts ?? []) if (p.id !== TOP) this.nav.rect(s.id, s.x + p.x * c + p.z * q, s.z - p.x * q + p.z * c, p.w + 1.6, p.d + 1.6, s.ry + p.ry, put); }
    else if (s.type !== 'build' || !['lantern', 'banner', 'arch', 'hedge', 'topiary'].includes(s.kind)) { const [w, d] = this.size(s); this.nav.rect(s.id, s.x, s.z, w, d, s.ry, put); }
    if (!put) for (const o of this.structs.values()) if (o !== s && !o.ruin && Math.hypot(o.x - s.x, o.z - s.z) < 26 + (s.type === 'keep' ? 30 : 0)) this.stamp(o, true);
  }
  /** Distance from a point to the edge of something, 0 when inside it. */
  gap(s: Struct, x: number, z: number): number {
    if (s.type === 'wall' || s.type === 'gate') { const a = this.posts.get(s.a)!, b = this.posts.get(s.b)!; return Math.max(0, segDist(x, z, a.x, a.z, b.x, b.z) - (s.type === 'gate' ? 2.4 : WALL[s.level as 1].t / 2)); }
    const [w, d] = this.size(s), c = Math.cos(s.ry), q = Math.sin(s.ry), dx = x - s.x, dz = z - s.z; if (s.type === 'keep') return offKeep(s.parts ?? [], dx * c - dz * q, dx * q + dz * c); const u = Math.abs(dx * c - dz * q) - w / 2, v = Math.abs(dx * q + dz * c) - d / 2;
    return Math.hypot(Math.max(0, u), Math.max(0, v));
  }
  treesNear(x: number, z: number) { let n = 0; for (const t of this.land.trees) if (t.alive && Math.hypot(t.x - x, t.z - z) < 24) n++; return n; }
  private clearTrees(s: Struct) {
    let n = 0;
    for (const t of this.land.trees) if (t.alive && Math.abs(t.x - s.x) < 40 && Math.abs(t.z - s.z) < 40 && this.gap(s, t.x, t.z) < (s.type === 'wall' ? 2.6 : 2)) { t.alive = false; n++; }
    if (n) { this.events.push({ k: 'trees' }); if (s.built === 0) this.gain({ wood: n * 4 }); }
  }

  // ---- walls
  /** Where a wall end would go: an old post, a point on an old wall, or the ground itself. */
  snap(x: number, z: number): { x: number; z: number; post: number; wall: number } {
    let best: Post | null = null, bd = 3;
    for (const p of this.posts.values()) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
    if (best) return { x: best.x, z: best.z, post: best.id, wall: 0 };
    for (const s of this.structs.values()) if (s.type === 'wall' && !s.ruin) {
      const a = this.posts.get(s.a)!, b = this.posts.get(s.b)!, L = Math.hypot(b.x - a.x, b.z - a.z), t = clamp(((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / (L * L), 0, 1);
      if (Math.hypot(a.x + (b.x - a.x) * t - x, a.z + (b.z - a.z) * t - z) < 2.4 && t * L > 3 && (1 - t) * L > 3) return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, post: 0, wall: s.id };
    }
    // towers that stand alone can carry a wall end
    for (const s of this.structs.values()) if (s.type === 'tower' && !s.post && !s.ruin && Math.hypot(s.x - x, s.z - z) < 4.5) return { x: s.x, z: s.z, post: 0, wall: 0 };
    return { x: Math.round(x * 2) / 2, z: Math.round(z * 2) / 2, post: 0, wall: 0 };
  }
  wallCost(ax: number, az: number, bx: number, bz: number, level: number): Bag { return times(WALLS[level as 1].per, Math.hypot(bx - ax, bz - az) * this.masonry(level)); }
  /** Wood for a row of stakes across one road, for one night. */
  get stakePrice() { return 70 + this.attack * 22 + this.level * 12; }
  /** Puts stakes across a road, or takes them away again the same day. */
  stake(front: number): string | null {
    if (this.phase !== 'day' || this.yard) return 'Only by day'; const old = this.stakes.find((q) => q.front === front);
    if (old) { this.stakes = this.stakes.filter((q) => q !== old); this.gain({ wood: old.paid }); return null; }
    const at = this.across(front); if (!at) return 'No road there';
    const cost = this.stakePrice; if (!this.can({ wood: cost })) return 'Not enough wood'; this.pay({ wood: cost });
    this.stakes.push({ front, ...at, paid: cost }); return null;
  }
  /** Where a row of stakes lies on the way they walk today. */
  private across(front: number) {
    const p = this.routes([front])[0]?.pts ?? []; let i = p.findIndex(([x, z]) => Math.hypot(x, z) < 54); if (i < 0 || p.length < 8) return null; i = clamp(i, 3, p.length - 4);
    return { x: p[i][0], z: p[i][1], ry: Math.atan2(p[i - 3][0] - p[i + 3][0], p[i - 3][1] - p[i + 3][1]) };
  }
  /** With the crown forest, wood walls are free and stone ones dearer. */
  private masonry(level: number) { return this.plans.includes('forest') ? (level === 1 ? 0 : 4 / 3) : 1; }
  whyNotWall(ax: number, az: number, bx: number, bz: number, level: number): string | null {
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 3.5) return 'Too short';
    if (L > 60) return 'Too long for one go';
    for (let i = 0, n = Math.ceil(L / 1.5); i <= n; i++) {
      const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      if (!this.land.buildable(x, z)) return this.land.y(x, z) < 0.6 ? 'Cannot build in water' : Math.hypot(x, z) > 111 ? 'Too far from the keep' : 'Too steep here';
      for (const s of this.structs.values()) {
        if (s.ruin && (s.type === 'wall' || s.type === 'gate')) continue;
        if (Math.abs(s.x - x) > 40 || Math.abs(s.z - z) > 40) continue;
        if (s.type === 'wall' || s.type === 'gate') { if (i > 0 && i < n && t * L > 2.2 && (1 - t) * L > 2.2 && this.gap(s, x, z) < 0.4) return 'Walls cannot cross. End this one at the other.'; }
        else if (s.type === 'tower') { if (this.gap(s, x, z) < 0.1 && t * L > 5 && (1 - t) * L > 5) return 'A tower is in the way'; }
        else if (this.gap(s, x, z) < 1.6) return 'Something is in the way';
      }
    }
    if (!this.can(this.wallCost(ax, az, bx, bz, level))) return `Not enough ${this.lacks(this.wallCost(ax, az, bx, bz, level))}`;
    return null;
  }
  private postAt(x: number, z: number): Post {
    const s = this.snap(x, z);
    if (s.post) return this.posts.get(s.post)!;
    if (s.wall) return this.split(this.structs.get(s.wall)!, s.x, s.z);
    const p = { id: this.nextId++, x: s.x, z: s.z }; this.posts.set(p.id, p);
    for (const t of this.structs.values()) if (t.type === 'tower' && !t.post && Math.hypot(t.x - p.x, t.z - p.z) < 0.5) t.post = p.id;
    return p;
  }
  private split(w: Struct, x: number, z: number): Post {
    const p = { id: this.nextId++, x, z }; this.posts.set(p.id, p);
    const { a, b, level, hp, max, built, fresh, paid } = w, pa = this.posts.get(a)!, pb = this.posts.get(b)!, L = Math.hypot(pa.x - pb.x, pa.z - pb.z);
    this.drop(w, false);
    for (const [i, j] of [[a, p.id], [p.id, b]]) { const q = this.posts.get(i)!, r = this.posts.get(j)!, f = Math.hypot(q.x - r.x, q.z - r.z) / L, n = this.make('wall', '', level, (q.x + r.x) / 2, (q.z + r.z) / 2, 0, { a: i, b: j }); n.hp = n.max * (hp / max); n.built = built; n.fresh = fresh; n.paid = times(paid, f); }
    return p;
  }
  addWall(ax: number, az: number, bx: number, bz: number, level: number): Struct[] | null {
    if (this.whyNotWall(ax, az, bx, bz, level)) return null;
    this.pay(this.wallCost(ax, az, bx, bz, level));
    const A = this.postAt(ax, az), B = this.postAt(bx, bz), L = Math.hypot(B.x - A.x, B.z - A.z);
    if (A === B) return null;
    // short stretches where the ground rolls, long ones where it is even
    const y = (t: number) => this.land.y(A.x + (B.x - A.x) * t, A.z + (B.z - A.z) * t);
    let n = Math.max(1, Math.ceil(L / 14));
    for (; n < Math.ceil(L / 5); n++) { let bad = 0; for (let i = 0; i < n; i++) for (let k = 1; k < 6; k++) { const t0 = i / n, t1 = (i + 1) / n, f = k / 6; bad = Math.max(bad, Math.abs(y(t0 + (t1 - t0) * f) - (y(t0) + (y(t1) - y(t0)) * f))); } if (bad < 0.9) break; }
    const out: Struct[] = []; let prev = A;
    for (let i = 1; i <= n; i++) {
      const p = i === n ? B : { id: this.nextId++, x: A.x + ((B.x - A.x) * i) / n, z: A.z + ((B.z - A.z) * i) / n };
      if (i < n) this.posts.set(p.id, p);
      if (!this.wallBetween(prev.id, p.id)) { const w = this.make('wall', '', level, (prev.x + p.x) / 2, (prev.z + p.z) / 2, 0, { a: prev.id, b: p.id }); w.paid = this.wallCost(prev.x, prev.z, p.x, p.z, level); out.push(w); }
      prev = p;
    }
    this.events.push({ k: 'posts' });
    return out;
  }
  wallBetween(a: number, b: number) { for (const s of this.structs.values()) if ((s.type === 'wall' || s.type === 'gate') && ((s.a === a && s.b === b) || (s.a === b && s.b === a))) { if (s.ruin) { this.drop(s, false); return null; } return s; } return null; }
  wallsAt(post: number): Struct[] { return [...this.structs.values()].filter((s) => (s.type === 'wall' || s.type === 'gate') && (s.a === post || s.b === post)); }
  towerAt(post: number): Struct | null { for (const s of this.structs.values()) if (s.type === 'tower' && s.post === post) return s; return null; }

  // ---- gates
  /** Straight run of wall around a point on it, as posts in order. */
  private run(w: Struct): number[] {
    const ids = [w.a, w.b], dir = (i: number, j: number) => { const p = this.posts.get(i)!, q = this.posts.get(j)!; return Math.atan2(q.x - p.x, q.z - p.z); }, used = new Set([w.id]);
    for (const end of [0, 1]) for (;;) {
      const tip = end ? ids[ids.length - 1] : ids[0], inner = end ? ids[ids.length - 2] : ids[1], ws = this.wallsAt(tip);
      if (ws.length !== 2 || this.towerAt(tip)) break;
      const o = ws.find((s) => !used.has(s.id)); if (!o || o.type !== 'wall' || o.ruin || o.level !== w.level) break;
      const far = o.a === tip ? o.b : o.a; if (Math.abs(Math.sin((dir(inner, tip) - dir(tip, far)) / 2)) > 0.05) break;
      used.add(o.id); if (end) ids.push(far); else ids.unshift(far);
    }
    return ids;
  }
  gateSpot(x: number, z: number): { x: number; z: number; ry: number; level: number; ids: number[]; at: number; why: string | null } | null {
    let w: Struct | null = null, bd = 5;
    for (const s of this.structs.values()) if (s.type === 'wall' && !s.ruin) { const d = this.gap(s, x, z); if (d < bd) { bd = d; w = s; } }
    if (!w) return null;
    const ids = this.run(w), A = this.posts.get(ids[0])!, B = this.posts.get(ids[ids.length - 1])!, L = Math.hypot(B.x - A.x, B.z - A.z), ux = (B.x - A.x) / L, uz = (B.z - A.z) / L, h = GATE_LEN / 2;
    let at = clamp((x - A.x) * ux + (z - A.z) * uz, h, Math.max(h, L - h));
    if (at - h < 2) at = h; if (L - at - h < 2) at = Math.max(h, L - h);
    const gx = A.x + ux * at, gz = A.z + uz * at, out = -uz * gx + ux * gz >= 0, dx = out ? ux : -ux, dz = out ? uz : -uz, cost = times(WALLS[w.level as 1].gate, this.masonry(w.level));
    const flat = Math.abs(this.land.y(A.x + ux * (at - h), A.z + uz * (at - h)) - this.land.y(A.x + ux * Math.min(L, at + h), A.z + uz * Math.min(L, at + h)));
    return { x: gx, z: gz, ry: Math.atan2(-dz, dx), level: w.level, ids, at, why: L < GATE_LEN - 0.3 ? `A gate needs ${GATE_LEN} metres of straight wall` : flat > 3.4 ? 'Too steep for a gate' : !this.can(cost) ? `Not enough ${this.lacks(cost)}` : null };
  }
  addGate(x: number, z: number): Struct | null {
    const g = this.gateSpot(x, z); if (!g || g.why) return null;
    const A = this.posts.get(g.ids[0])!, B = this.posts.get(g.ids[g.ids.length - 1])!, L = Math.hypot(B.x - A.x, B.z - A.z), ux = (B.x - A.x) / L, uz = (B.z - A.z) / L, h = GATE_LEN / 2, cost = times(WALLS[g.level as 1].gate, this.masonry(g.level));
    const old = g.ids.slice(1).map((id, i) => this.wallBetween(g.ids[i], id)!), hp = old.reduce((s, w) => s + w.hp / w.max, 0) / old.length, fresh = old.every((w) => w.fresh);
    this.pay(cost);
    for (const w of old) this.drop(w, false);
    for (const id of g.ids.slice(1, -1)) this.posts.delete(id);
    const put = (d: number) => { if (d < 0.6) return A; if (L - d < 0.6) return B; const p = { id: this.nextId++, x: A.x + ux * d, z: A.z + uz * d }; this.posts.set(p.id, p); return p; };
    const P = put(g.at - h), Q = put(g.at + h);
    const stretch = (p: Post, q: Post) => { const l = Math.hypot(q.x - p.x, q.z - p.z), n = Math.max(1, Math.ceil(l / 14)); let prev = p; for (let i = 1; i <= n; i++) { const r = i === n ? q : { id: this.nextId++, x: p.x + ((q.x - p.x) * i) / n, z: p.z + ((q.z - p.z) * i) / n }; this.posts.set(r.id, r); const w = this.make('wall', '', g.level, (prev.x + r.x) / 2, (prev.z + r.z) / 2, 0, { a: prev.id, b: r.id }); w.built = 1; w.hp = w.max * hp; w.fresh = fresh; w.paid = this.wallCost(prev.x, prev.z, r.x, r.z, g.level); prev = r; } };
    if (P !== A) stretch(A, P); if (Q !== B) stretch(Q, B);
    const s = this.make('gate', '', g.level, g.x, g.z, g.ry, { a: P.id, b: Q.id }); s.paid = plus(cost, this.wallCost(P.x, P.z, Q.x, Q.z, g.level));
    this.events.push({ k: 'posts' });
    return s;
  }

  // ---- towers and buildings
  towerSpot(x: number, z: number): { x: number; z: number; ry: number; post: number; wall: number } {
    let s = this.snap(x, z);
    // beside a wall there is no room for a tower, so the wall draws it on; near a corner it takes the corner
    if (!s.post && !s.wall) { let near: [number, number] | null = null, bd = 4.8; for (const w of this.structs.values()) if (w.type === 'wall' && !w.ruin) { const a = this.posts.get(w.a)!, b = this.posts.get(w.b)!, L = Math.hypot(b.x - a.x, b.z - a.z), t = clamp(((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / (L * L), 0, 1), u = a.x + (b.x - a.x) * t, v = a.z + (b.z - a.z) * t, d = Math.hypot(u - x, v - z); if (d < bd) { bd = d; near = [u, v]; } } if (near) s = this.snap(...near); }
    if (s.wall) { const w = this.structs.get(s.wall)!; for (const i of [w.a, w.b]) { const p = this.posts.get(i)!; if (Math.hypot(p.x - s.x, p.z - s.z) < 4 && !this.towerAt(i) && !this.wallsAt(i).some((o) => o.type === 'gate')) { s = { x: p.x, z: p.z, post: i, wall: 0 }; break; } } }
    const p = s.post && this.towerAt(s.post) ? null : s;
    const q = p && (p.post || p.wall) ? p : { x: Math.round(x * 2) / 2, z: Math.round(z * 2) / 2, post: 0, wall: 0 };
    return { ...q, ry: Math.atan2(q.x, q.z) };
  }
  whyNotTower(kind: TowerKind, x: number, z: number, post: number, wall: number): string | null {
    const cost = TOWERS[kind].levels[0].cost, on = wall ? this.structs.get(wall) : null, ends = on ? [on.a, on.b] : [];
    if (!this.land.buildable(x, z) || this.land.slope(x, z, 3) > 0.62) return this.land.y(x, z) < 0.6 ? 'Cannot build in water' : Math.hypot(x, z) > 111 ? 'Too far from the keep' : 'Too steep here';
    for (const s of this.structs.values()) {
      if (Math.abs(s.x - x) > 24 || Math.abs(s.z - z) > 24 || (s.ruin && s.type !== 'tower')) continue;
      if (s.type === 'wall' || s.type === 'gate') { if (s.id !== wall && s.a !== post && s.b !== post && !(s.type === 'wall' && (ends.includes(s.a) || ends.includes(s.b))) && this.gap(s, x, z) < (post ? 1.6 : 3.4)) return 'Too close to a wall. Put it on the wall.'; if (s.type === 'gate' && this.gap(s, x, z) < 1 && post) return 'The gate has its own towers'; }
      else if (s.type === 'tower' ? Math.hypot(s.x - x, s.z - z) < 7.4 : this.gap(s, x, z) < 4.2) return 'Something is in the way';
    }
    const p = this.people; if (p.used + this.crew(kind) > p.have) return 'Nobody to man it. Build a house.';
    return this.can(cost) ? null : `Not enough ${this.lacks(cost)}`;
  }
  addTower(kind: TowerKind, x: number, z: number): Struct | null {
    const q = this.towerSpot(x, z); if (this.whyNotTower(kind, q.x, q.z, q.post, q.wall)) return null;
    const cost = TOWERS[kind].levels[0].cost; this.pay(cost);
    const post = q.wall ? this.split(this.structs.get(q.wall)!, q.x, q.z).id : q.post;
    const s = this.make('tower', kind, 1, q.x, q.z, q.ry, { post }); s.paid = cost; this.events.push({ k: 'posts' });
    return s;
  }
  buildSpot(kind: FeatureKind, x: number, z: number): { x: number; z: number } {
    const need = BUILDS[kind].needs;
    if (need === 'stone' || need === 'gold') { let b = null, bd = 9; for (const n of this.land.nodes) { const d = Math.hypot(n.x - x, n.z - z); if (n.kind === need && d < bd) { bd = d; b = n; } } if (b) return { x: b.x, z: b.z }; }
    return { x: Math.round(x * 2) / 2, z: Math.round(z * 2) / 2 };
  }
  whyNotBuild(kind: FeatureKind, x: number, z: number, ry: number): string | null {
    const d = BUILDS[kind], f = FEATURES[kind], c = Math.cos(ry), s = Math.sin(ry);
    if (d.needs === 'stone' || d.needs === 'gold') { if (!this.land.nodes.some((n) => n.kind === d.needs && Math.hypot(n.x - x, n.z - z) < 1)) return d.needs === 'stone' ? 'Needs grey rock' : 'Needs a gold seam'; }
    let lo = 1e9, hi = -1e9;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const u = (i / 4) * f.w, v = (j / 4) * f.d, px = x + u * c + v * s, pz = z - u * s + v * c, y = this.land.y(px, pz);
      lo = Math.min(lo, y); hi = Math.max(hi, y);
      if (y < 0.55) return 'Cannot build in water'; if (Math.hypot(px, pz) > 112) return 'Too far from the keep';
      for (const q of this.structs.values()) { if (Math.abs(q.x - px) > 24 || Math.abs(q.z - pz) > 24 || (q.ruin && q.type !== 'build')) continue; if (this.gap(q, px, pz) < (d.group === 'beauty' ? 0.3 : q.type === 'wall' ? 1 : 0.7)) return 'Something is in the way'; }
    }
    if (hi - lo > (kind === 'farm' ? 3 : 1.4 + Math.max(f.w, f.d) * 0.28)) return kind === 'farm' ? 'A farm wants flatter ground' : 'Too steep here';
    if (kind === 'mine' && this.plans.includes('trade')) return 'No mines with the river trade'; if (d.max && this.count(kind) >= d.max) return d.max === 1 ? 'One is enough' : `No more than ${d.max}`;
    if ((d.people ?? 0) < 0) { const p = this.people; if (p.used - d.people! > p.have) return 'Not enough people. Build a house.'; }
    return this.can(d.cost) ? null : `Not enough ${this.lacks(d.cost)}`;
  }
  addBuild(kind: FeatureKind, x: number, z: number, ry: number, look = 0): Struct | null {
    const q = this.buildSpot(kind, x, z); if (this.whyNotBuild(kind, q.x, q.z, ry)) return null;
    this.pay(BUILDS[kind].cost);
    const s = this.make('build', kind, 1, q.x, q.z, ry, { look }); s.paid = BUILDS[kind].cost;
    return s;
  }
  /** The next level of something: price, or why not. */
  next(s: Struct): { cost: Bag; why: string | null; level: number } | null {
    const l = s.level + 1; let cost: Bag, why: string | null = null;
    if (s.ruin) return null;
    if (s.type === 'keep') { if (l > 5) return null; cost = KEEPS[l - 1].cost; if (l >= 4 && !this.has.has(`keep:${l}` as Unlock)) why = 'Won in a later castle'; }
    else if (s.type === 'wall' || s.type === 'gate') {
      if (l > 3) return null; if (l === 3 && !this.has.has('wall:3')) why = 'Won at the High Pass';
      cost = times(s.type === 'gate' ? WALLS[l as 2].gate : times(WALLS[l as 2].up, this.length(s)), this.masonry(l));
    } else if (s.type === 'tower') { if (l > 3) return null; cost = TOWERS[s.kind as TowerKind].levels[l - 1].cost; if (l === 3 && !this.has.has('rank:3')) why = 'Won at the High Pass'; else if (l > this.keep.level) why = `Needs keep level ${l}`; else { const p = this.people; if (p.used + this.crew(s.kind as TowerKind, l) - this.crew(s.kind as TowerKind, l - 1) > p.have) why = 'One more hand needed. Build a house.'; } }
    else { const d = BUILDS[s.kind as FeatureKind]; if (!d.up || l > 3) return null; cost = times(d.cost, d.up[l - 2]); if (l > this.keep.level) why = `Needs keep level ${l}`; }
    if (!why && s.built < 1) why = 'Still going up';
    if (!why && !this.can(cost)) why = `Not enough ${this.lacks(cost)}`;
    return { cost, why, level: l };
  }
  /** What it costs a tower to learn the other way. The first is free. */
  relearnCost(s: Struct): Bag { return !s.mastery || s.fresh ? {} : { ...RELEARN }; }
  learn(s: Struct, way: Mastery): boolean {
    const c = this.relearnCost(s); if (s.type !== 'tower' || s.level < 3 || s.ruin || s.mastery === way || !FORK[s.kind as TowerKind].includes(way) || !this.can(c)) return false;
    this.pay(c); s.mastery = way; this.dirty = true; this.events.push({ k: 'change', s }); return true;
  }
  length(s: Struct) { const a = this.posts.get(s.a), b = this.posts.get(s.b); return a && b ? Math.hypot(a.x - b.x, a.z - b.z) : 0; }
  upgrade(s: Struct, way?: Mastery): boolean {
    const n = this.next(s); if (!n || n.why) return false;
    if (s.type === 'tower' && n.level === 3) s.mastery = way ?? FORK[s.kind as TowerKind][0];
    this.pay(n.cost); const f = s.hp / s.max; s.level = n.level; s.max = this.strength(s); if (s.type === 'keep') { s.hp = s.max * f; s.built = (n.level - 1) / n.level; } else { s.hp = s.max * Math.max(0.3, f * 0.6); s.built = 0.25; } s.paid = plus(s.paid, n.cost); this.dirty = true;
    this.events.push({ k: 'change', s }); if (s.type === 'wall' || s.type === 'gate') this.events.push({ k: 'posts' });
    return true;
  }
  // ---- the halls, towers and crown of the keep
  get parts(): Part[] { return this.keep.parts ?? []; }
  partOf(id: number) { return this.parts.find((p) => p.id === id) ?? null; }
  get crown(): Part | null { return this.partOf(TOP); }
  /** What all finished parts of one kind give together. */
  part(kind: PartKind): number { let n = 0; for (const p of this.parts) if (p.kind === kind) n += p.done; return Math.round(n * PARTS[kind].each); }
  get room(): { used: number; have: number } { return { used: this.parts.filter((p) => p.id !== TOP).length, have: ROOM[this.keep.level - 1] }; }
  /** The whole price of a part. Every floor costs more than the one below, every metre more than the last. */
  partCost(p: Shape): Bag { if (typeOf(p.kind) === 'crown') return PARTS[p.kind].cost; let k = 0; for (let f = 0; f < p.floors; f++) k += FLOOR_UP ** f; return times(PARTS[p.kind].cost, k * (typeOf(p.kind) === 'wing' ? ((p.w * p.d) / (HALL.w * HALL.d)) ** 1.5 : (p.w / (TOWER.r * 2)) ** 2.7)); }
  /** What it costs to put this up, or to make `old` into it, and what comes back when it gets smaller. */
  partPrice(p: Shape, old: Part | null): { cost: Bag; back: Bag } { const b = this.partCost(p), a = old ? this.partCost(old) : {}, cost: Bag = {}, back: Bag = {}; for (const r of RES) { const n = (b[r] ?? 0) - (a[r] ?? 0); if (n > 0) cost[r] = n; else if (n < 0) back[r] = Math.round(-n * (old!.fresh ? 1 : 0.5)); } return { cost, back }; }
  /** Is there ground around the keep for it? */
  private whyNoGround(p: Shape): string | null {
    const k = this.keep, c = Math.cos(k.ry), s = Math.sin(k.ry), y0 = this.land.y(k.x, k.z), pc = Math.cos(p.ry), ps = Math.sin(p.ry), W = p.w / 2 + 0.8, D = p.d / 2 + 0.8, nu = Math.ceil(W), nv = Math.ceil(D);
    for (let i = -nu; i <= nu; i++) for (let j = -nv; j <= nv; j++) { const a = (i / nu) * W, b = (j / nv) * D, u = p.x + a * pc + b * ps, v = p.z - a * ps + b * pc; if (Math.max(Math.abs(u), Math.abs(v)) < TERRACE) continue; const x = k.x + u * c + v * s, z = k.z - u * s + v * c, y = this.land.y(x, z); if (y < 0.4) return 'Water in the way'; if (y - y0 > 3 || y0 - y > 9) return 'Too steep there'; for (const q of this.structs.values()) if (q !== k && !(q.ruin && q.type !== 'build') && Math.abs(q.x - x) < 24 && Math.abs(q.z - z) < 24 && this.gap(q, x, z) < 0.5) return `${q.type === 'build' ? BUILDS[q.kind as FeatureKind].name : { wall: 'Wall', gate: 'Gate', tower: 'Tower', keep: '' }[q.type]} in the way`; }
    return null;
  }
  /** Why this cannot stand there, or null. `old` is the part it takes the place of. */
  whyNotPart(p: Shape, old: Part | null = null): string | null {
    const d = PARTS[p.kind], r = this.room, others = this.parts.filter((q) => q !== old); if (d.from > this.keep.level) return `Needs keep level ${d.from}`; const c = this.partPrice(p, old).cost, money = this.can(c) ? null : `Not enough ${this.lacks(c)}`;
    if (typeOf(p.kind) === 'crown') return this.crown?.kind === p.kind ? 'Already up there' : this.crown && this.crown.built < 1 ? 'Still going up' : money;
    if (!old && r.used >= r.have) return this.keep.level < 5 ? 'Raise the keep for more' : 'The keep is full'; if (old && old.built < 1) return 'Still going up'; const t = tidy(p, this.keep.level); if (Math.abs(t.w - p.w) > 0.01 || Math.abs(t.d - p.d) > 0.01 || t.floors !== p.floors) return 'Needs a bigger keep';
    return buried(p, others) ? 'Two parts in one place' : !joined([...others, p]) ? (old && !joined(others) ? 'Another part leans on it' : 'Must touch the keep') : this.whyNoGround(p) ?? money;
  }
  /** Puts up a part, or changes one that stands. */
  putPart(p: Shape, old: Part | null = null): Part | null {
    if (this.whyNotPart(p, old)) return null; const crown = typeOf(p.kind) === 'crown', { cost, back } = this.partPrice(p, old), was = crown ? this.crown : null; this.pay(cost); this.gain(back); if (was) this.gain(this.partWorth(was)); const { kind, x, z, ry, w, d, floors } = p, u = units(p);
    if (old) { const n = units(old), paid = plus(old.paid, cost); for (const r of RES) if (back[r]) paid[r] = Math.max(0, (paid[r] ?? 0) - back[r]! * (old.fresh ? 1 : 2)); Object.assign(old, { x, z, ry, w, d, floors, paid, done: Math.min(old.done, u), built: u > n + 0.01 ? Math.max(0.25, Math.min(0.85, n / u)) : 0.7 }); this.setParts([...this.parts]); this.events.push({ k: 'part', id: old.id }); return old; }
    const q: Part = { id: crown ? TOP : Math.max(0, ...this.parts.map((o) => o.id)) + 1, kind, x, z, ry, w, d, floors, done: kind === 'roof' ? 1 : 0, built: kind === 'roof' ? 1 : 0, fresh: true, paid: { ...cost } }; this.setParts([...this.parts.filter((o) => o !== was), q]); this.events.push({ k: 'part', id: q.id }); return q;
  }
  /** A new part of this kind in the first good place, looking from this side of the keep (an angle, 0 is the front). */
  offerPart(kind: PartKind, from = 0): Shape | null {
    if (typeOf(kind) === 'crown') return { kind, x: 0, z: 0, ry: 0, w: 0, d: 0, floors: 1 }; const wing = typeOf(kind) === 'wing', w = wing ? HALL.w : TOWER.r * 2, d = wing ? HALL.d : w, Q = Math.PI / 2; let best: Shape | null = null, low = 1e9;
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, corner = i % 4 === 2, side = i % 4 === 0; for (const far of [6.4, 10, 24]) { const p = cling({ kind, x: Math.sin(a) * far, z: Math.cos(a) * far, ry: wing ? Math.round(a / Q) * Q : 0, w, d, floors: 1 }, this.parts), turn = Math.abs(Math.atan2(Math.sin(a - from), Math.cos(a - from))), v = turn + ((wing ? side : corner) ? 0 : 1.2) + Math.hypot(p.x, p.z) * 0.35; if (v < low && !buried(p, this.parts) && joined([...this.parts, p]) && !this.whyNoGround(p)) { low = v; best = p; } } }
    return best;
  }
  partWorth(p: Part): Bag { return times(p.paid, p.fresh || this.guests.includes('architect') ? 1 : 0.5); }
  whyNotDrop(p: Part): string | null { return p.id === TOP || !this.parts.includes(p) ? 'It stays' : joined(this.parts.filter((q) => q !== p)) ? null : 'Another part leans on it'; }
  dropPart(p: Part): boolean { if (this.whyNotDrop(p)) return false; this.gain(this.partWorth(p)); this.setParts(this.parts.filter((q) => q !== p)); this.events.push({ k: 'part', id: p.id }); return true; }
  /** The keep with other parts: its ground and its strength follow, and whoever stood there steps aside. */
  setParts(parts: Part[]) {
    const k = this.keep, f = k.hp / k.max; this.stamp(k, false); k.parts = parts; this.stamp(k, true); this.clearTrees(k); this.dirty = true; k.max = this.strength(k); k.hp = k.max * f;
    for (const m of [...this.men, ...this.squads]) if (this.gap(k, m.x, m.z) < 0.5) { const a = Math.atan2(m.x - k.x, m.z - k.z); let l = Math.hypot(m.x - k.x, m.z - k.z); while (l < 60 && this.gap(k, k.x + Math.sin(a) * l, k.z + Math.cos(a) * l) < 1.5) l += 0.5; m.x = k.x + Math.sin(a) * l; m.z = k.z + Math.cos(a) * l; }
  }
  /** From the frame of the keep to the world, and back. */
  outward(x: number, z: number): [number, number] { const k = this.keep, c = Math.cos(k.ry), s = Math.sin(k.ry); return [k.x + x * c + z * s, k.z - x * s + z * c]; }
  inward(x: number, z: number): [number, number] { const k = this.keep, c = Math.cos(k.ry), s = Math.sin(k.ry), dx = x - k.x, dz = z - k.z; return [dx * c - dz * s, dx * s + dz * c]; }
  private bowT = 0;
  private partsTick(dt: number, day: boolean) {
    const k = this.keep; if (k.ruin) return;
    for (const p of this.parts) if (p.built < 1 && k.built >= 1) { p.built = Math.min(1, p.built + (dt / (4 + 4 * Math.min(14, units(p)))) * (day ? 1 : 0.5) * this.hands); if (p.built >= 1) { const f = k.hp / k.max; p.done = units(p); k.max = this.strength(k); k.hp = k.max * f; this.dirty = true; this.events.push({ k: 'part', id: p.id, done: true }); } }
    // archers in the round towers
    const bows = this.part('round'); if (!bows || (this.bowT -= dt) > 0) return; this.bowT = 0.25;
    const near = this.foes.filter((f) => !f.dead && Math.hypot(f.x - k.x, f.z - k.z) < BOWS.reach).sort((a, b) => Math.hypot(a.x - k.x, a.z - k.z) - Math.hypot(b.x - k.x, b.z - k.z)).slice(0, 4); if (!near.length) return; this.bowT = BOWS.every;
    let i = 0; for (const p of this.parts) if (p.kind === 'round') { const n = Math.round(p.done), [x, z] = this.outward(p.x, p.z), y = this.land.y(k.x, k.z) + BASE[k.level - 1] + p.floors * TOWER.floor + TOWER.foot; for (let j = 0; j < n; j++) this.shoot('arrow', false, x, y + 0.6, z, near[i++ % near.length], null, BOWS.dmg * this.power * this.bookish, 'pierce', { delay: (j % 8) * 0.12 + (p.id % 5) * 0.05 }); if (n) this.events.push({ k: 'shoot', what: 'arrow', x, y, z }); }
  }
  /** What the library teaches the towers. */
  get bookish() { return 1 + this.part('library') / 100; }
  /** Every wall and gate joined to this one. */
  linked(s: Struct): Struct[] {
    const seen = new Set<number>([s.id]), out = [s], q = [s];
    while (q.length) { const w = q.pop()!; for (const p of [w.a, w.b]) for (const o of this.wallsAt(p)) if (!seen.has(o.id)) { seen.add(o.id); out.push(o); q.push(o); } }
    return out;
  }
  /** What pulling it down gives back. */
  worth(s: Struct): Bag { return times(s.paid, s.ruin ? 0.15 : s.fresh ? 1 : (this.guests.includes('architect') ? 1 : 0.5) * (s.hp / s.max)); }
  sell(s: Struct) { if (s.type === 'keep') return; this.gain(this.worth(s)); if (s.kind === 'barracks' || s.kind === 'archery') for (const q of this.squads.filter((o) => o.home === s.id)) this.disband(q, false); this.drop(s, true); this.events.push({ k: 'posts' }); }
  private drop(s: Struct, tidy: boolean) {
    this.structs.delete(s.id); if (!s.ruin) this.stamp(s, false); this.dirty = true; this.events.push({ k: 'gone', s });
    if (tidy) for (const p of [s.a, s.b, s.post]) if (p && !this.wallsAt(p).length) { const t = this.towerAt(p); if (t) t.post = 0; this.posts.delete(p); }
  }
  rebuildCost(s: Struct): Bag { return times(s.paid, 0.5); }
  rebuild(s: Struct, free = false): boolean {
    const c = free ? {} : this.rebuildCost(s); if (!s.ruin || !this.can(c)) return false;
    this.pay(c); s.ruin = false; s.built = 0.2; s.hp = s.max * 0.3; s.burn = 0; this.stamp(s, true); this.dirty = true; this.events.push({ k: 'change', s }); return true;
  }
  get ruins(): Struct[] { return [...this.structs.values()].filter((s) => s.ruin); }

  // ---- one step back
  private steps: Step[] = [];
  get undoable() { return this.phase === 'day' && this.steps.length > 0; }
  /** Does something to the castle and remembers how it was before. */
  remember<T>(act: () => T): T {
    const copy = (s: Struct): Struct => ({ ...s, mastery: s.mastery, paid: { ...s.paid }, ...(s.parts ? { parts: s.parts.map((p) => ({ ...p, paid: { ...p.paid } })) } : {}) }), sign = (s: Struct) => `${s.level} ${s.mastery} ${s.ruin} ${s.post} ${s.a} ${s.b} ${s.parts?.map((p) => `${p.id}${p.kind}${p.x},${p.z},${p.ry},${p.w},${p.d},${p.floors}`).join('|') ?? ''}`;
    const structs = new Map([...this.structs.values()].map((s) => [s.id, copy(s)])), posts = [...this.posts.values()].map((p) => ({ ...p })), res = { ...this.res }, trees = this.land.trees.map((t) => t.alive), squads = this.squads;
    const out = act(); if (this.phase !== 'day') return out;
    const came: number[] = [], were: Struct[] = []; for (const s of this.structs.values()) { const o = structs.get(s.id); if (!o) came.push(s.id); else if (sign(o) !== sign(s)) were.push(o); }
    const gone = [...structs.values()].filter((s) => !this.structs.has(s.id)); if (!came.length && !were.length && !gone.length) return out;
    const back = { ...res }; for (const r of RES) back[r] = res[r] - this.res[r];
    this.steps.push({ came, gone, were, posts, back, trees: trees.flatMap((a, i) => (a && !this.land.trees[i].alive ? [i] : [])), squads: squads.filter((q) => !this.squads.includes(q)) }); if (this.steps.length > 120) this.steps.shift(); return out;
  }
  /** Takes the last step back, money and trees included. Says why when it cannot. */
  undo(): string | null {
    const t = this.steps[this.steps.length - 1]; if (!t || this.phase !== 'day') return 'Nothing to take back';
    if (this.squads.some((q) => t.came.includes(q.home))) return 'Soldiers live there now'; const short = this.yard ? undefined : RES.find((r) => this.res[r] + t.back[r] < -0.01); if (short) return `Not enough ${short}`;
    this.steps.pop(); if (!this.yard) for (const r of RES) this.res[r] += t.back[r];
    for (const id of t.came) { const s = this.structs.get(id); if (s) this.drop(s, false); }
    for (const o of t.were) { const s = this.structs.get(o.id)!; if (s.type === 'keep' || o.ruin !== s.ruin) { if (!s.ruin) this.stamp(s, false); Object.assign(s, o); if (!s.ruin) this.stamp(s, true); } else Object.assign(s, o); this.events.push({ k: 'change', s }); }
    this.posts.clear(); for (const p of t.posts) this.posts.set(p.id, p);
    for (const s of t.gone) { this.structs.set(s.id, s); if (!s.ruin) this.stamp(s, true); this.events.push({ k: 'add', s }); }
    for (const q of t.squads) { this.squads.push(q); for (const m of q.men) if (!this.men.includes(m)) this.men.push(m); }
    for (const i of t.trees) this.land.trees[i].alive = true; if (t.trees.length) this.events.push({ k: 'trees' });
    this.dirty = true; this.events.push({ k: 'posts' }); return null;
  }
  /** What the scouts would say if these walls and towers stood already. Leaves no trace. */
  imagine<T>(list: { type: 'tower' | 'wall'; kind: Struct['kind']; level: number; x: number; z: number; to?: [number, number] }[], ask: () => T): T {
    const occ = this.nav.occ.slice(), was = [this.foeFlow, this.flowAge, this.dirty] as const, ids: number[] = [], ends: number[] = []; let id = this.nextId + 1000;
    for (const q of list) {
      const s: Struct = { id: id++, type: q.type, kind: q.kind, level: q.level, look: 0, x: q.x, z: q.z, ry: 0, a: 0, b: 0, post: 0, hp: 1, max: 1, built: 1, ruin: false, fresh: true, paid: {}, cool: 0, aim: 0, stun: 0, burn: 0, kills: 0, yield: 1 };
      if (q.to) { s.a = id++; s.b = id++; this.posts.set(s.a, { id: s.a, x: q.x, z: q.z }); this.posts.set(s.b, { id: s.b, x: q.to[0], z: q.to[1] }); ends.push(s.a, s.b); s.x = (q.x + q.to[0]) / 2; s.z = (q.z + q.to[1]) / 2; }
      s.hp = s.max = this.strength(s); this.structs.set(s.id, s); ids.push(s.id); this.stamp(s, true);
    }
    this.dirty = true;
    try { return ask(); } finally { for (const i of ids) this.structs.delete(i); for (const i of ends) this.posts.delete(i); this.nav.occ.set(occ); [this.foeFlow, this.flowAge, this.dirty] = was; }
  }

  // ---- squads
  /** The buildings where soldiers live, finished and standing. */
  private get homes(): Struct[] { return [...this.structs.values()].filter((s) => (s.kind === 'barracks' || s.kind === 'archery') && !s.ruin && s.built >= 1); }
  roomIn(s: Struct): { have: number; used: number } { return { have: s.level + (s.kind === 'barracks' ? 1 : 0), used: this.squads.filter((q) => q.home === s.id).length }; }
  /** What must still be built before these can be trained in this place (or anywhere). */
  whyNotTrain(kind: SquadKind, at?: Struct): string | null {
    const t = TRAIN[kind];
    if (t.needs && this.best(t.needs[0]) < t.needs[1]) return `Needs ${t.needs[0] === 'smith' ? 'a smithy' : 'an archery range'}${t.needs[1] > 1 ? `, level ${t.needs[1]}` : ''}`;
    if (!(at ? [at] : this.homes).some((h) => t.at.includes(h.kind as 'barracks') && (h.kind !== 'barracks' || h.level >= (t.level ?? 1)))) return `Needs barracks${t.level ? `, level ${t.level}` : ''}`;
    return null;
  }
  whyNotSquad(kind: SquadKind, at?: Struct): string | null {
    const p = this.people, d = TROOPS[kind], t = this.whyNotTrain(kind, at); if (!this.has.has(`squad:${kind}`)) return 'Not won yet'; if (t) return t;
    if (!this.freeHome(kind, at)) return `No room. ${at && at.level > 2 ? 'Build another.' : `Raise the ${at?.kind === 'archery' ? 'range' : 'barracks'}.`}`;
    if (p.used + 3 > p.have) return 'Not enough people. Build a house.'; return this.can(d.cost) ? null : `Not enough ${this.lacks(d.cost)}`;
  }
  private freeHome(kind: SquadKind, at?: Struct): Struct | undefined { return (at ? [at] : TRAIN[kind].at.flatMap((k) => this.homes.filter((h) => h.kind === k))).find((h) => { const r = this.roomIn(h); return r.used < r.have && !this.whyNotTrain(kind, h); }); }
  hire(kind: SquadKind, at?: Struct): Squad | null {
    if (this.whyNotSquad(kind, at)) return null;
    const home = this.freeHome(kind, at)!;
    this.pay(TROOPS[kind].cost);
    // a place of their own in front of the barracks: never on top of another squad
    const c = Math.cos(home.ry), n = Math.sin(home.ry); let px = 0, pz = 0;
    for (const [u, v] of [[0, 9], [7, 9], [-7, 9], [0, 16], [7, 16], [-7, 16], [14, 9], [-14, 9], [0, 23]]) { px = home.x + u * c + v * n; pz = home.z - u * n + v * c; const cell = this.nav.open(px, pz, 1); if (cell >= 0 && !this.squads.some((o) => Math.hypot(o.x - px, o.z - pz) < 6)) break; }
    const q: Squad = { id: this.nextId++, kind, x: px, z: pz, wall: 0, men: [], home: home.id, level: 1, ry: home.ry };
    this.squads.push(q); this.fill(false); this.order(q, q.x, q.z); return q;
  }
  disband(q: Squad, refund = true) { if (q.kind === 'hero') return; if (refund) this.gain(times(TROOPS[q.kind].cost, 0.4)); this.squads = this.squads.filter((o) => o !== q); this.men = this.men.filter((m) => m.squad !== q); }
  /** Bring every squad back to full strength. */
  private fill(all: boolean) {
    for (const q of this.squads) {
      const d = TROOPS[q.kind], h = this.structs.get(q.home) ?? this.keep; q.men = q.men.filter((m) => !m.dead);
      while (q.men.length < d.count) { const slot = [...Array(d.count).keys()].find((i) => !q.men.some((m) => m.slot === i))!, m = this.unit(false, q.kind, d, h.x + Math.sin(h.ry) * (h === this.keep ? this.size(h)[1] / 2 + 3 : 11) + this.rnd() * 2 - 1, h.z + Math.cos(h.ry) * (h === this.keep ? this.size(h)[1] / 2 + 3 : 11) + this.rnd() * 2 - 1); m.squad = q; m.slot = slot; q.men.push(m); this.men.push(m); if (q.kind === 'hero') { m.max = m.hp = d.hp * (1 + (this.level - 1) * 0.12 + (this.keep.level - 1) * 0.15); m.dmgK = 1 + (this.level - 1) * 0.1 + (this.keep.level - 1) * 0.12; } }
      for (const m of q.men) { m.hp = m.max; if (all) { const p = this.slot(m); m.x = p.x; m.z = p.z; } }
    }
  }
  /** Send a squad somewhere. Bowmen sent to a wall climb it. */
  order(q: Squad, x: number, z: number) {
    q.wall = 0;
    if (q.kind === 'archer') for (const s of this.structs.values()) if ((s.type === 'wall') && !s.ruin && s.built >= 1 && this.gap(s, x, z) < 2) { q.wall = s.id; x = s.x; z = s.z; break; }
    if (!q.wall) { const c = this.nav.open(x, z, 12); if (c >= 0 && this.nav.occ[cellAt(x, z)]) { x = cellX(c); z = cellZ(c); } }
    q.x = clamp(x, -120, 120); q.z = clamp(z, -120, 120); q.ry = Math.atan2(q.x, q.z); this.squadFlow.delete(q.id);
    for (const m of q.men) { m.mark = null; m.think = 0; }
  }
  slot(m: Unit): { x: number; z: number; up: number } {
    const q = m.squad!, w = q.wall ? this.structs.get(q.wall) : null, n = TROOPS[q.kind].count;
    if (w && !w.ruin) { const [ax, az, bx, bz] = this.ends(w), t = (m.slot + 1) / (n + 1), L = Math.hypot(bx - ax, bz - az), ox = -(bz - az) / L, oz = (bx - ax) / L, x = ax + (bx - ax) * t, z = az + (bz - az) * t, d = WALL[w.level as 1], in_ = w.level === 1 ? -1.1 : 0.1; return { x: x + ox * in_, z: z + oz * in_, up: this.land.y(x, z) + d.walk }; }
    const row = Math.min(n, q.kind === 'knight' ? 2 : 3), gapX = q.kind === 'knight' ? 2.4 : 1.7, i = m.slot % row, j = Math.floor(m.slot / row), u = n === 1 ? 0 : (i - (row - 1) / 2) * gapX, v = -j * gapX, c = Math.cos(q.ry), s = Math.sin(q.ry);
    return { x: q.x + u * c + v * s, z: q.z - u * s + v * c, up: 0 };
  }

  // ------------------------------------------------------------ the attack to come
  unit(foe: boolean, kind: Unit['kind'], def: FighterDef, x: number, z: number): Unit {
    return { id: this.nextId++, foe, kind, def, hp: def.hp, max: def.hp, x, z, y: this.land.floor(x, z), vx: 0, vz: 0, yaw: Math.atan2(-x, -z) + (foe ? 0 : Math.PI), act: 'idle', t: this.rnd() * 3, struck: false, cool: this.rnd(), mark: null, goal: null, think: this.rnd() * 0.4, slow: 0, slowT: 0, freeze: 0, burn: 0, burnD: 0, rage: 0, flash: 0, shield: 0, squad: null, slot: 0, up: 0, fly: 0, pitch: 0, dead: false, seed: this.rnd() * 10, front: 0, worth: (def as FoeDef).worth ?? 0, dmgK: 1, boss: null, inside: false, stuck: 0 };
  }
  makePlan(n: number): Plan {
    const d = this.def, r = mulberry(this.level * 131 + n * 17 + this.seed), last = n >= d.attacks && (n === d.attacks || (n - d.attacks) % 5 === 0), guest = d.guest?.at === n ? d.guest.boss : null, gates = this.land.map.gates.map((_, i) => i);
    if (this.yard) return { n, fronts: gates, hidden: 0, pulses: [], count: {}, boss: null, last: false, night: 'clear', answers: [], veiled: false, set: null };
    const answers = this.answers.map((a) => a.id), heavy = ['ram', 'catapult', 'troll'], air = ['gargoyle', 'wraith', 'spider'], sets: SetPiece[] = []; let set: SetPiece | null = null;
    if (this.level && n % 3 === 0 && !last && !guest) { const p = d.pool.filter((q) => q[1] <= n); if (p.some((q) => heavy.includes(q[0]))) sets.push('siege'); if (p.some((q) => q[0] === 'gargoyle')) sets.push('sky'); if (!sets.length || r() < 0.4) sets.push('rush'); set = sets[Math.floor(r() * sets.length)]; }
    let k = 1; for (const [from, c] of d.fronts) if (n >= from) k = c; if (this.plans.includes('road')) k = n <= d.attacks / 2 ? 1 : k + 1;
    k = Math.min(k, gates.length);
    const fronts: number[] = [];
    // the main blow falls where the walls are thinnest, more often the sharper the enemy
    if (n > 1 && (r() < d.cunning || answers.includes('flank') || this.plans.includes('fires'))) { const w = this.routes(gates).filter((q) => q.pts.length).sort((a, b) => a.guard - b.guard)[0]; if (w) fronts.push(w.front); }
    if (n === 1) fronts.push(0);
    while (fronts.length < k) { const g = gates[Math.floor(r() * (n <= 3 ? Math.min(gates.length, 2) : gates.length))]; if (!fronts.includes(g)) fronts.push(g); else if (fronts.length >= Math.min(gates.length, n <= 3 ? 2 : 9)) break; }
    if (this.told?.n === n && this.told.fronts.every((f) => gates.includes(f))) fronts.splice(0, 9, ...this.told.fronts);
    const night: NightKind = n < 3 || last || guest ? 'clear' : (['clear', 'clear', 'clear', 'blood', 'fog', 'storm'] as NightKind[])[Math.floor(r() * 6)];
    let budget = d.size * Math.pow(d.grow, Math.min(n, d.attacks) - 1) * Math.pow(1.04, Math.max(0, n - d.attacks)) * (answers.some((a) => ANSWERS[a].blunts) ? 0.85 : 1) * (set ? 0.9 : 1) * (last || guest ? 0.75 : 1) * (night === 'blood' ? 1.33 : 1);
    const pool = d.pool.filter((p) => p[1] <= n), count: Plan['count'] = {}, list: FoeKind[] = [];
    // the newest face always shows itself
    const fresh = d.pool.filter((p) => p[1] === n).map((p) => p[0]);
    for (const f of fresh) { const c = Math.max(1, Math.min(3, Math.floor((budget * 0.3) / FOES[f].worth))); for (let i = 0; i < c && budget > FOES[f].worth * 0.7; i++) { list.push(f); budget -= FOES[f].worth; } }
    // an answer takes the place of others, it never comes on top
    if (answers.includes('sappers')) { const c = Math.max(1, Math.min(14, Math.floor((budget * 0.25) / FOES.sapper.worth))); for (let i = 0; i < c; i++) list.push('sapper'); budget -= c * FOES.sapper.worth; }
    // two or three themes a night, not a bit of everything
    let theme = [...pool].sort((a, b) => r() / a[2] - r() / b[2]).slice(0, n < 3 ? 2 : 3 + (n > 7 ? 1 : 0));
    if (set === 'siege' || set === 'sky') { const those = set === 'siege' ? heavy : air, main = pool.filter((p) => those.includes(p[0])), rest = theme.filter((p) => !those.includes(p[0])); theme = [...main, ...(rest.length ? rest : pool.slice(0, 1)).slice(0, 2)]; }
    for (let g = 0; budget > 0.6 && list.length < 170 && g < 900; g++) { const sum = theme.reduce((s, p) => s + p[2], 0); let q = r() * sum, i = 0; while (i < theme.length - 1 && (q -= theme[i][2]) > 0) i++; const f = theme[i][0]; if (FOES[f].worth > budget + 1) { if (budget < 1.2) break; list.push(theme.some((p) => FOES[p[0]].worth <= budget) ? theme.find((p) => FOES[p[0]].worth <= budget)![0] : pool[0][0]); budget -= FOES[list[list.length - 1]].worth; continue; } list.push(f); budget -= FOES[f].worth; }
    for (const f of list) count[f] = (count[f] ?? 0) + 1;
    // light feet first, heavy things behind; later pulses may come from another side
    list.sort((a, b) => FOES[b].speed - FOES[a].speed + (r() - 0.5) * 3);
    const waves = Math.max(fronts.length, Math.min(6, 2 + Math.floor(n / 3))), per = Math.ceil(list.length / waves), pulses: Pulse[] = [];
    for (let i = 0; i < waves; i++) { const units = list.slice(i * per, (i + 1) * per); if (units.length) pulses.push({ at: i * (15 + r() * 6) * (set === 'rush' ? 0.3 : 1), front: answers.includes('flank') && i % 3 === 1 ? fronts[0] : fronts[i % fronts.length], units }); }
    if (last) pulses.push({ at: waves * 14 + 6, front: fronts[0], units: [n === d.attacks || !this.level ? d.boss : LEVELS[Math.floor(r() * 10)].boss] });
    else if (guest) pulses.push({ at: waves * 14 + 6, front: fronts[0], units: [guest] });
    const open = this.eyes || this.talks === n, plan: Plan = { n, fronts, hidden: fronts.length > 1 && n > 4 && !open ? fronts.length - 1 : 0, pulses, count, boss: last || guest ? pulses[pulses.length - 1].units[0] : null, last, night, answers, veiled: this.rank > 1 && answers.length > 1 && !open, set };
    if (this.fewer?.n === n) this.cut(plan, this.fewer.k);
    return plan;
  }

  /** The way an attack would take from each road, and how well it is watched. */
  routes(fronts: number[]): Route[] {
    const w = this.plan?.n ?? 1, flow = this.enemyFlow(true), out: Route[] = [];
    const wave = this.def.size * Math.pow(this.def.grow, Math.min(w, this.def.attacks) - 1) * 46 * this.def.strong;
    for (const f of fronts) {
      const g = this.land.map.gates[f], pts: [number, number][] = []; let c = this.nav.open(g.x, g.z, 16), breach: Struct | null = null, secs = 0, guard = 0;
      for (let i = 0; i < 260 && c >= 0; i++) {
        const x = cellX(c), z = cellZ(c), o = this.nav.occ[c]; pts.push([x, z]);
        const s = o ? this.structs.get(o) : null;
        if (s && !s.ruin && s !== this.keep && (s.type === 'wall' || s.type === 'gate') && !breach) { breach = s; secs = s.hp / 90; guard += this.watch(x, z, s) * secs; }
        guard += this.watch(x, z) * 0.75;
        const nx = flow.next[c]; if (nx === c || nx < 0) break; c = nx;
      }
      const need = this.yard ? YARD_NEED : this.level ? (wave / Math.max(1, Math.min(fronts.length, this.plan?.fronts.length || 1))) * 1.05 : 1150, // the lesson judges the castle, not the five goblins
        q = guard / need;
      out.push({ front: f, pts, guard, need, grade: q < 0.22 ? 0 : q < 0.6 ? 1 : q < 1.1 ? 2 : 3, breach });
    }
    return out;
  }
  /** Harm a second that towers and bowmen could do at a spot. */
  watch(x: number, z: number, _near?: Struct): number {
    let d = 0; const y = this.land.y(x, z);
    for (const s of this.structs.values()) if (s.type === 'tower' && !s.ruin) { const l = TOWERS[s.kind as TowerKind].levels[s.level - 1], r = Math.hypot(s.x - x, s.z - z); if (r < this.reach(s, y) && r > (l.min ?? 0)) d += dps(s); }
    for (const q of this.squads) { const r = Math.hypot(q.x - x, q.z - z); if (q.kind === 'archer' ? r < 24 : r < 9) d += TROOPS[q.kind].dmg / TROOPS[q.kind].every * q.men.length * 0.7; }
    if (Math.hypot(this.keep.x - x, this.keep.z - z) < BOWS.reach) d += (this.part('round') * BOWS.dmg) / BOWS.every;
    return d * this.power * this.bookish;
  }
  reach(s: Struct, y: number) { const l = TOWERS[s.kind as TowerKind].levels[s.level - 1]; return (l.range + (this.level ? 0 : 9)) * (1 + clamp((this.land.y(s.x, s.z) - y) * 0.014, -0.1, 0.28)) * (this.nightKind === 'fog' && this.phase === 'night' && !this.eyes ? 0.8 : 1) * (s.mastery === 'bellows' && s.level > 2 ? 1.4 : 1); }
  /** Nothing is hidden from you, not even in fog. */
  get eyes() { return this.guests.includes('falconer') || this.plans.includes('fires'); }

  private enemyFlow(fresh = false): Flow {
    if (!fresh && this.foeFlow && !(this.dirty && this.flowAge > 0.8) && this.flowAge < 6) return this.foeFlow;
    if (fresh && this.foeFlow && !this.dirty) return this.foeFlow;
    const d = this.danger, n = Math.max(1, this.attack);
    d.fill(0);
    for (const s of this.structs.values()) if (s.type === 'tower' && !s.ruin && s.built >= 1) {
      const r = TOWERS[s.kind as TowerKind].levels[s.level - 1].range, k = 0.42 * this.def.cunning * (0.7 + s.level * 0.3), i0 = Math.floor((s.x - r + HALF) / CELL), i1 = Math.ceil((s.x + r + HALF) / CELL), j0 = Math.floor((s.z - r + HALF) / CELL), j1 = Math.ceil((s.z + r + HALF) / CELL);
      for (let j = Math.max(0, j0); j <= Math.min(N - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(N - 1, i1); i++) { const c = j * N + i; if (Math.hypot(cellX(c) - s.x, cellZ(c) - s.z) < r) d[c] += k; }
    }
    const crew = 60 + n * 14 + this.level * 14, goals: number[] = [];
    const [w] = this.size(this.keep);
    for (let c = 0; c < N * N; c++) if (this.nav.occ[c] === this.keep.id) goals.push(c);
    void w;
    const f = this.nav.flow(goals, (id) => { const s = this.structs.get(id); if (!s || s.ruin) return 0; return ((s.hp / crew) * 2.4) / 1.5 + (s.type === 'wall' ? 3 : s.type === 'gate' ? 1.5 : 7); }, d);
    this.foeFlow = f; this.flowAge = 0; this.dirty = false;
    this.climbFlow ??= this.nav.flow(goals, () => 0, null, this.nav.rough);
    return f;
  }

  // ------------------------------------------------------------ turning of the days
  /** Stone at dawn for whoever calls them early. */
  get dare() { return this.free || this.held || this.phase !== 'day' ? 0 : Math.round(this.clock * 0.5); }
  get bold() { return this.dare > 0 && this.level > 0 && this.clock > this.dayLen * 0.4; }
  /** Promised for this dawn. */
  early = 0;
  /** Call the attack now; what is left of the day comes back as stone, once the night is held. */
  horn(): number { if (this.phase !== 'day') return 0; this.eager = this.bold; this.early = this.dare; this.clock = 0; return this.early; }
  private setPhase(p: Phase) { this.phase = p; this.since = 0; this.events.push({ k: 'phase', phase: p }); }
  private dusk() { for (const q of this.stakes) Object.assign(q, this.across(q.front)); if (this.offer.length) this.spoil(this.offer[0]); this.harmed = { pierce: 0, heavy: 0, magic: 0 }; this.midnight = false; this.lostAt = this.stats.lostWalls; this.nightKind = this.plan.night; this.pulses = this.plan.pulses.map((p) => ({ ...p, units: [...p.units] })); for (const s of this.structs.values()) s.fresh = false; for (const p of this.parts) p.fresh = false; this.steps = []; this.setPhase('dusk'); this.dirty = true; }
  private dawn() {
    this.stats.nights++; const bonus = this.nightKind === 'blood' ? 2 : 1;
    this.tribute = { gold: Math.round((40 + this.attack * 14 + this.level * 10 + this.splendour * 0.55) * bonus), wood: Math.round((30 + this.attack * 6) * bonus), stone: Math.round((30 + this.attack * 8) * bonus) + this.early, ...(this.has.has('build:arcanum') ? { essence: Math.round((4 + this.attack) * bonus) } : {}) };
    this.early = 0; this.gain(this.tribute); this.nightKind = 'clear'; this.shots = []; this.zones = []; this.graves = []; this.foes = this.foes.filter((f) => f.dead);
    const met = this.plan.answers.length, soon = this.eager; this.eager = false; this.attack++; this.study(); this.bounty = met; this.told = null; this.stakes = []; this.plan = this.makePlan(this.attack); this.clock = this.dayLen = this.def.day + 7; this.dirty = true; this.fill(false); this.spread(soon); this.ask();
    this.setPhase('dawn');
  }
  /** They look at what killed them and come back differently: one answer, on Legend two. It fades when you change. */
  private study() {
    const n = this.attack, d = this.def, over = n - d.attacks, max = !this.level ? 0 : over > 0 ? Math.min(3, 1 + this.rank + Math.floor(over / 4)) : this.rank > 1 ? 2 : this.rank ? 1 : n > d.attacks / 2 ? 1 : 0;
    const h = this.harmed, sum = Math.max(1, h.pierce + h.heavy + h.magic), v: Record<Answer, number> = { shields: h.pierce / sum / 0.5, loose: h.heavy / sum / 0.56, hexed: h.magic / sum / 0.5, sappers: 0, flank: 0 };
    if (this.stats.lostWalls === this.lostAt && [...this.structs.values()].filter((s) => s.type === 'wall' && !s.ruin).length >= 7) v.sappers = 1.02;
    const g = this.routes(this.land.map.gates.map((_, i) => i)).filter((q) => q.pts.length).map((q) => q.guard / q.need).sort((a, b) => a - b); if (g.length > 1 && g[g.length - 1] > 0.5) v.flank = Math.min(1.3, g[g.length - 1] / Math.max(0.05, g[0]) / 3);
    for (const a of this.answers) a.left = v[a.id] >= 1 ? 2 : a.left - 1;
    this.answers = this.answers.filter((a) => a.left > 0).sort((a, b) => v[b.id] - v[a.id]).slice(0, max);
    for (const id of (Object.keys(v) as Answer[]).filter((k) => v[k] >= 1 && !this.answers.some((a) => a.id === k)).sort((a, b) => v[b] - v[a])) if (this.answers.length < max) this.answers.push({ id, left: 2 });
  }
  /** What they left behind: choose one. */
  private spread(more: boolean) {
    this.offer = []; if (!this.level) return; const r = mulberry(this.seed * 7 + this.attack * 101), l = Object.keys(SPOILS).map((id) => ({ id, w: SPOILS[id].weight(this) })).filter((q) => q.w > 0), n = 2 + (more ? 1 : 0) + (this.guests.includes('bard') ? 1 : 0);
    while (this.offer.length < n && l.length) { let q = r() * l.reduce((a, b) => a + b.w, 0), i = 0; while (i < l.length - 1 && (q -= l[i].w) > 0) i++; this.offer.push(l.splice(i, 1)[0].id); }
  }
  spoil(id: string): boolean { if (!this.offer.includes(id)) return false; this.offer = []; SPOILS[id].take(this); this.dirty = true; return true; }
  /** The splendour at which the next guest asks to stay. */
  get mark(): number | null { return this.level && !this.yard && this.guests.length < MARKS.length ? Math.round(this.def.splendour * MARKS[this.guests.length] * (this.plans.includes('abbey') ? 0.67 : 1)) : null; }
  private ask() { const m = this.mark; if (this.asking.length || m === null || this.splendour < m) return; const r = mulberry(this.seed * 13 + this.guests.length * 57 + this.level), l = Object.keys(GUESTS).filter((g) => !this.guests.includes(g)); while (this.asking.length < 2 && l.length) this.asking.push(l.splice(Math.floor(r() * l.length), 1)[0]); }
  welcome(id: string): boolean { if (!this.asking.includes(id)) return false; this.asking = []; this.guests.push(id); if (id === 'falconer') { this.plan.hidden = 0; this.plan.veiled = false; } this.dirty = true; return true; }
  /** What the plans you brought change on the first morning. */
  private opening() {
    const has = (p: string) => this.plans.includes(p); if (!this.plans.length) return; const res = { ...this.res }; this.res = { gold: 9e9, wood: 9e9, stone: 9e9, essence: 9e9 };
    const settle = (kind: FeatureKind) => { for (let i = 0; i < 400; i++) { const a = this.keep.ry + i * 2.4, r = 20 + i * 0.09, x = this.keep.x + Math.sin(a) * r, z = this.keep.z + Math.cos(a) * r, q = this.buildSpot(kind, x, z); if (!this.whyNotBuild(kind, q.x, q.z, this.keep.ry)) { const s = this.make('build', kind, 1, q.x, q.z, this.keep.ry); s.built = 1; s.hp = s.max; s.fresh = false; return; } } };
    if (has('trade')) settle('market'); if (has('abbey')) settle('chapel');
    if (has('ring')) { const n = 14, at = (i: number): [number, number] => { const a = this.keep.ry + ((i + 0.5) / n) * TAU; return [Math.sin(a) * 31, Math.cos(a) * 31]; }; for (let i = 0; i < n; i++) if (i % 5 !== 4) for (const s of this.addWall(...at(i), ...at(i + 1), 2) ?? []) { this.stamp(s, false); s.ruin = true; s.built = 1; s.hp = 0; s.fresh = false; } }
    if (has('exiles')) for (const k of [-1, 1]) { const a = this.keep.ry + k * 0.7; this.squads.push({ id: 3 + k, kind: 'archer', x: Math.sin(a) * 16, z: Math.cos(a) * 16, wall: 0, men: [], home: 0, level: 1, ry: a }); }
    this.res = res; if (has('hermit')) { this.res.stone *= 0.5; this.res.essence += 160; }
  }
  /** The horn sounded with much of the day left: one spoil more to choose from. */ eager = false;
  tribute: Bag = {};
  private spawn(p: Pulse) {
    const signs = this.plan.answers.filter((a) => ANSWERS[a].blunts), g = this.land.map.gates[p.front], str = this.def.strong * (1 + 0.022 * (this.attack - 1));
    for (const [i, k] of p.units.entries()) {
      const d = FOES[k], a = (i * 2.4) % TAU, r = 2 + Math.sqrt(i) * 2.1, c = this.nav.open(g.x + Math.cos(a) * r, g.z + Math.sin(a) * r, 16), u = this.unit(true, k, d, c >= 0 ? cellX(c) + this.rnd() - 0.5 : g.x, c >= 0 ? cellZ(c) + this.rnd() - 0.5 : g.z);
      const might = (this.def.might ?? 1) * (this.plan.last ? 1 : guestMight(this.level)); u.max = u.hp = d.hp * (d.boss ? might : str); u.dmgK = d.boss ? Math.sqrt(might) : 1 + (str - 1) * 0.6; u.front = p.front; if (signs.length && !d.boss && k !== 'sapper' && i % 2 === 0) u.guard = signs[(i / 2) % signs.length]; u.fly = d.way === 'fly' ? 9 + this.rnd() * 3 : 0; u.freeze = i * 0.06;
      if (d.boss) { u.boss = newBoss(); this.boss = u; this.events.push({ k: 'boss', u }); }
      this.foes.push(u);
    }
    this.events.push({ k: 'horn', front: p.front });
  }
  /** Extra foes called by a boss. */
  call(kind: FoeKind, x: number, z: number, n: number, front = 0) { for (let i = 0; i < n; i++) { const c = this.nav.open(x + (this.rnd() - 0.5) * 8, z + (this.rnd() - 0.5) * 8, 14); if (c < 0) continue; const u = this.unit(true, kind, FOES[kind], cellX(c), cellZ(c)); u.max = u.hp = FOES[kind].hp * this.def.strong; u.worth = 0; u.front = front; u.act = 'roar'; this.foes.push(u); } }

  // ------------------------------------------------------------ one step of time
  step(dt: number) {
    if (this.lost) return;
    this.time += dt; this.since += dt; this.stats.play += dt; this.flowAge += dt;
    if (this.phase === 'day') { if (this.held) { /* the sun stands still */ } else if (!this.free) this.clock -= dt; else if (this.clock > 0) this.clock = 60; if (this.clock <= 0) this.dusk(); }
    else if (this.phase === 'dusk') { if (this.since > 5) this.setPhase('night'); }
    else if (this.phase === 'dawn') { if (this.since > 6) this.setPhase('day'); }
    if (this.phase === 'night') {
      while (this.pulses.length && this.pulses[0].at <= this.since) { this.lastPulse = this.since; this.spawn(this.pulses.shift()!); }
      if (!this.midnight && this.guests.includes('abbess') && this.pulses.length <= this.plan.pulses.length / 2) { this.midnight = true; this.fill(false); this.say('Midnight. The fallen are back on their feet.', 'good'); }
      // sunrise: what is left of an ordinary attack loses heart
      if (!this.pulses.length && !this.boss) { const late = this.since - this.lastPulse; if (late > 105) for (const f of this.foes) if (!f.dead && f.shield === 0 && this.rnd() < dt * 0.35) { f.dead = true; f.act = 'die'; f.t = 0; f.worth = -1; this.events.push({ k: 'die', u: f }); } }
      if (!this.pulses.length && !this.foes.some((f) => !f.dead)) { this.lateT += dt; if (this.lateT > 1.6) { this.lateT = 0; if (this.won && !this.free) { this.free = true; } this.dawn(); } } else this.lateT = 0;
    }
    const inc = this.income; this.gain({ gold: (inc.gold * dt) / 60, wood: (inc.wood * dt) / 60, stone: (inc.stone * dt) / 60, essence: (inc.essence * dt) / 60 });
    if (!this.level && this.phase === 'night' && this.keep.hp < this.keep.max * 0.5) for (const f of this.foes) if (!f.dead && Math.hypot(f.x - this.keep.x, f.z - this.keep.z) < 17) this.hurt(f, f.max * 0.05 * dt, 'magic'); // the cook, the kettles, everyone
    this.standing(dt);
    this.fillHash();
    if (this.foes.length) this.enemyFlow();
    for (const f of this.foes) this.foe(f, dt);
    for (const m of this.men) this.man(m, dt);
    this.fly(dt); this.burnZones(dt); this.powers(dt);
    this.foes = this.foes.filter((f) => !(f.dead && f.t > 6)); this.men = this.men.filter((m) => !(m.dead && m.t > 6));
    for (const g of this.graves) g.t += dt;
    if (this.phase === 'night') this.stats.lowKeep = Math.min(this.stats.lowKeep, this.keep.hp / this.keep.max);
  }

  /** How fast the masons work: in the Yard a thing stands almost as soon as it lands. */
  private get hands() { return (this.time < this.blessed ? 2 : 1) * (this.yard ? 30 : 1); }
  private standing(dt: number) {
    this.partsTick(dt, this.phase !== 'night');
    this.wards = []; for (const s of this.structs.values()) if (s.mastery === 'ward' && s.level > 2 && !s.ruin && s.built >= 1) this.wards.push(s);
    const day = this.phase !== 'night', chapel = [...this.structs.values()].find((s) => s.kind === 'chapel' && !s.ruin && s.built >= 1);
    for (const s of this.structs.values()) {
      if (s.ruin) continue;
      if (s.stun > 0) s.stun -= dt;
      if (s.built < 1) {
        const t = s.type === 'wall' ? 3.2 : s.type === 'keep' ? 34 : s.type === 'tower' ? 6 : s.type === 'gate' ? 5 : BUILDS[s.kind as FeatureKind].group === 'beauty' ? 1.6 : 4.5, k = (dt / t) * (day ? 1 : 0.5) * this.hands * (1 / (1 + (s.level - 1) * 0.25));
        s.built = Math.min(1, s.built + k); s.hp = Math.min(s.max, s.hp + s.max * k);
        if (s.built >= 1) { this.dirty = true; this.events.push({ k: 'built', s }); }
      } else if (day && s.hp < s.max && s.burn <= 0) s.hp = Math.min(s.max, s.hp + s.max * dt * (this.phase === 'dawn' ? 0.09 : 0.03) * (chapel && Math.hypot(chapel.x - s.x, chapel.z - s.z) < 45 ? 1 + chapel.level : 1));
      if (s.burn > 0) { s.burn -= dt * (this.nightKind === 'storm' ? 3 : 1); this.harm(s, 9 * dt * this.def.strong, s.x, s.z, true); if (s.ruin) continue; }
      if (s.type === 'tower' && s.built >= 1 && s.stun <= 0) this.tower(s, dt);
    }
  }

  // ---- towers
  private tower(s: Struct, dt: number) {
    const d = TOWERS[s.kind as TowerKind], l = d.levels[s.level - 1];
    s.cool -= dt; const way = s.level > 2 ? s.mastery : undefined;
    if (way === 'hoardings' && Math.floor(this.time / 1.2) !== Math.floor((this.time - dt) / 1.2)) { const f = this.around(s.x, s.z, 11).filter((o) => !o.dead && o.fly < 2).sort((a, b) => b.hp - a.hp)[0]; if (f) this.shoot('stone', false, s.x, this.land.y(s.x, s.z) + d.shotY[2], s.z, f, null, 95 * this.power * this.bookish, 'heavy', { from: s, splash: 3 }); }
    if (s.cool > 0 && s.kind !== 'ballista' && s.kind !== 'mangonel') return;
    const y0 = this.land.y(s.x, s.z), ty = y0 + d.shotY[s.level - 1], pick: { u: Unit; d: number; v: number }[] = [];
    for (const f of this.foes) {
      if (f.dead || (f.fly > 2 ? !d.air : !d.ground)) continue;
      const r = Math.hypot(f.x - s.x, f.z - s.z); if (r > this.reach(s, f.y - f.fly) + f.def.size || r < (l.min ?? 0)) continue;
      const near = f.fly > 2 ? r * 0.5 : this.foeFlow ? this.foeFlow.dist[Math.max(0, cellAt(f.x, f.z))] : Math.hypot(f.x, f.z);
      let v = -near;
      if (s.kind === 'ballista') v = Math.min(f.hp, 1200) + (f.fly > 2 ? 200 : 0); else if (s.kind === 'ember') v = -r; else if (s.kind === 'mangonel') { v = 0; for (const o of this.around(f.x, f.z, l.splash!)) if (!o.dead && o.fly < 2) v += Math.min(o.hp, l.dmg); }
      if ((f.lit ?? 0) > this.time) v += s.kind === 'mangonel' || s.kind === 'ballista' ? 400 : 60; if (way === 'net' && f.fly > 2) v += 3000;
      if (f.kind === 'shaman' || f.kind === 'sapper') v += 6;
      pick.push({ u: f, d: r, v });
    }
    if (!pick.length) return;
    pick.sort((a, b) => b.v - a.v);
    const m = pick[0].u, want = Math.atan2(m.x - s.x, m.z - s.z);
    if (s.kind === 'ballista' || s.kind === 'mangonel') { s.aim = turn(s.aim, want, dt * 1.9); if (s.cool > 0 || Math.abs(Math.sin((s.aim - want) / 2)) > 0.09) return; } else s.aim = want;
    s.cool = l.every * (0.94 + this.rnd() * 0.12);
    const k = this.power * this.bookish, ox = s.x + Math.sin(want) * 2.4, oz = s.z + Math.cos(want) * 2.4;
    if (s.kind === 'archer') {
      if (way === 'flares') { const f = pick.reduce((a, b) => (b.u.hp > a.u.hp ? b : a)).u; f.lit = this.time + 3; }
      for (let i = 0; i < l.shots!; i++) { const t = pick[i % Math.min(pick.length, 3)].u; this.shoot('arrow', false, ox + (this.rnd() - 0.5) * 2.4, ty + 0.4, oz + (this.rnd() - 0.5) * 2.4, t, null, l.dmg * k, 'pierce', { from: s, delay: i * 0.09 }); }
      this.events.push({ k: 'shoot', what: 'arrow', x: ox, y: ty, z: oz, id: s.id });
    } else if (s.kind === 'ballista') { this.shoot('bolt', false, ox, ty, oz, m, null, l.dmg * k, 'heavy', { from: s, pierce: 3 + s.level }); this.events.push({ k: 'shoot', what: 'bolt', x: ox, y: ty, z: oz, id: s.id }); }
    else if (s.kind === 'mangonel') { this.shoot('stone', false, s.x, ty + 2, s.z, m, null, l.dmg * k, 'heavy', { from: s, splash: l.splash, fire: way === 'firepots' }); this.events.push({ k: 'shoot', what: 'stone', x: s.x, y: ty, z: s.z, id: s.id }); }
    else if (s.kind === 'mage') {
      const pts: [number, number, number][] = [[s.x, ty + 1.5, s.z]], seen = new Set<Unit>(); let cur: Unit | null = m, dmg = l.dmg * k;
      for (let i = 0; i < l.shots! + (way === 'leap' ? 3 : 0) && cur; i++) { seen.add(cur); pts.push([cur.x, cur.y + 1.2, cur.z]); this.hurt(cur, dmg, 'magic', s); dmg *= 0.82; let b: Unit | null = null, bd = way === 'leap' ? 13 : 8.5; for (const o of this.around(cur.x, cur.z, bd)) { const q = Math.hypot(o.x - cur.x, o.z - cur.z); if (!o.dead && !seen.has(o) && q < bd) { bd = q; b = o; } } cur = b; }
      this.events.push({ k: 'bolt', pts }, { k: 'shoot', what: 'spark', x: s.x, y: ty, z: s.z, id: s.id });
    } else if (s.kind === 'frost') {
      for (const p of pick) { this.hurt(p.u, l.dmg * k, 'frost', s); if ((p.u.def as FoeDef).resist?.frost !== 0) { p.u.slow = Math.max(p.u.slow, (way === 'ice' ? 0.84 : 0.34 + s.level * 0.08) * ((p.u.def as FoeDef).boss ? 0.4 : 1)); p.u.slowT = 2.6; } if (way === 'shatter' && !p.u.boss && !p.u.dead && p.u.hp < p.u.max * 0.22) { this.hurt(p.u, 1e6, 'magic', s); this.events.push({ k: 'hit', what: 'stone', x: p.u.x, y: p.u.y, z: p.u.z, big: 1.4 }); } }
      this.events.push({ k: 'pulse', what: 'frost', x: s.x, y: ty, z: s.z, r: l.range }, { k: 'shoot', what: 'frost', x: s.x, y: ty, z: s.z, id: s.id });
    } else {
      const tx = m.x, tz = m.z;
      for (const p of pick) { const a = Math.atan2(p.u.x - s.x, p.u.z - s.z); if (Math.abs(Math.sin((a - want) / 2)) < (way === 'bellows' ? 0.13 : 0.24)) { this.hurt(p.u, l.dmg * k * (way === 'bellows' ? 0.8 : 1), 'fire', s); p.u.burn = Math.max(p.u.burn, 3); p.u.burnD = Math.max(p.u.burnD, l.dmg * 0.8 * k); } }
      if (way === 'oil' && !this.zones.some((q) => q.kind === 'fire' && !q.foe && Math.hypot(q.x - tx, q.z - tz) < 4)) this.zones.push({ kind: 'fire', x: tx, z: tz, r: 5, t: 7, dps: l.dmg * 1.2 * k, foe: false });
      this.events.push({ k: 'flame', x: ox, y: ty, z: oz, tx, ty: this.land.y(tx, tz) + 0.8, tz, w: l.splash! });
      if (this.rnd() < 0.3) this.events.push({ k: 'shoot', what: 'fire', x: s.x, y: ty, z: s.z, id: s.id });
    }
  }
  shoot(kind: Shot['kind'], foe: boolean, x: number, y: number, z: number, mark: Unit | null, goal: Struct | null, dmg: number, hurt: Hurt, o: { from?: Struct; splash?: number; pierce?: number; fire?: boolean; delay?: number; at?: [number, number, number] } = {}) {
    const tx = o.at ? o.at[0] : mark ? mark.x : goal!.x, tz = o.at ? o.at[2] : mark ? mark.z : goal!.z, d = Math.hypot(tx - x, tz - z), v = { arrow: 46, bolt: 78, stone: 26, hex: 20, boulder: 24, acid: 22, keg: 16 }[kind], dur = Math.max(0.12, d / v + (kind === 'stone' || kind === 'boulder' ? 0.6 : 0));
    // lead a moving mark
    const lx = mark && !o.at ? mark.vx * dur * 0.85 : 0, lz = mark && !o.at ? mark.vz * dur * 0.85 : 0;
    const ty = o.at ? o.at[1] : mark ? mark.y + (mark.def.size > 1.4 ? 2 : 1.1) : this.land.y(tx, tz) + (goal && (goal.type === 'wall' || goal.type === 'gate') ? 3 : 4.5);
    this.shots.push({ kind, foe, x0: x, y0: y, z0: z, x1: tx + lx, y1: ty, z1: tz + lz, t: -(o.delay ?? 0), dur, arc: kind === 'bolt' ? 0.2 : kind === 'arrow' ? d * 0.09 : kind === 'hex' ? 1 : d * 0.26 + 3, mark, goal, dmg, hurt, splash: o.splash ?? 0, pierce: o.pierce ?? 0, from: o.from ?? null, fire: !!o.fire });
  }
  private fly(dt: number) {
    const keep: Shot[] = [];
    for (const s of this.shots) {
      s.t += dt; if (s.t < s.dur) { if (s.mark && !s.mark.dead && s.t > 0 && s.kind === 'arrow') { const k = dt / Math.max(dt, s.dur - s.t); s.x1 += (s.mark.x - s.x1) * k * 0.6; s.z1 += (s.mark.z - s.z1) * k * 0.6; } keep.push(s); continue; }
      const g = this.land.floor(s.x1, s.z1);
      if (s.splash) {
        this.events.push({ k: 'hit', what: s.kind, x: s.x1, y: s.foe ? s.y1 : g, z: s.z1, big: s.splash });
        this.blast(s.x1, s.z1, s.splash, s.dmg, s.hurt, s.foe, s.from);
        if (s.fire || s.kind === 'acid') this.zones.push({ kind: s.kind === 'acid' ? 'acid' : 'fire', x: s.x1, z: s.z1, r: s.splash * 0.7, t: s.foe ? 4 : 6, dps: s.dmg * (s.foe ? 0.14 : 0.16), foe: s.foe });
        if (s.from?.mastery === 'rubble' && s.from.level > 2) { this.zones = this.zones.filter((q) => q.kind !== 'rubble' || Math.hypot(q.x - s.x1, q.z - s.z1) > 3); this.zones.push({ kind: 'rubble', x: s.x1, z: s.z1, r: s.splash, t: 12, dps: 0, foe: false }); }
      } else if (s.kind === 'bolt') {
        const dx = s.x1 - s.x0, dz = s.z1 - s.z0, L = Math.hypot(dx, dz) || 1; let n = s.pierce, dmg = s.dmg;
        const line = this.foes.filter((f) => !f.dead).map((f) => ({ f, u: ((f.x - s.x0) * dx + (f.z - s.z0) * dz) / L, v: Math.abs((f.x - s.x0) * dz - (f.z - s.z0) * dx) / L })).filter((q) => q.u > L - 3 && q.u < L + 13 && q.v < 0.7 + q.f.def.size && Math.abs(q.f.y + 1 - s.y1) < 4).sort((a, b) => a.u - b.u);
        for (const { f } of line) { if (n-- <= 0) break; this.hurt(f, dmg, 'heavy', s.from); dmg *= 0.78; const m = s.from?.level === 3 ? s.from.mastery : undefined, big = f.def.size >= 1.4; if (m === 'chain' && big && (f.pinned ?? 0) < this.time) { f.pinned = this.time + (f.boss ? 9 : 5); f.slow = f.boss ? 0.45 : 0.97; f.slowT = 3; f.cool = Math.max(f.cool, f.boss ? 0 : 2); } if (m === 'net' && f.fly > 2 && !f.boss) f.netted = this.time + 6; }
        this.events.push({ k: 'hit', what: 'bolt', x: s.x1, y: s.y1, z: s.z1 });
      } else if (s.goal && !s.mark) { if (!s.goal.ruin) this.harm(s.goal, s.dmg, s.x1, s.z1); this.events.push({ k: 'hit', what: s.kind, x: s.x1, y: s.y1, z: s.z1, foe: true }); }
      else if (s.mark && !s.mark.dead && Math.hypot(s.mark.x - s.x1, s.mark.z - s.z1) < 1.6 + s.mark.def.size) { this.hurt(s.mark, s.dmg, s.hurt, s.from); this.events.push({ k: 'hit', what: s.kind, x: s.x1, y: s.y1, z: s.z1 }); }
      else this.events.push({ k: 'hit', what: 'miss', x: s.x1, y: g, z: s.z1 });
    }
    this.shots = keep;
  }
  /** Harm to everyone (and everything, when foes did it) in a circle. */
  blast(x: number, z: number, r: number, dmg: number, hurt: Hurt, byFoe: boolean, from: Struct | null = null) {
    for (const u of byFoe ? this.men : this.foes) { if (u.dead || u.fly > 2) continue; const d = Math.hypot(u.x - x, u.z - z) - u.def.size * 0.5; if (d < r) this.hurt(u, dmg * (1 - Math.max(0, d) / r * 0.55), hurt, from); }
    if (byFoe) for (const s of this.structs.values()) if (!s.ruin) { const d = this.gap(s, x, z); if (d < r) this.harm(s, dmg * (1 - (d / r) * 0.6), x, z); }
  }
  hurt(u: Unit, dmg: number, how: Hurt, from: Struct | null = null) {
    if (u.dead) return;
    const d = u.def as FoeDef; let q = dmg * (u.foe ? d.resist?.[how === 'blade' ? 'pierce' : how] ?? 1 : 1) * ((u.lit ?? 0) > this.time ? 1.25 : 1);
    if (u.foe && how !== 'blade' && dmg < 1e5) this.harmed[how === 'pierce' || how === 'heavy' ? how : 'magic'] += Math.min(q, u.hp);
    if (u.guard && ANSWERS[u.guard].blunts?.includes(how)) q *= BLUNT;
    if (how === 'pierce' || how === 'blade') q = Math.max(q * 0.25, q - u.def.armour); else if (how === 'heavy') q = Math.max(q * 0.5, q - u.def.armour * 0.5);
    if (u.shield > 0) { const a = Math.min(u.shield, q); u.shield -= a; q -= a; }
    u.hp -= q; if (q > u.max * 0.02) u.flash = Math.max(u.flash, 0.9);
    if (u.hp <= 0) {
      u.dead = true; u.act = 'die'; u.t = 0; u.vx = u.vz = 0; this.events.push({ k: 'die', u });
      if (from) from.kills++;
      if (u.foe) { this.stats.kills++; this.gain({ gold: (u.worth || d.boss) && !this.plans.includes('abbey') ? d.gold : 0 }); if (this.graves.length < 40) this.graves.push({ x: u.x, z: u.z, t: 0 }); if (d.boss && u === this.boss) this.bossDown(u); if (u.kind === 'sapper') { this.events.push({ k: 'hit', what: 'keg', x: u.x, y: u.y, z: u.z, big: 3.4 }); this.blast(u.x, u.z, 3.4, 120, 'fire', false); } }
    }
  }
  private bossDown(u: Unit) {
    this.boss = null; this.events.push({ k: 'bossdown', u }); this.pulses = [];
    for (const f of this.foes) if (!f.dead && f !== u) { f.hp = 0; f.dead = true; f.act = 'die'; f.t = -this.rnd() * 1.6; }
    if (!this.won && this.plan.last) { this.won = true; this.events.push({ k: 'won' }); }
  }
  harm(s: Struct, dmg: number, x: number, z: number, quiet = false) {
    if (s.ruin) return;
    if (this.wards.some((w) => Math.hypot(w.x - x, w.z - z) < 28)) dmg *= 0.6;
    s.hp -= dmg * (s.built < 1 ? 1.6 : 1);
    if (!quiet) this.events.push({ k: 'struck', s, x, z, big: dmg / s.max });
    if (this.phase === 'night') {
      if (s.type === 'keep') this.say('The keep is under attack!', 'warn', s.x, s.z, 'keep', 20);
      else if (s.hp < s.max * 0.4 && s.hp > 0) this.say(`${side(s.x, s.z)} ${s.type === 'gate' ? 'gate' : s.type === 'wall' ? 'wall' : s.type === 'tower' ? 'tower' : 'town'} is giving way!`, 'warn', s.x, s.z, `weak${side(s.x, s.z)}`, 16);
    }
    if (s.type === 'keep' && !this.level) s.hp = Math.max(s.hp, s.max * 0.2); // nobody loses the lesson
    if (s.hp <= 0) {
      s.hp = 0;
      if (s.type === 'keep') { this.lost = true; this.events.push({ k: 'fall', s }, { k: 'lost' }); return; }
      s.ruin = true; s.burn = 0; this.stats.lostWalls++; this.stamp(s, false); this.dirty = true; this.events.push({ k: 'fall', s });
      if (s.type === 'wall' || s.type === 'gate') this.say(`Breach in the ${side(s.x, s.z).toLowerCase()}!`, 'warn', s.x, s.z, `breach${s.id}`);
    }
  }
  private burnZones(dt: number) {
    for (const q of this.zones) { q.t -= dt; if (q.kind === 'rubble') { for (const u of this.around(q.x, q.z, q.r)) if (u.fly < 2 && !u.dead) { u.slow = Math.max(u.slow, u.boss ? 0.25 : 0.68); u.slowT = Math.max(u.slowT, 0.3); } continue; } for (const u of q.foe ? this.men : this.foes) if (!u.dead && u.fly < 2 && Math.hypot(u.x - q.x, u.z - q.z) < q.r) { this.hurt(u, q.dps * dt, q.kind === 'fire' ? 'fire' : 'magic'); if (q.kind === 'fire') u.burn = Math.max(u.burn, 0.4); } if (q.foe && Math.floor(q.t * 2) !== Math.floor((q.t + dt) * 2)) for (const s of this.structs.values()) if (!s.ruin && this.gap(s, q.x, q.z) < q.r) this.harm(s, q.dps * 0.5, q.x, q.z, true); }
    this.zones = this.zones.filter((q) => q.t > 0);
  }

  // ---- crowds
  private fillHash() { this.hash.clear(); for (const l of [this.foes, this.men]) for (const u of l) if (!u.dead) { const k = Math.floor((u.x + HALF) / 4) * 1000 + Math.floor((u.z + HALF) / 4); const a = this.hash.get(k); if (a) a.push(u); else this.hash.set(k, [u]); } }
  /** Foes near a point. */
  around(x: number, z: number, r: number, foe = true): Unit[] {
    const o: Unit[] = [], i0 = Math.floor((x - r + HALF) / 4), i1 = Math.floor((x + r + HALF) / 4), j0 = Math.floor((z - r + HALF) / 4), j1 = Math.floor((z + r + HALF) / 4);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const u of this.hash.get(i * 1000 + j) ?? []) if (u.foe === foe && Math.hypot(u.x - x, u.z - z) < r) o.push(u);
    return o;
  }
  private push(u: Unit): [number, number] {
    let px = 0, pz = 0;
    for (const o of this.around(u.x, u.z, 1.4 + u.def.size * 2, u.foe)) { if (o === u || (o.fly > 2) !== (u.fly > 2) || o.up !== u.up) continue; const dx = u.x - o.x, dz = u.z - o.z, d = Math.hypot(dx, dz) || 0.01, r = (u.def.size + o.def.size) * 0.95; if (d < r) { const k = ((r - d) / r) * Math.min(2, (o.def.size / u.def.size) ** 1.5) * 3.4; px += (dx / d) * k; pz += (dz / d) * k; } }
    return [clamp(px, -4, 4), clamp(pz, -4, 4)];
  }
  /** Walk; returns the structure in the way, if any. */
  private move(u: Unit, dx: number, dz: number, speed: number, dt: number, solid: boolean): Struct | null {
    const L = Math.hypot(dx, dz); const [px, pz] = this.push(u); let vx = px, vz = pz;
    if (L > 0.01) { vx += (dx / L) * speed; vz += (dz / L) * speed; }
    const k = Math.min(1, dt * 7); u.vx += (vx - u.vx) * k; u.vz += (vz - u.vz) * k;
    let nx = u.x + u.vx * dt, nz = u.z + u.vz * dt, hit: Struct | null = null;
    if (solid) {
      const free = (x: number, z: number) => { const c = cellAt(x, z); if (c < 0) return false; const o = this.nav.occ[c]; if (o) { const s = this.structs.get(o)!; if (s && !s.ruin && !(s.type === 'gate' && !u.foe)) { hit = s; return false; } } return this.nav.ground[c] > 0 || !this.nav.ground[cellAt(u.x, u.z)]; };
      const was = this.nav.occ[cellAt(u.x, u.z)];
      if (!was || (!u.foe && this.structs.get(was)?.type === 'gate')) { if (!free(nx, nz)) { if (free(nx, u.z)) nz = u.z; else if (free(u.x, nz)) nx = u.x; else { nx = u.x; nz = u.z; } } }
    }
    u.x = nx; u.z = nz;
    if (L > 0.01) u.yaw = turn(u.yaw, Math.atan2(u.vx, u.vz), dt * (u.def.size > 2 ? 2.4 : 9));
    return hit;
  }
  private tick(u: Unit, dt: number): number {
    u.t += dt; u.flash = Math.max(0, u.flash - dt * 6); if (u.cool > 0) u.cool -= dt * (u.slowT > 0 ? 1 - u.slow * 0.6 : 1);
    if (u.rage > 0) u.rage -= dt; if (u.slowT > 0) { u.slowT -= dt; if (u.slowT <= 0) u.slow = 0; }
    if (u.burn > 0) { u.burn -= dt; this.hurt(u, u.burnD * dt, 'fire'); if (u.burn <= 0) u.burnD = 0; }
    if (u.freeze > 0) { u.freeze -= dt; return 0; }
    return (1 - u.slow) * (u.rage > 0 ? 1.35 : 1);
  }
  private face(u: Unit, x: number, z: number, dt: number) { u.yaw = turn(u.yaw, Math.atan2(x - u.x, z - u.z), dt * (u.def.size > 2 ? 3 : 10)); }
  setAct(u: Unit, a: Unit['act']) { if (u.act !== a) { u.act = a; u.t = 0; u.struck = false; } }
  /** Swing at someone or something; the harm lands halfway through. */
  private strike(u: Unit, dt: number, target: Unit | null, goal: Struct | null) {
    const x = target ? target.x : goal!.x, z = target ? target.z : goal!.z, d = u.def as FoeDef, len = d.every > 2 ? 1.6 : d.clip === 'shoot' ? 1.25 : 0.95;
    if (goal && !target && (goal.type === 'wall' || goal.type === 'gate')) { const a = this.posts.get(goal.a)!, b = this.posts.get(goal.b)!, [cx, cz] = nearest(u.x, u.z, a.x, a.z, b.x, b.z); this.face(u, cx, cz, dt); } else this.face(u, x, z, dt);
    if (u.act !== 'attack') { if (u.cool <= 0) { this.setAct(u, 'attack'); u.cool = d.every * (0.92 + u.seed * 0.016); } else if (u.act !== 'idle' && u.act !== 'roar') this.setAct(u, 'idle'); return; }
    if (!u.struck && u.t >= len * 0.5) {
      u.struck = true; const dmg = d.dmg * u.dmgK * (u.rage > 0 ? 1.3 : 1) * (u.foe ? 1 : this.power * (1 + this.part('guard') / 100) * (this.merry === this.attack ? 1.33 : 1)), y = u.y + (u.up ? 1 : 1.3);
      if (u.kind === 'sapper') { this.events.push({ k: 'hit', what: 'keg', x: u.x, y: u.y, z: u.z, big: 5 }); this.blast(u.x, u.z, 5, dmg, 'heavy', true); u.dead = true; u.act = 'die'; u.t = 5; return; }
      if (d.reach > 9) {
        const boulder = d.shot === 'boulder', kind = boulder ? 'boulder' : d.shot === 'hex' ? 'hex' : 'arrow';
        this.shoot(kind, u.foe, u.x + Math.sin(u.yaw) * 0.8, y + (boulder ? 3 : 0.3), u.z + Math.cos(u.yaw) * 0.8, target, goal, dmg * (target ? 1 : d.siege ?? 1), kind === 'arrow' ? 'pierce' : 'magic', boulder ? { splash: 3 } : {});
        this.events.push({ k: 'shoot', what: boulder ? 'stone' : kind, x: u.x, y, z: u.z });
      } else if (target) {
        const k = d.big && target.def.size > 0.85 ? d.big : 1; this.hurt(target, dmg * k, 'blade');
        if (d.cleave) { let n = d.cleave; for (const o of this.around(target.x, target.z, d.reach, !u.foe)) if (o !== target && !o.dead && n-- > 0) this.hurt(o, dmg * 0.6, 'blade'); }
        if (d.dmg > 80) { this.events.push({ k: 'hit', what: 'smash', x: target.x, y: target.y, z: target.z, big: 3 }); } else this.events.push({ k: 'hit', what: 'blade', x: target.x, y: target.y + 1.2, z: target.z });
      } else if (goal) { const [cx, cz] = this.touch(goal, u.x, u.z); this.harm(goal, dmg * (d.siege ?? 1), cx, cz); this.events.push({ k: 'hit', what: d.dmg > 40 ? 'smash' : 'chop', x: cx, y: u.y + 1.4, z: cz, big: d.dmg > 40 ? 2 : 0.6 }); }
    }
    if (u.t >= len) { this.setAct(u, 'idle'); }
  }
  touch(s: Struct, x: number, z: number): [number, number] { if (s.type === 'wall' || s.type === 'gate') { const a = this.posts.get(s.a)!, b = this.posts.get(s.b)!; return nearest(x, z, a.x, a.z, b.x, b.z); } const g = this.gap(s, x, z), d = Math.hypot(s.x - x, s.z - z) || 1, r = Math.min(d, g + 0.6); return [x + ((s.x - x) / d) * r, z + ((s.z - z) / d) * r]; }

  // ---- foes
  private foe(u: Unit, dt: number) {
    if (u.dead) { u.t += dt; return; }
    const k = this.tick(u, dt); if (u.dead) return;
    const d = u.def as FoeDef, way = d.way ?? 'ground';
    if (u.boss && bossStep(this, u, dt, k)) { this.height(u, dt); return; }
    if (k <= 0) { u.vx = u.vz = 0; return; }
    if (!u.staked && !u.boss && way === 'ground') for (const q of this.stakes) if (Math.hypot(q.x - u.x, q.z - u.z) < 8) { u.staked = true; this.hurt(u, u.max * 0.2, 'magic'); u.slow = Math.max(u.slow, 0.6); u.slowT = 4; this.events.push({ k: 'hit', what: 'chop', x: u.x, y: u.y + 0.8, z: u.z, big: 0.5 }); if (u.dead) return; }
    u.think -= dt;
    if (u.think <= 0) {
      u.think = 0.35 + this.rnd() * 0.2; u.mark = null; u.goal = null;
      // people first
      if (u.kind !== 'ram' && u.kind !== 'sapper' && u.kind !== 'catapult') {
        let bd = d.reach > 9 ? d.reach : u.boss ? d.reach + 2 : 5.5 + d.size;
        for (const m of this.around(u.x, u.z, bd, false)) { if (m.dead || (m.up && d.reach < 9 && way === 'ground')) continue; const r = Math.hypot(m.x - u.x, m.z - u.z) - m.def.size; if (r < bd && (d.reach > 9 || m.up || this.clear(u.x, u.z, m.x, m.z))) { bd = r; u.mark = m; } }
      }
      if (u.kind === 'shaman') { const h = this.around(u.x, u.z, 11).filter((o) => !o.dead && o !== u && o.hp < o.max * 0.96); if (h.length && u.cool <= 0) { u.cool = 3; this.setAct(u, 'cast'); for (const o of h.slice(0, 8)) { o.hp = Math.min(o.max, o.hp + 26 + o.max * 0.05); } this.events.push({ k: 'pulse', what: 'heal', x: u.x, y: u.y, z: u.z, r: 11 }); } }
      // what stands in the way or in reach
      if (!u.mark) {
        const wide = d.reach > 9; let bd = wide ? d.reach : way === 'ground' ? 1.2 : 1.4;
        const loot = way !== 'ground' || (u.id % 2 === 0 && u.kind !== 'ram');
        for (const s of this.structs.values()) {
          if (s.ruin || Math.abs(s.x - u.x) > 60 || Math.abs(s.z - u.z) > 60) continue;
          const g = this.gap(s, u.x, u.z);
          if (wide) { if (s.type === 'build' && BUILDS[s.kind as FeatureKind].group === 'beauty') continue; const w = g + (s.type === 'tower' ? -8 : s.type === 'keep' ? 4 : s.type === 'build' ? 3 : 0); if (g < d.reach && w < bd) { bd = w; u.goal = s; } }
          else if (s.type === 'keep' || (loot && (s.type === 'tower' || (s.type === 'build' && BUILDS[s.kind as FeatureKind].group !== 'beauty')))) { const lim = s.type === 'keep' ? d.reach + 0.6 : way === 'ground' ? (u.id % 4 === 0 ? 7 : 3) : 9; if (g < lim && (bd > g || !u.goal) && (way !== 'ground' || g < 2 || this.clear(u.x, u.z, ...this.touch(s, u.x, u.z)))) { bd = Math.max(1.2, g); u.goal = s; } }
        }
        if (u.kind === 'goblin_archer' || u.kind === 'skeleton_archer') if (u.goal && this.gap(u.goal, u.x, u.z) > d.reach * 0.7) u.goal = null;
      }
    }
    if (u.act === 'cast' && u.kind === 'shaman' && u.t < 1.3) { u.vx = u.vz = 0; return; }
    if (u.act === 'attack') { if ((u.mark && !u.mark.dead) || (u.goal && !u.goal.ruin)) { this.strike(u, dt, u.mark && !u.mark.dead ? u.mark : null, u.goal); u.vx *= 0.8; u.vz *= 0.8; this.height(u, dt); return; } this.setAct(u, 'idle'); }
    const sp = d.speed * k;
    if (u.mark && !u.mark.dead) {
      const m = u.mark, r = Math.hypot(m.x - u.x, m.z - u.z) - m.def.size * 0.6;
      if (r < d.reach) { this.move(u, 0, 0, 0, dt, way === 'ground'); this.strike(u, dt, m, null); }
      else { this.setAct(u, 'run'); if (this.move(u, m.x - u.x, m.z - u.z, sp, dt, way === 'ground')) u.think = 0; }
      this.height(u, dt); return;
    }
    if (u.goal && !u.goal.ruin && this.gap(u.goal, u.x, u.z) < d.reach) { this.move(u, 0, 0, 0, dt, way === 'ground'); this.strike(u, dt, null, u.goal); this.height(u, dt); return; }
    // onward
    let dx = -u.x, dz = -u.z;
    if (u.goal && !u.goal.ruin) { const [cx, cz] = this.touch(u.goal, u.x, u.z); dx = cx - u.x; dz = cz - u.z; }
    else if (way === 'ground' || way === 'climb') {
      const f = way === 'climb' ? this.climbFlow! : this.foeFlow!; let c = cellAt(u.x, u.z);
      if (c >= 0) {
        if (f.next[c] < 0 || f.dist[c] === Infinity) { const o = this.nav.open(u.x, u.z, 8); if (o >= 0) { dx = cellX(o) - u.x; dz = cellZ(o) - u.z; } }
        else {
          const first = f.next[c]; let last = first;
          for (let i = 0; i < 4; i++) { const n = f.next[last]; if (n < 0 || n === last || (way === 'ground' && this.nav.occ[n])) break; if (way === 'ground' && !this.clear(u.x, u.z, cellX(n), cellZ(n))) break; last = n; }
          dx = cellX(last) - u.x; dz = cellZ(last) - u.z;
          const o = way === 'ground' ? this.nav.occ[first] : 0, s = o ? this.structs.get(o) : null;
          if (s && !s.ruin && this.gap(s, u.x, u.z) < Math.max(1.9, d.reach)) { u.goal = s; u.think = 0.6; return; }
        }
      }
    }
    this.setAct(u, sp > 3.3 || way !== 'ground' ? 'run' : 'walk');
    const hit = this.move(u, dx, dz, sp, dt, way === 'ground');
    if (hit && !hit.ruin) { u.stuck += dt; if (u.stuck > 0.25) { u.goal = hit; u.think = 0.7; u.stuck = 0; } } else u.stuck = 0;
    this.height(u, dt);
  }
  /** No structure between two points. */
  clear(ax: number, az: number, bx: number, bz: number): boolean { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2); for (let i = 1; i < n; i++) { const c = cellAt(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n); if (c < 0 || this.nav.occ[c] || !this.nav.ground[c]) return false; } return true; }
  height(u: Unit, dt: number) {
    const d = u.def as FoeDef, g = this.land.floor(u.x, u.z), base = this.land.liquid && this.land.map.liquid !== 'lava' ? Math.max(g, -1.3) : g; let y = base;
    if (u.foe && d.way === 'climb') { const o = this.nav.occ[Math.max(0, cellAt(u.x, u.z))], s = o ? this.structs.get(o) : null; if (s && !s.ruin) y = base + (s.type === 'wall' ? WALL[s.level as 1].h + 0.4 : s.type === 'gate' ? 8 : 5); }
    else if (d.way === 'fly') y = Math.max(base, 0) + u.fly; else if (d.way === 'ghost') y = Math.max(base, 0.1);
    if (u.up) y = u.up;
    if ((u.netted ?? 0) > this.time) { u.fly += (0.4 - u.fly) * Math.min(1, dt * 5); u.slow = Math.max(u.slow, 0.75); u.slowT = Math.max(u.slowT, 0.2); y = Math.max(base, 0) + u.fly; u.y += (y - u.y) * Math.min(1, dt * 6); return; }
    const was = u.y; u.y += (y - u.y) * Math.min(1, dt * (d.way === 'climb' || u.up ? 5 : d.way === 'fly' ? 1.8 : 12));
    if (d.way === 'climb') { const v = (u.y - was) / Math.max(dt, 0.001); u.pitch += (clamp(-v * 0.16, -1.1, 1.1) - u.pitch) * Math.min(1, dt * 8); }
    if (d.way === 'fly' && !u.boss && u.act === 'attack') u.fly += (3.2 - u.fly) * dt * 2; else if (d.way === 'fly' && !u.boss) u.fly += ((u.goal ? 4 : 9 + (u.seed % 3)) - u.fly) * dt * 0.8;
  }

  // ---- our own
  private man(u: Unit, dt: number) {
    if (u.dead) { u.t += dt; return; }
    const k = this.tick(u, dt), q = u.squad!, d = u.def; if (u.dead) return;
    if (k <= 0) { u.vx = u.vz = 0; return; }
    const at = this.slot(u), home = Math.hypot(at.x - u.x, at.z - u.z);
    if (this.phase !== 'night' && u.hp < u.max) u.hp = Math.min(u.max, u.hp + u.max * dt * 0.06);
    u.think -= dt;
    if (u.think <= 0) {
      u.think = 0.3 + this.rnd() * 0.2; u.mark = null; const bow = d.reach > 9, leash = bow ? d.reach * (u.up ? 1.25 : 1) : q.kind === 'knight' ? 26 : q.kind === 'hero' ? 17 : 13; let bd = 1e9;
      if (this.foes.length && (home < 6 || !bow || u.up)) for (const f of this.foes) {
        if (f.dead || (f.fly > 2 && !bow)) continue;
        const r = Math.hypot(f.x - u.x, f.z - u.z), rq = Math.hypot(f.x - q.x, f.z - q.z); if ((bow ? r : rq) > leash + f.def.size) continue;
        const v = r - (q.kind === 'pikeman' && f.def.size > 0.85 ? 6 : 0) - (q.kind === 'knight' && (f.kind === 'catapult' || f.kind === 'shaman') ? 10 : 0) + (bow ? 0 : this.clear(u.x, u.z, f.x, f.z) ? 0 : 14);
        if (v < bd) { bd = v; u.mark = f; }
      }
    }
    const m = u.mark && !u.mark.dead ? u.mark : null;
    if (u.act === 'attack' && m) { this.strike(u, dt, m, null); this.climb(u, at, dt); return; }
    if (m) {
      const r = Math.hypot(m.x - u.x, m.z - u.z) - m.def.size * 0.7;
      if (r < d.reach * (u.up ? 1.25 : 1)) { if (!u.up) this.move(u, 0, 0, 0, dt, true); this.strike(u, dt, m, null); this.climb(u, at, dt); return; }
      if (d.reach < 9) { this.setAct(u, 'run'); this.go(u, m.x, m.z, d.speed * k, dt); this.climb(u, at, dt); return; }
    }
    if (home > (u.up || at.up ? 0.25 : 0.7)) { this.setAct(u, home > 5 || d.speed > 6 ? 'run' : 'walk'); this.go(u, at.x, at.z, d.speed * k * (home > 5 ? 1.15 : 0.6), dt, !!at.up && home < 8, true); }
    else { u.vx *= 0.7; u.vz *= 0.7; if (u.act !== 'idle' && u.act !== 'cheer') this.setAct(u, 'idle'); if (u.act === 'cheer' && u.t > 3) this.setAct(u, 'idle'); u.yaw = turn(u.yaw, q.ry, dt * 4); }
    this.climb(u, at, dt);
  }
  private climb(u: Unit, at: { x: number; z: number; up: number }, dt: number) {
    if (at.up && Math.hypot(at.x - u.x, at.z - u.z) < 2.2) u.up = at.up; else if (!at.up || Math.hypot(at.x - u.x, at.z - u.z) > 5) u.up = 0;
    this.height(u, dt);
  }
  private go(u: Unit, x: number, z: number, sp: number, dt: number, straight = false, slot = false) {
    const q = u.squad!; let dx = x - u.x, dz = z - u.z;
    if (!straight && !this.clear(u.x, u.z, x, z)) {
      const aim = slot ? q : { id: 0, x, z }; let f = this.squadFlow.get(slot ? q.id : 1e6 + (cellAt(x, z) >> 2));
      if (!f) { const w = q.wall && slot ? this.structs.get(q.wall) : null, c = this.nav.open(w ? aim.x - (aim.x / (Math.hypot(aim.x, aim.z) || 1)) * 3.4 : aim.x, w ? aim.z - (aim.z / (Math.hypot(aim.x, aim.z) || 1)) * 3.4 : aim.z, 16); f = this.nav.flow([c], (id) => (this.structs.get(id)?.type === 'gate' ? 0.4 : Infinity)); if (this.squadFlow.size > 24) this.squadFlow.clear(); this.squadFlow.set(slot ? q.id : 1e6 + (cellAt(x, z) >> 2), f); }
      let c = cellAt(u.x, u.z); if (c >= 0 && (this.nav.occ[c] && this.structs.get(this.nav.occ[c])?.type !== 'gate')) { const o = this.nav.open(u.x, u.z, 8); if (o >= 0) { u.x += clamp(cellX(o) - u.x, -sp * dt, sp * dt); u.z += clamp(cellZ(o) - u.z, -sp * dt, sp * dt); return; } }
      if (f.dist[c] !== Infinity) { let last = f.next[c]; for (let i = 0; i < 4; i++) { const n = f.next[last]; if (n < 0 || n === last || this.nav.occ[n] || !this.clear(u.x, u.z, cellX(n), cellZ(n))) break; last = n; } if (last >= 0 && last !== c) { dx = cellX(last) - u.x; dz = cellZ(last) - u.z; } }
    }
    this.move(u, dx, dz, sp, dt, !straight);
  }

  // ---- the player's own hand
  /** What the masons would mend in this circle, and the wood it takes. Short of wood, they do what they can. */
  mending(x: number, z: number): { list: [Struct, number][]; wood: number } {
    const list: [Struct, number][] = []; let hp = 0;
    for (const s of this.structs.values()) if (!s.ruin && s.built >= 1 && (s.hp < s.max * 0.995 || s.burn > 0) && this.gap(s, x, z) < POWERS.masons.radius) { const n = Math.min(s.max - s.hp, s.max * (s.type === 'keep' ? 0.15 : 0.5)); list.push([s, n]); hp += n; }
    const all = Math.ceil(hp * MEND * (this.guests.includes('mason') ? 0.5 : 1)), wood = this.yard ? 0 : Math.min(all, Math.floor(this.res.wood)), k = all && !this.yard ? wood / all : 1; for (const q of list) q[1] *= k; return { list, wood };
  }
  cast(p: PowerKind, x: number, z: number): string | null {
    const d = POWERS[p]; if ((this.wait[p] ?? 0) > 0) return 'Not ready yet'; if (!this.can(d.cost)) return `Not enough ${this.lacks(d.cost)}`;
    const mend = p === 'masons' ? this.mending(x, z) : null; if (mend && !mend.list.length) return 'Nothing is broken here'; if (mend && mend.wood < 1 && !this.yard) return 'Not enough wood';
    this.pay(mend ? { wood: mend.wood } : d.cost); this.wait[p] = d.wait * Math.max(0.4, 1 - this.part('wizard') / 100); const y = this.land.floor(x, z), k = 1 + this.level * 0.14 + this.attack * 0.05;
    this.events.push({ k: 'power', what: p, x, z, r: d.radius });
    if (p === 'volley') this.volleys.push({ x, z, r: d.radius, n: 46, t: 0, dmg: 22 * k });
    else if (p === 'masons') { for (const [s, n] of mend!.list) { s.hp = Math.min(s.max, s.hp + n); s.burn = 0; } this.events.push({ k: 'pulse', what: 'masons', x, y, z, r: d.radius }); }
    else if (p === 'lightning') { const t = this.around(x, z, d.radius + 3).filter((f) => !f.dead).sort((a, b) => b.hp - a.hp).slice(0, 3); for (const f of t) this.hurt(f, 420 * k, 'magic'); this.events.push({ k: 'strike', x: t[0]?.x ?? x, y: t[0]?.y ?? y, z: t[0]?.z ?? z }); }
    else if (p === 'frost') { for (const f of this.foes) if (!f.dead && Math.hypot(f.x - x, f.z - z) < d.radius) { f.freeze = Math.max(f.freeze, (f.def as FoeDef).boss ? 1.6 : 5); this.hurt(f, 30 * k, 'frost'); } this.events.push({ k: 'pulse', what: 'frost', x, y: y + 1, z, r: d.radius }); }
    else this.stars.push({ x, z, r: d.radius, t: 1.5 });
    return null;
  }
  private powers(dt: number) {
    if (this.phase === 'night' && this.nightKind === 'storm' && (this.stormT -= dt) < 0) { this.stormT = 6 + this.rnd() * 9; const f = this.foes.filter((q) => !q.dead && Math.hypot(q.x, q.z) < 90), t = f.length && this.rnd() < 0.7 ? f[Math.floor(this.rnd() * f.length)] : null, a = this.rnd() * TAU, r = 20 + this.rnd() * 50, x = t?.x ?? Math.sin(a) * r, z = t?.z ?? Math.cos(a) * r; this.events.push({ k: 'strike', x, y: this.land.floor(x, z), z }); this.blast(x, z, 4, 150 * this.def.strong, 'magic', false); this.blast(x, z, 3, 70, 'magic', true); }
    for (const p of Object.keys(this.wait) as PowerKind[]) if (this.wait[p]! > 0) this.wait[p]! -= dt;
    for (const v of this.volleys) { v.t += dt; while (v.n > 0 && v.t > 0.035) { v.t -= 0.035; v.n--; const a = this.rnd() * TAU, r = Math.sqrt(this.rnd()) * v.r, x = v.x + Math.cos(a) * r, z = v.z + Math.sin(a) * r, near = this.around(x, z, 2.4).find((f) => !f.dead) ?? null, y = this.land.floor(x, z); this.shoot('arrow', false, x * 0.72, y + 34, z * 0.72, near, null, v.dmg, 'heavy', near ? {} : { at: [x, y, z] }); } }
    this.volleys = this.volleys.filter((v) => v.n > 0);
    for (const s of this.stars) { s.t -= dt; if (s.t <= 0) { const y = this.land.floor(s.x, s.z); this.blast(s.x, s.z, s.r, 620 * (1 + this.level * 0.12 + this.attack * 0.05), 'fire', false); for (const f of this.around(s.x, s.z, s.r)) { f.burn = 4; f.burnD = 24; } this.zones.push({ kind: 'fire', x: s.x, z: s.z, r: s.r * 0.6, t: 5, dps: 34, foe: false }); this.events.push({ k: 'hit', what: 'star', x: s.x, y, z: s.z, big: s.r }); } }
    this.stars = this.stars.filter((s) => s.t > 0);
  }
  get falling() { return this.stars; }

  // ------------------------------------------------------------ keeping it
  save(): Save {
    return { v: 1, level: this.level, attack: this.attack, res: { ...this.res }, posts: [...this.posts.values()].map((p) => ({ ...p })), structs: [...this.structs.values()].map(({ cool: _c, aim: _a, stun: _s, burn: _b, ...s }) => ({ ...s, paid: { ...s.paid }, ...(s.parts ? { parts: s.parts.map((p) => ({ ...p, paid: { ...p.paid } })) } : {}) })), squads: this.squads.map((q) => ({ kind: q.kind, x: q.x, z: q.z, wall: q.wall, home: q.home })), won: this.won, free: this.free || this.won, clock: Math.max(20, this.clock), stats: { ...this.stats }, seed: this.seed, nextId: this.nextId, ...(this.level ? {} : { lesson: this.lesson }), ...(this.rank ? { rank: this.rank } : {}), ...(this.yard ? { yard: true } : {}), ...(this.early ? { early: this.early } : {}), answers: this.answers.map((a) => ({ ...a })), offer: [...this.offer], guests: [...this.guests], asking: [...this.asking], freed: this.freed, plans: [...this.plans], bounty: this.bounty, honed: this.honed, stakes: this.stakes.map((q) => ({ ...q })), bless: Math.max(0, this.blessed - this.time), told: { n: this.plan.n, fronts: [...this.plan.fronts] }, ...(this.fewer ? { fewer: { ...this.fewer } } : {}), talks: this.talks };
  }
  private load(s: Save) {
    this.res = { ...s.res }; this.attack = s.attack; this.won = s.won; this.free = s.free; this.clock = s.clock; this.dayLen = Math.max(s.clock, this.def.day + (s.attack === 1 ? 46 + this.level * 5 : 7)); this.stats = { ...this.stats, ...s.stats }; this.nextId = s.nextId; this.lesson = s.lesson ?? 0; this.early = s.early ?? 0; this.answers = (s.answers ?? []).map((a) => ({ ...a })); this.offer = [...(s.offer ?? [])]; this.guests = [...(s.guests ?? [])]; this.asking = [...(s.asking ?? [])]; this.freed = s.freed ?? 0; this.bounty = s.bounty ?? 0; this.honed = s.honed ?? 0; this.blessed = s.bless ?? 0; this.stakes = (s.stakes ?? []).map((q) => ({ ...q })); this.told = s.told ?? null; this.fewer = s.fewer ?? null; this.talks = s.talks ?? 0;
    for (const p of s.posts) this.posts.set(p.id, { ...p });
    for (const q of s.structs) { const t: Struct = { ...q, paid: { ...q.paid }, cool: 0, aim: q.ry, stun: 0, burn: 0 }; this.structs.set(t.id, t); if (t.type === 'keep') { this.keep = t; if (q.parts?.every((p) => p.w !== undefined)) t.parts = q.parts.map((p) => ({ ...p, paid: { ...p.paid } })); else { t.parts = full(t.level); const f = t.hp / t.max; t.max = this.strength(t); t.hp = t.max * f; } } this.events.push({ k: 'add', s: t }); }
    for (const t of this.structs.values()) { if (!t.ruin) this.stamp(t, true); const b = t.built; t.built = 1; this.clearTrees(t); t.built = b; }
    this.squads = s.squads.map((q, i) => ({ id: i + 1, kind: q.kind, x: q.x, z: q.z, wall: q.wall, men: [], home: q.home, level: 1, ry: Math.atan2(q.x, q.z) }));
    this.fill(true);
  }
  /** 1 to 3 stars for a finished level. */
  get stars3(): number { return 1 + (this.stats.lowKeep > 0.6 ? 1 : 0) + (this.splendour >= this.def.splendour ? 1 : 0); }
}

/** All the parts of a finished keep of this level. */
export const full = (level: number): Part[] => FULL[level - 1].map(([kind, x, z, turn, floors, w, d], i) => { const t = typeOf(kind), p = { kind, x, z, ry: (turn * Math.PI) / 2, w: w ?? (t === 'wing' ? HALL.w : t === 'turret' ? TOWER.r * 2 : 0), d: t === 'wing' ? d ?? HALL.d : w ?? (t === 'turret' ? TOWER.r * 2 : 0), floors }; return { id: i, ...p, done: units(p), built: 1, fresh: false, paid: {} }; });
export const dps = (s: Struct): number => { const l = TOWERS[s.kind as TowerKind].levels[s.level - 1]; return (l.dmg * (s.kind === 'mage' ? 2.3 : s.kind === 'ballista' ? 1.7 : s.kind === 'mangonel' || s.kind === 'ember' ? 2.6 : s.kind === 'frost' ? 3 : l.shots ?? 1)) / l.every; };
export const segDist = (x: number, z: number, ax: number, az: number, bx: number, bz: number) => { const [cx, cz] = nearest(x, z, ax, az, bx, bz); return Math.hypot(cx - x, cz - z); };
export const nearest = (x: number, z: number, ax: number, az: number, bx: number, bz: number): [number, number] => { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); return [ax + dx * t, az + dz * t]; };
export const side = (x: number, z: number): string => { const a = (Math.atan2(x, -z) * 180) / Math.PI, i = Math.round(((a + 360) % 360) / 45) % 8; return ['North', 'North-east', 'East', 'South-east', 'South', 'South-west', 'West', 'North-west'][i]; };
