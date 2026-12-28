import { BASE, CORE, FLOOR, HALL, TERRACE, TOWER, type CrownKind, type TurretKind, type WingKind } from './parts';
import type { Mason } from './mason';


function stairs(m: Mason, x: number, z: number, w: number, n: number, y: number, deep: number, dir = 0) { m.at(x, 0, z, dir, () => { for (let i = 0; i < n; i++) m.box(0, -deep, i * 0.36, w, deep + y - (i * y) / n, 0.37, 'trim', m.tr()); for (const s of [-1, 1]) { m.box(s * (w / 2 + 0.22), -deep, (n * 0.36) / 2 - 0.2, 0.44, deep + y * 0.55, n * 0.36 + 0.3, m.stone, m.st()); m.box(s * (w / 2 + 0.22), -deep, n * 0.36, 0.7, deep + 1.3, 0.7, m.stone, m.st()); m.brazier(s * (w / 2 + 0.22), 1.3, n * 0.36, 0.75); } }); }
function balustrade(m: Mason, x0: number, x1: number, y: number, z: number) { const n = Math.max(2, Math.round((x1 - x0) / 0.5)); for (let i = 0; i < n; i++) m.lathe(x0 + ((i + 0.5) / n) * (x1 - x0), z, [[0.09, y], [0.14, y + 0.2], [0.06, y + 0.45], [0.1, y + 0.7]], 6, 'marble', { smooth: true }); m.box((x0 + x1) / 2, y + 0.7, z, x1 - x0 + 0.2, 0.16, 0.34, 'marble'); m.box((x0 + x1) / 2, y - 0.1, z, x1 - x0 + 0.2, 0.14, 0.34, 'marble'); }

const quarter = (m: Mason, fn: (i: number) => void) => { for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * Math.PI) / 2, () => fn(i)); };
/** Pointed stone cap on a square post. */
const pinnacle = (m: Mason, x: number, y: number, z: number, w: number, h: number) => { m.box(x, y, z, w, h, w, 'trim', m.tr()); m.at(x, y + h, z, 0, () => m.hip(0, 0, 0, w, w, h * 1.3, { roof: 'trim', over: 0.08, tint: m.style.trimTint })); };
/** Posts, rails and slanted braces over a plastered wall that faces +z. */
function frame(m: Mason, x0: number, x1: number, y: number, h: number, z: number, n: number) {
  for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; m.beam(x, y, z, x, y + h, z, 0.28); }
  for (const q of [0.08, h * 0.42, h - 0.1]) m.beam(x0, y + q, z, x1, y + q, z, 0.24);
  for (const [i, d] of [[0, 1], [n - 1, -1]] as const) { const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n; m.beam(d > 0 ? a : b, y + 0.1, z, d > 0 ? b : a, y + h * 0.4, z, 0.16); }
}

/** The middle of the main building: a tower as many floors high as the keep has levels, on its terrace. The front faces +z. */
export function core(m: Mason, level: number, deep: number, covered: (x: number, z: number) => boolean = () => false) {
  const L = Math.max(1, Math.min(5, level)), B = BASE[L - 1], X = CORE / 2, top = L * FLOOR, S = m.stone, T = TERRACE;
  // the terrace that everything stands on
  m.box(0, -deep, 0, T * 2 + 0.3, deep + B, T * 2 + 0.3, L === 1 ? 'rubble' : S, { ...(L === 1 ? {} : m.st()), taper: [0.25, 0.25], top: L > 4 ? 'marble' : 'cobble' });
  if (L > 1) m.box(0, B - 0.2, 0, T * 2 + 0.3, 0.24, T * 2 + 0.3, 'trim', { ...m.tr(), top: L > 4 ? 'marble' : 'cobble' });
  const steps = !covered(0, T + 0.6);
  if (L > 3) quarter(m, (i) => { const c = Math.round(Math.cos((i * Math.PI) / 2)), s = Math.round(Math.sin((i * Math.PI) / 2)); for (let j = 0; j < 7; j++) { const x = (j - 3) * 2.66; if ((!i && steps && j === 3) || covered(x * c + T * s, T * c - x * s)) continue; balustrade(m, x - 1.33, x + 1.33, B, T - 0.25); } });
  if (steps) stairs(m, 0, T + 0.1, 4.2, 3 + L, B, deep);
  if (L === 1) {
    // rubble below, timber above, and jutting out a little
    m.box(0, B, 0, CORE, 1.5, CORE, 'rubble', { taper: [0.2, 0.2] }); m.box(0, B + 1.4, 0, CORE - 0.1, top - 1.4, CORE - 0.1, 'plaster');
    quarter(m, (i) => { frame(m, -X, X, B + 1.4, top - 1.4, X + 0.02, 5); m.beam(-X, B, X, -X, B + top, X, 0.42); if (i) m.windows(-X + 0.9, X - 0.9, B + 2.2, X - 0.04, 3, 0.85, 1.4, 'shutter'); else for (const s of [-1, 1]) m.window(s * 3.1, B + 2.2, X - 0.04, 0, 0.85, 1.4, 'shutter'); });
    m.door(0, B, X, 0, 1.9, 2.9); for (const s of [-1, 1]) { m.torch(s * 1.5, B + 1.9, X + 0.04, 0, 1.2); m.log(s * 1.75, B, X + 2.0, s * 1.75, B + 3.3, X + 2.0, 0.2); m.beam(s * 1.75, B + 3.3, X + 2.0, s * 1.75, B + 3.3, X, 0.22); }
    m.gable(0, B + 3.35, X + 1.0, 3.8, 2.2, 1.9, { timber: true, over: 0.45, ends: 'front' });
    m.barrel(-6.6, B, 6.9, 1); m.barrel(-7.5, B, 6.5, 0.85); m.crate(6.9, B, 6.8, 0.9, 0.4); m.logs(7, B, -6.6, 9, 2.8, 0.19); m.hay(-6.9, B, -6.7, 0.9);
    return;
  }
  const y0 = B, y1 = B + top;
  m.box(0, y0, 0, CORE + 1.2, 1.7, CORE + 1.2, S, { ...m.st(), taper: [0.6, 0.6], skip: 'bt' }); m.box(0, y0 + 1.6, 0, CORE, top - 1.6, CORE, S, { ...m.st(), skip: 'b', top: 'cobble' });
  for (let f = 1; f <= L; f++) m.box(0, y0 + f * FLOOR - 0.34, 0, CORE + 0.28, 0.32, CORE + 0.28, 'trim', { ...m.tr(), skip: '' });
  quarter(m, (i) => {
    for (let f = 0; f < L; f++) { const y = y0 + f * FLOOR + 1.0, high = f === L - 1; if (f || i) m.windows(-X + 1.1, X - 1.1, y, X, 3, high ? 1.15 : 0.95, high ? 2.4 : 2.1, 'gothic'); else for (const s of [-1, 1]) m.window(s * 2.9, y, X, 0, 0.95, 2.3, 'gothic'); }
    m.at(X, 0, X, Math.PI / 4, () => { m.lathe(0, 0, [[1.65, y0], [1.12, y0 + 2.2], [1.12, y1 + 0.4]], 14, S, m.st()); for (let f = 1; f <= L; f++) m.band(0, y0 + f * FLOOR - 0.34, 0, 1.12, 0.12, 0.32, 14); for (let f = 0; f < L; f++) m.window(0, y0 + f * FLOOR + 1.6, 1.12, 0, 0.24, 1.4, 'slit'); });
  });
  m.door(0, y0, X + 0.05, 0, 2.1, 3.2, 1); for (const s of [-1, 1]) m.torch(s * 1.75, y0 + 2.3, X + 0.1, 0, 1.3);
  if (L > 2) for (const s of [-1, 1]) m.banner(s * 1.45, y1 - FLOOR - 0.1, X + 0.18, 1.2, FLOOR * 0.92);
  // green in the corners of the terrace, hidden once towers stand there
  for (const a of [-1, 1]) for (const b of [-1, 1]) { m.bush(a * 7.2, B + 0.6, b * 7.2, 1.0, 13); m.bush(a * 8.1, B + 0.45, b * 6.2, 0.7, 9); if (L > 2) { m.box(a * 6.3, B, b * 8.1, 0.95, 0.55, 0.95, 'marble'); m.bush(a * 6.3, B + 1.0, b * 8.1, 0.62, 10); } }
  if (L > 1) m.ivy(-2.6, y0, -X - 0.05, Math.PI, 2.6, Math.min(top, 9) * 0.8, 60);
}

