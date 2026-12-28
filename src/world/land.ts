import * as THREE from 'three';
import { Noise, clamp, lerp, mulberry, smooth } from './noise';
import type { MapDef, TreeKind } from './maps';
import { enhance } from './shared';
import type { Layers } from './textures';

/** The part of the map that is played on reaches this far from the middle. */
export const HALF = 150;
const STEP = 1.25;
const CELLS = (HALF * 2) / STEP;
const SURF = 1024;

export interface Tree { x: number; y: number; z: number; s: number; r: number; kind: TreeKind; tone: number; alive: boolean }
export interface Node { kind: 'stone' | 'gold'; x: number; z: number; r: number }

export class Land {
  readonly h: Float32Array;
  readonly noise: Noise;
  readonly trees: Tree[] = [];
  readonly nodes: Node[] = [];
  readonly liquid: boolean;
  constructor(readonly map: MapDef) {
    this.noise = new Noise(map.seed);
    this.liquid = map.liquid !== 'none';
    const n = CELLS + 1;
    this.h = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.h[j * n + i] = map.height(this.noise, i * STEP - HALF, j * STEP - HALF);
    this.scatter();
  }

  /** Height of the ground. */
  y(x: number, z: number): number {
    const fx = (x + HALF) / STEP, fz = (z + HALF) / STEP;
    if (fx < 0 || fz < 0 || fx >= CELLS || fz >= CELLS) return this.map.height(this.noise, x, z);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, n = CELLS + 1, k = j * n + i, h = this.h;
    // the two triangles of the drawn mesh, so nothing floats or sinks
    return u + v < 1 ? h[k] + (h[k + 1] - h[k]) * u + (h[k + n] - h[k]) * v
      : h[k + n + 1] + (h[k + n] - h[k + n + 1]) * (1 - u) + (h[k + 1] - h[k + n + 1]) * (1 - v);
  }
  slope(x: number, z: number, d = 1.6): number {
    const a = (this.y(x + d, z) - this.y(x - d, z)) / (2 * d), b = (this.y(x, z + d) - this.y(x, z - d)) / (2 * d);
    return Math.hypot(a, b);
  }
  normal(x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
    const d = 0.9;
    return out.set(this.y(x - d, z) - this.y(x + d, z), 2 * d, this.y(x, z - d) - this.y(x, z + d)).normalize();
  }
  /** Can someone walk here? */
  walkable(x: number, z: number): boolean {
    if (Math.abs(x) > HALF - 6 || Math.abs(z) > HALF - 6) return false;
    const y = this.y(x, z);
    if (this.map.liquid === 'lava' ? y < 0.25 : this.map.liquid === 'ice' ? false : y < -1.1) return false;
    return this.slope(x, z) < 0.95;
  }
  /** Can something be built here? */
  buildable(x: number, z: number): boolean {
    return Math.hypot(x, z) < 112 && this.y(x, z) > 0.55 && this.slope(x, z) < 0.62;
  }
  /** Surface something stands on: ice covers the lake. */
  floor(x: number, z: number): number { return this.map.liquid === 'ice' ? Math.max(this.y(x, z), 0.02) : this.y(x, z); }

