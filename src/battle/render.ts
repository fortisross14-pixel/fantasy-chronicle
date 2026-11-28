// Low-poly battlefield renderer: instanced soldiers, banners, missiles and spell effects.
import * as THREE from 'three';
import { CameraRig, addLights, box, cone, cyl, lowPolyMat, makeRenderer, merge } from '../ui/three-util';
import { corpseModel, heroKey, soldierMaterial, soldierModel } from './models';
import { BRIDGE_HALF, FIELD_D, FIELD_W, RIVER_HALF, active, unitDepth, unitWidth, type BUnit, type Battle } from './sim';

/** When a river crosses the field, the ground dips to a flat bed along it. */
let riverBed = false;
export function groundH(x: number, z: number): number {
  const h = 2.2 * Math.sin(x / 55) * Math.cos(z / 48) + 1.4 * Math.sin((x + z) / 31) + 0.8 * Math.cos((x - z * 1.3) / 19);
  if (!riverBed) return h;
  const k = Math.max(0, Math.min(1, 1 - (Math.abs(z) - RIVER_HALF) / 10));
  return h * (1 - k) - 0.6 * k;
}

interface Squad { mesh: THREE.InstancedMesh; far: THREE.InstancedMesh; anim: THREE.InstancedBufferAttribute; n: number }
const modelKey = (u: BUnit) => (u.isHero && u.hero ? heroKey(u.hero.cls) : u.src?.unit ?? 'footmen');

interface Troop { x: Float32Array; z: Float32Array; n: number }
interface Banner { g: THREE.Group; flag: THREE.Mesh; bar: THREE.Mesh; sel: THREE.Mesh; flagMat: THREE.MeshBasicMaterial; barMat: THREE.MeshBasicMaterial }
interface Arrow { x0: number; z0: number; x1: number; z1: number; t0: number; dur: number; h: number }
interface Effect { mesh: THREE.Mesh; t0: number; dur: number; tick: (k: number, mesh: THREE.Mesh) => void }

export class BattleRenderer {
  scene = new THREE.Scene();
  rig: CameraRig;
  selection = new Set<number>();
  private renderer: THREE.WebGLRenderer;
  private disposeR: () => void;
  private squads = new Map<string, Squad>();
  private blobs: THREE.InstancedMesh;
  private corpses: THREE.InstancedMesh;
  private corpseN = 0;
  private arrowsMesh: THREE.InstancedMesh;
  private arrows: Arrow[] = [];
  private troops = new Map<number, Troop>();
  private banners = new Map<number, Banner>();
  private effects: Effect[] = [];
  private colors: [THREE.Color, THREE.Color];
  private tmpC = new THREE.Color();
  private dummy = new THREE.Object3D();
  private clock = 0;
  private gateMeshes: THREE.Mesh[] = [];
  private zoneMesh: THREE.Mesh | null = null;
  private trauma = 0;
  shake = true;

