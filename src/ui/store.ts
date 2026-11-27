import { useSyncExternalStore } from 'react';
import type { Game } from '../game/state';

let game: Game | null = null;
let version = 0;
const subs = new Set<() => void>();

export function setGame(g: Game | null) { game = g; touch(); }
export function getGame(): Game | null { return game; }
export function touch() { version++; subs.forEach((f) => f()); }
/** Run a change on the game and refresh the screen. */
export function act<T>(fn: (g: Game) => T): T | undefined {
  if (!game) return undefined;
  const r = fn(game);
  touch();
  return r;
}
export function useGame(): Game | null {
  useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => version);
  return game;
}
