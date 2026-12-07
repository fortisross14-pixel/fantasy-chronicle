import { memo, useMemo, useState } from 'react';
import { CITIES, CITY_DEF, FACTION, FACTIONS, FOUND, LANDS, PROV_SIZE, HERO_CLASSES, LAIRS, MAP, MAP_H, MAP_W, RACES, RES, SETTLERS, SITES, SITE_KIND, UNIT, RACE_IDS, ROADS, SAVAGE_COLOR, isSite, ownerColor, ownerName } from '../game/data';
import {
  armiesAt, armyPos, exposure, kindsOf, lairOf, deploy, deployBlock, deployNodes, raidOdds, spireShare, postKind, provSize, foundBlock, foundOutpost, postCap, settlerWalk, siteYield, sitesOf, stationReg, supplied, townsOf, unstationReg, armyPower, attackLair, friendly, travelSecs, LAIR_MARCH, cityHasWalls, clock, costText, defenders, defencePower, goals, moveTargets, orderMove, peaceCost, regsPower, suePeace,
  type Army, type Game,
} from '../game/state';
import { ART } from './art';
import { provinceCells } from '../game/geo';
import { sfx } from './audio';
import { ICON_PATH, Icon } from './Icon';
import { act } from './store';
import { PanZoom } from './PanZoom';

// deterministic random for the map art
function rng(seed: number) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
}

function landPath(): string {
  const pts: [number, number][] = [];
  const N = 96, a = 745, b = 455;
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2;
    const c = Math.cos(t), s = Math.sin(t);
    const r = 1 / Math.pow(Math.pow(Math.abs(c / a), 4) + Math.pow(Math.abs(s / b), 4), 0.25);
    const k = 1 + 0.045 * Math.sin(3 * t + 1) + 0.035 * Math.sin(7 * t + 2) + 0.022 * Math.sin(13 * t) + 0.012 * Math.sin(29 * t + 4);
    pts.push([800 + c * r * k, 500 + s * r * k]);
  }
  let d = '';
  for (let i = 0; i < N; i++) {
    const p = pts[i], q = pts[(i + 1) % N];
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    d += i === 0 ? `M${mx.toFixed(1)},${my.toFixed(1)}` : '';
    const n = pts[(i + 2) % N];
    d += `Q${q[0].toFixed(1)},${q[1].toFixed(1)} ${((q[0] + n[0]) / 2).toFixed(1)},${((q[1] + n[1]) / 2).toFixed(1)}`;
  }
  return d + 'Z';
}

const ZONES = [
  { k: 'forest', x: 270, y: 290, rx: 300, ry: 250, c: '#5d9152' },
  { k: 'forest', x: 170, y: 590, rx: 190, ry: 170, c: '#5d9152' },
  { k: 'mountain', x: 960, y: 230, rx: 340, ry: 170, c: '#a7a59a' },
  { k: 'snow', x: 640, y: 80, rx: 360, ry: 120, c: '#eef3f6' },
  { k: 'desert', x: 1430, y: 390, rx: 200, ry: 190, c: '#e2c784' },
  { k: 'badlands', x: 1230, y: 610, rx: 270, ry: 170, c: '#c29668' },
  { k: 'swamp', x: 980, y: 810, rx: 220, ry: 120, c: '#78906a' },
];

function roadPath(a: string, b: string): string {
  const A = CITY_DEF[a], B = CITY_DEF[b];
  const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
  const dx = B.x - A.x, dy = B.y - A.y;
  const k = (((A.x * 7 + B.y * 3) % 5) - 2) * 0.035;
  return `M${A.x},${A.y} Q${mx - dy * k},${my + dx * k} ${B.x},${B.y}`;
}