/** What sits on top of the core. Stands on y = 0. */
export function crown(m: Mason, kind: CrownKind, level: number) {
  const X = CORE / 2, S = m.stone, tip = (h: number, r = 1.12) => { for (const a of [-1, 1]) for (const b of [-1, 1]) { const x = a * X, z = b * X; m.drum(x, 0, z, r, r, 2.6, 14, S, m.st()); m.band(x, 2.4, z, r, 0.16, 0.36, 14); m.window(x + a * r * 0.7, 0.7, z + b * r * 0.7, Math.atan2(a, b), 0.45, 1.2, 'arch'); m.spire(x, 2.75, z, r, h, { over: 0.36, sides: 14, flag: a !== b }); } };
  if (level === 1) {
    if (kind === 'battle') { m.box(0, 0, 0, CORE + 0.5, 0.3, CORE + 0.5, 'timber', { skip: '' }); quarter(m, () => { for (let i = 0; i < 9; i++) m.log(-X + 0.25 + i * 1.06, 0.2, X, -X + 0.25 + i * 1.06, 1.5 + (i % 2) * 0.35, X, 0.2, true); m.beam(-X, 0.9, X - 0.2, X, 0.9, X - 0.2, 0.18); }); m.box(0, 0.3, 0, 4.4, 2.2, 4.4, 'plaster'); quarter(m, () => frame(m, -2.2, 2.2, 0.3, 2.2, 2.22, 3)); m.hip(0, 2.5, 0, 4.4, 4.4, 3.8, { over: 0.6 }); m.flag(0, 6.2, 0, 3); return; }
    m.gable(0, 0, 0, CORE, CORE, 6.0, { timber: true, over: 0.95, sag: 0.3 });
    for (const q of [-1, 1]) { const z = q * (X + 0.85); for (const s of [-1, 1]) m.beam(s * (X + 1.05), -0.95, z, -s * 0.85, 7.0, z, 0.28); m.window(0, 1.5, q * X, q > 0 ? 0 : Math.PI, 1.3, 1.9, 'gothic'); }
    for (const s of [-1, 1]) m.at(s * 2.7, 1.9, 0, (s * Math.PI) / 2, () => m.dormer(1.2, 1.3, 2.0));
    m.chimney(2.5, 2.4, -2.4, 4.6, 1.0); m.banner(0, 1.3, X + 0.2, 1.4, 3.0); return;
  }
  quarter(m, () => m.parapet(-X, 0, X, 0, X + 0.45, { corbel: true }));
  if (kind === 'roof') { tip(4.6); m.box(0, 0, 0, CORE - 1.9, 1.5, CORE - 1.9, S, m.st()); m.hip(0, 1.5, 0, CORE - 1.9, CORE - 1.9, 6.6, { over: 0.4, ridge: 2.2 }); quarter(m, () => m.at(0, 2.35, 2.35, 0, () => m.dormer(1.3, 1.5, 1.5))); for (const s of [-1, 1]) m.finial(s * 1.1, 8.0, 0, 0.9); m.chimney(2.2, 2.6, 1.2, 5.6, 0.9); m.chimney(-2.2, 2.6, -1.2, 5.2, 0.9); }
  else if (kind === 'battle') {
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const x = a * X, z = b * X; m.drum(x, 0, z, 1.35, 1.35, 3.0, 16, S, m.st()); m.crown(x, 3.0, z, 1.35, { h: 0.75 }); m.window(x + a * 0.95, 0.9, z + b * 0.95, Math.atan2(a, b), 0.24, 1.3, 'slit'); }
    m.box(0, 0, 0, 5.0, 3.6, 5.0, S, { ...m.st(), top: 'cobble' }); quarter(m, () => { m.parapet(-2.5, 3.6, 2.5, 3.6, 2.8, { corbel: true }); m.windows(-1.9, 1.9, 0.9, 2.5, 2, 0.8, 1.9, 'arch'); }); m.brazier(0, 3.7, 0, 1.5); m.flag(1.6, 3.6, -1.6, 7, 3.2); m.flag(X, 3.2, X, 3.4); m.flag(-X, 3.2, X, 3.4);
  } else if (kind === 'spire') {
    tip(6.2); const r = 3.0, h = 6.2 + level * 0.4, P = 10.5 + level * 0.9;
    m.lathe(0, 0, [[r + 0.5, 0], [r + 0.35, 1.2], [r, 1.7], [r - 0.15, h]], 8, S, { ...m.st(), flat: true, turn: Math.PI / 8 });
    for (const y of [1.5, h * 0.55, h - 0.5]) m.lathe(0, 0, [[r - 0.05, y], [r + 0.3, y + 0.18], [r + 0.3, y + 0.44], [r - 0.1, y + 0.6]], 8, 'trim', { ...m.tr(), flat: true, turn: Math.PI / 8 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; m.at(Math.sin(a) * r * 0.915, 0, Math.cos(a) * r * 0.915, a, () => { m.window(0, h * 0.55 + 0.8, -0.05, 0, 1.0, h * 0.36, 'gothic'); if (i % 2 === 0) m.window(0, 2.3, 0, 0, 0.95, h * 0.26, 'gothic'); }); if (i % 2) { const q = r + 1.0; m.buttress(Math.sin(a) * r * 0.9, 0, Math.cos(a) * r * 0.9, a, 0.6, h * 0.62, 1.3); pinnacle(m, Math.sin(a) * q, h * 0.42, Math.cos(a) * q, 0.55, 1.5); } }
    m.crown(0, h, 0, r - 0.15, { machic: true, h: 0.7 }); m.spire(0, h + 0.2, 0, r - 0.45, P, { sides: 8, over: 0.55, dormers: 4 }); m.flag(0, h + P, 0, 3.2, 2.6);
  } else {
    // drum and dome, with four little ones round it
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const x = a * X, z = b * X; m.drum(x, 0, z, 1.2, 1.2, 2.4, 14, S, m.st()); m.band(x, 2.3, z, 1.2, 0.16, 0.34, 14); m.dome(x, 2.6, z, 1.25, 1.6, 'gilt', {}, 14); m.finial(x, 4.1, z, 0.9); m.window(x + a * 0.85, 0.6, z + b * 0.85, Math.atan2(a, b), 0.5, 1.3, 'arch'); }
    const r = 3.55, h = 5.2; m.drum(0, 0, 0, r + 0.3, r + 0.3, 1.0, 32, 'trim', m.tr()); m.drum(0, 1.0, 0, r, r, h - 1, 32, 'marble', {}); m.band(0, h - 0.4, 0, r, 0.4, 0.55, 32);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, b = a + 0.2618; m.window(Math.sin(a) * r, 1.6, Math.cos(a) * r, a, 0.95, 2.7, 'arch'); m.lathe(Math.sin(b) * (r + 0.28), Math.cos(b) * (r + 0.28), [[0.24, 1.0], [0.19, 1.3], [0.17, h - 0.8], [0.27, h - 0.4]], 8, 'marble', { smooth: true }); }
    m.dome(0, h + 0.1, 0, r + 0.15, 4.4, 'gilt', {}, 32); m.drum(0, h + 4.2, 0, 0.95, 0.95, 1.7, 12, 'marble', {}); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; m.window(Math.sin(a) * 0.95, h + 4.5, Math.cos(a) * 0.95, a, 0.4, 1.1, 'arch'); } m.dome(0, h + 5.9, 0, 1.05, 1.2, 'gilt', {}, 16); m.finial(0, h + 7.0, 0, 1.6);
  }
}

