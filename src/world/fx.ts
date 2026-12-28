import * as THREE from 'three';
import { GLSL, U } from './shared';
import { mulberry } from './noise';

/** Cells of sprites.webp. */
export const F = { smoke: 0, flame: 4, spark: 8, ring: 9, flake: 10, leaf: 11, glow: 12, rune: 13, chip: 14, streak: 15 } as const;
export interface Puff {
  x: number; y: number; z: number; vx?: number; vy?: number; vz?: number; life: number; s0: number; s1?: number;
  c: [number, number, number]; c1?: [number, number, number]; a?: number; frame: number;
  /** 1 glows, 0 is solid smoke */
  add?: number; g?: number; drag?: number; spin?: number; rot?: number;
  /** lies flat on the ground */
  flat?: boolean; delay?: number;
}
interface Live extends Puff { t: number }

/** Smoke, fire, sparks, dust and magic: one pool, one draw call. */
export class Fx {
  readonly mesh: THREE.Mesh;
  private live: Live[] = [];
  private p: Float32Array; private c: Float32Array; private k: Float32Array;
  private geo: THREE.InstancedBufferGeometry;
  private mat: THREE.ShaderMaterial;
  constructor(sheet: THREE.Texture, private max = 3000) {
    const g = (this.geo = new THREE.InstancedBufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.p = new Float32Array(max * 4); this.c = new Float32Array(max * 4); this.k = new Float32Array(max * 4);
    const at = (n: string, a: Float32Array) => g.setAttribute(n, new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage));
    at('aP', this.p); at('aC', this.c); at('aK', this.k);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...U, tS: { value: sheet }, amb: { value: new THREE.Color(1, 1, 1) }, sunC: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: `${GLSL}
        attribute vec4 aP, aC, aK; varying vec2 vU; varying vec4 vC; varying float vAdd; varying vec3 vW; varying vec3 vL; uniform vec3 amb, sunC;
        void main(){ float c = cos(aK.y), s = sin(aK.y); vec2 q = mat2(c, s, -s, c) * position.xy * aP.w; vec3 w = aP.xyz;
          if (aK.w > .5) { w += vec3(q.x, 0., q.y); } else { vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); w += r * q.x + u * q.y; }
          vW = w; vU = (vec2(mod(aK.x, 4.), 3. - floor(aK.x / 4.)) + position.xy * .496 + .5) / 4.; vC = aC; vAdd = aK.z;
          vL = mix(amb + sunC * (.30 + .12 * position.y) + torchLight(aP.xyz, vec3(0.,1.,0.)) * .8 + uFlash, vec3(1.), vAdd);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: `${GLSL}
        varying vec2 vU; varying vec4 vC; varying float vAdd; varying vec3 vW; varying vec3 vL; uniform sampler2D tS;
        void main(){ vec4 t = texture2D(tS, vU); float a = t.a * vC.a; if (a < .003) discard; vec3 col = vC.rgb * t.rgb * vL;
          if (vAdd < .5) col = applyFog(col, vW); gl_FragColor = vec4(col * a, a * (1. - vAdd)); }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.layers.set(1);
  }
  light(amb: THREE.Color, sun: THREE.Color, power: number) { this.mat.uniforms.amb.value.copy(amb); this.mat.uniforms.sunC.value.copy(sun).multiplyScalar(power); }
  emit(p: Puff) { if (this.live.length < this.max) this.live.push({ ...p, t: -(p.delay ?? 0) }); }
  get count() { return this.live.length; }
  update(dt: number, cam: THREE.Camera) {
    const L = this.live;
    let n = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.t += dt;
      if (p.t >= p.life) continue;
      if (p.t > 0) {
        const d = Math.exp(-(p.drag ?? 0) * dt);
        p.vx = (p.vx ?? 0) * d; p.vy = ((p.vy ?? 0) - (p.g ?? 0) * dt) * d; p.vz = (p.vz ?? 0) * d;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot = (p.rot ?? 0) + (p.spin ?? 0) * dt;
      }
      L[n++] = p;
    }
    L.length = n;
    // far to near, so smoke layers properly
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
    if (n < 1600) L.sort((a, b) => (b.x - cx) ** 2 + (b.y - cy) ** 2 + (b.z - cz) ** 2 - (a.x - cx) ** 2 - (a.y - cy) ** 2 - (a.z - cz) ** 2);
    let k = 0;
    for (const p of L) {
      if (p.t < 0) continue;
      const f = p.t / p.life, e = 1 - (1 - f) * (1 - f), s = p.s0 + ((p.s1 ?? p.s0) - p.s0) * e, c = p.c, d = p.c1 ?? c, a = (p.a ?? 1) * Math.min(1, f * 9) * (1 - f * f);
      const i = k * 4;
      this.p[i] = p.x; this.p[i + 1] = p.y; this.p[i + 2] = p.z; this.p[i + 3] = s;
      this.c[i] = c[0] + (d[0] - c[0]) * f; this.c[i + 1] = c[1] + (d[1] - c[1]) * f; this.c[i + 2] = c[2] + (d[2] - c[2]) * f; this.c[i + 3] = a;
      this.k[i] = p.frame; this.k[i + 1] = p.rot ?? 0; this.k[i + 2] = p.add ?? 0; this.k[i + 3] = p.flat ? 1 : 0;
      k++;
    }
    this.geo.instanceCount = k;
    for (const nm of ['aP', 'aC', 'aK']) { const at = this.geo.getAttribute(nm) as THREE.InstancedBufferAttribute; at.clearUpdateRanges(); at.addUpdateRange(0, k * 4); at.needsUpdate = true; }
  }
  clear() { this.live.length = 0; }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