const MapArt = memo(function MapArt({ on }: { on: string }) {
  const used = new Set(on.split(','));
  const roads = ROADS.filter(([a, b]) => used.has(a) && used.has(b));
  const art = useMemo(() => {
    const r = rng(7);
    const land = landPath();
    const glyphs: { x: number; y: number; k: string; s: number }[] = [];
    const nearCity = (x: number, y: number) => [...CITIES, ...LANDS].some((c) => Math.hypot(c.x - x, c.y - y) < 52);
    for (const z of ZONES) {
      const n = z.k === 'forest' ? 150 : z.k === 'mountain' ? 70 : z.k === 'snow' ? 40 : 34;
      for (let i = 0; i < n; i++) {
        const a = r() * 6.283, d = Math.sqrt(r()) * 0.92;
        const x = z.x + Math.cos(a) * z.rx * d, y = z.y + Math.sin(a) * z.ry * d;
        if (x < 90 || x > 1510 || y < 70 || y > 930 || nearCity(x, y)) continue;
        glyphs.push({ x, y, k: z.k, s: 0.75 + r() * 0.6 });
      }
    }
    for (let i = 0; i < 60; i++) {
      const x = 200 + r() * 1200, y = 380 + r() * 420;
      if (!nearCity(x, y) && !ZONES.some((z) => ((x - z.x) / z.rx) ** 2 + ((y - z.y) / z.ry) ** 2 < 1)) glyphs.push({ x, y, k: 'grass', s: 0.8 + r() * 0.5 });
    }
    glyphs.sort((p, q) => p.y - q.y);
    const waves: { x: number; y: number }[] = [];
    for (let i = 0; i < 90; i++) waves.push({ x: r() * MAP_W, y: r() * MAP_H });
    return { land, glyphs, waves };
  }, []);

  return (
    <svg className="map-art" viewBox={`0 0 ${MAP_W} ${MAP_H}`} preserveAspectRatio="none">
      <defs>
        <radialGradient id="sea" cx="50%" cy="50%" r="75%">
          <stop offset="0" stopColor="#7fb7c9" /><stop offset="0.6" stopColor="#4f8fae" /><stop offset="1" stopColor="#2f6488" />
        </radialGradient>
        <clipPath id="landclip"><path d={art.land} /></clipPath>
        <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="38" /></filter>
        <filter id="paper"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" /><feColorMatrix values="0 0 0 0 0.35  0 0 0 0 0.27  0 0 0 0 0.15  0 0 0 0.16 0" /></filter>
        <filter id="shore" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="14" /></filter>
      </defs>
      <rect width={MAP_W} height={MAP_H} fill="url(#sea)" />
      {art.waves.map((w, i) => <path key={i} d={`M${w.x},${w.y} q8,-7 16,0 q8,7 16,0`} fill="none" stroke="#d6ecf2" strokeOpacity="0.35" strokeWidth="2" />)}
      <path d={art.land} fill="#bfe3ea" opacity="0.55" filter="url(#shore)" transform="translate(800 500) scale(1.035) translate(-800 -500)" />
      <path d={art.land} fill="#b4c97e" stroke="#5d5234" strokeWidth="5" strokeLinejoin="round" />
      <g clipPath="url(#landclip)">
        <g filter="url(#soft)">
          {ZONES.map((z, i) => <ellipse key={i} cx={z.x} cy={z.y} rx={z.rx} ry={z.ry} fill={z.c} opacity="0.95" />)}
        </g>
        <path d={art.land} fill="none" stroke="#f1e3b4" strokeOpacity="0.5" strokeWidth="26" />
        <path d="M640,150 C700,260 600,360 660,470 S600,700 640,810" fill="none" stroke="#6aa9c9" strokeWidth="7" strokeLinecap="round" opacity="0.8" />
        <path d="M1130,190 C1100,330 1180,420 1100,560 S1000,700 980,790" fill="none" stroke="#6aa9c9" strokeWidth="6" strokeLinecap="round" opacity="0.8" />
        {art.glyphs.map((g, i) => {
          const t = `translate(${g.x.toFixed(0)} ${g.y.toFixed(0)}) scale(${g.s.toFixed(2)})`;
          if (g.k === 'forest') return <g key={i} transform={t}><path d="M0,-20 L10,2 L-10,2 Z" fill="#2f6a3c" /><path d="M0,-20 L10,2 L0,2 Z" fill="#3f8349" /><rect x="-1.5" y="2" width="3" height="5" fill="#5b4028" /></g>;
          if (g.k === 'mountain') return <g key={i} transform={t}><path d="M-22,10 L0,-28 L22,10 Z" fill="#7d7b74" /><path d="M0,-28 L22,10 L4,10 Z" fill="#9e9c94" /><path d="M-6,-17 L0,-28 L7,-16 L2,-12 L-2,-15 Z" fill="#f4f6f7" /></g>;
          if (g.k === 'snow') return <g key={i} transform={t}><path d="M-18,8 L0,-22 L18,8 Z" fill="#c9d5dd" /><path d="M0,-22 L18,8 L3,8 Z" fill="#f6f9fb" /></g>;
          if (g.k === 'desert') return <path key={i} transform={t} d="M-18,4 Q-6,-10 6,0 Q14,-6 22,4" fill="none" stroke="#b9954f" strokeWidth="2.5" strokeLinecap="round" />;
          if (g.k === 'badlands') return <g key={i} transform={t}><path d="M-14,8 L-8,-10 L6,-12 L14,8 Z" fill="#9a6b47" /><path d="M6,-12 L14,8 L4,8 Z" fill="#b5855c" /></g>;
          if (g.k === 'swamp') return <g key={i} transform={t}><ellipse cx="0" cy="4" rx="12" ry="4" fill="#4f7f86" opacity="0.7" /><path d="M-4,4 v-10 M0,4 v-13 M4,4 v-9" stroke="#3f5c3a" strokeWidth="2" /></g>;
          return <path key={i} transform={t} d="M-6,3 q3,-8 6,0 q3,-8 6,0" fill="none" stroke="#7f9a55" strokeWidth="2" />;
        })}
      </g>
      {roads.map(([a, b]) => <path key={a + b} d={roadPath(a, b)} fill="none" stroke="#f3e2b8" strokeWidth="9" strokeOpacity="0.55" strokeLinecap="round" />)}
      {roads.map(([a, b]) => <path key={a + b + 'd'} d={roadPath(a, b)} fill="none" stroke="#7a5a36" strokeWidth="3.5" strokeDasharray="12 9" strokeLinecap="round" />)}
      <rect width={MAP_W} height={MAP_H} filter="url(#paper)" opacity="0.9" style={{ mixBlendMode: 'multiply' }} />
      <g transform="translate(1480 880)" opacity="0.85">
        <circle r="46" fill="#f1e3b4" fillOpacity="0.5" stroke="#5d5234" strokeWidth="3" />
        <path d="M0,-40 L8,0 L0,40 L-8,0 Z" fill="#5d5234" /><path d="M-40,0 L0,-8 L40,0 L0,8 Z" fill="#8a7a50" />
        <text y="-52" textAnchor="middle" fontFamily="Cinzel,serif" fontSize="22" fontWeight="700" fill="#3d3420">N</text>
      </g>
      <text x="800" y="968" textAnchor="middle" fontFamily="Cinzel,serif" fontSize="30" fontWeight="700" fill="#f4ead0" opacity="0.8" letterSpacing="10">THE REALMS OF VALDRIS</text>
    </svg>
  );
});