  constructor(canvas: HTMLCanvasElement, private battle: Battle) {
    const ps = battle.playerSide;
    const nr = battle.setup.sides[ps].regs.length;
    const big = nr > 8 ? 62 : nr > 4 ? 44 : 32;
    this.rig = new CameraRig(canvas, { yaw: ps === 0 ? 0 : Math.PI, z: ps === 0 ? -big : big, dist: big * 2.6, pitch: 0.6, bounds: FIELD_W / 2 + 20, boundsZ: FIELD_D / 2 + 20, minDist: 30, maxDist: 380 });
    const r = makeRenderer(canvas, this.rig);
    this.renderer = r.renderer;
    this.disposeR = r.dispose;
    this.scene.background = new THREE.Color(0xa9cbe6);
    this.scene.fog = new THREE.Fog(0xa9cbe6, 420, 1100);
    addLights(this.scene);
    this.colors = [new THREE.Color(battle.setup.sides[0].color), new THREE.Color(battle.setup.sides[1].color)];
    for (const c of this.colors) { const h = { h: 0, s: 0, l: 0 }; c.getHSL(h); c.setHSL(h.h, Math.min(1, h.s * 1.15), Math.min(0.62, h.l * 1.12)); }
    riverBed = !!battle.setup.river;
    this.buildTerrain();

    // one instanced mesh per unit type on the field
    const total = new Map<string, number>();
    let all = 0;
    for (const u of battle.units) { total.set(modelKey(u), (total.get(modelKey(u)) ?? 0) + u.maxMen); all += u.maxMen; }
    const mat = soldierMaterial();
    for (const [key, n] of total) {
      const geo = soldierModel(key).clone();
      const anim = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
      anim.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('iAnim', anim);
      const m = new THREE.InstancedMesh(geo, mat, n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.setColorAt(0, this.tmpC.set(0xffffff));
      // the far model shares the same per-soldier data, so switching detail costs nothing
      const farGeo = soldierModel(key, true).clone();
      farGeo.setAttribute('iAnim', anim);
      const far = new THREE.InstancedMesh(farGeo, mat, n);
      far.instanceMatrix = m.instanceMatrix;
      far.instanceColor = m.instanceColor;
      far.frustumCulled = false;
      this.squads.set(key, { mesh: m, far, anim, n: 0 });
      this.scene.add(m, far);
    }
    // a soft dark blob under every soldier grounds the armies on the terrain
    const blobGeo = new THREE.CircleGeometry(0.5, 7);
    blobGeo.rotateX(-Math.PI / 2);
    this.blobs = new THREE.InstancedMesh(blobGeo, new THREE.MeshBasicMaterial({ color: 0x0c1a08, transparent: true, opacity: 0.3, depthWrite: false }), Math.max(1, all));
    this.blobs.frustumCulled = false;
    this.blobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.blobs);

    this.corpses = new THREE.InstancedMesh(corpseModel(), mat, 1600);
    this.corpses.count = 0;
    this.corpses.frustumCulled = false;
    this.corpses.setColorAt(0, this.tmpC.set(0xffffff));
    this.scene.add(this.corpses);

    this.arrowsMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.09, 1.5), new THREE.MeshBasicMaterial({ color: 0x3a2c1c }), 900);
    this.arrowsMesh.count = 0;
    this.arrowsMesh.frustumCulled = false;
    this.scene.add(this.arrowsMesh);

    for (const u of battle.units) {
      this.troops.set(u.id, { x: new Float32Array(u.maxMen), z: new Float32Array(u.maxMen), n: 0 });
      this.banners.set(u.id, this.mkBanner(u));
    }
  }

  private buildTerrain() {
    const W = FIELD_W + 500, D = FIELD_D + 500;
    const geo = new THREE.PlaneGeometry(W, D, 72, 64);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const out = Math.max(0, Math.abs(x) - FIELD_W / 2, Math.abs(z) - FIELD_D / 2);
      const h = groundH(x, z) + out * 0.06 + (out > 60 ? Math.sin(x / 40) * Math.cos(z / 37) * out * 0.12 : 0);
      pos.setY(i, h - 0.35);
      const n = 0.5 + 0.5 * Math.sin(x * 0.07 + z * 0.05) * Math.cos(z * 0.09 - x * 0.03);
      c.setHSL(0.26 + n * 0.05, 0.42, (out > 0 ? 0.3 : 0.36) + n * 0.07 + (Math.random() - 0.5) * 0.03);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    this.scene.add(new THREE.Mesh(geo, lowPolyMat()));

    const tree = merge([cyl(0.7, 4, 0, 0, 0, 0x6b4a2c, 5), cone(4.2, 8, 0, 3, 0, 0x2f6b3a, 6, 0), cone(3.1, 6.5, 0, 7.5, 0, 0x3a7d44, 6, 0.5)]);
    const trees = new THREE.InstancedMesh(tree, lowPolyMat(), 420);
    const d = this.dummy;
    let n = 0;
    for (let i = 0; i < 4000 && n < 420; i++) {
      const x = (Math.random() - 0.5) * (W - 40), z = (Math.random() - 0.5) * (D - 40);
      const out = Math.max(Math.abs(x) - FIELD_W / 2, Math.abs(z) - FIELD_D / 2);
      if (out < 14) continue;
      if (this.battle.setup.siege && z > FIELD_D / 2 && Math.abs(x) < 240 && z < FIELD_D / 2 + 90) continue;
      d.position.set(x, groundH(x, z) + out * 0.06 - 0.5, z);
      const s = 0.8 + Math.random() * 1.1;
      d.scale.set(s, s * (0.8 + Math.random() * 0.5), s);
      d.rotation.set(0, Math.random() * 6, 0);
      d.updateMatrix();
      trees.setMatrixAt(n++, d.matrix);
    }
    trees.count = n;
    this.scene.add(trees);

    const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.4, 0), new THREE.MeshLambertMaterial({ color: 0x8b8f93, flatShading: true }), 60);
    for (let i = 0; i < 60; i++) {
      const x = (Math.random() - 0.5) * FIELD_W * 1.3, z = (Math.random() - 0.5) * FIELD_D * 1.3;
      d.position.set(x, groundH(x, z) - 0.3, z);
      const s = 0.4 + Math.random() * 0.9;
      d.scale.set(s, s * 0.7, s);
      d.rotation.set(Math.random(), Math.random() * 6, 0);
      d.updateMatrix();
      rocks.setMatrixAt(i, d.matrix);
    }
    this.scene.add(rocks);

    if (this.battle.setup.siege) {
      // the town behind the defender's edge
      const parts: THREE.BufferGeometry[] = [];
      const z = FIELD_D / 2 + 30;
      for (let i = 0; i < 30; i++) {
        const x = -210 + Math.random() * 420, zz = z + Math.random() * 70, w = 8 + Math.random() * 8, h = 6 + Math.random() * 10;
        parts.push(box(w, h, w, x, 4, zz, 0xcbb89a), cone(w * 0.8, 7, x, 4 + h, zz, [0x9c4a3c, 0x7a5a3a, 0x5a6b8a][i % 3]));
      }
      parts.push(box(460, 5, 110, 0, 0, z + 40, 0x6f7a55));
      const m = new THREE.Mesh(merge(parts), lowPolyMat());
      m.position.y = -1;
      this.scene.add(m);
    }
    const wz = this.battle.wallZ;
    if (wz !== null) {
      const parts: THREE.BufferGeometry[] = [];
      const stone = 0xa39d92, dark = 0x86817a, half = FIELD_W / 2 + 30;
      // wall runs between the gate gaps, sorted left to right
      const gaps = [...this.battle.gates].sort((a, b) => a.x - b.x);
      let from = -half;
      const runs: [number, number][] = [];
      for (const gp of gaps) { runs.push([from, gp.x - gp.half]); from = gp.x + gp.half; }
      runs.push([from, half]);
      for (const [a, b] of runs) {
        const w = b - a;
        if (w <= 0) continue;
        parts.push(box(w, 9, 5, (a + b) / 2, 0, wz, stone));
        for (let x = a + 3; x < b - 2; x += 7) parts.push(box(3.5, 2, 5, x, 9, wz, dark));
      }
      for (const gp of gaps) {
        const tall = gp.half > 12;
        for (const sgn of [-1, 1]) {
          const tx = gp.x + sgn * (gp.half + 5.5);
          parts.push(box(11, tall ? 17 : 15, 11, tx, 0, wz, dark), cone(8.5, 8, tx, tall ? 17 : 15, wz, 0x8a3b32));
        }
        parts.push(box(gp.half * 2, 3.5, 6, gp.x, tall ? 12 : 9.5, wz, dark));
      }
      parts.push(box(11, 15, 11, -(half - 40), 0, wz, dark), cone(8.5, 7, -(half - 40), 15, wz, 0x8a3b32));
      parts.push(box(11, 15, 11, half - 40, 0, wz, dark), cone(8.5, 7, half - 40, 15, wz, 0x8a3b32));
      const wall = new THREE.Mesh(merge(parts), lowPolyMat());
      wall.position.y = -1.5;
      this.scene.add(wall);
      for (const gp of this.battle.gates) {
        const h = gp.half > 12 ? 12 : 9.5;
        const gparts = [box(gp.half * 2 - 4, h, 2, gp.x, 0, wz, 0x5a3f28)];
        for (let x = gp.x - gp.half + 4; x < gp.x + gp.half - 3; x += 5) gparts.push(box(0.8, h, 2.4, x, 0, wz, 0x3a2a1c));
        gparts.push(box(gp.half * 2 - 4, 1, 2.6, gp.x, h * 0.33, wz, 0x77777c), box(gp.half * 2 - 4, 1, 2.6, gp.x, h * 0.75, wz, 0x77777c));
        const m = new THREE.Mesh(merge(gparts), lowPolyMat());
        m.position.y = -1.5;
        this.scene.add(m);
        this.gateMeshes.push(m);
      }
    }
    if (this.battle.setup.river) {
      // a shallow river across the middle, with a stone bridge; the rest is a slow ford
      const water = new THREE.Mesh(new THREE.PlaneGeometry(FIELD_W + 500, RIVER_HALF * 2), new THREE.MeshLambertMaterial({ color: 0x3f8fb4, transparent: true, opacity: 0.85 }));
      water.rotation.x = -Math.PI / 2;
      water.position.y = 0.1;
      this.scene.add(water);
      const bank = new THREE.Mesh(new THREE.PlaneGeometry(FIELD_W + 500, RIVER_HALF * 2 + 5), new THREE.MeshLambertMaterial({ color: 0x8a7a55 }));
      bank.rotation.x = -Math.PI / 2;
      bank.position.y = -0.2;
      this.scene.add(bank);
      const bp: THREE.BufferGeometry[] = [box(BRIDGE_HALF * 2, 1.2, RIVER_HALF * 2 + 8, 0, -0.4, 0, 0xa39d92)];
      for (const sx of [-1, 1]) for (let z = -RIVER_HALF - 3; z <= RIVER_HALF + 3; z += 4) bp.push(box(1, 1.4, 1, sx * (BRIDGE_HALF - 0.5), 0.8, z, 0x86817a));
      this.scene.add(new THREE.Mesh(merge(bp), lowPolyMat()));
    }
    const zn = this.battle.zone(this.battle.playerSide);
    this.zoneMesh = new THREE.Mesh(new THREE.PlaneGeometry(zn.x1 - zn.x0, zn.z1 - zn.z0), new THREE.MeshBasicMaterial({ color: 0x4f9dff, transparent: true, opacity: 0.07, depthWrite: false }));
    this.zoneMesh.rotation.x = -Math.PI / 2;
    this.zoneMesh.position.set((zn.x0 + zn.x1) / 2, 3.2, (zn.z0 + zn.z1) / 2);
    this.scene.add(this.zoneMesh);
  }

  private mkBanner(u: BUnit): Banner {
    const g = new THREE.Group();
    const h = u.isHero ? 11 : 7.5;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, h, 5), new THREE.MeshBasicMaterial({ color: 0x3a2d20 }));
    pole.position.y = h / 2;
    const flagMat = new THREE.MeshBasicMaterial({ color: u.isHero ? 0xffd45a : this.colors[u.side], side: THREE.DoubleSide });
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(u.isHero ? 4.5 : 3.4, u.isHero ? 3.2 : 2.3), flagMat);
    flag.position.set(u.isHero ? 2.3 : 1.75, h - 1.4, 0);
    const barBg = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 0.9), new THREE.MeshBasicMaterial({ color: 0x10141a }));
    const barMat = new THREE.MeshBasicMaterial({ color: 0x5fd06a });
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(6, 0.55), barMat);
    bar.position.z = 0.02;
    const barG = new THREE.Group();
    barG.add(barBg, bar);
    barG.position.y = h + 1.2;
    barG.name = 'bar';
    const sel = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, depthWrite: false }));
    sel.rotation.x = -Math.PI / 2;
    sel.visible = false;
    g.add(pole, flag, barG);
    this.scene.add(g, sel);
    return { g, flag, bar, sel, flagMat, barMat };
  }

  // ----- effects -----

  private addEffect(mesh: THREE.Mesh, dur: number, tick: Effect['tick']) {
    this.scene.add(mesh);
    this.effects.push({ mesh, t0: this.clock, dur, tick });
  }

  private ring(x: number, z: number, r: number, color: number, dur: number) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, groundH(x, z) + 0.8, z);
    this.addEffect(m, dur, (k, me) => { const s = r * (0.25 + 0.75 * Math.min(1, k * 1.6)); me.scale.set(s, s, 1); (me.material as THREE.MeshBasicMaterial).opacity = 1 - k; });
  }

  private drainFx() {
    const b = this.battle;
    for (const f of b.fx) {
      if (f.k === 'volley') {
        for (let i = 0; i < f.n && this.arrows.length < 880; i++) {
          const a = Math.random() * 6.28, d = Math.random() * f.spread;
          this.arrows.push({ x0: f.x0 + (Math.random() - 0.5) * 8, z0: f.z0 + (Math.random() - 0.5) * 4, x1: f.x1 + Math.cos(a) * d, z1: f.z1 + Math.sin(a) * d, t0: this.clock + Math.random() * 0.25, dur: f.t, h: 6 + f.t * 9 });
        }
      } else if (f.k === 'ring') this.ring(f.x, f.z, f.r, f.color, f.t);
      else if (f.k === 'mark') this.ring(f.x, f.z, 4, f.color, 0.6);
      else if (f.k === 'zone') {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(f.r, f.r, 3, 28, 1, true), new THREE.MeshBasicMaterial({ color: f.color, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
        m.position.set(f.x, groundH(f.x, f.z) + 1.5, f.z);
        this.addEffect(m, f.t, (k, me) => { (me.material as THREE.MeshBasicMaterial).opacity = 0.32 * Math.min(1, (1 - k) * 6) * (0.75 + 0.25 * Math.sin(this.clock * 6)); me.rotation.y += 0.01; });
        const disc = new THREE.Mesh(new THREE.CircleGeometry(f.r, 28), new THREE.MeshBasicMaterial({ color: f.color, transparent: true, opacity: 0.22, depthWrite: false }));
        disc.rotation.x = -Math.PI / 2;
        disc.position.set(f.x, groundH(f.x, f.z) + 0.9, f.z);
        this.addEffect(disc, f.t, (k, me) => { (me.material as THREE.MeshBasicMaterial).opacity = 0.22 * Math.min(1, (1 - k) * 6); });
      } else if (f.k === 'fireball') {
        window.setTimeout(() => this.addTrauma(0.6), f.t * 1000);
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 0), new THREE.MeshBasicMaterial({ color: 0xff7a1a }));
        const { x0, z0, x1, z1, r } = f;
        this.addEffect(m, f.t, (k, me) => { me.position.set(x0 + (x1 - x0) * k, 6 + Math.sin(k * Math.PI) * 26, z0 + (z1 - z0) * k); me.rotation.x += 0.3; });
        const boom = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffb03a, transparent: true, depthWrite: false }));
        boom.position.set(x1, groundH(x1, z1) + 1, z1);
        boom.visible = false;
        const delay = f.t;
        this.addEffect(boom, f.t + 0.7, (k, me) => {
          const kk = (k * (delay + 0.7) - delay) / 0.7;
          me.visible = kk > 0;
          if (kk > 0) { const s = r * (0.3 + kk * 0.9); me.scale.set(s, s * 0.8, s); (me.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - kk); }
        });
      }
    }
    b.fx.length = 0;
  }

  // ----- frame -----

  /** Forget eased soldier positions so regiments appear exactly where they were placed. */
  snap() { for (const tr of this.troops.values()) tr.n = 0; }
  addTrauma(v: number) { this.trauma = Math.min(1, this.trauma + v); }

  frame(dt: number, simDt: number) {
    this.clock += simDt;
    const t = this.clock;
    this.rig.update(dt);
    this.battle.gates.forEach((gp, i) => {
      const m = this.gateMeshes[i];
      if (!m) return;
      const k = gp.hp / gp.max;
      m.visible = k > 0;
      m.position.x = k < 0.5 ? Math.sin(t * 30) * 0.05 * (1 - k) * 4 : 0;
    });
    if (this.zoneMesh) this.zoneMesh.visible = this.battle.deploying;
    // trauma-based shake: builds up with impacts, decays, and is squared so small hits stay subtle
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 1.4);
      if (this.shake) {
        const a = this.trauma * this.trauma * this.rig.dist * 0.012;
        this.rig.cam.position.x += (Math.random() - 0.5) * a;
        this.rig.cam.position.y += (Math.random() - 0.5) * a;
      }
    }
    this.drainFx();
    for (const q of this.squads.values()) q.n = 0;
    let bi = 0;
    const d = this.dummy;
    const blobArr = this.blobs.instanceMatrix.array as Float32Array;
    const camQ = this.rig.cam.quaternion;

    for (const u of this.battle.units) {
      const tr = this.troops.get(u.id)!;
      const bn = this.banners.get(u.id)!;
      const men = active(u) ? u.men : 0;
      const squad = this.squads.get(modelKey(u))!;
      const arr = squad.mesh.instanceMatrix.array as Float32Array;
      const colArr = squad.mesh.instanceColor!.array as Float32Array;
      const animArr = squad.anim.array as Float32Array;
      const cav = u.kind === 'cav';
      const fs = Math.sin(u.face), fc = Math.cos(u.face);
      const files = Math.min(u.files, Math.max(1, men));
      const rows = Math.ceil(men / files);
      const fight = u.state === 'fight', rout = u.state === 'rout';

      // casualties leave bodies behind
      if (men < tr.n && u.state !== 'fled') {
        for (let i = men; i < tr.n && i < men + 40; i++) {
          const ci = this.corpseN % 1600;
          d.position.set(tr.x[i], groundH(tr.x[i], tr.z[i]) + 0.05, tr.z[i]);
          d.rotation.set(0, Math.random() * 6.28, 0);
          d.scale.setScalar(u.scale);
          d.updateMatrix();
          this.corpses.setMatrixAt(ci, d.matrix);
          this.corpses.setColorAt(ci, this.tmpC.copy(this.colors[u.side]).multiplyScalar(0.6));
          this.corpseN++;
        }
        this.corpses.count = Math.min(1600, this.corpseN);
        this.corpses.instanceMatrix.needsUpdate = true;
        this.corpses.instanceColor!.needsUpdate = true;
      }

      const side = this.colors[u.side];
      const shade = u.isHero ? 1.1 : 0.92 + ((u.id * 37) % 10) * 0.025;
      const vmax = (u.speed * 1.9 + 3) * simDt;
      const s = u.scale;
      const stride = cav ? 13 : rout ? 14 : 10, reach = cav ? 0.55 : 0.75;
      const drawn = u.range > 0 && !fight && u.reload > 2.4;

      for (let i = 0; i < men; i++) {
        const row = Math.floor(i / files), col = i % files;
        const inRow = row === rows - 1 ? men - row * files : files;
        let lx = (col - (inRow - 1) / 2) * u.sp, lz = -row * u.sp;
        if (fight && row < 2) { lz += 0.7 + Math.sin(t * 5 + i * 1.7) * 0.55; lx += Math.cos(t * 4 + i * 2.3) * 0.3; }
        if (rout) { lx += Math.sin(i * 12.9) * 5; lz += Math.cos(i * 7.3) * 5; }
        const wx = u.x + fc * lx + fs * lz, wz = u.z - fs * lx + fc * lz;
        let x = tr.x[i], z = tr.z[i];
        if (i >= tr.n) { x = wx; z = wz; }
        else {
          const dx = wx - x, dz = wz - z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.01) { const k = Math.min(1, vmax / dist); x += dx * k; z += dz * k; }
        }
        tr.x[i] = x; tr.z[i] = z;
        const y0 = groundH(x, z);
        const y = y0 + (u.moving ? Math.abs(Math.sin(t * stride + i * 1.3)) * 0.07 : fight && row < 2 ? Math.abs(Math.sin(t * 7 + i * 3)) * 0.12 : 0);
        const si = squad.n++;
        const o = si * 16;
        arr[o] = s * fc; arr[o + 1] = 0; arr[o + 2] = -s * fs; arr[o + 3] = 0;
        arr[o + 4] = 0; arr[o + 5] = s; arr[o + 6] = 0; arr[o + 7] = 0;
        arr[o + 8] = s * fs; arr[o + 9] = 0; arr[o + 10] = s * fc; arr[o + 11] = 0;
        arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1;
        const co = si * 3;
        colArr[co] = side.r * shade; colArr[co + 1] = side.g * shade; colArr[co + 2] = side.b * shade;
        animArr[si * 2] = u.moving ? Math.sin(t * stride + i * 1.3) * reach : 0;
        animArr[si * 2 + 1] = fight && row < 2 ? Math.max(0, Math.sin(t * 6 + i * 2.1)) * (cav ? 0.5 : 1.5) : drawn ? 1.1 : 0;
        const bs = s * (cav ? 1.9 : 1), bo = bi++ * 16;
        blobArr[bo] = bs; blobArr[bo + 1] = 0; blobArr[bo + 2] = 0; blobArr[bo + 3] = 0;
        blobArr[bo + 4] = 0; blobArr[bo + 5] = 1; blobArr[bo + 6] = 0; blobArr[bo + 7] = 0;
        blobArr[bo + 8] = 0; blobArr[bo + 9] = 0; blobArr[bo + 10] = bs; blobArr[bo + 11] = 0;
        blobArr[bo + 12] = x; blobArr[bo + 13] = y0 + 0.12; blobArr[bo + 14] = z; blobArr[bo + 15] = 1;
      }
      tr.n = men;

      // banner
      bn.g.visible = men > 0;
      const selected = this.selection.has(u.id) && men > 0;
      bn.sel.visible = selected;
      if (men > 0) {
        const depth = unitDepth(u);
        const bx = u.x - fs * depth * 0.5, bz = u.z - fc * depth * 0.5;
        bn.g.position.set(bx, groundH(bx, bz), bz);
        const barG = bn.g.children[2];
        barG.quaternion.copy(camQ);
        const k = u.hp / (u.maxMen * u.hpPer);
        bn.bar.scale.x = Math.max(0.02, k);
        bn.bar.position.x = -3 * (1 - k);
        bn.barMat.color.set(rout ? 0xdddddd : k > 0.6 ? 0x5fd06a : k > 0.3 ? 0xe8c14a : 0xe0574a);
        bn.flagMat.color.set(rout ? 0xf4f4f4 : u.isHero ? 0xffd45a : this.colors[u.side]);
        bn.flag.rotation.y = Math.sin(t * 3 + u.id) * 0.25;
        const sc = Math.max(0.45, Math.min(2.5, this.rig.dist / 130));
        bn.g.scale.setScalar(sc);
        if (selected) {
          const w = unitWidth(u) + 3, dd = depth + 3;
          bn.sel.scale.set(w, dd, 1);
          bn.sel.rotation.z = -u.face;
          bn.sel.position.set(bx, groundH(bx, bz) + 0.6, bz);
        }
      }
    }
    for (const q of this.squads.values()) {
      const near = this.rig.dist < 105;
      q.mesh.visible = near; q.far.visible = !near;
      q.mesh.count = q.n; q.far.count = q.n;
      q.mesh.instanceMatrix.needsUpdate = true;
      q.mesh.instanceColor!.needsUpdate = true;
      q.anim.needsUpdate = true;
    }
    this.blobs.count = bi;
    this.blobs.instanceMatrix.needsUpdate = true;

    // missiles
    let an = 0;
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      const k = (t - a.t0) / a.dur;
      if (k >= 1) { this.arrows.splice(i, 1); continue; }
      if (k < 0) continue;
      const x = a.x0 + (a.x1 - a.x0) * k, z = a.z0 + (a.z1 - a.z0) * k;
      const y = 1.6 + Math.sin(k * Math.PI) * a.h;
      d.position.set(x, y, z);
      d.scale.setScalar(1);
      const k2 = k + 0.03;
      d.lookAt(a.x0 + (a.x1 - a.x0) * k2, 1.6 + Math.sin(k2 * Math.PI) * a.h, a.z0 + (a.z1 - a.z0) * k2);
      d.updateMatrix();
      this.arrowsMesh.setMatrixAt(an++, d.matrix);
    }
    d.rotation.set(0, 0, 0);
    this.arrowsMesh.count = an;
    this.arrowsMesh.instanceMatrix.needsUpdate = true;

    // spell effects
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      const k = (t - e.t0) / e.dur;
      if (k >= 1) {
        this.scene.remove(e.mesh);
        e.mesh.geometry.dispose();
        (e.mesh.material as THREE.Material).dispose();
        this.effects.splice(i, 1);
      } else e.tick(Math.max(0, k), e.mesh);
    }

    this.renderer.render(this.scene, this.rig.cam);
  }

  focus(u: BUnit) { this.rig.tx = u.x; this.rig.tz = u.z; }

  dispose() {
    this.rig.dispose();
    this.disposeR();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
  }
}
