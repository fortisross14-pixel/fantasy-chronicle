import { BUILDS, type Bag } from './data';
import type { FeatureKind } from '../castle/plan';
import type { Play } from './play';
import type { Struct } from './types';

type Spot = [number, number];
interface Step {
  id: string; day: 1 | 2 | 3; night?: boolean; title: string; line: string | ((p: Play) => string);
  /** the button to press now, by name; it glows */
  press?: (p: Play, l: Lesson) => string;
  /** places on the ground that glow */
  spots?: (p: Play) => Spot[];
  done: (p: Play, l: Lesson) => boolean;
  /** not worth asking for (nothing broke, say) */
  idle?: (p: Play) => boolean;
  /** not yet: shown as soon as this is true */
  ready?: (p: Play) => boolean;
  /** the lesson pays, so nobody is ever stuck */
  need?: (p: Play) => Bag;
  /** a button that says: understood */
  yes?: string;
  enter?: (p: Play) => void;
}

const all = (p: Play) => [...p.sim.structs.values()];
const count = (p: Play, k: string) => all(p).filter((s) => s.kind === k && !s.ruin).length;
const towers = (p: Play) => all(p).filter((s) => s.type === 'tower' && !s.ruin);
const lord = (p: Play) => p.sim.squads.find((q) => q.kind === 'hero')!;
/** First the drawer, then the card, then the ground. */
const inHand = (p: Play) => { const t = p.tool; return !t || t.t === 'power' ? '' : t.t === 'wall' ? `w${t.level}` : t.t === 'gate' ? 'gate' : t.kind; };
const card = (tab: string, id: string) => (p: Play) => (p.tool ? (inHand(p) === id ? '' : 'away') : p.tab === tab ? `card:${id}` : `tab:${tab}`);
const pay = (k: FeatureKind) => () => BUILDS[k].cost;

/** Where the valley is narrow enough for one wall: from rock to rock, best place first. */
const NECK: [Spot, Spot][] = [56, 58, 60, 62, 64, 54, 52].map((z, i) => [[[-14.5, -12, -12, -12.5, -12.5, -17.5, -21.5][i], z], [[14, 14.5, 15, 15, 15, 15.5, 19.5][i], z]]);
const good = (why: string | null) => !why || /^Not enough/.test(why);
export function neck(p: Play): Spot[] {
  const { sim } = p, walls = all(p).filter((s) => (s.type === 'wall' || s.type === 'gate') && !s.ruin);
  if (!walls.length) return NECK.find(([a, b]) => good(sim.whyNotWall(...a, ...b, 1))) ?? NECK[0];
  // a wall that does not reach the rock: mark its loose ends, and where they should go
  const out: Spot[] = []; for (const q of sim.posts.values()) { if (Math.abs(q.x) < 3 || sim.wallsAt(q.id).filter((w) => !w.ruin).length !== 1) continue; let x = q.x; const d = Math.sign(q.x); while (Math.abs(x) < 60 && sim.land.buildable(x + d, q.z)) x += d; if (Math.abs(x - q.x) > 2) out.push([q.x, q.z], [x, q.z]); }
  return out.length ? out.slice(0, 4) : NECK[0];
}
/** Where a garden could go: the first that is still free. */
const BEDS: Spot[] = [[-13, 20], [-18, 12], [-10, 26], [12, 22], [18, 14], [-20, 2], [20, 4], [-24, 24], [24, 24], [0, 30]];
const bed = (p: Play): Spot => { const t = p.tool?.t === 'build' ? p.tool : null; return BEDS.find(([x, z]) => good(p.sim.whyNotBuild(t?.kind ?? 'garden', x, z, t?.ry ?? Math.PI / 4))) ?? BEDS[0]; };
const closed = (p: Play) => !!p.routes[0]?.breach;
const GUARD: Spot = [0, 46];
const broken = (p: Play): Bag => p.sim.ruins.reduce<Bag>((a, s) => { for (const [k, v] of Object.entries(p.sim.rebuildCost(s))) a[k as 'wood'] = (a[k as 'wood'] ?? 0) + v; return a; }, {});
const first = (p: Play): Struct | undefined => towers(p).sort((a, b) => b.kills - a.kills)[0];
const foesNear = (p: Play) => p.sim.foes.filter((f) => !f.dead && Math.hypot(f.x, f.z) < 78);
const storm = (p: Play) => (p.tool ? '' : 'power:volley');
const target = (p: Play): Spot[] => { const f = foesNear(p); if (!f.length || p.tool?.t !== 'power') return []; const b = p.sim.boss && !p.sim.boss.dead ? p.sim.boss : f.reduce((a, q) => (Math.hypot(q.x, q.z) < Math.hypot(a.x, a.z) ? q : a)); return [[b.x, b.z]]; };

