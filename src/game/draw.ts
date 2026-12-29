import * as THREE from 'three';
import { enhance, U } from '../world/shared';
import type { Land } from '../world/land';
import type { Shot } from './types';

/** Arrows, bolts and stones in flight. */
export class Missiles {
  readonly group = new THREE.Group();
  private sets: Record<string, THREE.InstancedMesh> = {};
  private n: Record<string, number> = {};
  constructor() {
    const mk = (name: string, g: THREE.BufferGeometry, max: number, col: string, rough = 0.8, glow = 0) => {
      const m = enhance(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: rough }), { key: `shot-${glow > 0 ? 'glow' : 'dull'}`, uniforms: {}, color: '', emissive: glow ? 'totalEmissiveRadiance += diffuse * 3.2;' : '' });
      m.color.set(col); const i = new THREE.InstancedMesh(g, m, max); i.frustumCulled = false; i.castShadow = !glow; i.count = 0; this.group.add(i); this.sets[name] = i;
    };
    const shaft = (len: number, r: number) => { const a = new THREE.CylinderGeometry(r, r, len, 5); a.rotateX(Math.PI / 2); return a; };
    const arrow = merge([shaft(1.15, 0.025), new THREE.ConeGeometry(0.06, 0.2, 4).rotateX(Math.PI / 2).translate(0, 0, 0.65), new THREE.BoxGeometry(0.16, 0.012, 0.24).translate(0, 0, -0.5), new THREE.BoxGeometry(0.012, 0.16, 0.24).translate(0, 0, -0.5)]);
    const bolt = merge([shaft(2.6, 0.075), new THREE.ConeGeometry(0.17, 0.6, 5).rotateX(Math.PI / 2).translate(0, 0, 1.5), new THREE.BoxGeometry(0.44, 0.03, 0.6).translate(0, 0, -1.1), new THREE.BoxGeometry(0.03, 0.44, 0.6).translate(0, 0, -1.1)]);
    const rock = new THREE.IcosahedronGeometry(0.62, 1); { const p = rock.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const k = 0.82 + 0.3 * Math.abs(Math.sin(p.getX(i) * 7 + p.getY(i) * 11 + p.getZ(i) * 5)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } rock.computeVertexNormals(); }
    mk('shield', merge([new THREE.CylinderGeometry(0.5, 0.5, 0.07, 14).rotateX(Math.PI / 2), new THREE.SphereGeometry(0.15, 8, 5).translate(0, 0, 0.05)]), 200, '#8f2f22', 0.55); mk('pennant', merge([new THREE.CylinderGeometry(0.03, 0.03, 1.3, 4), new THREE.ConeGeometry(0.24, 0.75, 3).rotateX(-Math.PI / 2).translate(0, 0.5, -0.38)]), 200, '#e0a02c', 0.8); mk('iron', new THREE.OctahedronGeometry(0.2), 200, '#8f6bff', 0.4, 1);
    mk('stake', merge([new THREE.CylinderGeometry(0.11, 0.13, 2.1, 6).rotateX(Math.PI / 2), new THREE.ConeGeometry(0.11, 0.5, 6).rotateX(Math.PI / 2).translate(0, 0, 1.3)]), 260, '#8a6540', 0.9);
    mk('torch', merge([new THREE.CylinderGeometry(0.05, 0.035, 0.95, 5).rotateX(Math.PI / 2), new THREE.CylinderGeometry(0.09, 0.06, 0.2, 6).rotateX(Math.PI / 2).translate(0, 0, 0.4)]), 90, '#5a4028');
    mk('arrow', arrow, 700, '#a9835a'); mk('bolt', bolt, 60, '#8a6a48'); mk('stone', rock, 80, '#8d8880', 0.95); mk('boulder', rock.clone().scale(1.35, 1.35, 1.35), 60, '#6d6a64', 0.95);
    mk('hex', new THREE.IcosahedronGeometry(0.3, 1), 80, '#6cff5a', 0.4, 1); mk('acid', new THREE.IcosahedronGeometry(0.5, 1), 40, '#a6ff3a', 0.4, 1); mk('fire', new THREE.IcosahedronGeometry(0.5, 1), 120, '#ff7a22', 0.4, 1);
  }
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private d = new THREE.Vector3(); private f = new THREE.Vector3(0, 0, 1); private s = new THREE.Vector3(1, 1, 1);
  begin() { for (const k of Object.keys(this.sets)) this.n[k] = 0; }
  /** Place of a missile along its flight. */
  static at(s: Shot, t: number, out: THREE.Vector3) { const k = Math.max(0, Math.min(1, t / s.dur)); return out.set(s.x0 + (s.x1 - s.x0) * k, s.y0 + (s.y1 - s.y0) * k + s.arc * 4 * k * (1 - k), s.z0 + (s.z1 - s.z0) * k); }
  add(s: Shot): THREE.Vector3 | null {
    if (s.t < 0) return null;
    Missiles.at(s, s.t, this.p); Missiles.at(s, s.t + 0.02, this.d).sub(this.p); if (this.d.lengthSq() < 1e-8) this.d.set(0, 0, 1);
    this.put(s.fire && s.kind === 'stone' ? 'fire' : s.kind === 'keg' ? 'stone' : s.kind, this.p, this.d.normalize()); return this.p;
  }
  put(kind: string, p: THREE.Vector3, dir: THREE.Vector3, scale = 1) { const i = this.sets[kind]; if (!i || this.n[kind] >= i.instanceMatrix.count) return; this.q.setFromUnitVectors(this.f, dir); i.setMatrixAt(this.n[kind]++, this.m.compose(p, this.q, this.s.setScalar(scale))); }
  end() { for (const [k, i] of Object.entries(this.sets)) { i.count = this.n[k]; i.visible = i.count > 0; i.instanceMatrix.needsUpdate = true; } }
  dispose() { for (const i of Object.values(this.sets)) { i.geometry.dispose(); (i.material as THREE.Material).dispose(); i.dispose(); } }
}
function merge(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [];
  for (const g of gs) { const q = g.index ? g.toNonIndexed() : g; pos.push(...(q.attributes.position.array as Float32Array)); nor.push(...(q.attributes.normal.array as Float32Array)); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return o;
}

/** Forked lightning, drawn as glowing ribbons that face the camera. */
export class Bolts {
  readonly mesh: THREE.Mesh;
  private live: { pts: THREE.Vector3[]; t: number; dur: number; w: number; c: [number, number, number] }[] = [];
  private pos = new Float32Array(9000 * 3); private side = new Float32Array(9000 * 4); private col = new Float32Array(9000 * 4);
  private geo = new THREE.BufferGeometry();
  constructor() {
    const g = this.geo, at = (n: string, a: Float32Array, s: number) => g.setAttribute(n, new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage));
    at('position', this.pos, 3); at('aS', this.side, 4); at('aC', this.col, 4);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'attribute vec4 aS, aC; varying vec4 vC; varying float vS; void main(){ vC = aC; vS = sign(aS.w); vec3 v = normalize(cross(normalize(aS.xyz), cameraPosition - position)); gl_Position = projectionMatrix * viewMatrix * vec4(position + v * aS.w, 1.); }',
      fragmentShader: 'varying vec4 vC; varying float vS; void main(){ float a = 1. - abs(vS); gl_FragColor = vec4(vC.rgb * (pow(a, 3.) + smoothstep(.72, .95, a) * 5.) * vC.a, 1.); }',
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.layers.set(1);
  }
  add(pts: [number, number, number][], w = 0.35, dur = 0.3, c: [number, number, number] = [0.55, 0.8, 2.4]) {
    for (let i = 1; i < pts.length; i++) {
      const a = new THREE.Vector3(...pts[i - 1]), b = new THREE.Vector3(...pts[i]), L = a.distanceTo(b), n = Math.max(3, Math.min(26, Math.round(L / 1.3))), out: THREE.Vector3[] = [];
      const off = new THREE.Vector3();
      for (let k = 0; k <= n; k++) { const t = k / n, e = Math.sin(t * Math.PI); off.multiplyScalar(0.72).add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(Math.min(2.4, L * 0.09))); out.push(a.clone().lerp(b, t).addScaledVector(off, e)); }
      this.live.push({ pts: out, t: 0, dur, w, c });
      if (L > 9) for (let q = 0; q < 2; q++) { const s = 2 + Math.floor(Math.random() * (n - 3)), d = new THREE.Vector3(Math.random() - 0.5, -Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(L * 0.3), f: THREE.Vector3[] = []; for (let k = 0; k <= 5; k++) f.push(out[s].clone().addScaledVector(d, k / 5).add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(k * 0.2))); this.live.push({ pts: f, t: 0, dur: dur * 0.7, w: w * 0.5, c }); }
    }
  }
  update(dt: number) {
    let n = 0; const { pos, side, col } = this;
    for (const b of this.live) {
      b.t += dt; const f = b.t / b.dur; if (f >= 1) continue; const a = (1 - f) * (0.7 + 0.5 * Math.random());
      for (let i = 1; i < b.pts.length; i++) {
        if (n + 6 > 9000) break; const p = b.pts[i - 1], q = b.pts[i], dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z;
        for (const [e, s] of [[p, -1], [q, -1], [q, 1], [p, -1], [q, 1], [p, 1]] as const) { pos.set([e.x, e.y, e.z], n * 3); side.set([dx, dy, dz, s * b.w], n * 4); col.set([b.c[0], b.c[1], b.c[2], a], n * 4); n++; }
      }
    }
    this.live = this.live.filter((b) => b.t < b.dur); this.geo.setDrawRange(0, n); this.mesh.visible = n > 0;
    if (n) for (const k of ['position', 'aS', 'aC']) (this.geo.getAttribute(k) as THREE.BufferAttribute).needsUpdate = true;
  }
  dispose() { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

/** The road an attack will take: marching chevrons on the ground, red where nobody watches. */
export class RouteLines {
  readonly group = new THREE.Group();
  private mats: THREE.ShaderMaterial[] = [];
  on = 0; want = 0;
  constructor(private land: Land) {}
  set(routes: { pts: [number, number][]; grade: number }[]) {
    for (const c of [...this.group.children]) { (c as THREE.Mesh).geometry.dispose(); this.group.remove(c); }
    this.mats.forEach((m) => m.dispose()); this.mats = [];
    for (const r of routes) {
      // round off the steps of the grid
      let p = r.pts; if (p.length < 4) continue;
      for (let k = 0; k < 4; k++) p = p.map((q, i) => (i === 0 || i === p.length - 1 ? q : [(p[i - 1][0] + q[0] * 2 + p[i + 1][0]) / 4, (p[i - 1][1] + q[1] * 2 + p[i + 1][1]) / 4]));
      const pos: number[] = [], uv: number[] = [], idx: number[] = []; let L = 0;
      for (let i = 0; i < p.length; i++) {
        const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d, nz = (b[0] - a[0]) / d; if (i) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
        for (const s of [-1, 0, 1]) { const x = p[i][0] + nx * s * 1.5, z = p[i][1] + nz * s * 1.5; pos.push(x, Math.max(this.land.floor(x, z), this.land.liquid ? 0.05 : -99) + 0.28, z); uv.push(s, L); }
        if (i) { const o = i * 3; idx.push(o - 3, o, o - 2, o - 2, o, o + 1, o - 2, o + 1, o - 1, o - 1, o + 1, o + 2); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, uniforms: { uTime: U.uTime, c: { value: new THREE.Color([0xff2a16, 0xff7a1a, 0xf2c23a, 0x55d68a][r.grade]) }, on: { value: 0 }, len: { value: L } },
        vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
        fragmentShader: 'varying vec2 vU; uniform float uTime, on, len; uniform vec3 c; void main(){ float v = fract((vU.y - uTime * 3.4 + abs(vU.x) * 1.3) / 3.); float k = smoothstep(.0, .06, v) * smoothstep(.46, .40, v) * smoothstep(1., .86, abs(vU.x)); float e = smoothstep(0., 9., vU.y) * smoothstep(0., 5., len - vU.y); gl_FragColor = vec4(c * 1.7, (k * .85 + .10) * e * on * smoothstep(1., .9, abs(vU.x))); }' });
      this.mats.push(m); const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 4; mesh.layers.set(1); mesh.frustumCulled = false; this.group.add(mesh);
    }
  }
  update(dt: number) { this.on += (this.want - this.on) * Math.min(1, dt * 6); this.group.visible = this.on > 0.02; for (const m of this.mats) m.uniforms.on.value = this.on; }
  dispose() { this.set([]); }
}
