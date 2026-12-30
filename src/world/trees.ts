import * as THREE from 'three';
import type { Land, Tree } from './land';
import type { TreeKind } from './maps';
import { clamp, lerp, mulberry } from './noise';
import { depthFor, enhance, type Patch } from './shared';

/** Cells of leaves.webp (4 across, 2 down). */
const CELL = { broad: 0, small: 1, needle: 2, needle2: 3, bare: 4, willow: 5, ivy: 6, tuft: 7 } as const;

export class Cards {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; idx: number[] = [];
  /** colour channels: shade, leaf(1)/bark(0), sway */
  vert(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, shade: number, leaf: number, sway: number) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v); this.col.push(shade, leaf, sway);
    return this.pos.length / 3 - 1;
  }
  cell(c: number, u: number, v: number): [number, number] { return [((c % 4) + 0.004 + u * 0.992) / 4, 1 - (Math.floor(c / 4) + 0.004 + (1 - v) * 0.992) / 2]; }
  quad(o: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3, cell: number, normal: (p: THREE.Vector3) => THREE.Vector3, shade: (p: THREE.Vector3) => number, sway: number) {
    const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      const p = o.clone().addScaledVector(right, a).addScaledVector(up, b), [u, v] = this.cell(cell, (a + 1) / 2, (b + 1) / 2);
      return this.vert(p, normal(p), u, v, shade(p), 1, sway);
    });
    this.idx.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
  }
  /** Solid dark heart of a fir, so that the tree is dense. */
  heart(y0: number, y1: number, r: number, sides: number, shade: number) {
    const b = this.pos.length / 3;
    for (let s = 0; s <= sides; s++) { const a = (s / sides) * Math.PI * 2, n = V(Math.cos(a), 0.4, Math.sin(a)).normalize(); this.vert(V(Math.cos(a) * r, y0, Math.sin(a) * r), n, 0, 0, shade * 0.6, 0.3, 0.2); this.vert(V(0, y1, 0), n, 0, 1, shade, 0.3, 0.7); }
    for (let s = 0; s < sides; s++) this.idx.push(b + s * 2, b + s * 2 + 1, b + s * 2 + 2);
  }
  /** Tapered, bending tube for trunks and limbs. */
  limb(pts: THREE.Vector3[], rad: number[], sides: number, shade = 1) {
    const base = this.pos.length / 3, d = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
    pts.forEach((p, i) => {
      d.subVectors(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      a.set(0, 0, 1); if (Math.abs(d.z) > 0.9) a.set(1, 0, 0);
      b.crossVectors(d, a).normalize(); a.crossVectors(b, d).normalize();
      for (let s = 0; s <= sides; s++) {
        const t = (s / sides) * Math.PI * 2, n = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t));
        this.vert(p.clone().addScaledVector(n, rad[i]), n, s / sides, i / (pts.length - 1), shade, 0, 0);
      }
    });
    for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < sides; s++) {
      const k = base + i * (sides + 1) + s, w = sides + 1;
      this.idx.push(k, k + 1, k + w, k + 1, k + w + 1, k + w);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** One species, near (lod 0) or far (lod 1). */
export function treeGeometry(kind: TreeKind, lod: 0 | 1, seed = 7): THREE.BufferGeometry {
  const c = new Cards(), r = mulberry(seed * 131 + kind.length * 17 + kind.charCodeAt(0)), R = () => r() * 2 - 1, near = lod === 0, sides = near ? 7 : 4;
  if (kind === 'pine' || kind === 'fir') {
    const H = kind === 'fir' ? 10.5 : 11.5, low = kind === 'fir' ? 0.9 : 3.6, W = kind === 'fir' ? 2.7 : 2.5;
    c.limb([V(0, -0.8, 0), V(0.05, H * 0.5, 0.03), V(0, H * 0.96, 0)], [0.3, 0.17, 0.03], sides);
    c.heart(low - 0.2, H - 0.5, W * (kind === 'fir' ? 0.66 : 0.5), near ? 7 : 5, 0.42);
    const tiers = near ? (kind === 'fir' ? 13 : 10) : 7;
    for (let t = 0; t < tiers; t++) {
      const f = t / tiers, y = lerp(low, H - 0.9, Math.pow(f, 0.92)), len = (W * Math.pow(1 - f, 0.82) + 0.42) * (near ? 1 : 1.12), n = near ? (f < 0.55 ? 7 : 6) : 4, droop = lerp(1.05, 0.7, f);
      for (let k = 0; k < n; k++) {
        const a = ((k + (t % 2) * 0.5 + r() * 0.35) / n) * Math.PI * 2, dir = V(Math.cos(a), 0, Math.sin(a)), side = V(-Math.sin(a), 0, Math.cos(a));
        const l = len * (0.85 + r() * 0.3), up = dir.clone().multiplyScalar(l / 2); up.y = -droop * l * 0.42;
        const o = V(0, y + r() * 0.2, 0).add(up);
        c.quad(o, side.multiplyScalar(l * (near ? 0.5 : 0.85)), up, r() < 0.5 ? CELL.needle : CELL.needle2, (p) => V(p.x * 0.6, 0.62, p.z * 0.6).normalize(), (p) => clamp(0.34 + (Math.hypot(p.x, p.z) / (len + 0.01)) * 0.72, 0.25, 1), 0.25 + f * 0.6);
      }
    }
    for (let k = 0; k < 2; k++) { const a = k * 1.57; c.quad(V(0, H - 0.55, 0), V(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55), V(0, 0.95, 0), CELL.needle, () => V(0, 1, 0), () => 0.95, 0.9); }
    return c.geometry();
  }
  if (kind === 'cypress') {
    c.limb([V(0, -0.8, 0), V(0, 2.5, 0)], [0.2, 0.13], sides);
    const n = near ? 54 : 16;
    for (let k = 0; k < n; k++) {
      const f = (k + r()) / n, a = r() * 6.28, w = 0.95 * Math.sin(Math.PI * Math.pow(clamp(f * 0.94 + 0.05), 0.7)), y = 0.5 + f * 9.2;
      const o = V(Math.cos(a) * w * 0.55, y, Math.sin(a) * w * 0.55), s = near ? 0.75 : 1.25;
      c.quad(o, V(-Math.sin(a) * s * 0.7, 0, Math.cos(a) * s * 0.7), V(Math.cos(a) * 0.12, s * 1.25, Math.sin(a) * 0.12), CELL.small, (p) => V(p.x, 0.35, p.z).normalize(), () => 0.5 + r() * 0.45, f * 0.6);
    }
    return c.geometry();
  }
  if (kind === 'dead') {
    c.limb([V(0, -0.8, 0), V(0.12, 1.9, 0.1), V(-0.15, 3.6, 0.2), V(0.25, 5.2, 0)], [0.32, 0.23, 0.14, 0.04], sides, 0.75);
    const n = near ? 9 : 4;
    for (let k = 0; k < n; k++) { const a = (k / n) * 6.28 + r(), s = 1.5 + r() * 0.9, y = 2 + r() * 2.2, d = V(Math.cos(a), 0, Math.sin(a)); c.quad(V(d.x * s * 0.42, y + s * 0.7, d.z * s * 0.42), V(-d.z * s * 0.7, 0, d.x * s * 0.7), V(d.x * s * 0.42, s * 0.9, d.z * s * 0.42), CELL.bare, () => V(0, 1, 0), () => 0.75, 0.3); }
    return c.geometry();
  }
  // broad-leaved: a forked trunk and a crown made of a few round clumps
  const tall = kind === 'birch' ? 8.8 : kind === 'willow' ? 6.6 : 7.6, wide = kind === 'birch' ? 1.9 : kind === 'willow' ? 3.4 : 3.5, trunk = kind === 'birch' ? 0.17 : 0.34;
  c.limb([V(0, -0.8, 0), V(0.14, tall * 0.24, 0.05), V(-0.08, tall * 0.46, 0.1), V(0.1, tall * 0.72, 0)], [trunk * 1.25, trunk, trunk * 0.72, trunk * 0.2], sides, kind === 'birch' ? 2 : 1);
  const clumps: { o: THREE.Vector3; r: number }[] = [{ o: V(0, tall * 0.80, 0), r: wide * 0.62 }];
  const arms = kind === 'birch' ? 5 : 7;
  for (let k = 0; k < arms; k++) {
    const a = (k / arms) * 6.28 + R() * 0.45, y = tall * (0.40 + r() * 0.34), d = wide * (0.46 + r() * 0.36);
    const o = V(Math.cos(a) * d, y, Math.sin(a) * d);
    clumps.push({ o, r: wide * (0.32 + r() * 0.24) });
    if (near) c.limb([V(0, tall * 0.33, 0.05), V(o.x * 0.5, lerp(tall * 0.33, y, 0.65), o.z * 0.5), o], [trunk * 0.55, trunk * 0.34, 0.03], 5, kind === 'birch' ? 2 : 1);
  }
  const mid = V(0, tall * 0.6, 0), per = near ? (kind === 'birch' ? 15 : 18) : 5;
  for (const m of clumps) for (let k = 0; k < per; k++) {
    const t = Math.acos(1 - 1.75 * ((k + 0.5) / per)), a = k * 2.399 + r(), d = V(Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a));
    const s = m.r * (near ? 0.56 : 0.95) * (0.75 + r() * 0.5), o = m.o.clone().addScaledVector(d, m.r * (near ? 0.62 + r() * 0.34 : 0.45));
    const x = V(R(), R() * 0.5, R()).cross(d).normalize(), y2 = d.clone().cross(x).normalize().addScaledVector(d, 0.25);
    c.quad(o, x.multiplyScalar(s), y2.multiplyScalar(s), kind === 'oak' || kind === 'autumn' ? (r() < 0.5 ? CELL.broad : CELL.small) : CELL.small,
      (p) => p.clone().sub(m.o).normalize().multiplyScalar(0.7).add(p.clone().sub(mid).normalize()).normalize(),
      (p) => clamp(0.42 + (p.distanceTo(mid) / (wide * 1.25)) * 0.42 + (p.y - mid.y) * 0.06, 0.28, 1), 0.55);
  }
  if (kind === 'willow') for (let k = 0; k < (near ? 26 : 9); k++) {
    const a = k * 2.399, d = wide * (0.75 + r() * 0.5), h = 1.9 + r() * 0.7, y = tall * 0.66 - r() * 0.6;
    c.quad(V(Math.cos(a) * d, y - h * 0.7, Math.sin(a) * d), V(-Math.sin(a) * 1.1, 0, Math.cos(a) * 1.1), V(Math.cos(a) * -0.12, h, Math.sin(a) * -0.12), CELL.willow, (p) => V(p.x, 0.8, p.z).normalize(), (p) => clamp(0.45 + (p.y / tall) * 0.6, 0.35, 1), 1.0);
  }
  return c.geometry();
}

