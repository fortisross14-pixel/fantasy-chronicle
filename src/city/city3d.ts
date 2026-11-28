// The city in low-poly 3D: a fine tile grid on which buildings occupy multi-tile footprints.
import * as THREE from 'three';
import { BUILDING, GATE, GRID_H, GRID_W, TILE, type Biome } from '../game/data';
import type { Town } from '../game/state';
import { CameraRig, addLights, box, cone, cyl, lowPolyMat, makeRenderer, merge } from '../ui/three-util';
import { buildingModel } from './buildings';


const BIOME: Record<Biome, { ground: number; plot: number; sky: number; tree: number; trees: number; peaks: number }> = {
  plains: { ground: 0x6f9a4c, plot: 0x86ad5a, sky: 0xa9cbe6, tree: 0x3d7a40, trees: 110, peaks: 0 },
  forest: { ground: 0x4c7f45, plot: 0x6a9a55, sky: 0x9cc4d6, tree: 0x2c6636, trees: 300, peaks: 0 },
  mountain: { ground: 0x7d8672, plot: 0x97a087, sky: 0xb4c6d8, tree: 0x44694a, trees: 70, peaks: 14 },
  snow: { ground: 0xdfe7ee, plot: 0xcfdbe4, sky: 0xc9d8e6, tree: 0x4b7566, trees: 80, peaks: 10 },
  desert: { ground: 0xd6b877, plot: 0xe2c98c, sky: 0xe6d3a8, tree: 0x7b9a4a, trees: 18, peaks: 4 },
  swamp: { ground: 0x5d7350, plot: 0x768a5c, sky: 0x9fb3a6, tree: 0x3f5c3a, trees: 170, peaks: 0 },
  badlands: { ground: 0xa87c56, plot: 0xbb9166, sky: 0xdcc0a0, tree: 0x6a7a3c, trees: 26, peaks: 8 },
  coast: { ground: 0x86ad62, plot: 0x9cbf70, sky: 0xa6d2ea, tree: 0x3f8048, trees: 80, peaks: 0 },
};
const STONE = 0xa4a29c, DSTONE = 0x74767c, RED = 0xb0503c;

export interface Ghost { x: number; y: number; w: number; h: number; ok: boolean; radius: number; model?: string }
/** Options for a smaller clearing such as an outpost: its grid, whether it has a city gate, and what grows at its edge. */
export interface SceneOpts { w: number; h: number; gate: boolean; wild?: ('wood' | 'stone' | 'ore' | 'food' | 'gold')[] }
export interface View { labels?: (b: { def: string }) => string; lifted?: number | null; builders?: number; sel: number | null; ghost: Ghost | null; bad: Set<number>; heat: Map<number, number> | null; reach: { x: number; y: number; r: number } | null; pop: number }

