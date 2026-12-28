import * as THREE from 'three';
import { ARCH, type Shared } from '../world/stage';
import { depthFor, enhance, type Patch } from '../world/shared';

/** State of every placed thing, read by the shader: two cells each. */
export const MAX_THINGS = 1024;
const W = 64;
export class StateTable {
  readonly data = new Float32Array(MAX_THINGS * 2 * 4);
  readonly tex = new THREE.DataTexture(this.data, W, (MAX_THINGS * 2) / W, THREE.RGBAFormat, THREE.FloatType);
  private free: number[] = [];
  constructor() { for (let i = MAX_THINGS - 1; i > 0; i--) this.free.push(i); this.tex.needsUpdate = true; }
  take(baseY: number, height: number) { const id = this.free.pop() ?? 0; this.set(id, 0, 1, 0, 0); this.data[id * 8 + 4] = baseY; this.data[id * 8 + 5] = height; this.tex.needsUpdate = true; return id; }
  give(id: number) { if (id) this.free.push(id); }
  /** damage 0..1, built 0..1, mark (1 chosen, 2 good spot, 3 bad spot, 4 weak), hit flash */
  set(id: number, damage: number, built: number, mark: number, hit: number) {
    const o = id * 8, d = this.data;
    if (d[o] === damage && d[o + 1] === built && d[o + 2] === mark && d[o + 3] === hit) return;
    d[o] = damage; d[o + 1] = built; d[o + 2] = mark; d[o + 3] = hit; this.tex.needsUpdate = true;
  }
}

const VERT_PARS = /* glsl */ `
  attribute vec4 aM; attribute float aI, aB;
  uniform highp sampler2D uState;
  varying vec4 vM; varying vec2 vA; varying vec4 vS; varying float vBase;
  varying vec3 vL;`;
const VERT = /* glsl */ `
  { int id = int(aI + .5) * 2; ivec2 sz = ivec2(${W}, ${(MAX_THINGS * 2) / W});
    vS = texelFetch(uState, ivec2(id % sz.x, id / sz.x), 0); vec4 s1 = texelFetch(uState, ivec2((id + 1) % sz.x, (id + 1) / sz.x), 0);
    vM = aM; vA = uv; vL = transformed;
    vec3 w0 = (modelMatrix * vec4(transformed, 1.)).xyz; vBase = s1.x;
    if (aM.w > 0.) {
      float t = uTime * 3.2 + w0.x * .35 + w0.z * .3, k = aM.w * length(uWind);
      vec3 mv = vec3(0., sin(t * 1.7 - aM.y * 6.) * .10, 0.) + objectNormal * (sin(t - aM.y * 5.5) * .30 + sin(t * 2.1 - aM.y * 9.) * .10);
      transformed += mv * k;
      objectNormal = normalize(objectNormal + vec3(cos(t - aM.y * 5.5) * .35 * k, 0., 0.));
    }
    if (vS.y < 1.) { float top = s1.x + (s1.y + .3) * vS.y - modelMatrix[3].y; transformed.y = min(transformed.y, top + (h21(floor(w0.xz * 1.3)) - .5) * (vS.x > .98 ? s1.y * .30 : .5) * step(.02, vS.y)); }
    if (aB > 0. && vS.x > aB) transformed = vec3(transformed.x * .2, -40., transformed.z * .2);
  }`;

