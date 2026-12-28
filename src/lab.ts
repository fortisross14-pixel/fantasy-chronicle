// Development bench: /?lab=<map>&hour=..&d=..&yaw=..&pitch=..&x=..&z=..&q=high   (not part of the published game)
import { MAPS } from './world/maps';
import { TIERS, type Tier } from './world/quality';
import { Stage } from './world/stage';
import { CastleArt } from './castle/art';
import { typeOf, type CrownKind, type PartKind, type WingKind } from './castle/parts';
import { CROWNS, TURRETS, WINGS } from './game/data';
import { full } from './game/sim';
import { gateSpec, keepSpec, partSpec, postSpec, towerSpec, wallSpec } from './castle/plan';
import { FEATURES, featureSpec, type FeatureKind } from './castle/plan';
import { Crowd, loadLibrary } from './units/crowd';
import type { TowerKind } from './castle/towers';
import { DEFAULT_STYLE } from './castle/mason';

export async function lab(root: HTMLElement) {
  const p = new URLSearchParams(location.search), n = (k: string, d: number) => Number(p.get(k) ?? d);
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;display:block';
  root.replaceWith(cv);
  if (p.has('play')) return bench(cv, p, n);
  if (p.has('icons')) return icons(cv, p.get('icons')!);
  const st = await Stage.create(cv, MAPS[p.get('lab') || 'vale'], { ...TIERS[(p.get('q') as Tier) || 'high'], ...(p.has('fast') ? { msaa: 0, shadow: 2048, tex: 512, mirror: false, grass: 6000, trees: 0.5 } : {}) });
  Object.assign(st.rig.want, { x: n('x', 0), z: n('z', 6), dist: n('d', 90), yaw: n('yaw', 0.5), pitch: n('pitch', 0.45) });
  st.rig.lift = n('lift', 3); st.rig.jump();
  st.sky.gloom = n('gloom', 0);
  st.setHour(n('hour', 10), true);
  st.resize(innerWidth, innerHeight);
  const art = new CastleArt(st, { ...DEFAULT_STYLE, ...(p.get('stone') ? { stone: p.get('stone') as 'ashlar' } : {}), ...(p.get('roof') ? { roof: p.get('roof') as 'slate' } : {}) });
  // cast=keep:3:0:0:0;archer:2:12:0:0;ring:2:20
  for (const c of (p.get('cast') || '').split(';').filter(Boolean)) {
    const [k, ...r] = c.split(':'), [lv, x, z, ry] = r.map(Number);
    if (k === 'keep') { const l = (c.split(':')[5] || 'roof').split(/[+ ]/).map((q) => { const [kind, f, x = 0, z = 0, a = 0, w, d] = q.split(',').map((v, i) => (i ? Number(v) : v)) as [PartKind, ...number[]], t = typeOf(kind); return { kind, floors: f || 1, x, z, ry: (a * Math.PI) / 180, w: w || (t === 'wing' ? 8.7 : 4.8), d: t === 'wing' ? d || 4.8 : w || 4.8 }; }); art.add(keepSpec(st.land, lv, x || 0, z || 0, ry || 0, l)); for (const q of l) art.add(partSpec(st.land, lv, q, x || 0, z || 0, ry || 0)); }
    else if (k === 'gate') art.add(gateSpec(st.land, x, z, ry || 0, lv));
    else if (k === 'ring') {
      const R = x || 24, n = 10, pt = (i: number) => { const a = (i / n) * Math.PI * 2 + Math.PI / 2 + Math.PI / n; return [Math.cos(a) * R, Math.sin(a) * R] as const; };
      for (let i = 0; i < n; i++) { const [ax, az] = pt(i + 1), [bx, bz] = pt(i); if (i === n - 1) { art.add(gateSpec(st.land, (ax + bx) / 2, (az + bz) / 2, Math.atan2(-(bz - az), bx - ax), lv)); } else art.add(wallSpec(st.land, ax, az, bx, bz, lv, i + 3)); if (i % 2 && z) art.add(towerSpec(st.land, (['archer', 'ballista', 'mage', 'mangonel', 'ember'] as TowerKind[])[(i >> 1) % 5], Math.min(3, lv), bx, bz, Math.atan2(bx, bz))); else art.add(postSpec(st.land, bx, bz, lv)); }
    } else if (k in FEATURES) art.add(featureSpec(st.land, k as FeatureKind, lv, x, z, ry || 0, r[4] ? Number(r[4]) : 0));
    else art.add(towerSpec(st.land, k as TowerKind, lv, x, z, ry || 0));
  }
  // army=orc:walk:0.3:x:z:yaw;...
  const crowd = new Crowd(st, await loadLibrary()), army = (p.get('army') || '').split(';').filter(Boolean).map((a) => a.split(':'));
  const w = window as unknown as Record<string, unknown>;
  w.stage = st; w.art = art;
  w.shot = (k = 1) => { for (let i = 0; i < k; i++) { st.lights.begin(); art.update(0.05); crowd.begin(); for (const [k, c, t, x, z, yaw, sc] of army) crowd.draw(k, { x: +x, z: +z, y: st.land.y(+x, +z) + (k.startsWith('boss_dr') || k.startsWith('boss_wy') ? 6 * (c === 'fly' || c === 'breath' ? 1 : 0) : 0), yaw: +(yaw || 0), clip: c, t: +t, scale: +(sc || 1), seed: +x }); crowd.end(); st.frame(0.05, 0.05); } return st.renderer.info.render; };
  w.ready = true;
}

