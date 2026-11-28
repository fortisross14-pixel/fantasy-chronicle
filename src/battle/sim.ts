// Real-time battle simulation. Pure logic: no rendering here.
import { ABILITIES, HERO_CLASSES, UNIT, type UnitKind } from '../game/data';
import { hasRelic, heroStat, regLevel, type Hero, type Regiment } from '../game/state';

export interface Buffs { lead: number; inf: number; infDef?: number; missile: number; cavAr: number; hp: number; magic: number; siege: number; cd?: number; arc?: number }
export interface SideSetup { name: string; color: string; regs: Regiment[]; hero: Hero | null; walls: boolean; player: boolean; buffs?: Buffs }
/** `river`: a river crosses the middle of the field, with a bridge and a slow ford. `drill`: a scored practice. */
export interface BattleSetup { sides: [SideSetup, SideSetup]; siege: boolean; place: string; river?: boolean; drill?: boolean }
export interface Gate { x: number; half: number; hp: number; max: number; name: string }
export const RIVER_HALF = 8, BRIDGE_HALF = 11;

export type UState = 'idle' | 'move' | 'fight' | 'rout' | 'dead' | 'fled';

export interface BUnit {
  id: number; side: 0 | 1; name: string; kind: UnitKind; race: string; scale: number;
  src: Regiment | null; hero: Hero | null; isHero: boolean;
  x: number; z: number; face: number;
  tx: number; tz: number; hasDest: boolean; targetId: number; forceMove: boolean;
  men: number; maxMen: number; hp: number; hpPer: number; virt: number;
  ma: number; md: number; wd: number; ar: number; speed: number; charge: number;
  range: number; rdmg: number; ammo: number; pierce: number; lead: number;
  morale: number; state: UState; files: number; sp: number;
  engaged: BUnit[]; wasFighting: boolean; run: number; chargeBuff: number; reload: number;
  buffUntil: number; slow: number; breakT: number; rallies: number; kills: number; think: number; moving: boolean; shotAt: number;
  /** Readable state for the player: last flanked, held up at a shut gate, wading the ford, hardened by Mend. */
  flankT: number; blocked: boolean; ford: boolean; guardUntil: number; gateIdx: number;
}

export type Fx =
  | { k: 'volley'; x0: number; z0: number; x1: number; z1: number; n: number; t: number; spread: number }
  | { k: 'fireball'; x0: number; z0: number; x1: number; z1: number; t: number; r: number }
  | { k: 'ring'; x: number; z: number; r: number; color: number; t: number }
  | { k: 'zone'; x: number; z: number; r: number; color: number; t: number }
  | { k: 'mark'; x: number; z: number; color: number };

interface Zone { x: number; z: number; r: number; until: number; side: number; dps: number; slow: number; mor: number }
interface Hit { at: number; x: number; z: number; r: number; side: number; dmg: number; target: BUnit | null; from: BUnit | null }

export const FIELD_W = 460;
export const FIELD_D = 340;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const angDiff = (a: number, b: number) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

function ptSeg(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 0 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}

export function unitWidth(u: BUnit): number { return Math.min(u.files, Math.max(1, u.men)) * u.sp; }
export function unitDepth(u: BUnit): number { return Math.ceil(Math.max(1, u.men) / u.files) * u.sp; }
export function unitRadius(u: BUnit): number { return Math.max(unitWidth(u), unitDepth(u)) / 2 + 1; }
export const active = (u: BUnit) => u.state !== 'dead' && u.state !== 'fled';
export const fighting = (u: BUnit) => u.state === 'idle' || u.state === 'move' || u.state === 'fight';

export class Battle {
  units: BUnit[] = [];
  time = 0;
  fx: Fx[] = [];
  zones: Zone[] = [];
  hits: Hit[] = [];
  winner: null | 0 | 1 = null;
  cds: number[][] = [[0, 0], [0, 0]];
  startMen: [number, number] = [0, 0];
  aiAdvance: [boolean, boolean] = [false, false];
  playerSide: 0 | 1;
  /** Wall line (defender side) with a gate at x = 0, or null in the open field. */
  wallZ: number | null = null;
  /** The main gate and a narrow postern; attackers may batter either. */
  gates: Gate[] = [];
  /** Enemy regiments your troops have struck in the flank or rear (for the drill score). */
  flanked = new Set<number>();
  get gateHp() { return this.gates[0]?.hp ?? 0; }
  get gateMax() { return this.gates[0]?.max ?? 1; }
  get gateHalf() { return this.gates[0]?.half ?? 17; }
  private openAt(x: number, margin: number) { return this.gates.some((g) => g.hp <= 0 && Math.abs(x - g.x) < g.half + margin); }
  anyOpen() { return this.gates.some((g) => g.hp <= 0); }
  private nearestGate(x: number, open?: boolean) {
    let best = -1, bd = 1e9;
    this.gates.forEach((g, i) => { if (open !== undefined && (g.hp <= 0) !== open) return; const d = Math.abs(x - g.x); if (d < bd) { bd = d; best = i; } });
    return best;
  }
  /** Defenders shoot harder at anyone crowding the postern: its towers cover it. */
  private posternZone(x: number, z: number) { const p = this.gates[1]; return !!p && this.wallZ !== null && Math.abs(x - p.x) < 40 && z < this.wallZ && z > this.wallZ - 45; }
  deploying = true;
  sounds: string[] = [];
  private aiTimer = 0;
  private nextId = 1;

