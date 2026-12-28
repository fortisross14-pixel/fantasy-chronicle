import type { Store } from '../game/store';
declare const __VERSION__: string, __BUILT__: string;
export const VERSION = __VERSION__, BUILT = __BUILT__;
export type News = 'same' | 'newer' | 'offline';
/** Ask the site which version it has; this small file is never kept by the browser or by the offline copy. */
export async function look(): Promise<{ news: News; version?: string }> {
  try { const r = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' }); if (!r.ok) return { news: 'offline' }; const v = (await r.json()) as { version: string }; return { news: v.version === VERSION ? 'same' : 'newer', version: v.version }; } catch { return { news: 'offline' }; }
}
/** Save first; only then fetch the new game. Returns a reason when it did not go ahead. */
export async function refresh(store: Store, keep: () => void): Promise<string | null> {
  keep(); if (!(await store.sure())) return 'Your castle could not be saved, so nothing was changed. Save to a file first.';
  try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); for (const k of await caches.keys()) if (k.startsWith('citadels-legions-v')) await caches.delete(k); } catch { /* the page itself is still fetched fresh */ }
  location.reload(); return null;
}
