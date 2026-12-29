import type { Rank, RoofLook, StoneLook } from './data';
import type { Save } from './sim';
import type { Tier } from '../world/quality';

export interface Look { stone: StoneLook; roof: RoofLook; cloth: string }
export interface Opts { tier: Tier | 'auto'; music: number; sfx: number; shake: number; flash: boolean; hints: boolean }
export interface Slot { last: Save; dawn: Save | null; at: number; look: Look }
export interface Book { v: 1; rev: number; at: number; done: Record<string, number>; best: Record<string, number>; slots: Record<string, Slot>; opts: Opts; seen: string[]; /** the Yard, kept apart from the castles */ yard?: Slot; /** plans bought with crowns, and those that come along to the next castle */ plans: string[]; hand: string[] }
/** Castles, wins and best scores are kept by castle and rank: '3' as Squire, '3r1' as Knight, '3r2' as Legend. */
export const keyOf = (level: number, rank: Rank = 0) => (rank ? `${level}r${rank}` : `${level}`);
export const fromKey = (key: string): [number, Rank] => { const [l, r] = key.split('r'); return [Number(l), Number(r ?? 0) as Rank]; };
export const LOOK: Look = { stone: 'ashlar', roof: 'slate', cloth: '#1f4f9c' };
export const newBook = (): Book => ({ v: 1, rev: 0, at: 0, done: {}, best: {}, slots: {}, opts: { tier: 'auto', music: 0.55, sfx: 0.75, shake: 1, flash: true, hints: true }, seen: [], plans: [], hand: [] });

const DB = 'citadels-castles', KEY = 'citadels-castles-book', CACHE = 'citadels-legions-saves';
export type SaveState = { at: number; ok: boolean; text: string };
const wait = <T,>(p: Promise<T>, ms: number, what: string) => new Promise<T>((ok, no) => { const t = setTimeout(() => no(new Error(what)), ms); p.then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); no(e); }); });
const good = (b: unknown): b is Book => !!b && typeof b === 'object' && (b as Book).v === 1 && typeof (b as Book).rev === 'number' && !!(b as Book).slots && !!(b as Book).opts;
const heal = (b: Book): Book => { const n = newBook(); return { ...n, ...b, opts: { ...n.opts, ...b.opts } }; };

