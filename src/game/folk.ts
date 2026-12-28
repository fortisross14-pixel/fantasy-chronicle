import type { Crowd } from '../units/crowd';
import { FEATURES, type FeatureKind } from '../castle/plan';
import type { Sim } from './sim';
import type { Struct } from './types';

interface Person { kind: string; x: number; z: number; tx: number; tz: number; yaw: number; wait: number; walk: number; t: number; home: Struct; job: boolean; out: number; seed: number; v: number }

/** People about their day: only for the eye. They go indoors when the horn sounds. */
export class Folk {
  private list: Person[] = [];
  private tick = 0;
  private crows = Array.from({ length: 7 }, (_, i) => ({ a: i * 0.9, r: 14 + (i * 7) % 17, h: 6 + (i * 5) % 11, v: 0.24 + (i % 3) * 0.05, s: i }));
  private guests: { road: [number, number][]; who: string[]; d: number; stay: number; len: number } | null = null;
  constructor(private sim: Sim, private crowd: Crowd) {}
  /** Visitors come up the road, wait, and go home again. */
  visit(road: [number, number][], who: string[]) { let len = 0; for (let i = 1; i < road.length; i++) len += Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]); this.guests = { road, who, d: Math.max(0, len - 46), stay: 9, len: len - 5 }; }
  leave() { if (this.guests) this.guests.stay = Math.min(this.guests.stay, 1); }
  private drawGuests(dt: number, land: (x: number, z: number) => number) {
    const g = this.guests; if (!g) return; const back = g.stay <= 0; if (!back && g.d < g.len) g.d += dt * 3.4; else if (!back) g.stay -= dt; else g.d -= dt * 3; if (g.d < g.len - 70 && back) { this.guests = null; return; }
    for (const [i, k] of g.who.entries()) {
      let left = g.d - i * 2.7 * (back ? -1 : 1); if (back) left -= g.who.length * 2.7; if (left < 0) continue; let j = 1; for (; j < g.road.length - 1; j++) { const L = Math.hypot(g.road[j][0] - g.road[j - 1][0], g.road[j][1] - g.road[j - 1][1]); if (left < L) break; left -= L; }
      const [ax, az] = g.road[j - 1], [bx, bz] = g.road[j], L = Math.hypot(bx - ax, bz - az) || 1, f = Math.min(1, left / L), side = (i % 2 ? 0.7 : -0.7), x = ax + (bx - ax) * f + ((bz - az) / L) * side, z = az + (bz - az) * f - ((bx - ax) / L) * side, move = back || g.d < g.len, H = k === 'horse' ? 1.95 : 2.4;
      this.crowd.draw(k, { x, y: land(x, z), z, yaw: Math.atan2(bx - ax, bz - az) + (back ? Math.PI : 0), clip: move ? 'walk' : 'idle', t: move ? (g.d * (back ? -1 : 1) / H + i * 0.3 + 99) : this.sim.time + i, seed: i });
    }
  }
  private spot(s: Struct, side: number): [number, number] { const [, d] = this.sim.size(s), a = s.ry + side; return [s.x + Math.sin(a) * (d / 2 + 1.5), s.z + Math.cos(a) * (d / 2 + 1.5)]; }
  private want(): { s: Struct; kind: string; job: boolean }[] {
    const o: { s: Struct; kind: string; job: boolean }[] = [];
    for (const s of this.sim.structs.values()) {
      if (s.ruin) continue;
      if (s.built < 1) { if (s.type !== 'build' || !['lantern', 'banner', 'hedge', 'topiary'].includes(s.kind)) o.push({ s, kind: 'worker', job: true }, { s, kind: 'worker', job: true }); continue; }
      if (s.type !== 'build') continue;
      if (s.kind === 'house') { o.push({ s, kind: 'villager', job: false }); if (s.level > 1) o.push({ s, kind: s.id % 2 ? 'villager' : 'worker', job: false }); }
      else if (s.kind === 'lumber') o.push({ s, kind: 'woodsman', job: true }, { s, kind: 'woodsman', job: false });
      else if (s.kind === 'quarry' || s.kind === 'mine' || s.kind === 'smith') o.push({ s, kind: 'worker', job: true }, { s, kind: 'worker', job: s.kind !== 'smith' });
      else if (s.kind === 'farm') o.push({ s, kind: 'villager', job: true }); else if (s.kind === 'market') o.push({ s, kind: 'villager', job: false }, { s, kind: 'villager', job: false }, { s, kind: 'worker', job: false });
      else if (s.kind === 'chapel' || s.kind === 'fountain') o.push({ s, kind: 'villager', job: false });
    }
    return o.slice(0, 90);
  }
  private refresh() {
    const want = this.want(), left = [...this.list], next: Person[] = [];
    for (const w of want) {
      const i = left.findIndex((p) => p.home.id === w.s.id && p.kind === w.kind && p.job === w.job);
      if (i >= 0) { left[i].home = w.s; next.push(left[i]); left.splice(i, 1); continue; }
      const n = next.length, [x, z] = this.spot(w.s, w.job ? n * 2.4 : 0); next.push({ kind: w.kind, x, z, tx: x, tz: z, yaw: Math.atan2(w.s.x - x, w.s.z - z), wait: 1 + Math.random() * 5, walk: 0, t: Math.random() * 2, home: w.s, job: w.job, out: 0, seed: Math.random() * 10, v: 1.3 + Math.random() * 0.5 });
    }
    this.list = next;
  }
  draw(dt: number, land: (x: number, z: number) => number, cam: { x: number; z: number }) {
    if ((this.tick -= dt) < 0) { this.tick = 0.7; this.refresh(); }
    this.drawGuests(dt, land);
    const p0 = this.sim.phase, day = p0 === 'day' || p0 === 'dawn';
    for (const p of this.list) {
      const building = p.home.built < 1, out = day || building ? 1 : 0; p.t += dt;
      let dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz);
      if (!out && !p.job) { const [hx, hz] = this.spot(p.home, 0); p.tx = hx; p.tz = hz; dx = hx - p.x; dz = hz - p.z; d = Math.hypot(dx, dz); }
      p.out += ((out || (d > 1.5 && this.sim.since < 6) ? 1 : 0) - p.out) * Math.min(1, dt * 3);
      if (p.out < 0.03) { if (!out) { const [hx, hz] = this.spot(p.home, p.job ? p.seed : 0); p.x = p.tx = hx; p.z = p.tz = hz; } continue; }
      let clip = 'idle', t = p.t; const v = p.v * (out ? 1 : 3);
      if (d > 0.4) { p.x += (dx / d) * v * dt; p.z += (dz / d) * v * dt; p.yaw += Math.atan2(Math.sin(Math.atan2(dx, dz) - p.yaw), Math.cos(Math.atan2(dx, dz) - p.yaw)) * Math.min(1, dt * 6); p.walk += (v * dt) / (out ? 2.3 : 3.6); clip = out ? 'walk' : 'run'; t = p.walk * (out ? 0.95 : 0.62); }
      else {
        if (p.job) { clip = 'work'; p.yaw = Math.atan2(p.home.x - p.x, p.home.z - p.z); }
        if ((p.wait -= dt) < 0 && out) {
          p.wait = p.job ? 6 + Math.random() * 9 : 1.5 + Math.random() * 6;
          for (let k = 0; k < 5; k++) {
            let x: number, z: number;
            if (p.job) [x, z] = this.spot(p.home, Math.random() * 6.28);
            else { const all = [...this.sim.structs.values()].filter((s) => (s.type === 'build' || s.type === 'keep') && !s.ruin && Math.hypot(s.x - p.x, s.z - p.z) < 46), s = all[Math.floor(Math.random() * all.length)]; if (!s) break; [x, z] = this.spot(s, (Math.random() - 0.5) * 1.6); }
            if (this.sim.clear(p.x, p.z, x, z)) { p.tx = x; p.tz = z; break; }
          }
        }
      }
      if (Math.hypot(cam.x - p.x, cam.z - p.z) > 170) continue;
      this.crowd.draw(p.kind, { x: p.x, y: land(p.x, p.z), z: p.z, yaw: p.yaw, clip, t, scale: 0.92 * p.out, seed: p.seed });
    }
    if (day) { const t = this.sim.time, k = this.sim.keep, y = land(k.x, k.z) + 18 + k.level * 6; for (const c of this.crows) { const a = c.a + t * c.v, x = k.x + Math.sin(a) * c.r * (1 + 0.3 * Math.sin(t * 0.1 + c.s)) + Math.sin(t * 0.07) * 14, z = k.z + Math.cos(a) * c.r; this.crowd.draw('crow', { x, y: y + c.h + Math.sin(t * 0.6 + c.s) * 1.6, z, yaw: a + Math.PI / 2, clip: 'fly', t: t * (0.6 + 0.5 * Math.max(0, Math.sin(t * 0.5 + c.s))) + c.s, seed: c.s, scale: 1.1 }); } }
  }
}
