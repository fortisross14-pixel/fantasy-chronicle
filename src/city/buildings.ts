// Low-poly building models for the city view, composed from a small kit of houses and props.
import * as THREE from 'three';
import { box, cone, cyl, gem, merge } from '../ui/three-util';

type G = THREE.BufferGeometry;

const C = {
  plaster: 0xeadfc6, cream: 0xf3ead6, stone: 0xa4a29c, dstone: 0x74767c, timber: 0x6e4a2c, dtimber: 0x4a3220, door: 0x4a3524,
  tile: 0xb0503c, tile2: 0x8c5a3a, slate: 0x55606e, thatch: 0xc9a24e, glass: 0xffd98a, dglass: 0x2c3a4a,
  leaf: 0x3f8a48, dleaf: 0x2d6b3a, lleaf: 0x5aa860, grass: 0x7fa650, dirt: 0x8a6f4c, gold: 0xe0b84a, water: 0x6fd0f0, iron: 0x4a4d55,
  red: 0xc0483a, blue: 0x3a6fd0, hay: 0xd9c04a, canvas: 0xe8dcc0,
};

function colored(g: G, color: number): G {
  const c = new THREE.Color(color), n = g.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

/** Gable roof: triangular prism with its ridge along x (or z when `turn`), base at y. */
function gable(w: number, h: number, d: number, x: number, y: number, z: number, color: number, turn = false): G {
  const hw = w / 2, hd = d / 2;
  const A = [-hw, 0, hd], B = [hw, 0, hd], Cc = [hw, 0, -hd], D = [-hw, 0, -hd], E = [-hw, h, 0], F = [hw, h, 0];
  const tris = [A, B, F, A, F, E, Cc, D, E, Cc, E, F, D, A, E, B, Cc, F, A, D, Cc, A, Cc, B];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tris.flat()), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(tris.length * 2), 2));
  g.computeVertexNormals();
  if (turn) g.rotateY(Math.PI / 2);
  g.translate(x, y, z);
  return colored(g, color);
}

interface HouseOpts { wall?: number; roof?: number; base?: number; frame?: boolean; chimney?: boolean; turn?: boolean; door?: boolean; roofH?: number; lit?: boolean }
/** A house: stone footing, walls, gable roof with overhang, door, windows. `turn` puts the ridge along z. */
function house(w: number, h: number, d: number, x: number, z: number, o: HouseOpts = {}): G[] {
  const wall = o.wall ?? C.plaster, roof = o.roof ?? C.tile, p: G[] = [];
  const rw = o.turn ? d : w, rd = o.turn ? w : d, rh = o.roofH ?? Math.min(rd * 0.55, 2.6);
  p.push(box(w + 0.2, 0.35, d + 0.2, x, 0, z, o.base ?? C.stone), box(w, h, d, x, 0.35, z, wall));
  p.push(gable(rw + 0.7, rh, rd + 0.6, x, h + 0.35, z, roof, o.turn));
  p.push(gable(rw + 0.72, 0.18, rd + 0.62, x, h + 0.3, z, C.dtimber, o.turn));
  const win = o.lit === false ? C.dglass : C.glass;
  if (o.frame) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(box(0.16, h, 0.16, x + sx * (w / 2 - 0.02), 0.35, z + sz * (d / 2 - 0.02), C.timber));
    p.push(box(w + 0.06, 0.14, d + 0.06, x, 0.35 + h * 0.5, z, C.timber));
  }
  if (o.door !== false) p.push(box(0.7, 1.15, 0.1, x - w * 0.18, 0.35, z + d / 2 + 0.02, C.door), box(0.86, 0.1, 0.14, x - w * 0.18, 1.5, z + d / 2 + 0.02, C.timber));
  p.push(box(0.55, 0.55, 0.08, x + w * 0.24, 0.35 + h * 0.45, z + d / 2 + 0.02, win));
  if (h > 2.6) p.push(box(0.5, 0.5, 0.08, x - w * 0.2, 0.35 + h * 0.62, z + d / 2 + 0.02, win));
  p.push(box(0.08, 0.55, 0.55, x + w / 2 + 0.02, 0.35 + h * 0.45, z, win), box(0.08, 0.55, 0.55, x - w / 2 - 0.02, 0.35 + h * 0.45, z, win));
  if (o.chimney) p.push(box(0.55, rh + 0.9, 0.55, x + w * 0.28, h + 0.35, z - d * 0.2, C.dstone), box(0.7, 0.16, 0.7, x + w * 0.28, h + rh + 1.2, z - d * 0.2, C.stone));
  return p;
}

const pine = (x: number, z: number, s = 1, col = C.dleaf): G[] => [cyl(0.22 * s, 1.2 * s, x, 0, z, C.timber, 5), cone(1.3 * s, 2.2 * s, x, 0.9 * s, z, col, 6, 0), cone(1.0 * s, 1.9 * s, x, 2.1 * s, z, C.leaf, 6, 0.5), cone(0.65 * s, 1.5 * s, x, 3.2 * s, z, C.lleaf, 6, 0.2)];
const oak = (x: number, z: number, s = 1): G[] => [cyl(0.25 * s, 1.6 * s, x, 0, z, C.timber, 5), colored(new THREE.IcosahedronGeometry(1.25 * s, 0).translate(x, 2.3 * s, z), C.leaf), colored(new THREE.IcosahedronGeometry(0.85 * s, 0).translate(x + 0.7 * s, 2.9 * s, z + 0.3 * s), C.lleaf)];
const barrel = (x: number, z: number): G[] => [cyl(0.36, 0.75, x, 0, z, C.timber, 7), cyl(0.38, 0.09, x, 0.2, z, C.iron, 7), cyl(0.38, 0.09, x, 0.52, z, C.iron, 7)];
const crate = (x: number, z: number, s = 0.7): G[] => [box(s, s, s, x, 0, z, 0xb08a50, 0.3), box(s + 0.04, 0.08, s + 0.04, x, s * 0.45, z, C.timber, 0.3)];
const flag = (x: number, z: number, h: number, col: number): G[] => [cyl(0.08, h, x, 0, z, C.dtimber, 5), box(1.3, 0.8, 0.06, x + 0.7, h - 0.95, z, col), gem(0.14, x, h + 0.1, z, C.gold)];
const fence = (x0: number, x1: number, z: number): G[] => { const p: G[] = [box(Math.abs(x1 - x0), 0.1, 0.1, (x0 + x1) / 2, 0.7, z, C.timber), box(Math.abs(x1 - x0), 0.1, 0.1, (x0 + x1) / 2, 0.35, z, C.timber)]; for (let x = Math.min(x0, x1); x <= Math.max(x0, x1) + 0.01; x += 1.2) p.push(box(0.16, 0.95, 0.16, x, 0, z, C.dtimber)); return p; };
const fenceZ = (z0: number, z1: number, x: number): G[] => { const p: G[] = [box(0.1, 0.1, Math.abs(z1 - z0), x, 0.7, (z0 + z1) / 2, C.timber), box(0.1, 0.1, Math.abs(z1 - z0), x, 0.35, (z0 + z1) / 2, C.timber)]; for (let z = Math.min(z0, z1); z <= Math.max(z0, z1) + 0.01; z += 1.2) p.push(box(0.16, 0.95, 0.16, x, 0, z, C.dtimber)); return p; };
const yard = (color = C.grass): G => box(9, 0.12, 9, 0, 0, 0, color);

