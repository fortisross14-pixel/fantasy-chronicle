// Shared 3D helpers: low-poly geometry builder and a touch/mouse/keyboard camera rig.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function part(geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(m);
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

/** Box standing on y. */
export const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number, ry = 0, rx = 0) =>
  part(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, rx, ry);
/** Pyramid/cone standing on y. */
export const cone = (r: number, h: number, x: number, y: number, z: number, color: number, seg = 4, ry = Math.PI / 4) =>
  part(new THREE.ConeGeometry(r, h, seg), color, x, y + h / 2, z, 0, ry);
export const cyl = (r: number, h: number, x: number, y: number, z: number, color: number, seg = 8, rTop = r) =>
  part(new THREE.CylinderGeometry(rTop, r, h, seg), color, x, y + h / 2, z);
export const gem = (r: number, x: number, y: number, z: number, color: number) => part(new THREE.OctahedronGeometry(r), color, x, y, z);

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)), false)!;
  g.computeVertexNormals();
  return g;
}

export const lowPolyMat = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

export function addLights(scene: THREE.Scene): THREE.DirectionalLight {
  scene.add(new THREE.HemisphereLight(0xe6f0ff, 0x6b6048, 1.05));
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.5);
  sun.position.set(-90, 130, -70);
  scene.add(sun);
  return sun;
}

export interface RigOpts { x?: number; z?: number; dist?: number; yaw?: number; pitch?: number; minDist?: number; maxDist?: number; bounds?: number; boundsZ?: number }

export class CameraRig {
  cam: THREE.PerspectiveCamera;
  tx: number; tz: number; dist: number; yaw: number; pitch: number;
  minDist: number; maxDist: number; bx: number; bz: number;
  onTap: (x: number, z: number, ev: PointerEvent) => void = () => {};
  /** When set and it returns true, a one-finger drag paints instead of panning. */
  onDrag: ((x: number, z: number) => boolean) | null = null;
  /** The mouse moving over the ground with no button held. */
  onHover: ((x: number, z: number) => void) | null = null;
  private ptrs = new Map<number, { x: number; y: number }>();
  private keys = new Set<string>();
  private down = { x: 0, y: 0, t: 0, moved: 0, multi: false };
  private pinch = { d: 0, a: 0 };
  private ray = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private off: (() => void)[] = [];

