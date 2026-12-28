import type { Mason } from './mason';


interface RT { roof?: number; crown?: boolean; machic?: boolean; bands?: number[]; wins?: [number, number, number, number, ('arch' | 'gothic' | 'slit')?][]; flag?: boolean; dormers?: number; deep?: number; lantern?: number; foot?: boolean; stone?: 'marble'; banner?: number; n?: number }
/** Round tower of a palace. wins: [height, how many around, width, height of window, kind]. */
function turret(m: Mason, x: number, z: number, r: number, h: number, o: RT = {}) {
  const n = o.n ?? 24, S = o.stone ?? m.stone;
  if (o.foot === false) m.lathe(x, z, [[r, 0], [r, h]], n, S, m.st()); else m.lathe(x, z, [[r + 1.1, -(o.deep ?? 0)], [r, 2.4], [r, h]], n, S, m.st());
  for (const b of o.bands ?? []) m.band(x, b, z, r, 0.14, 0.32, n);
  for (const [y, c, w, q, k] of o.wins ?? []) for (let i = 0; i < c; i++) { const a = (i / c) * 6.283 + (y % 1) * 3; m.window(x + Math.sin(a) * r, y, z + Math.cos(a) * r, a, w, q, k ?? 'gothic'); }
  let top = h;
  if (o.crown !== false) m.crown(x, h, z, r, { machic: o.machic ?? true, h: 0.85 });
  if (o.lantern) { const q = r * 0.72; m.drum(x, h + 0.1, z, q, q, o.lantern, n, S, m.st()); m.band(x, h + o.lantern - 0.4, z, q, 0.18, 0.4, n); const c = Math.max(4, Math.round(q * 3)); for (let i = 0; i < c; i++) { const a = (i / c) * 6.283; m.window(x + Math.sin(a) * q, h + 0.8, z + Math.cos(a) * q, a, Math.min(0.75, q * 0.42), o.lantern - 1.5, 'gothic'); } top = h + 0.1 + o.lantern; if (o.roof) m.spire(x, top, z, q, o.roof, { flag: o.flag, dormers: o.dormers, over: 0.35 + r * 0.14 }); }
  else if (o.roof) m.spire(x, top, z, o.crown === false ? r : r * 0.8, o.roof, { flag: o.flag, dormers: o.dormers, over: o.crown === false ? 0.35 + r * 0.12 : 0.3 });
  if (o.banner) m.banner(x, o.banner, z + r + 0.02, Math.min(1.5, r * 0.8), 4.6);
}
/** Hall with a steep roof along z. */
function hall(m: Mason, w: number, d: number, h: number, rh: number, o: { y?: number; deep?: number; wins?: number; kind?: 'arch' | 'gothic'; rows?: number; butt?: boolean; front?: 'rose' | 'arch' | 'none'; dormers?: number; stone?: 'marble'; ridge?: boolean } = {}) {
  const y = o.y ?? 0, S = o.stone ?? m.stone, X = w / 2, Z = d / 2, rows = o.rows ?? 1;
  m.box(0, y - (o.deep ?? 0), 0, w, h + (o.deep ?? 0), d, S, m.st());
  m.box(0, y + h - 0.45, 0, w + 0.4, 0.35, d + 0.4, 'trim', { ...m.tr(), skip: '' }); m.box(0, y + 0.5, 0, w + 0.3, 0.3, d + 0.3, 'trim', { ...m.tr(), skip: 'b' });
  for (const s of [1, -1]) m.at(0, y, 0, (s * Math.PI) / 2, () => {
    const n = o.wins ?? Math.round(d / 2.4);
    for (let r = 0; r < rows; r++) { const rhh = (h - 1.2) / rows; m.windows(-Z + 0.5, Z - 0.5, 1.0 + r * rhh, X, n, Math.min(1.15, (d / n) * 0.46), rhh * 0.74, o.kind ?? 'gothic'); }
    if (o.butt) for (let i = 0; i <= n; i++) m.buttress(-Z + 0.5 + (i / n) * (d - 1), -(o.deep ?? 0), X, 0, 0.6, h * 0.94 + (o.deep ?? 0), 1.0);
  });
  m.gable(0, y + h, 0, w, d, rh, { end: S, endTint: m.style.stoneTint, over: 0.4 });
  for (const s of [1, -1]) m.at(0, y, 0, s > 0 ? 0 : Math.PI, () => {
    if (o.front === 'rose' && s > 0) { m.window(0, h + rh * 0.25, Z + 0.02, 0, Math.min(w * 0.46, rh * 0.6), 0, 'rose'); }
    else if (o.front !== 'none') { m.window(0, h * 0.35, Z, 0, w * 0.26, h * 0.62 + rh * 0.12, 'gothic'); for (const q of [-1, 1]) m.window(q * w * 0.3, h * 0.35, Z, 0, w * 0.15, h * 0.5, 'gothic'); m.window(0, h + rh * 0.28, Z, 0, w * 0.13, rh * 0.3, 'gothic'); }
    // stepped points on the gable
    for (const q of [-1, 1]) { m.box(q * X, h - 0.1, Z - 0.1, 0.75, 1.3, 0.75, 'trim', m.tr()); m.at(q * X, h + 1.2, Z - 0.1, 0, () => m.hip(0, 0, 0, 0.75, 0.75, 1.3, { roof: 'trim', over: 0.08, tint: m.style.trimTint })); }
    m.finial(0, h + rh + 0.1, Z + 0.15, 0.8);
  });
  const L = Math.hypot(X, rh);
  for (let i = 0; i < (o.dormers ?? 0); i++) for (const s of [1, -1]) { const z = -Z + ((i + 0.5) / o.dormers!) * d; m.at(s * X * 0.66, y + h + rh * 0.34 - 0.25, z, (s * Math.PI) / 2, () => m.dormer(0.95, 1.05, (X * 0.66 * X) / L + 0.5)); }
}
function stairs(m: Mason, x: number, z: number, w: number, n: number, y: number, deep: number, dir = 0) { m.at(x, 0, z, dir, () => { for (let i = 0; i < n; i++) m.box(0, -deep, i * 0.36, w, deep + y - (i * y) / n, 0.37, 'trim', m.tr()); for (const s of [-1, 1]) { m.box(s * (w / 2 + 0.22), -deep, (n * 0.36) / 2 - 0.2, 0.44, deep + y * 0.55, n * 0.36 + 0.3, m.stone, m.st()); m.box(s * (w / 2 + 0.22), -deep, n * 0.36, 0.7, deep + 1.3, 0.7, m.stone, m.st()); m.brazier(s * (w / 2 + 0.22), 1.3, n * 0.36, 0.75); } }); }
function balustrade(m: Mason, x0: number, x1: number, y: number, z: number) { const n = Math.max(2, Math.round((x1 - x0) / 0.5)); for (let i = 0; i < n; i++) m.lathe(x0 + ((i + 0.5) / n) * (x1 - x0), z, [[0.09, y], [0.14, y + 0.2], [0.06, y + 0.45], [0.1, y + 0.7]], 6, 'marble', { smooth: true }); m.box((x0 + x1) / 2, y + 0.7, z, x1 - x0 + 0.2, 0.16, 0.34, 'marble'); m.box((x0 + x1) / 2, y - 0.1, z, x1 - x0 + 0.2, 0.14, 0.34, 'marble'); }

