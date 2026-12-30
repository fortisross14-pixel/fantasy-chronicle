import * as THREE from 'three';
import { Stage } from '../world/stage';
import { MAPS } from '../world/maps';
import { TIERS, guessTier, type Tier } from '../world/quality';
import { clamp, lerp } from '../world/noise';
import { U } from '../world/shared';
import { loadLibrary } from '../units/crowd';
import { Audio, type Mood } from '../ui/audio';
import { CHANCES, type Chance } from './chance';
import { crowns, handSize, PLANS, type Mastery } from './loop';
import { BUILDS, FIRST, FOES, LEVELS, levelOf, POWERS, TOWERS, TROOPS, WALLS, times, type Bag, type PowerKind, type Rank, type SquadKind, type Unlock } from './data';
import { styleOf } from './look';
import { showcase } from './showcase';
import { Sim, side, type Save } from './sim';
import { BASE, cling, heightOf, HALL, off, outline, tidy, TOP, TOWER, typeOf, type Part, type PartKind, type Shape } from '../castle/parts';
import { Lesson } from './lesson';
import { keyOf, type Look, type Store } from './store';
import type { Ev, Route, Squad, Struct, Unit } from './types';
import { View, type Ghost, type GhostInfo } from './view';

/** A hall or tower in your hands: not paid for yet. */
export interface Draft { /** the part it changes, or -1 for a new one */ id: number; p: Shape; why: string | null; cost: Bag; back: Bag; /** it turns by itself until you turn it */ auto: boolean; same: boolean }
export type Knob = 'left' | 'right' | 'front' | 'up' | 'turn' | 'move';
export type Tool = Ghost | { t: 'power'; kind: PowerKind };
export interface Toast { id: number; text: string; tone: 'warn' | 'good' | 'info'; x?: number; z?: number; at: number }
export interface Banner { title: string; line: string; tone: 'night' | 'day' | 'boss' | 'good'; until: number }
const STEP = 1 / 30;
/** How heavy a thing lands. */
const HEFT: Record<string, number> = { wall: 1.1, gate: 1.7, tower: 1.8, work: 1.1, town: 1.4, defend: 1.4, beauty: 0.5 };
let toastId = 1;

/** What a player may build, from the castles finished so far. */
export function unlocked(done: Record<string, number>): Set<Unlock> { const s = new Set<Unlock>(FIRST); LEVELS.forEach((l, i) => { if (done[i + 1]) l.gift.forEach((g) => s.add(g)); }); return s; }

/** The plans that come along to a new castle: owned, and no more than can be carried. */
export const handOf = (b: Store['book']) => b.hand.filter((p) => b.plans.includes(p) && PLANS[p]).slice(0, handSize(b.done));
export const purse = (b: Store['book']) => crowns(b.done, b.plans);

/** One castle being played: time, camera, hand and ear. The interface only looks at this. */
export class Play {
  stage!: Stage; sim!: Sim; view!: View;
  readonly audio: Audio;
  speed = 1; paused = false;
  tool: Tool | null = null; from: { x: number; z: number } | null = null; ghost: GhostInfo | null = null;
  /** touch: the ghost waits for a yes */ waiting = false;
  sel: Struct | null = null; /** The squads under your hand. */ picked: Squad[] = []; get squad(): Squad | null { return this.picked[0] ?? null; }
  scout = false; routes: Route[] = []; grade: 0 | 1 | 2 | 3 = 3;
  toasts: Toast[] = []; banner: Banner | null = null;
  report: { n: number; tribute: Bag; kills: number; lost: number; until: number; /** what was built that day and did most */ hero?: { name: string; kills: number } } | null = null;
  /** the morning's card: what the night left and the choices it brings; `chapter` on every third */ dawn: { n: number; kills: number | null; lost: number; tribute?: Bag; hero?: { name: string; kills: number }; chapter: number; open: boolean } | null = null;
  onRest: () => void = () => {};
  chance: { c: Chance; until: number; done?: string } | null = null;
  over: 'won' | 'lost' | null = null; fresh = false;
  photo: { hour: number; blur: number; lift: number; clean: boolean } | null = null;
  cine: { kind: 'boss' | 'won' | 'lost'; t: number; dur: number; u?: Unit; back: Stage['rig']['want'] } | null = null;
  touch = matchMedia('(hover: none) and (pointer: coarse)').matches; fps = 60; version = 0;
  tagsEl: HTMLElement | null = null; styling = false;
  /** castle 0 only: the lesson, and which drawer of the building bar is open */
  lesson: Lesson | null = null; tab: string | null = null;
  onLeave: () => void = () => {}; onSkip: () => void = () => {};
  /** a real mouse has moved over the field */ mouseSeen = false;
  /** set by the building bar */
  openTab: (tab: string) => void = () => {};
  /** roads that were just made safer: their signs jump */ rises = new Map<number, { to: number; at: number }>(); /** how the roads stand without the thing in hand */ base: Route[] = [];
  private stale = true; private dreamt = ''; private baseDay = 0; private dreamy = false; private today: Struct[] = [];
  private get planDirty() { return this.stale || this.dreamy; } private set planDirty(v: boolean) { if (v) this.stale = true; else this.stale = this.dreamy = false; }
  private subs = new Set<() => void>();
  private raf = 0; private last = 0; private acc = 0; private uiT = 0; private saveT = 0; private planT = 0; private dead = false;
  private keys = new Set<string>(); private mouse = { x: 0.5, y: 0.5, in: false }; private edge = 0;
  private pts = new Map<number, { x: number; y: number }>(); private drag: { x: number; y: number; moved: number; x0: number; y0: number; mode: 'pan' | 'turn' | 'box' | 'tool' | 'wall' | 'none'; id: number } | null = null;
  private killsAt = 0; private lostAt = 0; private asked = new Set<string>(); private chanceAt = 0;
  private tags = new Map<string, HTMLElement>(); private off: (() => void)[] = [];
  private v3 = new THREE.Vector3(); private beat = 0;

  private constructor(readonly canvas: HTMLCanvasElement, readonly store: Store, readonly level: number, readonly mode: 'title' | 'game', audio: Audio, public look: Look, readonly rank: Rank = 0, readonly yard = false) { this.audio = audio; this.key = keyOf(level, rank); }
  /** under which this castle is kept */ readonly key: string;
  private get slot() { return this.yard ? this.store.book.yard : this.store.book.slots[this.key]; }
  private set slot(s) { if (!s) return; if (this.yard) this.store.book.yard = s; else this.store.book.slots[this.key] = s; }

  static async open(canvas: HTMLCanvasElement, store: Store, level: number, mode: 'title' | 'game', audio: Audio, from: Save | null, look: Look, alive: () => boolean, rank: Rank = 0, yard = false): Promise<Play | null> {
    const p = new Play(canvas, store, level, mode, audio, look, rank, yard), tier: Tier = store.book.opts.tier === 'auto' ? guessTier() : store.book.opts.tier;
    const [stage, lib] = await Promise.all([Stage.create(canvas, MAPS[levelOf(level).map], import.meta.env.DEV && new URLSearchParams(location.search).has('px') ? { ...TIERS[tier], pixel: Number(new URLSearchParams(location.search).get('px')) } : TIERS[tier]), loadLibrary()]);
    if (!alive()) { stage.dispose(); return null; }
    p.stage = stage; p.sim = new Sim(stage.land, level, mode === 'title' ? new Set(LEVELS.flatMap((l) => l.gift).concat(FIRST)) : unlocked(store.book.done), from ?? undefined, from?.seed ?? 1 + Math.floor(Math.random() * 1e6), rank, yard, from || mode === 'title' ? [] : handOf(store.book));
    if (mode === 'title' && !from) showcase(p.sim);
    p.view = new View(stage, p.sim, lib, styleOf(look)); p.view.sound = (w, x, z, k) => audio.at(w, x, z, k);
    p.start(); return p;
  }

  private start() {
    const { rig } = this.stage, k = this.sim.keep; this.killsAt = this.sim.stats.kills; this.lostAt = this.sim.stats.lostWalls;
    rig.want = { x: k.x, z: k.z, dist: 74, yaw: k.ry + 0.42, pitch: 0.56 }; rig.jump(); rig.shakeScale = this.store.book.opts.shake;
    if (this.mode === 'title') { this.stage.shift = 0.17; this.view.hold = 17.1; rig.want.dist = 104; rig.want.pitch = 0.2; rig.lift = 11; rig.jump(); this.sim.phase = 'day'; this.sim.clock = 1e9; }
    else { this.listen(); if (this.level && !this.yard && (this.sim.offer.length || this.sim.asking.length)) this.dawn = { n: this.sim.attack - 1, kills: null, lost: 0, chapter: 0, open: true }; if (!this.level && !this.sim.won) this.lesson = new Lesson(this); if (this.yard) { if (this.sim.structs.size < 2) this.show('The Yard', 'Everything is free, and nobody comes.', 'day', 5); } else if (this.level && this.sim.time === 0 && this.sim.attack === 1 && !this.sim.won) this.show('The first day', 'Build a woodcutter first, then something with arrows.', 'day', 7); }
    const size = () => this.stage.resize(this.canvas.clientWidth || innerWidth, this.canvas.clientHeight || innerHeight), ro = new ResizeObserver(size); ro.observe(this.canvas); size(); this.off.push(() => ro.disconnect());
    this.stage.onSlow = () => this.poke(); this.stage.renderer.domElement.addEventListener('webglcontextlost', this.lost); this.off.push(() => this.stage.renderer.domElement.removeEventListener('webglcontextlost', this.lost));
    this.last = performance.now(); if (!this.store.book.opts.flash) U.uFlash.value = 0; this.raf = requestAnimationFrame(this.loop);
  }
  private lost = (e: Event) => { e.preventDefault(); this.keep(); this.gone = true; this.poke(); };
  /** the graphics chip took the picture away; the page must be opened again */
  gone = false;