  constructor(public setup: BattleSetup) {
    this.playerSide = setup.sides[0].player ? 0 : 1;
    if (setup.sides[1].walls) {
      this.wallZ = 52;
      this.gates = [{ x: 0, half: 17, hp: 2600, max: 2600, name: 'Main gate' }, { x: -150, half: 8, hp: 1500, max: 1500, name: 'Postern' }];
    }
    for (const s of [0, 1] as const) this.deploy(s);
  }

  // ----- setup -----

  private mkUnit(side: 0 | 1, r: Regiment): BUnit {
    const d = UNIT[r.unit];
    const lvl = regLevel(r);
    const s = this.setup.sides[side];
    const cmd = s.hero ? heroStat(s.hero, 'command') : 0;
    const wall = s.walls ? 1 : 0;
    const bf = s.buffs ?? { lead: 0, inf: 0, missile: 1, cavAr: 0, hp: 1, magic: 1, siege: 1 };
    const foot = d.kind === 'sword' || d.kind === 'spear' ? bf.inf : 0;
    const sp = (d.kind === 'cav' ? 2.3 : 1.35) * Math.max(0.85, d.scale);
    return {
      id: this.nextId++, side, name: d.name, kind: d.kind, race: d.race, scale: d.scale, src: r, hero: null, isHero: false,
      x: 0, z: 0, face: 0, tx: 0, tz: 0, hasDest: false, targetId: 0, forceMove: false,
      men: r.men, maxMen: r.men, hp: r.men * d.hp * bf.hp, hpPer: d.hp * bf.hp, virt: 0,
      ma: d.ma + r.wt * 4 + lvl * 2 + foot, md: d.md + r.at * 3 + lvl * 2 + foot + (d.kind === 'sword' || d.kind === 'spear' ? bf.infDef ?? 0 : 0), wd: d.wd * (1 + 0.2 * r.wt), ar: d.ar + r.at * 20 + (d.kind === 'cav' ? bf.cavAr : 0),
      speed: d.speed, charge: d.charge, range: d.range, rdmg: d.rdmg * (1 + 0.2 * r.wt) * bf.missile, ammo: d.ammo, pierce: d.rdmg >= 15 ? 170 : 70,
      lead: d.lead + cmd * 1.5 + lvl * 2 + wall * 8 + bf.lead,
      morale: 0, state: 'idle', files: d.big ? Math.max(1, r.men) : Math.max(4, Math.ceil(Math.sqrt(r.men * 3))), sp,
      engaged: [], wasFighting: false, run: 0, chargeBuff: 0, reload: Math.random() * 3,
      buffUntil: 0, slow: 1, breakT: 0, flankT: -99, blocked: false, ford: false, guardUntil: 0, gateIdx: -1, rallies: 0, kills: 0, think: Math.random(), moving: false, shotAt: -99,
    };
  }

  private mkHero(side: 0 | 1, h: Hero): BUnit {
    const cd = HERO_CLASSES[h.cls];
    const might = heroStat(h, 'might'), arc = heroStat(h, 'arcana');
    const hp = 500 + h.level * 90 + might * 40;
    return {
      id: this.nextId++, side, name: h.name, kind: cd.ranged ? 'bow' : 'sword', race: 'human', scale: 2.3, src: null, hero: h, isHero: true,
      x: 0, z: 0, face: 0, tx: 0, tz: 0, hasDest: false, targetId: 0, forceMove: false,
      men: 1, maxMen: 1, hp, hpPer: hp, virt: 5 + h.level,
      ma: 48 + might * 3, md: 46 + might * 2, wd: 26 + might * 4, ar: 70, speed: 11, charge: 8,
      range: cd.ranged ? 90 : 0, rdmg: 20 + arc * 3 + might * 2, ammo: 999, pierce: 150, lead: 100,
      morale: 100, state: 'idle', files: 1, sp: 3,
      engaged: [], wasFighting: false, run: 0, chargeBuff: 0, reload: 1, buffUntil: 0, slow: 1, breakT: 0, flankT: -99, blocked: false, ford: false, guardUntil: 0, gateIdx: -1, rallies: 0, kills: 0, think: Math.random(), moving: false, shotAt: -99,
    };
  }

  private deploy(side: 0 | 1) {
    const s = this.setup.sides[side];
    const dir = side === 0 ? 1 : -1; // forward z direction
    const face = side === 0 ? 0 : Math.PI;
    const walled = side === 1 && this.wallZ !== null;
    const baseZ = walled ? this.wallZ! + 30 : -(s.regs.length > 8 ? 85 : 62) * dir;
    const us = s.regs.map((r) => this.mkUnit(side, r));
    const line = (list: BUnit[], z: number) => {
      const total = list.reduce((a, u) => a + unitWidth(u) + 5, 0);
      let x = -total / 2;
      for (const u of list) {
        const w = unitWidth(u) + 5;
        u.x = (x + w / 2) * dir; u.z = z; u.face = face;
        x += w;
      }
    };
    const melee = us.filter((u) => u.kind === 'sword' || u.kind === 'spear');
    const bows = us.filter((u) => u.kind === 'bow');
    const cav = us.filter((u) => u.kind === 'cav');
    const front = melee.slice(0, 9), second = melee.slice(9);
    line(front, baseZ);
    line(second, baseZ - 16 * dir);
    line(bows, walled ? this.wallZ! + 9 : baseZ - (second.length ? 30 : 16) * dir);
    const edge = Math.max(60, front.reduce((a, u) => a + unitWidth(u) + 5, 0) / 2 + 22);
    cav.forEach((u, i) => {
      u.x = (i % 2 ? 1 : -1) * (edge + Math.floor(i / 2) * 30);
      u.z = baseZ - 6 * dir; u.face = face;
    });
    if (s.hero) {
      const h = this.mkHero(side, s.hero);
      h.x = 0; h.z = baseZ - 42 * dir; h.face = face;
      us.push(h);
    }
    for (const u of us) {
      u.morale = u.lead;
      u.tx = u.x; u.tz = u.z;
      if (!u.isHero) this.startMen[side] += u.men;
      this.units.push(u);
    }
  }

