import * as THREE from 'three';

/** Values every material in the world reads: weather, sun, fog and the light of torches. */
const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
blank.needsUpdate = true;
export const U = {
  uTime: { value: 0 },
  uSnow: { value: 0 },
  uWet: { value: 0 },
  uNight: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uFogCol: { value: new THREE.Color(0.6, 0.7, 0.8) },
  uFogSun: { value: new THREE.Color(1, 0.8, 0.5) },
  /** density, base height, falloff with height, most it may hide */
  uFog: { value: new THREE.Vector4(0.0016, 0, 0.018, 0.97) },
  uLF: { value: blank as THREE.Texture },
  uLFD: { value: blank as THREE.Texture },
  /** cover 0..1, strength of the shadow, drift */
  uCloud: { value: new THREE.Vector3(0.5, 0.45, 0) },
  uWind: { value: new THREE.Vector2(0.8, 0.35) },
  /** lightning and explosions, added to everything for a moment */
  uFlash: { value: 0 },
};
/** The torch-light map covers this many metres either side of the middle. */
export const LF_HALF = 150;

export const GLSL = /* glsl */ `
uniform float uTime, uSnow, uWet, uNight, uFlash;
uniform vec3 uSunDir, uFogCol, uFogSun, uCloud;
uniform vec4 uFog;
uniform vec2 uWind;
uniform sampler2D uLF, uLFD;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm2(vec2 p){ return vn(p)*.5 + vn(p*2.03+7.1)*.25 + vn(p*4.1+3.3)*.15 + vn(p*8.3+1.7)*.1; }
float cloudShade(vec3 w){
  vec2 q = (w.xz + uSunDir.xz / max(uSunDir.y, .25) * (90. - w.y)) * .0065 + uCloud.z;
  return 1. - uCloud.y * smoothstep(.62 - uCloud.x * .35, .80 - uCloud.x * .25, fbm2(q));
}
vec3 applyFog(vec3 c, vec3 w){
  vec3 v = w - cameraPosition; float d = length(v); vec3 dir = v / max(d, 1e-4);
  float a = uFog.x * exp(-max(cameraPosition.y - uFog.y, -20.) * uFog.z);
  float t = dir.y * uFog.z * d;
  float f = a * d * (abs(t) > 1e-3 ? (1. - exp(-t)) / t : 1.);
  f = min(1. - exp(-f), uFog.w);
  float s = pow(max(dot(dir, uSunDir), 0.), 5.);
  return mix(c, mix(uFogCol, uFogSun, s), f);
}
/** Light of every torch, fire and spell at this point, for a surface facing n. */
vec3 torchLight(vec3 w, vec3 n){
  vec2 uv = w.xz / ${(LF_HALF * 2).toFixed(1)} + .5;
  if (uv.x <= 0. || uv.y <= 0. || uv.x >= 1. || uv.y >= 1.) return vec3(0.);
  vec3 c = texture2D(uLF, uv).rgb;
  vec4 d = texture2D(uLFD, uv);
  if (d.a < .0005) return vec3(0.);
  float lh = d.z / d.a - w.y;
  vec3 dir = vec3(d.x / d.a, 0., d.y / d.a);
  float hd = length(dir.xz);
  vec3 L = normalize(vec3(dir.x, lh * .1, dir.z) + n * .06);
  float ndl = max(dot(n, L), 0.) * .8 + .2;
  float v = exp(-lh * lh * (lh > 0. ? .012 : .035));
  return c * v * mix(1., ndl, smoothstep(.02, .35, hd + abs(lh) * .05));
}
`;

const CLOUD_MARK = 'getDirectionalLightInfo( directionalLight, directLight );';
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(
  CLOUD_MARK, `${CLOUD_MARK}\n\t\t#ifdef WORLD\n\t\tdirectLight.color *= cloudShade(vW);\n\t\t#endif`,
);

export interface Patch {
  /** Name of this variant, so shaders are shared between equal materials. */
  key: string;
  uniforms?: Record<string, { value: unknown }>;
  vertPars?: string;
  /** Runs after `transformed` and `objectNormal` exist; may change them. */
  vert?: string;
  /** Runs at the very start of the normal code: may change objectNormal. */
  vertNormal?: string;
  /** Runs after the world position `vW` is known. */
  vertEnd?: string;
  fragPars?: string;
  /** Sets diffuseColor. */
  color?: string;
  /** Sets roughnessFactor / metalnessFactor. */
  rough?: string;
  /** Changes `normal` (view space). */
  normal?: string;
  /** Adds to totalEmissiveRadiance. */
  emissive?: string;
  /** Last word on gl_FragColor.rgb before the fog. */
  end?: string;
  /** How much torch light this surface takes. */
  torch?: number;
}

/** Teach a standard material about our weather, fog, cloud shadows and torch light. */
export function enhance<T extends THREE.Material>(mat: T, p: Patch): T {
  (mat as unknown as { fog: boolean }).fog = false;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, p.uniforms);
    s.vertexShader = `#define WORLD\nvarying vec3 vW;\n${GLSL}\n${p.vertPars ?? ''}\n${s.vertexShader}`
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${p.vertNormal ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${p.vert ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        vW = (modelMatrix * wp).xyz; }
        ${p.vertEnd ?? ''}`);
    s.fragmentShader = `#define WORLD\nvarying vec3 vW;\n${GLSL}\n${p.fragPars ?? ''}\n${s.fragmentShader}`
      .replace('#include <map_fragment>', `#include <map_fragment>\n${p.color ?? ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${p.rough ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${p.normal ?? ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * torchLight(vW, normalize((vec4(normal, 0.) * viewMatrix).xyz)) * ${(p.torch ?? 1).toFixed(2)};
        totalEmissiveRadiance += diffuseColor.rgb * uFlash;
        ${p.emissive ?? ''}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${p.end ?? ''}\ngl_FragColor.rgb = applyFog(gl_FragColor.rgb, vW);`);
  };
  mat.customProgramCacheKey = () => `w-${p.key}`;
  return mat;
}

/** Shadow-pass material that follows the same vertex movement. */
export function depthFor(p: Pick<Patch, 'key' | 'uniforms' | 'vertPars' | 'vert'>, alpha?: { map: THREE.Texture; test: number }): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  if (alpha) { m.map = alpha.map; m.alphaTest = alpha.test; }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, p.uniforms);
    s.vertexShader = `${GLSL}\n${p.vertPars ?? ''}\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\nvec3 objectNormalD = vec3(0.,1.,0.);\n${(p.vert ?? '').replaceAll('objectNormal', 'objectNormalD')}`);
  };
  m.customProgramCacheKey = () => `d-${p.key}`;
  return m;
}
