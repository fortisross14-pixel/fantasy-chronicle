/** Seeded random numbers and smooth noise, the same on every device. */
export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export class Noise {
  private p = new Uint8Array(512);
  private g = new Float32Array(512);
  constructor(seed: number) {
    const r = mulberry(seed);
    const q = [...Array(256).keys()];
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; }
    for (let i = 0; i < 512; i++) { this.p[i] = q[i & 255]; this.g[i] = (q[i & 255] / 255) * Math.PI * 2; }
  }
  /** Gradient noise, about -1..1. */
  at(x: number, z: number): number {
    const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const X = xi & 255, Z = zi & 255, p = this.p, g = this.g;
    const d = (ix: number, iz: number, dx: number, dz: number) => { const a = g[p[(X + ix) & 255] + ((Z + iz) & 255)]; return Math.cos(a) * dx + Math.sin(a) * dz; };
    return 1.5 * lerp(lerp(d(0, 0, fx, fz), d(1, 0, fx - 1, fz), u), lerp(d(0, 1, fx, fz - 1), d(1, 1, fx - 1, fz - 1), u), v);
  }
  fbm(x: number, z: number, oct = 4, gain = 0.5): number {
    let s = 0, a = 1, t = 0;
    for (let i = 0; i < oct; i++) { s += a * this.at(x, z); t += a; a *= gain; x = x * 2.03 + 17.1; z = z * 2.03 + 9.7; }
    return s / t;
  }
  /** Sharp mountain ridges, 0..1. */
  ridge(x: number, z: number, oct = 5): number {
    let s = 0, a = 1, t = 0, w = 1;
    for (let i = 0; i < oct; i++) {
      const n = 1 - Math.abs(this.at(x, z));
      s += a * n * n * w; t += a; w = clamp(n * 1.4); a *= 0.5; x = x * 2.07 + 5.3; z = z * 2.07 + 31.7;
    }
    return s / t;
  }
}
