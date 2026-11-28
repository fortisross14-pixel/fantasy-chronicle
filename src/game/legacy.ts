// The legacy: what you keep between games. Wins open peoples and maps; each people levels up
// on its own and earns special buildings, special units, hero slots and hero rarities.
import { BUILDINGS, MAPS, RACES, UNITS, type MapDef, type RaceId } from './data';

export interface Legacy { v: number; wins: number; games: number; first: RaceId | null; xp: Record<RaceId, number>; best: Record<string, number>; long?: number }
const KEY = 'citadels-legions-legacy';
export const MAIN_RACES: RaceId[] = ['human', 'elf', 'orc'];
/** Wins needed before a people can be played (after your first choice). */
export const RACE_WINS: Record<RaceId, number> = { human: 1, elf: 1, orc: 1, dwarf: 3, goblin: 5 };
export const LEVEL_XP = [0, 100, 260, 460, 720, 1050, 1450, 1950, 2550, 3300];
export const MAX_LEVEL = LEVEL_XP.length;

export function loadLegacy(): Legacy {
  const fresh: Legacy = { v: 1, wins: 0, games: 0, first: null, xp: { human: 0, elf: 0, dwarf: 0, orc: 0, goblin: 0 }, best: {} };
  try { return { ...fresh, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Legacy>) }; } catch { return fresh; }
}
export function saveLegacy(l: Legacy) { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* ignore */ } }

export function levelOf(xp: number): number {
  let n = 1;
  while (n < MAX_LEVEL && xp >= LEVEL_XP[n]) n++;
  return n;
}
export const raceLevel = (l: Legacy, r: RaceId) => levelOf(l.xp[r]);
export function raceOpen(l: Legacy, r: RaceId): boolean {
  if (l.first === null) return MAIN_RACES.includes(r);
  // the other great peoples also open after two full games (15 minutes or more), won or not
  if (MAIN_RACES.includes(r) && (l.long ?? 0) >= 2) return true;
  return r === l.first || l.wins >= RACE_WINS[r];
}
export const mapOpen = (l: Legacy, m: MapDef) => l.wins >= m.wins;
export const heroSlots = (lvl: number) => 1 + (lvl >= 4 ? 1 : 0) + (lvl >= 8 ? 1 : 0);
export const maxRarity = (lvl: number) => (lvl >= 10 ? 3 : lvl >= 9 ? 2 : lvl >= 5 ? 1 : 0);

/** What each level of a people opens. */
export function track(r: RaceId): { lvl: number; text: string }[] {
  const b = BUILDINGS.filter((x) => x.race === r).sort((a, c) => (a.lvl ?? 0) - (c.lvl ?? 0));
  const u = UNITS.filter((x) => x.race === r && x.lvl).sort((a, c) => (a.lvl ?? 0) - (c.lvl ?? 0));
  return [
    { lvl: 2, text: `Building: ${b[0]?.name}` }, { lvl: 3, text: `Unit: ${u[0]?.name}` }, { lvl: 4, text: 'Second hero' }, { lvl: 5, text: 'Rare heroes' },
    { lvl: 6, text: `Building: ${b[1]?.name}` }, { lvl: 7, text: `Unit: ${u[1]?.name}` }, { lvl: 8, text: 'Third hero' }, { lvl: 9, text: 'Epic heroes' }, { lvl: 10, text: 'Legendary heroes' },
  ];
}

export interface Reward { xp: number; from: number; to: number; unlocks: string[] }
/** Bank the result of a finished game. */
export function award(race: RaceId, map: MapDef, won: boolean, cities: number, minutes: number, extra = 0): Reward {
  const l = loadLegacy();
  const before = { wins: l.wins, lvl: raceLevel(l, race), open: Object.fromEntries((Object.keys(RACE_WINS) as RaceId[]).map((r) => [r, raceOpen({ ...l, first: l.first ?? race }, r)])) as Record<RaceId, boolean> };
  const total = map.cities.length - map.allies.length;
  let xp = won ? 110 + 15 * cities + 40 * map.enemies.length : 25 + Math.min(45, Math.round(minutes * 1.5)) + 8 * Math.max(0, cities - 1);
  if (won && minutes <= map.par) xp += 40;
  if (won && cities >= total) xp += 60; // every town on the map is yours
  xp = Math.round(xp * map.mult) + extra;
  if (minutes >= 15) l.long = (l.long ?? 0) + 1;
  l.games++;
  if (l.first === null) l.first = race;
  if (won) { l.wins++; if (!l.best[map.id] || minutes < l.best[map.id]) l.best[map.id] = Math.round(minutes * 10) / 10; }
  l.xp[race] += xp;
  saveLegacy(l);
  const unlocks: string[] = [];
  const after = raceLevel(l, race);
  for (const t of track(race)) if (t.lvl > before.lvl && t.lvl <= after) unlocks.push(`${RACES[race].plural}: ${t.text}`);
  if (extra) unlocks.unshift(`${map.bonus.name}: +${extra} legacy`);
  for (const r of Object.keys(RACE_WINS) as RaceId[]) if (r !== l.first && !before.open[r] && raceOpen(l, r)) unlocks.push(`New people: ${RACES[r].plural}`);
  for (const m of MAPS) if (before.wins < m.wins && l.wins >= m.wins) unlocks.push(`New map: ${m.name} (${m.kind})`);
  return { xp, from: before.lvl, to: after, unlocks };
}
