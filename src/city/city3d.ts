// Low-poly 3D city: a grid of plots with procedural buildings.
import * as THREE from 'three';
import { GRID_H, GRID_W, type Biome } from '../game/data';
import type { Building } from '../game/state';
import { CameraRig, addLights, box, cone, cyl, lowPolyMat, makeRenderer, merge } from '../ui/three-util';
import { buildingModel } from './buildings';

const P = 10;
const cellX = (i: number) => ((i % GRID_W) - (GRID_W - 1) / 2) * P;
const cellZ = (i: number) => (Math.floor(i / GRID_W) - (GRID_H - 1) / 2) * P;

const BIOME: Record<Biome, { ground: number; plot: number; sky: number; tree: number; trees: number; peaks: number }> = {
  plains: { ground: 0x6f9a4c, plot: 0x86ad5a, sky: 0xa9cbe6, tree: 0x3d7a40, trees: 90, peaks: 0 },
  forest: { ground: 0x4c7f45, plot: 0x6a9a55, sky: 0x9cc4d6, tree: 0x2c6636, trees: 260, peaks: 0 },
  mountain: { ground: 0x7d8672, plot: 0x97a087, sky: 0xb4c6d8, tree: 0x44694a, trees: 60, peaks: 14 },
  snow: { ground: 0xdfe7ee, plot: 0xcfdbe4, sky: 0xc9d8e6, tree: 0x4b7566, trees: 70, peaks: 10 },
  desert: { ground: 0xd6b877, plot: 0xe2c98c, sky: 0xe6d3a8, tree: 0x7b9a4a, trees: 16, peaks: 4 },
  swamp: { ground: 0x5d7350, plot: 0x768a5c, sky: 0x9fb3a6, tree: 0x3f5c3a, trees: 150, peaks: 0 },
  badlands: { ground: 0xa87c56, plot: 0xbb9166, sky: 0xdcc0a0, tree: 0x6a7a3c, trees: 24, peaks: 8 },
  coast: { ground: 0x86ad62, plot: 0x9cbf70, sky: 0xa6d2ea, tree: 0x3f8048, trees: 70, peaks: 0 },
};

const STONE = 0xa4a29c, DSTONE = 0x74767c, RED = 0xb0503c;

export class CityScene {
  rig: CameraRig;
  onTap: (idx: number | null) => void = () => {};
  /** Drag-painting (roads): return true when the drag was used. */
  onPaint: ((idx: number) => boolean) | null = null;
  private scene = new THREE.Scene();
  private renderer: THREE.WebGLRenderer;
  private disposeR: () => void;
  private tiles: THREE.InstancedMesh;
  private built: (THREE.Mesh | null)[] = new Array(GRID_W * GRID_H).fill(null);
  private defs: (string | null)[] = new Array(GRID_W * GRID_H).fill(null);
  private mat = lowPolyMat();
  private wall: THREE.Mesh | null = null;
  private raf = 0;
  private plotColor: THREE.Color;
  private walkers!: THREE.InstancedMesh;
  private roads: number[] = [];
  private folk: { a: number; b: number; k: number; v: number; side: number }[] = [];
  private pop = 0;

  constructor(canvas: HTMLCanvasElement, biome: Biome) {
    const b = BIOME[biome];
    this.plotColor = new THREE.Color(b.plot);
    this.rig = new CameraRig(canvas, { dist: 172, pitch: 0.95, z: 2, minDist: 30, maxDist: 260, bounds: 70, boundsZ: 55 });
    const r = makeRenderer(canvas, this.rig);
    this.renderer = r.renderer;
    this.disposeR = r.dispose;
    this.scene.background = new THREE.Color(b.sky);
    this.scene.fog = new THREE.Fog(b.sky, 260, 620);
    const sun = addLights(this.scene);
    // the city is small enough for real shadows
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -95; sc.right = 95; sc.top = 80; sc.bottom = -80; sc.near = 10; sc.far = 420;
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
      sea.position.set(0, -0.2, 320);
      this.scene.add(sea);
    }