function woodHall(m: Mason, deep: number) {
  m.box(0, -deep, 0, 11.4, deep + 1.0, 15.4, 'rubble', { taper: [0.3, 0.3], top: 'cobble' });
  const y = 1.0, h = 3.6, X = 4.8, Z = 6.6;
  m.box(0, y, 0, X * 2, h, Z * 2, 'plaster');
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 6; i++) { const z = -Z + (i / 6) * Z * 2; m.beam(s * (X + 0.05), y, z, s * (X + 0.05), y + h, z, 0.3); if (i < 6) { m.window(s * X, y + 1.1, z + Z / 6, (s * Math.PI) / 2, 0.85, 1.4, 'shutter'); m.beam(s * (X + 0.05), y, z + 0.1, s * (X + 0.05), y + 0.95, z + (Z * 2) / 6 - 0.1, 0.14); } }
    m.beam(s * (X + 0.06), y + 0.95, -Z, s * (X + 0.06), y + 0.95, Z, 0.22); m.beam(s * (X + 0.06), y + h - 0.1, -Z, s * (X + 0.06), y + h - 0.1, Z, 0.3); m.beam(s * (X + 0.06), y + 0.1, -Z, s * (X + 0.06), y + 0.1, Z, 0.3);
    for (const q of [-1, 1]) m.beam(s * X, y, q * (Z + 0.04), s * X, y + h, q * (Z + 0.04), 0.36);
  }
  m.gable(0, y + h, 0, X * 2, Z * 2, 6.2, { timber: true, over: 1.1, sag: 0.35 });
  // crossed gable boards
  for (const q of [-1, 1]) { const z = q * (Z + 1.0); for (const s of [-1, 1]) { m.beam(s * (X + 1.2), y + h - 1.0, z, -s * 0.85, y + h + 7.1, z, 0.3); } m.window(0, y + h + 1.6, q * Z, q > 0 ? 0 : Math.PI, 1.3, 1.9, 'gothic'); for (const s of [-1, 1]) m.window(s * 2.3, y + 1.0, q * Z, q > 0 ? 0 : Math.PI, 0.9, 1.5, 'shutter'); }
  // porch
  for (const s of [-1, 1]) { m.log(s * 1.7, 0.6, Z + 2.3, s * 1.7, y + 3.0, Z + 2.3, 0.24); m.beam(s * 1.7, y + 3, Z + 2.3, s * 1.7, y + 3, Z, 0.24); m.torch(s * 1.35, y + 1.6, Z + 0.02, 0, 1.2); }
  m.box(0, -deep, Z + 1.6, 4.4, deep + 0.9, 2.6, 'rubble', { top: 'planks' }); m.gable(0, y + 3.1, Z + 1.2, 3.8, 2.6, 2.1, { timber: true, over: 0.5, ends: 'front' });
  m.door(0, y, Z, 0, 1.9, 2.7); for (let i = 0; i < 4; i++) m.box(0, -deep, Z + 3.1 + i * 0.36, 3, deep + 0.75 - i * 0.2, 0.37, 'trim', m.tr());
  // look-out tower at the back corner
  m.at(-X - 0.2, 0, -Z + 1.2, 0, () => { m.box(0, -deep, 0, 3.6, deep + 5.6, 3.6, 'rubble', { taper: [0.25, 0.25] }); m.box(0, 5.6, 0, 3.7, 2.6, 3.7, 'plaster'); for (const a of [-1, 1]) for (const b of [-1, 1]) m.beam(a * 1.85, 5.5, b * 1.85, a * 1.85, 8.2, b * 1.85, 0.26); for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * Math.PI) / 2, () => { m.beam(-1.85, 5.6, 1.88, 1.85, 5.6, 1.88, 0.26); m.beam(-1.85, 8.1, 1.88, 1.85, 8.1, 1.88, 0.26); m.window(0, 6.3, 1.86, 0, 0.9, 1.3, 'shutter'); m.window(0, 3, 1.72, 0, 0.2, 1.1, 'slit'); }); m.hip(0, 8.2, 0, 3.7, 3.7, 4.6, { over: 0.7 }); m.finial(0, 12.7, 0, 0.9, true); });
  m.chimney(2.6, 5, -2.2, 6.4, 1.0); m.at(0, 0, 0, 0, () => { m.barrel(X + 1.0, 0.9, 3, 1); m.barrel(X + 1.1, 0.9, 3.8, 0.85); m.logs(X + 0.9, 0.95, -3, 9, 2.6, 0.18); });
  for (const s of [-1, 1]) m.banner(s * 2.35, y + h + 1.7, Z + 0.15, 1.1, 3.0);
}