export const leafPatch = (key: string, uniforms: Record<string, { value: unknown }>): Patch => ({
  key,
  uniforms,
  vertPars: 'attribute vec3 aT; varying vec3 vT; varying float vTone;',
  vert: /* glsl */ `
    vT = aT; vTone = 0.;
    #ifdef USE_INSTANCING
      vec3 io = instanceMatrix[3].xyz; vTone = h21(io.xz * .37);
      float sw = aT.z * (.35 + .65 * smoothstep(0., 8., transformed.y));
      float gust = sin(uTime * 1.3 + io.x * .11 + io.z * .07) * .5 + sin(uTime * 3.1 + transformed.x * 1.7 + io.z) * .22 + sin(uTime * 5.3 + transformed.z * 2.3 + transformed.y) * .10;
      transformed.xz += uWind * gust * sw * .34;
    #endif`,
});

export function leafMaterial(atlas: THREE.Texture, leafA: string, leafB: string, key: string): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: atlas, alphaTest: 0.02, side: THREE.DoubleSide, roughness: 0.82, metalness: 0 });
  const p = leafPatch(key, { uLeafA: { value: new THREE.Color(leafA) }, uLeafB: { value: new THREE.Color(leafB) }, uSunC: { value: new THREE.Color(1, 1, 1) } });
  return enhance(m, {
    ...p,
    fragPars: 'uniform vec3 uLeafA, uLeafB, uSunC; varying vec3 vT; varying float vTone;',
    color: /* glsl */ `
      float leafy = vT.y;
      { vec2 td = fwidth(vMapUv) * vec2(2048., 1024.); diffuseColor.a *= 1. + max(0., log2(max(td.x, td.y))) * .24; }
      if (leafy > .5 && diffuseColor.a < .36) discard;
      if (leafy > .1 && leafy < .5) {
        diffuseColor.a = 1.; diffuseColor.rgb = mix(uLeafA, uLeafB, vTone * .4) * vT.x * (.55 + .6 * vn(vW.xz * 3. + vW.y * 4.));
      } else if (leafy < .5) {
        diffuseColor.a = 1.;
        float g = vn(vec2(vMapUv.x * 22., vW.y * 1.4)) * .6 + vn(vec2(vMapUv.x * 50., vW.y * 5.)) * .4;
        vec3 bark = mix(vec3(.052,.036,.024), vec3(.20,.155,.11), g);
        if (vT.x > 1.5) bark = mix(vec3(.62,.60,.55), vec3(.05), smoothstep(.62, .7, vn(vec2(vMapUv.x * 5., vW.y * 5.5))));
        diffuseColor.rgb = bark * min(vT.x, 1.);
      } else {
        vec3 tint = mix(uLeafA, uLeafB, clamp(vTone * .8 + diffuseColor.g * .35 - .1, 0., 1.));
        diffuseColor.rgb = tint * (.12 + diffuseColor.rgb * diffuseColor.rgb * 1.1) * vT.x;
      }`,
    normal: /* glsl */ `
      normal = normalize(vNormal);
      { vec3 wnn = normalize((vec4(normal, 0.) * viewMatrix).xyz);
        float sn = uSnow * smoothstep(.45, .95, wnn.y + (vn(vW.xz * 2.1 + vW.y) - .5) * 1.1) * mix(.4, 1., leafy);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.70,.75,.81) * mix(1., .5 + .5 * vT.x, leafy), sn); }`,
    emissive: 'totalEmissiveRadiance += leafy * diffuseColor.rgb * uSunC * pow(max(dot(normalize(vW - cameraPosition), uSunDir), 0.), 3.) * .32 * vT.x;',
  });
}

