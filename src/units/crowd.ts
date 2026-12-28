import * as THREE from 'three';
import { depthFor, enhance, type Patch } from '../world/shared';
import type { Stage } from '../world/stage';
import { bakeRig, type Bone, type Rig } from './rigs';

interface Lod { v: number; t: number; at: number }
export interface UnitInfo { rig: string; height: number; lod: [Lod, Lod]; top: number; wide: number; fly?: number; ghost?: number }
interface Manifest { rigs: Record<string, Bone[]>; units: Record<string, UnitInfo> }
export interface Library { rigs: Record<string, Rig>; units: Record<string, UnitInfo>; geo: Record<string, [THREE.BufferGeometry, THREE.BufferGeometry]> }

let lib: Promise<Library> | null = null;
const base = import.meta.env.BASE_URL;
export function loadLibrary(): Promise<Library> {
  if (!lib) {
    lib = (async () => {
      const [m, b] = await Promise.all([fetch(`${base}units/units.json`).then((r) => { if (!r.ok) throw new Error('units'); return r.json() as Promise<Manifest>; }), fetch(`${base}units/units.dat`).then((r) => { if (!r.ok || !r.body) throw new Error('units'); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); })]);
      const rigs: Library['rigs'] = {}, geo: Library['geo'] = {};
      for (const [k, v] of Object.entries(m.rigs)) rigs[k] = bakeRig(k, v);
      for (const [k, u] of Object.entries(m.units)) geo[k] = u.lod.map((l) => {
        const g = new THREE.BufferGeometry(), n = l.v; let o = l.at;
        const at = (name: string, a: THREE.TypedArray, size: number, norm: boolean) => { g.setAttribute(name, new THREE.BufferAttribute(a, size, norm)); };
        at('position', new Float32Array(b, o, n * 3), 3, false); o += n * 12; at('normal', new Int8Array(b, o, n * 4), 4, true); o += n * 4;
        at('aCol', new Uint8Array(b, o, n * 4), 4, true); o += n * 4; at('aX', new Uint8Array(b, o, n * 4), 4, true); o += n * 4; at('aB', new Uint8Array(b, o, n * 4), 4, false); o += n * 4;
        g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o, l.t * 3), 1));
        return g;
      }) as [THREE.BufferGeometry, THREE.BufferGeometry];
      return { rigs, units: m.units, geo };
    })();
    lib.catch(() => { lib = null; });
  }
  return lib;
}

const PARS = /* glsl */ `
  attribute vec4 aCol, aX, aB; attribute vec4 iP, iQ, iR; uniform highp sampler2D uBones; uniform vec2 uBoneSize; uniform float uHeight;
  varying vec4 vCol, vX; varying vec4 vR; varying vec3 vL;
  mat4 gS;
  mat4 boneAt(float b, float row){ float y = (row + .5) / uBoneSize.y, x = b * 3.; vec4 a = textureLod(uBones, vec2((x + .5) / uBoneSize.x, y), 0.), c = textureLod(uBones, vec2((x + 1.5) / uBoneSize.x, y), 0.), d = textureLod(uBones, vec2((x + 2.5) / uBoneSize.x, y), 0.);
    return mat4(a.x, c.x, d.x, 0., a.y, c.y, d.y, 0., a.z, c.z, d.z, 0., a.w, c.w, d.w, 1.); }
  void pose(){ mat4 m = boneAt(aB.x, iQ.z) * aCol.a; if (aCol.a < .996) m += boneAt(aB.y, iQ.z) * (1. - aCol.a);
    if (iR.x > .01) { mat4 q = boneAt(aB.x, iQ.w) * aCol.a; if (aCol.a < .996) q += boneAt(aB.y, iQ.w) * (1. - aCol.a); m = m * (1. - iR.x) + q * iR.x; }
    float c = cos(iQ.x), s = sin(iQ.x), p = cos(iQ.y), k = sin(iQ.y); mat4 w = mat4(c, 0., -s, 0., 0., 1., 0., 0., s, 0., c, 0., 0., 0., 0., 1.) * mat4(1., 0., 0., 0., 0., p, k, 0., 0., -k, p, 0., 0., 0., 0., 1.);
    gS = w * m; }`;
const MOVE = /* glsl */ `vL = transformed; vR = iR; vCol = aCol; vX = aX; transformed = (gS * vec4(transformed, 1.)).xyz * iP.w * uHeight + iP.xyz;`;

export interface Draw {
  x: number; y: number; z: number; yaw: number; clip: string; t: number;
  prev?: string; prevT?: number; mix?: number; scale?: number; pitch?: number;
  /** white flash when hit, 0..1 */ flash?: number;
  /** 0 whole .. 1 gone: burns away */ fade?: number;
  seed?: number;
  /** 1 frozen, 2 burning, 3 chosen, 4 shielded */ state?: number;
}
interface Pool { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; a: Float32Array[]; n: number; cap: number }