const rock = (p: Play): Spot[] => p.sim.land.nodes.filter((n) => n.kind === 'stone' && Math.hypot(n.x, n.z) < 60 && good(p.sim.whyNotBuild('quarry', n.x, n.z, 0))).map((n) => [n.x, n.z]);

export const STEPS: Step[] = [
  { id: 'look', day: 1, title: 'This valley is yours', line: 'First, look around.', done: (_, l) => l.ticks.every(Boolean) },
  { id: 'wood', day: 1, title: 'Start with wood', line: 'Open Work, take the Woodcutters, and set them among the trees.', press: card('work', 'lumber'), spots: () => [[31, 12]], need: pay('lumber'), enter: (p) => p.goto(16, 10, 88), done: (p) => count(p, 'lumber') > 0 },
  { id: 'stone', day: 1, title: 'Then stone', line: 'A quarry only stands on grey rock. There is some here.', press: card('work', 'quarry'), spots: rock, idle: (p) => !rock(p).length, need: pay('quarry'), done: (p) => count(p, 'quarry') > 0 },
  { id: 'house', day: 1, title: 'Workers need a home', line: 'Put a house on any flat ground. More houses, more hands.', press: card('work', 'house'), spots: () => [[-16, 22]], need: pay('house'), done: (p) => count(p, 'house') > 0 },
  { id: 'eye', day: 1, title: 'Where are you open?', line: 'Press the eye to see your castle the way the enemy sees it.', press: (p) => (p.scout ? '' : 'eye'), done: (p) => p.scout },
  { id: 'red', day: 1, title: 'Red: nobody is watching', line: 'The line is their road tonight. It leads straight to your door.', yes: 'I see it', enter: (p) => p.goto(0, 34, 124), done: () => false },
  { id: 'tower', day: 1, title: 'Put archers there', line: (p) => (towers(p).length ? 'That one is too far from the road. One more, at the mark.' : 'An archer tower by the road. Watch the red turn green.'), press: card('towers', 'archer'), spots: () => [[15, 42]], need: () => ({ wood: 50, stone: 40, gold: 40 }), done: (p) => towers(p).length > 0 && p.sim.watch(0, 58) > 0 },
  { id: 'horn1', day: 1, title: 'You are ready', line: 'By day you build, by night they come. Today the sun waits for you: sound the horn.', press: () => 'horn', enter: (p) => { if (p.scout) p.look3(false); p.goto(0, 26, 88); }, done: () => false },
  { id: 'storm1', day: 1, night: true, title: 'Help your archers', line: (p) => (p.tool ? 'Now the ground under the goblins.' : 'They shoot by themselves. For the rest there is the Arrow storm.'), ready: (p) => foesNear(p).length > 1, press: storm, spots: target, enter: (p) => p.goto(0, 48, 72), done: (_, l) => l.cast },

  { id: 'wall', day: 2, title: 'Close the valley', line: (p) => (all(p).some((s) => s.type === 'wall') && !closed(p) ? 'There is still a way round. Close it up to the rock on both sides.' : p.touch ? 'Take the Palisade and drag from one mark to the other.' : 'Take the Palisade. Click one mark, then the other.'), press: card('walls', 'w1'), spots: (p) => neck(p), need: () => ({ wood: 110 }), enter: (p) => p.goto(0, 48, 70), done: closed },
  { id: 'gate', day: 2, title: 'Now a gate', line: 'Your people need a way out. They will aim for it, so keep it where your tower sees it.', press: card('walls', 'gate'), spots: (p) => { const w = all(p).filter((s) => s.type === 'wall' && !s.ruin).sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0]; return w ? [[w.x, w.z]] : []; }, need: () => ({ wood: 60 }), idle: (p) => !all(p).some((s) => s.type === 'wall') || all(p).some((s) => s.type === 'gate'), done: (p) => all(p).some((s) => s.type === 'gate') },
  { id: 'lord', day: 2, title: 'Your lord fights too', line: (p) => (p.squad ? (p.touch ? 'Now tap the ground behind the gate.' : 'Now right-click the ground behind the gate.') : 'The shield over the lord is a flag. Press it.'), spots: (p) => (p.squad ? [GUARD] : []), press: (p) => (p.squad ? '' : 'flag'), idle: (p) => !lord(p), enter: (p) => p.goto(0, 32, 82), done: (p) => { const q = lord(p); return Math.hypot(q.x - GUARD[0], q.z - GUARD[1]) < 12; } },
  { id: 'horn2', day: 2, title: 'Good. Again', line: 'More of them tonight, and some have bows. Sound the horn.', press: () => 'horn', enter: (p) => { p.choose(null); p.goto(0, 34, 88); }, done: () => false },

  { id: 'mend', day: 3, title: 'Mend what broke', line: 'Press the hammer over the rubble. The foundations are still there.', idle: (p) => !p.sim.ruins.length, need: broken, enter: (p) => { const r = p.sim.ruins[0]; if (r) p.goto(r.x, r.z, 60); }, done: (p) => !p.sim.ruins.length },
  { id: 'keep', day: 3, title: 'A bigger keep', line: (p) => (p.sel?.type === 'keep' ? 'More homes, more room, and better towers.' : 'Towers can only grow as tall as the keep allows. Press the keep.'), press: (p) => (p.sel?.type === 'keep' ? 'up' : ''), spots: (p) => (p.sel?.type === 'keep' ? [] : [[p.sim.keep.x, p.sim.keep.z]]), idle: (p) => p.sim.keep.level > 1, need: (p) => (p.sim.keep.level < 2 && p.sim.next(p.sim.keep)?.cost) || {}, enter: (p) => p.goto(p.sim.keep.x, p.sim.keep.z + 4, 70), done: (p) => p.sim.keep.level > 1 },
  { id: 'part', day: 3, title: 'Build on to it', line: (p) => (p.sel?.type !== 'keep' ? 'Press the keep again.' : p.draft ? 'Pull the arrows to make it wider, deeper or higher. Drag it to move it. Then build.' : 'Halls and towers, each good for something else. Pick one.'), press: (p) => (p.sel?.type !== 'keep' ? '' : p.draft ? 'part-build' : 'part:great'), spots: (p) => (p.sel?.type === 'keep' ? [] : [[p.sim.keep.x, p.sim.keep.z]]), idle: (p) => p.sim.room.used > 0, need: () => ({ wood: 110, stone: 140, gold: 80 }), enter: (p) => p.goto(p.sim.keep.x, p.sim.keep.z + 4, 58), done: (p) => p.sim.room.used > 0 },
  { id: 'raise', day: 3, title: 'Raise your tower', line: (p) => (p.sel?.type === 'tower' ? 'Level 2: more arrows, and they fly further.' : 'Your best tower stands here. Press it.'), press: (p) => (p.sel?.type === 'tower' ? 'up' : ''), spots: (p) => { const t = first(p); return t && p.sel?.type !== 'tower' ? [[t.x, t.z]] : []; }, idle: (p) => !first(p) || towers(p).some((t) => t.level > 1), need: (p) => { const t = p.sel?.type === 'tower' ? p.sel : first(p); return (t && p.sim.next(t)?.cost) || {}; }, enter: (p) => { const t = first(p); if (t) p.goto(t.x, t.z, 58); }, done: (p) => towers(p).some((t) => t.level > 1) },
  { id: 'style', day: 3, title: 'Make it yours', line: (p) => (p.styling ? 'Try them all, then close this.' : p.sel?.type === 'keep' ? 'Stone, roofs and banners for the whole castle.' : 'A castle should also be beautiful. Press the keep.'), press: (p, l) => (p.styling ? (l.styled ? 'styled' : '') : p.sel?.type === 'keep' && !p.draft ? 'style' : ''), spots: (p) => (p.sel?.type === 'keep' ? [] : [[p.sim.keep.x, p.sim.keep.z]]), enter: (p) => p.goto(p.sim.keep.x, p.sim.keep.z + 6, 74), done: (p, l) => l.styled && !p.styling },
  { id: 'garden', day: 3, title: 'And something that blooms', line: 'Open Beauty and choose. A splendid castle brings more gold every dawn.', press: (p) => (p.tool ? '' : card('beauty', 'garden')(p)), spots: (p) => [bed(p)], need: pay('garden'), enter: (p) => { p.choose(null); p.goto(-6, 16, 60); }, done: (p) => all(p).some((s) => s.type === 'build' && BUILDS[s.kind as FeatureKind].group === 'beauty') },
  { id: 'horn3', day: 3, title: 'The last night', line: 'Every castle ends with a big one. Yours is called Crumb. Sound the horn.', press: () => 'horn', enter: (p) => { p.take(null); p.goto(0, 30, 92); }, done: () => false },
  { id: 'storm3', day: 3, night: true, title: 'There he is', line: (p) => (p.tool ? 'On him!' : 'The Arrow storm works on him too.'), ready: (p) => !!p.sim.boss && !p.cine && Math.hypot(p.sim.boss.x, p.sim.boss.z) < 84, press: storm, spots: target, done: (_, l) => l.cast },
];
const WAIT: Record<number, [string, string]> = { 1: ['Here they come', 'Go nearer and watch your archers.'], 2: ['Hold the gate', 'Too slow for you? Time runs faster with the arrows, top right.'], 3: ['Hold the gate', 'The Masons, now! mend whatever is about to break.'] };
const at = (id: string) => STEPS.findIndex((s) => s.id === id);
const FROM: Record<string, number> = { work: at('wood'), towers: at('tower'), walls: at('wall'), beauty: at('garden'), town: at('garden'), men: at('garden'), roads: at('red'), report: at('wall') };