/** Square great tower with corner turrets. */
function donjon(m: Mason, w: number, h: number, deep: number, o: { roof?: boolean; rows?: number[]; tur?: number; spire?: number } = {}) {
  const X = w / 2, st = m.stone, k = m.st();
  m.box(0, -deep, 0, w + 2.2, deep + 2.6, w + 2.2, st, { ...k, taper: [1.1, 1.1], skip: 'bt' }); m.box(0, 2.6, 0, w, h - 2.6, w, st, { ...k, skip: 'b', top: 'cobble' });
  m.box(0, 2.5, 0, w + 0.3, 0.34, w + 0.3, 'trim', { ...m.tr(), skip: '' }); m.box(0, h * 0.62, 0, w + 0.24, 0.3, w + 0.24, 'trim', { ...m.tr(), skip: '' });
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * Math.PI) / 2, () => {
    m.parapet(-X, h, X, h, X + 0.6, { corbel: true });
    for (const y of o.rows ?? [4.2, h * 0.68]) m.windows(-X + 1.2, X - 1.2, y, X, y > h * 0.6 ? 3 : 2, y > h * 0.6 ? 1.0 : 0.8, y > h * 0.6 ? 2.4 : 1.8, 'gothic');
    m.buttress(-X * 0.0, -deep, X, 0, 1.0, deep + h * 0.6, 1.15);
  });
  const t = o.tur ?? 1.45;
  for (const a of [-1, 1]) for (const b of [-1, 1]) { const x = a * X, z = b * X; m.lathe(x, z, [[t + 0.9, -deep], [t, 2.4], [t, h + 2.8]], 18, st, k); m.band(x, h * 0.62, z, t, 0.13, 0.3, 18); m.band(x, h + 0.1, z, t, 0.13, 0.3, 18); const an = Math.atan2(a, b); for (const y of [5, h * 0.45, h * 0.78]) m.window(x + (a * t) / 1.414, y, z + (b * t) / 1.414, an, 0.2, 1.1, 'slit'); m.window(x + (a * t) / 1.414, h + 0.9, z + (b * t) / 1.414, an, 0.5, 1.1, 'arch'); m.lathe(x, z, [[t, h + 2.8], [t + 0.3, h + 3.1]], 18, 'trim', m.tr()); m.spire(x, h + 3.1, z, t, o.spire ?? 4.6, { over: 0.4, flag: a !== b }); }
  if (o.roof) { m.box(0, h, 0, w - 2.6, 1.6, w - 2.6, st, k); m.hip(0, h + 1.6, 0, w - 2.6, w - 2.6, 5.4, { over: 0.4, ridge: 1.6 }); }
}