  // ----- queries -----

  get(id: number): BUnit | undefined { return this.units.find((u) => u.id === id); }
  heroOf(side: number): BUnit | undefined { return this.units.find((u) => u.side === side && u.isHero); }
  menOf(side: number): number { let n = 0; for (const u of this.units) if (u.side === side && !u.isHero && fighting(u)) n += u.men; return n; }

  unitAt(x: number, z: number, side?: number): BUnit | null {
    let best: BUnit | null = null, bd = 1e9;
    for (const u of this.units) {
      if (!active(u) || (side !== undefined && u.side !== side)) continue;
      const d = Math.hypot(u.x - x, u.z - z) - unitRadius(u) * 0.8 - (u.isHero ? 4 : 0);
      if (d < 5 && d < bd) { bd = d; best = u; }
    }
    return best;
  }

  private nearestEnemy(u: BUnit, maxD = 1e9, pred?: (e: BUnit) => boolean): BUnit | null {
    let best: BUnit | null = null, bd = maxD;
    for (const e of this.units) {
      if (e.side === u.side || !fighting(e) || (pred && !pred(e))) continue;
      const d = Math.hypot(e.x - u.x, e.z - u.z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // ----- deployment & formation -----

  zone(side: number): { x0: number; x1: number; z0: number; z1: number } {
    const x1 = FIELD_W / 2 - 16, far = FIELD_D / 2 - 12;
    if (side === 0) return { x0: -x1, x1, z0: -far, z1: -30 };
    return { x0: -x1, x1, z0: this.wallZ !== null ? this.wallZ + 7 : 30, z1: far };
  }

  /** Before the battle begins: place units anywhere in your own zone. */
  deployTo(ids: number[], x: number, z: number) {
    if (!this.deploying) return;
    const us = ids.map((i) => this.get(i)).filter((u): u is BUnit => !!u);
    if (!us.length) return;
    const zn = this.zone(us[0].side);
    const cx = us.reduce((a, u) => a + u.x, 0) / us.length, cz = us.reduce((a, u) => a + u.z, 0) / us.length;
    for (const u of us) {
      u.x = clamp(x + (u.x - cx), zn.x0, zn.x1);
      u.z = clamp(z + (u.z - cz), zn.z0, zn.z1);
      u.tx = u.x; u.tz = u.z;
    }
  }

  /** Make a formation wider (thinner line) or deeper. */
  reform(ids: number[], wide: boolean) {
    for (const id of ids) {
      const u = this.get(id);
      if (u && !u.isHero) u.files = clamp(Math.round(u.files * (wide ? 1.4 : 1 / 1.4)), 4, Math.max(4, u.maxMen));
    }
  }

  begin() { this.deploying = false; }

  private across(u: BUnit, z: number): boolean {
    return this.wallZ !== null && (u.z < this.wallZ) !== (z < this.wallZ);
  }

  // ----- orders -----

  orderMove(ids: number[], x: number, z: number) {
    const us = ids.map((i) => this.get(i)).filter((u): u is BUnit => !!u && fighting(u));
    if (!us.length) return;
    const cx = us.reduce((a, u) => a + u.x, 0) / us.length, cz = us.reduce((a, u) => a + u.z, 0) / us.length;
    // tapping the wall or the gate means "storm the gate"
    if (this.wallZ !== null && us[0].side === 0 && z > this.wallZ - 16) {
      const gi = this.nearestGate(x);
      for (const u of us) u.gateIdx = gi;
      if (!this.anyOpen()) { x = this.gates[gi].x; z = this.wallZ + 8 + (cz - Math.min(...us.map((u) => u.z))); }
    }
    for (const u of us) {
      u.tx = clamp(x + (u.x - cx), -FIELD_W / 2 + 8, FIELD_W / 2 - 8);
      u.tz = clamp(z + (u.z - cz), -FIELD_D / 2 + 8, FIELD_D / 2 - 8);
      u.hasDest = true; u.targetId = 0; u.forceMove = u.engaged.length > 0; u.breakT = this.time + 6;
    }
    this.fx.push({ k: 'mark', x, z, color: 0x7fd0ff });
  }

  orderAttack(ids: number[], targetId: number) {
    const t = this.get(targetId);
    if (!t) return;
    for (const id of ids) {
      const u = this.get(id);
      if (!u || !fighting(u)) continue;
      u.targetId = targetId; u.hasDest = false; u.forceMove = false;
    }
    this.fx.push({ k: 'mark', x: t.x, z: t.z, color: 0xff6a5a });
  }

  halt(ids: number[]) {
    for (const id of ids) {
      const u = this.get(id);
      if (u) { u.hasDest = false; u.targetId = 0; u.forceMove = false; }
    }
  }

  withdraw() { if (this.winner === null) this.winner = (1 - this.playerSide) as 0 | 1; }

  /** Use hero ability `slot`. Returns an error string or null. */
  cast(side: 0 | 1, slot: number, x: number, z: number): string | null {
    const h = this.heroOf(side);
    if (!h || !active(h) || !h.hero) return 'Your hero has fallen';
    if (this.cds[side][slot] > 0) return 'Not ready';
    const ab = ABILITIES[HERO_CLASSES[h.hero.cls].abilities[slot]];
    const fk = h.hero.fork ?? 0, cls = h.hero.cls;
    const reach = ab.range * (cls === 'archmage' && fk === 1 ? 1.5 : cls === 'ranger' && fk === 1 ? 1.4 : 1);
    if (ab.target === 'ground' && Math.hypot(x - h.x, z - h.z) > reach) return 'Out of range';
    const bf = this.setup.sides[side].buffs;
    const mg = bf?.magic ?? 1;
    const arc = (heroStat(h.hero, 'arcana') + (bf?.arc ?? 0)) * mg, might = heroStat(h.hero, 'might') * mg;
    const area = cls === 'archmage' && fk === 2 ? 1.4 : 1;
    let cd = ab.cd * (bf?.cd ?? 1);
    const near = (cx: number, cz: number, r: number, enemy: boolean) =>
      this.units.filter((u) => active(u) && (u.side !== side) === enemy && Math.hypot(u.x - cx, u.z - cz) < r + unitRadius(u) * 0.5);
    switch (ab.id) {
      case 'fireball':
        this.hits.push({ at: this.time + 0.8, x, z, r: ab.radius * area, side, dmg: 160 + arc * 22, target: null, from: h });
        this.fx.push({ k: 'fireball', x0: h.x, z0: h.z, x1: x, z1: z, t: 0.8, r: ab.radius * area });
        break;
      case 'volley':
        this.hits.push({ at: this.time + 1.1, x, z, r: ab.radius, side, dmg: (140 + might * 15 + arc * 6) * (cls === 'ranger' && fk === 1 ? 1.2 : 1), target: null, from: h });
        this.fx.push({ k: 'volley', x0: h.x, z0: h.z, x1: x, z1: z, n: 60, t: 1.1, spread: ab.radius });
        break;
      case 'blizzard':
        this.zones.push({ x, z, r: ab.radius * area, until: this.time + 12, side, dps: 10 + arc * 2, slow: 0.5, mor: 1.2 });
        this.fx.push({ k: 'zone', x, z, r: ab.radius * area, color: 0x9fd8ff, t: 12 });
        break;
      case 'snare':
        { const trap = cls === 'ranger' && fk === 2, dur = trap ? 18 : 9;
        this.zones.push({ x, z, r: ab.radius, until: this.time + dur, side, dps: 4 + arc, slow: trap ? 0.06 : 0.15, mor: 0.5 });
        this.fx.push({ k: 'zone', x, z, r: ab.radius, color: 0x7ac46a, t: dur }); }
        break;
      case 'warcry':
        { const lord = cls === 'warlord' && fk === 2, r = ab.radius * (lord ? 1.6 : 1);
        for (const u of near(h.x, h.z, r, false)) { u.buffUntil = this.time + (lord ? 40 : 20); if (!u.isHero && u.state !== 'rout') u.morale = Math.min(100, u.morale + 15); }
        this.fx.push({ k: 'ring', x: h.x, z: h.z, r, color: 0xffc84a, t: 1.2 }); }
        break;
      case 'cleave':
        { const ts = near(h.x, h.z, ab.radius, true); for (const u of ts) this.hurt(u, (120 + might * 18) * Math.min(1, 3 / ts.length), h, 1.5); }
        this.fx.push({ k: 'ring', x: h.x, z: h.z, r: ab.radius, color: 0xff5a3a, t: 0.6 });
        if (cls === 'warlord' && fk === 1) cd = 15 * (bf?.cd ?? 1);
        break;
      case 'heal':
        for (const u of near(h.x, h.z, ab.radius, false)) {
          u.hp = Math.min(u.maxMen * u.hpPer, u.hp + 120 + arc * 20);
          u.men = Math.ceil(u.hp / u.hpPer);
          if (!u.isHero && u.state !== 'rout') u.morale = Math.min(100, u.morale + 10);
          if (cls === 'paladin' && fk === 2) u.guardUntil = this.time + 15;
        }
        this.fx.push({ k: 'ring', x: h.x, z: h.z, r: ab.radius, color: 0x7dffa8, t: 1.4 });
        break;
      case 'rally':
        { const shep = cls === 'paladin' && fk === 1;
        for (const u of near(h.x, h.z, ab.radius * (shep ? 1.5 : 1), false)) {
          if (u.isHero) continue;
          if (u.state === 'rout') { u.state = 'idle'; u.hasDest = false; u.targetId = 0; u.morale = shep ? 70 : 50; }
          else u.morale = Math.min(100, u.morale + 20);
        }
        this.fx.push({ k: 'ring', x: h.x, z: h.z, r: ab.radius * (shep ? 1.5 : 1), color: 0xffffff, t: 1.4 }); }
        break;
    }
    this.cds[side][slot] = cd;
    this.sounds.push('spell');
    return null;
  }

  // ----- damage -----

  private hurt(t: BUnit, dmg: number, from: BUnit | null, moraleK: number) {
    if (!active(t) || dmg <= 0) return;
    const before = t.men;
    t.hp -= dmg;
    if (t.hp <= 0) {
      t.hp = 0; t.men = 0; t.state = 'dead';
      if (t.isHero) {
        for (const u of this.units) if (u.side === t.side && !u.isHero && fighting(u)) u.morale -= 18;
        this.fx.push({ k: 'ring', x: t.x, z: t.z, r: 20, color: 0x222222, t: 1.5 });
      }
    } else t.men = Math.ceil(t.hp / t.hpPer);
    const lost = before - t.men;
    if (from) from.kills += lost;
    if (!t.isHero && lost > 0) t.morale -= (lost / t.maxMen) * 80 * moraleK;
  }

  private melee(u: BUnit, e: BUnit, dt: number, share: number) {
    const dx = u.x - e.x, dz = u.z - e.z;
    const l = Math.hypot(dx, dz) || 1;
    const dot = (dx / l) * Math.sin(e.face) + (dz / l) * Math.cos(e.face);
    const routing = e.state === 'rout';
    const eh = this.heroOf(e.side);
    const standard = !!eh && active(eh) && hasRelic(eh.hero, 'banner') && Math.hypot(eh.x - e.x, eh.z - e.z) < 45;
    const flank = routing ? 0.5 : e.isHero || standard ? 1 : dot < -0.4 ? 0.55 : dot < 0.3 ? 0.78 : 1;
    if (flank < 1 && !routing) { e.flankT = this.time; if (u.side === this.playerSide) this.flanked.add(e.id); }
    let ma = u.ma, wd = u.wd;
    if (u.chargeBuff > 0) { ma += u.charge; wd += u.charge / 3; }
    if (this.time < u.buffUntil) { ma += 12; wd *= 1.15; }
    if (u.kind === 'spear' && e.kind === 'cav') { ma += 14; wd *= 1.3; }
    if (u.kind === 'bow' && !u.isHero) ma -= 6;
    const n = u.isHero ? u.virt : Math.min(u.men, u.files * 2.2) * share;
    const md = e.md + (e.kind === 'spear' && u.kind === 'cav' ? 12 : 0) - (e.ford ? 10 : 0) + (this.time < e.guardUntil ? 10 : 0);
    const hit = clamp(0.35 + (ma - md * flank) / 80, 0.08, 0.92);
    const per = Math.max(1, wd * (1 - e.ar / (e.ar + 80)));
    this.hurt(e, n * 0.06 * hit * per * dt * (0.7 + Math.random() * 0.6), u, flank < 1 ? 1.35 : 1);
    if (!e.isHero && flank < 1 && !routing) e.morale -= (flank < 0.6 ? 3 : 1.5) * dt;
  }

  private shoot(u: BUnit, t: BUnit) {
    const dist = Math.hypot(t.x - u.x, t.z - u.z);
    const flight = 0.5 + dist / 75;
    const shooters = u.isHero ? 12 : u.men;
    const acc = 0.09 * (t.kind === 'cav' ? 1.3 : 1) * (t.isHero ? 0.25 : 1) * (t.moving ? 0.8 : 1);
    const cover = (this.across(u, t.z) && t.side === 1 ? 0.5 : 1) * (u.side === 1 && this.posternZone(t.x, t.z) ? 1.6 : 1); // sheltered behind the wall; exposed under the postern towers
    const per = Math.max(1, u.rdmg * (1 - t.ar / (t.ar + u.pierce)));
    this.hits.push({ at: this.time + flight, x: t.x, z: t.z, r: 0, side: u.side, dmg: shooters * acc * per * cover * (0.7 + Math.random() * 0.6), target: t, from: u });
    this.sounds.push('volley');
    this.fx.push({ k: 'volley', x0: u.x, z0: u.z, x1: t.x, z1: t.z, n: u.isHero ? 3 : Math.min(26, Math.ceil(u.men / 3)), t: flight, spread: u.isHero ? 1 : unitWidth(t) / 2 });
    u.ammo--;
    u.reload = u.isHero ? 2.2 : 3.4 + Math.random() * 0.6;
    u.face += clamp(angDiff(u.face, Math.atan2(t.x - u.x, t.z - u.z)), -1, 1);
  }

  // ----- AI -----

  private think(u: BUnit) {
    const isBow = u.kind === 'bow';
    const wz = this.wallZ;
    if (wz !== null && !isBow) {
      const spread = ((u.id * 53) % 21) - 10;
      if (u.side === 0 && !this.anyOpen()) { const gt = this.gates[u.gateIdx >= 0 ? u.gateIdx : 0]; u.tx = gt.x + spread * (gt.half / 17); u.tz = wz + 8; u.hasDest = true; u.targetId = 0; return; }
      if (u.side === 1) {
        // hold the breach: only fight what has reached the wall
        const e = this.nearestEnemy(u, 1e9, (x) => x.z > wz - 14);
        if (e && this.anyOpen()) { u.targetId = e.id; u.hasDest = false; }
        else { u.tx = spread * 2; u.tz = wz + 16 + ((u.id * 7) % 12); u.hasDest = true; u.targetId = 0; }
        return;
      }
    }
    if (!this.aiAdvance[u.side] && !isBow) return;
    if (u.isHero && !isBow) {
      const e = this.nearestEnemy(u, 70);
      if (e) { u.targetId = e.id; u.hasDest = false; return; }
      // follow own troops
      let cx = 0, cz = 0, n = 0;
      for (const f of this.units) if (f.side === u.side && !f.isHero && fighting(f)) { cx += f.x; cz += f.z; n++; }
      if (n) { u.tx = cx / n; u.tz = cz / n; u.hasDest = true; u.targetId = 0; }
      return;
    }
    if (isBow) {
      const e = this.nearestEnemy(u);
      if (!e) return;
      const d = Math.hypot(e.x - u.x, e.z - u.z);
      if (d > u.range * 0.92 && (this.aiAdvance[u.side] || d < u.range * 1.3)) { u.targetId = e.id; u.hasDest = false; }
      else if (d <= u.range) { u.targetId = e.id; u.hasDest = false; }
      return;
    }
    let e: BUnit | null = null;
    if (u.kind === 'cav') e = this.nearestEnemy(u, 1e9, (x) => x.kind === 'bow' && !x.isHero);
    if (!e) e = this.nearestEnemy(u, 1e9, (x) => !x.isHero) ?? this.nearestEnemy(u);
    if (e) { u.targetId = e.id; u.hasDest = false; }
  }

  private sideAI(side: 0 | 1) {
    const s = this.setup.sides[side];
    if (!this.aiAdvance[side]) {
      const attacker = side === 0;
      const close = this.units.some((e) => e.side !== side && fighting(e) && Math.abs(e.z) < 45);
      const shot = this.units.some((u) => u.side === side && this.time - u.shotAt < 2);
      if (side === 1 && this.wallZ !== null && !this.anyOpen()) { /* hold the walls */ }
      else if ((attacker && this.time > 2) || close || shot || this.time > 25) this.aiAdvance[side] = true;
    }
    const h = this.heroOf(side);
    if (!h || !active(h) || !s.hero) return;
    const abil = HERO_CLASSES[s.hero.cls].abilities;
    for (let slot = 0; slot < 2; slot++) {
      if (this.cds[side][slot] > 0) continue;
      const ab = ABILITIES[abil[slot]];
      const allies = this.units.filter((u) => u.side === side && active(u) && !u.isHero && Math.hypot(u.x - h.x, u.z - h.z) < ab.radius);
      if (ab.target === 'ground') {
        const t = this.units
          .filter((e) => e.side !== side && fighting(e) && !e.isHero && e.men > 15 && Math.hypot(e.x - h.x, e.z - h.z) < ab.range)
          .sort((a, b) => b.men - a.men)[0];
        if (t) this.cast(side, slot, t.x, t.z);
      } else if (ab.id === 'warcry') { if (allies.filter((u) => u.state === 'fight').length >= 2) this.cast(side, slot, h.x, h.z); }
      else if (ab.id === 'cleave') { if (h.engaged.length) this.cast(side, slot, h.x, h.z); }
      else if (ab.id === 'heal') { if (allies.filter((u) => u.men < u.maxMen * 0.75).length >= 2) this.cast(side, slot, h.x, h.z); }
      else if (ab.id === 'rally') { if (allies.some((u) => u.state === 'rout')) this.cast(side, slot, h.x, h.z); }
    }
  }

  // ----- main step -----

  step(dt: number) {
    if (this.winner !== null) return;
    this.time += dt;
    const us = this.units;
    for (const s of [0, 1]) for (let i = 0; i < 2; i++) this.cds[s][i] = Math.max(0, this.cds[s][i] - dt);
    for (const h of us) if (h.isHero && active(h) && hasRelic(h.hero, 'charm')) h.hp = Math.min(h.hpPer, h.hp + h.hpPer * 0.006 * dt);

    // zones
    this.zones = this.zones.filter((z) => z.until > this.time);
    for (const u of us) {
      u.slow = 1;
      u.ford = !!this.setup.river && Math.abs(u.z) < RIVER_HALF && Math.abs(u.x) > BRIDGE_HALF;
      if (u.ford && !u.isHero) u.slow = u.kind === 'cav' ? 0.5 : 0.42;
    }
    for (const z of this.zones) {
      for (const u of us) {
        if (u.side === z.side || !active(u) || Math.hypot(u.x - z.x, u.z - z.z) > z.r + unitRadius(u) * 0.4) continue;
        u.slow = Math.min(u.slow, z.slow);
        this.hurt(u, z.dps * dt, null, 1);
        if (!u.isHero) u.morale -= z.mor * dt;
      }
    }
    // delayed hits (missiles, spells)
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i];
      if (h.at > this.time) continue;
      this.hits.splice(i, 1);
      if (h.target) { this.hurt(h.target, h.dmg, h.from, 1); h.target.shotAt = this.time; }
      else {
        // a blast has a fixed punch: stacked regiments share it rather than each taking all of it
        const ts = us.filter((u) => u.side !== h.side && active(u) && Math.hypot(u.x - h.x, u.z - h.z) < h.r + unitRadius(u) * 0.5);
        for (const u of ts) { this.hurt(u, h.dmg * (u.isHero ? 0.5 : 1) * Math.min(1, 3 / ts.length), h.from, 1.2); if (!u.isHero) u.morale -= 3; }
        this.fx.push({ k: 'ring', x: h.x, z: h.z, r: h.r, color: 0xff8a2a, t: 0.7 });
        this.sounds.push('boom');
      }
    }

    // AI
    this.aiTimer -= dt;
    if (this.aiTimer <= 0) {
      this.aiTimer = 1;
      for (const s of [0, 1] as const) if (!this.setup.sides[s].player) this.sideAI(s);
    }

    // contacts
    for (const u of us) u.engaged.length = 0;
    for (let i = 0; i < us.length; i++) {
      const a = us[i];
      if (!active(a)) continue;
      for (let j = i + 1; j < us.length; j++) {
        const b = us[j];
        if (!active(b)) continue;
        const cd = Math.hypot(a.x - b.x, a.z - b.z);
        const ra = unitRadius(a), rb = unitRadius(b);
        if (cd > ra + rb + 3) continue;
        if (a.side !== b.side && this.across(a, b.z) && !(this.openAt(a.x, 12) && this.openAt(b.x, 12))) continue;
        if (a.side === b.side) {
          if (cd < (ra + rb) * 0.6 && cd > 0.01 && !this.deploying && a.state !== 'fight' && b.state !== 'fight') {
            const p = (6 * dt) / cd;
            a.x += (a.x - b.x) * p; a.z += (a.z - b.z) * p;
            b.x -= (a.x - b.x) * p; b.z -= (a.z - b.z) * p;
          }
          continue;
        }
        const wa = unitWidth(a) / 2, wb = unitWidth(b) / 2, da = unitDepth(a) / 2, db = unitDepth(b) / 2;
        const ax = a.x - Math.sin(a.face) * da, az = a.z - Math.cos(a.face) * da;
        const bx = b.x - Math.sin(b.face) * db, bz = b.z - Math.cos(b.face) * db;
        const arx = Math.cos(a.face) * wa, arz = -Math.sin(a.face) * wa;
        const brx = Math.cos(b.face) * wb, brz = -Math.sin(b.face) * wb;
        const d = Math.min(
          ptSeg(ax, az, bx - brx, bz - brz, bx + brx, bz + brz), ptSeg(bx, bz, ax - arx, az - arz, ax + arx, az + arz),
          ptSeg(ax - arx, az - arz, bx - brx, bz - brz, bx + brx, bz + brz), ptSeg(ax + arx, az + arz, bx - brx, bz - brz, bx + brx, bz + brz),
          ptSeg(bx - brx, bz - brz, ax - arx, az - arz, ax + arx, az + arz), ptSeg(bx + brx, bz + brz, ax - arx, az - arz, ax + arx, az + arz),
        );
        if (d < da + db + 1.6) { a.engaged.push(b); b.engaged.push(a); }
      }
    }

    const lowSide = [0, 1].map((s) => this.menOf(s) < this.startMen[s] * 0.3);

    for (const u of us) {
      if (!active(u)) continue;
      u.chargeBuff = Math.max(0, u.chargeBuff - dt);
      u.reload -= dt;
      u.moving = false;
      const dirZ = u.side === 0 ? -1 : 1; // home edge

      if (u.state === 'rout') {
        const hh = this.heroOf(u.side);
        if (u.rallies < 1 && hh && active(hh) && hasRelic(hh.hero, 'horn') && Math.hypot(hh.x - u.x, hh.z - u.z) < 50) { u.state = 'idle'; u.rallies++; u.morale = 45; u.hasDest = false; u.targetId = 0; this.fx.push({ k: 'ring', x: u.x, z: u.z, r: 14, color: 0xffd45a, t: 0.8 }); continue; }
        u.face += clamp(angDiff(u.face, dirZ > 0 ? 0 : Math.PI), -4 * dt, 4 * dt);
        u.z += dirZ * u.speed * 1.25 * u.slow * dt;
        u.moving = true;
        const near = this.nearestEnemy(u, 50);
        if (!near) u.morale += 4 * dt;
        if (u.morale > 35 && u.rallies < 1 && u.men > u.maxMen * 0.2) { u.state = 'idle'; u.rallies++; u.hasDest = false; u.targetId = 0; }
        if (Math.abs(u.z) > FIELD_D / 2 - 4) u.state = 'fled';
        continue;
      }

      // thinking for AI-controlled sides
      if (!this.setup.sides[u.side].player) {
        u.think -= dt;
        if (u.think <= 0) { u.think = 0.8; this.think(u); }
      }

      // morale
      if (!u.isHero) {
        const hero = this.heroOf(u.side);
        if (u.engaged.length === 0 && this.time - u.shotAt > 4) u.morale += 2 * dt;
        if (hero && active(hero) && Math.hypot(hero.x - u.x, hero.z - u.z) < 50) u.morale += 1.2 * dt;
        if (lowSide[u.side]) u.morale -= 1.5 * dt;
        u.morale = Math.min(u.morale, Math.max(u.lead, 60));
        if (u.morale <= 0) {
          u.state = 'rout'; u.morale = 0; u.hasDest = false; u.targetId = 0;
          this.sounds.push('rout');
          for (const f of us) if (f !== u && f.side === u.side && !f.isHero && fighting(f) && Math.hypot(f.x - u.x, f.z - u.z) < 55) f.morale -= 7;
          continue;
        }
      }

      let target = u.targetId ? this.get(u.targetId) : undefined;
      if (target && !fighting(target)) { target = undefined; u.targetId = 0; }

      const foes = u.engaged;
      if (u.forceMove && this.time > u.breakT) u.forceMove = false;
      if (foes.length && !u.forceMove) {
        // melee
        u.state = 'fight';
        if (!u.wasFighting) {
          if (u.run > 1.5) {
            u.chargeBuff = 7;
            const e = foes[0];
            const front = (u.x - e.x) * Math.sin(e.face) + (u.z - e.z) * Math.cos(e.face) > 0;
            if (u.kind === 'cav' && e.kind === 'spear' && front && e.state !== 'rout') u.chargeBuff = 0;
          }
          u.wasFighting = true;
        }
        u.run = 0;
        const main = foes.find((e) => e.id === u.targetId) ?? foes[0];
        u.face += clamp(angDiff(u.face, Math.atan2(main.x - u.x, main.z - u.z)), -0.9 * dt, 0.9 * dt);
        for (const e of foes) this.melee(u, e, dt, 1 / foes.length);
        continue;
      }
      u.wasFighting = false;

      // ranged fire
      const reach = u.range * (this.wallZ !== null && u.side === 1 && u.z > this.wallZ && u.z < this.wallZ + 18 ? 1.25 : 1);
      const canShoot = u.range > 0 && u.ammo > 0 && !foes.length;
      let shootT: BUnit | null = null;
      if (canShoot) {
        if (target && Math.hypot(target.x - u.x, target.z - u.z) <= reach) shootT = target;
        else shootT = this.nearestEnemy(u, reach);
      }
      if (shootT && !u.hasDest) {
        if (u.reload <= 0) this.shoot(u, shootT);
        if (!target || target === shootT) { u.state = 'idle'; u.run = 0; continue; }
      }

      // auto-engage for idle melee troops
      if (!target && !u.hasDest && !canShoot) {
        const e = this.nearestEnemy(u, u.isHero ? 16 : 24);
        if (e) { u.targetId = e.id; target = e; }
      }

      // movement
      let gx = u.x, gz = u.z, go = false;
      if (target) { gx = target.x; gz = target.z; go = true; }
      else if (u.hasDest) { gx = u.tx; gz = u.tz; go = true; }
      const wz = this.wallZ;
      u.blocked = false;
      if (go && wz !== null && this.across(u, gz)) {
        // the only ways through a wall are its gates
        const sgn = u.z < wz ? -1 : 1;
        const oi = this.nearestGate(u.x, true);
        if (oi < 0) {
          if (u.side === 1) go = false;
          else {
            const gt = this.gates[u.gateIdx >= 0 ? u.gateIdx : this.nearestGate(u.x)];
            if (Math.abs(u.x - gt.x) < gt.half + 14 && wz - u.z < 13 + unitDepth(u) / 2 && !u.isHero && u.kind !== 'bow') {
              // battering the gate
              gt.hp -= Math.min(u.men, u.files * 2.2) * u.wd * 0.12 * dt * (this.setup.sides[0].buffs?.siege ?? 1);
              u.state = 'fight'; u.run = 0; u.blocked = true;
              if (gt.hp <= 0) { gt.hp = 0; this.fx.push({ k: 'ring', x: gt.x, z: wz, r: gt.half + 9, color: 0xffb03a, t: 1.2 }); this.sounds.push('boom'); }
              continue;
            }
            gx = gt.x + (((u.id * 53) % 21) - 10) * (gt.half / 17); gz = wz + sgn * 7; u.blocked = u.kind === 'bow' || u.isHero;
          }
        } else {
          const og = this.gates[oi];
          const nearGate = Math.hypot(u.x - og.x, u.z - (wz + sgn * 9)) < 7 || (Math.abs(u.x - og.x) < og.half - 4 && Math.abs(u.z - wz) < 10);
          if (nearGate) { gx = og.x; gz = wz - sgn * 12; } else { gx = og.x; gz = wz + sgn * 9; }
        }
      }
      if (go) {
        const dx = gx - u.x, dz = gz - u.z;
        const dist = Math.hypot(dx, dz) || 0.001;
        if (dist < 1.2 && !target && gx === u.tx && gz === u.tz) { u.hasDest = false; u.forceMove = false; u.state = 'idle'; u.run = 0; continue; }
        const want = Math.atan2(dx, dz);
        const turn = angDiff(u.face, want);
        u.face += clamp(turn, -2.6 * dt, 2.6 * dt);
        const k = Math.abs(turn) < 0.7 ? 1 : 0.35;
        const v = u.speed * u.slow * k * (foes.length ? 0.7 : 1);
        const stepLen = Math.min(dist, v * dt);
        u.x = clamp(u.x + (dx / dist) * stepLen, -FIELD_W / 2 + 4, FIELD_W / 2 - 4);
        const nz = clamp(u.z + (dz / dist) * stepLen, -FIELD_D / 2 + 4, FIELD_D / 2 - 4);
        if (wz !== null && (u.z < wz) !== (nz < wz) && !this.openAt(u.x, -2)) u.z = wz + (u.z < wz ? -0.5 : 0.5);
        else u.z = nz;
        u.state = 'move'; u.moving = true;
        u.run = k === 1 && u.slow > 0.6 ? u.run + dt : 0;
      } else { u.state = 'idle'; u.run = 0; }
    }

    // victory
    for (const s of [0, 1] as const) {
      if (!us.some((u) => u.side === s && fighting(u))) { this.winner = (1 - s) as 0 | 1; break; }
    }
    if (this.winner === null && this.time > 900) this.winner = 1;
  }

  /** Write survivors back to the campaign regiments. */
  /** Drill score out of 100: troops kept alive, and whether you struck an enemy's flank. */
  drillScore(): { score: number; kept: number; flanks: number } {
    let start = 0, now = 0;
    for (const u of this.units) if (u.side === this.playerSide && !u.isHero) { start += u.maxMen; now += u.state === 'dead' || u.state === 'fled' ? 0 : u.men; }
    const kept = start ? now / start : 0, flanks = this.flanked.size;
    const won = this.winner === this.playerSide;
    return { score: Math.round((won ? 20 : 0) + kept * 55 + Math.min(1, flanks / 2) * 25), kept, flanks };
  }

  finish(): { attackerWon: boolean; heroFell: [boolean, boolean]; lost: [number, number] } {
    const w = this.winner ?? 1;
    const lost: [number, number] = [0, 0];
    const heroFell: [boolean, boolean] = [false, false];
    for (const u of this.units) {
      if (u.isHero) { if (u.state === 'dead') heroFell[u.side] = true; continue; }
      const r = u.src!;
      const start = u.maxMen;
      const alive = u.state === 'dead' ? 0 : u.men;
      const end = u.side === w ? alive + Math.round((start - alive) * 0.3) : Math.round(alive * 0.75);
      lost[u.side] += start - end;
      r.men = end;
      r.xp += Math.round(u.kills / 3);
    }
    return { attackerWon: w === 0, heroFell, lost };
  }
}
