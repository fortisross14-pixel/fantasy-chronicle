import { Noise, clamp, lerp, smooth } from './noise';

export type Liquid = 'none' | 'water' | 'swamp' | 'ice' | 'lava';
export type TreeKind = 'oak' | 'birch' | 'autumn' | 'pine' | 'fir' | 'dead' | 'cypress' | 'willow';

export interface Biome {
  /** base, second ground, bare earth, cliff, shore, high ground, paving */
  layers: [string, string, string, string, string, string, string];
  tints: [string, string];
  grass: { amount: number; low: string; high: string; height: number; flowers: string[]; flowerAmount: number };
  trees: Partial<Record<TreeKind, number>>;
  leaf: [string, string];
  /** share of the land under trees */
  woods: number;
  snow: number;
  /** height above which the mountains turn white */
  snowline: number;
  weather: 'clear' | 'snow' | 'rain' | 'storm' | 'mist' | 'embers' | 'leaves' | 'petals' | 'dust';
  sky: { day: string; horizon: string; fog: string; sun: string; clouds: number; haze: number; aurora?: number };
  water: [string, string];
  ambience: 'birds' | 'wind' | 'sea' | 'swamp' | 'fire';
}

const MEADOW: Biome = {
  layers: ['grass', 'meadow', 'dirt', 'rock', 'gravel', 'snow', 'cobble'], tints: ['#ffffff', '#f4ffd8'],
  grass: { amount: 1, low: '#3d5220', high: '#9db352', height: 0.62, flowers: ['#f7f3e6', '#f2c14b', '#c86f93'], flowerAmount: 1 },
  trees: { oak: 5, birch: 2, pine: 1 }, leaf: ['#47601f', '#8a9a3a'], woods: 0.34, snow: 0, snowline: 95, weather: 'clear',
  sky: { day: '#2f6fc2', horizon: '#b9d6ea', fog: '#a9c4d8', sun: '#fff0d6', clouds: 0.45, haze: 1 }, water: ['#0d3a44', '#3e8a86'], ambience: 'birds',
};
const RIVER: Biome = {
  ...MEADOW, trees: { willow: 3, oak: 3, birch: 3, cypress: 1 }, leaf: ['#577a35', '#95a94a'], woods: 0.3,
  sky: { ...MEADOW.sky, day: '#3b7cc9', horizon: '#cfe1ea', clouds: 0.55, haze: 1.2 },
};
const AUTUMN: Biome = {
  ...MEADOW, layers: ['meadow', 'litter', 'dirt', 'rock', 'gravel', 'snow', 'cobble'], tints: ['#fff2cc', '#ffffff'],
  grass: { amount: 0.9, low: '#6b5a26', high: '#cfb05c', height: 0.7, flowers: ['#d8662e', '#f0dcae'], flowerAmount: 0.4 },
  trees: { autumn: 7, birch: 3, oak: 1 }, leaf: ['#b1481d', '#e0a02e'], woods: 0.36, weather: 'leaves',
  sky: { day: '#4a7fb8', horizon: '#ead9bb', fog: '#cdbfa4', sun: '#ffe0ac', clouds: 0.4, haze: 1.5 },
};
const PASS: Biome = {
  ...MEADOW, layers: ['meadow', 'gravel', 'dirt', 'rock', 'gravel', 'snow', 'cobble'], tints: ['#dfe6c4', '#ffffff'],
  grass: { amount: 0.6, low: '#4c5529', high: '#a5a45c', height: 0.45, flowers: ['#e9e4f4', '#8f7fd0'], flowerAmount: 0.6 },
  trees: { pine: 5, fir: 5 }, leaf: ['#2f4a30', '#54683a'], woods: 0.3, snowline: 46,
  sky: { day: '#2a63b4', horizon: '#c4d8e8', fog: '#a7bccf', sun: '#fff3df', clouds: 0.5, haze: 1.1 }, ambience: 'wind',
};
const SNOW: Biome = {
  ...MEADOW, layers: ['snow', 'snow', 'gravel', 'rock', 'snow', 'snow', 'cobble'], tints: ['#ffffff', '#eef4ff'],
  grass: { amount: 0.12, low: '#7a7a62', high: '#d5d2bf', height: 0.4, flowers: [], flowerAmount: 0 },
  trees: { fir: 8, pine: 3, dead: 1 }, leaf: ['#243a2c', '#3f5842'], woods: 0.36, snow: 0.85, snowline: 0, weather: 'snow',
  sky: { day: '#5b8fc4', horizon: '#dfe8f0', fog: '#c6d3e0', sun: '#ffe9d2', clouds: 0.62, haze: 1.7, aurora: 1 }, water: ['#20485c', '#79aebd'], ambience: 'wind',
};
const COAST: Biome = {
  ...MEADOW, layers: ['grass', 'gravel', 'dirt', 'rock', 'sand', 'snow', 'cobble'], tints: ['#d9e4c0', '#ffffff'],
  grass: { amount: 0.85, low: '#3f5230', high: '#94a165', height: 0.5, flowers: ['#d9d3ee', '#efe7c0'], flowerAmount: 0.5 },
  trees: { pine: 5, oak: 1, dead: 1 }, leaf: ['#3c5434', '#66743f'], woods: 0.16, weather: 'storm',
  sky: { day: '#55748f', horizon: '#b7c4cc', fog: '#97a8b3', sun: '#f4e6cf', clouds: 0.8, haze: 1.7 }, water: ['#0c2c3a', '#3b7a80'], ambience: 'sea',
};
const MIRE: Biome = {
  ...MEADOW, layers: ['mud', 'grass', 'mud', 'rock', 'mud', 'snow', 'cobble'], tints: ['#c9cfa6', '#93b071'],
  grass: { amount: 1.0, low: '#2c4220', high: '#8fa04a', height: 0.95, flowers: ['#b9d3a0', '#7e5a86'], flowerAmount: 0.3 },
  trees: { willow: 4, dead: 5, pine: 1 }, leaf: ['#475530', '#6c713c'], woods: 0.34, weather: 'mist',
  sky: { day: '#4f6d72', horizon: '#c2c3a4', fog: '#7f8f86', sun: '#ffe2a0', clouds: 0.6, haze: 1.9 }, water: ['#0b1710', '#33502c'], ambience: 'swamp',
};
const DESERT: Biome = {
  ...MEADOW, layers: ['sand', 'gravel', 'dirt', 'rock', 'sand', 'sand', 'cobble'], tints: ['#ffffff', '#ffd9b0'],
  grass: { amount: 0.14, low: '#86763f', high: '#d3bf7c', height: 0.5, flowers: ['#e27a5f'], flowerAmount: 0.15 },
  trees: { cypress: 4, dead: 2, oak: 1 }, leaf: ['#56622f', '#84873f'], woods: 0.1, weather: 'dust', snowline: 400,
  sky: { day: '#3f7fc0', horizon: '#f0d9b3', fog: '#ddbf94', sun: '#ffe2b0', clouds: 0.2, haze: 1.6 }, water: ['#155058', '#58b0a2'], ambience: 'wind',
};
const ASH: Biome = {
  ...MEADOW, layers: ['ash', 'gravel', 'ash', 'ash', 'ash', 'ash', 'cobble'], tints: ['#c9d2e2', '#8b93a6'],
  grass: { amount: 0.05, low: '#4a3c32', high: '#8a7560', height: 0.4, flowers: [], flowerAmount: 0 },
  trees: { dead: 1 }, leaf: ['#3a2a22', '#5a4030'], woods: 0.12, weather: 'embers', snowline: 999,
  sky: { day: '#3c4458', horizon: '#d07a4c', fog: '#6a5c62', sun: '#ffd9b0', clouds: 0.75, haze: 1.7 }, water: ['#ff4a08', '#ffb03a'], ambience: 'fire',
};