const MODELS: Record<string, () => G[]> = {
  road: () => {
    const p: G[] = [box(10, 0.22, 10, 0, 0, 0, 0x9c917c)];
    for (let i = 0; i < 9; i++) p.push(box(1.5 + (i % 3) * 0.5, 0.26, 1.3 + ((i * 7) % 3) * 0.4, -3.2 + (i % 3) * 3.2 + ((i * 5) % 3 - 1) * 0.5, 0, -3.2 + Math.floor(i / 3) * 3.2 + ((i * 3) % 3 - 1) * 0.5, i % 2 ? 0xb3a890 : 0xa89d86, (i * 0.37) % 0.5));
    return p;
  },
  cottage: () => [
    yard(), ...house(3.6, 2.2, 3, -2.1, -1.8, { frame: true, chimney: true }), ...house(3.2, 2, 3, 2.2, 1.6, { roof: C.tile2, frame: true, turn: true }),
    ...house(2.6, 1.8, 2.4, 2.4, -2.6, { wall: C.cream, roof: C.thatch }), ...fence(-4.2, -0.6, 3.6), ...oak(-2.6, 2, 0.7), ...barrel(-0.4, -0.2), box(2.2, 0.16, 1.4, -2.6, 0.1, 2.9, 0x6a8a3c),
  ],
  treehouse: () => [
    yard(0x6f9a52), cyl(0.8, 5.2, -1.8, 0, -1, C.timber, 7, 0.55), colored(new THREE.IcosahedronGeometry(2.9, 0).translate(-1.8, 6.6, -1), C.dleaf), colored(new THREE.IcosahedronGeometry(2, 0).translate(-0.4, 8.2, -0.2), C.leaf),
    cyl(2, 0.22, -1.8, 2.7, -1, C.timber, 8), ...house(2.2, 1.5, 2.2, -1.8, -1, { wall: 0xdcc890, roof: C.dleaf, door: false, roofH: 1.4 }).map((g) => g.translate(0, 2.8, 0)),
    cyl(0.65, 4, 2.4, 0, 2, C.timber, 7, 0.45), colored(new THREE.IcosahedronGeometry(2.3, 0).translate(2.4, 5.2, 2), C.leaf), colored(new THREE.IcosahedronGeometry(1.4, 0).translate(3.3, 6.4, 1.4), C.lleaf),
    cyl(1.6, 0.2, 2.4, 2, 2, C.timber, 8), ...house(1.8, 1.3, 1.8, 2.4, 2, { wall: 0xdcc890, roof: C.leaf, door: false, roofH: 1.2 }).map((g) => g.translate(0, 2.1, 0)),
    box(0.14, 0.1, 5.2, 0.3, 2.75, 0.5, C.timber, 0.95), box(0.5, 2.8, 0.12, -0.3, 0, -0.4, C.dtimber, 0, -0.5), gem(0.2, -0.6, 3.6, 0.6, 0xcff6ff), ...pine(3.2, -3, 0.75),
  ],
  stonehall: () => [
    yard(0x8f927f), box(7.6, 0.5, 5.6, 0, 0, -0.4, C.dstone), box(7, 3, 5, 0, 0.5, -0.4, C.stone), box(7.5, 0.5, 5.5, 0, 3.5, -0.4, C.dstone), gable(7.6, 1.6, 5.6, 0, 4, -0.4, C.slate),
    ...[-3, -1, 1, 3].map((x) => box(0.5, 3, 0.5, x, 0.5, 2.2, C.dstone)), box(1.5, 2.1, 0.2, 0, 0.5, 2.15, C.door), box(1.9, 0.3, 0.4, 0, 2.6, 2.2, C.gold),
    ...[-2, 2].map((x) => box(0.7, 0.7, 0.1, x, 1.8, 2.14, C.glass)), box(1.1, 2.6, 1.1, 2.6, 4, -1.6, C.dstone), box(1.3, 0.2, 1.3, 2.6, 6.6, -1.6, C.stone),
    box(1.2, 0.9, 0.9, -3.4, 0.1, 3.4, C.iron), box(0.7, 0.3, 1.3, -3.4, 1, 3.4, 0x6a6e78), ...barrel(3.4, 3.4), ...barrel(2.5, 3.6),
  ],
  longhouse: () => [
    yard(C.dirt), box(7.6, 1.9, 3.6, 0, 0.1, -0.6, 0x6e4a2e), gable(8.4, 2.6, 4.6, 0, 2, -0.6, 0x7c3a2c), gable(8.5, 0.2, 4.7, 0, 1.95, -0.6, C.dtimber),
    cone(0.26, 2, -4.2, 3.6, -0.6, 0xf0ead8, 5, 0), cone(0.26, 2, 4.2, 3.6, -0.6, 0xf0ead8, 5, 0), box(1.2, 1.5, 0.2, 0, 0.1, 1.25, C.dtimber),
    ...[-2.6, 2.6].flatMap((x) => [box(0.25, 2.8, 0.25, x, 0, 2.8, C.timber), gem(0.5, x, 3.1, 2.8, 0xd8d2c0)]), cyl(1.1, 0.25, 0, 0.1, 3.2, 0x3a3230, 8), cone(0.5, 0.9, 0, 0.3, 3.2, 0xff8a2a, 5, 0),
    box(2.6, 0.12, 1.6, -3, 0.1, 3.2, 0x7a5a3c), box(0.1, 1.6, 0.1, -3.9, 0, 3.2, C.timber), box(0.1, 1.6, 0.1, -2.1, 0, 3.2, C.timber), box(2, 1.1, 0.06, -3, 0.5, 3.2, 0x9a6a4a),
  ],
  burrow: () => [
    yard(0x7d9550), ...[[-2.2, -1.8, 2.8], [2.2, -2.2, 2.4], [1, 2.2, 2.6]].flatMap(([x, z, r]) => [
      colored(new THREE.SphereGeometry(r, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, 0, z), 0x6f8a45), cyl(0.62, 0.16, 0, 0, 0, C.dtimber, 8).rotateX(Math.PI / 2).translate(x, 0.7, z + r - 0.25),
      cyl(0.46, 0.2, 0, 0, 0, 0x2a2018, 8).rotateX(Math.PI / 2).translate(x, 0.7, z + r - 0.2), box(0.3, 0.9, 0.3, x + r * 0.4, r * 0.75, z - r * 0.2, C.dstone),
    ]),
    box(0.16, 1.7, 0.16, -3.4, 0, 2.8, C.timber), box(1, 0.6, 0.08, -3.4, 1.4, 2.8, 0xc8b040), ...crate(-1.6, 2.6, 0.6), cone(0.5, 0.7, -2.8, 0.1, 0.6, 0xc04a3a, 6, 0), cyl(0.12, 0.5, -2.8, 0, 0.6, 0xf0ead8, 5),
  ],
  tavern: () => [
    yard(C.dirt), ...house(5.6, 3.4, 4.4, -0.4, -0.8, { frame: true, chimney: true, roof: 0xc06a2c, wall: 0xe2d2a6 }), ...house(2.6, 2, 2.6, 2.6, 2, { roof: 0xc06a2c, turn: true, door: false, wall: 0xe2d2a6 }),
    box(0.2, 3.2, 0.2, -3.8, 0, 2.6, C.timber), box(1.2, 0.1, 0.1, -3.2, 2.9, 2.6, C.timber), box(1, 0.8, 0.1, -3.1, 2, 2.6, C.gold),
    ...barrel(-2.6, 2.4), ...barrel(-1.8, 2.8), box(2, 0.12, 1, -0.2, 0.8, 3.2, C.timber), box(0.12, 0.8, 0.12, -1, 0, 3.2, C.dtimber), box(0.12, 0.8, 0.12, 0.6, 0, 3.2, C.dtimber), cyl(0.14, 0.26, -0.2, 0.92, 3.2, C.gold, 6),
  ],
  temple: () => [
    yard(0xb9b6ac), box(6.4, 0.5, 8, 0, 0, 0, C.stone), box(5.6, 0.3, 7.2, 0, 0.5, 0, 0xcfccc2), box(4.6, 4, 5.6, 0, 0.8, -0.6, 0xf4f0e6), gable(6.4, 2, 5.4, 0, 4.8, -0.6, 0x4a6da0, true),
    ...[-2.2, -0.75, 0.75, 2.2].map((x) => cyl(0.3, 3.6, x, 0.8, 3, 0xf4f0e6, 7)), box(5.4, 0.5, 1.4, 0, 4.4, 3, 0xe6e0d0), gable(5.6, 1.3, 1.5, 0, 4.9, 3, 0x4a6da0),
    box(2, 7.4, 2, 0, 0.8, -3, 0xeae4d4), cone(1.9, 3.8, 0, 8.2, -3, C.gold), gem(0.4, 0, 12.4, -3, 0xfff2a8), box(1.2, 2.2, 0.2, 0, 0.8, 2.26, C.door),
    ...[-2.36, 2.36].flatMap((x) => [-1.8, 0.4].map((z) => box(0.1, 1.6, 0.7, x, 2.2, z, 0x7fb6e6))),
  ],
  grove: () => [
    yard(0x6f9a52), cyl(2.6, 0.3, 0, 0, 0, 0xb9c4c8, 10), cyl(2.2, 0.36, 0, 0, 0, C.water, 10), cyl(0.5, 1.4, 0, 0.3, 0, 0xe6ecee, 6), gem(0.75, 0, 2.6, 0, 0xcff6ff),
    ...pine(-3.2, -3.1, 1.15), ...oak(3.2, -3, 1.05), ...pine(3.3, 3.2, 1), ...oak(-3.2, 3.1, 0.95),
    ...[0, 1, 2, 3, 4, 5].map((i) => box(0.35, 1.5 + (i % 2) * 0.5, 0.35, Math.cos(i * 1.05) * 3.5, 0, Math.sin(i * 1.05) * 3.5, 0xdfe6ea, i)), ...[0.5, 2.6, 4.7].map((a) => gem(0.16, Math.cos(a) * 1.5, 1.9, Math.sin(a) * 1.5, 0xfff2a8)),
  ],
  arena: () => [
    yard(C.dirt), cyl(4.4, 1.2, 0, 0, 0, 0xb09a72, 12), cyl(4.4, 0.5, 0, 1.2, 0, 0x8a7654, 12), cyl(3.4, 1.8, 0, 0, 0, 0x8a5a3c, 12), cyl(3.3, 0.3, 0, 1.52, 0, 0xdcc48e, 12),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => box(0.5, 1, 0.5, Math.cos(i * 0.785 + 0.39) * 4.1, 1.7, Math.sin(i * 0.785 + 0.39) * 4.1, 0x8a7654, i * 0.785)),
    ...flag(-3.4, -3.4, 4.6, C.red), ...flag(3.4, -3.4, 4.6, C.red), box(1.6, 2, 1, 0, 0, 4.2, 0x8a7654), box(1, 1.5, 0.2, 0, 0, 4.72, 0x2a2018),
    box(0.16, 1.5, 0.16, -0.8, 1.6, 0.4, C.timber), box(0.9, 0.16, 0.16, -0.8, 2.7, 0.4, C.timber), box(0.5, 0.5, 0.5, 1, 1.66, -0.6, 0x9a3a2c, 0.5),
  ],
  magetower: () => [
    yard(0x8c88a0), cyl(2.3, 1, 0, 0, 0, C.dstone, 8), cyl(1.9, 8, 0, 1, 0, 0x8a7ab8, 8, 1.5), cyl(2.1, 0.5, 0, 9, 0, 0x5d4f8a, 8), cyl(1.8, 1.6, 0, 9.5, 0, 0x9a8ac8, 8),
    cone(2.4, 4, 0, 11.1, 0, 0x3d5fb0, 8, 0), gem(0.7, 0, 16, 0, 0x9ff0ff), ...[0, 1.57, 3.14, 4.71].map((a) => box(0.5, 0.9, 0.12, Math.cos(a) * 1.7, 5.5, Math.sin(a) * 1.7, C.glass, -a + 1.57)),
    box(1, 1.8, 0.3, 0, 0, 2.1, C.door), ...house(2.6, 1.8, 2.4, 2.9, 2.4, { wall: 0xb0a4d0, roof: 0x3d5fb0, door: false }), ...[0.6, 2.7, 4.8].map((a) => gem(0.26, Math.cos(a) * 3, 12.6 + Math.sin(a * 2) * 0.6, Math.sin(a) * 3, 0xc8a0ff)),
    box(0.5, 0.1, 0.5, -3, 1.1, 2.8, C.timber), box(0.1, 1.1, 0.1, -3, 0, 2.8, C.dtimber), gem(0.25, -3, 1.5, 2.8, 0x9ff0ff),
  ],
  market: () => [
    yard(0xb0a48c), ...[[-2.6, -2.2, C.red], [2.6, -2.2, C.blue], [0, 2.2, 0xe0b83a], [-3, 2.6, 0x58a860]].flatMap(([x, z, col], i) => [
      box(2.6, 0.9, 1.5, x, 0, z, C.timber), ...[-1.2, 1.2].flatMap((dx) => [-0.7, 0.7].map((dz) => box(0.12, 2.3, 0.12, x + dx, 0, z + dz, C.dtimber))),
      gable(3.2, 0.9, 2.2, x, 2.3, z, col), box(3.2, 0.06, 2.2, x, 2.26, z, C.canvas), ...[-0.8, 0, 0.8].map((dx, j) => box(0.5, 0.3, 0.6, x + dx, 0.9, z, [0xd04a3a, 0xe0b83a, 0x6aa84a][(i + j) % 3])),
    ]).slice(0, 44),
    ...barrel(3.4, 2.6), ...crate(2.4, 3.2), ...crate(3.3, 1.5, 0.55), cyl(0.9, 0.7, 0.2, 0, -0.4, C.stone, 8), cyl(0.7, 0.74, 0.2, 0, -0.4, C.water, 8), box(0.12, 1.6, 0.12, -0.6, 0, -0.4, C.timber), box(0.12, 1.6, 0.12, 1, 0, -0.4, C.timber), gable(2, 0.6, 1.2, 0.2, 1.6, -0.4, C.tile2),
  ],
  farm: () => [
    box(9, 0.12, 9, 0, 0, 0, 0x8a6f4c), ...[-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6].flatMap((x, i) => [box(0.7, 0.34, 4.6, x, 0.1, 1.9, 0x6f5a3c), box(0.5, 0.6 + (i % 2) * 0.12, 4.4, x, 0.3, 1.9, i % 3 ? C.hay : 0xc9b040)]),
    ...house(3.4, 2.6, 3, -2.4, -2.6, { wall: 0xa8483a, roof: 0x5a3a2c, frame: true }), box(1.4, 1.8, 0.1, -2.4, 0.35, -1.06, C.cream),
    cyl(1.05, 3.8, 2.4, 0, -2.8, 0xcfc6b0, 8), cone(1.3, 1.3, 2.4, 3.8, -2.8, 0x8a5a3a, 8, 0), ...fence(-4.3, 4.3, 4.3), cyl(0.6, 0.6, 0.4, 0.1, -2.2, C.hay, 7), cyl(0.6, 0.6, -0.2, 0.1, -3.4, C.hay, 7),
  ],
  mine: () => [
    yard(0x8a8478), cone(4.6, 6.6, -0.4, 0, -1.4, 0x7b7d82, 6, 0.3), cone(3, 4, 2.8, 0, 0.6, 0x8d8f94, 5, 0.9), cone(2, 2.2, -3.2, 0, 1, 0x9a9ca0, 5, 0.4), cone(1.4, 2, -0.4, 5.2, -1.4, 0xf2f5f8, 6, 0.3),
    box(2.2, 2.2, 1.4, -0.4, 0, 2, 0x1e1a18), box(0.3, 2.4, 0.3, -1.5, 0, 2.7, C.timber), box(0.3, 2.4, 0.3, 0.7, 0, 2.7, C.timber), box(2.8, 0.3, 0.3, -0.4, 2.3, 2.7, C.timber),
    box(0.14, 0.1, 3.6, -0.9, 0.12, 3.6, C.iron), box(0.14, 0.1, 3.6, 0.1, 0.12, 3.6, C.iron), box(1.3, 0.8, 1, -0.4, 0.35, 3.8, 0x5a4a3a), gem(0.35, -0.6, 1.3, 3.8, 0xc8d0e0), gem(0.3, -0.1, 1.25, 3.9, 0x9aa4b8),
    ...crate(2.8, 3.4), gem(0.4, 3.3, 0.5, 2.2, 0xc8d0e0), box(0.1, 1.5, 0.1, 3.9, 0, 3.9, C.timber), gem(0.2, 3.9, 1.6, 3.9, 0xffc04a),
  ],
  barracks: () => [
    yard(0x9a927e), box(7.4, 0.4, 4.6, 0, 0, -1.4, C.dstone), box(7, 2.8, 4.2, 0, 0.4, -1.4, 0x8a94a0), box(7.4, 0.4, 4.6, 0, 3.2, -1.4, 0x5a646e),
    ...[-3.2, -1.6, 0, 1.6, 3.2].flatMap((x) => [box(0.8, 0.6, 0.6, x, 3.6, 0.6, 0x5a646e), box(0.8, 0.6, 0.6, x, 3.6, -3.4, 0x5a646e)]), box(1.4, 2, 0.2, 0, 0.4, 0.74, C.door),
    ...[-2.4, 2.4].map((x) => box(0.5, 0.9, 0.1, x, 1.6, 0.72, C.dglass)), box(2, 4.6, 2, 3, 0.4, -2.6, 0x7a848e), ...[2.3, 3.7].flatMap((x) => [-3.3, -1.9].map((z) => box(0.5, 0.5, 0.5, x, 5, z, 0x5a646e))),
    ...flag(3, -2.6, 7.4, C.blue).map((g) => g.translate(0, 0, 0)), ...[-3, -1.2, 0.6].flatMap((x) => [box(0.24, 1.5, 0.24, x, 0, 3, C.timber), box(1, 0.24, 0.24, x, 1, 3, C.timber), colored(new THREE.SphereGeometry(0.3, 5, 4).translate(x, 1.7, 3), C.hay)]),
    box(1.6, 0.9, 0.5, 2.8, 0, 3.2, C.timber), ...[2.3, 2.8, 3.3].map((x) => box(0.08, 1.7, 0.08, x, 0, 3.1, 0xcfd4dc, 0, 0.12)),
  ],
  range: () => [
    yard(), ...house(3.6, 2.2, 2.6, -2.6, -2.8, { roof: 0x4f7a4a, wall: 0xd8c898 }), box(9, 0.14, 0.4, 0, 0.1, -0.8, 0x9a8460),
    ...[-2.4, 0.2, 2.8].flatMap((x) => [box(0.2, 1.2, 0.2, x - 0.4, 0, 3.4, C.timber, 0, -0.2), box(0.2, 1.2, 0.2, x + 0.4, 0, 3.4, C.timber, 0, -0.2),
      cyl(0.95, 0.16, 0, 0, 0, 0xf0ead8, 10).rotateX(Math.PI / 2 - 0.2).translate(x, 1.5, 3.3), cyl(0.62, 0.2, 0, 0, 0, C.red, 10).rotateX(Math.PI / 2 - 0.2).translate(x, 1.5, 3.3), cyl(0.26, 0.24, 0, 0, 0, C.gold, 8).rotateX(Math.PI / 2 - 0.2).translate(x, 1.5, 3.3)]),
    box(1.6, 0.9, 0.6, 2.6, 0, -2.6, C.timber), ...[2.1, 2.6, 3.1].map((x) => box(0.06, 1.5, 0.06, x, 0.3, -2.5, C.dtimber, 0, 0.15)), ...fenceZ(-0.4, 4.2, -4.3), ...fenceZ(-0.4, 4.2, 4.3), ...crate(0.4, -2.6, 0.6),
  ],
  stables: () => [
    yard(C.dirt), box(7.4, 2.4, 3.4, 0, 0.1, -2.4, 0x8a6238), gable(8, 2, 4.2, 0, 2.5, -2.4, C.thatch), ...[-2.4, 0, 2.4].flatMap((x) => [box(1.6, 1.7, 0.2, x, 0.1, -0.68, 0x2a2018), box(1.6, 0.8, 0.24, x, 0.1, -0.64, C.dtimber)]),
    ...fence(-4.2, 4.2, 4), ...fenceZ(-0.6, 4, -4.2), ...fenceZ(-0.6, 4, 4.2),
    ...[[1.2, 1.8, 0.4], [-2, 2.6, -0.6]].flatMap(([x, z, r]) => [box(0.6, 0.7, 1.6, x, 0.8, z, 0x8d6a4a, r), box(0.32, 0.8, 0.42, x + Math.sin(r) * 0.9, 1.2, z + Math.cos(r) * 0.9, 0x8d6a4a, r, 0.5), ...[[-0.2, 0.55], [0.2, 0.55], [-0.2, -0.55], [0.2, -0.55]].map(([a, b]) => box(0.15, 0.8, 0.15, x + a * Math.cos(r) + b * Math.sin(r), 0, z - a * Math.sin(r) + b * Math.cos(r), 0x6d4f37))]),
    cyl(0.6, 0.6, 3.2, 0.1, 0.4, C.hay, 7), box(1.6, 0.5, 0.7, -3.2, 0.1, 0.4, C.timber), box(1.4, 0.2, 0.5, -3.2, 0.5, 0.4, 0x6fb0d0),
  ],
  forge: () => [
    yard(0x7a766c), ...house(4.8, 3, 4.2, -1, -1, { wall: 0x6a645e, roof: 0x3a3634, base: C.dstone, lit: true }), box(1.5, 6.6, 1.5, 2.2, 0, -2.4, 0x77706a), box(1.8, 0.4, 1.8, 2.2, 6.6, -2.4, 0x4a4542),
    box(2.2, 1.5, 0.3, -1, 0.35, 1.16, 0xff8a2a), box(3.4, 0.2, 2.4, -1, 2.4, 2.2, 0x4a3a30), box(0.2, 2.4, 0.2, -2.6, 0, 3.3, C.timber), box(0.2, 2.4, 0.2, 0.6, 0, 3.3, C.timber),
    box(1.2, 0.5, 0.7, -1, 0, 2.6, 0x3a3a40), box(0.7, 0.35, 1.3, -1, 0.5, 2.6, 0x60606a), box(0.9, 0.6, 0.9, 2.8, 0, 2.6, 0x6fb0d0), box(1.1, 0.64, 1.1, 2.8, 0, 2.6, C.timber).translate(0, -0.05, 0),
    ...crate(3.2, 0.8, 0.6), gem(0.3, 3.2, 0.95, 0.8, 0xc8d0e0), cone(0.5, 0.8, 2.2, 7, -2.4, 0xb0b0b0, 5, 0),
  ],
  runesmith: () => [
    yard(0x6a7284), box(6, 0.6, 6, 0, 0, 0, 0x364052), box(5, 3.4, 5, 0, 0.6, 0, 0x4f5b70), box(5.6, 0.5, 5.6, 0, 4, 0, 0x364052), cone(3.8, 2.6, 0, 4.5, 0, 0x2c3a52), gem(1, 0, 8.6, 0, 0x5ff0ff),
    box(1.4, 2.2, 0.2, 0, 0.6, 2.52, 0x1e2634), box(1.8, 0.24, 0.3, 0, 2.9, 2.55, 0x5ff0ff), ...[-1.6, 1.6].map((x) => box(0.24, 1.4, 0.1, x, 1.6, 2.52, 0x5ff0ff)),
    ...[[-3.6, 3.6], [3.6, 3.6], [-3.6, -3.6], [3.6, -3.6]].flatMap(([x, z]) => [box(0.7, 3, 0.7, x, 0, z, 0x364052), gem(0.5, x, 3.7, z, 0x5ff0ff)]),
    box(1.3, 0.6, 0.8, 2.6, 0, 3.6, 0x2a2e38), box(0.8, 0.4, 1.4, 2.6, 0.6, 3.6, 0x5a6070),
  ],
  walls: () => [
    yard(0x9a927e), box(5.6, 7, 5.6, 0, 0, 0, C.stone), box(6.4, 0.8, 6.4, 0, 7, 0, C.dstone), ...[-2.6, 0, 2.6].flatMap((x) => [-2.6, 2.6].map((z) => box(1.2, 1, 1.2, x, 7.8, z, C.dstone))),
    ...[-2.6, 2.6].map((x) => box(1.2, 1, 1.2, x, 7.8, 0, C.dstone)), box(2.2, 3.2, 0.4, 0, 0, 2.82, C.door), box(2.6, 0.4, 0.5, 0, 3.2, 2.84, C.dstone),
    ...[-1.6, 1.6].map((x) => box(0.4, 1.2, 0.1, x, 4.6, 2.82, C.dglass)), ...flag(0, 0, 11.4, C.blue).map((g) => g.translate(0, 0, 0)),
  ],

  townhall: () => [
    yard(0xb0a48c), box(8.6, 0.5, 8.6, 0, 0, 0, C.dstone), ...house(6.4, 3.6, 4.6, 0, -0.6, { frame: true, roof: C.slate, wall: C.cream, roofH: 2.6 }), ...house(3, 3, 3, -2.6, 2.2, { roof: C.slate, turn: true, door: false, wall: C.cream }),
    box(2, 7.6, 2, 2.4, 0.3, 1.6, C.stone), box(2.4, 0.5, 2.4, 2.4, 7.9, 1.6, C.dstone), cone(1.8, 2.8, 2.4, 8.4, 1.6, C.slate), ...[0, 1.57, 3.14, 4.71].map((a) => cyl(0.5, 0.12, 0, 0, 0, C.cream, 10).rotateX(Math.PI / 2).rotateY(a).translate(2.4 + Math.sin(a) * 1.02, 6.6, 1.6 + Math.cos(a) * 1.02)),
    box(1.2, 2.2, 0.2, 2.4, 0.3, 2.62, C.door), ...flag(2.4, 1.6, 12.6, C.blue).map((g) => g.translate(0, 0, 0)), box(3, 0.3, 1.6, 0, 0.3, 3.4, C.stone), box(2.4, 0.3, 1, 0, 0.6, 3.2, C.stone), ...oak(-3.6, -3.4, 0.7), ...barrel(3.8, -2.8),
  ],
  lumber: () => [
    yard(0x7a8a54), ...house(3.4, 2, 3, -2.2, -2.2, { wall: 0x9a7448, roof: 0x5a6b3a, frame: true }), ...[0, 1, 2].flatMap((i) => [cyl(0.34, 3.6, 0, 0, 0, 0xb08a58, 7).rotateZ(Math.PI / 2).translate(1.6, 0.4 + (i === 2 ? 0.6 : 0), 0.8 + (i % 2) * 0.72 + (i === 2 ? 0.36 : 0))]),
    box(3, 0.9, 0.3, 1.8, 0, 3, C.timber), box(2.6, 0.1, 1.2, 1.8, 0.9, 3, 0xcdb48a), box(0.08, 0.8, 1.6, 1.8, 0.95, 3, 0xcfd4dc), ...pine(-3.4, 2.6, 0.9), ...pine(-2, 3.6, 0.7), ...pine(3.6, -3.2, 1),
    cyl(0.5, 0.5, -0.4, 0, 2.2, 0x9a7448, 7), cyl(0.44, 0.06, -0.4, 0.5, 2.2, 0xd9c08a, 7), box(0.1, 0.9, 0.1, -0.2, 0.5, 2.2, C.dtimber, 0, 0.5), box(0.3, 0.3, 0.08, -0.05, 1.2, 2.5, 0xcfd4dc),
  ],
  hunter: () => [
    yard(0x7a9450), ...house(4, 2.2, 3.4, -1.2, -1.6, { wall: 0x8a6a44, roof: 0x6a4a30, frame: true, chimney: true }), box(0.2, 2.2, 0.2, 2.4, 0, 1.6, C.timber), box(0.2, 2.2, 0.2, 3.8, 0, 1.6, C.timber), box(1.8, 0.16, 0.16, 3.1, 2.1, 1.6, C.timber),
    box(0.5, 1, 0.24, 2.8, 1, 1.6, 0x9a6a4a), box(0.44, 0.8, 0.2, 3.4, 1.2, 1.6, 0xb08a60), ...pine(-3.6, 3, 0.8), ...oak(3.2, -3, 0.8), cyl(0.7, 0.2, -1.4, 0, 2.6, 0x3a3230, 8), cone(0.36, 0.7, -1.4, 0.2, 2.6, 0xff8a2a, 5, 0), ...crate(0.6, 3.2, 0.6),
  ],
  quarry: () => [
    box(9, 0.12, 9, 0, 0, 0, 0x9a968a), cone(3.4, 3.2, -2.4, 0, -2.4, 0x8d8f94, 5, 0.4), cone(2.6, 2.4, 0.6, 0, -3, 0x9a9ca0, 5, 1.1), box(4, 0.8, 3.4, 1.6, 0, 1.2, 0x7b7d82), box(2.6, 0.8, 2.2, 1.8, 0.8, 1, 0x8d8f94),
    ...[[-2.6, 2.6], [-1.4, 3.2], [-3.2, 1.2]].flatMap(([x, z], i) => [box(1.1, 0.7, 0.8, x, 0, z, 0xb4b6ba, i * 0.5)]), box(1.1, 0.7, 0.8, -2.4, 0.7, 2.6, 0xc4c6ca, 0.3),
    box(0.2, 3.4, 0.2, 3.4, 0, -1.6, C.timber), box(0.2, 0.2, 2.6, 3.4, 3.2, -0.5, C.timber), box(0.06, 1.8, 0.06, 3.4, 1.4, 0.7, 0x2a2420), box(0.8, 0.6, 0.6, 3.4, 0.9, 0.7, 0xb4b6ba), ...crate(-0.4, 3.4, 0.6),
  ],
  well: () => [
    box(9, 0.12, 9, 0, 0, 0, 0xb0a48c), cyl(2.6, 1.6, 0, 0, 0, C.stone, 10), cyl(2.1, 1.66, 0, 0, 0, C.water, 10), box(0.4, 4.4, 0.4, -2.4, 0, 0, C.timber), box(0.4, 4.4, 0.4, 2.4, 0, 0, C.timber),
    gable(6.4, 1.8, 4, 0, 4.4, 0, C.tile), cyl(0.3, 4.6, 0, 0, 0, C.dtimber, 6).rotateZ(Math.PI / 2).translate(2.3, 3.6, 0), box(0.1, 1.6, 0.1, 0, 2, 0, 0x2a2420), cyl(0.5, 0.7, 0, 1.4, 0, C.timber, 7),
  ],
  watchtower: () => [
    box(9, 0.12, 9, 0, 0, 0, 0x9a927e), box(5.4, 1, 5.4, 0, 0, 0, C.dstone), box(4.4, 9, 4.4, 0, 1, 0, C.stone), box(6, 0.8, 6, 0, 10, 0, C.timber), box(5.6, 1.6, 0.4, 0, 10.8, 2.6, C.dtimber), box(5.6, 1.6, 0.4, 0, 10.8, -2.6, C.dtimber),
    box(0.4, 1.6, 5.6, 2.6, 10.8, 0, C.dtimber), box(0.4, 1.6, 5.6, -2.6, 10.8, 0, C.dtimber), ...[-2.5, 2.5].flatMap((x) => [-2.5, 2.5].map((z) => box(0.4, 3.4, 0.4, x, 10.8, z, C.timber))), cone(4.6, 3, 0, 14.2, 0, C.tile),
    box(1.4, 2.4, 0.3, 0, 1, 2.26, C.door), ...[3.5, 6.5].map((y) => box(0.6, 1.2, 0.2, 0, y, 2.24, C.dglass)), ...flag(0, 0, 18.6, C.blue),
  ],
  mill: () => [
    yard(0x8fa858), cyl(2.6, 1, 0, 0, -0.6, C.stone, 8), cyl(2.3, 5.4, 0, 1, -0.6, C.cream, 8, 1.6), cone(2.1, 2.2, 0, 6.4, -0.6, C.tile, 8, 0), box(1, 1.8, 0.3, 0, 1, 1.7, C.door),
    box(0.4, 0.4, 1.6, 0, 5.6, 1.4, C.dtimber), ...[0, 1, 2, 3].flatMap((i) => { const a = i * Math.PI / 2 + 0.4; return [box(0.24, 4.6, 0.12, 0, 0, 0, C.timber).translate(0, -2.3, 0).rotateZ(a).translate(Math.sin(-a) * 2.3, 5.8 + Math.cos(a) * 2.3, 2.2), box(1.1, 3.6, 0.06, 0, 0, 0, C.canvas).translate(0.6, -1.8, 0).rotateZ(a).translate(Math.sin(-a) * 2.6, 5.8 + Math.cos(a) * 2.6, 2.16)]; }),
    ...[[-3, 2.8], [-2.2, 3.4], [3, 2.6]].map(([x, z]) => cyl(0.5, 0.9, x, 0, z, 0xd8cdb4, 7)), ...fence(-4.2, 4.2, 4.2),
  ],
  bakery: () => [
    yard(C.dirt), ...house(5, 2.8, 4, -0.6, -1, { wall: 0xf0dcb0, roof: 0xc0603a, frame: true }), cyl(1.3, 2.4, 2.8, 0, 2.2, 0xb8846a, 8), colored(new THREE.SphereGeometry(1.3, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(2.8, 2.4, 2.2), 0xa8745a),
    box(0.9, 0.8, 0.2, 2.8, 0.6, 3.46, 0x2a1a12), box(0.7, 0.5, 0.1, 2.8, 0.7, 3.5, 0xff8a2a), box(0.6, 3.2, 0.6, 2.8, 2.6, 1.6, C.dstone), box(2.4, 0.12, 1.2, -2, 0.9, 2.8, C.timber), ...[-2.8, -2, -1.2].map((x) => box(0.6, 0.26, 0.34, x, 1, 2.8, 0xd9a85a)),
    box(0.14, 0.9, 0.14, -3, 0, 2.8, C.dtimber), box(0.14, 0.9, 0.14, -1, 0, 2.8, C.dtimber), ...barrel(0.6, 3.2),
  ],
  smelter: () => [
    yard(0x7a766c), box(5, 3.4, 4.4, -0.8, 0, -1, 0x7a6a5e), box(5.4, 0.5, 4.8, -0.8, 3.4, -1, 0x4a4542), cyl(1.5, 6.4, 1.6, 0, -2, 0x8a5a48, 8, 1), cyl(1.2, 0.5, 1.6, 6.4, -2, 0x3a3634, 8), cone(0.8, 1.2, 1.6, 6.9, -2, 0xff9a3a, 6, 0),
    box(1.4, 1.6, 0.3, -0.8, 0, 1.24, 0x1e1a18), box(1, 0.8, 0.12, -0.8, 0.2, 1.3, 0xff8a2a), box(0.5, 0.2, 2.6, -0.8, 0.3, 2.6, 0xff9a3a), box(0.8, 0.26, 2.8, -0.8, 0, 2.6, C.dstone),
    ...[[2.6, 2.4], [3.2, 3.2], [2.2, 3.4]].map(([x, z]) => gem(0.5, x, 0.4, z, 0x6a6e78)), ...[[-3.4, 2.4], [-3.4, 3.2]].map(([x, z]) => box(1.1, 0.3, 0.5, x, 0.1, z, 0xc8ccd4)), box(1.1, 0.3, 0.5, -3.4, 0.4, 2.8, 0xc8ccd4),
  ],
  library: () => [
    yard(0xa8a08c), box(7.4, 0.5, 6, 0, 0, -0.4, C.stone), ...house(6.6, 3.6, 4.8, 0, -0.6, { wall: 0xe6dcc4, roof: 0x3d5fb0, base: C.stone, roofH: 2.2 }), ...[-2.4, -0.8, 0.8, 2.4].map((x) => cyl(0.26, 3.4, x, 0.5, 2.3, 0xf4f0e6, 7)),
    box(6.8, 0.4, 1.2, 0, 3.9, 2.3, 0xe6e0d0), gable(7, 1, 1.3, 0, 4.3, 2.3, 0x3d5fb0), box(0.6, 0.9, 0.3, 3.4, 0, 3.2, C.timber), box(0.9, 0.12, 0.6, 3.4, 0.9, 3.2, 0xb04a3a, 0.3), gem(0.3, -3.4, 1.4, 3.2, 0x9ff0ff), box(0.3, 1.1, 0.3, -3.4, 0, 3.2, C.stone),
  ],
  bank: () => [
    yard(0xb0a48c), box(7.6, 0.8, 6.4, 0, 0, 0, C.dstone), box(6.6, 3.8, 5.2, 0, 0.8, -0.2, 0xd8d0c0), box(7.2, 0.6, 5.8, 0, 4.6, -0.2, C.stone), gable(7.2, 1.6, 5.8, 0, 5.2, -0.2, 0x4a6a4a),
    ...[-2.6, -0.9, 0.9, 2.6].map((x) => cyl(0.34, 3.8, x, 0.8, 2.6, 0xf4f0e6, 7)), box(1.5, 2.4, 0.2, 0, 0.8, 2.42, 0x3a2a1c), cyl(0.9, 0.2, 0, 0, 0, C.gold, 10).rotateX(Math.PI / 2).translate(0, 5.9, 2.72),
    ...[[3.2, 3.4], [3.8, 3]].flatMap(([x, z]) => crate(x, z, 0.6)), gem(0.3, 3.5, 0.9, 3.2, C.gold),
  ],
  academy: () => [
    yard(0xa8a08c), box(8.4, 0.6, 8, 0, 0, 0, C.stone), ...house(7.4, 4, 4.4, 0, -1.6, { wall: 0xe8e0cc, roof: 0x7a3a3a, base: C.stone, roofH: 2.4 }), ...house(3, 3.4, 3.6, -2.6, 2, { wall: 0xe8e0cc, roof: 0x7a3a3a, turn: true, door: false }),
    cyl(1.5, 7, 2.6, 0.6, 2, 0xdcd4c0, 8), cyl(1.7, 0.4, 2.6, 7.6, 2, C.stone, 8), colored(new THREE.SphereGeometry(1.5, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(2.6, 8, 2), 0x4a8a9a), gem(0.4, 2.6, 9.9, 2, C.gold),
    box(1, 2, 0.2, 2.6, 0.6, 3.52, C.door), ...[2.8, 5].map((y) => box(0.5, 1, 0.2, 2.6, y, 3.5, C.glass)), ...oak(-3.8, -3.8, 0.6),
  ],
  grandtemple: () => [
    yard(0xc4c0b4), box(8.6, 0.7, 9, 0, 0, 0, C.stone), box(7.6, 0.4, 8.2, 0, 0.7, 0, 0xd8d4c8), box(5.4, 5.4, 6.4, 0, 1.1, -0.6, 0xf6f2e8), gable(7, 2.6, 6.2, 0, 6.5, -0.6, 0x3a5a90, true),
    ...[-2.8, -1, 1, 2.8].map((x) => cyl(0.34, 4.6, x, 1.1, 3.4, 0xf6f2e8, 7)), box(6.6, 0.6, 1.4, 0, 5.7, 3.4, 0xeae4d4), gable(6.8, 1.6, 1.5, 0, 6.3, 3.4, 0x3a5a90),
    ...[-3.2, 3.2].flatMap((x) => [box(1.8, 9.6, 1.8, x, 1.1, -3, 0xeee8d8), cone(1.6, 3.6, x, 10.7, -3, C.gold), gem(0.36, x, 14.6, -3, 0xfff2a8)]),
    cyl(2.2, 1, 0, 6.4, -1, 0xeee8d8, 10), colored(new THREE.SphereGeometry(2.2, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 7.4, -1), C.gold), gem(0.5, 0, 10.2, -1, 0xfff2a8), box(1.6, 3, 0.2, 0, 1.1, 2.62, C.door),
    ...[-2.76, 2.76].flatMap((x) => [-2, 0.6].map((z) => box(0.1, 2.4, 0.9, x, 2.6, z, 0x7fb6e6))),
  ],
  monument: () => [
    box(9, 0.12, 9, 0, 0, 0, 0xc4c0b4), box(8.4, 0.8, 8.4, 0, 0, 0, C.stone), box(6.8, 0.8, 6.8, 0, 0.8, 0, 0xd8d4c8), box(5.2, 0.8, 5.2, 0, 1.6, 0, C.stone), box(2.4, 9, 2.4, 0, 2.4, 0, 0xe6e0d0),
    cone(2, 3.4, 0, 11.4, 0, C.gold), gem(0.7, 0, 15.6, 0, 0xfff2a8), ...[[-3.4, -3.4], [3.4, -3.4], [-3.4, 3.4], [3.4, 3.4]].flatMap(([x, z]) => [box(0.9, 3.4, 0.9, x, 0.8, z, 0xe6e0d0), gem(0.45, x, 4.8, z, 0x9ff0ff)]),
    ...[0, 1.57, 3.14, 4.71].map((a) => box(1.6, 2.4, 0.12, 0, 0, 0, C.gold).translate(0, 5, 1.26).rotateY(a)),
  ],
  warpens: () => [
    yard(C.dirt), ...[-4, 4].flatMap((x) => fenceZ(-4, 4, x).map((g) => g.scale(1, 2.2, 1))), ...[-4, 4].flatMap((z) => fence(-4, 4, z).map((g) => g.scale(1, 2.2, 1))), box(4.4, 3, 3, -1.6, 0, -2.2, 0x6a4a34), gable(5, 1.8, 3.8, -1.6, 3, -2.2, 0x4a3224),
    box(1.8, 2.4, 0.2, -1.6, 0, -0.66, 0x1e1612), box(1.6, 2, 1.6, 2.2, 0, 1.6, 0x5f8a44), box(1, 0.9, 1, 2.2, 2, 1.7, 0x6f9a4a), box(0.5, 1.6, 0.5, 1.2, 0.4, 1.8, 0x5f8a44), box(0.5, 1.6, 0.5, 3.2, 0.4, 1.8, 0x5f8a44),
    cone(0.12, 0.3, 1.9, 2.1, 2.26, 0xe6dfcc, 4), cone(0.12, 0.3, 2.5, 2.1, 2.26, 0xe6dfcc, 4), box(1.6, 0.5, 0.9, -2.6, 0, 2.6, C.timber), box(1.4, 0.2, 0.7, -2.6, 0.5, 2.6, 0xa8483a), ...[-0.4, 0.4].map((x) => cone(0.16, 2.4, x + 3.6, 0, -3.4, 0xe6dfcc, 4, 0)),
  ],
  citadel: () => [
    box(9, 0.12, 9, 0, 0, 0, 0x9a927e), box(8.6, 4.4, 8.6, 0, 0, 0, C.stone), box(9, 0.6, 9, 0, 4.4, 0, C.dstone), ...[-4, -2, 0, 2, 4].flatMap((x) => [-4.1, 4.1].map((z) => box(1, 0.9, 0.8, x, 5, z, C.dstone))),
    ...[-2, 0, 2].flatMap((z) => [-4.1, 4.1].map((x) => box(0.8, 0.9, 1, x, 5, z, C.dstone))), box(5, 6, 5, 0, 4.4, -0.6, 0xb0aea8), box(5.6, 0.6, 5.6, 0, 10.4, -0.6, C.dstone),
    ...[-2.3, 0, 2.3].flatMap((x) => [-2.9, 1.7].map((z) => box(0.9, 0.9, 0.9, x, 11, z, C.dstone))), ...[[-4, -4], [4, -4], [-4, 4], [4, 4]].flatMap(([x, z]) => [cyl(1.4, 7.4, x, 0, z, 0xb0aea8, 8), cone(1.7, 3, x, 7.4, z, C.tile, 8, 0)]),
    box(2.4, 3.2, 0.3, 0, 0, 4.32, C.door), box(3, 0.5, 0.5, 0, 3.2, 4.34, C.dstone), ...flag(0, -0.6, 15.6, C.blue), ...[6, 8].map((y) => box(0.7, 1.2, 0.2, 0, y, 1.92, C.dglass)),
  ],
};

const cache = new Map<string, G>();
/** Merged model with a soft darkening toward the ground, so buildings sit on their plots. */
export function buildingModel(def: string): G {
  let g = cache.get(def);
  if (g) return g;
  g = merge((MODELS[def] ?? MODELS.cottage)());
  const pos = g.attributes.position, col = g.attributes.color;
  for (let i = 0; i < pos.count; i += 3) {
    const vary = 0.95 + ((i * 2654435761) % 1000) / 10000; // tiny per-face variation, hand-made look
    for (let k = 0; k < 3; k++) {
      const y = pos.getY(i + k);
      const ao = (0.72 + 0.28 * Math.min(1, Math.max(0, y) / 1.6)) * vary;
      col.setXYZ(i + k, col.getX(i + k) * ao, col.getY(i + k) * ao, col.getZ(i + k) * ao);
    }
  }
  cache.set(def, g);
  return g;
}