/** Keeps the player's castles: a database first, two spare copies beside it. */
export class Store {
  book = newBook();
  state: SaveState = { at: 0, ok: true, text: 'Not saved yet' };
  /** true while the database has not answered */
  slow = false;
  /** a newer game was found in another tab: this one must not write over it */
  behind = false;
  onState: () => void = () => {};
  private db: IDBDatabase | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  private open(): Promise<IDBDatabase> {
    if (this.db) return Promise.resolve(this.db);
    return wait(new Promise<IDBDatabase>((ok, no) => {
      if (typeof indexedDB === 'undefined') { no(new Error('none')); return; }
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('kv'); };
      r.onsuccess = () => { const d = r.result; d.onversionchange = () => { d.close(); this.db = null; }; d.onclose = () => { this.db = null; }; this.db = d; ok(d); };
      r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked'));
    }), 6000, 'slow');
  }
  private async read<T>(key: string): Promise<T | undefined> { const d = await this.open(); return wait(new Promise<T | undefined>((ok, no) => { const t = d.transaction('kv').objectStore('kv').get(key); t.onsuccess = () => ok(t.result as T); t.onerror = () => no(t.error); }), 6000, 'slow'); }

  private spare(): Book | null { try { const b = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return good(b) ? b : null; } catch { return null; } }
  private async second(): Promise<Book | null> { try { const c = await caches.open(CACHE), r = await c.match('./book'); const b = r ? await r.json() : null; return good(b) ? b : null; } catch { return null; } }

  /** The newest of all copies. Never shows an empty shelf while the database is merely slow. */
  async load(): Promise<Book> {
    let main: Book | undefined, failed = false;
    const late = setTimeout(() => { this.slow = true; this.onState(); }, 1500);
    for (let i = 0; i < 3 && !main; i++) { try { failed = false; const b = await this.read<Book>('book'); if (good(b)) main = b; break; } catch { failed = true; this.db = null; await new Promise((r) => setTimeout(r, 300)); } }
    clearTimeout(late); this.slow = false;
    const all = [main, this.spare(), await wait(this.second(), 3000, 'slow').catch(() => null)].filter(good).sort((a, b) => b.rev - a.rev || b.at - a.at);
    if (all[0]) { this.book = heal(all[0]); this.state = { at: this.book.at, ok: !failed, text: failed ? 'The browser store did not answer. Playing from the spare copy.' : '' }; }
    else if (failed) this.state = { at: 0, ok: false, text: 'The browser store did not answer. Progress may not be kept: save to a file.' };
    this.onState(); return this.book;
  }

  /** Write, but never over a newer game from another tab: compared inside the same write. */
  save(): Promise<boolean> {
    const run = async (): Promise<boolean> => {
      if (this.behind) return false;
      const b: Book = JSON.parse(JSON.stringify({ ...this.book, rev: this.book.rev + 1, at: Date.now() })); let stored = false, why = '';
      for (let i = 0; i < 2 && !stored; i++) {
        try {
          const d = await this.open();
          await wait(new Promise<void>((ok, no) => {
            const tx = d.transaction('kv', 'readwrite'), s = tx.objectStore('kv'), g = s.get('book'); let newer = false;
            g.onsuccess = () => { const cur = g.result as Book | undefined; if (good(cur) && cur.rev > this.book.rev) { newer = true; return; } s.put(b, 'book'); };
            tx.oncomplete = () => (newer ? no(new Error('newer')) : ok()); tx.onerror = () => no(tx.error); tx.onabort = () => no(tx.error ?? new Error('abort'));
          }), 6000, 'slow');
          stored = true;
        } catch (e) { why = (e as Error)?.message ?? ''; if (why === 'newer') { this.behind = true; this.state = { ...this.state, ok: false, text: 'This game is open in another tab and is further along there. Close this one.' }; this.onState(); return false; } this.db = null; }
      }
      const spare = this.flat(b); try { const c = await caches.open(CACHE); await c.put('./book', new Response(JSON.stringify(b))); } catch { /* a spare copy only */ }
      this.book.rev = b.rev; this.book.at = b.at; this.state = stored ? { at: b.at, ok: true, text: '' } : spare ? { at: b.at, ok: false, text: 'Saved to the small spare store only. Save to a file to be safe.' } : { ...this.state, ok: false, text: 'Could not save. The browser may be full: save to a file.' };
      this.onState(); return stored || spare;
    };
    const p = this.queue.then(run, run); this.queue = p; return p;
  }
  private flat(b: Book): boolean { try { localStorage.setItem(KEY, JSON.stringify(b)); return true; } catch { return false; } }
  /** The page is closing: only the store that answers at once is quick enough. */
  last() { if (this.behind) return; const cur = this.spare(); if (cur && cur.rev > this.book.rev) return; const b = { ...this.book, rev: this.book.rev + 1, at: Date.now() }; if (this.flat(b)) { this.book.rev = b.rev; this.book.at = b.at; } }
  /** Save and read back, to be sure. */
  async sure(): Promise<boolean> { if (!(await this.save())) return false; try { const b = await this.read<Book>('book'), ok = good(b) && b.rev === this.book.rev; if (!ok) { this.state = { ...this.state, ok: false, text: 'The save could not be read back. Save to a file.' }; this.onState(); } return ok; } catch { return false; } }

  async pic(level: number, data?: string): Promise<string | undefined> {
    try { if (data === undefined) return await this.read<string>(`pic${level}`); const d = await this.open(); d.transaction('kv', 'readwrite').objectStore('kv').put(data, `pic${level}`); return data; } catch { return undefined; }
  }
  file(): Blob { return new Blob([JSON.stringify({ game: 'citadels-castles', ...this.book })], { type: 'application/json' }); }
  async fromFile(f: File): Promise<string | null> {
    try { const b = JSON.parse(await f.text()); if (!good(b)) return 'That file is not a save of this game.'; const rev = Math.max(this.book.rev, b.rev); this.book = heal({ ...b, rev }); this.behind = false; return (await this.save()) ? null : 'The file was read but could not be stored.'; } catch { return 'That file could not be read.'; }
  }
}
