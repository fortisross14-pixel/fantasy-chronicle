import * as THREE from 'three';
import { CastleArt, type Mark, type Spec, type Thing } from '../castle/art';
import type { Style } from '../castle/mason';
import { partHit, TOP, type Shape } from '../castle/parts';
import { featureSpec, gateSpec, keepSpec, partSpec, postSpec, towerSpec, under, wallSpec, type FeatureKind } from '../castle/plan';
import type { TowerKind } from '../castle/towers';
import { Crowd, type Draw, type Library } from '../units/crowd';
import { F } from '../world/fx';
import { HALF, LENS } from '../world/land';
import { clamp, lerp } from '../world/noise';
import { U } from '../world/shared';
import type { Stage } from '../world/stage';
import { TOWERS, type FoeDef } from './data';
import { Bolts, Missiles, RouteLines } from './draw';
import { Folk } from './folk';
import { cellAt, cellX, cellZ } from './nav';
import type { Sim } from './sim';
import { Sparks } from './spark';
import type { Ev, Route, Struct, Unit } from './types';

interface Pose { px: number; py: number; pz: number; pyaw: number; x: number; y: number; z: number; yaw: number; clip: string; t: number; prev: string; prevT: number; mix: number; cyc: number; late: boolean; vy: number; seen: boolean }
interface Fall { t: Thing; f: number }
const BIG = new Set(['keg', 'star', 'stone', 'boulder', 'acid']);
const mod = (a: number, b: number) => { let d = (b - a) % 6.28318; if (d > Math.PI) d -= 6.28318; if (d < -Math.PI) d += 6.28318; return d; };
const LEN: Record<string, number> = { shoot: 1.25 };

/** What the player holds in hand while building. */
export type Ghost = { t: 'wall'; level: number } | { t: 'gate' } | { t: 'tower'; kind: TowerKind } | { t: 'build'; kind: FeatureKind; ry: number; look: number };
export interface GhostInfo { why: string | null; ok: boolean; x: number; z: number; sx: number; sz: number }

/** Binds the rules to the picture: every stone, person, arrow and flame on screen comes through here. */
export class View {
  readonly art: CastleArt;
  readonly crowd: Crowd;
  readonly sparks: Sparks;
  private missiles = new Missiles();
  private bolts = new Bolts();
  readonly routes: RouteLines;
  private folk: Folk;
  readonly things = new Map<number, Thing>();
  private posts = new Map<number, { t: Thing; level: number }>();
  private nodes: { x: number; z: number; t: Thing }[] = [];
  private poses = new Map<number, Pose>();
  private falls: Fall[] = [];
  private arms = new Map<number, number>();
  private aims = new Map<number, number>();
  private gates = new Map<number, number>();
  private ghostKey = ''; private ghosts: Thing[] = [];
  /** what was just placed: it drops, strikes the ground and gives way to the real thing */
  private landing: { l: Thing[]; t: number; wood: boolean; k: number }[] = []; private quiet = false; private no = 0;
  private lens = new Uint8Array(150 * 150); private lensTex: THREE.DataTexture;
  lensOn = 0; private lensNow = 0;
  chosen = 0; weak = 0; squads = new Set<number>();
  hour = 8; private wantHour = 8; hold: number | null = null;
  slowmo = 0;
  sound: (what: string, x: number, z: number, k?: number) => void = () => {};
  private meteor: { x: number; z: number; t: number }[] = [];
  private party = 0; private partyN = 0;
  private repaint = 0; private postsDirty = false;
  private stormT = 4;
  private roads: [number, number][][] = [];
  private t = 0; private tick = 0;

  constructor(readonly stage: Stage, readonly sim: Sim, lib: Library, style: Style) {
    this.art = new CastleArt(stage, style); this.crowd = new Crowd(stage, lib); this.sparks = new Sparks(stage, this.art); this.routes = new RouteLines(stage.land); this.folk = new Folk(sim, this.crowd);
    this.crowd.team.value.set(style.cloth);
    stage.scene.add(this.missiles.group, this.bolts.mesh, this.routes.group);
    this.lensTex = new THREE.DataTexture(this.lens, 150, 150, THREE.RedFormat); this.lensTex.magFilter = this.lensTex.minFilter = THREE.LinearFilter; this.lensTex.needsUpdate = true; LENS.uLens.value = this.lensTex;
    this.findRoads(); this.placeNodes();
    for (const s of sim.structs.values()) this.raise(s);
    sim.events.length = 0; this.syncPosts(); this.paint(); stage.forest.touch();
    this.hour = this.wantHour = this.hourNow(); stage.setHour(this.hour, true);
  }