/** Castle 0: one thing at a time, and the sun waits until it is done. */
export class Lesson {
  ticks = [false, false, false]; cast = false; styled = false;
  /** seconds on this step, and since the last one was done */
  age = 0; joy = 9;
  /** a mark is out of sight */
  astray = false;
  private on = -1; private start = { x: 0, z: 0, dist: 0, yaw: 0 };
  constructor(private p: Play) { this.start = { ...p.stage.rig.want }; }
  get i() { return this.p.sim.lesson; }
  get over() { return this.p.sim.won || this.i >= STEPS.length; }
  private get now() { const s = this.p.sim; return s.phase === 'day' ? s.attack * 2 : s.phase === 'night' ? s.attack * 2 + 1 : s.phase === 'dusk' ? s.attack * 2 + 0.5 : s.attack * 2 - 0.5; }
  /** What is being taught right now, if anything. */
  get step(): Step | null { const s = STEPS[this.i], { sim } = this.p; return s && !sim.won && s.day * 2 + (s.night ? 1 : 0) === this.now && (!s.ready || this.on === this.i || s.ready(this.p)) ? s : null; }
  get press() { return this.step?.press?.(this.p, this) ?? ''; }
  get spots(): Spot[] { return this.step?.spots?.(this.p) ?? []; }
  /** Has this drawer or part of the screen been explained yet? */
  has(tab: string) { return this.over || this.i >= (FROM[tab] ?? at(tab)); }
  get words(): { title: string; line: string } | null { const s = this.step; if (s) return { title: s.title, line: typeof s.line === 'string' ? s.line : s.line(this.p) }; const w = this.p.sim.phase === 'night' && !this.p.sim.won && WAIT[this.p.sim.attack]; return w ? { title: w[0], line: w[1] } : null; }
  /** The steps of today, and how many are behind us. */
  get today() { const d = this.p.sim.attack, l = STEPS.filter((s) => s.day === d && !s.night); return { day: d, all: l.length, done: l.filter((s) => STEPS.indexOf(s) < this.i).length }; }
  /** Time runs slowly while the storm is explained. */
  get slow() { const s = this.step; return s?.night && s.id.startsWith('storm') && this.age < 16 ? 0.25 : 1; }
  next(quiet = false) { this.p.sim.lesson++; this.age = 0; if (this.p.tool) this.p.take(null); // hands free for the next thing
    if (!quiet) { this.joy = 0; this.p.audio.ui('lovely', 0.5); } this.p.poke(); }

