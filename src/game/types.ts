import type { FeatureKind } from '../castle/plan';
import type { TowerKind } from '../castle/towers';
import type { FighterDef, FoeDef, FoeKind, Hurt, SquadKind } from './data';

export interface Post { id: number; x: number; z: number }
export type StructType = 'keep' | 'wall' | 'gate' | 'tower' | 'build';
export interface Struct {
  id: number; type: StructType; kind: TowerKind | FeatureKind | ''; level: number; look: number;
  x: number; z: number; ry: number;
  /** ends of a wall or gate */ a: number; b: number;
  /** the post a tower stands on, 0 when it stands alone */ post: number;
  hp: number; max: number;
  /** 0..1 while going up */ built: number;
  ruin: boolean;
  /** built this day: full price back */ fresh: boolean; paid: import('./data').Bag;
  cool: number; aim: number; stun: number; burn: number; kills: number;
  /** output share for woodcutters among trees */ yield: number;
  /** level 3 towers: the way it has learned */ mastery?: import('./loop').Mastery;
  /** the keep only: its halls, corner towers and crown */ parts?: import('../castle/parts').Part[];
}
export type Act = 'idle' | 'walk' | 'run' | 'attack' | 'roar' | 'stomp' | 'cast' | 'die' | 'cheer';
export interface Unit {
  id: number; foe: boolean; kind: SquadKind | 'hero' | FoeKind; def: FighterDef; hp: number; max: number;
  x: number; z: number; y: number; vx: number; vz: number; yaw: number;
  act: Act; t: number; struck: boolean; cool: number;
  mark: Unit | null; goal: Struct | null; think: number;
  slow: number; slowT: number; freeze: number; burn: number; burnD: number; rage: number; flash: number; shield: number;
  squad: Squad | null; slot: number; up: number; fly: number; pitch: number;
  dead: boolean; seed: number; front: number; worth: number; dmgK: number;
  /** what it carries against you */ guard?: import('./loop').Answer; /** marked by a flare, pulled down by a net, pinned by a chain: until then */ lit?: number; netted?: number; pinned?: number; /** has been through the stakes */ staked?: boolean;
  boss: BossState | null; inside: boolean; stuck: number;
}
export interface BossState { sp: number; sp2: number; phase: string; pt: number; a: number; n: number; tx: number; tz: number; ty: number; vx: number; vz: number; called: number }
export interface Squad { id: number; kind: SquadKind | 'hero'; x: number; z: number; wall: number; men: Unit[]; home: number; level: number; ry: number }
export interface Shot {
  kind: 'arrow' | 'bolt' | 'stone' | 'hex' | 'boulder' | 'acid' | 'keg'; foe: boolean;
  x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t: number; dur: number; arc: number;
  mark: Unit | null; goal: Struct | null; dmg: number; hurt: Hurt; splash: number; pierce: number; from: Struct | null; fire: boolean;
}
/** Burning ground, acid pools, frost. */
export interface Zone { kind: 'fire' | 'acid' | 'frost' | 'rubble'; x: number; z: number; r: number; t: number; dps: number; foe: boolean }

/** Sharpened logs across a road, for one night. */
export interface Stakes { front: number; x: number; z: number; ry: number; paid: number }

/** What just happened, for pictures and sound. */
export type Ev =
  | { k: 'shoot'; what: string; x: number; y: number; z: number; id?: number }
  | { k: 'hit'; what: string; x: number; y: number; z: number; big?: number; foe?: boolean }
  | { k: 'bolt'; pts: [number, number, number][] }
  | { k: 'pulse'; what: 'frost' | 'stomp' | 'roar' | 'heal' | 'raise' | 'masons'; x: number; y: number; z: number; r: number }
  | { k: 'flame'; x: number; y: number; z: number; tx: number; ty: number; tz: number; w: number; blue?: boolean }
  | { k: 'die'; u: Unit } | { k: 'struck'; s: Struct; x: number; z: number; big: number } | { k: 'fall'; s: Struct } | { k: 'built'; s: Struct } | { k: 'add'; s: Struct } | { k: 'gone'; s: Struct } | { k: 'change'; s: Struct } | { k: 'part'; id: number; done?: boolean } | { k: 'posts' } | { k: 'trees' }
  | { k: 'coin'; x: number; y: number; z: number; n: number }
  | { k: 'phase'; phase: Phase } | { k: 'horn'; front: number } | { k: 'boss'; u: Unit } | { k: 'bossdown'; u: Unit } | { k: 'won' } | { k: 'lost' }
  | { k: 'say'; text: string; tone: 'warn' | 'good' | 'info'; x?: number; z?: number; id?: string }
  | { k: 'power'; what: string; x: number; z: number; r: number } | { k: 'strike'; x: number; y: number; z: number } | { k: 'star'; x: number; y: number; z: number };
export type Phase = 'day' | 'dusk' | 'night' | 'dawn';
export interface Pulse { at: number; front: number; units: FoeKind[] }
export interface Plan { n: number; fronts: number[]; hidden: number; pulses: Pulse[]; count: Partial<Record<FoeKind, number>>; boss: FoeKind | null; /** the night that decides the castle */ last: boolean; night: import('./data').NightKind; /** what they learned from you */ answers: import('./loop').Answer[]; /** the last of these is not known */ veiled: boolean; /** the night that ends a chapter */ set: SetPiece | null }
export type SetPiece = 'rush' | 'siege' | 'sky';
export interface Route { front: number; pts: [number, number][]; guard: number; need: number; grade: 0 | 1 | 2 | 3; breach: Struct | null }
export type { FoeDef };