  // ------------------------------------------------------------ the castle
  private spec(s: Struct): Spec {
    const l = this.stage.land;
    if (s.type === 'keep') return keepSpec(l, s.level, s.x, s.z, s.ry, s.parts);
    if (s.type === 'wall') { const [ax, az, bx, bz] = this.sim.ends(s); return wallSpec(l, ax, az, bx, bz, s.level, s.id); }
    if (s.type === 'gate') return gateSpec(l, s.x, s.z, s.ry, s.level);
    if (s.type === 'tower') return towerSpec(l, s.kind as TowerKind, s.level, s.x, s.z, s.ry);
    return featureSpec(l, s.kind as FeatureKind, s.level, s.x, s.z, s.ry, s.look);
  }
  /** The halls, towers and crown of the keep, each a thing of its own. */
  readonly parts = new Map<number, Thing>();
  /** the part of the chosen keep that is looked at, or null for all of it */
  part: number | null = null;
  private partGhost: { key: string; t: Thing | null; id: number } = { key: '', t: null, id: -1 };
  private layPart(id: number) {
    const old = this.parts.get(id); if (old) { this.art.remove(old); this.parts.delete(id); }
    const k = this.sim.keep, p = this.sim.partOf(id); if (!p) return; const t = this.art.add(partSpec(this.stage.land, k.level, p, k.x, k.z, k.ry)); this.parts.set(id, t);
    this.art.set(t, { built: k.ruin ? 0.24 : Math.max(0.02, p.built), damage: k.ruin ? 1 : 0, ruin: k.ruin });
  }
  /** Shows a part before it is paid for; `id` is the one it would take the place of. */
  tryPart(p: Shape | null, id = -1, good = true) {
    const g = this.partGhost, key = p ? `${id} ${p.kind} ${p.x} ${p.z} ${p.ry} ${p.w} ${p.d} ${p.floors}` : ''; if (key !== g.key) {
      const old = g.t, was = this.parts.get(g.id), k = this.sim.keep; g.t = null; g.key = key; if (was) was.group.visible = true; g.id = id;
      if (p) { g.t = this.art.add({ ...partSpec(this.stage.land, k.level, p, k.x, k.z, k.ry), key: undefined }); g.t.flames = []; g.t.smokes = []; const now = this.parts.get(id); if (now) now.group.visible = false; } else g.id = -1; if (old) this.art.remove(old);
    } if (g.t) this.art.set(g.t, { mark: good ? 2 : 3 });
  }
  private raise(s: Struct) {
    if (s.type === 'keep') { for (const i of new Set([...this.parts.keys(), ...this.sim.parts.map((p) => p.id)])) this.layPart(i); }
    this.lower(s.id, false); const t = this.art.add(this.spec(s)); this.things.set(s.id, t);
    this.art.set(t, { built: s.ruin ? 0.24 : s.built, damage: s.ruin ? 1 : 0, ruin: s.ruin });
    if (s.kind === 'quarry' || s.kind === 'mine') for (const n of this.nodes) if (Math.hypot(n.x - s.x, n.z - s.z) < 3) n.t.group.visible = false;
  }
  private lower(id: number, dust: boolean) { const t = this.things.get(id); if (!t) return; if (dust) this.art.dust(t.spec.x, t.spec.y + 0.5, t.spec.z, Math.max(3, t.spec.w * 0.7), 10); this.art.remove(t); this.things.delete(id); this.falls = this.falls.filter((f) => f.t !== t); }
  /** Change of stone, tiles or colours: everything is laid again. */
  restyle(style: Style) { this.art.setStyle(style); this.crowd.team.value.set(style.cloth); for (const s of this.sim.structs.values()) this.raise(s); for (const p of this.posts.values()) this.art.remove(p.t); this.posts.clear(); this.syncPosts(); }
  private syncPosts() {
    const sim = this.sim, seen = new Set<number>();
    for (const p of sim.posts.values()) {
      const ws = sim.wallsAt(p.id).filter((w) => !w.ruin), gate = ws.some((w) => w.type === 'gate'), tw = sim.towerAt(p.id);
      if (!ws.length || gate || (tw && !tw.ruin)) continue;
      const level = Math.max(...ws.map((w) => w.level)); seen.add(p.id); const old = this.posts.get(p.id);
      if (old && old.level === level) continue; if (old) this.art.remove(old.t);
      this.posts.set(p.id, { t: this.art.add(postSpec(this.stage.land, p.x, p.z, level)), level });
    }
    for (const [id, p] of this.posts) if (!seen.has(id)) { this.art.remove(p.t); this.posts.delete(id); }
  }
  private placeNodes() {
    const { land } = this.stage;
    for (const n of land.nodes) {
      const u = under(land, n.x, n.z, 4), gold = n.kind === 'gold';
      const t = this.art.add({ key: `node:${n.kind}:${Math.round(n.x) % 3}`, x: n.x, y: u.mid - 0.4, z: n.z, ry: n.x, w: 8, d: 8, seed: 3 + (Math.round(Math.abs(n.x)) % 3), lay: (m) => {
        for (let i = 0; i < 6; i++) { const a = i * 1.05 + m.rnd(), r = i ? 1.6 + m.rnd() * 2 : 0, h = i ? 1 + m.rnd() * 1.6 : 2.8; m.crag(Math.cos(a) * r, -1.6, Math.sin(a) * r, 0.8 + m.rnd() * 0.7, h + 1.6, { tint: gold ? '#efdcba' : '#ffffff' }); }
        if (gold) for (let i = 0; i < 5; i++) { const a = i * 1.26 + m.rnd() * .6, r = 1.7 + m.rnd() * 1.1; m.crystal(Math.cos(a) * r, 0.1, Math.sin(a) * r, 0.2 + m.rnd() * 0.12, 1.5 + m.rnd() * 0.9, '#ffbe4d', 2 + i * 0.04); }
        if (gold) for (let i = 0; i < 9; i++) { const a = m.rnd() * 6.28, r = 0.8 + m.rnd() * 2.2; m.lathe(Math.cos(a) * r, Math.sin(a) * r, [[0, 0.2 + m.rnd()], [0.22, 0.8 + m.rnd() * 0.4], [0, 1.7 + m.rnd() * 0.6]], 5, 'gilt', { flat: true }); }
      } });
      this.nodes.push({ x: n.x, z: n.z, t });
    }
  }
  /** The old roads that lead here; armies use them too. */
  private findRoads() {
    const { land, nav } = this.sim, k = this.sim.keep, sin = Math.sin(k.ry), cos = Math.cos(k.ry), occ = nav.occ.slice(); nav.occ.fill(0);
    const f = nav.flow([cellAt(k.x + sin * 12, k.z + cos * 12)], () => 0); nav.occ.set(occ);
    for (const g of land.map.gates) { let c = nav.open(g.x, g.z, 16), p: [number, number][] = []; for (let i = 0; i < 300 && c >= 0; i++) { p.push([cellX(c), cellZ(c)]); const n = f.next[c]; if (n < 0 || n === c) break; c = n; } for (let q = 0; q < 6; q++) p = p.map((a, i) => (i && i < p.length - 1 ? [(p[i - 1][0] + a[0] * 2 + p[i + 1][0]) / 4, (p[i - 1][1] + a[1] * 2 + p[i + 1][1]) / 4] : a)); this.roads.push(p); }
  }
  /** Roads, yards and trodden ground. */
  private paint() {
    const s = this.stage.surface, sim = this.sim, k = sim.keep, land = this.stage.land, old = new Uint8Array(s.data.length / 4); for (let i = 0; i < old.length; i++) old[i] = s.data[i * 4 + 3];
    s.clear(); for (let i = 0; i < old.length; i++) s.data[i * 4 + 3] = old[i] * 0.8;
    const R = Math.max(...sim.size(k)) / 2 + 3.5 + k.level * 2.4; s.dab(1, k.x, k.z, R, 1, 0.3); s.dab(2, k.x, k.z, R + 3, 1, 0.3); s.dab(0, k.x, k.z, R + 6, 0.8, 0.6);
    for (const [i, r] of this.roads.entries()) for (let j = 1; j < r.length; j++) { const d = Math.hypot(r[j][0] - k.x, r[j][1] - k.z), w = i ? 1.7 : 2.2; if (land.y(r[j][0], r[j][1]) < 0.3) continue; s.line(0, ...r[j - 1], ...r[j], w, i ? 0.7 : 0.85, 0.7); s.line(2, ...r[j - 1], ...r[j], w + 0.5, 1, 0.5); if (d < R + 6 + k.level * 5) s.line(1, ...r[j - 1], ...r[j], 2, clamp((R + 6 + k.level * 5 - d) / 8), 0.4); }
    for (const q of sim.structs.values()) this.mark(q);
  }
  private mark(q: Struct) {
    const s = this.stage.surface, sim = this.sim, k = sim.keep;
    if (q.type === 'wall' || q.type === 'gate') { const [ax, az, bx, bz] = sim.ends(q); s.line(2, ax, az, bx, bz, 2.8, 1, 0.4); s.line(0, ax, az, bx, bz, 2.9, 0.65, 0.8); if (q.type === 'gate') { const a = q.ry; s.line(1, q.x + Math.sin(a) * 6, q.z + Math.cos(a) * 6, q.x - Math.sin(a) * 7, q.z - Math.cos(a) * 7, 2.4, 0.9, 0.4); } return; }
    if (q.type === 'keep') return; const [w, d] = sim.size(q); if (q.kind === 'garden' || q.kind === 'hedge' || q.kind === 'topiary') { s.rect(2, q.x, q.z, w, d, q.ry, 1, 0.6); return; }
    s.rect(2, q.x, q.z, w, d, q.ry, 1, 1.4); if (['fountain', 'statue', 'column', 'chapel', 'arcanum', 'market'].includes(q.kind)) s.rect(1, q.x, q.z, w + 1, d + 1, q.ry, 0.9, 2.2); else s.rect(0, q.x, q.z, w, d, q.ry, q.kind === 'farm' ? 0.5 : 0.9, 2.4);
    // a path from its door to the yard
    if (q.type === 'build' && !['lantern', 'banner', 'arch', 'well'].includes(q.kind)) { const x = q.x + Math.sin(q.ry) * (d / 2 + 1), z = q.z + Math.cos(q.ry) * (d / 2 + 1), L = Math.hypot(k.x - x, k.z - z), r = 15, ex = k.x + ((x - k.x) / L) * r, ez = k.z + ((z - k.z) / L) * r; if (L > r && L < 60 && sim.clear(x, z, ex, ez)) { const mx = (x + ex) / 2 + Math.sin(q.id) * 3, mz = (z + ez) / 2 + Math.cos(q.id) * 3; for (const c of [0, 2] as const) { s.line(c, x, z, mx, mz, 1.1, 0.75, 0.8); s.line(c, mx, mz, ex, ez, 1.1, 0.75, 0.8); } } }
  }

  guests(who: string[]) { this.folk.visit(this.roads[0], who); }
  goodbye() { this.folk.leave(); }

