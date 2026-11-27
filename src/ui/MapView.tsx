import { memo, useMemo } from 'react';
import { CITIES, CITY_DEF, FACTION, FACTIONS, HERO_CLASSES, MAP_H, MAP_W, RACES, RACE_IDS, ROADS, ownerColor, ownerName } from '../game/data';
import {
  armiesAt, armyPos, armyPower, cityHasWalls, defenders, defencePower, moveTargets, orderMove, peaceCost, regsPower, suePeace,
  type Army, type Game,
} from '../game/state';
import { sfx } from './audio';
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

const MapArt = memo(function MapArt() {
  const art = useMemo(() => {
    const r = rng(7);
    const land = landPath();
    const glyphs: { x: number; y: number; k: string; s: number }[] = [];
    const nearCity = (x: number, y: number) => CITIES.some((c) => Math.hypot(c.x - x, c.y - y) < 52);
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
      {ROADS.map(([a, b]) => <path key={a + b} d={roadPath(a, b)} fill="none" stroke="#f3e2b8" strokeWidth="9" strokeOpacity="0.55" strokeLinecap="round" />)}
      {ROADS.map(([a, b]) => <path key={a + b + 'd'} d={roadPath(a, b)} fill="none" stroke="#7a5a36" strokeWidth="3.5" strokeDasharray="12 9" strokeLinecap="round" />)}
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

export function MapView({ g, selCity, selArmy, onSelCity, onSelArmy, onEnterCity }: {
  g: Game; selCity: string | null; selArmy: number | null;
  onSelCity: (id: string | null) => void; onSelArmy: (id: number | null) => void; onEnterCity: (id: string) => void;
}) {
  const army = g.armies.find((a) => a.id === selArmy && a.owner === 'player') ?? null;
  const targets = army ? moveTargets(g, army) : [];
  const city = selCity ? g.cities[selCity] : null;
  const home = CITY_DEF[Object.values(g.cities).find((c) => c.owner === 'player')?.id ?? 'ashford'];

  const stationed: Record<string, number> = {};
  const tokens = g.armies.map((a) => {
    const p = armyPos(a);
    let ox = 0;
    if (!a.path.length) { const n = (stationed[a.at] = (stationed[a.at] ?? 0) + 1); ox = (n - 1) * 46; }
    return { a, x: p.x + ox + (a.path.length ? 0 : 34), y: p.y - (a.path.length ? 0 : 34) };
  });

  return (
    <div className="map-wrap">
      <div className="map-stage">
        <PanZoom w={MAP_W} h={MAP_H} fx={home.x} fy={home.y}>
        <MapArt />
        <svg className="map-live" viewBox={`0 0 ${MAP_W} ${MAP_H}`} preserveAspectRatio="none" onClick={() => { onSelCity(null); onSelArmy(null); }}>
          {army && army.path.length > 0 && <path d={`M${armyPos(army).x},${armyPos(army).y} L${army.path.map((c) => `${CITY_DEF[c].x},${CITY_DEF[c].y}`).join(' L')}`} fill="none" stroke="#fff" strokeWidth="5" strokeDasharray="4 10" strokeLinecap="round" />}
          {CITIES.map((c) => {
            const ct = g.cities[c.id];
            const col = ownerColor(ct.owner);
            const capital = FACTIONS.some((f) => CITY_DEF[c.id].owner === f.id);
            const isTarget = targets.includes(c.id);
            const s = capital || ct.owner === 'player' ? 1.2 : 1;
            return (
              <g key={c.id} transform={`translate(${c.x} ${c.y})`} className="city-node" onClick={(e) => { e.stopPropagation(); onSelCity(c.id); }}>
                <circle r="58" fill="transparent" />
                {isTarget && <circle r="44" fill="none" stroke={ct.owner === 'player' ? '#fff' : '#ffdf6a'} strokeWidth="5" strokeDasharray="10 8" className="pulse" />}
                {selCity === c.id && <circle r="40" fill="none" stroke="#fff" strokeWidth="5" />}
                <g transform={`scale(${s})`}>
                  <ellipse cx="0" cy="16" rx="30" ry="9" fill="#000" opacity="0.25" />
                  <path d="M-24,16 V-6 H-16 V-12 H-10 V-6 H-4 V-22 H4 V-6 H10 V-12 H16 V-6 H24 V16 Z" fill="#efe6d0" stroke="#3d3420" strokeWidth="2.5" strokeLinejoin="round" />
                  <path d="M-5,16 V4 a5,5 0 0 1 10,0 V16 Z" fill="#3d3420" />
                  <path d="M0,-22 V-46" stroke="#3d3420" strokeWidth="2.5" />
                  <path d="M0,-46 H22 L16,-39 L22,-32 H0 Z" fill={col} stroke="#3d3420" strokeWidth="2" />
                  {capital && <path d="M0,-58 l3,6 6,1 -4.5,4 1,6 -5.5,-3 -5.5,3 1,-6 -4.5,-4 6,-1 Z" fill="#ffd45a" stroke="#3d3420" strokeWidth="1.5" />}
                </g>
                <text y="44" textAnchor="middle" className="city-label">{c.name}</text>
              </g>
            );
          })}
          {tokens.map(({ a, x, y }) => (
            <g key={a.id} className="army-token" style={{ transform: `translate(${x}px, ${y}px)` }} onClick={(e) => { e.stopPropagation(); if (a.owner === 'player') { onSelArmy(a.id); onSelCity(null); } else onSelCity(a.path.length ? null : a.at); }}>
              <circle r="30" fill="transparent" />
              {selArmy === a.id && <circle r="27" fill="none" stroke="#fff" strokeWidth="4" />}
              <path d="M-17,-19 H17 V2 Q17,16 0,23 Q-17,16 -17,2 Z" fill={ownerColor(a.owner)} stroke="#1c1710" strokeWidth="3" />
              <text y="7" textAnchor="middle" fontSize="20">{HERO_CLASSES[a.hero.cls].glyph}</text>
            </g>
          ))}
        </svg>
        </PanZoom>
      </div>

      <aside className="side">
        {army && !city && <ArmyCard army={army} />}
        {army && city && targets.includes(city.id) && city.id !== army.at && (
          <MarchCard g={g} army={army} cityId={city.id} onDone={() => { onSelArmy(null); onSelCity(null); }} />
        )}
        {city && <CityCard g={g} cityId={city.id} onEnter={onEnterCity} onSelArmy={(id) => { onSelArmy(id); onSelCity(null); }} />}
        {!army && !city && <Overview g={g} />}
      </aside>
    </div>
  );
}

function fmt(n: number) { return Math.round(n).toLocaleString(); }

function ArmyCard({ army }: { army: Army }) {
  const men = army.regs.reduce((s, r) => s + r.men, 0);
  return (
    <div className="card">
      <span className="eyebrow">Your army</span>
      <h3>{HERO_CLASSES[army.hero.cls].glyph} {army.hero.name}</h3>
      <div className="big-row"><b>{fmt(men)}</b><span>soldiers in {army.regs.length} regiments</span></div>
      <p className="hint">{army.path.length ? `Marching to ${CITY_DEF[army.path[army.path.length - 1]].name}.` : army.regs.length ? 'Tap a ringed city to march there.' : 'No soldiers yet. Recruit in a city.'}</p>
      {army.hero.wounded > 0 && <p className="warn">Hero wounded: {army.hero.wounded} days.</p>}
      <span className="dim">Strength {fmt(armyPower(army))} · at {CITY_DEF[army.at].name}</span>
    </div>
  );
}

function MarchCard({ g, army, cityId, onDone }: { g: Game; army: Army; cityId: string; onDone: () => void }) {
  const city = g.cities[cityId];
  const own = city.owner === 'player';
  const mine = armyPower(army), theirs = defencePower(g, cityId);
  const odds = mine > theirs * 1.4 ? 'Strong odds' : mine > theirs * 0.9 ? 'Even fight' : 'Poor odds';
  const f = g.factions[city.owner];
  return (
    <div className="card accent">
      <span className="eyebrow">{own ? 'March' : 'Attack'}</span>
      <h3>{CITY_DEF[cityId].name}</h3>
      {!own && <div className="versus"><div><b>{fmt(mine)}</b><span>you</span></div><i>vs</i><div><b>{fmt(theirs)}</b><span>them</span></div></div>}
      {!own && <p className={mine > theirs * 0.9 ? 'hint' : 'warn'}>{odds}{cityHasWalls(city) ? ' · walled city' : ''}</p>}
      {!own && f && !f.war && <p className="warn">This starts a war with the {FACTION[city.owner].name}.</p>}
      <button className="primary big" disabled={!own && army.regs.length === 0} onClick={() => { act((gg) => orderMove(gg, army, cityId)); sfx('march'); onDone(); }}>{own ? 'March here' : 'Send the army'}</button>
    </div>
  );
}

function CityCard({ g, cityId, onEnter, onSelArmy }: { g: Game; cityId: string; onEnter: (id: string) => void; onSelArmy: (id: number) => void }) {
  const city = g.cities[cityId], def = CITY_DEF[cityId];
  const d = defenders(g, cityId);
  const men = d.regs.reduce((s, r) => s + r.men, 0);
  const likes = [...RACE_IDS].sort((a, b) => def.bias[b] - def.bias[a]).slice(0, 2).map((r) => RACES[r].plural).join(' and ');
  const f = g.factions[city.owner];
  const myArmies = armiesAt(g, cityId, 'player');
  return (
    <div className="card">
      <span className="eyebrow" style={{ color: ownerColor(city.owner) }}>{ownerName(city.owner)}</span>
      <h3>{def.name}</h3>
      <div className="big-row"><b>{fmt(men)}</b><span>defenders{cityHasWalls(city) ? ' behind walls' : ''}</span></div>
      <p className="hint">{likes} feel at home here.</p>
      {city.owner === 'player' && <button className="primary big" onClick={() => onEnter(cityId)}>Manage city</button>}
      {myArmies.map((a) => <button key={a.id} className="big" onClick={() => onSelArmy(a.id)}>{HERO_CLASSES[a.hero.cls].glyph} Move {a.hero.name}'s army</button>)}
      {f && f.alive && (
        <div className="sub">
          <span className={f.war ? 'warn' : 'dim'}>{f.war ? 'At war with you' : g.day <= f.truceUntil ? `Truce until day ${f.truceUntil}` : 'At peace with you'}</span>
          {f.war && <button onClick={() => { const e = act((gg) => suePeace(gg, f.id)); if (e) window.alert(e); }}>Buy a truce · {peaceCost(g, f.id)} gold</button>}
        </div>
      )}
      <span className="dim">Defence strength {fmt(regsPower(d.regs))}</span>
    </div>
  );
}

function Overview({ g }: { g: Game }) {
  const mine = Object.values(g.cities).filter((c) => c.owner === 'player');
  return (
    <>
      <div className="card">
        <span className="eyebrow">Your realm</span>
        <h3>{mine.length} {mine.length === 1 ? 'city' : 'cities'}</h3>
        <p className="hint">Tap a city or an army. Capture every rival capital ★ to win.</p>
      </div>
      <div className="card">
        <span className="eyebrow">Rival powers</span>
        {FACTIONS.map((f) => {
          const st = g.factions[f.id];
          const n = Object.values(g.cities).filter((c) => c.owner === f.id).length;
          return (
            <div className="rival" key={f.id}>
              <i style={{ background: f.color }} />
              <div><b>{f.name}</b><span className={st.war ? 'warn' : 'dim'}>{!st.alive ? 'Destroyed' : `${n} ${n === 1 ? 'city' : 'cities'} · ${st.war ? 'at war' : 'at peace'}`}</span></div>
            </div>
          );
        })}
      </div>
      <div className="card">
        <span className="eyebrow">Chronicle</span>
        {g.log.slice(-5).reverse().map((l) => <p key={l.id} className={`logline ${l.tone}`}><span>Day {l.day}</span> {l.text}</p>)}
      </div>
    </>
  );
}
