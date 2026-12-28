import type { CastleArt } from '../castle/art';
import { F } from '../world/fx';
import { U } from '../world/shared';
import type { Stage } from '../world/stage';

type C3 = [number, number, number];
interface Flare { x: number; y: number; z: number; r: number; c: C3; t: number; dur: number }

/** Recipes for everything that burns, bursts, glitters or falls down. */
export class Sparks {
  private flares: Flare[] = [];
  constructor(private stage: Stage, private art: CastleArt) {}
  private r(a = 1) { return (Math.random() - 0.5) * 2 * a; }
  /** A light that swells and fades. */
  flare(x: number, y: number, z: number, r: number, c: C3, dur = 0.5) { if (this.flares.length < 90) this.flares.push({ x, y, z, r, c, t: 0, dur }); }
  ring(x: number, y: number, z: number, r: number, c: C3, life = 0.8, from = 0.15) { this.stage.fx.emit({ x, y: y + 0.35, z, life, s0: r * from, s1: r, c, frame: F.ring, add: 1, flat: true }); }
  sparks(x: number, y: number, z: number, n: number, c: C3 = [5, 2.6, 0.9], v = 5) { for (let i = 0; i < n; i++) this.stage.fx.emit({ x, y, z, vx: this.r(v), vy: Math.random() * v, vz: this.r(v), g: 9, life: 0.35 + Math.random() * 0.45, s0: 0.09, s1: 0.02, c, frame: F.spark, add: 1 }); }
  explode(x: number, y: number, z: number, s: number) {
    const fx = this.stage.fx;
    this.flare(x, y + 2, z, 12 + s * 4, [7, 3, 0.9], 0.7); this.ring(x, y, z, s * 1.7, [2.4, 1.1, 0.4], 0.5);
    for (let i = 0; i < 10 + s * 3; i++) { const a = Math.random() * 6.28, v = Math.random() * s; fx.emit({ x: x + Math.cos(a) * v * 0.3, y: y + 0.6 + Math.random() * s * 0.25, z: z + Math.sin(a) * v * 0.3, vx: Math.cos(a) * v * 1.6, vy: 1.5 + Math.random() * s * 1.1, vz: Math.sin(a) * v * 1.6, drag: 2.4, life: 0.45 + Math.random() * 0.5, s0: s * 0.22, s1: s * 0.5, c: [3.6, 1.7, 0.5], c1: [1.1, 0.18, 0.03], frame: F.flame + (i & 3), add: 1, rot: Math.random() * 6, spin: this.r(2) }); }
    for (let i = 0; i < 6 + s * 1.6; i++) { const a = Math.random() * 6.28; fx.emit({ x: x + Math.cos(a) * s * 0.3, y: y + 1, z: z + Math.sin(a) * s * 0.3, vx: Math.cos(a) * s * 0.5, vy: 2 + Math.random() * 2.4, vz: Math.sin(a) * s * 0.5, drag: 1, life: 2 + Math.random() * 2, s0: s * 0.25, s1: s * 0.8, c: [0.07, 0.06, 0.055], a: 0.6, frame: F.smoke + (i & 3), delay: 0.12, spin: this.r(0.5), rot: Math.random() * 6 }); }
    this.sparks(x, y + 1, z, 10 + s * 3, [6, 2.4, 0.6], 4 + s * 1.4); this.art.chips(x, y + 0.5, z, 8 + s * 2, 4 + s, [0.12, 0.1, 0.08]);
    this.stage.surface.dab(3, x, z, s * 0.9, 0.75, 0.9);
  }
  flameJet(e: { x: number; y: number; z: number; tx: number; ty: number; tz: number; w: number; blue?: boolean }, n: number, spread = 0) {
    const fx = this.stage.fx, dx = e.tx - e.x, dy = e.ty - e.y, dz = e.tz - e.z, L = Math.hypot(dx, dy, dz) || 1, life = 0.34 + L * 0.02, v = L / life, b = e.blue;
    for (let i = 0; i < n; i++) { const q = e.w * 0.16; fx.emit({ x: e.x, y: e.y, z: e.z, vx: (dx / L) * v + this.r(q * 3.2), vy: (dy / L) * v + this.r(q * 2.2), vz: (dz / L) * v + this.r(q * 3.2), life: life * (0.8 + Math.random() * 0.45), s0: 0.35, s1: e.w * 0.42, c: b ? [0.7, 1.5, 2.6] : [3.8, 1.9, 0.6], c1: b ? [0.25, 0.5, 0.95] : [1.3, 0.22, 0.03], a: 0.85, frame: (b ? F.smoke : F.flame) + (i & 3), add: 1, delay: Math.random() * spread, rot: Math.random() * 6, spin: this.r(3) }); }
    if (Math.random() < 0.6) { this.flare(e.tx, e.ty + 1, e.tz, 9 + e.w * 1.5, b ? [0.5, 1.3, 2.4] : [3.6, 1.4, 0.35], 0.35); this.flare(e.x, e.y, e.z, 8, b ? [0.3, 0.8, 1.6] : [2, 0.8, 0.2], 0.25); }
  }
  /** Burning ground. */
  burn(x: number, z: number, y: number, r: number, k = 1, green = false) {
    const fx = this.stage.fx;
    for (let i = 0; i < Math.ceil(r * 0.8 * k); i++) { const a = Math.random() * 6.28, q = Math.sqrt(Math.random()) * r; fx.emit({ x: x + Math.cos(a) * q, y: y + 0.2, z: z + Math.sin(a) * q, vy: 1.5 + Math.random(), life: 0.4 + Math.random() * 0.35, s0: 0.65, s1: 0.18, c: green ? [0.7, 2.2, 0.35] : [2.9, 1.3, 0.4], c1: green ? [0.2, 0.8, 0.1] : [1.4, 0.3, 0.05], frame: F.flame + (i & 3), add: 1, rot: this.r(0.4) }); }
    if (Math.random() < 0.3 && !green) fx.emit({ x: x + this.r(r), y: y + 1.6, z: z + this.r(r), vx: 0.5, vy: 1.8, life: 2.6, s0: 0.6, s1: 2.4, c: [0.06, 0.055, 0.05], a: 0.4, frame: F.smoke, rot: Math.random() * 6 });
  }
  frostBurst(x: number, y: number, z: number, r: number) {
    this.ring(x, y, z, r, [0.8, 1.7, 2.6], 0.75, 0.05); this.flare(x, y, z, r * 1.1, [0.5, 1.1, 1.9], 0.5);
    for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, v = r * (0.7 + Math.random() * 0.7); this.stage.fx.emit({ x, y: y + this.r(0.6), z, vx: Math.cos(a) * v * 1.6, vy: this.r(1.5), vz: Math.sin(a) * v * 1.6, drag: 1.7, g: 1, life: 0.9 + Math.random() * 0.8, s0: 0.24, s1: 0.06, c: [1.5, 2.2, 3], frame: F.flake, add: 1, spin: this.r(4) }); }
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; this.stage.fx.emit({ x: x + Math.cos(a), y, z: z + Math.sin(a), vx: Math.cos(a) * r * 1.2, vy: -0.4, vz: Math.sin(a) * r * 1.2, drag: 1.3, life: 1.3, s0: 0.8, s1: r * 0.24, c: [0.75, 0.86, 0.98], a: 0.28, frame: F.smoke + (i & 3), rot: Math.random() * 6 }); }
  }
  /** Rising motes: healing, blessing, a thing well built. */
  motes(x: number, y: number, z: number, r: number, n: number, c: C3) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, q = Math.sqrt(Math.random()) * r; this.stage.fx.emit({ x: x + Math.cos(a) * q, y: y + Math.random() * 1.5, z: z + Math.sin(a) * q, vx: this.r(0.3), vy: 1.2 + Math.random() * 1.6, vz: this.r(0.3), life: 0.9 + Math.random() * 1.1, s0: 0.16, s1: 0.03, c, frame: F.spark, add: 1, delay: Math.random() * 0.4 }); } }
  thunder(x: number, y: number, z: number, big = 1) {
    U.uFlash.value = Math.max(U.uFlash.value, 0.32 * big); this.flare(x, y + 3, z, 26, [3.4, 4.4, 8], 0.45); this.flare(x, y + 16, z, 40, [1.6, 2.2, 4.4], 0.3); this.ring(x, y, z, 6, [1.4, 2.2, 4], 0.45); this.sparks(x, y + 0.6, z, 20, [3, 4.4, 8], 9);
    this.stage.surface.dab(3, x, z, 2.4, 0.8, 1);
  }
  firework(x: number, y: number, z: number, c: C3) {
    this.flare(x, y - 6, z, 46, [c[0] * 0.7, c[1] * 0.7, c[2] * 0.7], 0.9); const n = 70, v = 13 + Math.random() * 5;
    for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, a = Math.random() * 6.28, s = Math.sqrt(1 - u * u); this.stage.fx.emit({ x, y, z, vx: Math.cos(a) * s * v, vy: u * v, vz: Math.sin(a) * s * v, drag: 1.5, g: 3, life: 1.5 + Math.random() * 0.8, s0: 0.34, s1: 0.05, c: [c[0] * 3.4, c[1] * 3.4, c[2] * 3.4], c1: [c[0], c[1], c[2]], frame: F.spark, add: 1 }); }
    this.stage.fx.emit({ x, y, z, life: 0.35, s0: 2, s1: 9, c: [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8], frame: F.glow, add: 1 });
  }
  update(dt: number) {
    const L = this.stage.lights;
    for (const f of this.flares) { f.t += dt; const k = Math.max(0, 1 - f.t / f.dur) ** 1.4; L.add(f.x, f.y, f.z, f.r, f.c[0] * k, f.c[1] * k, f.c[2] * k); }
    this.flares = this.flares.filter((f) => f.t < f.dur);
  }
}