  constructor(private dom: HTMLElement, o: RigOpts = {}) {
    this.cam = new THREE.PerspectiveCamera(42, 1, 1, 2500);
    this.tx = o.x ?? 0; this.tz = o.z ?? 0; this.dist = o.dist ?? 150; this.yaw = o.yaw ?? 0; this.pitch = o.pitch ?? 0.85;
    this.minDist = o.minDist ?? 25; this.maxDist = o.maxDist ?? 360; this.bx = o.bounds ?? 250; this.bz = o.boundsZ ?? this.bx;
    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, k: K | string, f: (e: never) => void, opt?: AddEventListenerOptions) => {
      el.addEventListener(k, f as EventListener, opt);
      this.off.push(() => el.removeEventListener(k, f as EventListener));
    };
    dom.style.touchAction = 'none';
    on(dom, 'pointerdown', (e: PointerEvent) => {
      dom.setPointerCapture(e.pointerId);
      this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.ptrs.size === 1) this.down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, multi: false };
      else { this.down.multi = true; this.pinch = this.pinchState(); }
    });
    on(dom, 'pointermove', (e: PointerEvent) => {
      const p = this.ptrs.get(e.pointerId);
      if (!p) {
        if (e.pointerType === 'mouse' && this.onHover) { const g = this.groundAt(e.clientX, e.clientY); if (g) this.onHover(g.x, g.z); }
        return;
      }
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      this.down.moved += Math.abs(dx) + Math.abs(dy);
      if (this.ptrs.size === 1) {
        if (e.buttons & 2 || e.shiftKey) { this.yaw -= dx * 0.006; this.pitch = Math.max(0.35, Math.min(1.45, this.pitch + dy * 0.005)); }
        else if (this.down.moved > 8) {
          const g = this.onDrag ? this.groundAt(e.clientX, e.clientY) : null;
          if (!(g && this.onDrag!(g.x, g.z))) this.pan(dx, dy);
        }
      } else if (this.ptrs.size === 2) {
        const s = this.pinchState();
        if (this.pinch.d > 0 && s.d > 0) { const [p1, p2] = [...this.ptrs.values()]; this.zoomAt((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, this.pinch.d / s.d); }
        let da = s.a - this.pinch.a;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        this.yaw -= da;
        this.pan(dx / 2, dy / 2);
        this.pinch = s;
      }
      this.clampAll();
    });
    const up = (e: PointerEvent) => {
      if (!this.ptrs.has(e.pointerId)) return;
      this.ptrs.delete(e.pointerId);
      if (this.ptrs.size === 0 && e.type === 'pointerup' && !this.down.multi && this.down.moved < 12 && performance.now() - this.down.t < 600 && e.button !== 2) {
        const g = this.groundAt(e.clientX, e.clientY);
        if (g) this.onTap(g.x, g.z, e);
      }
    };
    on(dom, 'pointerup', up);
    on(dom, 'pointercancel', up);
    on(dom, 'contextmenu', (e: Event) => e.preventDefault());
    on(dom, 'wheel', (e: WheelEvent) => { e.preventDefault(); this.zoomAt(e.clientX, e.clientY, Math.exp(e.deltaY * 0.0012)); }, { passive: false });
    on(window, 'keydown', (e: KeyboardEvent) => { if (!(e.target instanceof HTMLInputElement)) this.keys.add(e.key.toLowerCase()); });
    on(window, 'keyup', (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase()));
    on(window, 'blur', () => this.keys.clear());
    this.apply();
  }

  private pinchState() {
    const [a, b] = [...this.ptrs.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x) };
  }

  private pan(dx: number, dy: number) {
    const k = (this.dist * 2 * Math.tan((this.cam.fov * Math.PI) / 360)) / Math.max(1, this.dom.clientHeight);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw);
    const f = (dy * k) / Math.max(0.35, Math.sin(this.pitch));
    this.tx += -rx * dx * k + fx * f;
    this.tz += -rz * dx * k + fz * f;
  }

  /** Zoom while keeping the ground point under the pointer in place. */
  private zoomAt(clientX: number, clientY: number, f: number) {
    const g = this.groundAt(clientX, clientY);
    const d0 = this.dist;
    this.dist = Math.max(this.minDist, Math.min(this.maxDist, this.dist * f));
    const k = this.dist / d0;
    if (g && Math.abs(g.x) < 2000 && Math.abs(g.z) < 2000) { this.tx = g.x + (this.tx - g.x) * k; this.tz = g.z + (this.tz - g.z) * k; }
    this.clampAll();
    this.apply();
  }

  private clampAll() {
    this.dist = Math.max(this.minDist, Math.min(this.maxDist, this.dist));
    this.tx = Math.max(-this.bx, Math.min(this.bx, this.tx));
    this.tz = Math.max(-this.bz, Math.min(this.bz, this.tz));
  }

  groundAt(clientX: number, clientY: number): THREE.Vector3 | null {
    const r = this.dom.getBoundingClientRect();
    const v = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(v, this.cam);
    return this.ray.ray.intersectPlane(this.plane, new THREE.Vector3());
  }

  update(dt: number) {
    const k = this.keys;
    const sp = this.dist * 0.9 * dt;
    let f = 0, r = 0;
    if (k.has('w') || k.has('arrowup')) f += 1;
    if (k.has('s') || k.has('arrowdown')) f -= 1;
    if (k.has('d') || k.has('arrowright')) r += 1;
    if (k.has('a') || k.has('arrowleft')) r -= 1;
    if (f || r) {
      this.tx += (Math.sin(this.yaw) * f - Math.cos(this.yaw) * r) * sp;
      this.tz += (Math.cos(this.yaw) * f + Math.sin(this.yaw) * r) * sp;
    }
    if (k.has('q')) this.yaw += 1.4 * dt;
    if (k.has('e')) this.yaw -= 1.4 * dt;
    this.clampAll();
    this.apply();
  }

  private apply() {
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    this.cam.position.set(this.tx - Math.sin(this.yaw) * cp * this.dist, sp * this.dist, this.tz - Math.cos(this.yaw) * cp * this.dist);
    this.cam.lookAt(this.tx, 0, this.tz);
  }

  /** Button alternative to pinch and twist. */
  zoomBy(f: number) { this.dist *= f; this.clampAll(); }
  turnBy(a: number) { this.yaw += a; }

  resize(w: number, h: number) {
    this.cam.aspect = w / Math.max(1, h);
    this.cam.updateProjectionMatrix();
  }

  dispose() { this.off.forEach((f) => f()); }
}

/** Create a renderer that tracks its container size. */
export function makeRenderer(canvas: HTMLCanvasElement, rig: CameraRig): { renderer: THREE.WebGLRenderer; dispose: () => void } {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const fit = () => {
    const p = canvas.parentElement!;
    renderer.setSize(p.clientWidth, p.clientHeight, false);
    rig.resize(p.clientWidth, p.clientHeight);
  };
  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(canvas.parentElement!);
  return { renderer, dispose: () => { ro.disconnect(); renderer.dispose(); } };
}