  private scatter() {
    const { map, noise } = this, b = map.biome, r = mulberry(map.seed * 7 + 5);
    // rich ground for quarries and mines, first, so that trees keep off it
    const want: [Node['kind'], number, number, number][] = [
      ['stone', 34, 52, 1], ['stone', 48, 78, 2], ['stone', 74, 104, 2], ['gold', 44, 66, 1], ['gold', 66, 104, 3],
    ];
    if (map.nodes) for (const [kind, x, z] of map.nodes) this.nodes.push({ kind, x, z, r: 5.5 });
    else for (const [kind, lo, hi, count] of want) {
      for (let c = 0, tries = 0; c < count && tries < 900; tries++) {
        const a = r() * Math.PI * 2, d = lerp(lo, hi, r()), x = Math.cos(a) * d, z = Math.sin(a) * d;
        if (!this.buildable(x, z) || this.slope(x, z, 4) > 0.36 || this.y(x, z) < 1.2) continue;
        if (this.nodes.some((q) => Math.hypot(q.x - x, q.z - z) < 30)) continue;
        this.nodes.push({ kind, x, z, r: 5.5 });
        c++;
      }
    }
    // a few groves within reach of the keep on every map, so that there is always wood to cut
    const r2 = mulberry(map.seed * 13 + 1), groves: [number, number][] = map.groves ?? [];
    if (!map.groves) for (const [lo, hi, count] of [[42, 54, 3], [58, 82, 3]]) for (let c = 0, tries = 0; c < count && tries < 700; tries++) {
      const a = r2() * Math.PI * 2, d = lerp(lo, hi, r2()), x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!this.buildable(x, z) || this.y(x, z) < 1 || this.slope(x, z, 4) > 0.3) continue;
      if (groves.some((q) => Math.hypot(q[0] - x, q[1] - z) < (tries < 400 ? 42 : 30)) || this.nodes.some((q) => Math.hypot(q.x - x, q.z - z) < 13) || map.gates.some((g) => Math.hypot(g.x - x, g.z - z) < 22)) continue;
      groves.push([x, z]); c++;
    }
    const kinds = Object.entries(b.trees) as [TreeKind, number][], sum = kinds.reduce((s, k) => s + k[1], 0);
    const cell = 4.6;
    for (let gz = -300; gz < 300; gz += cell) for (let gx = -300; gx < 300; gx += cell) {
      const x = gx + r() * cell, z = gz + r() * cell, d = Math.hypot(x, z), dice = r(), pick = r() * sum, s0 = r(), t0 = r(), rot = r() * 6.28;
      if (d > 300 || d < 30 || (map.bare?.(x, z) && d < 100)) continue;
      const far = smooth(105, 190, d);
      const wood = noise.fbm(x / 46 + 9, z / 46 - 4, 3) * 0.5 + 0.5;
      const cut = 1 - b.woods - far * 0.22 + smooth(58, 30, d) * 0.4;
      const dens = smooth(cut - 0.05, cut + 0.09, wood) * (0.9 - far * 0.35) + 0.02;
      let grove = 0; if (d < 110) for (const [gx2, gz2] of groves) grove = Math.max(grove, smooth(18, 9, Math.hypot(x - gx2, z - gz2)) * 0.82);
      if (dice > Math.max(dens, grove)) continue;
      const y = this.y(x, z);
      if (this.liquid && y < 0.7) continue;
      if (this.slope(x, z) > 0.85 || y > 70) continue;
      if (map.gates.some((g) => Math.hypot(g.x - x, g.z - z) < 13) || this.nodes.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 4)) continue;
      let k = 0, acc = 0;
      while (k < kinds.length - 1 && (acc += kinds[k][1]) < pick) k++;
      this.trees.push({ x, y, z, s: 0.72 + s0 * 0.62, r: rot, kind: kinds[k][0], tone: t0, alive: true });
    }
  }

  /** Grid line positions: even steps over the playing field, then stretching out to the horizon. */
  private static lines(): number[] {
    const a: number[] = [];
    let d = HALF, s = STEP;
    const out: number[] = [];
    for (let i = 0; i < 40; i++) { s *= 1.125; d += s; out.push(d); }
    for (let i = out.length - 1; i >= 0; i--) a.push(-out[i]);
    for (let i = 0; i <= CELLS; i++) a.push(i * STEP - HALF);
    a.push(...out);
    return a;
  }

  /** Ground and water geometry in one pass. */
  build(): { ground: THREE.BufferGeometry[]; water: THREE.BufferGeometry | null } {
    const L = Land.lines(), n = L.length, H = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = this.y(L[i], L[j]);
    const at = (i: number, j: number) => H[clamp(j, 0, n - 1) * n + clamp(i, 0, n - 1)];
    const ground: THREE.BufferGeometry[] = [];
    const T = 8, size = Math.ceil((n - 1) / T);
    for (let tj = 0; tj < T; tj++) for (let ti = 0; ti < T; ti++) {
      const i0 = ti * size, j0 = tj * size, i1 = Math.min(n - 1, i0 + size), j1 = Math.min(n - 1, j0 + size), w = i1 - i0 + 1, d = j1 - j0 + 1;
      if (w < 2 || d < 2) continue;
      const pos = new Float32Array(w * d * 3), nor = new Float32Array(w * d * 3), ao = new Float32Array(w * d);
      const v = new THREE.Vector3();
      for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
        const gi = i0 + i, gj = j0 + j, k = j * w + i, h = at(gi, gj);
        pos.set([L[gi], h, L[gj]], k * 3);
        const ia = Math.max(0, gi - 1), ib = Math.min(n - 1, gi + 1), ja = Math.max(0, gj - 1), jb = Math.min(n - 1, gj + 1);
        v.set((at(ia, gj) - at(ib, gj)) / (L[ib] - L[ia]), 1, (at(gi, ja) - at(gi, jb)) / (L[jb] - L[ja])).normalize();
        nor.set([v.x, v.y, v.z], k * 3);
        const m = (at(gi - 4, gj) + at(gi + 4, gj) + at(gi, gj - 4) + at(gi, gj + 4)) / 4 - h;
        ao[k] = clamp(1 - Math.max(0, m) * 0.16, 0.5, 1);
      }
      const idx: number[] = [];
      for (let j = 0; j < d - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('ao', new THREE.BufferAttribute(ao, 1));
      g.setIndex(idx);
      g.computeBoundingSphere();
      ground.push(g);
    }
    let water: THREE.BufferGeometry | null = null;
    if (this.liquid) {
      const pos: number[] = [], depth: number[] = [], idx: number[] = [], id = new Int32Array(n * n).fill(-1);
      const vert = (i: number, j: number) => {
        const k = j * n + i;
        if (id[k] < 0) { id[k] = depth.length; pos.push(L[i], 0, L[j]); depth.push(-H[k]); }
        return id[k];
      };
      for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
        if (Math.min(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)) > 0.5) continue;
        const a = vert(i, j), b = vert(i, j + 1), c = vert(i + 1, j), e = vert(i + 1, j + 1);
        idx.push(a, b, c, c, b, e);
      }
      if (idx.length) {
        water = new THREE.BufferGeometry();
        water.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        water.setAttribute('depth', new THREE.Float32BufferAttribute(depth, 1));
        water.setIndex(idx);
        water.computeBoundingSphere();
      }
    }
    return { ground, water };
  }
}