const COL = /* glsl */ `
  float layer = floor(vM.x + .5);
  vec4 tex = texture(uC, vec3(vA, layer));
  vec3 nx = texture(uN, vec3(vA, layer)).xyz;
  vec3 gN = normalize(cross(dFdx(vW), dFdy(vW)));
  bool cloth = layer == ${ARCH.indexOf('cloth')}., glass = layer == ${ARCH.indexOf('glass')}., gilt = layer == ${ARCH.indexOf('gilt')}., iron = layer == ${ARCH.indexOf('iron')}.;
  bool stony = layer < 5.5 || layer == ${ARCH.indexOf('cobble')}. || layer == ${ARCH.indexOf('rock')}. || layer == ${ARCH.indexOf('plaster')}.;
  bool roofy = layer > 4.5 && layer < 7.5;
  vec3 c = tex.rgb;
  float macro = fbm2(vec2(vW.x + vW.z * .7, vW.y * 1.3 + vW.z * .4) * .23);
  if (glass && vM.y < 2.) c *= .30;
  { float lm = dot(c, vec3(.33)); if (stony) c = mix(vec3(lm) * vec3(1.03, 1., .95), c, .60); }
  c *= .74 + macro * .50;
  if (layer == ${ARCH.indexOf('timber')}.) c = c * 1.75 + vec3(.012, .008, .004);
  c *= vColor.rgb;
  float up = clamp(gN.y, -1., 1.);
  float hgt = vW.y - vBase;
  if (stony) {
    // rain streaks, moss and earth at the foot
    float streak = vn(vec2((vW.x + vW.z) * 2.1, vW.y * .22)) * vn(vec2((vW.x - vW.z) * .9, vW.y * .13 + 4.));
    c *= 1. - .34 * smoothstep(.22, .62, streak) * (1. - abs(up));
    float foot = smoothstep(2.4, 0., hgt + (macro - .5) * 2.4);
    c = mix(c, c * vec3(.60, .60, .44) + vec3(.012, .018, .004), foot * .75);
    float moss = smoothstep(.55, .75, fbm2(vW.xz * .6 + vW.y * .5)) * (.25 + .75 * max(up, foot));
    c = mix(c, vec3(.075, .098, .030) * (.7 + tex.g), moss * .55 * uMoss);
  }
  if (roofy) { float lich = smoothstep(.60, .78, fbm2(vW.xz * .9 + vW.y)); c = mix(c, c * .6 + vec3(.05, .06, .025), lich * .45 * uMoss); }
  if (layer == ${ARCH.indexOf('thatch')}. || layer == ${ARCH.indexOf('timber')}. || layer == ${ARCH.indexOf('planks')}.) c *= .86 + .28 * vn(vA * 7.);
  c *= vM.z;
  // wounds: soot, chips and cracks
  float dmg = clamp(vS.x, 0., 1.);
  if (dmg > .02 && !glass) {
    float q = fbm2(vec2(vW.x + vW.z, vW.y) * .55 + 9.);
    float soot = smoothstep(.80 - dmg * .55, .95 - dmg * .4, q);
    c *= 1. - .72 * soot;
    float cr = abs(vn(vec2(vW.x + vW.z * 1.1, vW.y) * 1.1 + 3.) - .5); float crack = (1. - smoothstep(.0, .035, cr)) * smoothstep(.35, .7, dmg + q * .4 - .2);
    c *= 1. - .85 * crack;
  }
  float snowy = 0.;
  if (!cloth && !glass) { snowy = uSnow * smoothstep(.30, .50, up + (vn(vW.xz * 1.1 + vW.y * .7) - .5) * .16 + (vn(vW.xz * 6.) - .5) * .10) * smoothstep(-.2, .1, vM.z - .6); c = mix(c, vec3(.60, .66, .76), snowy * .94); }
  float wetK = uWet * (cloth ? .3 : 1.);
  c *= 1. - .38 * wetK;
  diffuseColor.rgb = c;`;

