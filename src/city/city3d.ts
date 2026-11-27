// Low-poly 3D city: a grid of plots with procedural buildings.
import * as THREE from 'three';
import { GRID_H, GRID_W, type Biome } from '../game/data';
import type { Building } from '../game/state';
import { CameraRig, addLights, box, cone, cyl, gem, lowPolyMat, makeRenderer, merge } from '../ui/three-util';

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

const W = 0xe9dcc0, RED = 0xa8483a, STONE = 0x9a9a98, DSTONE = 0x6f7075, TIMBER = 0x7a5534, THATCH = 0xc9a24e, LEAF = 0x3f8a48, DLEAF = 0x2d6b3a;

const MODELS: Record<string, () => THREE.BufferGeometry[]> = {
  road: () => [box(P, 0.3, P, 0, 0, 0, 0xa3977f), box(P * 0.5, 0.34, P * 0.5, 0, 0, 0, 0xb3a78e)],
  cottage: () => [
    box(3.4, 2.2, 3, -2, 0, -1.6, W), cone(3, 2, -2, 2.2, -1.6, RED), box(3, 2, 3.2, 2, 0, 1.4, W), cone(2.9, 1.9, 2, 2, 1.4, 0x8c5a3a),
    box(2.6, 1.8, 2.6, 2.2, 0, -2.4, 0xd9c7a2), cone(2.4, 1.6, 2.2, 1.8, -2.4, RED), box(0.5, 1.2, 0.5, -3, 2.4, -1.6, DSTONE), box(3, 0.15, 2.4, -2, 0, 2.4, 0x7fa650),
  ],
  treehouse: () => [
    cyl(0.7, 5, -1.8, 0, -1, TIMBER, 6), cone(3.4, 4.4, -1.8, 4, -1, DLEAF, 7, 0), cone(2.5, 3.4, -1.8, 6.6, -1, LEAF, 7, 0.4), box(2, 1.3, 2, -1.8, 2.6, -1, 0xd8c08a),
    cyl(0.6, 4, 2.2, 0, 1.8, TIMBER, 6), cone(2.9, 4, 2.2, 3.2, 1.8, LEAF, 7, 0), cone(2, 3, 2.2, 5.6, 1.8, 0x58a860, 7, 0.4), box(1.7, 1.1, 1.7, 2.2, 2, 1.8, 0xd8c08a),
    cone(1.6, 2.6, 2.8, 0, -2.8, DLEAF, 6, 0),
  ],
  stonehall: () => [
    box(7, 3, 5, 0, 0, 0, STONE), box(7.6, 0.7, 5.6, 0, 3, 0, DSTONE), cone(4.6, 1.8, 0, 3.7, 0, 0x5d6068, 4, Math.PI / 4), box(1.4, 2, 0.4, 0, 0, 2.6, 0x4a3524),
    box(1, 2.4, 1, 2.6, 3.4, -1.4, DSTONE), box(1.2, 1.2, 1.2, -3.2, 0, 3, 0x8a8c90),
  ],
  longhouse: () => [
    box(7.4, 2, 3.4, 0, 0, 0, 0x6e4a2e), part2(7.8, 2.2, 0, 2, 0, 0x7c3a2c), cone(0.3, 1.8, -3.9, 2.2, 0, 0xf0ead8, 5, 0), cone(0.3, 1.8, 3.9, 2.2, 0, 0xf0ead8, 5, 0),
    box(0.3, 2.6, 0.3, -3, 0, 2.8, TIMBER), box(0.3, 2.6, 0.3, 3, 0, 2.8, TIMBER), gem(0.6, -3, 3, 2.8, 0xd8d2c0), gem(0.6, 3, 3, 2.8, 0xd8d2c0), cyl(0.9, 0.3, 0, 0, 3.2, 0x3a3230, 7),
  ],
  burrow: () => [
    cone(2.6, 2, -2, 0, -1.6, 0x6f8a45, 7, 0), box(0.9, 1, 0.5, -2, 0, 0.5, 0x3a2a1c), cone(2.2, 1.7, 2, 0, -2, 0x7d9550, 7, 0), box(0.8, 0.9, 0.5, 2, 0, -0.2, 0x3a2a1c),
    cone(2.4, 1.9, 1.2, 0, 2.2, 0x66803f, 7, 0), box(0.8, 0.9, 0.5, -0.6, 0, 2.6, 0x3a2a1c), box(0.2, 1.6, 0.2, -3.2, 0, 2.6, TIMBER), box(0.9, 0.6, 0.1, -3.2, 1.4, 2.6, 0xc8b040),
  ],
  tavern: () => [
    box(5.4, 3, 4.4, 0, 0, 0, 0xd8c79e), box(5.6, 0.3, 4.6, 0, 1.5, 0, TIMBER), cone(4.4, 2.8, 0, 3, 0, 0xc06a2c), box(0.8, 1.6, 0.8, 1.6, 3.8, -0.8, DSTONE),
    box(0.2, 3, 0.2, -3.4, 0, 2.6, TIMBER), box(1.2, 0.8, 0.12, -2.9, 2.2, 2.6, 0xd8a83a), cyl(0.6, 0.9, 3.4, 0, 2.8, 0x8a5a30, 7), cyl(0.6, 0.9, 2.4, 0, 3.4, 0x8a5a30, 7),
  ],
  temple: () => [
    box(4.6, 4, 6.4, 0, 0, 0, 0xf1ede2), cone(3.6, 2.2, 0, 4, 0.8, 0x4a6da0), box(2, 7, 2, 0, 0, -2.4, 0xe6e0d0), cone(1.8, 3.6, 0, 7, -2.4, 0xd8b23a),
    box(6, 0.4, 7.6, 0, 0, 0, STONE), cyl(0.3, 3, -2.6, 0.4, 3.4, 0xf1ede2, 6), cyl(0.3, 3, 2.6, 0.4, 3.4, 0xf1ede2, 6),
  ],
  grove: () => [
    cyl(2.4, 0.3, 0, 0, 0, 0x8fb3c8, 10), cyl(2, 0.36, 0, 0, 0, 0x6fd0f0, 10), cone(1.6, 4.4, -3, 0, -3, DLEAF, 6, 0), cone(1.7, 5, 3, 0, -2.8, LEAF, 6, 0),
    cone(1.5, 4, -3, 0, 3, LEAF, 6, 0), cone(1.6, 4.6, 3.1, 0, 3, DLEAF, 6, 0), gem(0.7, 0, 2.2, 0, 0xcff6ff), box(0.5, 1.6, 0.5, 0, 0.3, 0, 0xdfe6ea),
  ],
  arena: () => [
    cyl(4.2, 1.8, 0, 0, 0, 0xb09a72, 10), cyl(3.2, 1.9, 0, 0, 0, 0x8a5a3c, 10), cyl(3.2, 0.5, 0, 1.45, 0, 0xd9c08a, 10),
    box(0.4, 3.6, 0.4, -4, 0, -4, TIMBER), box(0.4, 3.6, 0.4, 4, 0, -4, TIMBER), box(0.4, 3.6, 0.4, -4, 0, 4, TIMBER), box(0.4, 3.6, 0.4, 4, 0, 4, TIMBER),
    box(1.4, 0.9, 0.1, -4, 2.6, -4, RED), box(1.4, 0.9, 0.1, 4, 2.6, 4, RED),
  ],
  magetower: () => [
    cyl(2, 8, 0, 0, 0, 0x7a6aa8, 7, 1.5), cyl(2.3, 1, 0, 8, 0, 0x5d4f8a, 7), cone(2.6, 3.6, 0, 9, 0, 0x3d5fb0, 7, 0), gem(0.8, 0, 14, 0, 0x9ff0ff),
    box(2.4, 2, 2.4, 2.8, 0, 2, 0xa79ac8), cone(2, 1.6, 2.8, 2, 2, 0x3d5fb0),
  ],
  market: () => [
    box(2.6, 1.2, 2, -2.4, 0, -2, TIMBER), cone(2.4, 1.6, -2.4, 2.2, -2, 0xd04a3a), box(2.6, 1.2, 2, 2.4, 0, -2, TIMBER), cone(2.4, 1.6, 2.4, 2.2, -2, 0x3a7fd0),
    box(2.6, 1.2, 2, 0, 0, 2.2, TIMBER), cone(2.4, 1.6, 0, 2.2, 2.2, 0xe0b83a), box(0.9, 0.8, 0.9, -3.2, 0, 2.6, 0xb08a50), box(0.9, 0.8, 0.9, 3.2, 0, 2.4, 0xb08a50),
    ...[-3.4, -1.4, 1.4, 3.4].map((x) => box(0.16, 2.2, 0.16, x, 0, -1.1, 0x5a4030)),
  ],
  farm: () => [
    box(8.6, 0.25, 4, 0, 0, 2.2, 0xd9c04a), ...[-3.5, -2.1, -0.7, 0.7, 2.1, 3.5].map((x) => box(0.5, 0.5, 3.8, x, 0.2, 2.2, 0xb8a030)),
    box(3.2, 2.4, 2.8, -2.4, 0, -2.4, 0xa8483a), cone(2.8, 1.6, -2.4, 2.4, -2.4, 0x6a3a2c), cyl(1, 3.4, 2.4, 0, -2.6, 0xcfc6b0, 7), cone(1.2, 1.2, 2.4, 3.4, -2.6, 0x8a5a3a, 7, 0),
  ],
  mine: () => [
    cone(4.4, 6, 0, 0, -1.2, 0x7b7d82, 6, 0.3), cone(2.8, 3.8, 2.8, 0, 1, 0x8d8f94, 5, 0.9), box(1.8, 1.9, 1.2, -0.6, 0, 2.2, 0x2a2420), box(2.2, 0.3, 1.4, -0.6, 1.9, 2.2, TIMBER),
    box(1.3, 0.8, 0.9, -3, 0.2, 3.2, 0x5a4a3a), gem(0.5, -3, 1.3, 3.2, 0xc8d0e0), box(0.2, 0.2, 3.4, -1.8, 0, 3.4, 0x4a4038),
  ],
  barracks: () => [
    box(7, 2.6, 4.4, 0, 0, -1, 0x7d8894), box(7.4, 0.5, 4.8, 0, 2.6, -1, 0x5a646e), ...[-3, -1, 1, 3].map((x) => box(0.8, 0.6, 0.8, x, 3.1, -3, 0x5a646e)),
    box(0.2, 4.4, 0.2, -3.6, 0, 2.8, TIMBER), box(1.6, 1, 0.1, -2.7, 3.2, 2.8, 0x3a6fd0), box(0.3, 1.6, 0.3, 1, 0, 3, TIMBER), box(1, 0.3, 0.3, 1, 1.1, 3, TIMBER),
    box(0.3, 1.6, 0.3, 3, 0, 3, TIMBER), box(1, 0.3, 0.3, 3, 1.1, 3, TIMBER),
  ],
  range: () => [
    box(3.6, 2.2, 2.6, -2.4, 0, -2.6, 0xc8b48a), cone(3, 1.4, -2.4, 2.2, -2.6, 0x4f7a4a), ...[-1.2, 1.2, 3.4].map((x) => box(0.2, 1.6, 0.2, x, 0, 3.2, TIMBER)),
    ...[-1.2, 1.2, 3.4].map((x) => part3(x, 0xf0ead8)), ...[-1.2, 1.2, 3.4].map((x) => part3(x, 0xd04a3a, 0.45, 0.16)), box(8.4, 0.12, 0.3, 0, 0, -0.6, 0x9a8460),
  ],
  stables: () => [
    box(7, 2.2, 3.4, 0, 0, -2, 0x8a6238), cone(5, 1.8, 0, 2.2, -2, THATCH, 4, Math.PI / 4), box(1.2, 1.5, 0.3, -2, 0, -0.2, 0x3a2a1c), box(1.2, 1.5, 0.3, 2, 0, -0.2, 0x3a2a1c),
    box(8, 0.2, 0.2, 0, 1, 3.6, TIMBER), box(0.2, 0.2, 4, -4, 1, 1.6, TIMBER), box(0.2, 0.2, 4, 4, 1, 1.6, TIMBER), ...[-4, -2, 0, 2, 4].map((x) => box(0.3, 1.3, 0.3, x, 0, 3.6, TIMBER)),
    box(0.7, 0.8, 1.6, 1, 0.7, 1.8, 0x8d6a4a), box(0.4, 0.8, 0.5, 1, 1.3, 2.6, 0x8d6a4a),
  ],
  forge: () => [
    box(4.6, 3, 4.2, -0.8, 0, -0.6, 0x55504c), cone(3.8, 1.8, -0.8, 3, -0.6, 0x3a3634), box(1.3, 6, 1.3, 1.8, 0, -2, 0x6a625c), box(1.6, 0.5, 1.6, 1.8, 6, -2, 0x3a3634),
    box(1.6, 1.2, 0.3, -0.8, 0.3, 1.6, 0xff8a2a), box(1.4, 0.7, 0.9, 3, 0, 2.4, 0x3a3a40), box(0.8, 0.4, 1.4, 3, 0.7, 2.4, 0x55555c),
  ],
  runesmith: () => [
    box(5, 3.4, 5, 0, 0, 0, 0x4a5568), box(5.6, 0.6, 5.6, 0, 3.4, 0, 0x364052), cone(3.6, 2.4, 0, 4, 0, 0x2c3a52), gem(1, 0, 8, 0, 0x5ff0ff),
    box(0.5, 2.6, 0.5, -3.4, 0, 3.4, 0x364052), gem(0.5, -3.4, 3.3, 3.4, 0x5ff0ff), box(0.5, 2.6, 0.5, 3.4, 0, 3.4, 0x364052), gem(0.5, 3.4, 3.3, 3.4, 0x5ff0ff), box(1.6, 0.2, 0.3, 0, 1.6, 2.6, 0x5ff0ff),
  ],
  walls: () => [
    box(5, 7, 5, 0, 0, 0, STONE), box(5.8, 1, 5.8, 0, 7, 0, DSTONE), ...[-2.2, 2.2].flatMap((x) => [-2.2, 2.2].map((z) => box(1.2, 1, 1.2, x, 8, z, DSTONE))),
    box(2, 3, 0.4, 0, 0, 2.6, 0x4a3524), box(0.2, 3, 0.2, 0, 8, 0, TIMBER), box(1.8, 1.1, 0.1, 0.9, 10, 0, 0x3a6fd0),
  ],
};