/** Draws every person and creature: thousands of joints, few draw calls. */
/** Our own people; everybody else is outlined in ember light at night, so that an attack can be read from afar. */
const OURS = new Set(['swordsman', 'pikeman', 'archer', 'knight', 'guard', 'hero', 'villager', 'worker', 'woodsman', 'horse', 'crow']);
export class Crowd {
  readonly group = new THREE.Group();
  private pools = new Map<string, [Pool, Pool]>();
  private mats = new Map<string, { m: THREE.MeshStandardMaterial; d: THREE.MeshDepthMaterial }>();
  readonly team = { value: new THREE.Color('#1f4f9c') };
  constructor(private stage: Stage, readonly lib: Library) { stage.scene.add(this.group); }

  private material(kind: string) {
    const got = this.mats.get(kind); if (got) return got;
    const u = this.lib.units[kind], rig = this.lib.rigs[u.rig];
    const uniforms = { uBones: { value: rig.tex }, uBoneSize: { value: new THREE.Vector2(rig.bones.length * 3, rig.rows) }, uHeight: { value: u.height }, uTeam: this.team, uFoe: { value: OURS.has(kind) ? 0 : 1 } };
    const p: Patch = {
      key: 'unit', uniforms, torch: 0.7, vertPars: PARS, vertNormal: 'pose(); objectNormal = normalize(mat3(gS) * objectNormal);', vert: MOVE,
      fragPars: 'varying vec4 vCol, vX; varying vec4 vR; varying vec3 vL; uniform vec3 uTeam; uniform float uFoe;',
      color: /* glsl */ `
        vec3 base = pow(vCol.rgb, vec3(2.2)); base = mix(base, uTeam * (base.r / .58), vX.z);
        base *= .88 + .24 * h21(vec2(vR.w * 7.3, 1.7)); { float g = vn(vL.xy * 26. + vL.z * 19.) * .6 + vn(vL.zy * 57.) * .4; base *= .84 + .32 * g; if (vX.x > .5) base *= .8 + .35 * vn(vL.xy * 90. + vL.z * 70.); }
        base *= mix(.62, 1.06, smoothstep(0., .55, vL.y));
        float st = floor(vR.y * 8. + .5); if (st == 1.) base = mix(base, vec3(.42, .72, .95), .72);
        float gone = vR.z; float dz = gone > 0. ? vn(vL.xy * 11. + vL.z * 9.) * .7 + vn(vL.zy * 31.) * .3 : 1.; if (dz < gone * 1.15) discard;
        base = mix(vec3(dot(base, vec3(.3, .6, .1))), base, 1.16); diffuseColor.rgb = max(vec3(0.), base) * .80;`,
      rough: 'metalnessFactor = vX.x; roughnessFactor = vX.y; if (st == 1.) { roughnessFactor = .15; metalnessFactor = 0.; }',
      emissive: /* glsl */ `
        totalEmissiveRadiance += base * vX.w * (1.8 + 2.4 * uNight);
        totalEmissiveRadiance += (base + vec3(.10, .07, .05)) * max(0., fract(vR.y * 8. + .5) * 2. - 1.) * 1.1;
        { float rim = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.2); float away = smoothstep(24., 120., length(vViewPosition)); totalEmissiveRadiance += rim * (base * .3 + .012) * (.2 + uNight * .7);
          totalEmissiveRadiance += uNight * (mix(vec3(.10, .20, .42), vec3(.95, .22, .07), uFoe) * rim * (.16 + .5 * away) + base * (.10 + .22 * away));
          if (st == 2.) totalEmissiveRadiance += vec3(1., .32, .06) * (rim * 1.6 + .25 * vn(vec2(vL.x * 9., vL.y * 9. - uTime * 5.)));
          if (st == 3.) totalEmissiveRadiance += vec3(1., .75, .3) * rim * 1.3; if (st == 4.) totalEmissiveRadiance += vec3(.35, 1., .4) * rim * 1.5; }
        if (gone > 0.) totalEmissiveRadiance += vec3(3., .9, .2) * smoothstep(.16, 0., dz - gone * 1.15) * step(.02, gone);`,
    };
    const m = enhance(new THREE.MeshStandardMaterial({ roughness: 1 }), p), d = depthFor({ key: 'unit', uniforms, vertPars: PARS, vert: `pose(); ${MOVE}` });
    const r = { m, d }; this.mats.set(kind, r); return r;
  }
  private pool(kind: string, lod: 0 | 1, cap: number): Pool {
    const g = new THREE.InstancedBufferGeometry(), src = this.lib.geo[kind][lod];
    for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.attributes[k]);
    g.setIndex(src.index);
    const a = ['iP', 'iQ', 'iR'].map((n) => { const f = new Float32Array(cap * 4); g.setAttribute(n, new THREE.InstancedBufferAttribute(f, 4).setUsage(THREE.DynamicDrawUsage)); return f; });
    const { m, d } = this.material(kind), mesh = new THREE.Mesh(g, m);
    mesh.customDepthMaterial = d; mesh.castShadow = true; mesh.receiveShadow = lod === 0; mesh.frustumCulled = false; mesh.visible = false;
    this.group.add(mesh);
    return { mesh, geo: g, a, n: 0, cap };
  }
  begin() { for (const p of this.pools.values()) { p[0].n = 0; p[1].n = 0; } }
  private row(rig: Rig, clip: string, t: number) { const c = rig.clips[clip] ?? rig.clips.idle ?? Object.values(rig.clips)[0]; let f = t / c.dur; f = c.loop ? f - Math.floor(f) : Math.min(1, Math.max(0, f)); return c.row + f * c.n; }
  draw(kind: string, d: Draw) {
    const u = this.lib.units[kind]; if (!u) return;
    let pr = this.pools.get(kind);
    if (!pr) { pr = [this.pool(kind, 0, 16), this.pool(kind, 1, 16)]; this.pools.set(kind, pr); }
    const cam = this.stage.rig.cam.position, dist = Math.hypot(cam.x - d.x, cam.y - d.y, cam.z - d.z), far = dist > (this.stage.q.tier === 'low' ? 45 : 85) * Math.max(1, u.height / 2.4) * (d.scale ?? 1) * (u.rig === 'dragon' ? 8 : 1) ? 1 : 0;
    let p = pr[far];
    if (p.n >= p.cap) { const q = this.pool(kind, far as 0 | 1, p.cap * 2); q.a.forEach((f, i) => f.set(p.a[i])); q.n = p.n; this.group.remove(p.mesh); p.geo.dispose(); pr[far] = p = q; }
    const rig = this.lib.rigs[u.rig], i = p.n++ * 4, [a, b, c] = p.a, r = this.row(rig, d.clip, d.t);
    a[i] = d.x; a[i + 1] = d.y; a[i + 2] = d.z; a[i + 3] = d.scale ?? 1;
    b[i] = d.yaw; b[i + 1] = d.pitch ?? 0; b[i + 2] = r; b[i + 3] = d.prev && d.mix ? this.row(rig, d.prev, d.prevT ?? 0) : r;
    c[i] = d.prev ? d.mix ?? 0 : 0; c[i + 1] = ((d.state ?? 0) + Math.min(0.49, (d.flash ?? 0) * 0.49)) / 8; c[i + 2] = d.fade ?? 0; c[i + 3] = d.seed ?? 0;
  }
  end() {
    for (const pr of this.pools.values()) for (const p of pr) {
      p.mesh.visible = p.n > 0; p.geo.instanceCount = p.n;
      if (p.n) for (const k of ['iP', 'iQ', 'iR']) { const at = p.geo.getAttribute(k) as THREE.InstancedBufferAttribute; at.clearUpdateRanges(); at.addUpdateRange(0, p.n * 4); at.needsUpdate = true; }
    }
  }
  /** Where a joint of a creature is in the world: mouths, hands, staffs. */
  joint(kind: string, bone: string, d: Draw, off: [number, number, number] = [0, 0, 0]): THREE.Vector3 {
    const u = this.lib.units[kind], rig = this.lib.rigs[u.rig], c = rig.clips[d.clip], i = rig.bones.findIndex((b) => b[0] === bone), v = new THREE.Vector3();
    if (i < 0 || !c) return v.set(d.x, d.y + u.height, d.z);
    let f = d.t / c.dur; f = c.loop ? f - Math.floor(f) : Math.min(1, f);
    v.set(rig.bones[i][2] + off[0], rig.bones[i][3] + off[1], rig.bones[i][4] + off[2]).applyMatrix4(rig.poseAt(d.clip, f)[i]).applyAxisAngle(new THREE.Vector3(1, 0, 0), d.pitch ?? 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), d.yaw);
    return v.multiplyScalar(u.height * (d.scale ?? 1)).add(new THREE.Vector3(d.x, d.y, d.z));
  }
  dispose() { for (const pr of this.pools.values()) for (const p of pr) p.geo.dispose(); for (const { m, d } of this.mats.values()) { m.dispose(); d.dispose(); } this.stage.scene.remove(this.group); }
}