    this.tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(P - 0.7, 0.4, P - 0.7), new THREE.MeshLambertMaterial({ flatShading: true }), GRID_W * GRID_H);
    const d = new THREE.Object3D();
    for (let i = 0; i < GRID_W * GRID_H; i++) {
      d.position.set(cellX(i), -0.2, cellZ(i));
      d.updateMatrix();
      this.tiles.setMatrixAt(i, d.matrix);
      this.tiles.setColorAt(i, this.plotColor);
    }
    this.tiles.receiveShadow = true;
    this.scene.add(this.tiles);

    // scenery
    const hw = (GRID_W * P) / 2 + 10, hh = (GRID_H * P) / 2 + 10;
    const tree = merge([cyl(0.6, 3, 0, 0, 0, 0x6b4a2c, 5), cone(3.4, 7, 0, 2.4, 0, b.tree, 6, 0), cone(2.4, 5, 0, 6.4, 0, b.tree, 6, 0.5)]);
    const trees = new THREE.InstancedMesh(tree, this.mat, Math.max(1, b.trees));
    let n = 0;
    for (let i = 0; i < 6000 && n < b.trees; i++) {
      const x = (Math.random() - 0.5) * 520, z = (Math.random() - 0.5) * 460;
      if (Math.abs(x) < hw + 4 && Math.abs(z) < hh + 4) continue;
      if (biome === 'coast' && z > 70) continue;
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

    // townsfolk walking the roads
    this.walkers = new THREE.InstancedMesh(merge([box(0.5, 0.75, 0.36, 0, 0.42, 0, 0xffffff), box(0.2, 0.42, 0.22, -0.13, 0, 0, 0x5a4a3c), box(0.2, 0.42, 0.22, 0.13, 0, 0, 0x5a4a3c), box(0.32, 0.32, 0.32, 0, 1.18, 0, 0xe6c2a0)]), lowPolyMat(), 48);
    this.walkers.count = 0;
    this.walkers.castShadow = true;
    this.walkers.frustumCulled = false;
    for (let i = 0; i < 48; i++) this.walkers.setColorAt(i, new THREE.Color().setHSL(Math.random(), 0.45, 0.55));
    this.scene.add(this.walkers);
    if (b.peaks) {
      const parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < b.peaks; i++) {
        const a = Math.PI * (0.15 + (0.7 * i) / b.peaks) + Math.random() * 0.1;
        const rad = 230 + Math.random() * 90, h = 70 + Math.random() * 90;
        const x = Math.cos(a) * rad * 1.3, z = Math.sin(a) * rad;
        parts.push(cone(50 + Math.random() * 40, h, x, -2, z, biome === 'badlands' ? 0x9a6a4a : biome === 'desert' ? 0xc49a5a : 0x7c8088, 5, Math.random() * 3));
        if (biome === 'mountain' || biome === 'snow') parts.push(cone(18, h * 0.3, x, h * 0.72, z, 0xf2f5f8, 5, Math.random() * 3));
      }
      this.scene.add(new THREE.Mesh(merge(parts), this.mat));
    }

    const cellAt = (x: number, z: number) => {
      const cx = Math.round(x / P + (GRID_W - 1) / 2), cz = Math.round(z / P + (GRID_H - 1) / 2);
      return cx >= 0 && cz >= 0 && cx < GRID_W && cz < GRID_H ? cz * GRID_W + cx : null;
    };
    this.rig.onTap = (x, z) => this.onTap(cellAt(x, z));
    this.rig.onDrag = (x, z) => { const i = cellAt(x, z); return !!this.onPaint && i !== null && this.onPaint(i); };
    let last = performance.now();
    const loop = (now: number) => {
      if (document.hidden) { last = now; this.raf = requestAnimationFrame(loop); return; }
      this.walk(Math.min(0.1, (now - last) / 1000), now / 1000);
      this.rig.update(Math.min(0.1, (now - last) / 1000));
      last = now;
      this.renderer.render(this.scene, this.rig.cam);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private walk(dt: number, t: number) {
    const want = this.roads.length < 2 ? 0 : Math.min(48, Math.floor(this.pop / 14) + 2);
    while (this.folk.length < want) { const a = this.roads[Math.floor(Math.random() * this.roads.length)]; this.folk.push({ a, b: a, k: 1, v: 0.25 + Math.random() * 0.2, side: Math.random() < 0.5 ? -1 : 1 }); }
    this.folk.length = Math.min(this.folk.length, want);
    const d = new THREE.Object3D();
    this.folk.forEach((f, i) => {
      f.k += dt * f.v;
      if (f.k >= 1) {
        const x = f.b % GRID_W;
        const opts = [f.b - 1, f.b + 1, f.b - GRID_W, f.b + GRID_W].filter((n, j) => this.defs[n] === 'road' && !(j === 0 && x === 0) && !(j === 1 && x === GRID_W - 1));
        const fwd = opts.filter((n) => n !== f.a);
        const next = (fwd.length ? fwd : opts)[Math.floor(Math.random() * Math.max(1, (fwd.length ? fwd : opts).length))] ?? f.b;
        f.a = f.b; f.b = next; f.k = 0;
        if (this.defs[f.a] !== 'road') { f.a = f.b = this.roads[0]; }
      }
      const ax = cellX(f.a), az = cellZ(f.a), bx = cellX(f.b), bz = cellZ(f.b);
      const dx = bx - ax, dz = bz - az;
      d.position.set(ax + dx * f.k + (dz !== 0 ? f.side * 2.2 : 0), 0.24 + Math.abs(Math.sin(t * 9 + i)) * 0.08, az + dz * f.k + (dx !== 0 ? f.side * 2.2 : 0));
      d.rotation.y = Math.atan2(dx, dz);
      d.updateMatrix();
      this.walkers.setMatrixAt(i, d.matrix);
    });
    this.walkers.count = this.folk.length;
    this.walkers.instanceMatrix.needsUpdate = true;
  }

  /** Sync meshes with the grid. Houses grow a little as they fill. */
  setGrid(grid: (Building | null)[]) {
    let walls = false;
    this.roads = [];
    this.pop = 0;
    grid.forEach((b, i) => { if (b?.def === 'road') this.roads.push(i); this.pop += b?.pop ?? 0; });
    grid.forEach((b, i) => {
      const def = b?.def ?? null;
      if (def === 'walls') walls = true;
      if (def === this.defs[i]) return;
      if (this.built[i]) { this.scene.remove(this.built[i]!); this.built[i] = null; }
      if (def) {
        const m = new THREE.Mesh(buildingModel(def), this.mat);
        m.position.set(cellX(i), 0, cellZ(i));
        m.castShadow = def !== 'road';
        m.receiveShadow = true;
        this.scene.add(m);
        this.built[i] = m;
      }
      this.defs[i] = def;
    });
    if (walls && !this.wall) {
      const hw = (GRID_W * P) / 2 + 4, hh = (GRID_H * P) / 2 + 4;
      const parts: THREE.BufferGeometry[] = [box(hw * 2, 5, 2, 0, 0, -hh, STONE), box(hw * 2, 5, 2, 0, 0, hh, STONE), box(2, 5, hh * 2, -hw, 0, 0, STONE), box(2, 5, hh * 2, hw, 0, 0, STONE)];
      for (const x of [-hw, hw]) for (const z of [-hh, hh]) parts.push(box(6, 9, 6, x, 0, z, DSTONE), cone(5, 4, x, 9, z, RED));
      this.wall = new THREE.Mesh(merge(parts), this.mat);
      this.wall.castShadow = true;
      this.scene.add(this.wall);
    } else if (!walls && this.wall) { this.scene.remove(this.wall); this.wall = null; }
  }

  /** Tint plots: `free` = can build here, `reach` = inside the service radius, `sel` = selected. */
  setHighlight(free: boolean, reach: Set<number>, sel: number | null, bad: Set<number>, heat: Map<number, number> | null) {
    const c = new THREE.Color();
    for (let i = 0; i < GRID_W * GRID_H; i++) {
      c.copy(this.plotColor);
      if (this.defs[i]) c.multiplyScalar(0.8);
      else if (free) c.lerp(new THREE.Color(0xfff2a8), 0.45);
      if (reach.has(i)) c.lerp(new THREE.Color(0x58b8ff), 0.55);
      if (bad.has(i)) c.set(0xd8504a);
      const h = heat?.get(i);
      if (h !== undefined) c.setHSL(0.02 + h * 0.31, 0.8, 0.52);
      if (sel === i) c.set(0xffd24a);
      this.tiles.setColorAt(i, c);
    }
    this.tiles.instanceColor!.needsUpdate = true;
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.rig.dispose();
    this.disposeR();
  }
}