  // ------------------------------------------------------------ the thing in hand
  /** Shows what would be built here, green or red, and says why not. */
  ghost(g: Ghost | null, x = 0, z = 0, from: { x: number; z: number } | null = null): GhostInfo | null {
    const sim = this.sim, land = this.stage.land, ring = LENS.uRings.value[0]; ring.z = 0; LENS.uRings.value[1].z = 0;
    let specs: Spec[] = [], why: string | null = null, info: GhostInfo | null = null, key = '';
    if (g?.t === 'wall') {
      const p = sim.snap(x, z);
      if (from) {
        const L = Math.hypot(p.x - from.x, p.z - from.z); why = sim.whyNotWall(from.x, from.z, p.x, p.z, g.level); key = `w${g.level}:${from.x}:${from.z}:${p.x}:${p.z}`;
        if (L > 2 && L < 62) { const n = Math.max(1, Math.ceil(L / 14)), f = (i: number): [number, number] => [from.x + ((p.x - from.x) * i) / n, from.z + ((p.z - from.z) * i) / n]; if (this.ghostKey !== key) for (let i = 0; i < n; i++) { const [ax, az] = f(i), [bx, bz] = f(i + 1), out = -(bz - az) * (ax + bx) + (bx - ax) * (az + bz) >= 0; specs.push(out ? wallSpec(land, ax, az, bx, bz, g.level, 3) : wallSpec(land, bx, bz, ax, az, g.level, 3)); } }
        if (this.ghostKey !== key) specs.push(postSpec(land, from.x, from.z, g.level), postSpec(land, p.x, p.z, g.level));
      } else { key = `p${g.level}:${p.x}:${p.z}`; if (this.ghostKey !== key) specs.push(postSpec(land, p.x, p.z, g.level)); if (!land.buildable(p.x, p.z)) why = land.y(p.x, p.z) < 0.6 ? 'Cannot build in water' : Math.hypot(p.x, p.z) > 111 ? 'Too far from the keep' : 'Too steep here'; }
      info = { why, ok: !why, x: p.x, z: p.z, sx: p.x, sz: p.z };
    } else if (g?.t === 'gate') {
      const q = sim.gateSpot(x, z); if (q) { why = q.why; key = `g${q.level}:${q.x}:${q.z}`; specs = [gateSpec(land, q.x, q.z, q.ry, q.level)]; info = { why, ok: !why, x: q.x, z: q.z, sx: q.x, sz: q.z }; } else { why = 'Point at a wall'; key = `gf${Math.round(x)}:${Math.round(z)}`; specs = [gateSpec(land, x, z, Math.atan2(x, z), 1)]; info = { why, ok: false, x, z, sx: x, sz: z }; }
    } else if (g?.t === 'tower') {
      const q = sim.towerSpot(x, z), l = TOWERS[g.kind].levels[0]; why = sim.whyNotTower(g.kind, q.x, q.z, q.post, q.wall); key = `t${g.kind}:${q.x}:${q.z}`; specs = [towerSpec(land, g.kind, 1, q.x, q.z, q.ry)];
      ring.set(q.x, q.z, l.range * (1 + clamp((land.y(q.x, q.z) - 6) * 0.014, -0.1, 0.28)), why ? 2 : 1); if (l.min) LENS.uRings.value[1].set(q.x, q.z, l.min, 2); info = { why, ok: !why, x: q.x, z: q.z, sx: q.x, sz: q.z };
    } else if (g?.t === 'build') {
      const q = sim.buildSpot(g.kind, x, z); why = sim.whyNotBuild(g.kind, q.x, q.z, g.ry); key = `b${g.kind}:${g.look}:${g.ry.toFixed(2)}:${q.x}:${q.z}`; specs = [featureSpec(land, g.kind, 1, q.x, q.z, g.ry, g.look)]; info = { why, ok: !why, x: q.x, z: q.z, sx: q.x, sz: q.z };
      if (g.kind === 'lumber') ring.set(q.x, q.z, 24, 3); if (g.kind === 'chapel') ring.set(q.x, q.z, 45, 3);
    }
    if (key !== this.ghostKey) { for (const t of this.ghosts) this.art.remove(t); this.ghosts = specs.map((s) => this.art.add(s)); this.ghostKey = key; for (const t of this.ghosts) { t.flames = []; t.smokes = []; } }
    for (const t of this.ghosts) this.art.set(t, { mark: why ? 3 : 2 });
    return info;
  }
  /** The thing in hand is let go: it lands with its own weight. */
  land(wood: boolean, k: number) { if (!this.ghosts.length) return; const l = this.ghosts, c = l[Math.floor(l.length / 2)].spec; for (const t of l) this.art.set(t, { mark: 0 }); this.landing.push({ l, t: 0, wood, k }); this.ghosts = []; this.ghostKey = ''; this.quiet = true; this.sound(wood ? 'setwood' : 'setstone', c.x, c.z, k); }
  /** It cannot stand here: the thing in hand shakes its head. */
  refuse() { this.no = 0.3; }
  private hands(dt: number) {
    const c = Math.cos(this.stage.rig.yaw), s = Math.sin(this.stage.rig.yaw); this.no = Math.max(0, this.no - dt); const w = Math.sin(this.no * 62) * 0.9 * (this.no / 0.3);
    for (const t of this.ghosts) t.group.position.set(t.spec.x + c * w, t.spec.y + 0.35, t.spec.z - s * w);
    for (const q of this.landing) {
      const old = q.t; q.t += dt; const f = clamp(q.t / 0.09), e = clamp((q.t - 0.09) / 0.2), sq = 1 - 0.07 * Math.sin(e * Math.PI);
      for (const t of q.l) { t.group.position.y = t.spec.y + 1.5 * (1 - f * f); t.group.scale.y = (t.spec.scale ?? 1) * (this.sim.yard ? sq : 1 - 0.97 * e * e); }
      if (old < 0.09 && q.t >= 0.09) for (const t of q.l) {
        const { x, y, z, w: a, d, ry = 0 } = t.spec, wide = Math.max(a, d), n = Math.round(3 + wide * 0.5), cr = Math.cos(ry), sr = Math.sin(ry);
        // dust along its feet, not in a heap
        for (let i = 0; i < n; i++) { const p = i / n * 4, side = Math.floor(p), g = (p - side) * 2 - 1, u = (side % 2 ? (side === 1 ? 1 : -1) : g) * a / 2, v = (side % 2 ? g : side ? 1 : -1) * d / 2; this.art.dust(x + u * cr + v * sr, y + 0.2, z - u * sr + v * cr, 1.5, 1); }
        this.art.chips(x, y + 0.4, z, Math.round(3 + wide * 0.4), 3.5, q.wood ? [0.3, 0.2, 0.12] : undefined); if (t === q.l[0]) this.stage.rig.shake(0.2 + q.k * 0.1);
      }
      if (e >= 1) for (const t of q.l) this.art.remove(t);
    }
    this.landing = this.landing.filter((q) => q.t < 0.29);
  }
  /** Rings around the chosen thing: how far it reaches. */
  rings(list: { x: number; z: number; r: number; tone: number }[]) { for (let i = 0; i < 4; i++) { const q = list[i], v = LENS.uRings.value[i]; if (q) v.set(q.x, q.z, q.r, q.tone); else v.z = 0; } }
  /** Wash of colour: how well each piece of ground is watched. Red is where nobody looks. */
  survey(routes: Route[]) {
    const sim = this.sim, need = (routes[0]?.need ?? 800) / 15;
    for (let j = 0; j < 75; j++) for (let i = 0; i < 75; i++) { const x = (i + 0.5) * 4 - HALF, z = (j + 0.5) * 4 - HALF, v = Math.hypot(x, z) > 130 ? 0 : clamp(sim.watch(x, z) / need) * 255; for (const o of [0, 1, 150, 151]) this.lens[j * 300 + i * 2 + o] = v; }
    this.lensTex.needsUpdate = true; this.routes.set(routes);
  }