// a ridge roof and archery targets need rotations the simple helpers do not cover
function part2(w: number, h: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry {
  const g = cone(1, h, 0, 0, 0, color, 4, Math.PI / 4);
  g.scale(w / 1.414, 1, 4 / 1.414);
  g.translate(x, y, z);
  return g;
}
function part3(x: number, color: number, r = 0.9, d = 0.12): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r, r, d, 10);
  g.rotateX(Math.PI / 2);
  g.translate(x, 1.9, 3.2 + d);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
function modelOf(def: string): THREE.BufferGeometry {
  let g = geoCache.get(def);
  if (!g) { g = merge((MODELS[def] ?? MODELS.cottage)()); geoCache.set(def, g); }
  return g;
}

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

  constructor(canvas: HTMLCanvasElement, biome: Biome) {
    const b = BIOME[biome];
    this.plotColor = new THREE.Color(b.plot);
    this.rig = new CameraRig(canvas, { dist: 172, pitch: 0.95, z: 2, minDist: 30, maxDist: 260, bounds: 70, boundsZ: 55 });
    const r = makeRenderer(canvas, this.rig);
    this.renderer = r.renderer;
    this.disposeR = r.dispose;
    this.scene.background = new THREE.Color(b.sky);
    this.scene.fog = new THREE.Fog(b.sky, 260, 620);
    addLights(this.scene);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshLambertMaterial({ color: b.ground }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.3;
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
    this.scene.add(trees);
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
      this.rig.update(Math.min(0.1, (now - last) / 1000));
      last = now;
      this.renderer.render(this.scene, this.rig.cam);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** Sync meshes with the grid. Houses grow a little as they fill. */
  setGrid(grid: (Building | null)[]) {
    let walls = false;
    grid.forEach((b, i) => {
      const def = b?.def ?? null;
      if (def === 'walls') walls = true;
      if (def === this.defs[i]) return;
      if (this.built[i]) { this.scene.remove(this.built[i]!); this.built[i] = null; }
      if (def) {
        const m = new THREE.Mesh(modelOf(def), this.mat);
        m.position.set(cellX(i), 0, cellZ(i));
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