const NEAR = 62;
/** All trees on the map, near ones in detail and the rest simplified. */
export class Forest {
  readonly group = new THREE.Group();
  private sets: { kind: TreeKind; list: Tree[]; near: THREE.InstancedMesh; far: THREE.InstancedMesh }[] = [];
  private mat: THREE.MeshStandardMaterial;
  private sunC: THREE.Color;
  private last = new THREE.Vector3(1e9, 0, 0);
  private yaw = 99;
  constructor(private land: Land, atlas: THREE.Texture, private detail: number) {
    const b = land.map.biome;
    this.mat = leafMaterial(atlas, b.leaf[0], b.leaf[1], 'tree');
    const uni = { uSunC: { value: new THREE.Color(1, 1, 1) } };
    this.sunC = uni.uSunC.value;
    const compile = this.mat.onBeforeCompile;
    this.mat.onBeforeCompile = (s, r) => { compile.call(this.mat, s, r); s.uniforms.uSunC = uni.uSunC; };
    const dep = depthFor(leafPatch('tree', {}), { map: atlas, test: 0.4 });
    for (const kind of new Set(land.trees.map((t) => t.kind))) {
      const list = land.trees.filter((t) => t.kind === kind);
      const mk = (lod: 0 | 1, max: number) => {
        const m = new THREE.InstancedMesh(treeGeometry(kind, lod), this.mat, max);
        m.count = 0; m.castShadow = true; m.receiveShadow = lod === 0; m.customDepthMaterial = dep; m.frustumCulled = false;
        this.group.add(m);
        return m;
      };
      this.sets.push({ kind, list, near: mk(0, Math.min(list.length, 420)), far: mk(1, list.length) });
    }
  }
  light(c: THREE.Color, power: number) { this.sunC.copy(c).multiplyScalar(power); }
  touch() { this.last.set(1e9, 0, 0); }
  update(cam: THREE.Camera, focus: THREE.Vector3) {
    const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
    const yaw = Math.atan2(dir.x, dir.z);
    if (this.last.distanceTo(cam.position) < 3 && Math.abs(yaw - this.yaw) < 0.06) return;
    this.last.copy(cam.position); this.yaw = yaw;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
    const close = Math.min(NEAR, 28 + (120 - Math.min(110, cam.position.distanceTo(focus))) * 0.6) * this.detail;
    for (const set of this.sets) {
      let a = 0, b = 0;
      const max = set.near.instanceMatrix.count;
      for (const t of set.list) {
        if (!t.alive) continue;
        const dx = t.x - cam.position.x, dz = t.z - cam.position.z, d = Math.hypot(dx, dz, cam.position.y - t.y);
        // behind the camera and too far to throw a shadow into view
        if (dx * dir.x + dz * dir.z < -26 && d > 40) continue;
        m.compose(p.set(t.x, t.y - 0.15, t.z), q.setFromAxisAngle(up, t.r), s.setScalar(t.s));
        if (d < close && a < max) set.near.setMatrixAt(a++, m); else set.far.setMatrixAt(b++, m);
      }
      set.near.count = a; set.far.count = b;
      set.near.instanceMatrix.needsUpdate = set.far.instanceMatrix.needsUpdate = true;
    }
  }
  dispose() { for (const s of this.sets) for (const m of [s.near, s.far]) { m.geometry.dispose(); m.dispose(); } this.mat.dispose(); }
}