/** A whole castle under the real rules: ?lab=x&play=<level>&demo=<wall>:<keep>&run=<seconds>&night=<attack>&tag=1 */
async function bench(cv: HTMLCanvasElement, p: URLSearchParams, n: (k: string, d: number) => number) {
  const [{ Play }, { Store, LOOK }, { showcase }, { Audio }] = await Promise.all([import('./game/play'), import('./game/store'), import('./game/showcase'), import('./ui/audio')]);
  const store = new Store(); store.book.opts.tier = (p.get('q') as Tier) || 'high'; for (let i = 1; i < n('play', 1); i++) store.book.done[i] = 3;
  if (p.has('fast')) Object.assign(TIERS.high, { msaa: 0, shadow: 2048, tex: 512, mirror: false, grass: 6000, trees: 0.6 });
  const look = { ...LOOK, ...(p.get('stone') ? { stone: p.get('stone') as 'ashlar' } : {}), ...(p.get('roof') ? { roof: p.get('roof') as 'slate' } : {}), ...(p.get('cloth') ? { cloth: '#' + p.get('cloth') } : {}) };
  const g = (await Play.open(cv, store, n('play', 1), p.get('mode') === 'title' ? 'title' : 'game', new Audio(), null, look, () => true))!; g.gone = true;
  const { sim, view, stage } = g, w = window as unknown as Record<string, unknown>; w.game = g; w.ready = true;
  if (p.has('demo')) { const [wl, k] = p.get('demo')!.split(':').map(Number); showcase(sim, n('seed', 1), wl || 3, k || 4); for (const s of sim.structs.values()) sim.events.push({ k: 'add', s }); sim.events.push({ k: 'posts' }); }
  if (p.has('night')) { sim.attack = n('night', 1); sim.plan = sim.makePlan(sim.attack); sim.clock = 0.05; }
  const skip = n('run', 0); for (let t = 0; t < skip; t += 1 / 30) { view.before(); sim.step(1 / 30); view.after(); if (Math.floor(t * 30) % 40 === 0) { const l = sim.events.splice(0).filter((e) => ['add', 'gone', 'change', 'posts', 'fall', 'trees'].includes(e.k)); view.handle(l); } }
  if (p.has('hour')) view.hold = n('hour', 12); if (p.has('scout')) { g.scout = true; } view.hour = view.hold ?? view.hour;
  const go = () => { const r = stage.rig, k = sim.keep; Object.assign(r.want, { x: n('x', k.x), z: n('z', k.z), dist: n('d', 80), yaw: k.ry + n('yaw', 0.42), pitch: n('pitch', 0.45) }); const sh = n('side', 0); r.want.x -= Math.cos(r.want.yaw) * sh; r.want.z += Math.sin(r.want.yaw) * sh; r.lift = n('lift', 3); r.jump(); }; go();
  if (p.has('follow')) { const what = p.get('follow')!, f = sim.foes.filter((u) => !u.dead && (what === 'foe' || u.kind === what)).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0] ?? sim.men[0]; if (f) { Object.assign(stage.rig.want, { x: f.x, z: f.z, yaw: Math.atan2(f.x, f.z) + n('turn', 0.6) }); stage.rig.jump(); } console.info('foes', sim.foes.length, sim.phase, Math.round(sim.since)); }
  g.photo = p.has('photo') ? { hour: n('hour', 17), blur: n('blur', 0.3), lift: n('lift', 3), clean: true } : null;
  w.shot = (k = 1) => { for (let i = 0; i < k; i++) g.frame(n('dt', 0.05)); return stage.renderer.info.render; };
}