function stoneKeep(m: Mason, deep: number) {
  m.at(-1.2, 0, -1.8, 0, () => { donjon(m, 9, 13.5, deep, { roof: true }); m.banner(-2.6, 11.4, 4.55, 1.3, 5); m.banner(2.6, 11.4, 4.55, 1.3, 5); });
  m.at(1.4, 0, 5.9, 0, () => { hall(m, 6, 6.4, 4.4, 3.8, { deep, wins: 2, front: 'arch' }); m.door(0, 0.55, 3.22, 0, 1.7, 2.6, 2); for (const s of [-1, 1]) m.torch(s * 1.5, 2.4, 3.22, 0, 1.2); });
  m.at(6.1, 0, -2.4, 0, () => { hall(m, 4.6, 8.4, 4.2, 3.4, { deep, front: 'none', wins: 3 }); m.chimney(0.9, 4, -1.5, 5, 0.9); });
  turret(m, -5.6, 5.0, 1.6, 8.6, { roof: 4.6, crown: false, deep, wins: [[5.4, 3, 0.5, 1.2, 'arch']], bands: [4.6] });
  m.ivy(-5.6, 0, 6.85, 0, 2.4, 6, 55);
}

function castleKeep(m: Mason, deep: number) {
  m.box(0, -deep, 0.5, 17.4, deep + 1.0, 17, m.stone, { ...m.st(), taper: [0.4, 0.4], top: 'cobble' });
  m.at(-1.6, 1, -3.0, 0, () => { donjon(m, 9.4, 16.5, 1, { roof: true, rows: [4.4, 8.0, 12.2], tur: 1.5, spire: 5.4 }); for (const s of [-1, 1]) m.banner(s * 2.7, 11.4, 4.75, 1.4, 5.4); });
  // chapel
  m.at(5.4, 1, 1.4, 0, () => { hall(m, 5.4, 11.4, 6.6, 5.0, { deep: 0.5, butt: true, wins: 4, front: 'rose' }); m.door(0, 0.5, 5.72, 0, 1.7, 2.9, 1); });
  // tall round tower
  turret(m, -6.4, 4.4, 2.3, 21, { deep, roof: 8.2, lantern: 3.0, flag: true, dormers: 3, bands: [7.5, 14], wins: [[4.6, 3, 0.7, 1.7, 'gothic'], [9.4, 4, 0.75, 1.9, 'gothic'], [15.2, 4, 0.75, 2.0, 'gothic']], banner: 13.4 });
  turret(m, 7.4, -6.6, 1.7, 12.6, { deep, roof: 5.6, crown: false, bands: [6.4, 11.2], wins: [[8, 4, 0.6, 1.5, 'gothic']] });
  m.at(-0.6, 1, 4.4, 0, () => { hall(m, 5.4, 5, 5.2, 4.2, { deep: 0.6, wins: 2, front: 'arch' }); m.door(0, 0.4, 2.52, 0, 1.9, 2.9, 1); for (const s of [-1, 1]) m.torch(s * 1.8, 2.4, 2.52, 0, 1.3); });
  stairs(m, -0.6, 8.0, 3.6, 5, 1.0, deep);
  m.ivy(-6.4, 0, 6.9, 0, 3.4, 9, 80); m.bush(3.2, 1.5, 8.3, 0.8, 12); m.bush(-3.4, 1.5, 8.3, 0.8, 12);
}