export interface Gate { name: string; x: number; z: number }
export interface MapDef {
  id: string;
  name: string;
  /** One line for the level card. */
  line: string;
  biome: Biome;
  liquid: Liquid;
  seed: number;
  /** Where attackers can appear, roughly in the order they are used. */
  gates: Gate[];
  height: (n: Noise, x: number, z: number) => number;
  /** set by hand instead of by chance: rock and gold, woods, and ground without trees */
  nodes?: ['stone' | 'gold', number, number][]; groves?: [number, number][]; bare?: (x: number, z: number) => boolean;
}

type P = [number, number];
/** Distance to a bending line through the points. */
function river(pts: P[]) {
  const s: P[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < 8; k++) {
      const t = k / 8, q = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      s.push([q(0), q(1)]);
    }
  }
  s.push(pts[pts.length - 1]);
  return (x: number, z: number) => {
    let m = 1e9;
    for (let i = 0; i < s.length - 1; i++) {
      const [ax, az] = s[i], bx = s[i + 1][0] - ax, bz = s[i + 1][1] - az;
      const t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz)), dx = x - ax - bx * t, dz = z - az - bz * t;
      const d = dx * dx + dz * dz;
      if (d < m) m = d;
    }
    return Math.sqrt(m);
  };
}
const carve = (h: number, d: number, half: number, bank: number, bed: number) => lerp(bed, h, smooth(half * 0.55, half + bank, d));
const dome = (x: number, z: number, cx: number, cz: number, r: number, h: number) => h * smooth(r, r * 0.25, Math.hypot(x - cx, z - cz));
const spot = (x: number, z: number, cx: number, cz: number, r: number) => smooth(r, r * 0.35, Math.hypot(x - cx, z - cz));
/** Mountains on the skyline; `amp` is their height, `from` where they begin. */
const skyline = (n: Noise, x: number, z: number, amp: number, from = 170, to = 620) => {
  const r = Math.hypot(x, z);
  return smooth(from, to, r) * amp * (0.25 + 1.1 * n.ridge(x / 330 + 3, z / 330 - 7, 5)) + smooth(from, to, r) * 6 * n.fbm(x / 40, z / 40, 3);
};
const at = (deg: number, r = 126): P => [Math.sin((deg * Math.PI) / 180) * r, -Math.cos((deg * Math.PI) / 180) * r];
const gate = (name: string, deg: number, r = 126): Gate => { const [x, z] = at(deg, r); return { name, x, z }; };