/** Photographs every building, soldier and monster on a clear ground, for the menus. ?lab=x&icons=<from>-<to>, or names: icons=unit/mason,keep/2 */
async function icons(cv: HTMLCanvasElement, part: string) {
  const THREE = await import('three'), { TOWERS, BUILDS, TROOPS, FOES } = await import('./game/data'), { U } = await import('./world/shared');
  const st = await Stage.create(cv, MAPS.vale, { ...TIERS.high, msaa: 0, tex: 512, shadow: 2048, mirror: false, grass: 10, trees: 0.01, ao: 0 }), art = new CastleArt(st, DEFAULT_STYLE), crowd = new Crowd(st, await loadLibrary());
  st.resize(64, 64); st.sky.haze = 0; st.setHour(15.4, true); const keep = new Set<unknown>([crowd.group, (art as unknown as { group: unknown }).group]); for (const c of st.scene.children) if (!keep.has(c) && !(c as { isLight?: boolean }).isLight && c.type !== 'Object3D') c.visible = false;
  const list: [string, () => { h: number; w: number; y?: number; people?: () => void; yaw?: number; pitch?: number }][] = [], X = 0, Z = 0, land = st.land, r = 0.0;
  const thing = (f: () => ReturnType<typeof keepSpec>, wide = 1) => () => { const t = art.add(f()); return { h: t.height, w: Math.max(t.spec.w, t.spec.d) * wide, y: t.spec.y }; };
  for (const k of Object.keys(TOWERS) as TowerKind[]) for (const l of [1, 2, 3]) list.push([`tower/${k}${l}`, thing(() => towerSpec(land, k, l, X, Z, r))]);
  for (const k of Object.keys(BUILDS) as FeatureKind[]) list.push([`build/${k}`, thing(() => featureSpec(land, k, k === 'house' ? 1 : 2, X, Z, r, 1))]);
  for (const l of [1, 2, 3]) { list.push([`wall/${l}`, () => { art.add(wallSpec(land, 8, 0, -8, 0, l, 3)); art.add(postSpec(land, -8, 0, l)); const t = art.add(postSpec(land, 8, 0, l)); return { h: t.height, w: 17, y: t.spec.y, yaw: 0.7 }; }]); list.push([`wall/gate${l}`, thing(() => gateSpec(land, X, Z, r, l))]); }
  for (const l of [1, 2, 3, 4, 5]) list.push([`keep/${l}`, () => { let h = 0; const y = keepSpec(land, l, X, Z, r).y; for (const s of [keepSpec(land, l, X, Z, r), ...full(l).map((q) => partSpec(land, l, q, X, Z, r))]) { const t = art.add(s); h = Math.max(h, t.height + s.y - y); } return { h, w: 22, y }; }]);
  for (const k of [...WINGS, ...TURRETS, ...CROWNS]) list.push([`part/${k}`, thing(() => { const c = CROWNS.includes(k as CrownKind), s = partSpec(land, c ? 4 : 2, { kind: k, x: c ? 0 : 7, z: 0, ry: 0, w: WINGS.includes(k as WingKind) ? 8.7 : 4.8, d: 4.8, floors: 2 }, X, Z, r); return { ...s, x: X, z: Z, ry: r, y: keepSpec(land, 2, X, Z, r).y }; })]);
  const who = (dir: string, k: string, d: { mount?: string; model?: string; scale?: number; boss?: boolean; way?: string }) => list.push([`${dir}/${k.replace('boss_', 'boss_')}`, () => { const m = d.model ?? k, u = crowd.lib.units[m], sc = d.scale ?? 1, H = u.height * sc, y = land.y(X, Z), drag = u.rig === 'dragon', yaw = 0.45; let top = H;
    const fly = u.fly ? 0 : 0; let seat = 0; if (d.mount) { const mi = crowd.lib.units[d.mount]; seat = (d.mount === 'wolf' ? 1.3 : mi.height * 0.62) * sc - H * 0.31; top = seat + H; }
    const beast = ['behemoth', 'hydra', 'quad', 'horse', 'wolf', 'spider', 'dragon', 'engine'].includes(u.rig);
    const big = ({ wolf: [1.9, 2.9], ram: [3.6, 6], catapult: [4.2, 6], boss_behemoth: [8.6, 13], boss_hydra: [9.5, 11], boss_dragon: [7.5, 17], boss_wyvern: [6.5, 14] } as Record<string, [number, number]>)[k]; if (big) return { h: big[0], w: big[1], y, yaw: k === 'boss_hydra' ? 0.1 : 0.25, pitch: 0.16, people: () => crowd.draw(m, { x: X, y, z: Z, yaw: 0.9, clip: 'idle', t: 0.2, scale: sc, seed: 1 }) };
    return { h: d.boss && !beast ? top * 0.62 : beast ? top : top * (d.mount ? 0.9 : 0.6), w: drag ? H * 1.9 : beast ? H * 1.5 : top * 0.5, y: y + (beast ? 0 : top * (d.mount ? 0.18 : 0.45)) + fly, yaw: yaw - 0.45, pitch: 0.06, people: () => { if (d.mount) crowd.draw(d.mount, { x: X, y, z: Z, yaw, clip: 'idle', t: 0.2, scale: sc, seed: 1 }); crowd.draw(m, { x: X, y: y + seat, z: Z, yaw, clip: d.mount ? 'ride' : u.fly && !drag ? 'fly' : 'idle', t: 0.2, scale: sc, seed: 1 }); } }; }]);
  for (const k of Object.keys(TROOPS)) who('unit', k, TROOPS[k as 'hero'] as never); for (const k of Object.keys(FOES)) who('foe', k, FOES[k as 'orc'] as never); who('unit', 'mason', { model: 'worker' });
  const [a, b] = part.split('-').map(Number), out: Record<string, string> = {}, S = 640, rt = new THREE.WebGLRenderTarget(S, S, { type: THREE.FloatType, samples: 4 }), cam = new THREE.PerspectiveCamera(22, 1, 0.5, 900), w = window as unknown as Record<string, unknown>;
  const aces = (x: number) => { x *= 0.92; return Math.min(1, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)); }, srgb = (x: number) => (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);
  for (const [name, make] of /^\d/.test(part) ? list.slice(a, b) : list.filter(([k]) => part.split(',').includes(k))) {
    const things = (art as unknown as { things: Set<Parameters<CastleArt['remove']>[0]> }).things; for (const t of [...things]) art.remove(t); const o = make(); for (const t of things) art.set(t, { built: 1 });
    const R = Math.hypot(o.w * 0.62, o.h * 0.55) * 1.02, yaw = o.yaw ?? 0.62, pitch = o.pitch ?? 0.3, at = new THREE.Vector3(X, (o.y ?? 0) + o.h * 0.5, Z), D = R / Math.sin((11 * Math.PI) / 180); Object.assign(st.rig.want, { x: X, z: Z, dist: Math.max(30, o.h * 2.2), yaw, pitch: 0.5 }); st.rig.jump();
    for (let i = 0; i < 2; i++) { st.lights.begin(); art.update(0.03); crowd.begin(); o.people?.(); crowd.end(); st.frame(0.03, 0.03); }
    for (const c of st.scene.children) if (c === st.fx.mesh) c.visible = false; U.uFog.value.x = 0; U.uNight.value = 0; cam.layers.enable(1); cam.position.set(at.x + Math.sin(yaw) * Math.cos(pitch) * D, at.y + Math.sin(pitch) * D, at.z + Math.cos(yaw) * Math.cos(pitch) * D); cam.lookAt(at); cam.updateMatrixWorld();
    const ren = st.renderer; ren.setRenderTarget(rt); ren.setClearColor(0x000000, 0); ren.clear(); ren.render(st.scene, cam); const px = new Float32Array(S * S * 4); ren.readRenderTargetPixels(rt, 0, 0, S, S, px); ren.setRenderTarget(null);
    const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!, im = g.createImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4, j = ((S - 1 - y) * S + x) * 4, al = Math.min(1, px[i + 3]); for (let q = 0; q < 3; q++) im.data[j + q] = srgb(aces(Math.max(0, px[i + q]) / Math.max(al, 1e-3) * 1.15)) * 255; im.data[j + 3] = al * 255; } g.putImageData(im, 0, 0);
    // trim to what is there
    let x0 = S, x1 = 0, y0 = S, y1 = 0; for (let y = 0; y < S; y += 2) for (let x = 0; x < S; x += 2) if (im.data[(y * S + x) * 4 + 3] > 20) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const unit = name.startsWith('unit') || (name.startsWith('foe') && y1 > S - 6), q = Math.max(x1 - x0, y1 - y0) + 8, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, k = document.createElement('canvas'); k.width = k.height = 192; const kg = k.getContext('2d')!; kg.imageSmoothingQuality = 'high'; const side = unit ? Math.min(q, S) : q, sy = unit ? Math.max(0, y0 - 6) : cy - q / 2; kg.drawImage(c, cx - side / 2, sy, side, side, 0, 0, 192, 192); out[name] = k.toDataURL('image/webp', 0.86);
  }
  w.out = out; w.total = list.length; w.ready = true;
}