export type Weather = 'clear' | 'snow' | 'rain' | 'storm' | 'mist' | 'embers' | 'leaves' | 'petals' | 'dust';
const KINDS: Record<Weather, null | { frame: number; n: number; size: number; fall: number; drift: number; swirl: number; col: [number, number, number, number]; add: number; streak: number }> = {
  clear: null,
  snow: { frame: F.glow, n: 5200, size: 0.085, fall: 2.3, drift: 1.4, swirl: 0.9, col: [0.95, 0.97, 1, 0.9], add: 0, streak: 1 },
  rain: { frame: F.streak, n: 3800, size: 0.05, fall: 27, drift: 3, swirl: 0, col: [0.62, 0.70, 0.78, 0.34], add: 0, streak: 15 },
  storm: { frame: F.streak, n: 5200, size: 0.055, fall: 31, drift: 9, swirl: 0, col: [0.62, 0.70, 0.78, 0.36], add: 0, streak: 16 },
  mist: { frame: F.smoke, n: 90, size: 9, fall: -0.02, drift: 0.6, swirl: 0.3, col: [0.66, 0.70, 0.60, 0.10], add: 0, streak: 0.5 },
  embers: { frame: F.spark, n: 1100, size: 0.11, fall: -1.1, drift: 1.6, swirl: 1.6, col: [3.4, 1.0, 0.2, 0.9], add: 1, streak: 1 },
  leaves: { frame: F.leaf, n: 420, size: 0.17, fall: 1.1, drift: 2.2, swirl: 2.1, col: [0.85, 0.42, 0.10, 1], add: 0, streak: 1 },
  petals: { frame: F.leaf, n: 360, size: 0.1, fall: 0.8, drift: 1.8, swirl: 2.4, col: [1, 0.72, 0.80, 1], add: 0, streak: 1 },
  dust: { frame: F.glow, n: 900, size: 0.05, fall: 0.05, drift: 2.4, swirl: 1, col: [1, 0.85, 0.6, 0.55], add: 0, streak: 1 },
};

/** Falling or drifting weather, a box of it carried along with the view. */
export class WeatherField {
  readonly mesh: THREE.Mesh | null = null;
  private uni = { uC: { value: new THREE.Vector3() }, amount: { value: 1 } };
  constructor(kind: Weather, sheet: THREE.Texture, share: number, lightU: Fx) {
    const k = KINDS[kind];
    if (!k) return;
    const n = Math.round(k.n * share), g = new THREE.InstancedBufferGeometry(), r = mulberry(9), a = new Float32Array(n * 4);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < a.length; i++) a[i] = r();
    g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    const lu = (lightU.mesh.material as THREE.ShaderMaterial).uniforms;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...U, ...this.uni, tS: { value: sheet }, amb: lu.amb, sunC: lu.sunC, col: { value: new THREE.Vector4(...k.col) } },
      vertexShader: `${GLSL}
        attribute vec4 aR; uniform vec3 uC, amb, sunC; varying vec2 vU; varying float vA; varying vec3 vL; varying vec3 vW;
        void main(){ vec3 box = vec3(90., 44., 90.); float sp = .7 + aR.w * .6;
          vec3 o = aR.xyz * box; o.y -= uTime * ${k.fall.toFixed(2)} * sp; o.xz += uWind * uTime * ${k.drift.toFixed(2)} * sp;
          o.xz += vec2(sin(uTime * (.6 + aR.w) + aR.x * 60.), cos(uTime * (.5 + aR.z) + aR.y * 60.)) * ${k.swirl.toFixed(2)};
          vec3 lo = uC - box * .5; vec3 w = lo + mod(o - lo, box);
          float d = length(w - cameraPosition); float sz = ${k.size.toFixed(3)} * (.6 + aR.w * .8) * max(1., d * .022);
          vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = ${k.streak > 2 ? `normalize(vec3(uWind.x * ${k.drift.toFixed(1)}, -${k.fall.toFixed(1)}, uWind.y * ${k.drift.toFixed(1)}))` : 'vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1])'};
          float an = ${kind === 'leaves' ? 'uTime * (1. + aR.x * 3.) + aR.y * 6.' : '0.'}; vec2 q = mat2(cos(an), sin(an), -sin(an), cos(an)) * position.xy; ${kind === 'leaves' ? 'q.x *= abs(cos(uTime * 2.7 * sp + aR.z * 6.)) * .8 + .2;' : ''}
          w += r * q.x * sz + u * q.y * sz * ${k.streak.toFixed(1)};
          vW = w; vU = (vec2(${(k.frame % 4).toFixed(1)}, ${(3 - Math.floor(k.frame / 4)).toFixed(1)}) + position.xy * .49 + .5) / 4.;
          vA = smoothstep(2., 7., d) * smoothstep(75., 40., d); vL = ${k.add ? 'vec3(1.) * (.6 + .4 * sin(uTime * 5. + aR.x * 60.))' : 'amb + sunC * .3 + torchLight(w, vec3(0.,1.,0.)) * .7 + uFlash'};
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: `uniform sampler2D tS; uniform vec4 col; uniform float amount; varying vec2 vU; varying float vA; varying vec3 vL; varying vec3 vW;
        void main(){ vec4 t = texture2D(tS, vU); float a = t.a * vA * col.a * amount; if (a < .004) discard; gl_FragColor = vec4(col.rgb * vL * a, a * ${(1 - k.add).toFixed(1)}); }`,
    });
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false; m.renderOrder = 6; m.layers.set(1);
    this.mesh = m;
  }
  update(focus: THREE.Vector3, cam: THREE.Camera, amount: number) {
    this.uni.uC.value.lerpVectors(cam.position, focus, 0.45); this.uni.amount.value = amount;
    if (this.mesh) this.mesh.visible = amount > 0.02;
  }
  dispose() { if (this.mesh) { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); } }
}