export class CityScene {
  rig: CameraRig;
  onTap: (tile: number | null) => void = () => {};
  /** Drag-painting (roads): return true when the drag was used. */
  onPaint: ((tile: number) => boolean) | null = null;
  onHover: ((tile: number | null) => void) | null = null;
  private scene = new THREE.Scene();
  private renderer: THREE.WebGLRenderer;
  private disposeR: () => void;
  private mat = lowPolyMat();
  private built = new Map<number, { mesh: THREE.Mesh; plate: THREE.Mesh }>();
  private roads: THREE.InstancedMesh;
  private roadTiles: number[] = [];
  private occ: number[] = [];
  private ghost: THREE.Mesh;
  /** The building itself, floating over its footprint until it is placed. */
  private floater: THREE.Mesh | null = null;
  private floaterKey = '';
  private floatMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.8, emissive: new THREE.Color(0x103010) });
  private ring: THREE.LineLoop;
  private wall: THREE.Mesh | null = null;
  private walkers: THREE.InstancedMesh;
  private folk: { a: number; b: number; k: number; v: number; side: number }[] = [];
  private pop = 0;
  private raf = 0;
  // effects: dust when something is placed or knocked down, gold sparks and a label when it is finished
  private fx: { obj: THREE.Object3D; v: THREE.Vector3; life: number; max: number; kind: 'bit' | 'ring' | 'text' }[] = [];
  private bitGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
  private ringGeo = new THREE.RingGeometry(0.85, 1, 40);
  private bounce = new Map<number, { t0: number; base: number }>();
  private sites = new Set<number>();
  private primed = false;

  private gw: number; private gh: number; private hw: number; private hh: number;
  private wx(tx: number) { return (tx - this.gw / 2) * TILE; }
  private wz(ty: number) { return (ty - this.gh / 2) * TILE; }
  /** Outposts: villagers walk freely between these points instead of along roads. */
  private spots: { x: number; z: number; r: number }[] | null = null;
  private free: { x: number; z: number; t: number; v: number }[] = [];
  private crewSpots: { x: number; z: number; r: number }[] = [];
  private crewHome = { x: 0, z: 0, r: 0 };
  private crew: { x: number; z: number; t: number; v: number }[] = [];
  private crewMesh!: THREE.InstancedMesh;

  constructor(canvas: HTMLCanvasElement, biome: Biome, opts: SceneOpts = { w: GRID_W, h: GRID_H, gate: true }) {
    this.gw = opts.w; this.gh = opts.h; this.hw = (opts.w * TILE) / 2; this.hh = (opts.h * TILE) / 2;
    const b = BIOME[biome];
    this.rig = new CameraRig(canvas, { dist: 110, pitch: 0.92, yaw: Math.PI, z: 6, minDist: 22, maxDist: 300, bounds: this.hw + 6, boundsZ: this.hh + 6 });
    const r = makeRenderer(canvas, this.rig);
    this.renderer = r.renderer;
    this.disposeR = r.dispose;
    this.scene.background = new THREE.Color(b.sky);
    this.scene.fog = new THREE.Fog(b.sky, 240, 620);
    const sun = addLights(this.scene);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -this.hw - 20; sc.right = this.hw + 20; sc.top = this.hh + 30; sc.bottom = -this.hh - 30; sc.near = 10; sc.far = 420;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.5;
    this.mat.side = THREE.DoubleSide;

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshLambertMaterial({ color: b.ground }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.3;
    ground.receiveShadow = true;
    this.scene.add(ground);
    if (biome === 'coast') {
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(1400, 500), new THREE.MeshLambertMaterial({ color: 0x3f8fc4 }));
      sea.rotation.x = -Math.PI / 2;
      sea.position.set(0, -0.2, -320);
      this.scene.add(sea);
    }
    // the buildable field, with a faint tile grid drawn into a repeating texture
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const cx = cv.getContext('2d')!;
    cx.fillStyle = `#${new THREE.Color(b.plot).getHexString()}`;
    cx.fillRect(0, 0, 64, 64);
    cx.strokeStyle = 'rgba(0,0,0,0.13)';
    cx.lineWidth = 2;
    cx.strokeRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(this.gw, this.gh);
    tex.colorSpace = THREE.SRGBColorSpace;
    const field = new THREE.Mesh(new THREE.PlaneGeometry(this.gw * TILE, this.gh * TILE), new THREE.MeshLambertMaterial({ map: tex }));
    field.rotation.x = -Math.PI / 2;
    field.position.y = -0.02;
    field.receiveShadow = true;
    this.scene.add(field);

    this.roads = new THREE.InstancedMesh(new THREE.BoxGeometry(TILE, 0.16, TILE), new THREE.MeshLambertMaterial({ flatShading: true }), this.gw * this.gh);
    this.roads.count = 0;
    this.roads.receiveShadow = true;
    this.scene.add(this.roads);

    this.ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 1), new THREE.MeshBasicMaterial({ color: 0x66ff88, transparent: true, opacity: 0.45, depthWrite: false }));
    this.ghost.visible = false;
    this.scene.add(this.ghost);
    const sq = [new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 0, -1), new THREE.Vector3(1, 0, 1), new THREE.Vector3(-1, 0, 1)];
    this.ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(sq), new THREE.LineBasicMaterial({ color: 0x8fd0ff }));
    this.ring.visible = false;
    this.scene.add(this.ring);

    // scenery
    const d = new THREE.Object3D();
    const tree = merge([cyl(0.6, 3, 0, 0, 0, 0x6b4a2c, 5), cone(3.4, 7, 0, 2.4, 0, b.tree, 6, 0), cone(2.4, 5, 0, 6.4, 0, b.tree, 6, 0.5)]);
    const trees = new THREE.InstancedMesh(tree, this.mat, Math.max(1, b.trees));
    let n = 0;
    for (let i = 0; i < 6000 && n < b.trees; i++) {
      const x = (Math.random() - 0.5) * 560, z = (Math.random() - 0.5) * 500;
      if (Math.abs(x) < this.hw + 10 && Math.abs(z) < this.hh + 10) continue;
      if (biome === 'coast' && z < -110) continue;
      d.position.set(x, 0, z);
      const s = 0.7 + Math.random() * 1.1;
      d.scale.set(s, s, s);
      d.rotation.y = Math.random() * 6;
      d.updateMatrix();
      trees.setMatrixAt(n++, d.matrix);
    }
    trees.count = n;
    trees.castShadow = true;
    this.scene.add(trees);
    if (b.peaks) {
      const parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < b.peaks; i++) {
        const a = Math.PI * (1.15 + (0.7 * i) / b.peaks) + Math.random() * 0.1;
        const rad = 250 + Math.random() * 90, h = 70 + Math.random() * 90;
        const x = Math.cos(a) * rad * 1.3, z = Math.sin(a) * rad;
        parts.push(cone(50 + Math.random() * 40, h, x, -2, z, biome === 'badlands' ? 0x9a6a4a : biome === 'desert' ? 0xc49a5a : 0x7c8088, 5, Math.random() * 3));
        if (biome === 'mountain' || biome === 'snow') parts.push(cone(18, h * 0.3, x, h * 0.72, z, 0xf2f5f8, 5, Math.random() * 3));
      }
      this.scene.add(new THREE.Mesh(merge(parts), this.mat));
    }
    // the gate on the south edge
    const gate = new THREE.Mesh(merge([box(1.6, 6, 1.6, -2.4, 0, 0, DSTONE), box(1.6, 6, 1.6, 2.4, 0, 0, DSTONE), box(6.4, 1.2, 1.8, 0, 6, 0, STONE), cone(1.6, 2, -2.4, 7.2, 0, RED), cone(1.6, 2, 2.4, 7.2, 0, RED)]), this.mat);
    gate.position.set(this.wx((GATE % this.gw) + 0.5), 0, this.hh + 1);
    gate.castShadow = true;
    if (opts.gate) this.scene.add(gate);
    if (!opts.gate) this.edge(opts.wild, b.tree);

    this.walkers = new THREE.InstancedMesh(merge([box(0.5, 0.75, 0.36, 0, 0.42, 0, 0xffffff), box(0.2, 0.42, 0.22, -0.13, 0, 0, 0x5a4a3c), box(0.2, 0.42, 0.22, 0.13, 0, 0, 0x5a4a3c), box(0.32, 0.32, 0.32, 0, 1.18, 0, 0xe6c2a0)]), lowPolyMat(), 60);
    this.walkers.count = 0;
    this.walkers.castShadow = true;
    this.walkers.frustumCulled = false;
    for (let i = 0; i < 60; i++) this.walkers.setColorAt(i, new THREE.Color().setHSL(Math.random(), 0.45, 0.55));
    this.scene.add(this.walkers);
    // builders in work clothes, carrying a plank
    this.crewMesh = new THREE.InstancedMesh(merge([box(0.5, 0.75, 0.36, 0, 0.42, 0, 0xb07a3a), box(0.2, 0.42, 0.22, -0.13, 0, 0, 0x4a3a2c), box(0.2, 0.42, 0.22, 0.13, 0, 0, 0x4a3a2c), box(0.32, 0.32, 0.32, 0, 1.18, 0, 0xe6c2a0), box(0.34, 0.12, 0.34, 0, 1.36, 0, 0xe0c040), box(0.12, 0.12, 1.6, 0.32, 0.9, 0, 0xc8a060)]), lowPolyMat(), 24);
    this.crewMesh.count = 0; this.crewMesh.castShadow = true; this.crewMesh.frustumCulled = false;
    this.scene.add(this.crewMesh);

    const tileAt = (x: number, z: number) => {
      const tx = Math.floor(x / TILE + this.gw / 2), ty = Math.floor(z / TILE + this.gh / 2);
      return tx >= 0 && ty >= 0 && tx < this.gw && ty < this.gh ? ty * this.gw + tx : null;
    };
    this.rig.onTap = (x, z) => this.onTap(tileAt(x, z));
    this.rig.onDrag = (x, z) => { const i = tileAt(x, z); return !!this.onPaint && i !== null && this.onPaint(i); };
    this.rig.onHover = (x, z) => this.onHover?.(tileAt(x, z));
    let last = performance.now();
    const loop = (now: number) => {
      if (!document.hidden) {
        if (this.spots) this.wander(Math.min(0.1, (now - last) / 1000), now / 1000); else { this.walk(Math.min(0.1, (now - last) / 1000), now / 1000); this.builders(Math.min(0.1, (now - last) / 1000), now / 1000); }
        this.rig.update(Math.min(0.1, (now - last) / 1000));
        if (this.floater) this.floater.position.y = 1.4 + Math.sin(now / 260) * 0.35;
        this.tickFx(Math.min(0.1, (now - last) / 1000), now / 1000);
        this.renderer.render(this.scene, this.rig.cam);
      }
      last = now;
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** What grows at the edge of an outpost clearing: dense woods, rock, or ore-streaked crags. */
  /** What grows at the edge of a province clearing: each kind of land takes its own stretch of the edge. */
  private edge(wild: SceneOpts['wild'], treeCol: number) {
    const kinds = wild?.length ? wild : ['wood' as const];
    const d = new THREE.Object3D();
    const tree = merge([cyl(0.5, 2.6, 0, 0, 0, 0x6b4a2c, 5), cone(2.8, 6, 0, 2, 0, treeCol, 6, 0), cone(2, 4.4, 0, 5.4, 0, treeCol, 6, 0.5)]);
    const rock = merge([box(3, 2.2, 2.6, 0, 0, 0, 0x8c8a84), box(2, 1.6, 1.8, 1.2, 1.6, 0.4, 0xa4a29c)]);
    const ore = merge([box(3, 2.4, 2.6, 0, 0, 0, 0x6c6460), box(0.8, 0.6, 0.8, 0.6, 2.2, 0.3, 0xc27a3a), box(0.6, 0.5, 0.6, -0.8, 1.8, -0.6, 0xd8a050)]);
    const wheat = merge([box(5, 0.5, 3.4, 0, 0, 0, 0xd8b850), box(5, 0.6, 0.3, 0, 0.2, 1.8, 0x8a6a3c)]);
    const geo = { wood: tree, stone: rock, ore, food: wheat, gold: tree };
    const sets = kinds.map((k) => ({ k, inst: new THREE.InstancedMesh(geo[k], this.mat, 420), n: 0 }));
    for (let i = 0; i < 9000; i++) {
      const x = (Math.random() - 0.5) * (this.hw * 2 + 70), z = (Math.random() - 0.5) * (this.hh * 2 + 70);
      const out = Math.max(Math.abs(x) - this.hw, Math.abs(z) - this.hh);
      if (out < 0.5 || out > 30) continue;
      if (z > this.hh - 2) continue; // keep the near side open so nothing hides the clearing
      // the far edge is split into stretches, one per kind of land, left to right
      const t = (Math.atan2(-z, x) + Math.PI) / (2 * Math.PI);
      const set = sets[Math.min(sets.length - 1, Math.floor((1 - t) * sets.length))];
      const cap = set.k === 'wood' ? 420 : set.k === 'gold' ? 60 : 150;
      if (set.n >= cap) continue;
      d.position.set(x, 0, z);
      const sc = 0.7 + Math.random() * 0.8;
      d.scale.set(sc, sc, sc); d.rotation.y = set.k === 'food' ? Math.round(Math.random()) * Math.PI / 2 : Math.random() * 6; d.updateMatrix();
      set.inst.setMatrixAt(set.n++, d.matrix);
    }
    for (const st of sets) { st.inst.count = st.n; st.inst.castShadow = true; this.scene.add(st.inst); }
  }

  private wander(dt: number, t: number) {
    const spots = this.spots!;
    const want = spots.length ? Math.min(40, Math.floor(this.pop)) : 0;
    while (this.free.length < want) { const s = spots[Math.floor(Math.random() * spots.length)]; this.free.push({ x: s.x + (Math.random() - 0.5) * 6, z: s.z + (Math.random() - 0.5) * 6, t: Math.floor(Math.random() * spots.length), v: 3 + Math.random() * 2 }); }
    this.free.length = Math.min(this.free.length, want);
    const d = new THREE.Object3D();
    this.free.forEach((f, i) => {
      const s = spots[f.t % spots.length];
      // each villager works its own side of the building
      const ang = i * 2.4 + 0.6, gx = s.x + Math.cos(ang) * s.r, gz = s.z + Math.sin(ang) * s.r;
      const dx = gx - f.x, dz = gz - f.z, dist = Math.hypot(dx, dz);
      if (dist < 1.5) { if (Math.random() < dt * 0.5) f.t = Math.floor(Math.random() * spots.length); }
      else { f.x += (dx / dist) * f.v * dt; f.z += (dz / dist) * f.v * dt; }
      const busy = dist < 1.5;
      d.position.set(f.x, 0.16 + Math.abs(Math.sin(t * (busy ? 5 : 9) + i)) * (busy ? 0.3 : 0.08), f.z);
      d.rotation.y = busy ? Math.atan2(s.x - f.x, s.z - f.z) : Math.atan2(dx, dz);
      d.scale.setScalar(1.8); // the clearing is seen from further away than city streets
      d.updateMatrix();
      this.walkers.setMatrixAt(i, d.matrix);
    });
    this.walkers.count = this.free.length;
    this.walkers.instanceMatrix.needsUpdate = true;
  }

  /** Builders walk from the town hall to their site, work around it, and go back when it is done. */
  private builders(dt: number, t: number) {
    const sites = this.crewSpots, want = sites.length * 4;
    while (this.crew.length < want) this.crew.push({ x: this.crewHome.x + (Math.random() - 0.5) * 4, z: this.crewHome.z + this.crewHome.r * 0.8, t: this.crew.length, v: 4 + Math.random() * 2 });
    // finished crews walk home and vanish there
    const d = new THREE.Object3D();
    let n = 0;
    this.crew = this.crew.filter((f, i) => {
      const s = sites.length && i < want ? sites[Math.floor(i / 4) % sites.length] : null;
      const ang = i * 1.7 + 0.4;
      const gx = s ? s.x + Math.cos(ang) * s.r : this.crewHome.x, gz = s ? s.z + Math.sin(ang) * s.r : this.crewHome.z + this.crewHome.r * 0.8;
      const dx = gx - f.x, dz = gz - f.z, dist = Math.hypot(dx, dz);
      if (!s && dist < 1.5) return false;
      if (dist > 1.2) { f.x += (dx / dist) * f.v * dt; f.z += (dz / dist) * f.v * dt; }
      const busy = !!s && dist <= 1.2;
      d.position.set(f.x, 0.16 + Math.abs(Math.sin(t * (busy ? 6 : 9) + i)) * (busy ? 0.35 : 0.08), f.z);
      d.rotation.y = busy && s ? Math.atan2(s.x - f.x, s.z - f.z) : Math.atan2(dx, dz);
      d.scale.setScalar(1.5);
      d.updateMatrix();
      if (n < 24) this.crewMesh.setMatrixAt(n++, d.matrix);
      return true;
    });
    this.crewMesh.count = n;
    this.crewMesh.instanceMatrix.needsUpdate = true;
  }

  private walk(dt: number, t: number) {
    const want = this.roadTiles.length < 2 ? 0 : Math.min(60, Math.floor(this.pop / 6) + 2);
    while (this.folk.length < want) { const a = this.roadTiles[Math.floor(Math.random() * this.roadTiles.length)]; this.folk.push({ a, b: a, k: 1, v: 0.9 + Math.random() * 0.6, side: Math.random() < 0.5 ? -1 : 1 }); }
    this.folk.length = Math.min(this.folk.length, want);
    const d = new THREE.Object3D();
    const road = (n: number) => n >= 0 && n < this.occ.length && this.occ[n] === -1;
    this.folk.forEach((f, i) => {
      f.k += dt * f.v;
      if (f.k >= 1) {
        const x = f.b % this.gw;
        const opts = [x > 0 ? f.b - 1 : -1, x < this.gw - 1 ? f.b + 1 : -1, f.b - this.gw, f.b + this.gw].filter(road);
        const fwd = opts.filter((n) => n !== f.a), pool = fwd.length ? fwd : opts;
        const next = pool.length ? pool[Math.floor(Math.random() * pool.length)] : f.b;
        f.a = f.b; f.b = next; f.k = 0;
        if (!road(f.a)) f.a = f.b = this.roadTiles[0];
      }
      const ax = this.wx((f.a % this.gw) + 0.5), az = this.wz(Math.floor(f.a / this.gw) + 0.5), bx = this.wx((f.b % this.gw) + 0.5), bz = this.wz(Math.floor(f.b / this.gw) + 0.5);
      const dx = bx - ax, dz = bz - az;
      d.position.set(ax + dx * f.k + (dz !== 0 ? f.side * 0.6 : 0), 0.16 + Math.abs(Math.sin(t * 9 + i)) * 0.08, az + dz * f.k + (dx !== 0 ? f.side * 0.6 : 0));
      d.rotation.y = Math.atan2(dx, dz);
      d.updateMatrix();
      this.walkers.setMatrixAt(i, d.matrix);
    });
    this.walkers.count = this.folk.length;
    this.walkers.instanceMatrix.needsUpdate = true;
  }

  /** Bring the scene in line with the town and the current selection. */
  sync(town: Town, v: View, outpost = false) {
    this.occ = town.occ;
    this.pop = v.pop;
    if (!outpost) {
      // builders: a few for each site being worked, coming and going from the town hall
      const live = town.bl.filter((b) => (b.left ?? 0) > 0).slice(0, Math.max(0, Math.ceil((v.builders ?? 0) / 4)));
      const at = (b: { x: number; y: number; w: number; h: number }) => ({ x: this.wx(b.x + b.w / 2), z: this.wz(b.y + b.h / 2), r: (Math.max(b.w, b.h) * TILE) / 2 + 1.2 });
      const hall = town.bl.find((b) => b.def === 'townhall');
      this.crewSpots = live.map(at);
      this.crewHome = hall ? at(hall) : { x: 0, z: 0, r: 0 };
    }
    if (outpost) {
      // villagers crowd a construction site; otherwise they work the gatherers and stroll between buildings
      const site = town.bl.find((b) => (b.left ?? 0) > 0);
      const at = (b: { x: number; y: number; w: number; h: number }) => ({ x: this.wx(b.x + b.w / 2), z: this.wz(b.y + b.h / 2), r: (Math.max(b.w, b.h) * TILE) / 2 + 1.2 });
      this.spots = site ? [at(site)] : town.bl.length ? town.bl.map(at) : [{ x: 0, z: 0, r: 2 }];
    }
    // roads
    const d = new THREE.Object3D(), c = new THREE.Color();
    this.roadTiles = [];
    town.occ.forEach((o, i) => { if (o === -1) this.roadTiles.push(i); });
    this.roadTiles.forEach((i, k) => {
      d.position.set(this.wx((i % this.gw) + 0.5), 0.06, this.wz(Math.floor(i / this.gw) + 0.5));
      d.updateMatrix();
      this.roads.setMatrixAt(k, d.matrix);
      this.roads.setColorAt(k, c.setHex(0xa89d86).multiplyScalar(0.92 + ((i * 37) % 9) * 0.02));
    });
    this.roads.count = this.roadTiles.length;
    this.roads.instanceMatrix.needsUpdate = true;
    if (this.roads.instanceColor) this.roads.instanceColor.needsUpdate = true;

    // buildings
    const seen = new Set<number>();
    let walls = false;
    for (const b of town.bl) {
      seen.add(b.id);
      if (b.def === 'walls') walls = true;
      let e = this.built.get(b.id);
      if (this.primed && !e && b.left) this.burst(b.x + b.w / 2, b.y + b.h / 2, 'dust', undefined, Math.max(b.w, b.h) * TILE * 0.5);
      if (b.left) this.sites.add(b.id);
      else if (this.sites.has(b.id)) {
        this.sites.delete(b.id);
        this.burst(b.x + b.w / 2, b.y + b.h / 2, 'done', v.labels?.(b) ?? 'Finished', Math.max(b.w, b.h) * TILE * 0.5);
        this.bounce.set(b.id, { t0: performance.now() / 1000, base: 0 });
      }
      if (!e) {
        const mesh = new THREE.Mesh(buildingModel(b.model ?? BUILDING[b.def]?.model ?? b.def), this.mat);
        const sx = (b.w * TILE) / 9.4, sz = (b.h * TILE) / 9.4;
        mesh.scale.set(sx, (sx + sz) / 2, sz);
        mesh.position.set(this.wx(b.x + b.w / 2), 0, this.wz(b.y + b.h / 2));
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const plate = new THREE.Mesh(new THREE.BoxGeometry(b.w * TILE, 0.1, b.h * TILE), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false }));
        plate.position.set(mesh.position.x, 0.2, mesh.position.z);
        this.scene.add(mesh, plate);
        e = { mesh, plate };
        this.built.set(b.id, e);
      }
      const heat = v.heat?.get(b.id);
      const m = e.plate.material as THREE.MeshBasicMaterial;
      // a moved or turned building follows its record
      e.mesh.position.set(this.wx(b.x + b.w / 2), 0, this.wz(b.y + b.h / 2));
      e.plate.position.set(e.mesh.position.x, 0.2, e.mesh.position.z);
      e.plate.scale.set(1, 1, 1);
      if (Math.abs((e.plate.geometry as THREE.BoxGeometry).parameters.width - b.w * TILE) > 0.01) { e.plate.geometry.dispose(); e.plate.geometry = new THREE.BoxGeometry(b.w * TILE, 0.1, b.h * TILE); }
      e.mesh.visible = v.lifted !== b.id;
      const sx = (b.w * TILE) / 9.4, sz = (b.h * TILE) / 9.4;
      const grow = (b.left && b.total ? 0.12 + 0.88 * (1 - b.left / b.total) : 1) * (1 + 0.22 * ((b.tier ?? 1) - 1));
      e.mesh.scale.set(sx, ((sx + sz) / 2) * grow, sz);
      if (b.def === 'palisade' && !b.left) walls = true;
      e.plate.visible = v.sel === b.id || v.bad.has(b.id) || heat !== undefined || grow < 1;
      if (grow < 1 && v.sel !== b.id) m.color.set(0xe0a040);
      else if (v.sel === b.id) m.color.set(0xffd24a);
      else if (v.bad.has(b.id)) m.color.set(0xe0483a);
      else if (heat !== undefined) m.color.setHSL(0.02 + heat * 0.31, 0.85, 0.5);
    }
    for (const [id, e] of this.built) {
      if (seen.has(id)) continue;
      if (this.primed) this.burst(e.mesh.position.x / TILE + this.gw / 2, e.mesh.position.z / TILE + this.gh / 2, 'dust');
      this.scene.remove(e.mesh, e.plate);
      this.built.delete(id);
      this.sites.delete(id);
    }
    this.primed = true;

    // placement preview and service reach
    const g = v.ghost;
    this.ghost.visible = !!g;
    if (g) {
      this.ghost.scale.set(g.w * TILE, 1, g.h * TILE);
      this.ghost.position.set(this.wx(g.x + g.w / 2), 0.3, this.wz(g.y + g.h / 2));
      (this.ghost.material as THREE.MeshBasicMaterial).color.set(g.ok ? 0x66ff88 : 0xff5a4a);
    }
    const key = g?.model ? `${g.model}:${g.w}x${g.h}` : '';
    if (key !== this.floaterKey) {
      if (this.floater) this.scene.remove(this.floater);
      this.floater = null;
      this.floaterKey = key;
      if (g?.model) {
        this.floater = new THREE.Mesh(buildingModel(g.model), this.floatMat);
        const sx = (g.w * TILE) / 9.4, sz = (g.h * TILE) / 9.4;
        this.floater.scale.set(sx, (sx + sz) / 2, sz);
        this.scene.add(this.floater);
      }
    }
    if (this.floater && g) {
      this.floater.position.set(this.wx(g.x + g.w / 2), 1.6, this.wz(g.y + g.h / 2));
      this.floatMat.emissive.set(g.ok ? 0x123a12 : 0x5a1010);
    }
    const reach = v.reach ?? (g && g.radius ? { x: g.x + g.w / 2, y: g.y + g.h / 2, r: g.radius } : null);
    this.ring.visible = !!reach;
    if (reach) { this.ring.position.set(this.wx(reach.x), 0.5, this.wz(reach.y)); this.ring.scale.set(reach.r * TILE, 1, reach.r * TILE); }

    if (walls && !this.wall) {
      const W = outpost ? 0x8a6038 : STONE, T = outpost ? 0x6b4a2c : DSTONE;
      const parts: THREE.BufferGeometry[] = [box(this.hw * 2 + 6, 4.5, 1.6, 0, 0, -this.hh - 2, W), box(this.hw - 4, 4.5, 1.6, -this.hw / 2 - 4, 0, this.hh + 2, W), box(this.hw - 4, 4.5, 1.6, this.hw / 2 + 4, 0, this.hh + 2, W), box(1.6, 4.5, this.hh * 2 + 6, -this.hw - 2, 0, 0, W), box(1.6, 4.5, this.hh * 2 + 6, this.hw + 2, 0, 0, W)];
      for (const x of [-this.hw - 2, this.hw + 2]) for (const z of [-this.hh - 2, this.hh + 2]) parts.push(box(5, 8, 5, x, 0, z, T), cone(4.2, 3.6, x, 8, z, outpost ? 0x8a6038 : RED));
      this.wall = new THREE.Mesh(merge(parts), this.mat);
      this.wall.castShadow = true;
      this.scene.add(this.wall);
    } else if (!walls && this.wall) { this.scene.remove(this.wall); this.wall = null; }
  }

  /** A puff of dust (placing, moving, bulldozing) or a golden burst with a label (finished). */
  burst(tx: number, ty: number, kind: 'dust' | 'done', label?: string, size = 4) {
    const x = this.wx(tx), z = this.wz(ty);
    const n = kind === 'done' ? 30 : 22;
    for (let i = 0; i < n; i++) {
      const col = kind === 'done' ? (i % 3 ? 0xffd45a : 0xfff2b0) : (i % 2 ? 0xc8b48c : 0x9c8a68);
      const m = new THREE.Mesh(this.bitGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true }));
      const a = Math.random() * Math.PI * 2, sp = (kind === 'done' ? 6 : 4) + Math.random() * 4;
      m.position.set(x + Math.cos(a) * size * 0.4, 0.5 + Math.random() * 1.5, z + Math.sin(a) * size * 0.4);
      m.scale.setScalar(kind === 'done' ? 0.5 + Math.random() * 0.4 : 0.8 + Math.random() * 1.2);
      this.scene.add(m);
      this.fx.push({ obj: m, v: new THREE.Vector3(Math.cos(a) * sp, (kind === 'done' ? 9 : 3) + Math.random() * 4, Math.sin(a) * sp), life: 0, max: kind === 'done' ? 1.3 : 0.9, kind: 'bit' });
    }
    const ring = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: kind === 'done' ? 0xffd45a : 0xe8dcc0, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.4, z); ring.scale.setScalar(size * 0.6);
    this.scene.add(ring);
    this.fx.push({ obj: ring, v: new THREE.Vector3(size * 1.5, 0, 0), life: 0, max: 0.8, kind: 'ring' });
    if (label) {
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 96;
      const c = cv.getContext('2d')!;
      c.font = '700 40px Cinzel, Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 8; c.strokeStyle = '#0c181e'; c.strokeText(label, 256, 48);
      c.fillStyle = kind === 'done' ? '#ffd968' : '#f3ead6'; c.fillText(label, 256, 48);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
      sp.scale.set(20, 3.75, 1); sp.position.set(x, 9, z); sp.renderOrder = 10;
      this.scene.add(sp);
      this.fx.push({ obj: sp, v: new THREE.Vector3(0, 2.2, 0), life: 0, max: 2.6, kind: 'text' });
    }
  }

  private tickFx(dt: number, t: number) {
    this.fx = this.fx.filter((f) => {
      f.life += dt;
      const k = f.life / f.max;
      const mat = (f.obj as THREE.Mesh).material as THREE.Material & { opacity: number };
      if (k >= 1) { this.scene.remove(f.obj); mat.dispose(); if (f.kind === 'text') ((f.obj as THREE.Sprite).material as THREE.SpriteMaterial).map?.dispose(); return false; }
      if (f.kind === 'bit') { f.v.y -= 22 * dt; f.obj.position.addScaledVector(f.v, dt); if (f.obj.position.y < 0.2) { f.obj.position.y = 0.2; f.v.multiplyScalar(0.5); } f.obj.rotation.x += dt * 6; mat.opacity = 1 - k * k; }
      else if (f.kind === 'ring') { f.obj.scale.setScalar(f.v.x * (0.4 + 0.6 * Math.sqrt(k))); mat.opacity = 1 - k; }
      else { f.obj.position.addScaledVector(f.v, dt); mat.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3; }
      return true;
    });
    // a finished building gives a little bounce
    for (const [id, bo] of this.bounce) {
      const e = this.built.get(id), age = t - bo.t0;
      if (!e || age > 0.9) { if (e) e.mesh.scale.y = bo.base; this.bounce.delete(id); continue; }
      if (!bo.base) bo.base = e.mesh.scale.y;
      e.mesh.scale.y = bo.base * (1 + Math.sin(age * 14) * 0.22 * (1 - age / 0.9));
    }
  }

  /** Swing the camera to a tile. */
  focus(tx: number, ty: number) { this.rig.tx = this.wx(tx); this.rig.tz = this.wz(ty); }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.rig.dispose();
    this.disposeR();
  }
}
