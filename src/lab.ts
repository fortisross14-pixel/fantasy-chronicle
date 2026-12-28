// Development bench: /?lab=<map>&hour=..&d=..&yaw=..&pitch=..&x=..&z=..&q=high   (not part of the published game)
import { MAPS } from './world/maps';
import { TIERS, type Tier } from './world/quality';
import { Stage } from './world/stage';
import { CastleArt } from './castle/art';
import { gateSpec, keepSpec, postSpec, towerSpec, wallSpec } from './castle/plan';
import { FEATURES, featureSpec, type FeatureKind } from './castle/plan';
import { Crowd, loadLibrary } from './units/crowd';
import type { TowerKind } from './castle/towers';
import { DEFAULT_STYLE } from './castle/mason';

export async function lab(root: HTMLElement) {
  const p = new URLSearchParams(location.search), n = (k: string, d: number) => Number(p.get(k) ?? d);
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;display:block';
  root.replaceWith(cv);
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
    if (k === 'keep') art.add(keepSpec(st.land, lv, x || 0, z || 0, ry || 0));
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
