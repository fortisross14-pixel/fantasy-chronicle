import * as THREE from 'three';
import type { Biome } from './maps';
import { clamp, lerp, smooth } from './noise';
import { GLSL, U } from './shared';

/** Everything the light depends on at one moment. */
export interface Mood {
  sunDir: THREE.Vector3; light: THREE.Color; power: number; top: THREE.Color; horizon: THREE.Color; glow: THREE.Color;
  fog: THREE.Color; fogSun: THREE.Color; density: number; ambient: number; night: number; exposure: number;
}
const C = (s: string) => new THREE.Color(s);
const NIGHT = { top: C('#060c1c'), horizon: C('#1c2c4a'), fog: C('#141f36'), moon: C('#a9c1f2') };
const GOLD = C('#ffb066'), RED = C('#ff6a34'), ROSE = C('#d98a7a');
// what the moonlit sky sends into the shadows: never black, so that nobody can creep up unseen
const MOONLIT = C('#6f80a8'), MOONLOW = C('#3a4256');
const MOON_DIR = new THREE.Vector3(-0.46, 0.62, -0.38).normalize();

/** Light at an hour of the day (0 to 24) for one kind of country. `gloom` 0..1 darkens it for storms and boss nights. */
export function moodAt(hour: number, b: Biome, gloom = 0, blood = 0): Mood {
  const day = (hour - 6) / 12.6, el = Math.sin(clamp(day, -0.2, 1.2) * Math.PI);
  const az = lerp(-1.25, 1.15, clamp(day, 0, 1));
  const height = Math.max(0.0, el) * 0.82 + 0.05;
  const sun = new THREE.Vector3(Math.sin(az), height, Math.cos(az) * 0.72 + 0.12).normalize();
  const up = smooth(-0.04, 0.16, el), low = up * smooth(0.62, 0.1, el), night = 1 - smooth(-0.24, 0.10, el);
  const sky = b.sky, grey = Math.max(gloom, sky.clouds > 0.7 ? (sky.clouds - 0.7) * 1.6 : 0);
  const light = C(sky.sun).lerp(GOLD, low * 0.85).lerp(RED, smooth(0.16, 0.0, el) * up * 0.6);
  const top = C(sky.day).multiplyScalar(0.72).lerp(C('#33406e'), low * 0.55).lerp(NIGHT.top, night);
  const horizon = C(sky.horizon).lerp(C('#f3b98a'), low * 0.75).lerp(ROSE, smooth(0.2, 0, el) * up * 0.5).lerp(NIGHT.horizon, night);
  const fog = C(sky.fog).lerp(C('#c9a48c'), low * 0.55).lerp(NIGHT.fog, night);
  const grim = C('#4a5058').multiplyScalar(lerp(0.9, 0.10, night));
  top.lerp(grim, grey * 0.7); horizon.lerp(grim.clone().multiplyScalar(1.5), grey * 0.6); fog.lerp(grim.clone().multiplyScalar(1.2), grey * 0.6);
  let power = 6.2 * up * (1 - grey * 0.55), dir = sun;
  if (night > 0.5) { dir = MOON_DIR; power = 1.9 * smooth(0.62, 1, night) * (1 - gloom * 0.4); light.copy(NIGHT.moon); }
  if (blood > 0) {
    const r = C('#ff3a22');
    light.lerp(r, blood * 0.75 * night); horizon.lerp(C('#4a1212'), blood * night * 0.8); fog.lerp(C('#2c1014'), blood * night * 0.7); top.lerp(C('#14060c'), blood * night * 0.6);
  }
  return {
    sunDir: dir, light, power, top, horizon, glow: light.clone().lerp(GOLD, 0.3), fog,
    fogSun: fog.clone().lerp(light, 0.65).multiplyScalar(lerp(1.15, 1.0, night)),
    density: 0.0011 * sky.haze * lerp(1, 1.5, night) * (1 + gloom * 0.5), ambient: lerp(1.25, 2.7, night), night, exposure: lerp(1.28, 1.8, night) * lerp(1, 0.80, b.snow),
  };
}

