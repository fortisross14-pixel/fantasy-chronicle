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
  queueSave();
  return r;
}

// Every player action is saved shortly after it happens, even while paused; bursts of taps are
// written once. A pending write is flushed when the page is hidden or closed.
let saver: ((g: Game) => void) | null = null;
let timer = 0;
export function setSaver(fn: (g: Game) => void) { saver = fn; }
export function queueSave() {
  if (!game || !saver) return;
  window.clearTimeout(timer);
  timer = window.setTimeout(flushSave, 350);
}
export function flushSave() {
  window.clearTimeout(timer);
  timer = 0;
  if (game && saver) saver(game);
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushSave);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });
}
export function useGame(): Game | null {
  useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => version);
  return game;
}
