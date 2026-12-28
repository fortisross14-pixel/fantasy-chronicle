import * as THREE from 'three';
import { F } from '../world/fx';
import { clamp, lerp, mulberry } from '../world/noise';
import { U } from '../world/shared';
import type { Stage } from '../world/stage';
import { leafMaterial, leafPatch } from '../world/trees';
import { depthFor } from '../world/shared';
import { archMaterial, StateTable } from './material';
import { DEFAULT_STYLE, Mason, type Built, type Flame, type Style } from './mason';

export interface Spec {
  /** Cache name; things with the same name share their shape. Leave out for one-off shapes such as walls. */
  key?: string;
  x: number; y: number; z: number; ry?: number; seed?: number;
  lay: (m: Mason) => void;
  /** footprint for scaffolding and dust */
  w: number; d: number;
  /** warm light around lit windows at night */
  glow?: number;
  scale?: number;
}
interface PartMesh { name: string; obj: THREE.Group; seed: number; y: number }
interface Shape { built: Built; parts: { name: string; x: number; y: number; z: number; ry: number; shape: Shape }[] }
export type Mark = 0 | 1 | 2 | 3 | 4;

/** Something standing in the world: a tower, a stretch of wall, a house. */
export class Thing {
  readonly group = new THREE.Group();
  readonly parts: PartMesh[] = [];
  flames: Flame[] = [];
  smokes: [number, number, number][] = [];
  damage = 0; built = 1; mark: Mark = 0; hit = 0;
  height = 1;
  scaffold: THREE.Mesh | null = null;
  smoking = 0;
  ruin = false;
  dead = false;
  constructor(readonly id: number, readonly spec: Spec) {}
  part(name: string): THREE.Group | undefined { return this.parts.find((p) => p.name === name)?.obj; }
}

const shapeOf = (m: Mason): Shape => ({ built: m.build(), parts: m.parts.map((p) => ({ name: p.name, x: p.x, y: p.y, z: p.z, ry: p.ry, shape: shapeOf(p.m) })) });

/** Draws and animates everything the player has built. */
export class CastleArt {
  readonly things = new Set<Thing>();
  readonly group = new THREE.Group();
  private state = new StateTable();
  readonly mat: THREE.MeshStandardMaterial;
  private depth: THREE.MeshDepthMaterial;
  private greenMat: THREE.MeshStandardMaterial;
  private greenDepth: THREE.MeshDepthMaterial;
  private cache = new Map<string, Shape>();
  private rnd = mulberry(99);
  private t = 0;
  private lit = 0;
  constructor(private stage: Stage, public style: Style = DEFAULT_STYLE) {
    const b = stage.map.biome, a = archMaterial(stage.assets, this.state, b.snow > 0.3 ? 0.25 : b.weather === 'embers' || b.weather === 'dust' ? 0.15 : 0.85);
    this.mat = a.mat; this.depth = a.depth;
    this.greenMat = leafMaterial(stage.assets.leaves, b.snow > 0.3 ? '#1f3419' : '#22400f', '#3d6119', 'ivy');
    this.greenDepth = depthFor(leafPatch('ivy', {}), { map: stage.assets.leaves, test: 0.4 });
    stage.scene.add(this.group);
  }
  setStyle(s: Style) { this.style = s; this.cache.clear(); }