export function MapView({ g, selCity, selArmy, onSelCity, onSelArmy, onEnterCity, onEnterPost, onDiplomacy }: {
  g: Game; selCity: string | null; selArmy: number | null;
  onSelCity: (id: string | null) => void; onSelArmy: (id: number | null) => void; onEnterCity: () => void; onEnterPost: (id: string) => void; onDiplomacy: () => void;
}) {
  const [selLair, setSelLair] = useState<string | null>(null);
  const army = g.armies.find((a) => a.id === selArmy && a.owner === 'player') ?? null;
  const targets = army ? moveTargets(g, army) : [];
  const city = selCity ? g.cities[selCity] : null;
  const home = CITY_DEF[g.home];
  const lairs = [...LAIRS.filter((l) => g.lairs[l.id]), ...(g.lairs.spire ? [lairOf(g, 'spire')] : [])];
  const raidIn = g.raid.next - g.t;
  const from = lairOf(g, g.raid.from);
  const cells = provinceCells(Object.keys(g.cities));

  const stationed: Record<string, number> = {};
  const tokens = g.armies.filter((a) => a.owner !== 'savage').map((a) => {
    const quest = a.quest ? lairOf(g, a.quest) : (a.away ?? 0) > g.t ? null : undefined;
    if (quest) return { a, x: quest.x + 30, y: quest.y - 30 };
    const p = armyPos(a);
    let ox = 0;
    if (!a.path.length) { const n = (stationed[a.at] = (stationed[a.at] ?? 0) + 1); ox = (n - 1) * 46; }
    return { a, x: p.x + ox + (a.path.length ? 0 : 34), y: p.y - (a.path.length ? 0 : 34) };
  });
  // raiders are seen on the road for the last 40 seconds
  const raidK = from && g.lairs[from.id]?.alive && raidIn < 40 ? 1 - Math.max(0, raidIn) / 40 : -1;

  return (
    <div className="map-wrap">
      <div className="map-stage">
        <div className="map-title">{MAP[g.mission].name}</div>
        <PanZoom w={MAP_W} h={MAP_H} fx={home.x} fy={home.y}>
        {ART.map ? <img className="map-art painted" src={`${import.meta.env.BASE_URL}art/map.webp`} alt="" draggable={false} /> : <MapArt on={Object.keys(g.cities).join(',')} />}
        <svg className="map-live" viewBox={`0 0 ${MAP_W} ${MAP_H}`} preserveAspectRatio="none" onClick={() => { onSelCity(null); onSelArmy(null); setSelLair(null); }}>
          <defs><clipPath id="provclip"><path d={LAND} /></clipPath></defs>
          <g clipPath="url(#provclip)">
            {Object.entries(cells).map(([id, d]) => {
              const ct = g.cities[id];
              const own = ct.owner, isT = targets.includes(id), sel = selCity === id;
              return (
                <path key={id} d={d} className={`prov ${isT ? 'target' : ''} ${sel ? 'sel' : ''}`}
                  style={{ fill: own === 'neutral' ? '#fff' : ownerColor(own), fillOpacity: own === 'neutral' ? 0.04 : own === 'player' ? 0.34 : 0.26 }}
                  onClick={(e) => { e.stopPropagation(); onSelCity(id); setSelLair(null); }} />
              );
            })}
          </g>
          {g.raid.warned && g.raid.target && g.cities[g.raid.target] && (() => {
            const T = CITY_DEF[g.raid.target];
            return (
              <g transform={`translate(${T.x} ${T.y})`} pointerEvents="none">
                <circle r="70" fill="none" stroke="#e0503c" strokeWidth="6" strokeDasharray="14 10" className="pulse" />
                <g transform="translate(0 -84)">
                  <path d="M-74,-16 H74 V14 H-74 Z" className="plate" style={{ stroke: '#e0503c' }} />
                  <text y="5" textAnchor="middle" className="city-label small" style={{ fill: '#ffb4a8' }}>Raid in {clock(Math.max(0, g.raid.next - g.t))}</text>
                </g>
              </g>
            );
          })()}
          {army && army.path.length > 0 && <path d={`M${armyPos(army).x},${armyPos(army).y} L${army.path.map((c) => `${CITY_DEF[c].x},${CITY_DEF[c].y}`).join(' L')}`} fill="none" stroke="#f3ead6" strokeWidth="5" strokeDasharray="2 12" strokeLinecap="round" className="march" />}
          {lairs.map((l) => {
            const alive = g.lairs[l.id].alive;
            if (l.id === 'spire') return (
              <g key={l.id} transform={`translate(${l.x} ${l.y})`} className="city-node" opacity={alive ? 1 : 0.45} onClick={(e) => { e.stopPropagation(); setSelLair(l.id); onSelCity(null); onSelArmy(null); }}>
                <circle r="64" fill="transparent" />
                {alive && <circle r="52" fill="#c03030" opacity="0.18" className="pulse" />}
                {selLair === l.id && <circle r="48" fill="none" stroke="#fff" strokeWidth="5" />}
                <path d="M-26,24 L-16,-20 L-8,-6 L0,-58 L8,-6 L16,-20 L26,24 Z" fill="#241826" stroke="#0c0810" strokeWidth="3" strokeLinejoin="round" />
                <path d="M-4,24 V10 a4,4 0 0 1 8,0 V24 Z" fill="#e05030" />
                <circle cx="0" cy="-30" r="4" fill="#ff6040" />
                <path d={`M${-(l.name.length * 5 + 14)},32 H${l.name.length * 5 + 14} V58 H${-(l.name.length * 5 + 14)} Z`} className="plate" style={{ stroke: '#c03030' }} />
                <text y="51" textAnchor="middle" className="city-label small">{alive ? `${l.name} · ${Math.round(spireShare(g) * 100)}%` : 'Razed'}</text>
              </g>
            );
            return (
              <g key={l.id} transform={`translate(${l.x} ${l.y})`} className="city-node" opacity={alive ? 1 : 0.45} onClick={(e) => { e.stopPropagation(); setSelLair(l.id); onSelCity(null); onSelArmy(null); }}>
                <circle r="46" fill="transparent" />
                {selLair === l.id && <circle r="34" fill="none" stroke="#fff" strokeWidth="5" />}
                <path d="M-22,14 L-12,-14 L-2,2 L8,-20 L22,14 Z" fill="#3a2a3a" stroke="#1c1420" strokeWidth="3" strokeLinejoin="round" />
                <path d="M-6,14 V4 a6,6 0 0 1 12,0 V14 Z" fill="#12090f" />
                {alive && <path d="M8,-20 V-40 H26 L21,-34 L26,-28 H8" fill={SAVAGE_COLOR} stroke="#1c1420" strokeWidth="2" />}
                <path d={`M${-(l.name.length * 4.6 + 12)},26 H${l.name.length * 4.6 + 12} V50 H${-(l.name.length * 4.6 + 12)} Z`} className="plate" style={{ stroke: '#8a63b8' }} />
                <text y="44" textAnchor="middle" className="city-label small">{alive ? l.name : 'Burnt lair'}</text>
              </g>
            );
          })}
          {LANDS.filter((c) => g.cities[c.id]).map((c) => {
            const ct = g.cities[c.id], kinds = kindsOf(c.id);
            const col = ct.owner === 'neutral' ? '#e9dfc4' : ownerColor(ct.owner);
            const bl = ct.post?.town.bl ?? [], slots = bl.length;
            const danger = ct.owner === 'player' && exposure(g, c.id).level === 'danger';
            return (
              <g key={c.id} transform={`translate(${c.x} ${c.y})`} className="city-node" onClick={(e) => { e.stopPropagation(); onSelCity(c.id); setSelLair(null); }}>
                <circle r="40" fill="transparent" />

                {danger && <circle r="36" fill="none" stroke="#e0503c" strokeWidth="3" className="pulse" />}
                {ct.post && (postKind(ct) === 'town'
                  ? <g transform="translate(0 -30) scale(0.7)"><path d="M-18,12 V-4 H-12 V-9 H-7 V-4 H-3 V-16 H3 V-4 H7 V-9 H12 V-4 H18 V12 Z" fill="#efe6d0" stroke="#3d3420" strokeWidth="2.5" /><path d="M0,-16 V-32 H14 L10,-27 L14,-22 H0 Z" fill={col} stroke="#3d3420" strokeWidth="2" /></g>
                  : <g transform="translate(0 -28)"><path d="M-9,8 V-2 L0,-10 L9,-2 V8 Z" fill="#c8a97a" stroke="#3d3420" strokeWidth="2" /><path d="M0,-10 V-22 H10 L7,-18 L10,-14 H0" fill={col} stroke="#3d3420" strokeWidth="1.5" /></g>)}
                {kinds.map((k, i) => (
                  <g key={k} transform={`translate(${(i - (kinds.length - 1) / 2) * 34} 0)`}>
                    <circle r="16" fill="#0c181e" stroke={col} strokeWidth={ct.owner === 'neutral' ? 2 : 3.5} strokeDasharray={ct.owner === 'neutral' ? '4 3' : undefined} />
                    <path d={ICON_PATH[SITE_KIND[k].res]} transform="translate(-9.6 -9.6) scale(0.8)" fill={ct.owner === 'neutral' ? '#cdb074' : '#f3ead6'} fillRule="evenodd" />
                  </g>
                ))}
                {slots > 0 && Array.from({ length: slots }, (_, i) => <rect key={i} x={-((slots * 9) / 2) + i * 9 + 1} y="20" width="7" height="7" rx="1.5" fill={bl[i].left ? '#0c181e' : col} stroke="#cdb074" strokeWidth="1" />)}
                <g transform={`translate(0 ${slots ? 42 : 34})`}>
                  <path d={`M${-(c.name.length * 4.4 + 10)},-11 H${c.name.length * 4.4 + 10} V9 H${-(c.name.length * 4.4 + 10)} Z`} className="plate" style={{ opacity: 0.85 }} />
                  <text y="4" textAnchor="middle" className="city-label small site-label">{c.name}{(c.size ?? 'medium') !== 'medium' ? ` · ${PROV_SIZE[c.size!].name}` : ''}</text>
                </g>
              </g>
            );
          })}
          {CITIES.filter((c) => g.cities[c.id] && !isSite(c.id)).map((c) => {
            const ct = g.cities[c.id];
            const col = ownerColor(ct.owner);
            const capital = FACTIONS.some((f) => CITY_DEF[c.id].owner === f.id && !g.factions[f.id].absent) || c.id === g.home;
            const isTarget = targets.includes(c.id);
            const sc = capital ? 1.25 : 1;
            return (
              <g key={c.id} transform={`translate(${c.x} ${c.y})`} className="city-node" onClick={(e) => { e.stopPropagation(); onSelCity(c.id); setSelLair(null); }}>
                <circle r="58" fill="transparent" />
                {isTarget && <circle r="44" fill="none" stroke={ct.owner === 'player' ? '#fff' : '#ffdf6a'} strokeWidth="5" strokeDasharray="10 8" className="pulse" />}
                {selCity === c.id && <circle r="40" fill="none" stroke="#fff" strokeWidth="5" />}
                <g transform={`scale(${sc})`}>
                  <ellipse cx="0" cy="16" rx="30" ry="9" fill="#000" opacity="0.25" />
                  <path d="M-24,16 V-6 H-16 V-12 H-10 V-6 H-4 V-22 H4 V-6 H10 V-12 H16 V-6 H24 V16 Z" fill="#efe6d0" stroke="#3d3420" strokeWidth="2.5" strokeLinejoin="round" />
                  <path d="M-5,16 V4 a5,5 0 0 1 10,0 V16 Z" fill="#3d3420" />
                  <path d="M0,-22 V-46" stroke="#3d3420" strokeWidth="2.5" />
                  <path d="M0,-46 H22 L16,-39 L22,-32 H0 Z" fill={col} stroke="#3d3420" strokeWidth="2" />
                  {capital && <path d="M0,-58 l3,6 6,1 -4.5,4 1,6 -5.5,-3 -5.5,3 1,-6 -4.5,-4 6,-1 Z" fill="#ffd45a" stroke="#3d3420" strokeWidth="1.5" />}
                </g>
                <g transform="translate(0 50)">
                  <path d={`M${-(c.name.length * 6.2 + 26)},-15 H${c.name.length * 6.2 + 18} l8,8 V15 H${-(c.name.length * 6.2 + 18)} l-8,-8 Z`} className="plate" />
                  <path d={`M${-(c.name.length * 6.2 + 16)},-9 h14 v10 l-7,7 l-7,-7 Z`} fill={col} stroke="#0c181e" strokeWidth="1" />
                  <text x="8" y="7" textAnchor="middle" className="city-label">{c.name}</text>
                </g>
              </g>
            );
          })}
          {raidK >= 0 && from && (
            <g transform={`translate(${from.x + (home.x - from.x) * raidK} ${from.y + (home.y - from.y) * raidK})`}>
              <path d="M-17,-19 H17 V2 Q17,16 0,23 Q-17,16 -17,2 Z" fill={SAVAGE_COLOR} stroke="#1c1710" strokeWidth="3" className="pulse" />
              <path d="M0,-10 a9,8 0 0 1 9,8 c0,3 -1,5 -3,6 v4 h-12 v-4 c-2,-1 -3,-3 -3,-6 a9,8 0 0 1 9,-8 Z" fill="#f3ead6" /><circle cx="-3.500" cy="-1" r="2.200" fill="#2a1a3a" /><circle cx="3.500" cy="-1" r="2.200" fill="#2a1a3a" />
            </g>
          )}
          {tokens.map(({ a, x, y }) => (
            <g key={a.id} className="army-token" style={{ transform: `translate(${x}px, ${y}px)` }} onClick={(e) => { e.stopPropagation(); setSelLair(null); if (a.owner === 'player') { onSelArmy(a.id); onSelCity(null); } else onSelCity(a.path.length ? null : a.at); }}>
              <circle r="30" fill="transparent" />
              {selArmy === a.id && <circle r="27" fill="none" stroke="#fff" strokeWidth="4" />}
              <path d="M-17,-19 H17 V2 Q17,16 0,23 Q-17,16 -17,2 Z" fill={ownerColor(a.owner)} stroke="#1c1710" strokeWidth="3" />
              <path d="M0,-11 l3,7 7,1 -5,5 1,8 -6,-4 -6,4 1,-8 -5,-5 7,-1 Z" fill="#f3ead6" opacity="0.95" />
            </g>
          ))}
        </svg>
        </PanZoom>
      </div>

      <aside className="side">
        {selLair && <LairCard g={g} id={selLair} />}
        {army && !city && !selLair && <ArmyCard army={army} />}
        {army && city && targets.includes(city.id) && city.id !== army.at && (
          <MarchCard g={g} army={army} cityId={city.id} onDone={() => { onSelArmy(null); onSelCity(null); }} />
        )}
        {city && (isSite(city.id) ? <SiteCard g={g} id={city.id} onEnter={() => onEnterPost(city.id)} onSelArmy={(id) => { onSelArmy(id); onSelCity(null); }} /> : <CityCard g={g} cityId={city.id} onEnter={onEnterCity} onSelArmy={(id) => { onSelArmy(id); onSelCity(null); }} />)}
        {!army && !city && !selLair && <Overview g={g} onDiplomacy={onDiplomacy} />}
      </aside>
    </div>
  );
}

