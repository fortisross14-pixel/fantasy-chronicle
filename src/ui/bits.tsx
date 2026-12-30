import { Flame, Shield, Swords } from 'lucide-react';
import { useSyncExternalStore, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { BUILDS, KEEPS, LEVELS, POWERS, RES, RES_NAME, TOWERS, TROOPS, type Bag, type Res, type Unlock } from '../game/data';
import { ROOFS, STONES } from '../game/look';
import type { Play } from '../game/play';
import type { Struct } from '../game/types';
import type { FeatureKind } from '../castle/plan';
import type { TowerKind } from '../castle/towers';
import { MAPS } from '../world/maps';

export const art = (p: string) => `${import.meta.env.BASE_URL}art/${p}.webp`;
/** A phone, held either way: one thing at a time, panels from below. The same rule stands in phone.css. */
export const PHONE = '(max-width: 620px), (max-height: 480px)';
const phoneQ = matchMedia(PHONE);
export const usePhone = () => useSyncExternalStore((f) => { phoneQ.addEventListener('change', f); return () => phoneQ.removeEventListener('change', f); }, () => phoneQ.matches);
export const usePlay = (p: Play) => useSyncExternalStore(p.sub, p.snap);
export const clock = (s: number) => { const t = Math.max(0, Math.ceil(s)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
export const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

export function ResIcon({ r, size = 22 }: { r: Res | 'people' | 'splendour'; size?: number }) {
  const p = { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true } as const;
  if (r === 'gold') return <svg {...p}><ellipse cx="12" cy="16.4" rx="8.6" ry="4.4" fill="#8f5f14" /><ellipse cx="12" cy="13.6" rx="8.6" ry="4.4" fill="#d9a441" /><ellipse cx="12" cy="12" rx="8.6" ry="4.4" fill="#a87419" /><ellipse cx="12" cy="9.4" rx="8.6" ry="4.4" fill="#f3c767" /><ellipse cx="12" cy="9.4" rx="5.4" ry="2.5" fill="none" stroke="#a87419" strokeWidth="1.1" /></svg>;
  if (r === 'wood') return <svg {...p}><path d="M4.5 13.5 15 6.2l5.2 3.4L9.6 17.2z" fill="#8a5a30" /><path d="M4.5 13.5 15 6.2l1.6 1L6 14.6z" fill="#b17a45" /><ellipse cx="7.1" cy="15.6" rx="3.5" ry="3.9" fill="#e2b77c" /><ellipse cx="7.1" cy="15.6" rx="1.9" ry="2.2" fill="none" stroke="#9c6a37" strokeWidth="1" /></svg>;
  if (r === 'stone') return <svg {...p}><path d="M3 10.2 12 6l9 4.2-9 4.4z" fill="#d6d2c6" /><path d="M3 10.2v6L12 21v-6.4z" fill="#9b978c" /><path d="M21 10.2v6L12 21v-6.4z" fill="#77746c" /></svg>;
  if (r === 'essence') return <svg {...p}><path d="M12 1.8 18 9l-6 13.2L6 9z" fill="#58b9e8" /><path d="M12 1.8 18 9h-6z" fill="#a9e4fb" /><path d="M12 9h6l-6 13.2z" fill="#2f7fb8" /></svg>;
  if (r === 'people') return <svg {...p}><circle cx="12" cy="7.2" r="3.9" fill="#e6c59f" /><path d="M4.2 21c.2-5.8 3.3-8.6 7.8-8.6s7.6 2.8 7.8 8.6z" fill="#3c6ea8" /></svg>;
  return <svg {...p}><path d="M3 18.6 2.2 7.8l5.2 4.1L12 4.4l4.6 7.5 5.2-4.1-.8 10.8z" fill="#e9b94f" /><path d="M3 18.6h18v2.2H3z" fill="#a87419" /><circle cx="12" cy="15.2" r="1.7" fill="#b3372c" /></svg>;
}
export function Cost({ bag, play, size = 17, crew = 0 }: { bag: Bag; play?: Play; size?: number; /** people it takes */ crew?: number }) {
  const list = RES.filter((r) => bag[r]), p = crew && play ? play.sim.people : null; if (!list.length && !crew) return <span className="cost">Free</span>;
  return <span className="cost">{list.map((r) => <span key={r} className={play && play.sim.res[r] + 0.01 < bag[r]! ? 'short' : ''} title={RES_NAME[r]}><ResIcon r={r} size={size} />{Math.round(bag[r]!)}</span>)}{!!crew && <span className={p && p.used + crew > p.have ? 'short' : ''} title="People"><ResIcon r="people" size={size} />{crew}</span>}</span>;
}
type B = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'gold' | 'blue' | 'red' | 'plain'; children?: ReactNode };
export const Btn = ({ tone = 'blue', className = '', ...p }: B) => <button type="button" className={`btn ${tone} ${className}`} {...p} />;
export const SHIELD = 'M4 3h92v52c0 30-22 47-46 60C26 102 4 85 4 55z';

/** Plain name, picture and one line for anything a level can give. */
export function gift(u: Unlock): { name: string; line: string; pic?: string; swatch?: string; icon?: string } {
  const [a, b] = u.split(':');
  if (a === 'tower') { const d = TOWERS[b as TowerKind]; return { name: d.name, line: d.line, pic: `tower/${b}2` }; }
  if (a === 'build') { const d = BUILDS[b as FeatureKind]; return { name: d.name, line: d.line, pic: `build/${b}` }; }
  if (a === 'squad') { const d = TROOPS[b as 'archer']; return { name: d.name, line: d.line, pic: `unit/${b}` }; }
  if (a === 'power') { const d = POWERS[b as 'volley']; return { name: d.name, line: d.line, icon: b }; }
  if (a === 'wall') return { name: 'Great walls', line: 'Twice the strength, with towers of their own.', pic: 'wall/3' };
  if (a === 'rank') return { name: 'Third rank', line: 'Towers, gates and workshops can go up to level three.', pic: 'tower/archer3' };
  if (a === 'keep') return { name: `Keep, level ${b}`, line: `${KEEPS[Number(b) - 1].hp} strength and homes for ${KEEPS[Number(b) - 1].people}.`, pic: `keep/${b}` };
  if (a === 'stone') return { name: STONES[b as 'ashlar'].name, line: 'A new stone for the whole castle.', swatch: STONES[b as 'ashlar'].swatch };
  if (a === 'roof') return { name: ROOFS[b as 'slate'].name, line: 'New roofs for the whole castle.', swatch: ROOFS[b as 'slate'].swatch };
  return { name: 'The endless siege', line: 'Any castle, as many nights as you can stand.' };
}
/** Which castle gives this, if the player has not got it yet. */
export const givenBy = (u: Unlock) => { const i = LEVELS.findIndex((l) => l.gift.includes(u)); return i < 0 ? '' : MAPS[LEVELS[i].map].name; };
export function nameOf(s: Struct): string { return s.type === 'keep' ? 'The keep' : s.type === 'wall' ? ['', 'Palisade', 'Stone wall', 'Great wall'][s.level] : s.type === 'gate' ? 'Gate' : s.type === 'tower' ? TOWERS[s.kind as TowerKind].name : BUILDS[s.kind as FeatureKind].name; }
export function picOf(s: Struct): string { return s.type === 'keep' ? `keep/${s.level}` : s.type === 'wall' ? `wall/${s.level}` : s.type === 'gate' ? `wall/gate${s.level}` : s.type === 'tower' ? `tower/${s.kind}${s.level}` : `build/${s.kind}`; }
export const RANK_ICON = [Shield, Swords, Flame];
export const Stars = ({ n, size = 22 }: { n: number; size?: number }) => <span className="stars" role="img" aria-label={`${n} of 3 crowns`}>{[0, 1, 2].map((i) => <span key={i} className={i < n ? 'on' : ''}><ResIcon r="splendour" size={size} /></span>)}</span>;