/** A hall built against one side of the core. Outside is +z; its back stands against the core. */
export function wing(m: Mason, kind: WingKind, floors: number, base: number, front: boolean, d: number = HALL.d) {
  const X = HALL.w / 2, Z = d / 2, ns = Math.max(2, Math.round(d / 2.4)), h = floors * HALL.floor, y = base, D = d, S = m.stone, eave = y + h, back = 0;
  const body = (s = S, o = m.st()) => { m.box(0, y, 0, HALL.w, h, D, s, { ...o, skip: 'b', top: 'cobble' }); m.box(0, y, 0, HALL.w + 0.36, 0.75, d + 0.36, 'trim', { ...m.tr(), skip: 'b' }); for (let f = 1; f <= floors; f++) m.box(0, y + f * HALL.floor - 0.32, 0, HALL.w + 0.26, 0.3, d + 0.26, 'trim', { ...m.tr(), skip: '' }); };
  const sides = (fn: (s: number) => void) => { for (const s of [1, -1]) m.at(0, 0, 0, (s * Math.PI) / 2, () => fn(s)); };
  const door = (w = 2.0, hh = 3.0) => { if (!front) return; m.door(0, y, Z + 0.06, 0, w, hh, 0); for (const s of [-1, 1]) m.torch(s * (w / 2 + 0.75), y + 2.1, Z + 0.1, 0, 1.25); };
  const saddle = (rh: number, o: Parameters<Mason['gable']>[6] = {}) => m.gable(0, eave, back / 2, HALL.w, d - back, rh, { end: S, endTint: m.style.stoneTint, over: 0.4, ...o });
  if (kind === 'great') {
    body(); saddle(6.2); door(2.2, 3.1);
    for (let f = 0; f < floors; f++) { const yy = y + f * HALL.floor; if (f || !front) m.windows(-X + 0.9, X - 0.9, yy + 0.95, Z, 3, 1.35, HALL.floor - 1.5, 'gothic'); else for (const s of [-1, 1]) m.window(s * 3.05, yy + 0.95, Z, 0, 1.0, HALL.floor - 1.6, 'gothic'); sides(() => m.windows(-Z + 0.3, Z - 0.3, yy + 1.0, X, ns, 1.0, HALL.floor - 1.7, 'gothic')); }
    m.window(0, eave + 0.7, Z, 0, 1.5, 2.9, 'gothic'); for (const s of [-1, 1]) { m.window(s * 1.6, eave + 0.7, Z, 0, 0.7, 1.7, 'gothic'); m.buttress(s * (X - 0.35), y, Z, 0, 0.75, h * 0.94, 0.62); pinnacle(m, s * X, eave - 0.1, Z - 0.05, 0.8, 1.5); m.at(s * X * 0.64, eave + 2.0, 0.3, (s * Math.PI) / 2, () => m.dormer(1.05, 1.15, 1.9)); }
    m.finial(0, eave + 6.3, Z + 0.15, 1.0); if (floors > 1) for (const s of [-1, 1]) m.banner(s * 1.5, y + h - 0.3, Z + 0.16, 0.95, 3.6);
  } else if (kind === 'chapel') {
    body(); saddle(7.4); door(1.9, 3.2);
    m.window(0, eave + 0.55, Z + 0.02, 0, 3.4, 0, 'rose'); m.window(0, eave + 4.5, Z, 0, 0.55, 1.3, 'gothic');
    if (floors > 1) m.windows(-2.1, 2.1, y + HALL.floor + 0.3, Z, 3, 1.0, h - HALL.floor - 0.9, 'gothic'); if (!front) m.windows(-2.1, 2.1, y + 1.0, Z, 3, 0.95, 2.6, 'gothic');
    for (const s of [-1, 1]) { m.window(s * 3.05, y + 1.1, Z, 0, 0.9, h - 1.9, 'gothic'); for (const x of [X - 0.3, 2.2]) m.buttress(s * x, y, Z, 0, 0.55, h * (x > 3 ? 1 : 0.8), 0.75); pinnacle(m, s * X, eave - 0.1, Z, 0.85, 2.4); }
    sides(() => { m.windows(-Z + 0.4, Z - 0.4, y + 1.2, X, ns, 1.05, h - 2.0, 'gothic'); for (const x of [-Z + 0.1, 0, Z - 0.3]) m.buttress(x, y, X, 0, 0.5, h * 0.92, 0.7); });
    m.box(0, eave + 6.0, -0.4, 1.3, 2.2, 1.3, 'trim', m.tr()); m.at(0, 0, -0.4, 0, () => { quarter(m, () => m.window(0, eave + 6.7, 0.65, 0, 0.5, 1.3, 'gothic')); m.spire(0, eave + 8.2, 0, 0.72, 6.0, { sides: 8, over: 0.25 }); }); m.finial(0, eave + 7.5, Z + 0.15, 1.2);
  } else if (kind === 'guard') {
    // thick, blind and toothed
    m.box(0, y, 0, HALL.w + 0.4, 2.0, d + 0.4, S, { ...m.st(), taper: [0.25, 0.25], skip: 'bt' }); body(); door(2.4, 3.0);
    for (let f = 0; f < floors; f++) { const yy = y + f * HALL.floor + 1.1; for (const x of [-3.2, -1.7, 1.7, 3.2]) if (f || !front || Math.abs(x) > 2) m.window(x, yy, Z, 0, 0.26, 1.7, 'slit'); if (f || !front) m.window(0, yy, Z, 0, 0.9, 1.7, 'arch'); sides(() => m.windows(-Z + 0.5, Z - 0.5, yy, X, ns, 0.26, 1.7, 'slit')); }
    m.parapet(-X, eave, X, eave, Z + 0.4, { corbel: true }); sides(() => m.parapet(-Z, eave, Z, eave, X + 0.4, { corbel: true }));
    for (const s of [-1, 1]) { m.lathe(s * X, Z, [[0.15, eave - 2.6], [1.0, eave - 1.0], [1.05, eave + 1.9]], 14, S, m.st()); m.crown(s * X, eave + 1.9, Z, 1.05, { h: 0.65 }); m.window(s * (X + 0.74), eave + 0.2, Z + 0.74, (s * Math.PI) / 4, 0.24, 1.1, 'slit'); m.banner(s * 2.45, eave - 0.5, Z + 0.16, 1.25, Math.min(4.4, h - 0.8)); m.brazier(s * 2.4, eave + 0.05, 0.6, 1.1); }
    // shields over the door
    for (const x of [-1.05, 0, 1.05]) m.at(x, eave - 1.35 - (floors > 1 ? 0 : 0), Z + 0.1, 0, () => m.tilt('x', Math.PI / 2, () => m.lathe(0, 0, [[0.42, 0], [0.42, 0.08], [0.1, 0.2], [0, 0.22]], 14, 'iron')));
    m.flag(0, eave, -1.2, 5.4, 2.6);
  } else if (kind === 'store') {
    const low = Math.min(h - HALL.floor * 0.55, HALL.floor * Math.max(1, floors - 1)) , hh = h - low;
    m.box(0, y, 0, HALL.w, low, D, S, { ...m.st(), skip: 'b' }); m.box(0, y, 0, HALL.w + 0.3, 0.7, d + 0.3, 'rubble', { skip: 'b' }); m.box(0, y + low, 0, HALL.w + 0.5, hh, d + 0.5, 'plaster');
    for (const x of [-3.9, -1.3, 1.3, 3.9]) m.beam(x, y + low - 0.7, Z, x, y + low, Z + 0.3, 0.24);
    frame(m, -X - 0.25, X + 0.25, y + low, hh, Z + 0.27, 5); sides(() => frame(m, -Z - 0.2, Z + 0.25, y + low, hh, X + 0.27, 3)); saddle(5.4, { timber: true, over: 0.8, sag: 0.25 });
    if (hh > 2) for (const s of [-1, 1]) m.window(s * 2.65, y + low + hh * 0.38, Z + 0.25, 0, 0.85, Math.min(1.5, hh * 0.45), 'shutter');
    for (let f = 0; f * HALL.floor + 2.6 < low; f++) for (const s of [-1, 1]) m.window(s * 2.8, y + f * HALL.floor + 1.0, Z, 0, 0.9, 1.6, 'arch'); if (front) door(2.4, Math.min(3.0, low - 0.2)); else m.door(0, y, Z + 0.03, 0, 2.4, Math.min(2.7, low - 0.2));
    // the hoist, with a load on it
    m.door(0, eave + 0.3, Z + 0.1, 0, 1.3, 1.9); m.beam(0, eave + 3.1, Z - 0.6, 0, eave + 3.1, Z + 2.2, 0.26); m.beam(0, eave + 3.1, Z + 2.0, 0, y + low + 0.6, Z + 2.0, 0.06); m.crate(0, y + low - 0.3, Z + 2.0, 0.9, 0.5);
    if (!front) { m.barrel(-3.4, y, Z + 0.75, 1.05); m.barrel(-2.6, y, Z + 0.95, 0.9); m.crate(2.9, y, Z + 0.75, 0.9, 0.3); m.crate(3.8, y, Z + 0.65, 0.7, 0.1); m.barrel(3.0, y + 0.9, Z + 0.7, 0.7); }
  } else if (kind === 'treasury') {
    body(); door(1.9, 3.0);
    for (let f = 0; f < floors; f++) { const yy = y + f * HALL.floor; for (const x of [-3.1, -1.05, 1.05, 3.1]) if (f || !front || Math.abs(x) > 2) m.window(x, yy + 1.0, Z, 0, 1.05, HALL.floor - 1.7, 'arch'); sides(() => m.windows(-Z + 0.4, Z - 0.4, yy + 1.0, X, ns, 1.0, HALL.floor - 1.7, 'arch')); for (const x of [-X + 0.15, -2.08, 2.08, X - 0.15]) m.box(x, yy + 0.6, Z + 0.1, 0.42, HALL.floor - 0.9, 0.36, 'marble'); }
    m.box(0, eave - 0.3, 0, HALL.w + 0.7, 0.5, d + 0.7, 'gilt', { skip: '' }); balustrade(m, -X, X, eave + 0.2, Z + 0.1); sides(() => balustrade(m, -Z, Z, eave + 0.2, X + 0.1));
    const r = 2.05; m.lathe(0, -0.1, [[r + 0.25, eave], [r + 0.1, eave + 0.7], [r, eave + 0.8], [r, eave + 2.9]], 8, 'marble', { flat: true, turn: Math.PI / 8 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; m.window(Math.sin(a) * r * 0.925, eave + 1.0, -0.1 + Math.cos(a) * r * 0.925, a, 0.75, 1.6, 'arch'); }
    m.band(0, eave + 2.8, -0.1, r, 0.25, 0.4, 24, 'gilt'); m.dome(0, eave + 3.15, -0.1, r + 0.12, 2.5, 'gilt', {}, 24); m.finial(0, eave + 5.6, -0.1, 1.4); for (const s of [-1, 1]) { m.drum(s * (X - 0.5), eave + 0.2, Z - 0.5, 0.55, 0.55, 1.7, 10, 'marble', {}); m.dome(s * (X - 0.5), eave + 1.9, Z - 0.5, 0.68, 0.85, 'gilt', {}, 12); m.finial(s * (X - 0.5), eave + 2.7, Z - 0.5, 0.7); }
  } else if (kind === 'library') {
    body(); door(2.0, 3.1);
    // great arched panes, and a glass lantern where they read the stars
    for (let f = 0; f < floors; f++) { const yy = y + f * HALL.floor; if (f || !front) m.windows(-X + 0.7, X - 0.7, yy + 0.85, Z, 3, 2.0, HALL.floor - 1.35, 'arch'); else for (const s of [-1, 1]) m.window(s * 3.0, yy + 0.85, Z, 0, 1.4, HALL.floor - 1.4, 'arch'); sides(() => m.windows(-Z + 0.3, Z - 0.3, yy + 0.85, X, ns, 1.5, HALL.floor - 1.4, 'arch')); for (const x of [-X + 0.1, -1.38, 1.38, X - 0.1]) m.lathe(x, Z + 0.16, [[0.3, yy + 0.7], [0.2, yy + 1.0], [0.18, yy + HALL.floor - 0.9], [0.32, yy + HALL.floor - 0.4]], 10, 'marble', { smooth: true }); }
    m.hip(0, eave, back / 2, HALL.w, d - back, 3.6, { over: 0.5, ridge: 4.4 }); for (const s of [-1, 1]) m.at(s * 2.5, eave + 0.8, Z - 0.9, 0, () => m.dormer(1.2, 1.3, 1.6));
    const r = 1.55, t = eave + 2.6; m.lathe(0, 0.1, [[r + 0.25, t - 0.8], [r + 0.2, t + 0.4], [r, t + 0.5], [r, t + 3.0]], 8, 'trim', { ...m.tr(), flat: true, turn: Math.PI / 8 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; m.window(Math.sin(a) * r * 0.925, t + 0.7, 0.1 + Math.cos(a) * r * 0.925, a, 0.85, 2.0, 'arch'); }
    m.spire(0, t + 3.0, 0.1, r, 3.4, { sides: 8, over: 0.35 }); m.crystal(0, t + 6.1, 0.1, 0.34, 1.3, '#8fd0ff', 2.4);
  } else {
    // royal rooms: arcade, balcony, bay windows, two little towers
    const M = 'marble' as const; body();
    for (let i = 0; i < 6; i++) { const x = -3.5 + i * 1.4; m.lathe(x, Z + 0.75, [[0.28, y], [0.2, y + 0.3], [0.17, y + 2.2], [0.3, y + 2.6]], 10, M, { smooth: true }); } m.box(0, y + 2.6, Z + 0.5, 7.6, 0.55, 1.1, M, { skip: '' }); balustrade(m, -3.6, 3.6, y + 3.15, Z + 0.9);
    door(1.9, 2.5); for (const s of [-1, 1]) m.window(s * 2.4, y + 0.7, Z, 0, 1.0, 1.7, 'arch');
    for (let f = 0; f < floors; f++) { const yy = y + f * HALL.floor; if (f) { m.lathe(0, Z, [[0.2, yy - 0.7], [1.45, yy + 0.4], [1.45, yy + HALL.floor - 0.3]], 8, M, { flat: true, turn: Math.PI / 8 }); for (const a of [-0.785, 0, 0.785]) m.window(Math.sin(a) * 1.34, yy + 0.9, Z + Math.cos(a) * 1.34, a, 0.75, 2.2, 'gothic'); for (const s of [-1, 1]) m.window(s * 2.7, yy + 0.9, Z, 0, 1.15, 2.4, 'gothic'); } else m.windows(-2.3, 2.3, yy + 3.15, Z, 3, 0.6, 0.62, 'arch'); sides(() => m.windows(-Z + 0.4, Z - 0.4, yy + 1.0, X, ns, 1.0, 2.4, 'gothic')); }
    m.hip(0, eave, back / 2, HALL.w - 0.2, d - back, 5.6, { over: 0.45, ridge: 3.4 }); m.at(0, eave + 0.9, Z - 1.0, 0, () => m.dormer(1.7, 1.9, 2.0)); if (floors > 1) m.spire(0, eave - 0.3, Z, 1.4, 3.2, { sides: 8, over: 0.2 });
    for (const s of [-1, 1]) { m.lathe(s * X, Z - 0.1, [[1.1, y], [0.95, y + 1.0], [0.95, eave + 2.6]], 14, S, m.st()); for (let f = 1; f <= floors; f++) m.band(s * X, y + f * HALL.floor - 0.32, Z - 0.1, 0.95, 0.12, 0.3, 14); m.band(s * X, eave + 2.4, Z - 0.1, 0.95, 0.18, 0.36, 14, 'gilt'); for (let f = 0; f <= floors; f++) m.window(s * (X + 0.4), y + f * HALL.floor + (f < floors ? 1.3 : 0.4), Z + 0.76, s * 0.45, 0.45, 1.6, 'gothic'); m.spire(s * X, eave + 2.7, Z - 0.1, 0.95, 4.8, { over: 0.36, sides: 14, flag: s > 0 }); m.chimney(s * 2.6, eave + 2, -1, 3.6, 0.8); }
  }
  // the back is a wall like any other: the hall may be turned any way
  m.at(0, 0, 0, Math.PI, () => {
    const low = kind === 'store' ? Math.min(h - HALL.floor * 0.55, HALL.floor * Math.max(1, floors - 1)) : h;
    for (let f = 0; f < floors; f++) { if (kind === 'store' && f * HALL.floor + 2.6 > low) continue; const [ww, tt, k] = look(kind, 2.5); m.windows(-X + 0.7, X - 0.7, y + f * HALL.floor + 1.0, Z, 3, ww, tt, k); }
    if (kind === 'store') { frame(m, -X - 0.25, X + 0.25, y + low, h - low, Z + 0.27, 5); for (const s of [-1, 0, 1]) m.window(s * 2.65, y + low + (h - low) * 0.38, Z + 0.25, 0, 0.85, Math.min(1.5, (h - low) * 0.45), 'shutter'); }
    else for (const s of [-1, 1]) m.buttress(s * (X - 0.35), y, Z, 0, 0.6, h * 0.9, 0.5);
    if (kind === 'great' || kind === 'chapel' || kind === 'store') m.window(0, eave + 0.8, Z, 0, 1.0, 1.9, kind === 'store' ? 'shutter' : 'gothic'); if (kind === 'guard') m.parapet(-X, eave, X, eave, Z + 0.4, { corbel: true }); if (kind === 'treasury') balustrade(m, -X, X, eave + 0.2, Z + 0.1);
  });
}

/** Width, height and shape of the windows of a hall, for a bay of this width. */
function look(kind: WingKind, bay: number): [number, number, 'arch' | 'gothic' | 'slit' | 'shutter'] {
  const F = HALL.floor; return kind === 'guard' ? [0.26, 1.7, 'slit'] : kind === 'treasury' ? [Math.min(1.0, bay * 0.55), F - 1.8, 'arch'] : kind === 'library' ? [Math.min(1.5, bay * 0.78), F - 1.5, 'arch'] : kind === 'store' ? [0.85, 1.4, 'arch'] : [Math.min(1.05, bay * 0.56), F - (kind === 'chapel' ? 1.35 : 1.65), 'gothic'];
}
/** The ground a part stands on: a footing down to the earth, and steps when its door opens beyond the terrace. */
export function footing(m: Mason, level: number, deep: number, base: number, w: number, d: number, round: boolean, steps: boolean) {
  const S = level === 1 ? 'rubble' : m.stone, o = level === 1 ? {} : m.st(), top = level > 4 ? 'marble' : 'cobble';
  if (round) { m.lathe(0, 0, [[w / 2 + 1.05, -deep], [w / 2 + 0.85, base + 0.03], [0, base + 0.03]], 16, S, { ...o, flat: true }); m.lathe(0, 0, [[w / 2 + 0.8, base - 0.2], [w / 2 + 1.0, base - 0.14], [w / 2 + 1.0, base + 0.03], [w / 2 - 0.3, base + 0.06]], 16, 'trim', { ...m.tr(), flat: true }); return; }
  m.box(0, -deep, 0, w + 1.8, deep + base + 0.03, d + 1.8, S, { ...o, taper: [0.2, 0.2], top }); if (level > 1) m.box(0, base - 0.2, 0, w + 1.75, 0.25, d + 1.75, 'trim', { ...m.tr(), top }); if (steps) stairs(m, 0, d / 2 + 0.85, 3.4, 3 + level, base, deep);
}
/** What makes a hall wider than its middle: the same style, stretched by `e` at both ends, under a lower roof that runs along the side. */
export function flanks(m: Mason, kind: WingKind, floors: number, base: number, e: number, d: number = HALL.d) {
  const X = HALL.w / 2, D = d - 0.6, Z = D / 2, F = HALL.floor, h = floors * F - 0.22, S = m.stone, wood = kind === 'store', flat = kind === 'guard' || kind === 'treasury', n = Math.max(1, Math.round(e / 1.9)), low = wood ? Math.min(h - F * 0.55, F * Math.max(1, floors - 1)) : h;
  const win = (_f: number, w: number) => look(kind, w);
  for (const s of [-1, 1]) m.at(s * (X + e / 2), base, -0.1, 0, () => {
    m.box(-s * 0.15, 0, 0, e + 0.3, low, D, S, { ...m.st(), skip: 'b', top: 'cobble' }); m.box(0, 0, 0, e + 0.32, 0.7, D + 0.32, 'trim', { ...m.tr(), skip: 'b' }); if (wood) m.box(0, low, 0, e + 0.4, h - low, D + 0.5, 'plaster');
    for (let f = 1; f <= floors; f++) if (!wood || f * F < low) m.box(0, f * F - 0.52, 0, e + 0.22, 0.28, D + 0.22, 'trim', { ...m.tr(), skip: '' });
    // front and back
    for (const q of [0, Math.PI]) m.at(0, 0, 0, q, () => { for (let f = 0; f < floors; f++) { if (wood && f * F + 2.6 > low) continue; const [w, t, k] = win(f, e / n); m.windows(-e / 2 + 0.15, e / 2 - 0.15, f * F + 1.0, Z, n, w, t, k); } if (wood) { frame(m, -e / 2 - 0.15, e / 2 + 0.15, low, h - low, Z + 0.27, n + 1); m.windows(-e / 2 + 0.3, e / 2 - 0.3, low + 0.6, Z + 0.23, n, 0.7, Math.min(1.3, (h - low) * 0.5), 'shutter'); } });
    // the free end
    m.at(0, 0, 0, (s * Math.PI) / 2, () => { const E = e / 2; for (let f = 0; f < floors; f++) { if (wood && f * F + 2.6 > low) continue; const [w, t, k] = win(f, 2.1); m.windows(-Z + 0.4, Z - 0.4, f * F + 1.0, E, Math.max(1, Math.round((d - 0.6) / 2.2) - (kind === 'chapel' ? 1 : 0)), w, t, k); } if (wood) frame(m, -Z - 0.2, Z + 0.2, low, h - low, E + 0.22, 3); else for (const a of [-1, 1]) { m.buttress(a * (Z - 0.3), 0, E, 0, 0.55, h * 0.9, 0.5); if (!flat) pinnacle(m, a * (Z - 0.1), h - 0.1, E - 0.1, 0.62, 1.2); } });
    if (flat) {
      const E = e / 2; if (kind === 'guard') { for (const q of [0, Math.PI]) m.at(0, 0, 0, q, () => m.parapet(-E, h, E, h, Z + 0.3, { corbel: true })); m.at(0, 0, 0, (s * Math.PI) / 2, () => m.parapet(-Z, h, Z, h, E + 0.3, { corbel: true })); m.banner(0, h - 0.4, Z + 0.14, 1.0, Math.min(3.6, h - 0.8)); }
      else { m.box(0, h - 0.25, 0, e + 0.5, 0.42, D + 0.5, 'gilt', { skip: '' }); for (const q of [0, Math.PI]) m.at(0, 0, 0, q, () => balustrade(m, -E, E, h + 0.2, Z + 0.05)); m.at(0, 0, 0, (s * Math.PI) / 2, () => balustrade(m, -Z, Z, h + 0.2, E + 0.05)); if (e > 3) for (const x of e > 6 ? [-e / 4, e / 4] : [0]) { m.drum(x, h, 0, 1.05, 1.05, 1.3, 14, 'marble', {}); m.dome(x, h + 1.3, 0, 1.2, 1.35, 'gilt', {}, 16); m.finial(x, h + 2.6, 0, 0.9); } }
    } else m.at(-s * 0.7, h, 0, (s * Math.PI) / 2, () => { const rh = (kind === 'chapel' ? 4.2 : 3.4) * Math.min(1.35, d / HALL.d); m.gable(0, 0, 0, D + (wood ? 0.5 : 0), e + 1.4, rh, wood ? { timber: true, over: 0.6, ends: 'front', sag: 0.15 } : { end: S, endTint: m.style.stoneTint, over: 0.35, ends: 'front' }); m.window(0, 0.7, e / 2 + 0.7, 0, 0.75, 1.5, kind === 'store' ? 'shutter' : 'gothic'); if (!wood) m.finial(0, rh + 0.1, e / 2 + 0.85, 0.7); if (e > 3 && kind !== 'chapel') for (let i = 0; i < Math.floor(e / 3); i++) for (const a of [1, -1]) m.at(a * Z * 0.62, rh * 0.36 - 0.1, 0.5 + (i - (Math.floor(e / 3) - 1) / 2) * 2.8, (a * Math.PI) / 2, () => m.dormer(0.9, 1.0, 1.2)); });
  });
}

/** A tower at a corner of the main building. The free corner looks to (+x, +z). */
export function corner(m: Mason, kind: TurretKind, floors: number, base: number, R: number = TOWER.r) {
  const h = floors * TOWER.floor + TOWER.foot, S = m.stone, out = Math.PI / 4, n = floors, N = Math.max(4, Math.round(R * 1.25) * 2), rows = (r: number, w: number, k: 'gothic' | 'arch', q = 1.9) => { for (let f = 0; f < n; f++) for (let i = 0; i < N; i++) { if (f === 0 && i % 2) continue; const a = out + (i / N) * 6.283; m.window(Math.sin(a) * r, 2.7 + f * TOWER.floor, Math.cos(a) * r, a, w, q, k); } }, bands = (r: number, sides: number, s: 'trim' | 'gilt' = 'trim') => { for (let f = 1; f <= n; f++) m.band(0, 1.7 + f * TOWER.floor, 0, r, 0.14, 0.32, sides, s); };
  m.at(0, base, 0, 0, () => {
    if (kind === 'round') {
      m.lathe(0, 0, [[R + 0.5, 0], [R, 2.0], [R, h]], 26, S, m.st()); bands(R, 26); rows(R, 0.7, 'arch'); m.crown(0, h, 0, R, { machic: true, h: 0.85 });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; m.beam(Math.sin(a) * (R - 0.7), h, Math.cos(a) * (R - 0.7), Math.sin(a) * (R - 0.7), h + 2.0, Math.cos(a) * (R - 0.7), 0.2); } m.spire(0, h + 1.9, 0, R - 0.45, (5.6 + n * 0.5) * (0.4 + R / 4), { flag: true, over: 0.7, dormers: 3 }); m.brazier(0, h + 0.05, 0, 0.9); m.at(0, 0, 0, out, () => m.banner(0, h - 1.6, R + 0.04, 1.4, 4.4));
    } else if (kind === 'square') {
      const X = R - 0.15; m.box(0, 0, 0, X * 2 + 1.1, 2.4, X * 2 + 1.1, S, { ...m.st(), taper: [0.55, 0.55], skip: 'bt' }); m.box(0, 2.3, 0, X * 2, h - 2.3, X * 2, S, { ...m.st(), skip: 'b', top: 'cobble' }); for (let f = 1; f <= n; f++) m.box(0, 1.7 + f * TOWER.floor, 0, X * 2 + 0.26, 0.32, X * 2 + 0.26, 'trim', { ...m.tr(), skip: '' });
      quarter(m, () => { m.parapet(-X, h, X, h, X + 0.4, { corbel: true }); for (let f = 0; f < n; f++) { if (f === n - 1) m.windows(-X + 0.75, X - 0.75, 2.7 + f * TOWER.floor, X, Math.max(2, Math.round(X)), 0.85, 2.0, 'arch'); else m.window(0, 2.7 + f * TOWER.floor, X, 0, 0.26, 1.7, 'slit'); } for (const s of [-1, 1]) m.box(s * (X - 0.3), 2.2, X + 0.08, 0.8, h - 2.6, 0.34, 'trim', m.tr()); });
      m.lathe(X, X, [[0.12, h - 2.4], [0.95, h - 0.8], [0.95, h + 2.7]], 14, S, m.st()); m.crown(X, h + 2.7, X, 0.95, { h: 0.6 }); m.window(X + 0.67, h + 0.6, X + 0.67, out, 0.24, 1.2, 'slit'); m.box(-0.4, h, -0.4, X * 1.15, 1.9, X * 1.15, S, m.st()); m.at(-0.4, h + 1.9, -0.4, 0, () => m.hip(0, 0, 0, X * 1.15, X * 1.15, X * 1.15, { over: 0.35 })); m.flag(X, h + 2.8, X, 4.4, 2.4); m.at(0, 0, 0, 0, () => m.banner(0, h - 1.0, X + 0.12, 1.5, 4.8));
    } else if (kind === 'bell') {
      const X = R - 0.35; m.box(0, 0, 0, X * 2 + 0.8, 1.6, X * 2 + 0.8, S, { ...m.st(), taper: [0.4, 0.4], skip: 'bt' }); m.box(0, 1.5, 0, X * 2, h - 1.5, X * 2, S, { ...m.st(), skip: 'b' }); for (let f = 1; f <= n; f++) m.box(0, 1.7 + f * TOWER.floor, 0, X * 2 + 0.3, 0.34, X * 2 + 0.3, 'trim', { ...m.tr(), skip: '' });
      quarter(m, () => { for (let f = 0; f < n; f++) m.windows(-X + 0.65, X - 0.65, 2.7 + f * TOWER.floor, X, Math.max(2, Math.round(X)), 0.7, 2.1, 'gothic'); for (const s of [-1, 1]) m.buttress(s * (X - 0.25), 0, X, 0, 0.5, h * 0.9, 0.5); m.window(0, h - 1.5, X + 0.02, 0, 1.3, 0, 'rose'); });
      // the open bell room
      const b = h + 0.1, H = 3.7; m.box(0, h - 0.05, 0, X * 2 + 0.5, 0.35, X * 2 + 0.5, 'trim', { ...m.tr(), skip: '' }); for (const s of [-1, 1]) for (const q of [-1, 1]) m.box(s * (X - 0.3), b, q * (X - 0.3), 0.75, H, 0.75, S, m.st()); quarter(m, () => { m.box(0, b + H - 0.8, X - 0.3, X * 2 - 0.4, 0.8, 0.6, S, m.st()); for (const s of [-1, 1]) m.beam(s * (X - 0.7), b + H - 1.7, X - 0.3, s * (X - 1.4), b + H - 0.7, X - 0.3, 0.3, 'trim', m.tr()); balustrade(m, -X + 0.7, X - 0.7, b + 0.2, X - 0.3); });
      m.beam(-X + 0.4, b + H - 0.5, 0, X - 0.4, b + H - 0.5, 0, 0.3); m.lathe(0, 0, [[1.02, b + 1.15], [0.86, b + 1.45], [0.62, b + 2.3], [0.44, b + 2.75], [0, b + 2.95]], 18, 'gilt', { smooth: true }); m.lathe(0, 0, [[0.16, b + 0.95], [0.2, b + 1.2], [0, b + 1.4]], 8, 'iron');
      m.box(0, b + H, 0, X * 2 + 0.6, 0.35, X * 2 + 0.6, 'trim', { ...m.tr(), skip: '' }); m.hip(0, b + H + 0.3, 0, X * 2, X * 2, (7.4 + n * 0.4) * (0.4 + R / 4), { over: 0.45 }); m.finial(0, b + H + 0.1 + (7.4 + n * 0.4) * (0.4 + R / 4), 0, 1.4); for (const s of [-1, 1]) for (const q of [-1, 1]) pinnacle(m, s * (X + 0.05), b + H + 0.3, q * (X + 0.05), 0.55, 1.4);
    } else if (kind === 'wizard') {
      const r = R - 0.35, H = h + n * 0.4 + 1.2; m.lathe(0, 0, [[R + 0.4, 0], [r + 0.15, 1.8], [r - 0.35, H - 2.2], [r + 0.35, H - 0.8], [r + 0.35, H + 2.6]], 8, S, { ...m.st(), flat: true, turn: Math.PI / 8 });
      for (const y of [H - 0.9, H + 2.3]) m.lathe(0, 0, [[r + 0.2, y], [r + 0.62, y + 0.15], [r + 0.62, y + 0.4], [r + 0.2, y + 0.55]], 8, 'gilt', { flat: true, turn: Math.PI / 8 }); for (let f = 1; f <= n; f++) { const q = r + 0.12 - (0.5 * f) / (n + 1); m.lathe(0, 0, [[q - 0.05, 1.6 + f * TOWER.floor], [q + 0.24, 1.75 + f * TOWER.floor], [q - 0.05, 2.0 + f * TOWER.floor]], 8, 'trim', { ...m.tr(), flat: true, turn: Math.PI / 8 }); }
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, q = (r + 0.35) * 0.925; m.window(Math.sin(a) * q, H - 0.2, Math.cos(a) * q, a, 0.95, 2.2, 'gothic'); if (i % 2) for (let f = 0; f < n; f++) m.window(Math.sin(a) * (r - 0.02) * 0.925, 2.7 + f * TOWER.floor + (i > 4 ? 1 : 0), Math.cos(a) * (r - 0.02) * 0.925, a, 0.55, 1.7, 'gothic'); }
      const P = (7.5 + n * 0.6) * (0.4 + R / 4); m.spire(0, H + 2.8, 0, r + 0.2, P, { sides: 8, over: 0.7, ball: false }); m.crystal(0, H + P + 2.3, 0, 0.5, 2.1, '#8ad4ff', 3); m.flame(0, H + P + 3.4, 0, 0.8, 'arcane'); for (const a of [0, 1.571, 3.142, 4.712]) m.crystal(Math.sin(a) * (r + 0.75), H + 2.7, Math.cos(a) * (r + 0.75), 0.17, 0.9, '#8ad4ff', 2);
    } else {
      const r = R - 0.55, L = 3.2; m.lathe(0, 0, [[R + 0.2, 0], [r, 1.7], [r, h]], 24, 'marble', {}); bands(r, 24, 'gilt'); rows(r, 0.62, 'gothic', 2.0);
      m.lathe(0, 0, [[r, h - 1.0], [r + 0.75, h - 0.1], [r + 0.75, h + 0.15]], 24, 'trim', m.tr()); for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283; m.lathe(Math.sin(a) * (r + 0.6), Math.cos(a) * (r + 0.6), [[0.08, h + 0.15], [0.13, h + 0.35], [0.06, h + 0.7]], 6, 'marble', { smooth: true }); } m.lathe(0, 0, [[r + 0.5, h + 0.7], [r + 0.72, h + 0.7], [r + 0.72, h + 0.85], [r + 0.5, h + 0.85]], 24, 'gilt');
      m.drum(0, h + 0.1, 0, r - 0.55, r - 0.55, 0.7, 16, 'marble', {}); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; m.lathe(Math.sin(a) * (r - 0.6), Math.cos(a) * (r - 0.6), [[0.17, h + 0.7], [0.12, h + 0.9], [0.12, h + L - 0.3], [0.2, h + L]], 8, 'marble', { smooth: true }); } m.flame(0, h + 0.9, 0, 1.9); m.lathe(0, 0, [[0.3, h + 0.7], [0.75, h + 1.1], [0.6, h + 1.1]], 12, 'gilt');
      m.band(0, h + L - 0.1, 0, r - 0.5, 0.3, 0.45, 24, 'gilt'); m.dome(0, h + L + 0.3, 0, r - 0.25, (r - 0.25) * 1.44, 'gilt', {}, 24); m.finial(0, h + L + 0.2 + (r - 0.25) * 1.44, 0, 1.5, true);
    }
  });
}