  private shape(s: Spec): Shape {
    const mk = () => { const m = new Mason(this.style, s.seed ?? 1); s.lay(m); return shapeOf(m); };
    if (!s.key) return mk();
    let r = this.cache.get(s.key);
    if (!r) { r = mk(); this.cache.set(s.key, r); }
    return r;
  }
  private mesh(b: Built, id: number): THREE.Object3D {
    const g = new THREE.BufferGeometry();
    for (const k of Object.keys(b.geo.attributes)) g.setAttribute(k, b.geo.attributes[k]);
    g.setIndex(b.geo.index); g.boundingSphere = b.geo.boundingSphere!.clone(); g.boundingSphere.radius += 2;
    g.setAttribute('aI', new THREE.BufferAttribute(new Float32Array(b.geo.attributes.position.count).fill(id), 1));
    const m = new THREE.Mesh(g, this.mat); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = this.depth;
    if (!b.green) return m;
    const o = new THREE.Group(), v = new THREE.Mesh(b.green, this.greenMat); v.castShadow = v.receiveShadow = true; v.customDepthMaterial = this.greenDepth; v.name = 'green';
    o.add(m, v);
    return o;
  }
  private assemble(sh: Shape, t: Thing, into: THREE.Object3D, top: boolean, mx: THREE.Matrix4) {
    into.add(this.mesh(sh.built, t.id));
    const v = new THREE.Vector3();
    for (const f of sh.built.flames) { v.set(f.x, f.y, f.z).applyMatrix4(mx); t.flames.push({ ...f, x: v.x, y: v.y, z: v.z }); }
    for (const [x, y, z] of sh.built.smokes) { v.set(x, y, z).applyMatrix4(mx); t.smokes.push([v.x, v.y, v.z]); }
    for (const p of sh.parts) {
      const g = new THREE.Group(); g.position.set(p.x, p.y, p.z); g.rotation.y = p.ry; into.add(g);
      t.parts.push({ name: p.name, obj: g, seed: this.rnd() * 10, y: p.y });
      this.assemble(p.shape, t, g, false, mx.clone().multiply(new THREE.Matrix4().makeRotationY(p.ry).setPosition(p.x, p.y, p.z)));
    }
    void top;
  }
  add(s: Spec): Thing {
    const sh = this.shape(s), id = this.state.take(s.y, sh.built.height), t = new Thing(id, s);
    t.height = sh.built.height * (s.scale ?? 1);
    t.group.position.set(s.x, s.y, s.z); t.group.rotation.y = s.ry ?? 0; if (s.scale) t.group.scale.setScalar(s.scale);
    t.group.updateMatrix();
    this.assemble(sh, t, t.group, true, t.group.matrix.clone());
    this.group.add(t.group); this.things.add(t);
    return t;
  }
  remove(t: Thing) {
    if (t.dead) return;
    t.dead = true; this.things.delete(t); this.group.remove(t.group); this.unscaffold(t); this.state.give(t.id);
    t.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.name !== 'green') { if (!t.spec.key) m.geometry.dispose(); else { m.geometry.deleteAttribute('position'); m.geometry.dispose(); } } });
  }
  private unscaffold(t: Thing) { if (t.scaffold) { this.group.remove(t.scaffold); t.scaffold.geometry.dispose(); t.scaffold = null; } }
  private scaffoldFor(t: Thing) {
    const m = new Mason(this.style, t.id), w = t.spec.w + 1.5, d = t.spec.d + 1.5, h = Math.min(t.height, 26) + 0.8, nx = Math.max(1, Math.round(w / 3)), nz = Math.max(1, Math.round(d / 3)), ny = Math.max(1, Math.round(h / 2.4));
    const poles: [number, number][] = [];
    for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) poles.push([-w / 2 + (i / nx) * w, (s * d) / 2]);
    for (let i = 1; i < nz; i++) for (const s of [-1, 1]) poles.push([(s * w) / 2, -d / 2 + (i / nz) * d]);
    for (const [x, z] of poles) m.beam(x, -1.5, z, x + (m.rnd() - 0.5) * 0.2, h + m.rnd() * 0.8, z, 0.13);
    for (let j = 1; j <= ny; j++) { const y = (j / ny) * h - 0.4; for (const s of [-1, 1]) { m.beam(-w / 2 - 0.3, y, (s * d) / 2, w / 2 + 0.3, y, (s * d) / 2, 0.1); m.beam((s * w) / 2, y, -d / 2 - 0.3, (s * w) / 2, y, d / 2 + 0.3, 0.1); m.box(0, y, s * (d / 2 - 0.35), w, 0.07, 0.6, 'planks', { skip: '', lie: true }); if (j % 2) m.beam(-w / 2, y - h / ny, (s * d) / 2, -w / 2 + w / nx, y, (s * d) / 2, 0.08); } }
    const mesh = this.mesh(m.build(), 0) as THREE.Mesh; mesh.position.copy(t.group.position); mesh.rotation.y = t.group.rotation.y;
    this.group.add(mesh); t.scaffold = mesh;
  }
  set(t: Thing, o: { damage?: number; built?: number; mark?: Mark; hit?: number; ruin?: boolean }) {
    if (t.dead) return;
    if (o.ruin !== undefined) t.ruin = o.ruin;
    if (o.damage !== undefined) t.damage = o.damage; if (o.mark !== undefined) t.mark = o.mark; if (o.hit !== undefined) t.hit = o.hit;
    if (o.built !== undefined && o.built !== t.built) {
      t.built = o.built; const done = t.built >= 1;
      if (!done && !t.scaffold && !t.ruin) this.scaffoldFor(t);
      if (done || t.ruin) this.unscaffold(t);
      t.group.traverse((c) => { if (c.name === 'green') c.visible = done; }); for (const p of t.parts) p.obj.visible = done;
    }
    this.state.set(t.id, t.damage, t.built, t.mark, t.hit);
  }

  /** Dust and rubble when something is hit or falls. */
  dust(x: number, y: number, z: number, w: number, n: number, dark = false) {
    const fx = this.stage.fx, r = this.rnd;
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, q = r() * w * 0.6, c = dark ? 0.10 + r() * 0.06 : 0.36 + r() * 0.12;
      fx.emit({ x: x + Math.cos(a) * q, y: y + r() * w * 0.2, z: z + Math.sin(a) * q, vx: Math.cos(a) * (1 + r() * 2), vy: 0.6 + r() * 1.8, vz: Math.sin(a) * (1 + r() * 2), life: 1.2 + r() * 1.6, s0: 0.5 + r() * 0.5, s1: 1.6 + r() * w * 0.35, c: [c, c * 0.93, c * 0.82], a: 0.5, frame: F.smoke + Math.floor(r() * 4), drag: 1.6, spin: r() - 0.5, rot: r() * 6 });
    }
  }
  chips(x: number, y: number, z: number, n: number, power = 5, tint: [number, number, number] = [0.42, 0.40, 0.36]) {
    const fx = this.stage.fx, r = this.rnd;
    for (let i = 0; i < n; i++) { const a = r() * 6.283, k = 0.6 + r() * 0.5; fx.emit({ x, y, z, vx: Math.cos(a) * r() * power, vy: 2 + r() * power, vz: Math.sin(a) * r() * power, life: 0.8 + r() * 0.8, s0: 0.12 + r() * 0.26, c: [tint[0] * k, tint[1] * k, tint[2] * k], frame: F.chip, g: 13, spin: r() * 14 - 7, rot: r() * 6 }); }
  }

  update(dt: number) {
    this.t += dt; this.lit += dt;
    const fx = this.stage.fx, L = this.stage.lights, night = U.uNight.value, r = this.rnd, dark = clamp((night - 0.12) / 0.3, 0, 1), cam = this.stage.rig.cam.position, tick = this.lit > 0.11;
    if (tick) this.lit = 0;
    for (const t of this.things) {
      if (t.hit > 0) this.set(t, { hit: Math.max(0, t.hit - dt * 5) });
      const ok = t.built >= 1;
      for (const p of t.parts) {
        const o = p.obj;
        if (p.name === 'crystal') { o.rotation.y += dt * 0.7; o.position.y = p.y + Math.sin(this.t * 1.3 + p.seed) * 0.22; }
        else if (p.name === 'orbit') { o.rotation.y -= dt * 0.9; o.position.y = p.y + Math.sin(this.t * 0.9 + p.seed) * 0.15; }
        else if (p.name === 'sails') o.rotation.z += dt * 0.55;
      }
      if (!ok) { if (tick && !t.ruin && r() < 0.25) this.dust(t.spec.x + (r() - 0.5) * t.spec.w, t.spec.y + t.height * t.built, t.spec.z + (r() - 0.5) * t.spec.d, 1.5, 1); continue; }
      const far = Math.hypot(cam.x - t.spec.x, cam.z - t.spec.z);
      for (const f of t.flames) {
        const always = f.kind !== 'fire' || f.s >= 1.2, on = always ? 1 : dark;
        if (on <= 0.01) continue;
        const fl = 0.86 + 0.14 * Math.sin(this.t * 11 + f.x * 3) * Math.sin(this.t * 7.3 + f.z * 5), k = lerp(0.25, 1, night) * on * fl;
        if (f.kind === 'fire') L.add(f.x, f.y + 0.3, f.z, 6 + f.s * 7, 2.4 * k * (0.7 + f.s * 0.5), 1.12 * k * (0.7 + f.s * 0.5), 0.34 * k);
        else if (f.kind === 'arcane') L.add(f.x, f.y, f.z, 11 + f.s * 3, 0.35 * k, 0.75 * k, 2.0 * k);
        else L.add(f.x, f.y, f.z, 10 + f.s * 3, 0.45 * k, 0.95 * k, 1.35 * k);
        if (!tick || far > 210) continue;
        if (f.kind === 'fire') {
          fx.emit({ x: f.x + (r() - 0.5) * 0.16 * f.s, y: f.y, z: f.z + (r() - 0.5) * 0.16 * f.s, vy: 1.3 + f.s * 0.7, life: 0.38 + r() * 0.22 + f.s * 0.05, s0: 0.52 * f.s, s1: 0.16 * f.s, c: [2.6, 1.25, 0.4], c1: [1.6, 0.35, 0.06], a: 0.9, frame: F.flame + Math.floor(r() * 4), add: 1, rot: (r() - 0.5) * 0.4 });
          if (r() < 0.12 * f.s) fx.emit({ x: f.x, y: f.y + 0.4, z: f.z, vx: (r() - 0.5) * 0.8 + 0.4, vy: 1.6 + r(), vz: (r() - 0.5) * 0.8, life: 1 + r(), s0: 0.05, s1: 0.02, c: [4, 1.6, 0.4], frame: F.spark, add: 1 });
          if (f.s > 1.2 && r() < 0.5) fx.emit({ x: f.x, y: f.y + 1.4, z: f.z, vx: 0.4, vy: 1.7, life: 2.6, s0: 0.5, s1: 2.0, c: [0.06, 0.055, 0.05], a: 0.34, frame: F.smoke + Math.floor(r() * 4), spin: 0.3, rot: r() * 6 });
        } else {
          const c: [number, number, number] = f.kind === 'arcane' ? [0.5, 0.95, 2.6] : [0.9, 1.5, 2.0], a = r() * 6.283, q = f.s * (0.5 + r() * 0.7);
          if (r() < 0.6) fx.emit({ x: f.x + Math.cos(a) * q, y: f.y - 0.8 + r() * 1.2, z: f.z + Math.sin(a) * q, vx: -Math.sin(a) * 0.9, vy: f.kind === 'arcane' ? 0.7 : -0.5, vz: Math.cos(a) * 0.9, life: 1.2 + r(), s0: 0.10, s1: 0.03, c, frame: f.kind === 'arcane' ? F.spark : F.flake, add: 1, spin: 2 });
          if (r() < 0.12) fx.emit({ x: f.x, y: f.y, z: f.z, life: 0.9, s0: f.s * 0.9, s1: f.s * 1.5, c: [c[0] * 0.25, c[1] * 0.25, c[2] * 0.25], frame: F.glow, add: 1 });
        }
      }
      if (t.spec.glow && dark > 0) L.add(t.spec.x, t.spec.y + 1.6, t.spec.z, t.spec.glow, 0.95 * dark, 0.42 * dark, 0.12 * dark);
      if (tick && far < 200) {
        for (const [x, y, z] of t.smokes) if (r() < 0.3) fx.emit({ x, y, z, vx: 0.35 + r() * 0.2, vy: 0.9 + r() * 0.3, vz: 0.15, life: 4.5, s0: 0.28, s1: 1.7, c: [0.52, 0.52, 0.54], a: 0.26, frame: F.smoke + Math.floor(r() * 4), spin: 0.25, rot: r() * 6 });
        if (t.damage > 0.45 && r() < t.damage * 0.5) {
          const x = t.spec.x + (r() - 0.5) * t.spec.w * 0.6, z = t.spec.z + (r() - 0.5) * Math.min(t.spec.d, 3) * 0.5, y = t.spec.y + t.height * (0.35 + r() * 0.3);
          fx.emit({ x, y, z, vx: 0.5, vy: 1.6, life: 3.2, s0: 0.5, s1: 2.6, c: [0.07, 0.065, 0.06], a: 0.5, frame: F.smoke + Math.floor(r() * 4), spin: 0.3, rot: r() * 6 });
          if (t.damage > 0.65) { fx.emit({ x, y, z, vy: 1.6, life: 0.55, s0: 0.9, s1: 0.3, c: [2.6, 1.1, 0.3], c1: [1.4, 0.3, 0.05], a: 0.9, frame: F.flame + Math.floor(r() * 4), add: 1 }); L.add(x, y, z, 9, 1.6, 0.55, 0.12); }
        }
      }
    }
  }
  dispose() { for (const t of [...this.things]) this.remove(t); this.mat.dispose(); this.depth.dispose(); this.greenMat.dispose(); this.greenDepth.dispose(); this.state.tex.dispose(); for (const s of this.cache.values()) s.built.geo.dispose(); this.stage.scene.remove(this.group); }
}