function fmt(n: number) { return Math.round(n).toLocaleString(); }
const LAND = landPath();
const yieldText = (out: Partial<Record<string, number>>) => Object.entries(out).filter(([, v]) => (v ?? 0) >= 0.5).map(([r, v]) => `+${Math.round(v!)} ${r}`).join(' · ') || 'nothing yet';
const kindNames = (id: string) => kindsOf(id).map((k) => SITE_KIND[k].name.toLowerCase()).join(' and ');

function LairCard({ g, id }: { g: Game; id: string }) {
  const l = lairOf(g, id), st = g.lairs[id];
  const spire = id === 'spire';
  const men = st.guards.reduce((s, r) => s + r.men, 0);
  const armies = armiesAt(g, g.home, 'player').filter((a) => a.regs.length);
  const out = g.armies.find((a) => a.owner === 'player' && a.quest === id);
  return (
    <div className="card accent">
      <span className="eyebrow" style={{ color: spire ? '#ff8a70' : '#c9a0ff' }}>{spire ? `Raider stronghold · ${Math.round(spireShare(g) * 100)}% strength` : 'Raider lair'}</span>
      <h3>{l.name}</h3>
      {st.alive ? (
        <>
          <div className="big-row"><b>{fmt(men)}</b><span>savages guard it</span></div>
          <p className="hint">{spire ? 'Every raid now comes from here. Each battle here shrinks the raids it sends; razing it wins the map.' : 'Raids come from here. It grows stronger the longer it stands.'}</p>
          <p className="dim">The army marches out for about {LAIR_MARCH} seconds, fights, then takes about 25 seconds to return. Your city has only its garrison and towers meanwhile.</p>
          {armies.map((a) => {
            const mine = armyPower(a), theirs = regsPower(st.guards);
            return <button key={a.id} className="primary big" onClick={() => { const e = act((gg) => attackLair(gg, a, id)); if (e) window.alert(e); else sfx('march'); }}>Attack with {a.hero.name} · {mine > theirs * 1.4 ? 'strong odds' : mine > theirs * 0.9 ? 'even fight' : 'poor odds'}</button>;
          })}
          {out && <p className="warn">{out.hero.name} is on the march here: {clock(Math.max(0, (out.away ?? 0) - g.t))}.</p>}
          {!armies.length && !out && <p className="warn">You need an army with soldiers in your capital.</p>}
        </>
      ) : <p className="hint">{spire ? 'Razed.' : `Burnt out. Savages return in ${clock(Math.max(0, (st.regrow ?? 0) - g.t))}.`}</p>}
    </div>
  );
}