/** One material for all buildings: stone, tile, timber, cloth, glass, metal, with weather, wounds and night windows. */
export function archMaterial(sh: Shared, state: StateTable, moss: number): { mat: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } {
  const uniforms = { uC: { value: sh.arch.c }, uN: { value: sh.arch.n }, uState: { value: state.tex }, uMoss: { value: moss } };
  const patch: Patch = {
    key: 'arch', uniforms, vertPars: VERT_PARS, vert: VERT,
    fragPars: /* glsl */ `precision highp sampler2DArray; uniform sampler2DArray uC, uN; uniform float uMoss; varying vec4 vM; varying vec2 vA; varying vec4 vS; varying float vBase; varying vec3 vL;`,
    color: COL,
    rough: /* glsl */ `
      roughnessFactor = clamp(nx.z * 1.05, .06, 1.); metalnessFactor = 0.;
      if (gilt) { metalnessFactor = 1.; roughnessFactor = .24 + nx.z * .22; diffuseColor.rgb = diffuseColor.rgb * 1.25; }
      if (iron) { metalnessFactor = .75; }
      if (glass) { roughnessFactor = vM.y >= 2.9 ? .34 : .12; metalnessFactor = 0.; }
      roughnessFactor = mix(roughnessFactor, .28, uWet * .7 * step(0., gN.y + .3)); roughnessFactor = mix(roughnessFactor, .85, snowy);
      metalnessFactor *= 1. - snowy;`,
    normal: /* glsl */ `
      { vec3 mN = vec3(nx.xy * 2. - 1., 0.); mN.xy *= 1.25 * (1. - snowy * .8); if (glass && vM.y >= 2.9) mN.xy = (vec2(vn(vW.xz * 6. + uTime), vn(vW.zx * 6. - uTime * 1.2)) - .5) * .22; mN.z = sqrt(max(.05, 1. - dot(mN.xy, mN.xy)));
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vA), s1 = dFdy(vA);
        vec3 q1p = cross(q1, normal), q0p = cross(normal, q0), T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
        float det = max(dot(T, T), dot(B, B)), sc = det == 0. ? 0. : inversesqrt(det);
        normal = normalize(T * mN.x * sc + B * mN.y * sc + normal * mN.z); }`,
    emissive: /* glsl */ `
      if (glass) {
        if (vM.y >= 2.9) { // water
          float r = vn(vW.xz * 5. + uTime * vec2(.9, .6)) * vn(vW.xz * 7. - uTime * vec2(.5, .8)); diffuseColor.rgb = mix(vec3(.02,.07,.09), vec3(.6,.75,.8), smoothstep(.34,.55,r) * .8); }
        else if (vM.y >= 1.9) { // crystals
          float f = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.); float pulse = .8 + .2 * sin(uTime * 2.2 + vW.y * 1.5);
          totalEmissiveRadiance += vColor.rgb * (0.9 + f * 2.4 + (vM.y - 2.) * 2.) * pulse * mix(.75, 1.7, uNight); }
        else {
          float on = smoothstep(vM.y * .75 + .05, vM.y * .75 + .18, uNight);
          float fl = .88 + .12 * sin(uTime * (3. + vM.y * 6.) + vM.y * 60.) * vn(vec2(uTime * 2., vM.y * 30.));
          totalEmissiveRadiance += vec3(1.0, .47, .13) * vColor.rgb * tex.rgb * on * fl * 8. * (.55 + .45 * vn(vA * 3.)); }
      }
      if (cloth) totalEmissiveRadiance += diffuseColor.rgb * .05;
      float mark = floor(vS.z + .5);
      if (mark > .5) {
        float rim = pow(1. - abs(dot(normalize(vViewPosition), normal)), 1.6), band = .5 + .5 * sin(uTime * 4. - vW.y * 1.4);
        vec3 mc = mark < 1.5 ? vec3(1., .72, .26) : mark < 2.5 ? vec3(.45, 1., .42) : mark < 3.5 ? vec3(1., .16, .08) : vec3(1., .30, .10);
        totalEmissiveRadiance += mc * (rim * (mark < 1.5 ? .34 : .8) + (mark < 1.5 ? .035 : .10) + (mark > 3.5 ? band * .22 : 0.));
        if (mark > 1.5 && mark < 3.5) { diffuseColor.rgb = mix(diffuseColor.rgb, mc * .35, .35); }
      }
      totalEmissiveRadiance += vec3(1., .80, .62) * vS.w * mix(.55, .10, uNight);
`,
  };
  const mat = enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }), patch);
  // the shadow pass needs the attributes too
  const depth = depthFor({ key: 'arch', uniforms, vertPars: `${VERT_PARS}`, vert: VERT });
  depth.side = THREE.DoubleSide;
  return { mat, depth };
}
