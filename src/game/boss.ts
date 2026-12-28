import { TOWERS, type FoeDef } from './data';
import type { Sim } from './sim';
import type { TowerKind } from '../castle/towers';
import type { BossState, Struct, Unit } from './types';

export const newBoss = (): BossState => ({ sp: 7, sp2: 12, phase: 'walk', pt: 0, a: 0, n: 0, tx: 0, tz: 0, ty: 0, vx: 0, vz: 0, called: 0 });

const near = (sim: Sim, u: Unit, r: number, pick: (s: Struct) => boolean) => [...sim.structs.values()].filter((s) => !s.ruin && pick(s)).map((s) => ({ s, d: sim.gap(s, u.x, u.z) })).filter((q) => q.d < r).sort((a, b) => a.d - b.d).map((q) => q.s);
const tower = (s: Struct) => s.type === 'tower' && s.built >= 1;
/** Hold still for a moment while doing something grand. */
function pose(sim: Sim, u: Unit, act: Unit['act'], phase: string) { sim.setAct(u, act); u.boss!.phase = phase; u.boss!.pt = 0; u.vx = u.vz = 0; }

/** What makes each boss itself. Returns true while it does its own thing instead of walking and hitting. */
export function bossStep(sim: Sim, u: Unit, dt: number, k: number): boolean {
  const b = u.boss!, d = u.def as FoeDef, f = u.hp / u.max;
  b.pt += dt; b.sp -= dt * k; b.sp2 -= dt * k;
  if (u.kind === 'boss_wyvern' || u.kind === 'boss_dragon') return flyer(sim, u, dt, k);
  if (b.phase === 'roar') { if (b.pt > 2) { b.phase = 'walk'; sim.setAct(u, 'idle'); } return true; }
  if (b.phase === 'stomp') {
    if (!u.struck && b.pt > 0.8) {
      u.struck = true; const r = 9; sim.events.push({ k: 'pulse', what: 'stomp', x: u.x, y: u.y, z: u.z, r });
      sim.blast(u.x, u.z, r, d.dmg * 0.8, 'heavy', true); for (const s of near(sim, u, 14, tower)) s.stun = Math.max(s.stun, 2.5);
    }
    if (b.pt > 1.7) { b.phase = 'walk'; sim.setAct(u, 'idle'); }
    return true;
  }
  if (b.phase === 'throw') {
    const t = sim.structs.get(b.n); if (t) u.yaw = Math.atan2(t.x - u.x, t.z - u.z);
    if (!u.struck && b.pt > 0.8) { u.struck = true; if (t && !t.ruin) { sim.shoot('boulder', true, u.x, u.y + 7, u.z, null, t, 330, 'heavy', { splash: 4 }); sim.events.push({ k: 'shoot', what: 'stone', x: u.x, y: u.y + 6, z: u.z }); } }
    if (b.pt > 1.6) { b.phase = 'walk'; sim.setAct(u, 'idle'); }
    return true;
  }
  if (b.phase === 'breath') {
    const a = u.yaw, w = Math.sin(b.pt * 2.4) * 0.45;
    if (b.pt > 0.7 && b.pt < 2.9) {
      sim.events.push({ k: 'flame', x: u.x + Math.sin(a) * 2, y: u.y + 5.6, z: u.z + Math.cos(a) * 2, tx: u.x + Math.sin(a + w) * 24, ty: u.y + 4, tz: u.z + Math.cos(a + w) * 24, w: 6, blue: true });
      if (Math.floor(b.pt * 4) !== Math.floor((b.pt - dt) * 4)) {
        for (const s of near(sim, u, 27, (q) => q.type !== 'keep')) { const q = Math.atan2(s.x - u.x, s.z - u.z); if (Math.cos(q - a) > 0.45) { if (tower(s)) s.stun = Math.max(s.stun, 6); sim.harm(s, 26, s.x, s.z, true); } }
        for (const m of sim.men) if (!m.dead && Math.hypot(m.x - u.x, m.z - u.z) < 24 && Math.cos(Math.atan2(m.x - u.x, m.z - u.z) - a) > 0.45) { m.slow = 0.7; m.slowT = 4; sim.hurt(m, 14, 'frost'); }
      }
    }
    if (b.pt > 3.2) { b.phase = 'walk'; sim.setAct(u, 'idle'); }
    return true;
  }
  if (b.phase === 'raise') {
    if (!u.struck && b.pt > 0.7) {
      u.struck = true; const g = sim.graves.filter((q) => Math.hypot(q.x - u.x, q.z - u.z) < 40).slice(-9); sim.graves = sim.graves.filter((q) => !g.includes(q));
      while (g.length < 5) { const a = g.length * 1.3 + b.called; g.push({ x: u.x + Math.cos(a) * 7, z: u.z + Math.sin(a) * 7, t: 0 }); }
      b.called++; for (const [i, q] of g.entries()) { sim.call(i % 4 === 3 ? 'skeleton_archer' : 'skeleton', q.x, q.z, 1, u.front); sim.events.push({ k: 'pulse', what: 'raise', x: q.x, y: sim.land.floor(q.x, q.z), z: q.z, r: 2 }); }
    }
    if (b.pt > 1.5) { b.phase = 'walk'; sim.setAct(u, 'idle'); }
    return true;
  }
  if (b.phase === 'spit') {
    if (Math.floor(b.pt / 0.35) !== Math.floor((b.pt - dt) / 0.35) && b.a < 3) { const t = near(sim, u, 34, (s) => s.type !== 'build' || s.kind !== 'lantern')[b.a % 3] ?? null; const s = Math.sin(u.yaw + (b.a - 1) * 0.5), c = Math.cos(u.yaw + (b.a - 1) * 0.5); if (t) { sim.shoot('acid', true, u.x + s * 4, u.y + 7, u.z + c * 4, null, t, 130, 'magic', { splash: 4 }); sim.events.push({ k: 'shoot', what: 'acid', x: u.x, y: u.y + 6, z: u.z }); } b.a++; }
    if (b.pt > 1.7) { b.phase = 'walk'; b.a = 0; sim.setAct(u, 'idle'); }
    return true;
  }
  if (k <= 0) return true;
  if (u.act === 'attack') return false;

  switch (u.kind) {
    case 'boss_ogre':
      if (b.sp <= 0) { b.sp = 15; pose(sim, u, 'roar', 'roar'); sim.events.push({ k: 'pulse', what: 'roar', x: u.x, y: u.y, z: u.z, r: 26 }); for (const o of sim.around(u.x, u.z, 26)) if (o !== u) o.rage = 9; sim.call('goblin', u.x, u.z, 3, u.front); return true; }
      if (b.sp2 <= 0 && near(sim, u, 6, () => true).length) { b.sp2 = 13; pose(sim, u, 'stomp', 'stomp'); return true; }
      break;
    case 'boss_troll':
      if (u.burn <= 0) u.hp = Math.min(u.max, u.hp + u.max * 0.0085 * dt);
      if (b.sp2 <= 0 && (near(sim, u, 7, () => true).length || sim.around(u.x, u.z, 7, false).length)) { b.sp2 = 11; pose(sim, u, 'stomp', 'stomp'); return true; }
      break;
    case 'boss_rider':
      if ((f < 0.7 && b.called === 0) || (f < 0.35 && b.called === 1)) { b.called++; const gates = sim.land.map.gates, g = (u.front + b.called) % gates.length; sim.call(sim.level > 4 ? 'dark_rider' : 'wolf_rider', gates[g].x, gates[g].z, 7, g); sim.events.push({ k: 'horn', front: g }); pose(sim, u, 'cheer', 'roar'); sim.events.push({ k: 'pulse', what: 'roar', x: u.x, y: u.y, z: u.z, r: 20 }); return true; }
      if (b.sp <= 0) { b.sp = 9; u.rage = 3; }
      break;
    case 'boss_golem': {
      if (b.sp <= 0) { const t = near(sim, u, 52, tower)[0] ?? near(sim, u, 40, (s) => s.type === 'wall')[0]; if (t) { b.sp = 8.5; b.n = t.id; pose(sim, u, 'attack', 'throw'); return true; } b.sp = 2; }
      if (b.sp2 <= 0 && near(sim, u, 7, () => true).length) { b.sp2 = 12; pose(sim, u, 'stomp', 'stomp'); return true; }
      break;
    }
    case 'boss_jarl':
      if (b.sp <= 0) { const t = near(sim, u, 25, tower)[0]; if (t) { b.sp = 11; u.yaw = Math.atan2(t.x - u.x, t.z - u.z); pose(sim, u, 'cast', 'breath'); return true; } b.sp = 1.5; }
      if (b.sp2 <= 0 && near(sim, u, 7, () => true).length) { b.sp2 = 14; pose(sim, u, 'stomp', 'stomp'); return true; }
      break;
    case 'boss_hydra':
      if (u.burn <= 0) u.hp = Math.min(u.max, u.hp + u.max * 0.006 * dt);
      if (b.sp <= 0) { if (near(sim, u, 32, () => true).length) { b.sp = 7; b.a = 0; pose(sim, u, 'roar', 'spit'); return true; } b.sp = 1; }
      break;
    case 'boss_behemoth':
      if (b.sp <= 0) { b.sp = 12; u.rage = 5; sim.events.push({ k: 'pulse', what: 'roar', x: u.x, y: u.y, z: u.z, r: 18 }); }
      if (u.rage > 0) u.rage = Math.max(u.rage, 0.01);
      if (b.sp2 <= 0) { b.sp2 = 1.4; const m = sim.men.filter((q) => !q.dead && Math.hypot(q.x - u.x, q.z - u.z) < 30).slice(0, 3), t = near(sim, u, 28, tower)[0]; for (const q of m) sim.shoot('arrow', true, u.x, u.y + 9, u.z, q, null, 26, 'pierce'); if (!m.length && t) sim.shoot('arrow', true, u.x, u.y + 9, u.z, null, t, 40, 'pierce'); }
      break;
    case 'boss_lich':
      if (b.sp <= 0) { b.sp = 13; pose(sim, u, 'cast', 'raise'); return true; }
      if (b.sp2 <= 0) { b.sp2 = 8; for (const t of near(sim, u, 34, tower).sort((p, q) => TOWERS[q.kind as TowerKind].levels[q.level - 1].dmg - TOWERS[p.kind as TowerKind].levels[p.level - 1].dmg).slice(0, 2)) { t.stun = 5; sim.events.push({ k: 'pulse', what: 'raise', x: t.x, y: sim.land.y(t.x, t.z) + 6, z: t.z, r: 5 }); } }
      break;
  }
  return false;
}