  // ------------------------------------------------------------ to the interface
  sub = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  snap = () => this.version;
  poke() { this.version++; for (const f of this.subs) f(); }
  show(title: string, line: string, tone: Banner['tone'], secs = 4) { this.banner = { title, line, tone, until: performance.now() + secs * 1000 }; this.poke(); }
  toast(text: string, tone: Toast['tone'] = 'info', x?: number, z?: number) { this.toasts = [...this.toasts.filter((t) => t.text !== text), { id: toastId++, text, tone, x, z, at: performance.now() }].slice(-4); this.poke(); }
  get opts() { return this.store.book.opts; }

  // ------------------------------------------------------------ hands
  /** The nearest place to the middle of the view where this could stand, so that a finger starts with a yes. */
  private freeSpot(t: Tool): [number, number] {
    const { x, z } = this.stage.rig.want, s = this.sim; if (t.t !== 'tower' && t.t !== 'build') return [x, z];
    for (let i = 0; i < 90; i++) { const a = i * 2.4 + 1.2, r = 2.6 * Math.sqrt(i), px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; let bad: string | null; if (t.t === 'tower') { const q = s.towerSpot(px, pz); bad = s.whyNotTower(t.kind, q.x, q.z, q.post, q.wall); } else { const q = s.buildSpot(t.kind, px, pz); bad = s.whyNotBuild(t.kind, q.x, q.z, t.ry); } if (!bad) return [px, pz]; }
    return [x, z];
  }
  take(t: Tool | null) {
    this.tool = t; this.laid = null; this.from = null; this.waiting = false; this.ghost = null; this.letGo(); if (t) { this.sel = null; this.picked = []; } this.view.ghost(null);
    if (t && this.touch && t.t !== 'power') { const [x, z] = this.freeSpot(t); this.aim(x, z); this.waiting = t.t !== 'wall'; } else if (t && this.mouse.in) this.hover();
    this.audio.ui('click'); this.poke();
  }
  draft: Draft | null = null; private knob: { k: Knob; x: number; y: number; p: Shape; dx: number; dz: number; a: number; step: number } | null = null; private drafted = false;
  /** Take a new hall or tower in hand, on the side of the keep that is looked at. */
  startPart(kind: PartKind) {
    const { sim } = this, crown = typeOf(kind) === 'crown', w = this.stage.rig.want, p = sim.offerPart(kind, w.yaw - sim.keep.ry); if (!p) { this.nope('No room around the keep'); return; } const why = sim.whyNotPart(p); if (why && !/^Not enough/.test(why)) { this.nope(why); return; }
    if (crown) { if (why) this.nope(why); else sim.remember(() => sim.putPart(p)); this.view.tryPart(null); this.planDirty = true; this.flush(); this.poke(); return; }
    this.letGo(); this.draft = { id: -1, p, why: null, cost: {}, back: {}, auto: true, same: false }; this.shape(p); this.audio.ui('click'); const k = sim.keep; this.goto(k.x, k.z, this.stage.size.w <= 620 || this.stage.size.h <= 480 ? 30 : Math.max(w.dist, 52)); const o = sim.outward(p.x, p.z); this.uncover({ x: o[0], z: o[1] });
  }
  /** Take one that stands in hand again. */
  editPart(id: number) { const p = this.sim.partOf(id); if (!p || id === TOP) { this.letGo(); this.poke(); return; } this.letGo(); const { kind, x, z, ry, w, d, floors } = p; this.draft = { id, p: { kind, x, z, ry, w, d, floors }, why: null, cost: {}, back: {}, auto: false, same: true }; this.shape(this.draft.p); this.audio.ui('click'); const o = this.sim.outward(p.x, p.z); this.uncover({ x: o[0], z: o[1] }); }
  letGo() { this.knob = null; if (!this.draft) return; this.draft = null; this.view.tryPart(null); }
  peekCrown(kind: PartKind | null) { if (!this.draft) this.view.tryPart(kind && { kind, x: 0, z: 0, ry: 0, w: 0, d: 0, floors: 1 }, TOP); }
  /** The draft in another shape: what it costs, and whether it can stand. */
  shape(p: Shape) {
    const d = this.draft; if (!d) return; const { sim } = this, old = d.id < 0 ? null : sim.partOf(d.id); d.p = tidy(p, sim.keep.level); d.why = sim.whyNotPart(d.p, old); Object.assign(d, sim.partPrice(d.p, old)); const n = d.p;
    d.same = !!old && old.w === n.w && old.d === n.d && old.floors === n.floors && Math.abs(old.x - n.x) + Math.abs(old.z - n.z) < 0.01 && Math.abs(old.ry - n.ry) < 0.01; this.drafted = true; this.poke();
  }
  /** One step on: from the panel and the keyboard. */
  nudge(what: 'w' | 'd' | 'floors' | 'ry', n: number) {
    const d = this.draft; if (!d) return; const p = d.p; if (what === 'ry') { this.turnTo(p.ry + (n * Math.PI) / 12); return; } const wing = typeOf(p.kind) === 'wing', by = what === 'floors' ? n : wing ? n * (what === 'w' ? (Math.abs(p.w - HALL.w) < 0.1 && n > 0 ? 2 : 1) : 0.4) : n * 0.4, q = tidy({ ...p, [what]: p[what] + by }, this.sim.keep.level);
    if (q[what] === p[what]) { this.nope(n < 0 ? 'As small as it gets' : this.sim.keep.level < 5 ? 'Raise the keep for bigger parts' : 'As big as it gets'); return; } if (what === 'd' && wing) { const e = (q.d - p.d) / 2; q.x += Math.sin(p.ry) * e; q.z += Math.cos(p.ry) * e; } this.shape(q); this.audio.ui('click');
  }
  private others() { const d = this.draft!; return this.sim.parts.filter((q) => q.id !== d.id); }
  private turnTo(a: number) { const d = this.draft!; d.auto = false; const ry = Math.round(Math.atan2(Math.sin(a), Math.cos(a)) / (Math.PI / 12)) * (Math.PI / 12); if (Math.abs(ry - d.p.ry) > 0.01) { this.shape(cling({ ...d.p, ry }, this.others())); this.audio.ui('click'); } }
  /** Slide it along the building: it always keeps touching. */
  private slide(x: number, z: number) {
    const d = this.draft!, p = { ...d.p }, wing = typeOf(p.kind) === 'wing', q = (v: number) => Math.round(v * 5) / 5; if (Math.abs(x) < 0.8) x = 0; if (Math.abs(z) < 0.8) z = 0; if (!x && !z) z = 1; p.x = q(x); p.z = q(z); if (d.auto && wing) p.ry = Math.round(Math.atan2(x, z) / (Math.PI / 2)) * (Math.PI / 2);
    const n = cling(p, this.others()); if (n.x !== d.p.x || n.z !== d.p.z || n.ry !== d.p.ry) this.shape(n);
  }
  buildPart() {
    const d = this.draft; if (!d || d.same) return; if (d.why) { this.nope(d.why); return; } const p = this.sim.remember(() => this.sim.putPart(d.p, d.id < 0 ? null : this.sim.partOf(d.id))); if (!p) { this.nope('Not here'); return; } this.letGo(); this.hint('part'); this.planDirty = true; this.flush(); this.poke();
  }
  dropPart(p: Part) { const why = this.sim.whyNotDrop(p); if (why) { this.nope(why); return; } this.letGo(); this.sim.remember(() => this.sim.dropPart(p)); this.audio.ui('coin'); this.planDirty = true; this.flush(); this.poke(); }
  // ---- the arrows on the draft
  /** Where the pointer meets the floor of the keep, seen from the keep. */
  private onFloor(px: number, py: number): [number, number] | null {
    const c = this.stage.rig.cam, o = c.position, v = this.v3.set(px * 2 - 1, 1 - py * 2, 0.5).unproject(c).sub(o), y = this.floorY + 1.4, t = (y - o.y) / v.y; if (!(t > 0) || t * v.length() > 400) return null; return this.sim.inward(o.x + v.x * t, o.z + v.z * t);
  }
  private get floorY() { const k = this.sim.keep; return (this.view.things.get(k.id)?.spec.y ?? this.stage.land.y(k.x, k.z)) + BASE[k.level - 1]; }
  /** Is the pointer on the draft itself? */
  private onDraft(): boolean {
    const d = this.draft; if (!d) return false; const c = this.stage.rig.cam, o = c.position.clone(), v = this.v3.set(this.mouse.x * 2 - 1, 1 - this.mouse.y * 2, 0.5).unproject(c).sub(o).normalize(), q = outline(d.p, 0.4), y = this.floorY, h = heightOf(d.p); if (v.y > -0.01) return false;
    for (let t = Math.max(0, (y + h - o.y) / v.y), e = (y - o.y) / v.y; t < e; t += 0.5) if (!off(q, ...this.sim.inward(o.x + v.x * t, o.z + v.z * t))) return true; return false;
  }
  private grab2(k: Knob, e: PointerEvent) {
    const d = this.draft; if (!d) return; this.touch = e.pointerType !== 'mouse'; const m = this.rel(e), f = this.onFloor(m.x, m.y) ?? [d.p.x, d.p.z], [x, z] = this.sim.outward(d.p.x, d.p.z), a = this.stage.project(x, this.floorY, z), b = this.stage.project(x, this.floorY + (typeOf(d.p.kind) === 'wing' ? HALL.floor : TOWER.floor), z);
    this.knob = { k, x: e.clientX, y: e.clientY, p: { ...d.p }, dx: d.p.x - f[0], dz: d.p.z - f[1], a: Math.atan2(f[0] - d.p.x, f[1] - d.p.z), step: Math.max(12, a && b ? Math.abs(a.y - b.y) : 40) };
  }
  private pull(e: PointerEvent) {
    const g = this.knob, d = this.draft; if (!g || !d) return; const m = this.rel(e), p = g.p, wing = typeOf(p.kind) === 'wing'; if (g.k === 'up') { const floors = p.floors + Math.round((g.y - e.clientY) / g.step); if (tidy({ ...p, floors }, this.sim.keep.level).floors !== d.p.floors) { this.shape({ ...d.p, floors }); this.audio.ui('click'); } return; }
    const f = this.onFloor(m.x, m.y); if (!f) return; if (g.k === 'move') { this.slide(f[0] + g.dx, f[1] + g.dz); return; } if (g.k === 'turn') { this.turnTo(p.ry + Math.atan2(f[0] - p.x, f[1] - p.z) - g.a); return; }
    // the far side stays where it is
    const c = Math.cos(p.ry), s = Math.sin(p.ry), u = (f[0] - p.x) * c - (f[1] - p.z) * s, v = (f[0] - p.x) * s + (f[1] - p.z) * c, u0 = (g.dx * c - g.dz * s) * -1, v0 = (g.dx * s + g.dz * c) * -1; let q: Shape;
    if (!wing) q = tidy({ ...p, w: p.w + 2 * (g.k === 'front' ? v - v0 : g.k === 'left' ? u0 - u : u - u0) }, this.sim.keep.level);
    else if (g.k === 'front') { q = tidy({ ...p, d: p.d + v - v0 }, this.sim.keep.level); const n = (q.d - p.d) / 2; q.x += s * n; q.z += c * n; } else { const side = g.k === 'left' ? -1 : 1; q = tidy({ ...p, w: p.w + side * (u - u0) }, this.sim.keep.level); const n = (side * (q.w - p.w)) / 2; q.x += c * n; q.z -= s * n; }
    if (q.w !== d.p.w || q.d !== d.p.d) { this.shape(q); this.audio.ui('click'); }
  }
  /** Signs to pull at, round the draft. */
  private knobs(box: HTMLElement, seen: Set<string>) {
    const d = this.draft; if (!d) return; const { sim, stage } = this, p = d.p, wing = typeOf(p.kind) === 'wing', c = Math.cos(p.ry), s = Math.sin(p.ry), y = this.floorY, W = p.w / 2, D = p.d / 2, { w, h } = stage.size;
    const spot = (u: number, v: number, q: number) => { const [x, z] = sim.outward(p.x + u * c + v * s, p.z - u * s + v * c); return stage.project(x, q, z); }, high = p.floors * (wing ? HALL.floor : TOWER.floor) + (wing ? 5 : TOWER.foot + 6), l: [Knob, string, number, number, number, number, number][] = [['right', 'Wider', W + 1.8, 0, 1.4, W, 0], ['left', 'Wider', -W - 1.8, 0, 1.4, -W, 0], ['up', 'Higher', 0, 0, high + 1.5, 0, 0], ['move', 'Move it', 0, wing ? D * 0.5 : 0, high * 0.42, 0, 0]];
    if (wing) l.push(['front', 'Deeper', 0, D + 1.8, 1.4, 0, D]); if (wing || p.kind === 'square' || p.kind === 'bell') l.push(['turn', 'Turn it', W + 1.6, D + 1.8, 0.4, 0, 0]);
    for (const [k, name, u, v, q, u0, v0] of l) {
      const a = spot(u, v, y + q); if (!a) continue; const b = k === 'up' || k === 'move' || k === 'turn' ? null : spot(u0, v0, y + q), id = `n${k}`; seen.add(id); let e = this.tags.get(id);
      if (!e) { e = document.createElement('button'); e.setAttribute('aria-label', name); e.title = name; e.innerHTML = k === 'turn' ? '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 6.4M20 4v7h-7"/></svg>' : k === 'move' ? '<svg viewBox="0 0 24 24"><path d="M12 2v20M2 12h20M12 2 9 5M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3"/></svg>' : '<svg viewBox="0 0 24 24"><path class="f" d="M2 9h10V3l10 9-10 9v-6H2z"/></svg>'; e.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); this.grab2(k, ev); }); box.appendChild(e); this.tags.set(id, e); }
      const cls = `tag tag-knob ${k}${this.knob?.k === k ? ' on' : ''}${d.why && !/^Not enough/.test(d.why) ? ' bad' : ''}`; if (e.className !== cls) e.className = cls; e.style.setProperty('--a', `${k === 'up' ? -90 : b ? (Math.atan2(a.y - b.y, a.x - b.x) * 180) / Math.PI : 0}deg`); e.style.transform = `translate(${clamp(a.x, 30, w - 30).toFixed(1)}px,${clamp(a.y, 40, h - 40).toFixed(1)}px)`;
    }
    // the size, while it changes
    const g = this.knob?.k; if (g && g !== 'move') { const a = spot(0, 0, y + high * 0.75), txt = g === 'up' ? `${p.floors} ${p.floors === 1 ? 'floor' : 'floors'}` : g === 'turn' ? `${Math.round((p.ry * 180) / Math.PI)}°` : wing ? `${p.w.toFixed(0)} x ${p.d.toFixed(0)} m` : `${p.w.toFixed(1)} m`; if (a) { seen.add('nsize'); let e = this.tags.get('nsize'); if (!e) { e = document.createElement('div'); e.className = 'tag tag-ghost'; box.appendChild(e); this.tags.set('nsize', e); } if (e.textContent !== txt) e.textContent = txt; e.style.transform = `translate(${a.x.toFixed(1)}px,${a.y.toFixed(1)}px)`; } }
  }
  choose(s: Struct | null, q: Squad | Squad[] | null = null) { this.letGo(); this.sel = s; this.picked = Array.isArray(q) ? q : q ? [q] : []; this.tool = null; this.view.ghost(null); this.ghost = null; if (s || this.picked.length) this.audio.ui('click'); if (s) this.uncover(s); this.poke(); }
  /** On a phone the panel comes from below: slide the chosen thing above it. */
  private uncover(q: { x: number; z: number }) {
    const { w, h } = this.stage.size, side = h <= 480; if (w > 620 && !side) return;
    const o = this.stage.rig.want, high = o.dist * this.stage.rig.span, c = Math.cos(o.yaw), n = Math.sin(o.yaw), tilt = Math.max(0.45, Math.sin(o.pitch)), dx = q.x - o.x, dz = q.z - o.z;
    let across = dx * c - dz * n, near = dx * n + dz * c; // seen from the camera: to the right, and towards it
    if (side) across = Math.min(across, -0.26 * high * (w / h)); else near = Math.min(near, (-0.2 * high) / tilt);
    this.stage.rig.look(q.x - across * c - near * n, q.z + across * n - near * c);
  }
  /** Shift adds a squad to the others, or lets it go. */
  add(q: Squad) { this.choose(null, this.picked.includes(q) ? this.picked.filter((o) => o !== q) : [...this.picked, q]); }
  private aim(x: number, z: number) { const t = this.tool; if (!t) return; if (t.t === 'wall') { const m = this.lesson?.spots.find((s) => Math.hypot(s[0] - x, s[1] - z) < 6); if (m) [x, z] = m; } // the marks of the lesson are easy to hit
    if (t.t === 'power') { this.ghost = { why: null, ok: true, x, z, sx: x, sz: z }; return; } this.ghost = this.view.ghost(t, x, z, t.t === 'wall' ? this.from : null);
    // let what was just placed be seen: the next one appears once the hand has moved on
    const l = this.laid, g = this.ghost; if (l && g) { if (g.why && !/^Not enough/.test(g.why) && Math.hypot(x - l.x, z - l.z) < 7) { this.view.ghost(null); this.ghost = null; } else this.laid = null; } }
  private laid: { x: number; z: number } | null = null;
  /** A mark of the lesson under the pointer, even when a hill hides the ground behind it. */
  private markAt(): { x: number; z: number } | null { const l = this.lesson, { w, h } = this.stage.size; if (!l) return null; for (const [x, z] of l.spots) { const p = this.stage.project(x, this.stage.land.floor(x, z), z); if (p && Math.hypot(p.x - this.mouse.x * w, p.y - this.mouse.y * h) < 26) return { x, z }; } return null; }
  private hover() { const at = this.markAt() ?? this.stage.pick(this.mouse.x, this.mouse.y); if (at) this.aim(at.x, at.z); }
  cost(): Bag | null { const t = this.tool, g = this.ghost; if (!t || t.t === 'power') return null; if (t.t === 'wall') return this.from && g ? this.sim.wallCost(this.from.x, this.from.z, g.x, g.z, t.level) : times(WALLS[t.level as 1].per, 1); if (t.t === 'gate') { const q = g && this.sim.gateSpot(g.x, g.z); return WALLS[(q?.level ?? 1) as 1].gate; } return t.t === 'tower' ? TOWERS[t.kind].levels[0].cost : BUILDS[t.kind].cost; }
  spin() { if (this.draft) { this.nudge('ry', 1); return; } if (this.tool?.t === 'build') { this.tool = { ...this.tool, ry: (this.tool.ry + Math.PI / 4) % (Math.PI * 2) }; if (this.ghost) this.aim(this.ghost.x, this.ghost.z); this.audio.ui('click'); this.poke(); } }
  /** Yes, here. */
  commit(): boolean {
    const t = this.tool, g = this.ghost, sim = this.sim; if (!t || !g) return false;
    if (t.t === 'power') { const why = sim.cast(t.kind, g.x, g.z); if (why) { this.nope(why); return false; } if (this.lesson) this.lesson.cast = true; this.take(null); return true; }
    if (g.why) { this.view.refuse(); this.nope(g.why); return false; } let ok = false, wood = false, heft = 1; const start = this.from;
    if (t.t === 'wall') { if (!this.from) { this.from = { x: g.x, z: g.z }; this.audio.ui('click'); this.poke(); return true; } const end = { x: g.x, z: g.z }; ok = !!sim.remember(() => sim.addWall(start!.x, start!.z, end.x, end.z, t.level)); wood = t.level === 1; heft = HEFT.wall * (wood ? 0.8 : 1); if (ok) { const loop = sim.wallsAt(sim.snap(end.x, end.z).post).length > 1; this.from = loop || this.touch ? null : end; } }
    else if (t.t === 'gate') { wood = sim.gateSpot(g.x, g.z)?.level === 1; heft = HEFT.gate; ok = !!sim.remember(() => sim.addGate(g.x, g.z)); if (ok) { this.view.land(wood, heft); this.drop(); } } else if (t.t === 'tower') { heft = HEFT.tower; const s = sim.remember(() => sim.addTower(t.kind, g.x, g.z)); ok = !!s; if (s) this.today.push(s); } else { wood = !BUILDS[t.kind].cost.stone; heft = HEFT[BUILDS[t.kind].group]; ok = !!sim.remember(() => sim.addBuild(t.kind, g.x, g.z, t.ry, t.look)); if (ok) { this.view.land(wood, heft); if (t.kind === 'house' || t.kind === 'garden' || t.kind === 'statue') this.tool = { ...t, look: t.look + 1 }; if (BUILDS[t.kind].max === 1) this.drop(); } }
    if (!ok) { this.view.refuse(); this.nope('Not here'); return false; } this.view.land(wood, heft); this.laid = this.touch ? null : { x: g.x, z: g.z }; this.planT = 0; this.planDirty = true; this.flush(); this.waiting = false; if (this.tool && !this.touch) this.hover(); else { this.view.ghost(null); this.ghost = null; } this.hint(t.t === 'wall' ? 'walls' : t.t); this.poke(); return true;
  }
  private drop() { this.tool = null; this.view.ghost(null); this.ghost = null; }
  nope(why: string) { this.audio.ui('no'); this.toast(why, 'info'); }
  hint(id: string) { if (!this.store.book.seen.includes(id)) this.store.book.seen.push(id); }
  back() { if (this.photo) this.shoot(false); else if (this.tool?.t === 'wall' && this.from) { this.from = null; this.hover(); this.poke(); } else if (this.tool) this.take(null); else if (this.draft) { this.letGo(); this.poke(); } else if (this.sel || this.squad) this.choose(null); else if (this.scout) this.look3(false); else { this.menu = !this.menu; this.poke(); } }
  menu = false;
  look3(on: boolean) { this.scout = on; this.planDirty = true; this.audio.ui('open'); if (on && this.sim.phase === 'day') { const r = this.stage.rig; if (r.want.dist < 110) r.want.dist = 128; r.want.pitch = Math.max(r.want.pitch, 0.86); this.hint('scout'); } this.poke(); }
  stake(front: number) { const had = this.sim.stakes.length, why = this.sim.stake(front); if (why) { this.nope(why); return; } this.audio.ui(this.sim.stakes.length > had ? 'place' : 'undo'); this.keep(); this.poke(); }
  // ---- the morning's choices
  spoil(id: string) { if (!this.sim.spoil(id)) return; this.audio.ui('coin'); this.planDirty = true; this.flush(); this.keep(); this.settleDawn(); }
  welcome(id: string) { if (!this.sim.welcome(id)) return; this.audio.ui('lovely'); this.planDirty = true; this.keep(); this.settleDawn(); }
  private settleDawn() { void this.store.save(); this.poke(); }
  closeDawn() { const d = this.dawn; if (!d) return; if (this.sim.offer.length || this.sim.asking.length) d.open = false; else this.dawn = null; this.audio.ui('click'); this.poke(); }
  openDawn() { if (!this.dawn) return; this.dawn.open = true; this.take(null); this.choose(null); this.audio.ui('open'); this.poke(); }
  /** Raises a tower to its third level the chosen way, or teaches it the other one. */
  master(s: Struct, way: Mastery) {
    const q = s.level === 2 ? this.sim.next(s) : null; if (q?.why) { this.nope(q.why); return; }
    if (!this.sim.remember(() => (s.level === 2 ? this.sim.upgrade(s, way) : this.sim.learn(s, way)))) { this.nope(`Not enough ${this.sim.lacks(this.sim.relearnCost(s))}`); return; }
    this.audio.ui('lovely'); this.planDirty = true; this.flush(); this.poke();
  }
  upgrade(list: Struct[]) { if (list.length === 1 && list[0].type === 'tower' && list[0].level === 2) { this.nope('Choose one of the two'); return; } let n = 0, why = ''; this.sim.remember(() => { for (const s of list) { const q = this.sim.next(s); if (!q) continue; if (q.why) { why = q.why; continue; } if (this.sim.upgrade(s)) n++; } }); if (!n && why) this.nope(why); this.planDirty = true; this.flush(); this.poke(); }
  sell(s: Struct) { this.sim.remember(() => this.sim.sell(s)); this.sel = null; this.audio.ui('coin'); this.planDirty = true; this.flush(); this.poke(); }
  mend(s: Struct) { if (!this.sim.remember(() => this.sim.rebuild(s))) this.nope('Not enough'); this.planDirty = true; this.flush(); this.poke(); }
  mendAll() { let n = 0; this.sim.remember(() => { for (const s of this.sim.ruins) if (this.sim.rebuild(s)) n++; }); if (!n) this.nope('Not enough'); this.planDirty = true; this.flush(); this.poke(); }
  hire(k: SquadKind, at?: Struct) { const why = this.sim.whyNotSquad(k, at); if (why) { this.nope(why); return; } const q = this.sim.hire(k, at); if (q) { this.choose(null, q); this.audio.ui('horn', 0.4); this.toast(`${TROOPS[k].name} ready. ${this.touch ? 'Tap' : 'Right-click'} where they should stand.`, 'good'); } this.planDirty = true; }
  horn() { const g = this.sim.horn(); this.audio.ui('horn'); if (g) this.toast(`Called early: ${g} more stone at dawn`, 'good'); this.poke(); }
  setSpeed(n: number) { if (n === 0) this.paused = !this.paused; else { this.speed = n; this.paused = false; } this.audio.ui('click'); this.poke(); }
  goto(x: number, z: number, dist = 62) { this.stage.rig.look(x, z, dist); }
  /** Where they will come through tonight. */
  weakest(): { x: number; z: number; r: Route } | null { const r = [...this.routes].sort((a, b) => a.guard / a.need - b.guard / b.need)[0]; if (!r) return null; if (r.breach) return { x: r.breach.x, z: r.breach.z, r }; const p = r.pts.find(([x, z]) => Math.hypot(x, z) < 38) ?? r.pts[r.pts.length - 1]; return p ? { x: p[0], z: p[1], r } : null; }
  answer(yes: boolean) { const c = this.chance; if (!c || c.done) return; const o = yes ? c.c.a : c.c.b; if (o.cost && !this.sim.can(o.cost)) { this.nope(`Not enough ${this.sim.lacks(o.cost)}`); return; } if (o.cost) this.sim.pay(o.cost); c.done = o.act(this.sim); c.until = this.sim.time + 4.5; this.view.goodbye(); this.audio.ui(yes ? 'lovely' : 'coin'); this.planDirty = true; this.poke(); }
  restyle(l: Partial<Look>) { this.look = { ...this.look, ...l }; this.view.restyle(styleOf(this.look)); if (this.lesson) this.lesson.styled = true; this.keep(); this.audio.ui('place'); this.poke(); }

  // ---- the picture
  shoot(on: boolean) { const r = this.stage.rig; if (on) { this.take(null); this.choose(null); this.scout = false; this.photo = { hour: this.view.hour > 24 ? this.view.hour - 24 : this.view.hour, blur: 0.35, lift: 3, clean: false }; r.minDist = 7; } else { this.photo = null; this.view.hold = null; this.stage.portrait(null); r.lift = 3; r.minDist = 13; r.want.dist = Math.max(20, r.want.dist); } this.poke(); }
  setPhoto(p: Partial<NonNullable<Play['photo']>>) { if (!this.photo) return; this.photo = { ...this.photo, ...p }; this.poke(); }
  grab(w = 0): Promise<Blob | null> { this.stage.frame(0, 0); const c = this.canvas; if (!w) return new Promise((r) => c.toBlob(r, 'image/png')); const o = document.createElement('canvas'); o.width = w; o.height = Math.round(w * 0.625); const k = Math.max(o.width / c.width, o.height / c.height), W = c.width * k, H = c.height * k; o.getContext('2d')!.drawImage(c, (o.width - W) / 2, (o.height - H) / 2, W, H); return new Promise((r) => o.toBlob(r, 'image/jpeg', 0.82)); }
  /** A small picture of this castle for the shelf of levels. */
  async portrait() { const b = await this.grab(640); if (!b) return; const s = await new Promise<string>((r) => { const f = new FileReader(); f.onload = () => r(f.result as string); f.readAsDataURL(b); }); await this.store.pic(this.level, s); }

  // ------------------------------------------------------------ keeping it
  keep() { if (this.mode !== 'game' || this.sim.lost) return; const old = this.slot; if (this.sim.phase === 'day' || this.sim.phase === 'dusk' || !old) this.slot = { last: this.sim.save(), dawn: old?.dawn ?? null, at: Date.now(), look: this.look }; else old.look = this.look; if (this.yard) return; const b = this.store.book, s = this.sim.splendour; if (s > (b.best[this.key] ?? 0)) b.best[this.key] = s; }
  /** The shelf was replaced by a file: do not write this castle over it. */
  forget() { this.dead = true; for (const f of this.off) f(); this.off = []; }
  private dawnSave() { const s = this.sim.save(); this.store.book.slots[this.key] = { last: s, dawn: s, at: Date.now(), look: this.look }; void this.store.save(); }

  // ------------------------------------------------------------ what happened
  private flush() { const l = this.sim.events.splice(0); if (!l.length) return; this.view.handle(l); for (const e of l) this.hear(e); }
  private hear(e: Ev) {
    const sim = this.sim;
    if (e.k === 'say') { this.toast(e.text, e.tone, e.x, e.z); if (e.tone === 'warn') this.audio.ui('warn', 0.6); }
    else if (e.k === 'add' || e.k === 'gone' || e.k === 'change' || e.k === 'fall' || e.k === 'built') { this.planDirty = true; if (e.k === 'gone' && this.sel === e.s) { this.sel = null; } }
    else if (e.k === 'horn' && sim.phase === 'night') { const g = sim.land.map.gates[e.front], w = side(g.x, g.z); this.toast(`More of them: ${w.toLowerCase()}`, 'warn', g.x * 0.55, g.z * 0.55); }
    else if (e.k === 'boss') { const u = e.u; this.cine = { kind: 'boss', t: 0, dur: 5, u, back: { ...this.stage.rig.want } }; this.take(null); this.show(u.def.name, u.def.line, 'boss', 5); }
    else if (e.k === 'won') { const first = !this.store.book.done[this.key]; this.fresh = first; this.store.book.done[this.key] = Math.max(this.store.book.done[this.key] ?? 0, sim.stars3); this.cine = { kind: 'won', t: 0, dur: 9, back: { ...this.stage.rig.want } }; this.audio.ui('win'); this.view.hold = 7.1; void this.store.save(); }
    else if (e.k === 'lost') { this.cine = { kind: 'lost', t: 0, dur: 5.5, back: { ...this.stage.rig.want } }; this.audio.ui('lose'); this.take(null); if (this.rank > 1 && !sim.won) { delete this.store.book.slots[this.key]; void this.store.save(); } }
    else if (e.k === 'phase') {
      this.planDirty = true;
      if (e.phase === 'dusk') { this.dawn = null; this.letGo(); this.keep(); void this.store.save(); this.chance = null; this.view.goodbye(); this.killsAt = sim.stats.kills; this.lostAt = sim.stats.lostWalls; this.look3(false); if (this.tool && this.tool.t !== 'power') this.take(null); this.audio.ui('horn'); this.show(sim.plan.last ? 'The last night' : `Night ${sim.attack}`, sim.plan.boss ? `${FOES[sim.plan.boss].name} is coming.` : `From the ${this.words(sim.plan.fronts.slice(0, sim.plan.fronts.length - sim.plan.hidden))}${sim.nightKind !== 'clear' ? `. ${{ blood: 'Blood moon', fog: 'Fog', storm: 'Storm' }[sim.nightKind]}.` : '.'}`, 'night', 5); }
      if (e.phase === 'dawn') { this.audio.ui('dawn'); this.report = { n: sim.attack - 1, tribute: sim.tribute, kills: sim.stats.kills - this.killsAt, lost: sim.stats.lostWalls - this.lostAt, until: performance.now() + 9000 }; const h = this.today.sort((a, b) => b.kills - a.kills)[0]; if (h && h.kills > 1) this.report.hero = { name: TOWERS[h.kind as 'archer'].name.toLowerCase(), kills: h.kills }; const n = sim.attack - 1, chapter = this.level && !sim.free && !sim.won && n % 3 === 0 ? n / 3 : 0; if (chapter || sim.offer.length || sim.asking.length) { this.dawn = { ...this.report, chapter, open: true }; this.take(null); this.choose(null); } if (this.speed > 1) this.speed = 1; }
      if (e.phase === 'day') { this.today = []; this.dawnSave(); this.chanceAt = this.level > 0 && !sim.free && sim.attack > 1 && !sim.plan.boss && Math.random() < 0.55 ? sim.time + 14 + Math.random() * 16 : 0; if (sim.plan.boss && !sim.won) this.show(sim.plan.last ? 'Tonight, the last of them' : 'An old enemy, tonight', `${FOES[sim.plan.boss].name}. ${FOES[sim.plan.boss].line}`, 'boss', 7); }
      this.poke();
    }
  }
  words(fronts: number[]) { const g = this.sim.land.map.gates, w = [...new Set(fronts.map((f) => side(g[f].x, g[f].z).toLowerCase()))]; return w.length > 1 ? `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}` : w[0] ?? ''; }

  // ------------------------------------------------------------ each frame
  private loop = (now: number) => {
    if (this.dead) return; this.raf = requestAnimationFrame(this.loop); if (this.gone) return; const real = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (real <= 0 || document.hidden) return; this.frame(real);
  };
  /** One frame of `dt` seconds; also called by the test bench. */
  frame(dt: number) {
    const { sim, view, stage } = this, rig = stage.rig; this.fps = lerp(this.fps, 1 / dt, 0.05);
    let k = this.mode === 'title' ? 0 : this.paused || this.menu || this.photo || this.over || (this.dawn?.open && sim.phase === 'day') ? 0 : this.speed; if (this.cine?.kind === 'boss') k = 0.45; else if (this.cine) k = Math.min(1, k || 1); else if (this.lesson) k *= this.lesson.slow; if (view.slowmo > 0) { view.slowmo -= dt; k *= 0.3; }
    const sd = dt * k; if (this.mode === 'title') sim.time += dt;
    if (sd > 0) { this.acc += sd; let n = 0; while (this.acc >= STEP && n++ < 12) { view.before(); sim.step(STEP); view.after(); this.acc -= STEP; this.flush(); } if (n > 11) this.acc = 0; } else this.flush();
    this.move(dt); if (this.cine) this.film(dt);
    if (this.photo) { view.hold = this.photo.hour; rig.lift = lerp(rig.lift, this.photo.lift, Math.min(1, dt * 6)); stage.portrait(this.photo.blur); }
    view.chosen = this.styling ? 0 : this.sel?.id ?? 0; view.part = this.draft ? -1 : null; if (this.drafted) { this.drafted = false; if (this.draft) { view.tryPart(this.draft.p, this.draft.id, !this.draft.why || /^Not enough/.test(this.draft.why)); } } view.squads.clear(); for (const q of this.picked) view.squads.add(q.id); const wk = this.scout && sim.phase === 'day' ? this.weakest() : null; view.weak = wk?.r.breach && wk.r.grade < 2 ? wk.r.breach.id : 0;
    const planning = sim.phase === 'day' && !this.photo && this.mode === 'game', tw = this.tool?.t === 'tower'; view.lensOn = planning && (this.scout || tw) ? (this.scout ? 1 : 0.42) : 0; view.routes.want = planning && (this.scout || tw || this.tool?.t === 'wall') ? (this.scout ? 1 : 0.7) : 0;
    this.circles(); const dream = planning ? this.dreamKey() : ''; if (dream !== this.dreamt) { this.dreamt = dream; this.dreamy = true; this.planT = Math.min(this.planT, 0.05); } if (planning && this.planDirty && (this.planT -= dt) < 0) { this.planT = dream ? 0.12 : 0.4; const s = this.stale; this.planDirty = false; this.replan(s); }
    if (!this.opts.flash) U.uFlash.value = Math.min(U.uFlash.value, 0.03);
    view.draw(dt, this.photo || this.mode === 'title' ? dt : this.paused || this.menu ? dt * 0.25 : Math.max(sd, this.over ? dt : 0), clamp(this.acc / STEP)); stage.frame(dt, this.photo || this.mode === 'title' ? dt : Math.max(sd, dt * 0.25));
    if (this.mode === 'title') rig.want.yaw += dt * 0.035; else this.label();
    const e = this.audio.ear; e.x = rig.focus.x; e.z = rig.focus.z; e.dist = rig.dist; e.yaw = rig.yaw;
    if ((this.uiT -= dt) < 0) { this.uiT = 0.2; this.slowTick(); }
  }
  private slowTick() {
    const { sim } = this, now = performance.now(), night = U.uNight.value, foes = sim.foes.reduce((n, f) => n + (f.dead ? 0 : 1), 0), mood: Mood = this.mode === 'title' ? 'title' : sim.boss ? 'boss' : sim.phase === 'night' || sim.phase === 'dusk' ? 'night' : 'day'; this.audio.set(mood, night, clamp(foes / 40 + (sim.keep.hp < sim.keep.max * 0.7 ? 0.3 : 0)), this.stage.map.biome.ambience);
    const h = this.stage.finish.uniforms.get('hurt')!; h.value = lerp(h.value, sim.phase === 'night' ? clamp((0.5 - sim.keep.hp / sim.keep.max) * 1.4) : 0, 0.3);
    if (this.mode === 'game') {
      if (!this.cine && !this.menu && !this.photo) this.lesson?.tick(0.2);
      if (sim.phase === 'day' && !this.paused && (this.saveT += 0.2) > 20) { this.saveT = 0; this.keep(); void this.store.save(); }
      if (this.chanceAt && sim.phase === 'day' && sim.time > this.chanceAt && sim.clock > 30) { this.chanceAt = 0; const l = CHANCES.filter((c) => (c.from ?? 2) <= sim.attack && !this.asked.has(c.id) && (!c.when || c.when(sim))); const c = l[Math.floor(Math.random() * l.length)]; if (c) { this.asked.add(c.id); this.chance = { c, until: sim.time + 40 }; this.view.guests(c.who); this.audio.ui('bell', 0.7); } if (l.length < 2) this.asked.clear(); }
      if (this.chance && sim.time > this.chance.until) { this.chance = null; this.view.goodbye(); }
    }
    this.toasts = this.toasts.filter((t) => now - t.at < (t.tone === 'warn' ? 7000 : 4200)); if (this.banner && now > this.banner.until) this.banner = null; if (this.report && now > this.report.until) this.report = null; if (this.sel && !sim.structs.has(this.sel.id)) this.sel = null; if (this.picked.some((q) => !sim.squads.includes(q))) this.picked = this.picked.filter((q) => sim.squads.includes(q)); this.poke();
  }
  /** Which wall or tower is in hand and could stand where it is: the scouts judge it before it is paid for. Not in the lesson, which waits for real things. */
  private dreamKey(): string { const t = this.tool, g = this.ghost; if (!t || !g || this.lesson || (g.why && !/^Not enough/.test(g.why))) return ''; return t.t === 'tower' ? `${t.kind} ${g.x} ${g.z}` : t.t === 'wall' && this.from ? `${t.level} ${this.from.x} ${this.from.z} ${g.x} ${g.z}` : ''; }
  private replan(real = true) {
    const { sim } = this, fronts = sim.plan.fronts.slice(0, Math.max(1, sim.plan.fronts.length - sim.plan.hidden)), show = () => { this.routes = sim.routes(fronts); this.grade = this.routes.reduce<number>((g, r) => Math.min(g, r.grade), 3) as 0; this.view.survey(this.routes); };
    if (real || !this.base.length) {
      const was = this.base; this.base = sim.routes(fronts);
      if (this.baseDay === sim.attack && this.mode === 'game' && was.length) {
        let up = -1; for (const r of this.base) { const o = was.find((q) => q.front === r.front); if (o && r.grade > o.grade) { this.rises.set(r.front, { to: r.grade, at: performance.now() }); up = Math.max(up, r.grade); } }
        if (this.base.every((r) => r.breach) && !was.every((r) => r.breach) && !this.lesson) { this.audio.ui('closed'); this.toast(this.base.length > 1 ? 'Every road ends at a wall now. Who watches them?' : 'Their road ends at a wall now', 'good'); } else if (up > 0) this.audio.ui('rise', up);
      }
      this.baseDay = sim.attack;
    }
    const t = this.tool, g = this.ghost; if (!this.dreamKey() || !t || !g) { show(); return; }
    if (t.t === 'tower') { sim.imagine([{ type: 'tower', kind: t.kind, level: 1, x: g.x, z: g.z }], show); return; }
    const f = this.from!, n = Math.max(1, Math.ceil(Math.hypot(g.x - f.x, g.z - f.z) / 14)), at = (i: number): [number, number] => [f.x + ((g.x - f.x) * i) / n, f.z + ((g.z - f.z) * i) / n];
    sim.imagine(Array.from({ length: n }, (_, i) => { const [x, z] = at(i); return { type: 'wall' as const, kind: '' as const, level: t.t === 'wall' ? t.level : 1, x, z, to: at(i + 1) }; }), show);
  }
  replanNow() { this.replan(); }
  /** One step back. */
  undo() {
    if (this.lesson || this.sim.phase !== 'day' || this.photo || this.over) return; if (this.draft) { this.letGo(); this.poke(); return; } if (this.from) { this.from = null; this.hover(); this.poke(); return; }
    const why = this.sim.undo(); if (why) { this.nope(why); return; } this.audio.ui('undo'); this.today = this.today.filter((s) => this.sim.structs.has(s.id)); if (this.sel && !this.sim.structs.has(this.sel.id)) this.sel = null; this.planDirty = true; this.flush(); if (this.tool && !this.touch && this.mouse.in) this.hover(); this.poke();
  }
  private circles() {
    const s = this.sel, l: { x: number; z: number; r: number; tone: number }[] = [], g = this.ghost; if (this.draft) { const p = this.draft.p, [x, z] = this.sim.outward(p.x, p.z); l.push({ x, z, r: Math.hypot(p.w, p.d) / 2 + 1.6, tone: this.draft.why && !/^Not enough/.test(this.draft.why) ? 2 : 3 }); }
    if (this.tool && this.tool.t !== 'power') return; // the ghost draws its own
    if (this.tool?.t === 'power' && g) { const d = POWERS[this.tool.kind], y = this.sim.wait[this.tool.kind] ?? 0; l.push({ x: g.x, z: g.z, r: d.radius, tone: y > 0 ? 2 : this.tool.kind === 'frost' ? 4 : 3 }); }
    if (s?.type === 'tower' && !s.ruin) { const d = TOWERS[s.kind as 'archer'].levels[s.level - 1]; l.push({ x: s.x, z: s.z, r: this.sim.reach(s, 5), tone: 1 }); if (d.min) l.push({ x: s.x, z: s.z, r: d.min, tone: 2 }); } if (s?.kind === 'chapel') l.push({ x: s.x, z: s.z, r: 45, tone: 3 });
    for (const q of this.picked) l.push({ x: q.x, z: q.z, r: q.kind === 'archer' ? 24 : 3.4, tone: 3 }); this.view.rings(l);
  }
  private film(dt: number) {
    const c = this.cine!, w = this.stage.rig.want, k = this.sim.keep; c.t += dt; const big = c.u ? c.u.def.size : 1;
    if (c.kind === 'boss' && c.u) { const a = Math.atan2(c.u.x - k.x, c.u.z - k.z); w.x = c.u.x; w.z = c.u.z; w.dist = 24 + big * 5; w.pitch = 0.2; w.yaw = near(w.yaw, a + Math.PI + 0.5 - c.t * 0.05); this.stage.rig.lift = 3 + big * 1.6 + c.u.fly; }
    else { w.x = k.x; w.z = k.z; w.dist = c.kind === 'won' ? 74 : 58; w.pitch = c.kind === 'won' ? 0.24 : 0.42; w.yaw += dt * 0.1; this.stage.rig.lift = 10; }
    if (c.t > c.dur) this.cut();
  }
  /** End the scene now. */
  cut() { const c = this.cine; if (!c) return; this.cine = null; this.stage.rig.lift = 3; if (c.kind === 'boss') Object.assign(this.stage.rig.want, c.back); else { this.over = c.kind; if (c.kind === 'won') { this.view.hold = 7.1; }
    if (c.kind === 'won') { void this.portrait(); } } this.poke(); }
  goOn() {
    // let the night run out, so that the castle is not thrown back into the dark
    for (let i = 0; i < 400 && this.sim.phase !== 'day'; i++) this.sim.step(1 / 30);
    this.view.hold = null; this.over = null; this.toast('The castle is yours. Call an attack with the horn whenever you like.', 'good'); this.poke(); }

  // ------------------------------------------------------------ camera
  private move(dt: number) {
    const r = this.stage.rig, k = this.keys, v = r.dist * 0.95 * dt; if (this.cine) return; let x = 0, z = 0; if (k.has('KeyW') || k.has('ArrowUp')) z -= 1; if (k.has('KeyS') || k.has('ArrowDown')) z += 1; if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1; if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (x || z) r.pan(x * v, z * v); if (k.has('KeyQ')) r.turn(-dt * 1.6); if (k.has('KeyE')) r.turn(dt * 1.6); void this.edge;
  }
  private rel(e: { clientX: number; clientY: number }) { const b = this.canvas.getBoundingClientRect(); return { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height }; }
  private listen() {
    const c = this.canvas, on = <K extends keyof HTMLElementEventMap>(t: EventTarget, n: K | string, f: (e: never) => void, o?: AddEventListenerOptions) => { t.addEventListener(n, f as EventListener, o); this.off.push(() => t.removeEventListener(n, f as EventListener, o)); };
    on(c, 'contextmenu', (e: Event) => e.preventDefault());
    on(c, 'pointerdown', (e: PointerEvent) => {
      this.audio.wake(); this.touch = e.pointerType !== 'mouse'; try { c.setPointerCapture(e.pointerId); } catch { /* already gone */ } this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.mouse = { ...this.rel(e), in: true }; if (this.cine) { if (this.cine.t > 1) this.cut(); return; }
      if (this.pts.size === 2) { this.lasso(null); this.drag = { x: 0, y: 0, x0: 0, y0: 0, moved: 99, mode: 'none', id: -1 }; return; }
      // a mouse picks with the left button and commands with the right; a finger does both by itself
      if (this.draft && e.button === 0 && !this.photo && this.onDraft()) { this.grab2('move', e); this.drag = { x: 0, y: 0, x0: 0, y0: 0, moved: 99, mode: 'none', id: e.pointerId }; return; }
      const mode = e.button === 1 || (e.button === 2 && this.photo) ? 'turn' : e.button === 2 ? 'pan' : this.tool && !this.photo ? (this.tool.t === 'wall' ? 'wall' : 'tool') : this.touch || this.photo || this.mode !== 'game' ? 'pan' : 'box'; this.drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: 0, mode, id: e.pointerId };
      if (mode === 'tool' && this.touch) this.hover(); if (mode === 'wall') { if (this.touch) { this.from = null; this.waiting = false; } this.hover(); if (this.touch && this.ghost && !this.ghost.why) this.from = { x: this.ghost.x, z: this.ghost.z }; }
    });
    on(c, 'pointermove', (e: PointerEvent) => {
      const old = this.pts.get(e.pointerId); this.mouse = { ...this.rel(e), in: true }; if (this.knob && this.pts.size < 2) return; if (e.pointerType === 'mouse') { this.touch = false; this.mouseSeen = true; }
      if (this.pts.size === 2 && old) { const o = [...this.pts.entries()].find(([id]) => id !== e.pointerId)![1], n = { x: e.clientX, y: e.clientY }, d0 = Math.hypot(old.x - o.x, old.y - o.y), d1 = Math.hypot(n.x - o.x, n.y - o.y), a0 = Math.atan2(old.y - o.y, old.x - o.x), a1 = Math.atan2(n.y - o.y, n.x - o.x), r = this.stage.rig, s = (r.dist * r.span) / this.stage.size.h; if (d0 > 8 && d1 > 8) r.zoom(d0 / d1); let da = a1 - a0; if (da > Math.PI) da -= 6.283; if (da < -Math.PI) da += 6.283; r.turn(da, ((n.y - old.y) / this.stage.size.h) * 0.5); r.pan(-(n.x - old.x) * 0.5 * s, 0); this.pts.set(e.pointerId, n); return; }
      if (old && this.drag) {
        const dx = e.clientX - old.x, dy = e.clientY - old.y, r = this.stage.rig; this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.drag.moved += Math.hypot(dx, dy); if (this.drag.moved < 6 && this.drag.mode !== 'wall') return; const s = (r.dist * r.span) / this.stage.size.h;
        if (this.drag.mode === 'box') this.lasso(e); else if (this.drag.mode === 'pan') r.pan(-dx * s, (-dy * s) / Math.max(0.45, Math.sin(r.want.pitch))); else if (this.drag.mode === 'turn') r.turn(-dx * 0.0052, dy * 0.0042); else if (this.drag.mode === 'wall' && !this.touch && !this.from && this.drag.moved > 14 && this.ghost && !this.ghost.why) { this.from = { x: this.ghost.x, z: this.ghost.z }; } if (this.drag.mode === 'wall' || this.drag.mode === 'tool') this.hover(); return;
      }
      if (this.tool && !this.photo) this.hover();
    });
    on(window, 'pointermove', (e: PointerEvent) => { if (this.knob && this.pts.size < 2) this.pull(e); }); on(window, 'pointerup', () => { if (this.knob) { this.knob = null; this.poke(); } }); on(window, 'pointercancel', () => { this.knob = null; });
    const up = (e: PointerEvent) => {
      const d = this.drag; this.pts.delete(e.pointerId); if (this.pts.size) return; this.drag = null; this.lasso(null); if (!d || d.mode === 'none' || e.type === 'pointercancel') return; const tap = d.moved < 8;
      if (d.mode === 'turn') return; if (e.button === 2) { if (tap && !this.photo) { if (this.picked.length) this.send(); else if (this.tool || this.sel) this.back(); } return; }
      if (this.photo) return;
      if (d.mode === 'wall') { if (this.touch) { if (this.from && this.ghost && Math.hypot(this.ghost.x - this.from.x, this.ghost.z - this.from.z) > 3) this.waiting = true; else { this.from = null; this.view.ghost(null); this.ghost = null; } this.poke(); } else if (tap) this.commit(); else if (this.from) this.commit(); return; }
      if (d.mode === 'tool') { this.hover(); if (this.touch && this.tool?.t !== 'power') { this.waiting = true; this.poke(); } else if (tap || this.tool?.t === 'power') this.commit(); return; }
      if (d.mode === 'box' && d.moved >= 8) { this.gather(d, e); return; }
      if (tap) this.click(e.shiftKey);
    };
    on(c, 'pointerup', up as (e: never) => void); on(c, 'pointercancel', up as (e: never) => void); on(c, 'pointerleave', () => { this.mouse.in = false; });
    on(c, 'wheel', (e: WheelEvent) => { e.preventDefault(); if (this.cine) return; const r = this.stage.rig, k = Math.exp(clamp(e.deltaY * (e.deltaMode ? 24 : 1), -240, 240) * 0.0011); if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) { if (k < 1) { const at = this.stage.pick(this.mouse.x, this.mouse.y); if (at) { r.want.x += (at.x - r.want.x) * (1 - k) * 0.7; r.want.z += (at.z - r.want.z) * (1 - k) * 0.7; } } r.zoom(k); } else r.turn(e.deltaX * 0.002); }, { passive: false });
    on(window, 'keydown', (e: KeyboardEvent) => {
      const el = e.target as HTMLElement; if (el && /INPUT|TEXTAREA|SELECT/.test(el.tagName) && (el as HTMLInputElement).type !== 'range') return; if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && !e.shiftKey && !this.menu && !this.cine) { e.preventDefault(); this.undo(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return; this.audio.wake(); if (this.cine) { if (['Escape', 'Space', 'Enter'].includes(e.code)) { e.preventDefault(); this.cut(); } return; }
      if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Tab') { if (e.code !== 'Tab' || el === document.body || el === c) e.preventDefault(); } this.keys.add(e.code); if (e.repeat || this.over) return;
      if (e.code === 'Escape') this.back(); else if (this.menu) return; else if (e.code === 'Space') this.setSpeed(0); else if (/^Digit[123]$/.test(e.code)) this.setSpeed(Number(e.code[5])); else if (e.code === 'KeyR') this.spin(); else if (e.code === 'Enter' && this.draft && (el === document.body || el === c)) this.buildPart(); else if (e.code === 'Tab' && (el === document.body || el === c)) this.look3(!this.scout); else if (e.code === 'KeyF') this.shoot(!this.photo); else if ((e.code === 'Delete' || e.code === 'Backspace') && this.sel && this.sel.type !== 'keep' && this.sel.fresh) this.sell(this.sel); else if (e.code === 'KeyU' && this.sel) this.upgrade([this.sel]); else if (e.code === 'KeyG') this.choose(null, this.picked.length === this.sim.squads.length ? [] : [...this.sim.squads]); else if (e.code === 'Home') this.goto(this.sim.keep.x, this.sim.keep.z, 74);
    });
    on(window, 'keyup', (e: KeyboardEvent) => this.keys.delete(e.code)); on(window, 'blur', () => { this.keys.clear(); this.pts.clear(); this.drag = null; this.lasso(null); });
    on(document, 'visibilitychange', () => { if (document.hidden) { this.keep(); this.store.last(); void this.store.save(); this.audio.hide(true); this.last = performance.now(); } else { this.audio.hide(false); this.last = performance.now(); } }); on(window, 'pagehide', () => { this.keep(); this.store.last(); });
  }
  /** Send everyone chosen. Bowmen pointed at a wall climb it, one squad to a stretch; the others line up side by side. */
  private send() {
    const at = this.stage.pick(this.mouse.x, this.mouse.y), n = this.picked.length; if (!at || !n) return; const { sim } = this, hit = this.view.pick(this.mouse.x, this.mouse.y).s, wall = hit?.type === 'wall' && !hit.ruin ? hit : null;
    const up = wall ? this.picked.filter((q) => q.kind === 'archer') : [], runs = wall ? [wall, ...sim.linked(wall).filter((w) => w !== wall && w.type === 'wall' && !w.ruin && w.built >= 1).sort((a, b) => Math.hypot(a.x - wall.x, a.z - wall.z) - Math.hypot(b.x - wall.x, b.z - wall.z))] : [];
    const go = (q: Squad, x: number, z: number) => { sim.order(q, x, z); this.view.sparks.ring(x, this.stage.land.floor(x, z), z, 2.6, [2.2, 1.6, 0.6], 0.5); };
    up.forEach((q, i) => { const w = runs[i % runs.length]; go(q, w.x, w.z); });
    const rest = this.picked.filter((q) => !up.includes(q)), m = rest.length, cx = rest.reduce((a, q) => a + q.x, 0) / (m || 1), cz = rest.reduce((a, q) => a + q.z, 0) / (m || 1), d = Math.hypot(at.x - cx, at.z - cz) || 1, sx = (at.z - cz) / d, sz = -(at.x - cx) / d, row = 4;
    rest.sort((a, b) => a.x * sx + a.z * sz - (b.x * sx + b.z * sz)).forEach((q, i) => { const r = Math.floor(i / row), inRow = Math.min(row, m - r * row), u = ((i % row) - (inRow - 1) / 2) * 6.5, v = r * 6.5; go(q, at.x + sx * u + ((cx - at.x) / d) * v, at.z + sz * u + ((cz - at.z) / d) * v); });
    this.audio.ui('click'); this.hint('orders'); this.planDirty = true; this.poke();
  }
  private click(shift = false) {
    const h = this.view.pick(this.mouse.x, this.mouse.y); if (this.mode !== 'game') return;
    if (h.u?.squad && shift) { this.add(h.u.squad); return; }
    if (h.u && (!this.touch || !this.squad || h.u.squad !== this.squad)) { this.choose(null, h.u.squad); return; }
    if (this.squad && this.touch) { this.send(); return; } if (this.draft) { if (h.s?.type === 'keep' && h.part > TOP) this.editPart(h.part); else if (this.draft.same || h.s?.type !== 'keep') { this.letGo(); this.poke(); } return; } if (h.s?.type === 'keep' && this.sel === h.s && h.part > TOP && this.sim.phase === 'day') { this.editPart(h.part); return; } this.choose(h.s === this.sel ? null : h.s); if (h.s?.type === 'wall' && h.s.ruin) this.hint('ruin');
  }
  /** The frame drawn with the left button held. */
  private lasso(e: PointerEvent | null) {
    if (!e || !this.drag) { this.frameEl?.remove(); this.frameEl = null; return; } if (!this.tagsEl) return;
    if (!this.frameEl) { this.frameEl = document.createElement('div'); this.frameEl.className = 'lasso'; this.tagsEl.appendChild(this.frameEl); }
    const b = this.canvas.getBoundingClientRect(), d = this.drag; Object.assign(this.frameEl.style, { left: `${Math.min(e.clientX, d.x0) - b.left}px`, top: `${Math.min(e.clientY, d.y0) - b.top}px`, width: `${Math.abs(e.clientX - d.x0)}px`, height: `${Math.abs(e.clientY - d.y0)}px` });
  }
  private frameEl: HTMLElement | null = null;
  /** Everyone inside the frame. */
  private gather(d: { x0: number; y0: number }, e: PointerEvent) {
    const b = this.canvas.getBoundingClientRect(), x0 = Math.min(d.x0, e.clientX) - b.left, x1 = Math.max(d.x0, e.clientX) - b.left, y0 = Math.min(d.y0, e.clientY) - b.top, y1 = Math.max(d.y0, e.clientY) - b.top;
    const got = this.sim.squads.filter((q) => q.men.some((m) => { if (m.dead) return false; const p = this.stage.project(m.x, m.y + 1, m.z); return !!p && p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1; }));
    this.choose(null, e.shiftKey ? [...new Set([...this.picked, ...got])] : got);
  }

  // ------------------------------------------------------------ small signs that hang in the world
  private label() {
    const box = this.tagsEl; if (!box) return; const { sim, stage } = this, seen = new Set<string>(); box.classList.toggle('busy', !!this.tool);
    const tag = (id: string, cls: string, x: number, y: number, z: number, fill: (e: HTMLElement) => void, make?: (e: HTMLElement) => void) => { const p = stage.project(x, y, z), { w, h } = stage.size; if (!p || p.x < -80 || p.y < -40 || p.x > w + 80 || p.y > h + 40) return; seen.add(id); let e = this.tags.get(id); if (!e) { e = document.createElement(make ? 'button' : 'div'); make?.(e); box.appendChild(e); this.tags.set(id, e); } if (e.className !== cls) e.className = cls; e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; fill(e); };
    if (!this.photo && !this.cine && !this.over && !this.menu) {
      const night = sim.phase === 'night'; let bars = 0;
      for (const s of sim.structs.values()) { const f = s.hp / s.max; if (s.ruin ? !night && this.sel !== s : f > 0.985 || (!night && this.sel !== s && s.built >= 1 && f > 0.5) || s.built < 1) { if (!s.ruin) continue; } if (bars++ > 34) break; const t = this.view.things.get(s.id); if (s.ruin) { if (night) continue; tag(`r${s.id}`, 'tag tag-ruin', s.x, t ? t.spec.y + 3 : 5, s.z, () => {}, (e) => { e.title = 'Rebuild'; e.setAttribute('aria-label', 'Rebuild this'); e.onclick = () => { this.choose(s); this.mend(s); }; }); continue; } tag(`h${s.id}`, `tag tag-bar${f < 0.35 ? ' low' : ''}`, s.x, t ? t.spec.y + Math.min(t.height, 15) + 1 : 8, s.z, (e) => { e.style.setProperty('--f', f.toFixed(3)); }); }
      this.knobs(box, seen);
      let hurt = 0; for (const f of sim.foes) { if (f.dead || f === sim.boss || f.hp >= f.max * 0.995 || hurt++ > 40) continue; tag(`f${f.id}`, 'tag tag-foe', f.x, f.y + f.def.size * 1.9 + 1.7, f.z, (e) => { e.style.setProperty('--f', (f.hp / f.max).toFixed(2)); }); }
      for (const q of sim.squads) { const live = q.men.filter((m) => !m.dead); let x = q.x, z = q.z, y = stage.land.floor(q.x, q.z); if (live.length) { x = live.reduce((a, m) => a + m.x, 0) / live.length; z = live.reduce((a, m) => a + m.z, 0) / live.length; y = live.reduce((a, m) => a + m.y, 0) / live.length; } const hp = live.reduce((a, m) => a + m.hp, 0) / (TROOPS[q.kind].count * (live[0]?.max ?? 1)); tag(`q${q.id}`, `tag tag-flag${this.picked.includes(q) ? ' on' : ''}${q.kind === 'hero' && this.lesson?.press === 'flag' ? ' hot' : ''}${live.length ? '' : ' gone'}`, x, y + (q.kind === 'knight' ? 5 : 3.7), z, (e) => { e.style.setProperty('--f', clamp(hp).toFixed(2)); }, (e) => { e.setAttribute('aria-label', TROOPS[q.kind].name); e.innerHTML = `<img alt="" src="${import.meta.env.BASE_URL}art/unit/${q.kind}.webp"><i></i>`; e.onclick = (ev) => { this.touch = this.touch || matchMedia('(pointer: coarse)').matches; if (ev.shiftKey) this.add(q); else this.choose(null, this.picked.length === 1 && this.squad === q ? null : q); }; }); }
      const aiming = this.scout || this.tool?.t === 'tower' || this.tool?.t === 'wall', now = performance.now(); if (sim.phase === 'day' && !this.lesson || this.scout && sim.phase === 'day') for (const r of this.routes) { const up = this.rises.get(r.front), pop = !!up && now - up.at < 2600; if (!aiming && !pop) continue; const was = this.base.find((q) => q.front === r.front), more = was && r.grade !== was.grade; const p = r.pts.find(([x, z]) => Math.hypot(x, z) < 72) ?? r.pts[0]; if (p) tag(`w${r.front}`, `tag tag-road g${r.grade}${pop ? ' pop' : ''}`, p[0], stage.land.floor(p[0], p[1]) + 4, p[1], (e) => { const t = `${side(sim.land.map.gates[r.front].x, sim.land.map.gates[r.front].z)}${more ? `: ${GRADE[was.grade]} → ${GRADE[r.grade]}` : `: ${GRADE[r.grade]}`}`; if (e.textContent !== t) e.textContent = t; }); }
      const g = this.ghost, t = this.tool; if (g && t?.t === 'power' && t.kind === 'masons') { const m = sim.mending(g.x, g.z), txt = m.list.length ? `Mends ${m.list.length}<b class="r-wood">${m.wood}</b>` : 'Nothing is broken here'; tag('ghost', 'tag tag-ghost', g.x, stage.land.floor(g.x, g.z) + 9, g.z, (e) => { if (e.dataset.t !== txt) { e.dataset.t = txt; e.innerHTML = txt; } }); }
      if (g && t && t.t !== 'power') { const crew = t.t === 'tower' && !this.yard && !g.why ? `<b class="r-people">${this.sim.crew(t.kind)}</b>` : '', c = this.cost(), txt = g.why ?? (c && !this.yard && (t.t !== 'wall' || (this.from && Object.values(c).some((v) => v! > 4))) ? Object.entries(c).map(([k, v]) => `<b class="r-${k}">${v}</b>`).join('') + crew : ''); if (txt) tag('ghost', `tag tag-ghost${g.why ? ' bad' : ''}`, g.x, stage.land.floor(g.x, g.z) + (t.t === 'wall' ? 11 : t.t === 'build' ? 9 : 14), g.z, (e) => { if (e.dataset.t !== txt) { e.dataset.t = txt; e.innerHTML = txt; } }); }
    }
    // the marks of the lesson
    if (this.lesson && !this.photo && !this.cine && !this.over && !this.menu) {
      const l = this.lesson, { w, h } = stage.size, sp = l.spots; let far = sp.length > 0; const beat = Math.floor(performance.now() / 1150);
      sp.forEach(([x, z], i) => { const y = stage.land.floor(x, z), p = stage.project(x, y, z); if (p && p.x > 40 && p.x < w - 40 && p.y > 90 && p.y < h - 60) far = false; if (beat !== this.beat) this.view.sparks.ring(x, y, z, 5.2, [2.6, 1.9, 0.7], 1.1); const g = this.ghost; if (g && Math.hypot(g.x - x, g.z - z) < 5) return; tag(`l${i}`, 'tag tag-here', x, y + (this.tool || sim.phase === 'night' ? 1 : 3), z, () => {}); });
      this.beat = beat; l.astray = far;
    }
    for (const [id, e] of this.tags) if (!seen.has(id)) { e.remove(); this.tags.delete(id); } void this.v3;
  }
  /** Where the ghost stands on screen, for the yes and no buttons. */
  ghostAt() { const g = this.ghost; return g ? this.stage.project(g.x, this.stage.land.floor(g.x, g.z), g.z) : null; }

  close() { if (this.dead) return; if (this.stage) this.keep(); this.dead = true; cancelAnimationFrame(this.raf); for (const f of this.off) f(); for (const e of this.tags.values()) e.remove(); this.view.dispose(); this.stage.dispose(); }
}
export const GRADE = ['open', 'weak', 'guarded', 'strong'] as const;
const near = (from: number, to: number) => { let d = (to - from) % 6.28318; if (d > Math.PI) d -= 6.28318; if (d < -Math.PI) d += 6.28318; return from + d; };
