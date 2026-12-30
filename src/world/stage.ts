import * as THREE from 'three';
import { BlendFunction, BloomEffect, DepthOfFieldEffect, Effect, EffectComposer, EffectPass, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { Fx, WeatherField } from './fx';
import { Land, Surface, groundMaterial } from './land';
import type { MapDef } from './maps';
import { clamp, lerp } from './noise';
import type { Quality } from './quality';
import { U } from './shared';
import { Sky } from './sky';
import { loadLayers, loadTexture, type Layers } from './textures';
import { TorchLight } from './torchlight';
import { Forest, Grass } from './trees';
import { Water } from './water';

/** Surfaces of buildings, in the order the building shader knows them. */
export const ARCH = ['ashlar', 'rubble', 'trim', 'dark', 'marble', 'slate', 'clay', 'thatch', 'planks', 'timber', 'plaster', 'iron', 'gilt', 'cloth', 'glass', 'cobble', 'rock'] as const;
export type Surf = (typeof ARCH)[number];

export interface Shared { arch: Layers; leaves: THREE.Texture; sprites: THREE.Texture; moon: THREE.Texture }
let shared: Promise<Shared> | null = null;
let sharedSize = 0;
export function loadShared(q: Quality): Promise<Shared> {
  if (!shared || sharedSize !== q.tex) {
    sharedSize = q.tex;
    shared = Promise.all([loadLayers([...ARCH], q.tex, q.aniso), loadTexture('leaves.webp'), loadTexture('sprites.webp'), loadTexture('moon.webp')])
      .then(([arch, leaves, sprites, moon]) => ({ arch, leaves, sprites, moon }));
    shared.catch(() => { shared = null; });
  }
  return shared;
}

/** Colour finish: contrast, warmth, a soft dark edge, and red edges when the castle is hurt. */
class Finish extends Effect {
  constructor() {
    super('Finish', /* glsl */ `
      uniform float sat, con, vig, hurt, fade; uniform vec3 lift;
      void mainImage(const in vec4 i, const in vec2 uv, out vec4 o){
        vec3 c = max(i.rgb, 0.); float l = dot(c, vec3(.2126,.7152,.0722));
        c = mix(vec3(l), c, sat); c = mix(vec3(.18), c, con); c = max(c, 0.) + lift * (1. - smoothstep(0., .35, l));
        vec2 q = uv - .5; float r = dot(q, q);
        c *= 1. - vig * smoothstep(.12, .62, r);
        c = mix(c, vec3(.42,.02,.01), hurt * smoothstep(.10, .48, r) * .75);
        o = vec4(c * fade, i.a); }`, {
      uniforms: new Map<string, THREE.Uniform>([
        ['sat', new THREE.Uniform(1.12)], ['con', new THREE.Uniform(1.06)], ['vig', new THREE.Uniform(0.5)], ['hurt', new THREE.Uniform(0)], ['fade', new THREE.Uniform(1)], ['lift', new THREE.Uniform(new THREE.Color(0, 0, 0))],
      ]),
      blendFunction: BlendFunction.SET,
    });
  }
}

/** Camera that hangs over a point on the ground. */
export class Rig {
  readonly cam = new THREE.PerspectiveCamera(42, 1.6, 0.5, 2400);
  readonly focus = new THREE.Vector3(0, 6, 0);
  want = { x: 0, z: 6, dist: 88, yaw: 0, pitch: 0.62 };
  private now = { x: 0, z: 6, dist: 88, yaw: 0, pitch: 0.62 };
  /** metres above the ground the camera looks at */
  lift = 3;
  minDist = 13; maxDist = 185;
  private trauma = 0;
  private over = 0;
  private t = 0;
  shakeScale = 1;
  land: Land | null = null;
  shake(a: number) { this.trauma = Math.min(1, this.trauma + a); }
  jump() { this.now = { ...this.want }; }
  /** Glide to a place. */
  look(x: number, z: number, dist?: number) { this.want.x = x; this.want.z = z; if (dist) this.want.dist = dist; }
  zoom(f: number) { this.want.dist = clamp(this.want.dist * f, this.minDist, this.maxDist); }
  turn(a: number, tilt = 0) { this.want.yaw += a; this.want.pitch = clamp(this.want.pitch + tilt, 0.12, 1.35); }
  /** Move across the ground as seen on screen. */
  pan(dx: number, dz: number) {
    const c = Math.cos(this.now.yaw), s = Math.sin(this.now.yaw);
    this.want.x = clamp(this.want.x + dx * c + dz * s, -128, 128); this.want.z = clamp(this.want.z - dx * s + dz * c, -128, 128);
  }
  /** Metres of ground one screen height covers, for each metre of distance. */
  get span() { return Math.tan((this.cam.fov * Math.PI) / 360) * 2.136; }
  get dist() { return this.now.dist; }
  get yaw() { return this.now.yaw; }
  update(dt: number) {
    const k = 1 - Math.exp(-dt * 9), n = this.now, w = this.want;
    n.x = lerp(n.x, w.x, k); n.z = lerp(n.z, w.z, k); n.dist = lerp(n.dist, w.dist, k); n.yaw = lerp(n.yaw, w.yaw, k); n.pitch = lerp(n.pitch, w.pitch, k);
    const ground = this.land ? Math.max(0, this.land.y(n.x, n.z)) : 5;
    this.focus.set(n.x, lerp(this.focus.y, ground + this.lift, Math.min(1, dt * 5 + (Math.abs(this.focus.y - ground) > 30 ? 1 : 0))), n.z);
    // rise above any hill that stands between the eye and the castle
    let need = 0; if (this.land) { const c0 = Math.cos(n.pitch) * n.dist, sx = Math.sin(n.yaw), cz = Math.cos(n.yaw); for (let i = 1; i <= 14; i++) { const f = (i / 14) * c0; if (f < 14) continue; const g = this.land.y(n.x + sx * f, n.z + cz * f) + 3.5 - this.focus.y; need = Math.max(need, Math.atan2(g, f)); } }
    this.over = lerp(this.over, Math.max(0, Math.min(1.25, need + 0.04) - n.pitch), 1 - Math.exp(-dt * 5)); if (dt === 0 || this.over < 0.001) this.over = Math.max(0, this.over);
    const pitch = Math.min(1.35, n.pitch + this.over), cp = Math.cos(pitch), sp = Math.sin(pitch), p = this.cam.position;
    p.set(n.x + Math.sin(n.yaw) * cp * n.dist, this.focus.y + sp * n.dist, n.z + Math.cos(n.yaw) * cp * n.dist);
    if (this.land) p.y = Math.max(p.y, this.land.y(p.x, p.z) + 2.2, 1.2);
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(this.focus);
    this.trauma = Math.max(0, this.trauma - dt * 1.25); this.t += dt * 30;
    const s = this.trauma * this.trauma * this.shakeScale;
    if (s > 0) {
      this.cam.position.x += Math.sin(this.t * 1.7) * s * n.dist * 0.012; this.cam.position.y += Math.sin(this.t * 2.3) * s * n.dist * 0.012;
      this.cam.rotateZ(Math.sin(this.t * 1.1) * s * 0.03);
    }
    this.cam.updateMatrixWorld();
  }
}

/** The drawn world: ground, sky, weather and light. The castle and its people are added on top. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly rig = new Rig();
  readonly surface = new Surface();
  readonly lights: TorchLight;
  readonly fx: Fx;
  land: Land;
  sky: Sky;
  forest: Forest;
  grass: Grass;
  water: Water | null = null;
  private weather: WeatherField;
  private composer: EffectComposer;
  private ao: InstanceType<typeof N8AOPostPass> | null = null;
  private bloom: BloomEffect;
  private tone: ToneMappingEffect;
  readonly finish = new Finish();
  private dofPass: EffectPass | null = null;
  private dof: DepthOfFieldEffect | null = null;
  private groundMat: THREE.MeshStandardMaterial;
  private grounds: THREE.Mesh[] = [];
  private w = 0; private h = 0;
  private scale = 1;
  private slow = 0;
  time = 0;
  weatherAmount = 1;
  onSlow?: () => void;

  static async create(canvas: HTMLCanvasElement, map: MapDef, q: Quality): Promise<Stage> {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
    const [sh, ground] = await Promise.all([loadShared(q), loadLayers(map.biome.layers, q.tex, q.aniso)]);
    return new Stage(renderer, map, q, sh, ground);
  }

  private constructor(renderer: THREE.WebGLRenderer, readonly map: MapDef, readonly q: Quality, readonly assets: Shared, private groundTex: Layers) {
    this.renderer = renderer;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.NoToneMapping;
    const s = this.scene;
    this.land = new Land(map);
    this.rig.land = this.land;
    this.rig.cam.layers.enable(1);
    this.sky = new Sky(renderer, s, map.biome, assets.moon);
    U.uSnow.value = map.biome.snow; U.uWet.value = map.biome.weather === 'storm' || map.biome.weather === 'rain' ? 0.6 : 0;
    this.groundMat = groundMaterial(map, groundTex, this.surface);
    const { ground, water } = this.land.build();
    for (const g of ground) { const m = new THREE.Mesh(g, this.groundMat); m.receiveShadow = true; this.grounds.push(m); s.add(m); }
    if (water) { this.water = new Water(water, map, q.mirror); s.add(this.water.mesh); }
    this.forest = new Forest(this.land, assets.leaves, q.trees); s.add(this.forest.group);
    this.grass = new Grass(this.land, this.surface.tex, assets.leaves, Math.round(q.grass)); s.add(this.grass.group);
    this.fx = new Fx(assets.sprites, q.fx); s.add(this.fx.mesh);
    this.weather = new WeatherField(map.biome.weather, assets.sprites, q.weather, this.fx);
    if (this.weather.mesh) s.add(this.weather.mesh);
    this.lights = new TorchLight(q.tier === 'low' ? 256 : 512);
    const sun = this.sky.sun;
    sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2;

    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: q.msaa });
    this.composer.addPass(new RenderPass(s, this.rig.cam));
    if (q.ao) {
      const ao = (this.ao = new N8AOPostPass(s, this.rig.cam, 100, 100));
      ao.configuration.aoRadius = 3.2; ao.configuration.distanceFalloff = 1.4; ao.configuration.intensity = 2.4; ao.configuration.color = new THREE.Color(0.03, 0.025, 0.02);
      ao.configuration.halfRes = q.ao === 1; ao.configuration.depthAwareUpsampling = true; ao.configuration.gammaCorrection = false;
      ao.setQualityMode(q.ao === 2 ? 'Medium' : 'Performance');
      this.composer.addPass(ao);
    }
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.0, luminanceSmoothing: 0.35, intensity: 0.75, radius: 0.72 });
    this.tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    const last = q.msaa ? [this.bloom, this.finish, this.tone] : [this.bloom, this.finish, this.tone, new SMAAEffect()];
    this.composer.addPass(new EffectPass(this.rig.cam, ...last));
    this.setHour(9, true);
  }

  setHour(h: number, force = false) {
    this.sky.set(h, force);
    const m = this.sky.mood, low = m.horizon;
    this.water?.light(m.light, m.power, m.top, low);
    this.forest.light(m.light, m.power * (1 - m.night * 0.6));
    this.fx.light(m.horizon.clone().multiplyScalar(lerp(0.75, 1.2, m.night)), m.light, m.power * 0.3);
    this.renderer.toneMappingExposure = m.exposure;
    this.bloom.intensity = lerp(0.55, 1.15, m.night);
    const u = this.finish.uniforms;
    u.get('sat')!.value = lerp(1.16, 1.08, m.night);
    u.get('lift')!.value.setRGB(0, 0.0015 * m.night, 0.007 * m.night);
  }

  /** Soft focus for portraits; `on` null turns it off. */
  portrait(blur: number | null) {
    if (blur === null) { if (this.dofPass) this.dofPass.enabled = false; return; }
    if (!this.dofPass) {
      this.dof = new DepthOfFieldEffect(this.rig.cam, { worldFocusDistance: 60, worldFocusRange: 40, bokehScale: 3, resolutionScale: 0.75 });
      this.dofPass = new EffectPass(this.rig.cam, this.dof);
      this.composer.addPass(this.dofPass, this.composer.passes.length - 1);
    }
    this.dofPass.enabled = blur > 0.01;
    this.dof!.bokehScale = blur * 6;
    const d = this.rig.cam.position.distanceTo(this.rig.focus);
    this.dof!.cocMaterial.worldFocusDistance = d; this.dof!.cocMaterial.worldFocusRange = d * 0.7;
  }

  resize(w: number, h: number) {
    this.w = w; this.h = h;
    const p = Math.min(window.devicePixelRatio || 1, this.q.pixel) * this.scale;
    this.renderer.setPixelRatio(p);
    this.composer.setSize(w, h);
    if (this.shift) this.rig.cam.setViewOffset(w, h, -w * this.shift, 0, w, h); else this.rig.cam.clearViewOffset();
    // a tall screen would show only a slit of the land
    this.rig.cam.aspect = w / Math.max(1, h); this.rig.cam.fov = this.rig.cam.aspect < 1 ? Math.min(60, 42 / Math.pow(this.rig.cam.aspect, 0.55)) : 42; this.rig.cam.updateProjectionMatrix();
  }
  /** Push the middle of the picture sideways, as a share of the width: room for words. */
  shift = 0;
  get size() { return { w: this.w, h: this.h }; }

  /** Point on the ground under a screen position (0..1 from the top left). */
  pick(px: number, py: number): THREE.Vector3 | null {
    const r = new THREE.Raycaster(), o = new THREE.Vector3();
    r.setFromCamera(new THREE.Vector2(px * 2 - 1, 1 - py * 2), this.rig.cam);
    const a = r.ray.origin, d = r.ray.direction;
    let t = 0;
    for (let i = 0; i < 220; i++) {
      o.copy(a).addScaledVector(d, t);
      const gap = o.y - Math.max(this.land.y(o.x, o.z), this.land.liquid ? 0 : -99);
      if (gap < 0.05) return Math.abs(o.x) < 149 && Math.abs(o.z) < 149 ? o : null;
      t += Math.max(0.08, gap * 0.55);
      if (t > 900) return null;
    }
    return o;
  }
  /** Where a world point lands on screen, in pixels, or null when behind the view. */
  project(x: number, y: number, z: number): { x: number; y: number } | null {
    const v = new THREE.Vector3(x, y, z).project(this.rig.cam);
    return v.z > 1 ? null : { x: (v.x * 0.5 + 0.5) * this.w, y: (0.5 - v.y * 0.5) * this.h };
  }

  private fitShadow() {
    const { cam, focus } = this.rig, m = this.sky.mood, sun = this.sky.sun, sc = sun.shadow.camera;
    const dist = cam.position.distanceTo(focus), half = clamp(dist * 0.95 + 12, 34, 175);
    const f = new THREE.Vector3(); cam.getWorldDirection(f); f.y = 0; f.normalize();
    const c = focus.clone().addScaledVector(f, half * 0.28);
    if (sc.right !== half) { sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.near = 1; sc.far = 620; sc.updateProjectionMatrix(); }
    // keep the shadow grid still while the camera moves
    const texel = (half * 2) / this.q.shadow, right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), m.sunDir).normalize(), up = new THREE.Vector3().crossVectors(m.sunDir, right);
    const a = Math.round(c.dot(right) / texel) * texel, b = Math.round(c.dot(up) / texel) * texel, e = c.dot(m.sunDir);
    c.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(m.sunDir, e);
    sun.target.position.copy(c); sun.position.copy(c).addScaledVector(m.sunDir, 300);
    sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
    sun.shadow.normalBias = 0.02 + texel * 0.9;
  }

  /** Lower the drawing resolution when frames take too long. */
  private pace(dt: number) {
    if (dt > 0.2 || document.hidden) return;
    this.slow = lerp(this.slow, dt, 0.03);
    if (this.slow > 1 / 27 && this.scale > 0.62) { this.scale = Math.max(0.6, this.scale - 0.12); this.slow = 1 / 45; this.resize(this.w, this.h); if (this.scale <= 0.62) this.onSlow?.(); }
  }

  frame(dt: number, simDt: number) {
    this.time += simDt; U.uTime.value += dt;
    U.uCloud.value.z += dt * 0.0035;
    U.uFlash.value = Math.max(0, U.uFlash.value - dt * 2.6 * (0.4 + U.uFlash.value));
    this.rig.update(dt);
    this.rig.cam.near = clamp(this.rig.dist * 0.02, 0.3, 2); this.rig.cam.updateProjectionMatrix();
    this.fitShadow();
    this.forest.update(this.rig.cam, this.rig.focus);
    this.grass.update(this.rig.focus, this.rig.dist);
    this.fx.update(simDt, this.rig.cam);
    this.weather.update(this.rig.focus, this.rig.cam, this.weatherAmount);
    this.lights.end(this.renderer);
    if (this.water && this.q.mirror && this.rig.dist < 170) this.water.mirror(this.renderer, this.scene, this.rig.cam);
    this.pace(dt); // before drawing: a new size wipes the canvas
    this.composer.render(dt);
  }

  dispose() {
    this.forest.dispose(); this.grass.dispose(); this.water?.dispose(); this.weather.dispose(); this.fx.dispose(); this.lights.dispose(); this.sky.dispose();
    for (const m of this.grounds) m.geometry.dispose();
    this.groundMat.dispose(); this.groundTex.c.dispose(); this.groundTex.n.dispose(); this.surface.tex.dispose();
    this.composer.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss();
    shared = null;
  }
}