  tick(dt: number) {
    const p = this.p, { sim } = p; if (sim.won) { sim.held = false; return; }
    for (let s = STEPS[this.i]; s && s.day * 2 + (s.night ? 1 : 0) < this.now; s = STEPS[this.i]) this.next(true);
    this.joy += dt; const s = this.step; sim.held = sim.phase === 'day' && !this.over;
    if (sim.held) { const t = this.today, want = sim.dayLen * (1 - 0.86 * (t.done / Math.max(1, t.all - 1))); sim.clock = Math.max(12, Math.min(sim.clock, want)); }
    if (!s) return;
    if (this.on !== this.i) { if (s.idle?.(p)) { this.next(true); return; } this.on = this.i; this.age = 0; this.cast = false; if (!/^(card|tab):/.test(s.press?.(p, this) ?? '')) p.openTab(''); s.enter?.(p); }
    this.age += dt;
    if (s.id === 'look') { const w = p.stage.rig.want, q = this.start; if (Math.hypot(w.x - q.x, w.z - q.z) > 9) this.ticks[0] = true; if (Math.abs(Math.log(w.dist / q.dist)) > 0.16) this.ticks[1] = true; if (Math.abs(w.yaw - q.yaw) > 0.3) this.ticks[2] = true; }
    const need = s.need?.(p); if (need) for (const [k, v] of Object.entries(need)) sim.res[k as 'wood'] = Math.max(sim.res[k as 'wood'], v);
    if (this.age > 0.5 && s.done(p, this)) this.next();
  }
}