const vale = river([[-60, -700], [-96, -240], [-74, -120], [-88, -40], [-70, 30], [-90, 110], [-60, 240], [-120, 700]]);
const ford = river([[-700, -60], [-240, 10], [-130, 62], [-70, 48], [-10, 58], [60, 42], [130, 70], [250, 40], [700, 120]]);
const forkL = river([[-260, -700], [-170, -260], [-104, -120], [-74, -40], [-52, 34], [-10, 84], [4, 160], [30, 300], [0, 700]]);
const forkR = river([[330, -700], [190, -250], [112, -110], [82, -30], [54, 38], [12, 84], [4, 160]]);
const lavaRing = (n: Noise, x: number, z: number) => Math.abs(Math.hypot(x, z) - (92 + 7 * n.at(x / 40, z / 40)));

const BLOSSOM: Biome = {
  ...MEADOW, tints: ['#fbffee', '#f6ffd2'], grass: { amount: 1, low: '#43602a', high: '#a3bf5c', height: 0.56, flowers: ['#ffffff', '#f6c6d6', '#f2d36b'], flowerAmount: 1.6 },
  trees: { oak: 5, autumn: 3, birch: 2 }, leaf: ['#c76b8c', '#f3bfcd'], woods: 0.32, weather: 'petals',
  sky: { day: '#3a7ccb', horizon: '#d6dfe8', fog: '#c3cbd8', sun: '#fff0dc', clouds: 0.4, haze: 1 }, water: ['#12454f', '#4c9a96'],
};