/** Wyvern and dragon: they come over the walls, breathe, and sometimes land. */
function flyer(sim: Sim, u: Unit, dt: number, k: number): boolean {
  const b = u.boss!, d = u.def as FoeDef, big = u.kind === 'boss_dragon', f = u.hp / u.max, sp = d.speed * (0.4 + k * 0.6);
  const steer = (tx: number, tz: number, v: number, turnK = 1.4) => {
    const dx = tx - u.x, dz = tz - u.z, want = Math.atan2(dx, dz); let q = (want - u.yaw) % (Math.PI * 2); if (q > Math.PI) q -= Math.PI * 2; if (q < -Math.PI) q += Math.PI * 2;
    u.yaw += Math.max(-turnK * dt, Math.min(turnK * dt, q)); u.vx = Math.sin(u.yaw) * v; u.vz = Math.cos(u.yaw) * v; u.x += u.vx * dt; u.z += u.vz * dt; return Math.hypot(dx, dz);
  };
  const run = () => { // line across the castle
    const a = Math.atan2(u.x, u.z), t = near(sim, { ...u, x: 0, z: 0 } as Unit, 60, (s) => s.type !== 'build').sort(() => Math.random() - 0.5)[0]; b.tx = (t?.x ?? 0) * 0.7 - Math.sin(a) * 62; b.tz = (t?.z ?? 0) * 0.7 - Math.cos(a) * 62; b.phase = 'pass'; b.pt = 0;
  };
  if (b.phase === 'walk') { u.act = 'run'; u.fly += (15 - u.fly) * dt; if (steer(0, 0, sp) < 52) { b.phase = 'circle'; b.pt = 0; b.a = Math.atan2(u.x, u.z); } return true; }
  if (b.phase === 'circle') {
    u.act = 'run'; u.fly += ((big ? 17 : 14) - u.fly) * dt; b.a += dt * 0.42; steer(Math.sin(b.a) * 46, Math.cos(b.a) * 46, sp, 1.8);
    if (!big && b.sp <= 0) {
      b.sp = 3.6; const t = near(sim, u, 60, tower).sort(() => Math.random() - 0.5)[0] ?? near(sim, u, 60, (s) => s.type === 'wall')[0];
      if (t) { const y = sim.land.y(t.x, t.z); sim.events.push({ k: 'bolt', pts: [[u.x, u.y, u.z], [(u.x + t.x) / 2 + 2, (u.y + y + 9) / 2 + 3, (u.z + t.z) / 2], [t.x, y + 9, t.z]] }, { k: 'strike', x: t.x, y: y + 8, z: t.z }); sim.harm(t, 190, t.x, t.z); if (tower(t)) t.stun = 2.6; }
    }
    if (b.pt > (big ? 7 : 13)) { b.n++; if (b.n % 3 === 0) { const t = near(sim, u, 80, (s) => s.type === 'wall' || s.type === 'gate' || s.type === 'keep')[0] ?? sim.keep; b.tx = t.x * 1.12; b.tz = t.z * 1.12; b.phase = 'land'; b.pt = 0; } else run(); }
    return true;
  }
  if (b.phase === 'pass') {
    u.act = 'attack'; u.fly += ((big ? 11 : 9) - u.fly) * dt * 1.6; const left = steer(b.tx, b.tz, sp * 1.5, 1.1);
    const hx = u.x + Math.sin(u.yaw) * 7, hz = u.z + Math.cos(u.yaw) * 7, gx = hx + Math.sin(u.yaw) * 7, gz = hz + Math.cos(u.yaw) * 7;
    if (Math.hypot(u.x, u.z) < 58) {
      if (big) sim.events.push({ k: 'flame', x: hx, y: u.y + 3, z: hz, tx: gx, ty: sim.land.floor(gx, gz) + 1, tz: gz, w: 5 });
      if (b.sp2 <= 0) { b.sp2 = 0.34; const y = sim.land.floor(gx, gz); if (big) { sim.blast(gx, gz, 5, 62, 'fire', true); sim.zones.push({ kind: 'fire', x: gx, z: gz, r: 4, t: 5, dps: 20, foe: true }); for (const s of sim.structs.values()) if (!s.ruin && sim.gap(s, gx, gz) < 5) s.burn = Math.max(s.burn, 5); } else if (sim.structs.size) { sim.blast(gx, gz, 4, 46, 'magic', true); sim.events.push({ k: 'strike', x: gx, y, z: gz }); b.sp2 = 0.6; } }
    }
    if (left < 9 || b.pt > 15) { b.phase = 'circle'; b.pt = 0; b.a = Math.atan2(u.x, u.z); }
    return true;
  }
  if (b.phase === 'land') { u.act = 'run'; const r = steer(b.tx, b.tz, Math.max(3, Math.min(sp, Math.hypot(b.tx - u.x, b.tz - u.z) * 0.8)), 2.4); u.fly += (Math.min(u.fly, r * 0.35 + 0.4) - u.fly) * dt * 2.4; if (r < 5 || b.pt > 12) { u.fly = 0; b.phase = 'ground'; b.pt = 0; b.sp = 1.6; pose(sim, u, 'roar', 'ground'); sim.events.push({ k: 'pulse', what: 'stomp', x: u.x, y: u.y, z: u.z, r: 10 }, { k: 'pulse', what: 'roar', x: u.x, y: u.y, z: u.z, r: 30 }); sim.blast(u.x, u.z, 8, d.dmg * 0.4, 'heavy', true); } return true; }
  if (b.phase === 'ground') {
    u.vx = u.vz = 0; if (u.act === 'roar' && u.t < 2.6) return true;
    const t = near(sim, u, 16, () => true)[0]; if (t) { const q = Math.atan2(t.x - u.x, t.z - u.z); let e = (q - u.yaw) % (Math.PI * 2); if (e > Math.PI) e -= Math.PI * 2; if (e < -Math.PI) e += Math.PI * 2; u.yaw += Math.max(-dt * 1.6, Math.min(dt * 1.6, e)); }
    if (b.sp <= 0 && k > 0) { b.sp = 1.1; sim.setAct(u, 'cast'); u.t = 0; const x = u.x + Math.sin(u.yaw) * 9, z = u.z + Math.cos(u.yaw) * 9; sim.blast(x, z, 7, d.dmg * 0.75, big ? 'fire' : 'heavy', true); sim.events.push({ k: 'hit', what: 'smash', x, y: u.y, z, big: 5 }); if (big) for (const s of near(sim, u, 14, () => true)) s.burn = Math.max(s.burn, 4); }
    if (u.act === 'cast' && big) sim.events.push({ k: 'flame', x: u.x + Math.sin(u.yaw) * 6, y: u.y + 5, z: u.z + Math.cos(u.yaw) * 6, tx: u.x + Math.sin(u.yaw) * 15, ty: u.y + 1, tz: u.z + Math.cos(u.yaw) * 15, w: 5 });
    if (b.pt > (big ? 15 : 12) - (f < 0.4 ? 4 : 0)) { b.phase = 'circle'; b.pt = -3; b.a = Math.atan2(u.x, u.z); u.fly = 0.5; }
    return true;
  }
  b.phase = 'circle'; return true;
}