function palace(m: Mason, deep: number) {
  // terrace
  m.box(0, -deep, 0.6, 18.6, deep + 2.0, 18, m.stone, { ...m.st(), taper: [0.6, 0.6], top: 'cobble' }); m.box(0, 1.85, 0.6, 17.9, 0.24, 17.3, 'trim', { ...m.tr(), top: 'cobble' });
  for (let i = 0; i < 9; i++) { const x = -7.6 + i * 1.9; if (Math.abs(x) > 2.2) m.at(x, -0.2, 9.3, 0, () => m.window(0, 0, 0, 0, 0.9, 1.5, 'arch')); }
  balustrade(m, -8.7, -2.6, 2.05, 9.0); balustrade(m, 2.6, 8.7, 2.05, 9.0); stairs(m, 0, 8.9, 4.4, 8, 2.05, deep);
  // great hall across
  m.at(0, 2, -1.6, Math.PI / 2, () => hall(m, 8.2, 14.6, 9.6, 6.6, { rows: 2, wins: 6, dormers: 4, front: 'arch', deep: 0.2 }));
  // central gable with rose
  m.at(0, 2, 3.0, 0, () => { hall(m, 5.6, 3.4, 11, 5.6, { wins: 1, rows: 2, front: 'rose', deep: 0.2 }); m.door(0, 0.1, 1.72, 0, 2.1, 3.4, 1); m.windows(-1.8, 1.8, 5.2, 1.72, 3, 0.9, 3.6, 'gothic'); for (const s of [-1, 1]) { m.torch(s * 1.7, 2.6, 1.72, 0, 1.4); } });
  // towers
  turret(m, -7.0, 2.6, 2.1, 19.5, { deep, roof: 8.6, lantern: 3.2, flag: true, bands: [8, 14], dormers: 3, wins: [[4.4, 3, 0.75, 1.8], [9.6, 4, 0.8, 2.2], [15.2, 4, 0.8, 2.2]], banner: 13.6 });
  turret(m, 7.0, 2.6, 2.1, 16.5, { deep, roof: 8.0, lantern: 3.0, flag: true, bands: [8, 13], dormers: 3, wins: [[4.4, 3, 0.75, 1.8], [9.4, 4, 0.8, 2.2]], banner: 12.6 });
  turret(m, 3.6, -5.8, 2.5, 26.5, { deep, roof: 11.5, lantern: 4.0, flag: true, bands: [10, 17, 23], dormers: 4, wins: [[12.0, 4, 0.9, 2.6], [18.6, 5, 0.85, 2.4]], banner: 22.6 });
  turret(m, -5.2, -5.8, 1.7, 21, { deep, roof: 7.2, crown: true, bands: [10, 16], wins: [[12, 4, 0.65, 1.7], [17, 4, 0.65, 1.8]] });
  // oriel turrets
  for (const s of [-1, 1]) { const x = s * 3.0, z = 4.6; m.lathe(x, z, [[0.1, 6.4], [0.85, 8.4], [0.9, 8.7], [0.9, 14.4]], 14, m.stone, m.st()); m.band(x, 8.5, z, 0.88, 0.1, 0.24, 14); m.window(x, 9.6, z + 0.9, 0, 0.5, 1.7, 'gothic'); m.window(x, 12, z + 0.9, 0, 0.5, 1.5, 'gothic'); m.spire(x, 14.4, z, 0.9, 4.6, { over: 0.35, sides: 14 }); }
  for (const x of [-6.6, -4.6, 4.6, 6.6]) { m.bush(x, 2.6, 7.6, 0.85, 12); } m.ivy(-4.4, 2, 2.58, 0, 2.6, 7, 70); m.ivy(7, 0, 5.0, 0, 3, 9, 80);
}