/** Paintable layer over the ground: trodden earth, paving, tilled soil and scorch marks. */
export class Surface {
  readonly data = new Uint8Array(SURF * SURF * 4);
  readonly tex: THREE.DataTexture;
  constructor() {
    this.tex = new THREE.DataTexture(this.data, SURF, SURF);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    this.tex.needsUpdate = true;
  }
  clear() { this.data.fill(0); this.tex.needsUpdate = true; }
  /** Dab one channel (0 earth, 1 paving, 2 no grass, 3 scorch) with a soft round brush. */
  dab(ch: 0 | 1 | 2 | 3, x: number, z: number, r: number, amount: number, soft = 0.5) {
    const s = SURF / (HALF * 2), cx = (x + HALF) * s, cz = (z + HALF) * s, R = r * s;
    const x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(SURF - 1, Math.ceil(cx + R)), z0 = Math.max(0, Math.floor(cz - R)), z1 = Math.min(SURF - 1, Math.ceil(cz + R));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const d = Math.hypot(i - cx, j - cz) / R;
      if (d >= 1) continue;
      const k = (j * SURF + i) * 4 + ch, v = 255 * amount * smooth(1, 1 - soft, d);
      if (v > this.data[k]) this.data[k] = v;
    }
    this.tex.needsUpdate = true;
  }
  line(ch: 0 | 1 | 2 | 3, ax: number, az: number, bx: number, bz: number, r: number, amount: number, soft = 0.5) {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (r * 0.5)));
    for (let i = 0; i <= n; i++) this.dab(ch, lerp(ax, bx, i / n), lerp(az, bz, i / n), r, amount, soft);
  }
  rect(ch: 0 | 1 | 2 | 3, x: number, z: number, w: number, d: number, rot: number, amount: number, soft = 1.5) {
    const s = SURF / (HALF * 2), R = Math.hypot(w, d) / 2 + soft, c = Math.cos(rot), q = Math.sin(rot);
    const x0 = Math.max(0, Math.floor((x - R + HALF) * s)), x1 = Math.min(SURF - 1, Math.ceil((x + R + HALF) * s));
    const z0 = Math.max(0, Math.floor((z - R + HALF) * s)), z1 = Math.min(SURF - 1, Math.ceil((z + R + HALF) * s));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const dx = i / s - HALF - x, dz = j / s - HALF - z, u = Math.abs(dx * c - dz * q) - w / 2, v = Math.abs(dx * q + dz * c) - d / 2;
      const e = Math.hypot(Math.max(u, 0), Math.max(v, 0));
      if (e >= soft) continue;
      const k = (j * SURF + i) * 4 + ch, val = 255 * amount * (1 - e / soft);
      if (val > this.data[k]) this.data[k] = val;
    }
    this.tex.needsUpdate = true;
  }
  at(ch: number, x: number, z: number): number {
    const s = SURF / (HALF * 2), i = Math.floor((x + HALF) * s), j = Math.floor((z + HALF) * s);
    return i < 0 || j < 0 || i >= SURF || j >= SURF ? 0 : this.data[(j * SURF + i) * 4 + ch] / 255;
  }
}