export class Sky {
  readonly dome: THREE.Mesh;
  readonly sun = new THREE.DirectionalLight(0xffffff, 4);
  readonly fill = new THREE.HemisphereLight(0xffffff, 0x554433, 0.4);
  mood: Mood;
  hour = 9;
  gloom = 0;
  blood = 0;
  /** thicker air: 1 is a normal day */
  haze = 1;
  private mat: THREE.ShaderMaterial;
  private envScene = new THREE.Scene();
  private envRT: THREE.WebGLRenderTarget | null = null;
  private pmrem: THREE.PMREMGenerator;
  private envHour = -99;
  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, public biome: Biome, moonTex: THREE.Texture) {
    this.mood = moodAt(9, biome);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
      uniforms: {
        ...U, tMoon: { value: moonTex }, top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, lightCol: { value: new THREE.Color() },
        cover: { value: 0.5 }, moonDir: { value: MOON_DIR }, aurora: { value: 0 }, blood: { value: 0 }, plain: { value: 0 }, realSun: { value: new THREE.Vector3() },
      },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; gl_Position.z = gl_Position.w * .99999; }',
      fragmentShader: /* glsl */ `
        ${GLSL}
        varying vec3 vD; uniform vec3 top, horizon, glow, lightCol, moonDir, realSun; uniform float cover, aurora, blood, plain; uniform sampler2D tMoon;
        float cl(vec2 p){ return vn(p)*.5 + vn(p*2.1+uTime*.012)*.26 + vn(p*4.3-uTime*.02)*.14 + vn(p*9.1)*.07 + vn(p*19.)*.03; }
        void main(){
          vec3 d = normalize(vD); float h = d.y;
          vec3 c = mix(horizon, top, pow(clamp(h * 1.25 + .02, 0., 1.), .55));
          float s = max(dot(d, realSun), 0.), up = step(uNight, .5);
          c += glow * (pow(s, 6.) * .28 + pow(s, 48.) * .5) * (1. - uNight) * (1. - cover * .5);
          if (plain < .5) {
            c += lightCol * smoothstep(.9994, .99975, s) * 38. * (1. - uNight);
            if (uNight > .02 && h > 0.) {
              vec3 q = d * 330.; vec3 id = floor(q); float st = h21(id.xy + id.z * 17.3);
              vec3 f = fract(q) - .5; float tw = .6 + .4 * sin(uTime * (1. + st * 4.) + st * 90.);
              c += vec3(.8,.9,1.) * step(.9935, st) * smoothstep(.40, .0, length(f)) * tw * uNight * (.6 + 2.4 * fract(st * 91.)) * (1. - cover * .45) * smoothstep(0., .2, h);
              float band = exp(-pow(dot(d, normalize(vec3(.5,.35,-.6))) * 3.4, 2.));
              c += vec3(.10,.12,.20) * band * uNight * (fbm2(d.xz * 5. + d.y * 3.) - .2) * .55 * (1. - cover * .6);
              vec3 mx = normalize(cross(vec3(0,1,0), moonDir)), my = cross(moonDir, mx);
              vec2 m = vec2(dot(d, mx), dot(d, my)) / .062;
              float md = dot(d, moonDir);
              if (md > 0. && abs(m.x) < 1. && abs(m.y) < 1.) { vec4 t = texture2D(tMoon, m * .5 + .5); c = mix(c, t.rgb * mix(vec3(1.5,1.55,1.6), vec3(1.9,.34,.2), blood), t.a * uNight); }
              c += mix(vec3(.30,.40,.62), vec3(.7,.1,.05), blood) * (pow(max(md, 0.), 90.) * .5 + pow(max(md, 0.), 12.) * .10) * uNight;
            }
            if (aurora > 0. && h > .02) {
              vec2 p = d.xz / (h + .25); float w = fbm2(p * 1.6 + vec2(uTime * .02, 0.));
              float r = pow(1. - abs(sin(p.x * 1.4 + w * 5. + uTime * .05)), 7.) * smoothstep(.02, .22, h) * smoothstep(.75, .25, h);
              c += mix(vec3(.08,.85,.45), vec3(.35,.2,.8), smoothstep(.15, .5, h)) * r * aurora * uNight * (.35 + .5 * vn(p * 9. + uTime * .3));
            }
          }
          if (h > .012) {
            vec2 p = d.xz / (h + .16) * 1.15 + uTime * uWind * .0035;
            float n = cl(p), th = mix(.70, .30, cover), k = smoothstep(th, th + .26, n);
            float toward = cl(p + realSun.xz * .11 * (1. - uNight) + moonDir.xz * .1 * uNight);
            float lit = clamp(.62 + (n - toward) * 3.2, 0., 1.);
            vec3 dark = mix(horizon * .55 + top * .35, vec3(.05,.055,.07), clamp(cover - .55, 0., 1.) * 1.1 * (1. - uNight * .5));
            vec3 bright = mix(horizon * .95 + lightCol * mix(.62, .10, uNight), dark * 1.35, clamp(cover - .5, 0., 1.) * 1.25);
            vec3 cc = mix(dark, bright, lit) + lightCol * pow(s, 14.) * .5 * (1. - k * .6) * (1. - uNight);
            c = mix(c, cc + uFlash * vec3(.8,.85,1.) * (.35 + n), k * smoothstep(.012, .13, h) * .94);
          }
          float hz = exp(-max(h, 0.) * mix(9., 4., clamp(uFog.x * 260. - .3, 0., 1.)));
          c = mix(c, mix(uFogCol, uFogSun, pow(s, 5.)), clamp(hz * .85, 0., .97));
          if (h < 0.) c = mix(c, uFogCol * .62, smoothstep(0., -.35, h));
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 32), this.mat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    const d2 = new THREE.Mesh(this.dome.geometry, this.mat);
    d2.frustumCulled = false;
    this.envScene.add(d2);
    this.sun.castShadow = true;
    scene.add(this.dome, this.sun, this.sun.target, this.fill);
  }

  /** Move the light to `hour`. Cheap; the reflected sky is redrawn only when it has changed enough. */
  set(hour: number, force = false) {
    this.hour = ((hour % 24) + 24) % 24;
    const m = (this.mood = moodAt(this.hour, this.biome, this.gloom, this.blood)), u = this.mat.uniforms;
    U.uSunDir.value.copy(m.sunDir); U.uNight.value = m.night;
    U.uFogCol.value.copy(m.fog); U.uFogSun.value.copy(m.fogSun);
    U.uFog.value.x = m.density * this.haze;
    U.uCloud.value.x = this.biome.sky.clouds; U.uCloud.value.y = lerp(0.5, 0.2, m.night);
    const day = clamp((this.hour - 6) / 12.6, -0.1, 1.1), el = Math.sin(day * Math.PI), az = lerp(-1.25, 1.15, clamp(day));
    (u.realSun.value as THREE.Vector3).set(Math.sin(az), Math.max(-0.1, el) * 0.82 + 0.05, Math.cos(az) * 0.72 + 0.12).normalize();
    u.top.value.copy(m.top); u.horizon.value.copy(m.horizon); u.glow.value.copy(m.glow); u.lightCol.value.copy(m.light);
    u.cover.value = clamp(this.biome.sky.clouds + this.gloom * 0.4); u.aurora.value = this.biome.sky.aurora ?? 0; u.blood.value = this.blood;
    this.sun.color.copy(m.light); this.sun.intensity = m.power;
    this.fill.color.copy(m.top).lerp(m.horizon, 0.5); this.fill.groundColor.copy(m.fog).multiplyScalar(0.45);
    this.fill.color.lerp(MOONLIT, m.night); this.fill.groundColor.lerp(MOONLOW, m.night); this.fill.intensity = lerp(0.55, 3.1, m.night);
    if (force || Math.abs(this.hour - this.envHour) > 0.22) this.reflect();
  }
  private reflect() {
    this.envHour = this.hour;
    const u = this.mat.uniforms;
    u.plain.value = 1;
    const old = this.envRT;
    this.envRT = this.pmrem.fromScene(this.envScene, 0, 1, 2000, { size: 64 });
    u.plain.value = 0;
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = this.mood.ambient * 0.95;
    old?.dispose();
  }
  dispose() {
    this.envRT?.dispose(); this.pmrem.dispose(); this.mat.dispose(); this.dome.geometry.dispose();
    this.scene.remove(this.dome, this.sun, this.sun.target, this.fill); this.sun.dispose(); this.fill.dispose();
    this.scene.environment = null;
  }
}