  // ------------------------------------------------------------ what happened
  handle(list: Ev[]) {
    const { sim, sparks, art, stage } = this, rig = stage.rig;
    for (const e of list) switch (e.k) {
      case 'add': if (!sim.structs.has(e.s.id)) break; this.raise(e.s); this.mark(e.s); this.postsDirty = true; if (e.s.built < 0.2 && !this.quiet) this.sound('place', e.s.x, e.s.z); break;
      case 'change': if (!sim.structs.has(e.s.id)) break; this.raise(e.s); this.postsDirty = true; this.sound('place', e.s.x, e.s.z); break;
      case 'gone': this.lower(e.s.id, !e.s.ruin && e.s.built >= 1); this.postsDirty = true; this.repaint = 0.4; if (e.s.kind === 'quarry' || e.s.kind === 'mine') for (const n of this.nodes) if (Math.hypot(n.x - e.s.x, n.z - e.s.z) < 3) n.t.group.visible = true; break;
      case 'posts': this.postsDirty = true; break;
      case 'part': {
        const k = sim.keep, p = sim.partOf(e.id), old = this.parts.get(e.id);
        if (e.done && old) { art.dust(old.spec.x, old.spec.y + 1, old.spec.z, 6, 10); sparks.motes(old.spec.x, old.spec.y + old.height * 0.6, old.spec.z, 4, 34, [3.2, 2.2, 0.9]); sparks.ring(old.spec.x, stage.land.y(k.x, k.z), old.spec.z, 8, [1.6, 1.1, 0.4], 0.7); art.set(old, { hit: 0.6 }); this.sound('lovely', old.spec.x, old.spec.z, 1.4); break; }
        if (!p && old) { art.dust(old.spec.x, old.spec.y + 2, old.spec.z, 6, 16); art.chips(old.spec.x, old.spec.y + 5, old.spec.z, 20, 6); } this.raise(k); this.repaint = 0.3; if (p && old) art.dust(old.spec.x, old.spec.y + 1, old.spec.z, 6, 12); if (p) { this.sound('setstone', k.x, k.z, 1.6); rig.shake(0.3); } break;
      }
      case 'trees': stage.forest.touch(); break;
      case 'built': {
        const t = this.things.get(e.s.id); if (!t) break; const big = e.s.type === 'keep' ? 3 : e.s.type === 'tower' || e.s.type === 'gate' ? 1.6 : 1, beauty = ['garden', 'fountain', 'statue', 'column', 'chapel', 'arch', 'topiary', 'hedge'].includes(e.s.kind);
        art.dust(t.spec.x, t.spec.y + 0.3, t.spec.z, Math.max(3, t.spec.w * 0.8), Math.round(8 * big)); if (e.s.type !== 'wall') { sparks.motes(t.spec.x, t.spec.y + t.height * 0.4, t.spec.z, t.spec.w * 0.6, Math.round(16 * big), [3.2, 2.2, 0.9]); sparks.ring(t.spec.x, t.spec.y, t.spec.z, t.spec.w * 1.1, [1.6, 1.1, 0.4], 0.7); }
        art.set(t, { hit: 0.6 }); this.sound(e.s.type === 'keep' ? 'grand' : beauty ? 'lovely' : 'done', e.s.x, e.s.z, big); if (e.s.type === 'keep') { rig.shake(0.25); this.repaint = 0.1; } break;
      }
      case 'struck': { const t = this.things.get(e.s.id); if (t) art.set(t, { hit: clamp(0.25 + e.big * 6, 0, 1) }); const y = stage.land.floor(e.x, e.z) + 1.4; art.chips(e.x, y, e.z, clamp(2 + e.big * 60, 2, 14), 4, e.s.type === 'wall' && e.s.level === 1 ? [0.3, 0.2, 0.12] : undefined); if (e.big > 0.03) art.dust(e.x, y, e.z, 1.6, 3); break; }
      case 'fall': this.collapse(e.s); break;
      case 'shoot': this.sound(e.what, e.x, e.z); if (e.id && (e.what === 'stone' || e.what === 'bolt')) this.arms.set(e.id, 0); if (e.what === 'spark') { sparks.flare(e.x, e.y + 2, e.z, 16, [0.9, 1.6, 4], 0.3); stage.fx.emit({ x: e.x, y: e.y + 1.5, z: e.z, life: 0.25, s0: 0.8, s1: 2.6, c: [1.2, 2, 5], frame: F.glow, add: 1 }); } break;
      case 'hit': this.hit(e); break;
      case 'bolt': this.bolts.add(e.pts, 0.3, 0.3); for (const p of e.pts.slice(1)) { sparks.sparks(p[0], p[1], p[2], 6, [2.4, 4, 8], 5); sparks.flare(p[0], p[1], p[2], 9, [0.8, 1.5, 4], 0.25); } break;
      case 'pulse': this.pulse(e); break;
      case 'flame': sparks.flameJet(e, e.blue ? 5 : e.w > 4.8 ? 4 : 11, e.w > 4.8 ? 0.04 : 0.36); break;
      case 'die': this.die(e.u); break;
      case 'horn': { const g = sim.land.map.gates[e.front]; this.sound('horn', g.x, g.z); break; }
      case 'boss': this.sound('roar', e.u.x, e.u.z, 2); break;
      case 'bossdown': { const u = e.u; rig.shake(0.9); this.slowmo = 1.6; for (let i = 0; i < 4; i++) sparks.ring(u.x, u.y, u.z, 9 + i * 7, [3, 2, 0.9], 0.9 + i * 0.3); sparks.flare(u.x, u.y + 4, u.z, 60, [5, 3.6, 1.6], 1.8); sparks.motes(u.x, u.y, u.z, 7, 90, [4, 2.8, 1]); this.sound('bossdown', u.x, u.z, 2); break; }
      case 'power': if (e.what === 'meteor') { this.meteor.push({ x: e.x, z: e.z, t: 1.5 }); this.sound('meteor', e.x, e.z, 2); } else if (e.what === 'volley') { sparks.ring(e.x, stage.land.floor(e.x, e.z), e.z, e.r, [1.8, 1.4, 0.7], 1.2, 0.95); this.sound('volley', e.x, e.z, 2); } else if (e.what === 'masons') this.sound('masons', e.x, e.z, 1.5); break;
      case 'strike': { const top: [number, number, number] = [e.x + (Math.random() - 0.5) * 26, e.y + 74, e.z + (Math.random() - 0.5) * 26]; if (e.y < 40) { this.bolts.add([top, [e.x, e.y, e.z]], 0.9, 0.42, [0.8, 1.2, 3]); this.bolts.add([top, [e.x, e.y, e.z]], 0.5, 0.3, [0.7, 1, 2.6]); } sparks.thunder(e.x, e.y, e.z); art.dust(e.x, e.y + 0.4, e.z, 4, 7, true); rig.shake(0.35); this.sound('thunder', e.x, e.z, 2); break; }
      case 'coin': this.sound('coin', e.x, e.z); break;
      case 'phase': if (e.phase === 'dawn') { stage.surface.tex.needsUpdate = true; this.repaint = 2; } break;
      case 'won': this.party = 0.01; this.partyN = 26; break;
    }
    this.quiet = false;
  }
  private hit(e: Extract<Ev, { k: 'hit' }>) {
    const { sparks, art, stage } = this, land = stage.land, g = land.floor(e.x, e.z), wet = !!stage.water && g < 0 && land.map.liquid !== 'ice', big = e.big ?? 1;
    if (e.what === 'keg') { sparks.explode(e.x, e.y, e.z, big); stage.rig.shake(0.3); this.sound('boom', e.x, e.z, 1.4); }
    else if (e.what === 'star') { sparks.explode(e.x, e.y, e.z, big); sparks.explode(e.x, e.y + 1, e.z, big * 0.6); sparks.ring(e.x, e.y, e.z, big * 2.6, [5, 2.2, 0.7], 0.9); sparks.flare(e.x, e.y + 5, e.z, 80, [8, 3.6, 1.2], 1.3); U.uFlash.value = 0.3; stage.rig.shake(0.85); this.slowmo = Math.max(this.slowmo, 0.35); this.sound('boom', e.x, e.z, 3); }
    else if (e.what === 'stone' || e.what === 'boulder') { art.dust(e.x, e.y + 0.3, e.z, big * 0.9, 9); art.chips(e.x, e.y + 0.4, e.z, 16, 7); sparks.ring(e.x, e.y, e.z, big * 1.1, [0.5, 0.42, 0.32], 0.4); stage.surface.dab(0, e.x, e.z, 2.2, 0.9, 0.8); stage.rig.shake(0.12); this.sound('crash', e.x, e.z); }
    else if (e.what === 'acid') { sparks.burn(e.x, e.z, e.y, 3, 2, true); sparks.flare(e.x, e.y + 1, e.z, 12, [0.7, 2.4, 0.3], 0.6); this.sound('splash', e.x, e.z); }
    else if (e.what === 'hex') { sparks.sparks(e.x, e.y, e.z, 9, [1, 4.5, 0.8], 4); sparks.flare(e.x, e.y, e.z, 8, [0.5, 2.2, 0.4], 0.3); this.sound('hex', e.x, e.z); }
    else if (e.what === 'smash') { art.dust(e.x, e.y + 0.2, e.z, big, 7); art.chips(e.x, e.y + 0.6, e.z, 8, 6); if (big > 2) sparks.ring(e.x, e.y, e.z, big * 1.6, [0.9, 0.7, 0.45], 0.4); stage.rig.shake(big > 4 ? 0.45 : 0.18); this.sound('crash', e.x, e.z, big > 2 ? 1.4 : 0.8); }
    else if (e.what === 'blade') { if (Math.random() < 0.5) sparks.sparks(e.x, e.y, e.z, 3, [4, 3, 1.6], 3); this.sound('clash', e.x, e.z); }
    else if (e.what === 'chop') this.sound('chop', e.x, e.z);
    else if (e.what === 'bolt') { sparks.sparks(e.x, e.y, e.z, 5, [3, 2.4, 1.4], 4); art.dust(e.x, g + 0.3, e.z, 1, 2); this.sound('thud', e.x, e.z); }
    else if (e.what === 'arrow') this.sound('thud', e.x, e.z, 0.5);
    else if (wet) stage.fx.emit({ x: e.x, y: 0.2, z: e.z, vy: 1.4, g: 3, life: 0.6, s0: 0.2, s1: 0.8, c: [0.7, 0.8, 0.85], a: 0.5, frame: F.smoke });
    void BIG;
  }
  private pulse(e: Extract<Ev, { k: 'pulse' }>) {
    const { sparks, art, stage } = this;
    if (e.what === 'frost') { sparks.frostBurst(e.x, e.y, e.z, e.r); this.sound('frost', e.x, e.z); }
    else if (e.what === 'stomp') { sparks.ring(e.x, e.y, e.z, e.r * 1.2, [1.6, 1.1, 0.6], 0.6); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28; art.dust(e.x + Math.cos(a) * e.r * 0.5, e.y + 0.2, e.z + Math.sin(a) * e.r * 0.5, 2.6, 2); } art.chips(e.x, e.y + 0.3, e.z, 20, 8); stage.rig.shake(0.6); this.sound('boom', e.x, e.z, 1.6); }
    else if (e.what === 'roar') { for (let i = 0; i < 3; i++) stage.fx.emit({ x: e.x, y: e.y + 0.6, z: e.z, life: 0.9, delay: i * 0.18, s0: 1, s1: e.r, c: [1.6, 0.5, 0.25], a: 0.7, frame: F.ring, add: 1, flat: true }); stage.rig.shake(0.4); this.sound('roar', e.x, e.z, 1.6); }
    else if (e.what === 'heal') { sparks.ring(e.x, e.y, e.z, e.r, [0.4, 1.8, 0.6], 0.8); sparks.motes(e.x, e.y, e.z, e.r * 0.8, 22, [0.6, 3.2, 0.9]); this.sound('heal', e.x, e.z); }
    else if (e.what === 'raise') { sparks.burn(e.x, e.z, e.y, e.r * 0.7, 2, true); sparks.motes(e.x, e.y, e.z, e.r, 10, [0.6, 3.4, 0.8]); sparks.flare(e.x, e.y + 1, e.z, 10, [0.4, 2.2, 0.5], 0.9); this.sound('hex', e.x, e.z); }
    else { sparks.ring(e.x, e.y, e.z, e.r, [2.4, 1.8, 0.7], 1); sparks.motes(e.x, e.y, e.z, e.r, 46, [3.4, 2.4, 0.9]); }
  }
  private die(u: Unit) {
    const d = u.def as FoeDef; if (u.foe && (u.kind === 'wraith' || u.kind === 'skeleton' || u.kind === 'skeleton_archer')) this.sparks.motes(u.x, u.y + 0.8, u.z, 0.6, 7, [0.5, 1.8, 2.4]);
    if (d.boss) { this.sound('roar', u.x, u.z, 2); return; } if (d.size > 1.3) { this.art.dust(u.x, u.y, u.z, 2.4, 5); this.stage.rig.shake(0.15); }
    this.sound(u.foe ? (d.size > 1.3 ? 'bigdie' : 'die') : 'mandie', u.x, u.z);
  }
  /** Stone gives way: the top slides down in dust and a stump is left. */
  private collapse(s: Struct) {
    const t = this.things.get(s.id); if (!t) return; const big = s.type === 'keep' ? 4 : s.type === 'tower' ? 2 : 1;
    this.falls.push({ t, f: 0 }); if (s.type === 'keep') for (const q of this.parts.values()) this.falls.push({ t: q, f: -Math.random() * 0.6 }); this.postsDirty = true; const y = t.spec.y, w = Math.max(4, t.spec.w), wood = s.level === 1 && s.type !== 'keep';
    for (let i = 0; i < 5 * big; i++) this.art.dust(t.spec.x + (Math.random() - 0.5) * w, y + Math.random() * t.height * 0.7, t.spec.z + (Math.random() - 0.5) * Math.min(w, t.spec.d + 2), 3 + big, 5); this.art.chips(t.spec.x, y + t.height * 0.4, t.spec.z, 26 * big, 7 + big * 2, wood ? [0.3, 0.2, 0.12] : undefined);
    if (s.type === 'keep') for (let i = 0; i < 6; i++) this.sparks.explode(t.spec.x + (Math.random() - 0.5) * 16, y + Math.random() * 12, t.spec.z + (Math.random() - 0.5) * 16, 6);
    this.stage.rig.shake(0.3 + big * 0.18); this.slowmo = Math.max(this.slowmo, big > 1 ? 0.5 : 0.18); this.sound('collapse', s.x, s.z, big);
  }

  // ------------------------------------------------------------ each frame
  /** Remember where everyone stood before the next step of the rules. */
  before() { for (const l of [this.sim.foes, this.sim.men]) for (const u of l) { const p = this.poses.get(u.id); if (p) { p.px = p.x; p.py = p.y; p.pz = p.z; p.pyaw = p.yaw; } } }
  after() { for (const l of [this.sim.foes, this.sim.men]) for (const u of l) { let p = this.poses.get(u.id); if (!p) { p = { px: u.x, py: u.y, pz: u.z, pyaw: u.yaw, x: u.x, y: u.y, z: u.z, yaw: u.yaw, clip: '', t: 0, prev: '', prevT: 0, mix: 0, cyc: Math.random(), late: u.freeze > 0, vy: 0, seen: true }; this.poses.set(u.id, p); } if (u.freeze <= 0) p.late = false; p.x = u.x; p.z = u.z; p.yaw = u.yaw; if (!u.dead) p.y = u.y; } }
  private hourNow(): number {
    const s = this.sim;
    if (this.hold !== null) return this.hold;
    if (s.phase === 'day') return s.free ? 16.6 : lerp(18.4, 7.4, clamp(s.clock / s.dayLen));
    if (s.phase === 'dusk') return lerp(18.4, 19.7, clamp(s.since / 5));
    if (s.phase === 'night') return 19.7 + 7.6 * (1 - Math.exp(-s.since / 80));
    return lerp(28.5, 31.4, clamp(s.since / 6));
  }
  private who(u: Unit): string { return u.foe ? (u.def as FoeDef).model ?? u.kind : u.kind; }
  private one(u: Unit, p: Pose, dt: number, a: number) {
    const d = u.def as FoeDef, kind = this.who(u), info = this.crowd.lib.units[kind]; if (!info) return;
    const clips = this.crowd.lib.rigs[info.rig].clips, scale = d.scale ?? 1, x = lerp(p.px, p.x, a), z = lerp(p.pz, p.z, a), yaw = p.pyaw + mod(p.pyaw, p.yaw) * a; let y = lerp(p.py, p.y, a);
    const mounted = !!d.mount, sp = Math.hypot(p.x - p.px, p.z - p.pz) * 30, moving = sp > 0.35 && !u.dead, late = u.dead && u.t < 0;
    let want = 'idle', t = this.t + u.seed * 3;
    const has = (...c: string[]) => c.find((q) => clips[q]) ?? 'idle';
    if (u.dead && !late) { want = has('die'); t = u.t; }
    else if (mounted) { want = u.act === 'attack' ? 'ridehit' : u.act === 'cheer' ? 'ride' : 'ride'; t = u.act === 'attack' ? u.t : p.cyc * 0.62; }
    else if (u.act === 'attack') { want = u.kind === 'ram' ? 'ram' : info.rig === 'dragon' ? 'breath' : has(d.clip); t = info.rig === 'dragon' ? t : (u.t / (d.every > 2 ? 1.6 : LEN[d.clip] ?? 0.95)) * clips[want].dur; }
    else if (u.act === 'roar') { want = has('roar', 'cheer'); t = u.t; } else if (u.act === 'stomp') { want = has('stomp', 'smash'); t = u.t; }
    else if (u.act === 'cast') { want = info.rig === 'dragon' ? 'roar' : has('cast', 'roar'); t = info.rig === 'dragon' ? 0.6 + u.t * 1.4 : u.t; } else if (u.act === 'cheer') { want = has('cheer', 'roar'); t = u.t; }
    else if (info.fly || (d.way === 'fly' && u.fly > 1)) { want = has('fly'); t = t * (info.rig === 'dragon' ? 0.9 : 1.1); }
    else if (d.way === 'ghost' && info.rig === 'human') want = has('float'); else if (moving) want = sp > (info.height * scale) * 1.5 ? has('run', 'walk') : has('walk');
    // feet keep pace with the ground
    const H = info.height * scale, stride = info.rig === 'human' || info.rig === 'golem' ? H * (want === 'run' ? 1.75 : 1.16) : info.rig === 'engine' ? 3.46 : info.rig === 'behemoth' ? 6.4 * scale : info.rig === 'spider' ? 2.4 : info.rig === 'hydra' ? 5 : H * (want === 'run' ? 2.6 : 1.1);
    const mountStride = mounted ? this.crowd.lib.units[d.mount!].height * scale * (d.mount === 'wolf' ? (sp > 3 ? 3.6 : 1.6) : sp > 4 ? 2.1 : 0.85) : stride; p.cyc += (sp * dt) / Math.max(0.6, mountStride); if (want === 'walk' || want === 'run') t = p.cyc * clips[want].dur;
    if (want !== p.clip) { if (p.clip) { p.prev = p.clip; p.prevT = p.t; p.mix = 1; } p.clip = want; } p.t = t; p.mix = Math.max(0, p.mix - dt / (want === 'die' ? 0.1 : 0.18));
    if (u.dead && !late && (info.fly || d.way === 'fly')) { const g = Math.max(this.stage.land.floor(x, z), 0); if (p.y > g) { p.vy += 16 * dt; p.y = Math.max(g, p.y - p.vy * dt); p.py = p.y; y = p.y; if (p.y === g && p.vy > 6) { this.art.dust(x, g, z, d.boss ? 9 : 2, d.boss ? 30 : 5); if (d.boss) { this.stage.rig.shake(0.8); this.sound('boom', x, z, 2); } p.vy = 0; } } }
    const slow = d.boss ? 3.6 : 2.6, q: Draw = { x, y, z, yaw, clip: want, t, prev: p.mix > 0 ? p.prev : undefined, prevT: p.prevT, mix: p.mix, scale, pitch: u.pitch || undefined, flash: u.flash, fade: u.dead && u.t > slow ? clamp((u.t - slow) / 2.2, 0.01, 1) : 0, seed: u.seed, state: u.freeze > 0 && !p.late ? 1 : u.burn > 0 && !u.dead ? 2 : u.squad && this.squads.has(u.squad.id) ? 3 : 0 };
    if (mounted) {
      const m = d.mount!, mi = this.crowd.lib.units[m], mc = this.crowd.lib.rigs[mi.rig].clips, mw = u.dead && !late ? 'die' : sp > (m === 'wolf' ? 3 : 4) ? 'run' : sp > 0.4 ? 'walk' : 'idle', wolf = m === 'wolf', mt = mw === 'die' ? u.t : mw === 'idle' ? t : p.cyc * mc[mw].dur;
      const seat = (wolf ? 1.3 : mi.height * 0.62) * scale, bob = mw === 'run' ? Math.sin(p.cyc * 6.28) * 0.06 * seat : 0; this.crowd.draw(m, { ...q, clip: mw, t: mt, prev: undefined, mix: 0 });
      q.y = y + seat - info.height * scale * 0.31 + bob; q.x -= Math.sin(yaw) * (wolf ? 0.1 : 0.12) * scale; q.z -= Math.cos(yaw) * (wolf ? 0.1 : 0.12) * scale; if (u.dead && !late) { q.y = y + (q.y - y) * Math.max(0, 1 - u.t * 2.2); q.x += Math.cos(yaw) * Math.min(1, u.t * 2) * scale; }
    }
    if (u.up && !u.foe) q.y += 0.02;
    this.crowd.draw(kind, q);
    if (u.foe && !u.dead) {
      const h = info.height * scale + (mounted ? this.crowd.lib.units[d.mount!].height * 0.5 * scale : 0), f = this.fwd.set(Math.sin(yaw), 0, Math.cos(yaw));
      if (u.guard === 'shields') this.missiles.put('shield', this.at.set(x + f.x * (u.def.size * 0.8 + 0.3), y + h * 0.5, z + f.z * (u.def.size * 0.8 + 0.3)), f, 0.6 + h * 0.3); else if (u.guard === 'loose') this.missiles.put('pennant', this.at.set(x, y + h + 0.7, z), f, 1.2 + h * 0.12); else if (u.guard === 'hexed') this.missiles.put('iron', this.at.set(x, y + h + 0.6, z), f, 1.2 + h * 0.15);
      if ((u.lit ?? 0) > this.sim.time) { this.stage.lights.add(x, y + h + 1, z, 6, 1.3, 0.5, 0.14); this.missiles.put('fire', this.at.set(x, y + h + 1 + Math.sin(this.t * 9) * 0.15, z), f, 0.6); }
    }
    this.trim(u, d, q, info.height * scale, dt);
  }
  /** Torches, magic and breath that people carry with them. */
  private trim(u: Unit, d: FoeDef, q: Draw, H: number, dt: number) {
    if (u.dead) return; const fx = this.stage.fx, L = this.stage.lights, night = U.uNight.value, r = Math.random, near = this.stage.rig.cam.position.distanceTo(new THREE.Vector3(q.x, q.y, q.z)) < 150;
    if (u.foe && night > 0.3 && !d.boss && u.id % 4 === 0 && ['goblin', 'orc', 'orc_brute', 'dark_knight', 'ram', 'catapult'].includes(u.kind)) {
      const x = q.x + Math.cos(q.yaw) * H * 0.3, z = q.z - Math.sin(q.yaw) * H * 0.3, y = q.y + H * (u.kind === 'ram' || u.kind === 'catapult' ? 3.1 : 1.12), k = 0.85 + 0.15 * Math.sin(this.t * 13 + u.seed * 9); L.add(x, y, z, 8.5, 1.9 * k, 0.85 * k, 0.25 * k);
      this.missiles.put('torch', new THREE.Vector3(x, y - 0.35, z), new THREE.Vector3(0.08, 1, 0.05).normalize()); if (near && r() < dt * 13) fx.emit({ x, y, z, vx: -u.vx * 0.2, vy: 1.4, vz: -u.vz * 0.2, life: 0.42, s0: 0.34, s1: 0.1, c: [2.8, 1.3, 0.4], c1: [1.6, 0.35, 0.05], frame: F.flame + Math.floor(r() * 4), add: 1 });
    }
    if (u.kind === 'shaman') L.add(q.x, q.y + 2, q.z, 7, 0.25, 1.1, 0.35); if (u.kind === 'wraith') { L.add(q.x, q.y + 1.2, q.z, 6, 0.2, 0.6, 0.9); if (near && r() < dt * 6) fx.emit({ x: q.x, y: q.y + 0.6, z: q.z, life: 1, s0: 0.5, s1: 1.1, c: [0.12, 0.4, 0.5], frame: F.smoke, add: 1, a: 0.5 }); }
    if (u.kind === 'sapper' && near && r() < dt * 26) fx.emit({ x: q.x, y: q.y + H * 1.15, z: q.z, vx: r() - 0.5, vy: 1 + r(), vz: r() - 0.5, g: 3, life: 0.35, s0: 0.1, s1: 0.02, c: [6, 3.4, 1], frame: F.spark, add: 1 });
    if (d.boss) { const c: [number, number, number] = u.kind === 'boss_lich' ? [0.4, 2.4, 0.7] : u.kind === 'boss_jarl' ? [0.6, 1.4, 2.6] : u.kind === 'boss_golem' || u.kind === 'boss_dragon' ? [2.8, 1.1, 0.25] : u.kind === 'boss_wyvern' ? [0.7, 1.1, 2.8] : u.kind === 'boss_hydra' ? [0.8, 2, 0.4] : [1.4, 0.8, 0.4]; L.add(q.x, q.y + H * 0.6, q.z, 17, c[0], c[1], c[2]); if (near && r() < dt * 14 && !['boss_ogre', 'boss_troll', 'boss_behemoth', 'boss_rider'].includes(u.kind)) fx.emit({ x: q.x + (r() - 0.5) * 4, y: q.y + r() * 6, z: q.z + (r() - 0.5) * 4, vy: 1, life: 1.4, s0: 0.13, s1: 0.03, c: [c[0] * 1.6, c[1] * 1.6, c[2] * 1.6], frame: u.kind === 'boss_jarl' ? F.flake : F.spark, add: 1 }); }
    if (!u.foe && u.kind === 'hero' && night > 0.3) L.add(q.x + Math.sin(q.yaw) * 2, q.y + 4.4, q.z + Math.cos(q.yaw) * 2, 9, 0.55, 0.42, 0.24);
    if (u.burn > 0 && near && r() < dt * 9) fx.emit({ x: q.x + (r() - 0.5) * 0.5, y: q.y + H * r(), z: q.z + (r() - 0.5) * 0.5, vy: 1.6, life: 0.4, s0: 0.42, s1: 0.1, c: [2.8, 1.2, 0.35], c1: [1.3, 0.25, 0.04], frame: F.flame + Math.floor(r() * 4), add: 1 });
    if (d.way === 'ground' || !d.way) { if (d.size > 1.3 && near && u.act !== 'idle' && r() < dt * 3) this.art.dust(q.x, q.y, q.z, 1.4, 1); else if (d.speed > 5 && near && (u.act === 'run') && r() < dt * 4) this.art.dust(q.x, q.y, q.z, 0.8, 1); }
  }

  /** `a`: how far we are between the last two steps of the rules. */
  draw(dt: number, simDt: number, a: number) {
    const { sim, stage, art, crowd, sparks } = this, L = stage.lights, night = U.uNight.value; this.t += simDt; this.tick += dt;
    // the hour
    this.wantHour = this.hourNow(); let dh = this.wantHour - this.hour; if (dh < -12) this.hour -= 24, dh += 24; if (dh > 12) this.hour += 24, dh -= 24; this.hour += dh * Math.min(1, dt * (this.hold !== null ? 6 : 3));
    const boss = !!sim.plan.boss && (sim.phase === 'night' || sim.phase === 'dusk') && !sim.won, k = Math.min(1, dt * 0.5), sky = stage.sky, nk = sim.phase === 'night' || sim.phase === 'dusk' ? sim.nightKind : 'clear';
    sky.gloom += ((boss ? 0.75 : nk === 'storm' ? 1 : nk === 'fog' ? 0.4 : 0) - sky.gloom) * k; sky.blood += ((nk === 'blood' || (boss && sim.level === 10) ? 1 : 0) - sky.blood) * k; sky.haze += ((nk === 'fog' ? 5.5 : 1) - sky.haze) * k; stage.setHour(this.hour);
    if ((nk === 'storm' || (boss && sim.def.boss === 'boss_wyvern')) && sim.phase === 'night' && (this.stormT -= simDt) < 0) { this.stormT = 3 + Math.random() * 7; const an = Math.random() * 6.28, r = 60 + Math.random() * 120, x = Math.cos(an) * r, z = Math.sin(an) * r; this.bolts.add([[x + 20, 95, z], [x, stage.land.floor(x, z), z]], 1.1, 0.4, [0.7, 1, 2.6]); U.uFlash.value = 0.22; this.sound('thunder', x, z, 0.8); }
    this.hands(dt); if (this.postsDirty) { this.postsDirty = false; this.syncPosts(); }
    if (this.repaint > 0 && (this.repaint -= dt) <= 0) this.paint();
    this.lensNow += (this.lensOn - this.lensNow) * Math.min(1, dt * 6); LENS.uLensOn.value = this.lensNow; this.routes.update(dt);

    L.begin(); this.missiles.begin(); crowd.begin();
    for (const s of sim.structs.values()) {
      const t = this.things.get(s.id); if (!t) continue; const dmg = clamp(1 - s.hp / s.max), mark: Mark = s.id === this.chosen ? 1 : s.id === this.weak ? 4 : 0;
      if (!s.ruin) { art.set(t, { built: Math.max(0.02, s.built), damage: s.built < 1 ? 0 : dmg < 0.04 ? 0 : dmg * 0.95, mark }); } else if (mark !== t.mark) art.set(t, { mark });
      if (s.type === 'keep') for (const [i, q] of this.parts) { const p = sim.partOf(i); if (p && !s.ruin) art.set(q, { built: i === TOP && s.built < 1 ? 0.01 : Math.max(0.02, p.built), damage: dmg < 0.04 || p.built < 1 ? 0 : dmg * 0.95, mark: mark === 1 && this.part !== null && this.part !== i ? 0 : mark }); if (i === TOP && p) q.group.visible = s.built >= 1 && this.partGhost.id !== TOP; }
      if (s.type === 'tower' && (s.kind === 'ballista' || s.kind === 'mangonel') && s.built >= 1 && !s.ruin) {
        const aim = t.part('aim'), arm = t.part('arm'); let v = this.aims.get(s.id) ?? s.aim; v += mod(v, s.aim) * Math.min(1, dt * 9); this.aims.set(s.id, v); if (aim) aim.rotation.y = v - s.ry;
        if (arm) { const q = this.arms.get(s.id) ?? 9; this.arms.set(s.id, q + simDt); arm.rotation.x = q < 0.16 ? lerp(-1.3, 0.28, (q / 0.16) ** 2) : q < 0.5 ? lerp(0.28, 0, (q - 0.16) / 0.34) : lerp(0, -1.3, clamp((q - 0.5) / 2.2)); }
      }
      if (s.type === 'gate') { const open = (sim.phase === 'day' || sim.phase === 'dawn') && s.built >= 1 ? 1 : 0; let v = this.gates.get(s.id) ?? open; v += clamp(open - v, -dt * 0.9, dt * 0.45); this.gates.set(s.id, v); const p = t.part('portcullis'); if (p) p.position.y = v * 4.1; const o = t.part('door'); if (o) o.position.y = v * 3.7; }
      if (s.burn > 0 && this.tick > 0.09) { const [w] = sim.size(s); sparks.burn(s.x, s.z, stage.land.y(s.x, s.z) + t.height * (0.3 + Math.random() * 0.4), Math.max(2, w * 0.4), 0.8); } if (s.burn > 0) L.add(s.x, stage.land.y(s.x, s.z) + 5, s.z, 16, 2.2, 0.8, 0.2);
      if (s.stun > 0 && s.type === 'tower' && this.tick > 0.09) sparks.motes(s.x, stage.land.y(s.x, s.z) + 5 + Math.random() * 6, s.z, 3.4, 2, [1.2, 2.2, 3.4]);
    }
    for (const f of this.falls) { f.f += simDt * 1.5; art.set(f.t, { built: lerp(1, 0.24, clamp(f.f) ** 2), damage: 1, ruin: true }); } this.falls = this.falls.filter((f) => f.f < 1);
    if (this.tick > 0.09) { this.tick = 0; for (const z of sim.zones) { const y = stage.land.floor(z.x, z.z); if (z.kind !== 'frost' && z.kind !== 'rubble') sparks.burn(z.x, z.z, y, z.r, 0.7, z.kind === 'acid'); } }
    for (const s of sim.stakes) for (let i = 0; i < 26; i++) { const u = (i % 13) - 6 + (i > 12 ? 0.5 : 0), v = i > 12 ? 1.5 : -0.6, c = Math.cos(s.ry), n = Math.sin(s.ry), x = s.x + u * 1.05 * c + v * n, q = s.z - u * 1.05 * n + v * c, j = Math.sin(i * 7.3) * 0.16; this.missiles.put('stake', this.at.set(x, stage.land.floor(x, q) + 0.55, q), this.fwd.set(n + c * j, 0.85 + j, c - n * j).normalize(), 0.92 + j); }
    for (const z of sim.zones) if (z.kind === 'rubble') { for (let i = 0; i < 6; i++) { const a = i * 2.4 + z.x, r = z.r * Math.sqrt((i + 0.4) / 6) * 0.85, x = z.x + Math.sin(a) * r, q = z.z + Math.cos(a) * r; this.missiles.put('stone', this.at.set(x, stage.land.floor(x, q) + 0.1, q), this.fwd.set(Math.sin(a * 3), 0.3, Math.cos(a * 3)).normalize(), 0.5 + (i % 3) * 0.28); } } else if (z.kind !== 'frost') { const y = stage.land.floor(z.x, z.z) + 1, g = z.kind === 'acid'; L.add(z.x, y, z.z, 6 + z.r * 2, g ? 0.5 : 2, g ? 1.9 : 0.75, 0.2); }
    art.update(simDt);
    for (const l of [sim.foes, sim.men]) for (const u of l) { const p = this.poses.get(u.id); if (p) { p.seen = true; this.one(u, p, simDt, a); } }
    if (this.poses.size > sim.foes.length + sim.men.length + 60) { for (const p of this.poses.values()) p.seen = false; for (const l of [sim.foes, sim.men]) for (const u of l) { const p = this.poses.get(u.id); if (p) p.seen = true; } for (const [id, p] of this.poses) if (!p.seen) this.poses.delete(id); }
    this.folk.draw(simDt, (x, z) => stage.land.y(x, z), stage.rig.cam.position);
    for (const s of sim.shots) { const p = this.missiles.add(s); if (!p) continue; if (s.kind === 'hex') { L.add(p.x, p.y, p.z, 7, 0.4, 1.8, 0.4); stage.fx.emit({ x: p.x, y: p.y, z: p.z, life: 0.4, s0: 0.3, s1: 0.05, c: [0.5, 2.4, 0.5], frame: F.glow, add: 1 }); } else if (s.kind === 'acid') stage.fx.emit({ x: p.x, y: p.y, z: p.z, life: 0.5, s0: 0.4, s1: 0.1, c: [0.8, 1.9, 0.2], frame: F.glow, add: 1 }); else if (s.fire && s.kind === 'stone') { L.add(p.x, p.y, p.z, 12, 3, 1.2, 0.3); stage.fx.emit({ x: p.x, y: p.y, z: p.z, life: 0.6, s0: 0.8, s1: 0.2, c: [3, 1.3, 0.4], c1: [1, 0.2, 0.03], frame: F.flame + (Math.floor(this.t * 20) & 3), add: 1 }); } else if ((s.kind === 'stone' || s.kind === 'boulder') && Math.random() < 0.4) this.art.dust(p.x, p.y, p.z, 0.5, 1); }
    for (const m of this.meteor) { m.t -= simDt; const q = clamp(1 - m.t / 1.5), y = stage.land.floor(m.x, m.z), x = m.x + (1 - q) * 74, yy = y + (1 - q) * 120, z = m.z - (1 - q) * 40; this.missiles.put('fire', new THREE.Vector3(x, yy, z), new THREE.Vector3(-1, -1.6, 0.5).normalize(), 5); L.add(x, y + 6, z, 44 * q + 10, 6 * q, 2.6 * q, 0.7 * q); for (let i = 0; i < 4; i++) stage.fx.emit({ x: x + Math.random() * 2, y: yy + Math.random() * 2, z: z + Math.random() * 2, vx: 3, vy: 5, life: 0.7 + Math.random() * 0.5, s0: 3, s1: 0.8, c: [3.6, 1.6, 0.4], c1: [0.9, 0.15, 0.03], frame: F.flame + (i & 3), add: 1, rot: Math.random() * 6 }); } this.meteor = this.meteor.filter((m) => m.t > 0);
    if (this.party > 0 && this.partyN > 0 && (this.party -= dt) <= 0) { this.party = 0.35 + Math.random() * 0.5; this.partyN--; const c: [number, number, number][] = [[1, 0.65, 0.2], [0.3, 0.6, 1], [1, 0.25, 0.2], [0.4, 1, 0.5], [0.9, 0.5, 1]], a0 = Math.random() * 6.28, r = 22 + Math.random() * 34, y = stage.land.y(sim.keep.x, sim.keep.z); sparks.firework(sim.keep.x + Math.cos(a0) * r, y + 44 + Math.random() * 22, sim.keep.z + Math.sin(a0) * r, c[Math.floor(Math.random() * 5)]); this.sound('firework', sim.keep.x, sim.keep.z, 1.4); }
    sparks.update(simDt); this.bolts.update(simDt); this.missiles.end(); crowd.end(); void night;
  }
  /** Which thing is under a point on the ground, roughly as tall as it looks. */
  pick(px: number, py: number): { part: number; s: Struct | null; u: Unit | null; at: THREE.Vector3 | null } {
    const at = this.stage.pick(px, py), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(px * 2 - 1, 1 - py * 2), this.stage.rig.cam); const o = ray.ray.origin, d = ray.ray.direction, far = at ? at.distanceTo(o) + 1 : 600; let part = -1, best: Struct | null = null, bd = far, who: Unit | null = null, wd = far;
    for (const u of this.sim.men) { if (u.dead) continue; const c = new THREE.Vector3(u.x, u.y + 1.2, u.z), t = c.clone().sub(o).dot(d); if (t > 0 && t < wd && ray.ray.distanceToPoint(c) < 1.5 + t * 0.006) { wd = t; who = u; } }
    for (const s of this.sim.structs.values()) {
      const t = this.things.get(s.id); if (!t) continue; const kp = s.type === 'keep' && !s.ruin, kc = Math.cos(s.ry), ks = Math.sin(s.ry), h = s.ruin ? 3 : kp ? 60 : t.height * 0.92, y0 = t.spec.y - 0.5, near = Math.hypot(s.x - o.x, s.z - o.z), wide = kp ? 44 : 26;
      for (let q = Math.max(0, near - wide); q < Math.min(bd, near + wide + h * 2); q += s.type === 'build' ? 0.3 : 0.5) { const x = o.x + d.x * q, y = o.y + d.y * q, z = o.z + d.z * q; if (y < y0 || y > y0 + h) continue; if (this.sim.gap(s, x, z) < (s.type === 'keep' ? 0.01 : 0.35)) { if (kp && (part = partHit(this.sim.parts, s.level, (x - s.x) * kc - (z - s.z) * ks, y - t.spec.y, (x - s.x) * ks + (z - s.z) * kc)) < 0 && y > t.spec.y + 2.4) continue; best = s; bd = q; break; } }
    }
    return { part: best?.type === 'keep' ? part : -1, s: best, u: who && wd < bd + 3 ? who : null, at };
  }
  private at = new THREE.Vector3(); private fwd = new THREE.Vector3();
  dispose() { this.missiles.dispose(); this.bolts.dispose(); this.routes.dispose(); this.crowd.dispose(); this.art.dispose(); this.lensTex.dispose(); LENS.uLensOn.value = 0; for (const v of LENS.uRings.value) v.z = 0; }
}