/** Rings and washes of colour laid on the ground while planning. `rings`: x, z, radius, tone (1 good, 2 bad, 3 gold, 4 ice). */
const lensTex = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat); lensTex.needsUpdate = true;
export const LENS = { uLens: { value: lensTex as THREE.Texture }, uLensOn: { value: 0 }, uRings: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) } };

/** Ground material: seven layered surfaces chosen by height, slope, noise and the painted layer. */
export function groundMaterial(map: MapDef, tex: Layers, surf: Surface): THREE.MeshStandardMaterial {
  const b = map.biome;
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  return enhance(m, {
    key: `ground-${map.liquid === 'lava' ? 'lava' : 'land'}`,
    uniforms: {
      ...LENS, tC: { value: tex.c }, tN: { value: tex.n }, uSurf: { value: surf.tex },
      uTintA: { value: new THREE.Color(b.tints[0]) }, uTintB: { value: new THREE.Color(b.tints[1]) },
      uLine: { value: b.snowline }, uShore: { value: map.liquid === 'none' ? 0 : 1 }, uWoods: { value: b.woods * 2.2 }, uWoodCol: { value: new THREE.Color(b.leaf[0]).lerp(new THREE.Color(b.leaf[1]), 0.25).multiplyScalar(0.8).lerp(new THREE.Color(0.8, 0.86, 0.92), b.snow * 0.55) },
    },
    vertPars: 'attribute float ao; varying float vAo; varying vec3 vN;',
    vert: 'vAo = ao; vN = normal;',
    fragPars: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2DArray tC, tN; uniform sampler2D uSurf; uniform vec3 uTintA, uTintB; uniform float uLine, uShore, uWoods; uniform vec3 uWoodCol; uniform sampler2D uLens; uniform float uLensOn; uniform vec4 uRings[4];
      varying float vAo; varying vec3 vN;
      vec3 gCol; vec3 gNor; float gRough;
      void lay(float w, float layer, vec2 uv, vec2 dx, vec2 dy, vec3 tint, vec3 ax, vec3 ay, float sharp){
        if (w < .004) return;
        vec3 c = textureGrad(tC, vec3(uv, layer), dx, dy).rgb * tint;
        vec3 n = textureGrad(tN, vec3(uv, layer), dx, dy).rgb;
        float l = dot(c, vec3(.33));
        float k = clamp(w + (w * (1. - w)) * 4. * (l * 2.2 - .5) * sharp, 0., 1.);
        gCol = mix(gCol, c, k); gRough = mix(gRough, n.b, k);
        n.xy = n.xy * 2. - 1.;
        gNor = mix(gNor, ax * n.x + ay * n.y, k);
      }`,
    color: /* glsl */ `
      vec3 wn = normalize(vN);
      vec2 P = vW.xz * vec2(1., -1.);
      vec2 dPx = dFdx(P), dPy = dFdy(P);
      float far = smoothstep(60., 210., length(vW - cameraPosition));
      vec2 suv = vW.xz / ${(HALF * 2).toFixed(1)} + .5;
      vec4 sf = (abs(vW.x) < ${HALF}. && abs(vW.z) < ${HALF}.) ? texture2D(uSurf, suv) : vec4(0.);
      float n1 = vn(vW.xz * .043 + 3.1), n2 = vn(vW.xz * .23), n3 = vn(vW.xz * 1.7);
      float rag = (n2 - .5) * .7 + (n3 - .5) * .5;
      float slope = 1. - wn.y;
      vec3 X = vec3(1,0,0), Y = vec3(0,1,0), Z = vec3(0,0,-1);
      gNor = vec3(0.); gRough = 1.; gCol = vec3(0.);
      vec3 macro = mix(vec3(.80,.84,.78), vec3(1.14,1.10,1.02), vn(vW.xz * .017) * .6 + n1 * .4);
      lay(1., 0., P * .21, dPx * .21, dPy * .21, uTintA * macro, X, Z, 0.);
      if (far > .01) lay(far * .85, 0., P * .062, dPx * .062, dPy * .062, uTintA * macro, X, Z, 0.);
      lay(smoothstep(.40, .72, n1 + rag * .28), 1., P * .17, dPx * .17, dPy * .17, uTintB * macro, X, Z, .6);
      lay(uShore * smoothstep(1.5, .5, vW.y + rag * .9), 4., P * .16, dPx * .16, dPy * .16, vec3(1.), X, Z, .5);
      lay(smoothstep(.25, .75, sf.r + rag * .35 * step(.02, sf.r)), 2., P * .16, dPx * .16, dPy * .16, vec3(1.), X, Z, .7);
      lay(smoothstep(-14., 26., vW.y - uLine + rag * 26. + (vn(vW.xz * .02) - .5) * 40.) * smoothstep(.50, .22, slope), 5., P * .07, dPx * .07, dPy * .07, vec3(1.), X, Z, .3);
      float hi = smoothstep(18., 70., vW.y) * smoothstep(150., 230., length(vW.xz));
      float cl = smoothstep(.17, .31, slope * (1. + hi * 1.1) + rag * (.10 + hi * .12) + hi * (vn(vW.xz * .021 + 7.) - .5) * .28);
      { float woods = smoothstep(190., 330., length(vW.xz)) * smoothstep(1.5, 5., vW.y) * smoothstep(78., 30., vW.y + rag * 14.) * uWoods; gCol = mix(gCol, uWoodCol * (.45 + .75 * vn(vW.xz * .16) * vn(vW.xz * .5 + 3.) * 1.8), woods * smoothstep(.36, .56, vn(vW.xz * .012 + 2.) + (n1 - .5) * .3)); }
      if (cl > .004) {
        vec3 aw = pow(abs(wn), vec3(5.)); aw /= aw.x + aw.y + aw.z;
        float s = .058;
        vec2 ux = vec2(vW.z, vW.y), uz = vec2(vW.x, vW.y), xx = dFdx(ux), xy = dFdy(ux), zx = dFdx(uz), zy = dFdy(uz);
        vec3 tint = mix(vec3(1.), uTintB, .55);
        vec3 bc = gCol, bn = gNor; float br = gRough;
        // two sizes of the same rock, traded against each other, so that no cliff shows a pattern
        vec3 c = vec3(0.), na = vec3(0.), nb = vec3(0.), nc = vec3(0.); float tw = smoothstep(.36, .64, vn(vW.xz * .035 + vW.y * .045 + 4.));
        for (int i = 0; i < 2; i++) { float w = i == 0 ? 1. - tw : tw; if (w < .01) continue; float q = i == 0 ? s : s * .43; vec2 o = i == 0 ? vec2(0.) : vec2(.37, .61);
          c += w * (textureGrad(tC, vec3(ux * q + o, 3.), xx * q, xy * q).rgb * aw.x + textureGrad(tC, vec3(uz * q + o, 3.), zx * q, zy * q).rgb * aw.z + textureGrad(tC, vec3(P * q + o, 3.), dPx * q, dPy * q).rgb * aw.y);
          na += w * (textureGrad(tN, vec3(ux * q + o, 3.), xx * q, xy * q).rgb * 2. - 1.); nb += w * (textureGrad(tN, vec3(uz * q + o, 3.), zx * q, zy * q).rgb * 2. - 1.); nc += w * (textureGrad(tN, vec3(P * q + o, 3.), dPx * q, dPy * q).rgb * 2. - 1.); }
        vec3 no = vec3(0., na.y, na.x) * aw.x + vec3(nb.x, nb.y, 0.) * aw.z + (X * nc.x + Z * nc.y) * aw.y;
        c *= tint * (.85 + .3 * vn(vec2(vW.y * .35, n1 * 3.)));
        gCol = mix(gCol, c, cl); gNor = mix(gNor, no * 1.25, cl); gRough = mix(gRough, .92, cl);
        // snow and moss lie on the ledges
        gCol = mix(gCol, bc, cl * smoothstep(.45, .8, wn.y + no.y * .4) * .5);
      }
      float pv = smoothstep(.3, .7, sf.g + rag * .3 * step(.02, sf.g));
      lay(pv, 6., P * .2, dPx * .2, dPy * .2, vec3(1.), X, Z, .8);
      gCol = mix(gCol, mix(vec3(.62,.69,.77), vec3(.74,.78,.83), n2), uSnow * pv * smoothstep(.35, .75, n2 * .6 + n3 * .5) * .7);
      float damp = max(uWet * .8, uShore * smoothstep(.75, .1, vW.y));
      gCol *= mix(1., .55, damp); gRough = mix(gRough, .32, damp * .8);
      gCol = mix(gCol, vec3(.018,.015,.013), sf.a * smoothstep(.1, .8, sf.a + rag * .5) * .85);
      if (uLensOn > .01 && abs(vW.x) < 149. && abs(vW.z) < 149.) { float g = texture2D(uLens, suv).r; float hatch = smoothstep(.35, .5, abs(fract((vW.x + vW.z) * .22) - .5));
        vec3 bad = vec3(.85,.10,.05), mid = vec3(.85,.55,.08), ok = vec3(.12,.62,.42); vec3 w = g < .35 ? mix(bad, mid, g / .35) : mix(mid, ok, min(1., (g - .35) / .5)); float e = smoothstep(125., 100., length(vW.xz));
        gCol = mix(gCol, mix(vec3(dot(gCol, vec3(.33))) * .7, w, g < .1 ? .22 + .26 * hatch : .34), uLensOn * e * .85); }
      diffuseColor.rgb = gCol * vAo;`,
    rough: 'roughnessFactor = clamp(gRough, .08, 1.);',
    normal: 'normal = normalize((viewMatrix * vec4(normalize(wn + gNor * mix(1.05, .5, far)), 0.)).xyz);',
    emissive: /* glsl */ `
      for (int i = 0; i < 4; i++) { vec4 q = uRings[i]; if (q.z > 0.) { float d = length(vW.xz - q.xy); if (d < q.z + 1.) { vec3 k = q.w < 1.5 ? vec3(.25,.9,.45) : q.w < 2.5 ? vec3(1.,.16,.08) : q.w < 3.5 ? vec3(1.,.72,.25) : vec3(.35,.8,1.); float a = atan(vW.z - q.y, vW.x - q.x); float dash = smoothstep(.2, .35, abs(fract(a * q.z * .16 + uTime * .12) - .5));
        totalEmissiveRadiance += k * (smoothstep(.55, .0, abs(d - q.z)) * dash * .8 + smoothstep(q.z, q.z * .55, d) * .015 + smoothstep(q.z * .8, q.z, d) * step(d, q.z) * .05) * mix(1., .55, uNight); } } }` + (map.liquid === 'lava' ? `
      { float ck = textureGrad(tN, vec3(P * .062, 0.), dPx * .062, dPy * .062).b; float hot = smoothstep(.48, .78, vn(vW.xz * .045 + 9.)); float cr = smoothstep(.87, .99, ck) * hot * (1. - cl) * (1. - smoothstep(.2, .6, sf.r));
      totalEmissiveRadiance += mix(vec3(1.1,.10,.01), vec3(2.6,.75,.12), cr * hot) * cr * (.7 + .3 * sin(uTime * .8 + n1 * 12.)) * (1. - sf.g); }` : ''),
  });
}