export const MAPS: Record<string, MapDef> = {
  // where the trade is learned: a bowl of rock with one way in, narrow enough for one wall
  glen: {
    id: 'glen', name: 'Blossom Glen', line: 'A small valley with one road in. The best place to learn.', biome: BLOSSOM, liquid: 'water', seed: 7,
    gates: [gate('south', 180, 104)], nodes: [['stone', 33, -19], ['gold', -27, -31], ['stone', 70, 58]], groves: [[34, 13], [-3, -46], [-38, -14], [-42, 32]],
    bare: (x, z) => (z > 10 && Math.abs(x) < 18) || (z > 34 && x > -34 && x < 26),
    height(n, x, z) {
      const w = n.fbm(x / 40, z / 40, 4), r = Math.hypot(x, z + 4), bowl = smooth(66, 56, r + w * 13), road = smooth(24, 14, Math.abs(x - Math.sin(z / 26) * 1.6) + n.fbm(x / 15, z / 15, 3) * 4) * smooth(0, 20, z), out = smooth(70, 88, z + w * 18);
      let h = 4.6 + n.fbm(x / 58, z / 58, 4) * 2 + dome(x, z, 0, -4, 46, 5);
      h += (17 + 13 * n.ridge(x / 70, z / 70, 4) + smooth(80, 200, r) * 16) * (1 - Math.max(bowl, road, out));
      h = lerp(h, -2.2, spot(x, z, -35, 11, 16));
      return h + skyline(n, x, z, 110, 150, 560);
    },
  },
  vale: {
    id: 'vale', name: 'The Green Vale', line: 'Soft hills and oak woods. A kind place to lay a first stone.', biome: MEADOW, liquid: 'water', seed: 11,
    gates: [gate('south', 176), gate('east', 92), gate('north', 14)],
    height(n, x, z) {
      let h = 5 + n.fbm(x / 74, z / 74, 4) * 4.4 + dome(x, z, 0, -4, 62, 6.5);
      h = carve(h, vale(x, z), 6, 13, -2.6);
      return h + skyline(n, x, z, 120);
    },
  },
  ford: {
    id: 'ford', name: 'Riverford', line: 'A broad river guards one side. It has two fords, and they know both.', biome: RIVER, liquid: 'water', seed: 23,
    gates: [gate('south-west', 212), gate('south-east', 146), gate('north', 6), gate('east', 80)],
    height(n, x, z) {
      let h = 5.2 + n.fbm(x / 66, z / 66, 4) * 3.2 + dome(x, z, 0, -8, 56, 4.5);
      const f = Math.max(spot(x, z, -72, 48, 33), spot(x, z, 62, 42, 33));
      h = carve(h, ford(x, z), 13, 14, lerp(-3.6, -0.35, f));
      return h + skyline(n, x, z, 90);
    },
  },
  downs: {
    id: 'downs', name: 'The Amber Downs', line: 'Open country in the turn of the year. Nothing to hide behind but what you build.', biome: AUTUMN, liquid: 'water', seed: 37,
    gates: [gate('west', 268), gate('east', 88), gate('south', 184), gate('north', 356)],
    height(n, x, z) {
      let h = 5 + n.fbm(x / 95, z / 95, 3) * 3.4 + Math.sin(x / 46 + z / 90) * 1.2 + dome(x, z, 4, 0, 60, 3);
      h = lerp(h, -2.4, spot(x, z, 58, -66, 22));
      return h + skyline(n, x, z, 55, 220, 800);
    },
  },
  pass: {
    id: 'pass', name: 'The High Pass', line: 'Cliffs on two sides, the road on the other two. And one goat track.', biome: PASS, liquid: 'water', seed: 41,
    gates: [gate('west', 262), gate('east', 82), gate('north', 21, 116)],
    height(n, x, z) {
      const side = Math.abs(z + 6 + n.fbm(x / 60, z / 60, 3) * 22);
      const track = smooth(17, 6, Math.abs(x - 26 - (z + 60) * -0.32 + Math.sin(z / 11) * 4)) * smooth(-30, -48, z) * smooth(-175, -130, z);
      const cliff = smooth(54, 88, side) * (24 + 46 * n.ridge(x / 90, z / 90, 5)) * (1 - 0.0 * track);
      let h = 7 + n.fbm(x / 50, z / 50, 4) * 3 + dome(x, z, 0, 0, 52, 5) + x * 0.02;
      h += lerp(cliff, smooth(54, 130, side) * 15, track);
      return h + skyline(n, x, z, 190, 110, 480);
    },
  },
  frost: {
    id: 'frost', name: 'Frosthold', line: 'Deep snow and a frozen lake. The ice holds. That is the problem.', biome: SNOW, liquid: 'ice', seed: 53,
    gates: [gate('north', 352), gate('south-east', 132), gate('west', 264), gate('south', 186)],
    height(n, x, z) {
      let h = 5.4 + n.fbm(x / 62, z / 62, 4) * 3.8 + dome(x, z, -4, -6, 58, 6);
      const e = Math.hypot((x - 74) / 56, (z - 78) / 44) + n.fbm(x / 30, z / 30, 2) * 0.16;
      h = lerp(-1.8, h, smooth(0.86, 1.3, e));
      return h + skyline(n, x, z, 150, 150, 520);
    },
  },
  cliff: {
    id: 'cliff', name: 'Stormcliff', line: 'A headland over a grey sea. They come by the land road, and by boat.', biome: COAST, liquid: 'water', seed: 67,
    gates: [gate('north', 2), gate('south-east beach', 128, 112), gate('south-west beach', 236, 112), gate('north-west', 322)],
    height(n, x, z) {
      const wob = n.fbm(x / 34, z / 34, 4);
      const sea = Math.max(Math.abs(x) - 92 - wob * 24 - smooth(-60, -190, z) * 240, z - 76 - wob * 22);
      const a = Math.atan2(x, -z) * (180 / Math.PI);
      const beach = Math.max(smooth(20, 8, Math.abs(a - 128)), smooth(20, 8, Math.abs(a + 124)));
      const top = 13 + n.fbm(x / 58, z / 58, 4) * 3.4 + dome(x, z, 0, 4, 56, 5);
      const steep = lerp(-9, top, smooth(8, -7, sea)), soft = lerp(-5, top, smooth(26, -56, sea));
      return lerp(steep, soft, beach) + smooth(-150, -520, z) * 95 * n.ridge(x / 260, z / 260, 5);
    },
  },
  mire: {
    id: 'mire', name: 'Duskmire', line: 'Black pools and fog. You will hear them before you see them.', biome: MIRE, liquid: 'swamp', seed: 71,
    gates: [gate('east', 96), gate('west', 278), gate('north', 10), gate('south', 172), gate('south-west', 226)],
    height(n, x, z) {
      let h = 1.3 + n.fbm(x / 34, z / 34, 4) * 3.1;
      h = Math.max(h, -1.7);
      const r = Math.hypot(x, z + 2);
      h = lerp(h, 4.2 + n.fbm(x / 50, z / 50, 3) * 1.6, smooth(66, 36, r + n.fbm(x / 26, z / 26, 2) * 12));
      return h + skyline(n, x, z, 40, 260, 800);
    },
  },
  canyon: {
    id: 'canyon', name: 'Sunscar Canyon', line: 'Red stone and four dry gorges. Every one of them is a road.', biome: DESERT, liquid: 'water', seed: 83,
    gates: [gate('south', 166), gate('north-east', 38), gate('west', 256), gate('north-west', 318), gate('east', 98)],
    height(n, x, z) {
      const r = Math.hypot(x, z), a = Math.atan2(x, -z) * (180 / Math.PI), w = n.fbm(x / 46, z / 46, 4);
      let open = smooth(84, 62, r + w * 26);
      for (const g of [166, 38, -104, -42, 98]) {
        const d = Math.abs(((a - g + 540) % 360) - 180) * (Math.PI / 180) * r;
        open = Math.max(open, smooth(30, 17, d + w * 13));
      }
      const mesa = (0.55 + 0.45 * smooth(-0.1, 0.12, w)) * 21 + n.fbm(x / 20, z / 20, 3) * 1.4;
      let h = 5 + n.fbm(x / 55, z / 55, 4) * 2.4 + dome(x, z, 0, 0, 54, 4);
      h = lerp(h + mesa, h, open);
      h = lerp(h, -2.2, spot(x, z, -48, 46, 17));
      return h + skyline(n, x, z, 70, 190, 520);
    },
  },
  fork: {
    id: 'fork', name: 'The Winter Fork', line: 'Two rivers meet under your walls. Water on three sides, until they build rafts.', biome: { ...SNOW, snow: 0.7, trees: { fir: 6, birch: 3, dead: 1 }, sky: { ...SNOW.sky, day: '#4c82be', clouds: 0.5, haze: 1.3 } }, liquid: 'water', seed: 97,
    gates: [gate('north', 2), gate('west', 262), gate('east', 98), gate('south-west', 214), gate('south-east', 140)],
    height(n, x, z) {
      let h = 6 + n.fbm(x / 60, z / 60, 4) * 3.4 + dome(x, z, 0, -10, 54, 5.5);
      const f = Math.max(spot(x, z, -65, -8, 30), spot(x, z, 71, -4, 30), spot(x, z, -36, 57, 28), spot(x, z, 38, 57, 28));
      h = carve(h, Math.min(forkL(x, z), forkR(x, z)), 11, 13, lerp(-3.4, -0.35, f));
      return h + skyline(n, x, z, 170, 150, 500);
    },
  },
  crown: {
    id: 'crown', name: 'The Ashen Crown', line: 'A castle inside a volcano, because someone has to. The dragon was here first.', biome: ASH, liquid: 'lava', seed: 101,
    gates: [gate('south', 180), gate('north-west', 304), gate('north-east', 58), gate('west', 246), gate('east', 116)],
    height(n, x, z) {
      let h = 6 + n.fbm(x / 48, z / 48, 5) * 3.4 + dome(x, z, 0, 0, 60, 6);
      const a = Math.atan2(x, -z) * (180 / Math.PI), r = Math.hypot(x, z);
      let br = 0;
      for (const g of [180, -56, 58, -114, 116]) br = Math.max(br, smooth(17, 9, Math.abs(((a - g + 540) % 360) - 180) * (Math.PI / 180) * r + n.at(x / 9, z / 9) * 3));
      h = carve(h, lavaRing(n, x, z), 7.5, 9, lerp(-2.4, 2.6, br));
      const cone = Math.hypot(x + 60, z + 620);
      h += cone < 420 ? Math.max(0, (420 - cone) * 0.62) * (0.8 + 0.4 * n.ridge(x / 90, z / 90, 4)) - Math.max(0, 70 - cone) * 1.7 : 0;
      return h + skyline(n, x, z, 130, 150, 460);
    },
  },
};
