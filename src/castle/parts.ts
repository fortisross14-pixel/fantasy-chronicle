// The parts of the main building: sizes and places. What they cost and do is in game/data.ts.
export type WingKind = 'great' | 'store' | 'guard' | 'chapel' | 'treasury' | 'library' | 'royal';
export type TurretKind = 'round' | 'square' | 'bell' | 'wizard' | 'lantern';
export type CrownKind = 'roof' | 'battle' | 'spire' | 'dome';
export type PartKind = WingKind | TurretKind | CrownKind;
/** One part. Places: 0 to 3 are the sides (front, right, back, left), 4 to 7 the corners after them, 8 is the top of the core. */
export interface Part { slot: number; kind: PartKind; floors: number; /** 0..1 while going up */ built: number; fresh: boolean; paid: { gold?: number; wood?: number; stone?: number; essence?: number } }

/** Height of the terrace at each level of the keep. */
export const BASE = [0.5, 0.8, 1.1, 1.5, 2.0];
export const CORE = 9, FLOOR = 4.0;
export const HALL = { w: 8.7, d: 4.8, floor: 3.8 }, TOWER = { r: 2.4, floor: 4.0, foot: 4.0 };
export const TOP = 8;
const SIDE = CORE / 2 + HALL.d / 2, CORNER = 6.6;
export const slotType = (slot: number): 'wing' | 'turret' | 'crown' => (slot === TOP ? 'crown' : slot < 4 ? 'wing' : 'turret');
/** Middle of a place, and the way it is turned, seen from the keep with its front at +z. */
export function slotAt(slot: number): { x: number; z: number; ry: number } {
  if (slot === TOP) return { x: 0, z: 0, ry: 0 }; const ry = ((slot % 4) * Math.PI) / 2, c = Math.round(Math.cos(ry)), s = Math.round(Math.sin(ry));
  return slot < 4 ? { x: SIDE * s, z: SIDE * c, ry } : { x: CORNER * (c + s), z: CORNER * (c - s), ry };
}
/** Which place a spot belongs to. */
export function slotOf(x: number, z: number): number {
  const c = CORE / 2, i = x > c ? 1 : x < -c ? -1 : 0, j = z > c ? 1 : z < -c ? -1 : 0;
  return !i && !j ? TOP : !i ? (j > 0 ? 0 : 2) : !j ? (i > 0 ? 1 : 3) : i > 0 ? (j > 0 ? 4 : 5) : j < 0 ? 6 : 7;
}
/** Walls only, without the roof: enough to see what the mouse points at. */
export const partHeight = (p: Part, level: number) => BASE[level - 1] + (p.slot === TOP ? level * FLOOR + 9 : p.slot < 4 ? p.floors * HALL.floor + 4 : p.floors * TOWER.floor + TOWER.foot + 6);