/** Grass lies in three layers: one tile of each repeats over the land, so a blade never leaves its place. Coming nearer only lets the finer layers grow. */
const LAYERS: readonly [span: number, share: number][] = [[48, 0.35], [96, 0.45], [190, 0.95]];

/** Grass that follows the view, bending in the wind, and keeping off roads and floors. */
export class Grass {
  readonly group = new THREE.Group();
  private uni: Record<string, { value: unknown }>;
  constructor(land: Land, surf: THREE.Texture, atlas: THREE.Texture, count: number) {
    const b = land.map.biome, n = Math.round(Math.sqrt(land.h.length)), half = new Uint16Array(land.h.length);
    for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(land.h[i]);
    const hTex = new THREE.DataTexture(half, n, n, THREE.RedFormat, THREE.HalfFloatType);
    hTex.minFilter = hTex.magFilter = THREE.LinearFilter; hTex.needsUpdate = true;
    this.uni = {
      tH: { value: hTex }, uSurf: { value: surf }, uFocus: { value: new THREE.Vector2() }, uNear: { value: 120 },
      uLow: { value: new THREE.Color(b.grass.low) }, uHigh: { value: new THREE.Color(b.grass.high) }, uTall: { value: b.grass.height }, uHTexel: { value: 1 / n }, uAmount: { value: b.grass.amount },
    };
    const place = /* glsl */ `
      uniform sampler2D tH, uSurf; uniform vec2 uFocus; uniform float uNear, uTall, uHTexel, uAmount; attribute vec4 aP; attribute float aS; varying float vTip; varying float vTone; varying float vFl;
      float gh(vec2 p){ return texture2D(tH, (p / 300. + .5) * (1. - uHTexel) + uHTexel * .5).r; }`;
    const body = (flower: boolean) => /* glsl */ `
      vec2 gp = uFocus + (fract(aP.xy - uFocus / aS) - .5) * aS;
      vec4 sf = texture2D(uSurf, gp / 300. + .5);
      float g0 = gh(gp); vec2 gr = vec2(gh(gp + vec2(1.3, 0.)) - g0, gh(gp + vec2(0., 1.3)) - g0) / 1.3;
      float n1 = vn(gp * .043 + 3.1), n4 = vn(gp * .11 + 40.);
      float keep = smoothstep(.62, .40, length(gr)) * smoothstep(.75, 1.7, g0) * (1. - smoothstep(.12, .4, max(max(sf.r, sf.g), max(sf.b, sf.a))));
      keep *= smoothstep(.5, .40, length(gp - uFocus) / aS) * (aS > 180. ? 1. : smoothstep(aS * (1.05 + .5 * aP.w), aS * (.75 + .5 * aP.w), uNear)) * step(max(abs(gp.x), abs(gp.y)), 148.);
      keep *= ${flower ? 'step(.60, n4) * step(aP.w, .8)' : 'smoothstep(0., .25, uAmount * 1.05 - aP.w + (n4 - .5) * .7)'};
      vTone = n1 * .6 + aP.w * .4; vFl = aP.z;
      float ca = cos(aP.z * 6.28), sa = sin(aP.z * 6.28);
      float gust = vn(gp * .09 + uWind * uTime * .9) * 1.5 - .45 + sin(uTime * 2.6 + gp.x * .8 + aP.z * 9.) * .16;`;
    if (count > 0) {
      // one tuft: seven bending blades
      const r = mulberry(5), pos: number[] = [], nor: number[] = [], idx: number[] = [];
      for (let k = 0; k < 7; k++) {
        const a = r() * 6.28, d = 0.10 + r() * 0.42, x = Math.cos(k * 2.4) * d, z = Math.sin(k * 2.4) * d, h = 0.42 + r() * 0.46, w = 0.026 + r() * 0.014, lean = 0.18 + r() * 0.34, cx = Math.cos(a), cz = Math.sin(a), b0 = pos.length / 3;
        for (const [t, ww] of [[0, 1], [0.5, 0.8], [1, 0]] as const) for (const s of ww ? [-1, 1] : [0]) {
          pos.push(x + cx * lean * t * t - cz * w * ww * s, h * t, z + cz * lean * t * t + cx * w * ww * s);
          nor.push(cx * 0.35, 1, cz * 0.35);
        }
        idx.push(b0, b0 + 1, b0 + 2, b0 + 1, b0 + 3, b0 + 2, b0 + 2, b0 + 3, b0 + 4);
      }
      this.group.add(this.mesh(pos, nor, null, idx, count, enhance(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75 }), {
        key: 'grass', uniforms: this.uni, vertPars: place,
        vert: `${body(false)}
          float tip = transformed.y; vTip = clamp(tip * 1.3, 0., 1.);
          vec3 q = transformed * vec3(1.25, uTall * (.7 + .7 * aP.w) * 1.35, 1.25) * keep;
          q.xz = mat2(ca, sa, -sa, ca) * q.xz; q.xz += uWind * gust * tip * tip * .55 * uTall * keep;
          transformed = vec3(gp.x + q.x, g0 + dot(gr, q.xz) + q.y - .03, gp.y + q.z);`,
        fragPars: 'uniform vec3 uLow, uHigh; varying float vTip; varying float vTone; varying float vFl;',
        color: 'diffuseColor.rgb = mix(uLow * .9, mix(uLow, uHigh, .4 + vTone * .8), vTip); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.70,.75,.81), uSnow * smoothstep(.5, 1., vTip) * .8);',
        normal: 'normal = normalize(vNormal);',
      })));
    }
    const fl = Math.round(count * 0.12 * b.grass.flowerAmount);
    if (fl > 20 && b.grass.flowers.length) {
      const cols = [0, 1, 2].map((i) => new THREE.Color(b.grass.flowers[i % b.grass.flowers.length]));
      const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
      for (let k = 0; k < 2; k++) {
        const a = k * 1.57, b0 = pos.length / 3;
        for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push((u - 0.5) * Math.cos(a) * 1.3, v * 1.05, (u - 0.5) * Math.sin(a) * 1.3); nor.push(0, 1, 0); uv.push((3 + u) / 4, v / 2); }
        idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
      }
      this.group.add(this.mesh(pos, nor, uv, idx, fl, enhance(new THREE.MeshStandardMaterial({ map: atlas, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.8 }), {
        key: 'flowers', uniforms: { ...this.uni, uF: { value: cols } }, vertPars: place,
        vert: `${body(true)}
          float tip = transformed.y; vTip = tip; vec3 q = transformed * (.55 + aP.w * .6) * keep;
          q.xz = mat2(ca, sa, -sa, ca) * q.xz; q.xz += uWind * gust * tip * .22 * keep;
          transformed = vec3(gp.x + q.x, g0 + dot(gr, q.xz) + q.y - .03, gp.y + q.z);`,
        fragPars: 'uniform vec3 uLow, uHigh, uF[3]; varying float vTip; varying float vTone; varying float vFl;',
        color: `{ float w = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)); vec3 f = vFl < .34 ? uF[0] : vFl < .67 ? uF[1] : uF[2];
          diffuseColor.rgb = mix(mix(uLow, uHigh, .6) * diffuseColor.rgb, f, smoothstep(.86, .97, w)); }`,
        normal: 'normal = normalize(vNormal);',
      })));
    }
  }
  private mesh(pos: number[], nor: number[], uv: number[] | null, idx: number[], count: number, mat: THREE.Material) {
    const total = LAYERS.reduce((q, l) => q + l[1], 0); count = Math.round(count * total);
    const g = new THREE.InstancedBufferGeometry(), r = mulberry(count + 3), a = new Float32Array(count * 4);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    for (let i = 0; i < a.length; i++) a[i] = r();
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4));
    const s = new Float32Array(count); for (let i = 0; i < count; i++) { let q = ((i + 0.5) / count) * total, k = 0; while (k < LAYERS.length - 1 && q > LAYERS[k][1]) q -= LAYERS[k++][1]; s[i] = LAYERS[k][0]; }
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 1));
    g.instanceCount = count;
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false; m.receiveShadow = true;
    m.layers.set(1);
    return m;
  }
  update(focus: THREE.Vector3, dist: number) {
    (this.uni.uFocus.value as THREE.Vector2).set(focus.x, focus.z);
    this.uni.uNear.value = dist * 1.75;
  }
  dispose() { this.group.children.forEach((m) => { (m as THREE.Mesh).geometry.dispose(); ((m as THREE.Mesh).material as THREE.Material).dispose(); }); (this.uni.tH.value as THREE.Texture).dispose(); }
}