function ArmyCard({ army }: { army: Army }) {
  const men = army.regs.reduce((s, r) => s + r.men, 0);
  return (
    <div className="card">
      <span className="eyebrow">Your army</span>
      <h3>{army.hero.name}</h3>
      <div className="big-row"><b>{fmt(men)}</b><span>soldiers in {army.regs.length} regiments</span></div>
      <p className="hint">{army.quest ? 'On the march to the lair.' : army.path.length ? `Marching to ${CITY_DEF[army.path[army.path.length - 1]].name}.` : army.regs.length ? 'Tap a ringed city to march there, or a lair to attack it.' : 'No soldiers yet. Recruit in your city.'}</p>
      {army.hero.wounded > 0 && <p className="warn">The hero is wounded.</p>}
      <span className="dim">Strength {fmt(armyPower(army))} · at {CITY_DEF[army.at].name}</span>
    </div>
  );
}

function MarchCard({ g, army, cityId, onDone }: { g: Game; army: Army; cityId: string; onDone: () => void }) {
  const city = g.cities[cityId];
  const own = city.owner === 'player', ally = !own && friendly(g, 'player', cityId);
  const mine = armyPower(army), theirs = defencePower(g, cityId);
  const odds = mine > theirs * 1.4 ? 'Strong odds' : mine > theirs * 0.9 ? 'Even fight' : 'Poor odds';
  const f = g.factions[city.owner];
  const secs = travelSecs(g, army, cityId);
  const field = !own && !ally && armiesAt(g, cityId, city.owner).some((a) => a.regs.length) && city.garrison.length > 0;
  const walls = cityHasWalls(g, city);
  return (
    <div className="card accent">
      <span className="eyebrow">{own ? 'March' : ally ? 'Allied passage' : isSite(cityId) && city.owner === 'neutral' && !theirs ? 'Enter the province' : 'Attack'}</span>
      <h3>{CITY_DEF[cityId].name}</h3>
      <div className="rows">
        <div><Icon n="army" size={18} /><span>Arrives in {Number.isFinite(secs) ? clock(secs) : '—'}</span><em>at normal speed</em></div>
        {!own && !ally && <div><Icon n="shield" size={18} /><span>{field ? 'Field battle, then the walls' : walls ? 'Siege: break a gate' : 'Straight assault'}</span><em>{ownerName(city.owner)}</em></div>}
        {!own && !ally && !isSite(cityId) && <div><Icon n="gold" size={18} /><span>{costText(CITY_DEF[cityId].tribute)} a minute</span><em>if taken</em></div>}
        {!own && !ally && isSite(cityId) && <div><Icon n={SITE_KIND[CITY_DEF[cityId].site!].res} size={18} /><span>{kindNames(cityId)}</span><em>{city.post ? `${city.post.town.bl.length} buildings stand` : 'empty land'}</em></div>}
      </div>
      {ally && <p className="hint">Your ally's town. You may pass through, stand here and refill your ranks.</p>}
      {!own && !ally && <div className="versus"><div><b>{fmt(mine)}</b><span>you</span></div><i>vs</i><div><b>{fmt(theirs)}</b><span>them</span></div></div>}
      {!own && !ally && <p className={mine > theirs * 0.9 ? 'hint' : 'warn'}>{odds}</p>}
      {!own && !ally && f && !f.war && <p className="warn">This starts a war with the {FACTION[city.owner].name}.</p>}
      <button className="primary big" disabled={!own && !ally && army.regs.length === 0} onClick={() => { act((gg) => orderMove(gg, army, cityId)); sfx('march'); onDone(); }}>{own || ally ? 'March here' : 'March army'}</button>
    </div>
  );
}

function CityCard({ g, cityId, onEnter, onSelArmy }: { g: Game; cityId: string; onEnter: () => void; onSelArmy: (id: number) => void }) {
  const city = g.cities[cityId], def = CITY_DEF[cityId];
  const d = defenders(g, cityId);
  const men = d.regs.reduce((s, r) => s + r.men, 0);
  const likes = [...RACE_IDS].sort((a, b) => def.bias[b] - def.bias[a]).slice(0, 2).map((r) => RACES[r].plural).join(' and ');
  const f = g.factions[city.owner];
  const myArmies = armiesAt(g, cityId, 'player');
  const home = cityId === g.home;
  return (
    <div className="card">
      <h3>{def.name}</h3>
      <span className="eyebrow" style={{ color: city.owner === 'neutral' ? undefined : ownerColor(city.owner) }}>{home ? 'Your capital' : city.owner === 'neutral' ? 'Free town' : city.owner === 'player' ? 'Your tributary' : f?.team === 0 ? `${ownerName(city.owner)} · ally` : ownerName(city.owner)}</span>
      <div className="big-row"><b>{fmt(men)}</b><span>defenders{cityHasWalls(g, city) ? ' behind walls' : ''}</span></div>
      {home ? <p className="hint">{likes} feel at home here.</p> : (
        <div className="rows">
          {RES.filter((r) => def.tribute[r]).map((r) => <div key={r}><Icon n={r} size={20} /><span>{def.tribute[r]} {r} a minute</span><em>{city.owner === 'player' ? 'tribute' : 'if taken'}</em></div>)}
        </div>
      )}
      {home && <button className="primary big" onClick={onEnter}>Go to the city</button>}
      {myArmies.map((a) => <button key={a.id} className="big" onClick={() => onSelArmy(a.id)}><Icon n="army" size={18} />Move {a.hero.name}'s army</button>)}
      {city.owner === 'player' && <DeployPanel g={g} id={cityId} />}
      {f && f.alive && (
        <div className="sub">
          <span className={f.war ? 'warn' : 'dim'}>{f.war ? 'At war with you' : g.day <= f.truceUntil ? 'Truce in force' : 'At peace with you'}</span>
          {f.war && <button onClick={() => { const e = act((gg) => suePeace(gg, f.id)); if (e) window.alert(e); }}>Buy a truce · {peaceCost(g, f.id)} gold</button>}
        </div>
      )}
    </div>
  );
}

function Overview({ g, onDiplomacy }: { g: Game; onDiplomacy: () => void }) {
  const m = MAP[g.mission];
  const raidIn = g.raid.next - g.t;
  return (
    <>
      <div className="card accent">
        <span className="eyebrow">{m.kind} · {m.name}</span>
        {goals(g).map((s, i) => <p key={i} className={`goal ${s.done ? 'done' : ''}`}>{s.done ? '✔' : '○'} {s.text}</p>)}
        <span className="dim">Time bonus under {m.par} minutes · now {clock(g.t)}</span>
      </div>
      <div className="card">
        <span className="eyebrow" style={{ color: '#c9a0ff' }}>Savage raiders</span>
        {Number.isFinite(raidIn) ? <div className="big-row"><b className={raidIn < 60 ? 'bad' : ''}>{clock(Math.max(0, raidIn))}</b><span>to raid {g.raid.wave + 1}</span></div> : <p className="hint">Every lair is burnt. Raids resume when the savages return.</p>}
        {Number.isFinite(raidIn) && <div className="raidplan">{[...g.raid.plan.reduce((m, u) => m.set(u, (m.get(u) ?? 0) + 1), new Map<string, number>())].map(([u, n]) => <span key={u}><b>{n} ×</b> {UNIT[u].name}</span>)}</div>}
        <span className="dim">From {lairOf(g, g.raid.from)?.name ?? 'the wilds'} · {g.raid.won} beaten off · tap a lair to attack it</span>
      </div>
      <Territory g={g} />
      <div className="card">
        <span className="eyebrow">Other nations</span>
        {FACTIONS.filter((f) => !g.factions[f.id].absent).map((f) => {
          const st = g.factions[f.id];
          const n = townsOf(g, f.id).length, land = sitesOf(g, f.id).length;
          return (
            <div className="rival" key={f.id}>
              <i style={{ background: f.color }} />
              <div><b>{f.name}</b><span className={st.war ? 'warn' : 'dim'}>{!st.alive ? 'Destroyed' : `${n} ${n === 1 ? 'city' : 'cities'}${land ? `, ${land} land` : ''} · ${st.war ? 'at war' : st.ally ? 'your ally' : st.trade ? 'trading' : 'at peace'}`}</span></div>
            </div>
          );
        })}
        <button className="big" onClick={onDiplomacy}>Diplomacy</button>
      </div>
      <div className="card">
        <span className="eyebrow">Chronicle</span>
        {g.log.slice(-4).reverse().map((l) => <p key={l.id} className={`logline ${l.tone}`}>{l.text}</p>)}
      </div>
    </>
  );
}

const EXPO = { safe: ['Safe', 'dim'], watch: ['Guarded', 'hint'], danger: ['Exposed', 'warn'] } as const;

function Territory({ g }: { g: Game }) {
  const mine = sitesOf(g, 'player');
  const linked = supplied(g);
  return (
    <div className="card">
      <span className="eyebrow">Your provinces</span>
      {!mine.length && <p className="hint">Tap a free province next to yours and send settlers. Work its woods, rock or fields, or fill it with houses as a suburb that pays tax.</p>}
      {mine.map((c) => {
        const y = siteYield(g, c), ex = exposure(g, c.id), cut = !linked.has(c.id);
        return (
          <div className="rival" key={c.id}>
            <Icon n={SITE_KIND[CITY_DEF[c.id].site!].res} size={20} />
            <div><b>{CITY_DEF[c.id].name}</b><span className={cut ? 'warn' : EXPO[ex.level][1]}>{cut ? 'Cut off from the capital' : `${yieldText(y.out)} · ${EXPO[ex.level][0]}`}</span></div>
          </div>
        );
      })}
    </div>
  );
}

function SiteCard({ g, id, onEnter, onSelArmy }: { g: Game; id: string; onEnter: () => void; onSelArmy: (id: number) => void }) {
  const c = g.cities[id], def = CITY_DEF[id], k = SITE_KIND[def.site!];
  const mine = c.owner === 'player';
  const arms = armiesAt(g, id, 'player').filter((a) => !a.path.length);
  const err = (e: string | null | undefined) => { if (e) window.alert(e); else sfx('build'); };
  const head = (
    <>
      <span className="eyebrow" style={{ color: c.owner === 'neutral' ? undefined : ownerColor(c.owner) }}>Province · {mine ? 'yours' : c.owner === 'neutral' ? 'unclaimed' : ownerName(c.owner)}</span>
      <h3>{def.name}</h3>
    </>
  );
  if (!mine) {
    const men = defenders(g, id).regs.reduce((s, r) => s + r.men, 0);
    const sz = PROV_SIZE[provSize(id)];
    return (
      <div className="card accent">
        {head}
        <div className="rows">
          <div><Icon n="map" size={18} /><span>{sz.name} province</span><em>room for {sz.townHouses} town houses</em></div>
          <div><Icon n="wood" size={18} /><span>Wood and food anywhere</span><em>at {Math.round(0.6 * 100)}% where they are not the land's own</em></div>
          {kindsOf(id).map((kk) => <div key={kk}><Icon n={SITE_KIND[kk].res} size={18} /><span>{SITE_KIND[kk].name}</span><em>up to {SITE_KIND[kk].out} {SITE_KIND[kk].res} per {SITE_KIND[kk].gatherer.toLowerCase()}</em></div>)}
        </div>
        {c.owner === 'neutral' ? (
          <>
            {men > 0 && <p className="warn">{fmt(men)} wild folk hold it. Drive them out with an army.</p>}
            <span className="eyebrow">Found here</span>
            {(['town', 'outpost'] as const).map((k) => {
              const why = foundBlock(g, id, k), f = FOUND[k];
              return (
                <div key={k} className="found">
                  <button className={k === 'town' ? 'primary big' : 'big'} disabled={!!why} onClick={() => { const e = act((gg) => foundOutpost(gg, id, k)); err(e); if (!e) onEnter(); }}>
                    <b>{f.name}</b> · {f.settlers} settlers · {costText(f.cost)}
                  </button>
                  <span className="dim">{why ?? f.desc}</span>
                </div>
              );
            })}
            <p className="dim">The settlers walk for {clock(settlerWalk(g, id))}, then build what you lay out.</p>
          </>
        ) : <p className="hint">{fmt(men)} defenders. Take it with an army and its buildings are yours.</p>}
        {arms.map((a) => <button key={a.id} className="big" onClick={() => onSelArmy(a.id)}><Icon n="army" size={18} />Move {a.hero.name}'s army</button>)}
      </div>
    );
  }
  const post = c.post!;
  const y = siteYield(g, c), ex = exposure(g, id), cut = !supplied(g).has(id);
  const walking = g.t < post.arrive;
  return (
    <div className="card accent">
      {head}
      <div className="rows">
        <div><Icon n={k.res} size={18} /><span>{cut ? 'Nothing reaches the capital' : yieldText(y.out)}</span><em>{walking ? `arrive in ${clock(post.arrive - g.t)}` : y.builders ? 'building' : y.gatherers ? `${Math.round(y.staffed * 100)}% staffed` : 'nothing worked'}</em></div>
        <div><Icon n="people" size={18} /><span>{Math.floor(post.pop)} villagers</span><em>room for {postCap(c)}</em></div>
        <div><Icon n="shield" size={18} /><span>{EXPO[ex.level][0]}</span><em>{ex.who ? `${ex.who} ${fmt(ex.threat)} vs ${fmt(ex.guard)}` : 'no threat near'}</em></div>
      </div>
      {cut && <p className="warn">Cut off: link it to the capital with your own land or towns.</p>}
      {ex.level === 'danger' && <p className="warn">If they come, it burns. Leave a regiment here, or build a palisade and tower.</p>}
      <button className="primary big" onClick={onEnter}>Enter the province</button>
      {arms.map((a) => (
        <div key={a.id} className="sub">
          <span className="dim">{a.hero.name}'s army is here · guards {c.garrison.length}</span>
          {a.regs.length > 1 && <button onClick={() => err(act((gg) => { const A = gg.armies.find((x) => x.id === a.id)!; return stationReg(gg, A, A.regs[A.regs.length - 1]); }))}>Leave {UNIT[a.regs[a.regs.length - 1].unit].name} to guard</button>}
          {c.garrison.length > 0 && <button onClick={() => err(act((gg) => unstationReg(gg, gg.armies.find((x) => x.id === a.id)!, gg.cities[id].garrison[gg.cities[id].garrison.length - 1])))}>Take the guards back</button>}
          <button onClick={() => onSelArmy(a.id)}><Icon n="army" size={18} />Move army</button>
        </div>
      ))}
      <DeployPanel g={g} id={id} />
    </div>
  );
}

/** Troops stationed here, and sending them to any other barracks or guard post in twenty seconds. */
function DeployPanel({ g, id }: { g: Game; id: string }) {
  const [to, setTo] = useState<string>('');
  const c = g.cities[id], nodes = deployNodes(g), here = nodes.includes(id);
  const others = nodes.filter((n) => n !== id);
  const target = to && others.includes(to) ? to : g.raid.warned && g.raid.target && others.includes(g.raid.target) ? g.raid.target : others[0] ?? '';
  const coming = g.transit.filter((t) => t.to === id), leaving = g.transit.filter((t) => t.from === id);
  const warn = g.raid.warned && g.raid.target === id ? raidOdds(g) : null;
  return (
    <div className="sub deploy">
      <span className="eyebrow">Garrison · {c.garrison.length} regiment{c.garrison.length === 1 ? '' : 's'}{here ? ' · barracks or post' : ''}</span>
      {warn && <p className={warn.guard < warn.raid ? 'warn' : 'hint'}>Raid here in {clock(Math.max(0, g.raid.next - g.t))}: {fmt(warn.raid)} raiders against {fmt(warn.guard)}.</p>}
      {c.garrison.length > 0 && <span className="dim">{c.garrison.map((r) => `${UNIT[r.unit].name} ${r.men}`).join(' · ')}</span>}
      {coming.map((t) => <span key={t.id} className="dim">{t.regs.length} arriving from {CITY_DEF[t.from].name} in {clock(Math.max(0, t.at - g.t))}</span>)}
      {leaving.map((t) => <span key={t.id} className="dim">{t.regs.length} on the way to {CITY_DEF[t.to].name}: {clock(Math.max(0, t.at - g.t))}</span>)}
      {!here && <p className="dim">{id === g.home ? 'Build a barracks to send troops from here.' : 'Build a guard post or barracks here, and troops can be sent in from any other in 20 seconds.'}</p>}
      {here && c.garrison.length > 0 && others.length > 0 && (
        <div className="deploy-row">
          <select value={target} onChange={(e) => setTo(e.target.value)}>
            {others.map((n) => <option key={n} value={n}>{CITY_DEF[n].name}{g.raid.warned && g.raid.target === n ? ' (raid coming)' : ''}</option>)}
          </select>
          <button onClick={() => { const e = act((gg) => deploy(gg, id, target, 1)); if (e) window.alert(e); else sfx('march'); }}>Send 1</button>
          <button className="primary" onClick={() => { const e = act((gg) => deploy(gg, id, target)); if (e) window.alert(e); else sfx('march'); }}>Send all</button>
        </div>
      )}
      {here && others.length === 0 && <p className="dim">No other barracks or guard post to send them to yet.</p>}
    </div>
  );
}