function royal(m: Mason, deep: number) {
  // two terraces
  m.box(0, -deep, 0, 19.4, deep + 2.2, 19.4, m.stone, { ...m.st(), taper: [0.7, 0.7], top: 'cobble' }); m.box(0, 2.05, 0, 18.4, 0.26, 18.4, 'trim', { ...m.tr(), top: 'marble' });
  for (let s = 0; s < 4; s++) m.at(0, 0, 0, (s * Math.PI) / 2, () => { if (s === 0) { balustrade(m, -8.9, -2.8, 2.3, 9.0); balustrade(m, 2.8, 8.9, 2.3, 9.0); } else balustrade(m, -8.9, 8.9, 2.3, 9.0); for (let i = 0; i < 8; i++) { const x = -7.7 + i * 2.2; if (s || Math.abs(x) > 2.6) m.window(x, 0.1, 9.35, 0, 1.0, 1.6, 'arch'); } });
  stairs(m, 0, 9.1, 4.8, 9, 2.3, deep);
  m.box(0, 2.3, -0.4, 14.6, 2.2, 13.6, m.stone, { ...m.st(), top: 'marble' }); m.box(0, 4.4, -0.4, 15, 0.26, 14, 'trim', { ...m.tr(), top: 'marble', skip: '' });
  // body: a cross of two halls
  m.at(0, 4.6, -0.8, Math.PI / 2, () => hall(m, 7.0, 13.4, 9.4, 7.0, { rows: 2, wins: 6, butt: true, dormers: 4, front: 'rose' }));
  m.at(0, 4.6, -0.4, 0, () => { hall(m, 6.6, 12.6, 11.2, 7.4, { rows: 2, wins: 4, front: 'none' }); m.window(0, 9.2 + 2.6, 6.33, 0, 3.4, 0, 'rose'); m.windows(-2.6, 2.6, 4.2, 6.32, 3, 1.2, 4.6, 'gothic'); });
  m.at(0, 2.3, 6.6, 0, () => { m.box(0, 0, 0, 4.6, 5.0, 2.4, m.stone, m.st()); m.gable(0, 5, 0, 4.6, 2.4, 3.2, { end: m.stone, endTint: m.style.stoneTint, ends: 'front' }); m.door(0, 0.05, 1.2, 0, 2.4, 3.8, 1); for (const s of [-1, 1]) m.torch(s * 1.85, 2.6, 1.2, 0, 1.5); m.window(0, 5.2, 1.22, 0, 1.0, 1.5, 'gothic'); });
  // the great tower
  const C = 'marble' as const;
  m.lathe(0, -0.6, [[3.9, 14], [3.6, 17], [3.3, 28]], 8, C, { flat: true, turn: Math.PI / 8 });
  for (const y of [17, 22.6, 27.6]) m.lathe(0, -0.6, [[3.45, y], [3.8, y + 0.2], [3.8, y + 0.5], [3.4, y + 0.7]], 8, y > 27 ? 'gilt' : 'trim', { ...(y > 27 ? {} : m.tr()), flat: true, turn: Math.PI / 8 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, R = 3.28; m.at(Math.sin(a) * R, 0, -0.6 + Math.cos(a) * R, a, () => { m.window(0, 18.4, -0.12, 0, 1.05, 3.6, 'gothic'); m.window(0, 23.8, -0.2, 0, 1.0, 3.2, 'gothic'); }); }
  m.at(0, 0, -0.6, 0, () => m.crown(0, 28.6, 0, 3.2, { machic: true }));
  m.lathe(0, -0.6, [[2.5, 28.7], [2.4, 33.4]], 8, C, { flat: true, turn: Math.PI / 8 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; m.at(Math.sin(a) * 2.28, 0, -0.6 + Math.cos(a) * 2.28, a, () => m.window(0, 29.7, 0, 0, 0.85, 2.9, 'gothic')); }
  m.at(0, 0, -0.6, 0, () => { m.spire(0, 33.5, 0, 2.45, 13.5, { flag: false, sides: 8, over: 0.7, dormers: 4 }); m.part('crystal', 0, 49.2, 0, (p) => p.crystal(0, -0.7, 0, 0.42, 1.6, '#ffd890', 2.7)); });
  // satellites, joined by flying bridges
  for (const [x, z, h, r] of [[-6.6, 5.0, 20, 1.75], [6.6, 5.0, 22.5, 1.75], [-6.6, -6.2, 25, 1.9], [6.6, -6.2, 18.5, 1.9]] as const) {
    turret(m, x, z, r, h, { deep, roof: 8.4, lantern: 3.2, flag: true, bands: [9, h - 5], dormers: 0, wins: [[5, 3, 0.7, 1.9], [10.4, 4, 0.7, 2.2], [h - 3.6, 4, 0.7, 2.0]], banner: h - 1.4, stone: undefined });
    const L = Math.hypot(x, z + 0.6), n = 6; for (let i = 0; i < n; i++) { const f0 = i / n, f1 = (i + 1) / n, R0 = L - r * 0.8, R1 = 3.2, y = (f: number) => 15.4 + f * 3 - Math.sin(f * Math.PI) * -1.2, p = (f: number) => [((R0 + (R1 - R0) * f) / L) * x, y(f), -0.6 + ((R0 + (R1 - R0) * f) / L) * (z + 0.6)] as const, a = p(f0), b = p(f1); m.beam(a[0], a[1], a[2], b[0], b[1], b[2], 0.7, 'trim', m.tr()); m.beam(a[0], a[1] + 0.65, a[2], b[0], b[1] + 0.65, b[2], 0.5, m.stone, m.st()); }
  }
  for (const s of [-1, 1]) { const x = s * 3.35, z = 5.9; m.lathe(x, z, [[1.05, 4.5], [1.0, 18.6]], 14, m.stone, m.st()); m.band(x, 11, z, 1.0, 0.12, 0.3, 14); m.band(x, 17.8, z, 1.0, 0.16, 0.4, 14); for (const y of [6.4, 12.4, 15]) m.window(x, y, z + 1.0, 0, 0.5, 1.8, 'gothic'); m.spire(x, 18.6, z, 1.0, 6.4, { over: 0.4, sides: 14, flag: true }); m.banner(x * 2.0, 12.6, 4.6 - 1.3 + 0.1, 1.7, 6.5); }
  for (const x of [-7.6, -5.4, 5.4, 7.6]) { m.box(x, 2.3, 8.0, 1.0, 0.5, 1.0, 'marble'); m.bush(x, 3.3, 8.0, 0.75, 14); }
  m.ivy(-6.6, 0, 6.9, 0, 3, 10, 90);
}

export const KEEP_NAMES = ['Timber Hall', 'Stone Keep', 'Castle Keep', 'Palace', 'Royal Citadel'];
/** The heart of the castle, grown in five steps. Stands within 19 by 19 metres; the front faces +z. */
export function keep(m: Mason, level: number, deep: number) { [woodHall, stoneKeep, castleKeep, palace, royal][Math.max(0, Math.min(4, level - 1))](m, deep); }

