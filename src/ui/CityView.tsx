import { useEffect, useRef, useState } from 'react';
import { CityScene } from '../city/city3d';
import {
  ARMOUR_TIERS, BUILDING, BUILDINGS, CITY_DEF, GATE, GRID_W, HERO_CLASSES, MAX_REGS, RACES, RACE_IDS, TIER_COST, UNIT, UNITS, WEAPON_TIERS,
  type BuildingCat, type HeroClass, type RaceId,
} from '../game/data';
import {
  HERO_COST, TAX_NAMES, armiesAt, build, canBuild, canRecruit, cityStats, demolish, disband, equip, equipBlock, equipItem, heroStat, hireHero,
  houseAppeal, linkedPlots, mark, recruit, refill, refillCost, regLevel, spendPoint, transfer, upkeepArmies,
  type Army, type City, type Game, type Regiment,
} from '../game/state';
import { sfx } from './audio';
import { act } from './store';

const GLYPH: Record<string, string> = {
  road: '🛣️',
  cottage: '🏠', treehouse: '🌳', stonehall: '🏛️', longhouse: '🛖', burrow: '🕳️', tavern: '🍺', temple: '⛪', grove: '🌙', arena: '🏟️',
  magetower: '🔮', market: '🛒', farm: '🌾', mine: '⛏️', barracks: '🛡️', range: '🎯', stables: '🐴', forge: '⚒️', runesmith: '💠', walls: '🧱',
};
const CATS: { id: BuildingCat; name: string }[] = [
  { id: 'road', name: 'Roads' },
  { id: 'housing', name: 'Homes' }, { id: 'service', name: 'Services' }, { id: 'economy', name: 'Economy' }, { id: 'military', name: 'Military' },
];
const KIND: Record<string, string> = { sword: '⚔', spear: '🔱', bow: '🏹', cav: '🐎' };
type Tab = 'build' | 'people' | 'army';

export function CityView({ g, cityId }: { g: Game; cityId: string }) {
  const city = g.cities[cityId];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<CityScene | null>(null);
  const [tab, setTab] = useState<Tab>('build');
  const [tool, setTool] = useState<string | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [overlay, setOverlay] = useState<RaceId | null>(null);
  const live = useRef({ tool });
  live.current = { tool };
  const flash = (t: string) => { sfx('error'); setNote(t); window.setTimeout(() => setNote((m) => (m === t ? '' : m)), 2000); };

  useEffect(() => {
    const sc = new CityScene(canvasRef.current!, CITY_DEF[cityId].biome);
    sceneRef.current = sc;
    sc.onTap = (idx) => {
      if (idx === null) { setSel(null); return; }
      const t = live.current.tool;
      const here = city.grid?.[idx];
      if (t && !here) {
        const err = act((gg) => canBuild(gg, city, t));
        if (err) flash(err);
        else { act((gg) => build(gg, city, idx, t)); sfx('build'); }
        return;
      }
      setSel(here ? idx : null);
      if (here) { setTool(null); setTab('build'); }
    };
    sc.onPaint = (idx) => {
      if (live.current.tool !== 'road') return false;
      if (!city.grid?.[idx] && act((gg) => build(gg, city, idx, 'road'))) sfx('click');
      return true;
    };
    act((gg) => mark(gg, 'city'));
    return () => sc.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cityId]);

  // keep the 3D view in sync
  useEffect(() => {
    const sc = sceneRef.current;
    if (!sc || !city.grid) return;
    sc.setGrid(city.grid);
    const reach = new Set<number>();
    const b = sel !== null ? city.grid[sel] : null;
    if (b && BUILDING[b.def].appeal) {
      const r = BUILDING[b.def].radius ?? 1;
      const sx = sel! % GRID_W, sy = Math.floor(sel! / GRID_W);
      city.grid.forEach((_, i) => { if (Math.max(Math.abs((i % GRID_W) - sx), Math.abs(Math.floor(i / GRID_W) - sy)) <= r) reach.add(i); });
    }
    const linked = linkedPlots(city.grid);
    const bad = new Set<number>();
    city.grid.forEach((x, i) => { if (x && x.def !== 'road' && !linked[i]) bad.add(i); });
    let heat: Map<number, number> | null = null;
    if (overlay && tab === 'people') {
      heat = new Map();
      city.grid.forEach((x, i) => { if (x && BUILDING[x.def].house?.race === overlay) heat!.set(i, houseAppeal(g, city, i, linked).appeal); });
    }
    sc.setHighlight(!!tool, reach, sel, bad, heat);
  });

  if (!city.grid) return null;
  const stats = cityStats(g, city);
  const selB = sel !== null ? city.grid[sel] : null;

  return (
    <div className="city-wrap">
      <div className="city-stage">
        <canvas ref={canvasRef} />
        <div className="city-title"><h2>{CITY_DEF[cityId].name}</h2><span>{Math.round(stats.pop).toLocaleString()} people</span></div>
        {tool && <div className="stage-hint">{tool === 'road' ? 'Tap or drag across plots to lay road' : `Tap a free plot to build ${BUILDING[tool].name}`} <button onClick={() => setTool(null)}>Done</button></div>}
        {!tool && stats.unlinked > 0 && <div className="stage-hint warnbox">{stats.unlinked} building{stats.unlinked > 1 ? 's' : ''} in red touch no road and do nothing</div>}
        <div className="b-cam">
          <button aria-label="Zoom in" onClick={() => sceneRef.current?.rig.zoomBy(0.8)}>＋</button>
          <button aria-label="Zoom out" onClick={() => sceneRef.current?.rig.zoomBy(1.25)}>−</button>
          <button aria-label="Turn left" onClick={() => sceneRef.current?.rig.turnBy(0.4)}>⟲</button>
          <button aria-label="Turn right" onClick={() => sceneRef.current?.rig.turnBy(-0.4)}>⟳</button>
        </div>
        {note && <div className="b-msg">{note}</div>}
      </div>
      <aside className="side wide">
        <div className="tabs">
          {(['build', 'people', 'army'] as Tab[]).map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'build' ? 'Build' : t === 'people' ? 'People' : 'Army'}</button>)}
        </div>
        {tab === 'build' && (
          <div className="scroll">
            {selB && sel !== null && (
              <div className="card accent">
                <span className="eyebrow">Selected</span>
                <h3>{GLYPH[selB.def]} {BUILDING[selB.def].name}</h3>
                {BUILDING[selB.def].house ? <div className="big-row"><b>{Math.round(selB.pop)}</b><span>of {BUILDING[selB.def].house!.cap} living here</span></div> : <p className="hint">{BUILDING[selB.def].desc}</p>}
                {BUILDING[selB.def].appeal && <p className="dim">Blue plots show its reach.</p>}
                {sel === GATE ? <p className="dim">The city gate. Every road must lead here.</p> : <button className="danger" onClick={() => { act((gg) => demolish(gg, city, sel)); setSel(null); }}>Demolish</button>}
              </div>
            )}
            {CATS.map((c) => (
              <div key={c.id}>
                <h4>{c.name}</h4>
                <div className="grid2">
                  {BUILDINGS.filter((b) => b.cat === c.id).map((b) => {
                    const err = canBuild(g, city, b.id);
                    return (
                      <button key={b.id} className={`bcard ${tool === b.id ? 'on' : ''} ${err ? 'off' : ''}`} onClick={() => { setTool(tool === b.id ? null : b.id); setSel(null); }}>
                        <span className="bg">{GLYPH[b.id]}</span>
                        <span className="bn">{b.name}</span>
                        <span className="bc">{b.cost}g{b.ore ? ` · ${b.ore} ore` : ''}</span>
                        <span className="bd">{err && err !== 'Not enough gold' && err !== 'Not enough ore' ? err : b.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
        {tab === 'people' && (
          <div className="scroll">
            <div className="card">
              <span className="eyebrow">Daily balance</span>
              <div className="big-row"><b className={stats.net >= 0 ? 'good' : 'bad'}>{stats.net >= 0 ? '+' : ''}{Math.round(stats.net)}</b><span>gold from this city</span></div>
              <span className="dim">Taxes {Math.round(stats.tax)} · trade {stats.trade} · upkeep −{stats.upkeep} · armies −{Math.round(upkeepArmies(g))} (all cities)</span>
              <span className="dim">Food {stats.food} grown · {Math.round(stats.eat)} eaten · ore +{stats.ore}</span>
              <div className="seg">
                {TAX_NAMES.map((n, i) => <button key={n} className={city.tax === i ? 'on' : ''} onClick={() => act(() => { city.tax = i; })}>{n} tax</button>)}
              </div>
            </div>
            {RACE_IDS.map((r) => {
              const s = stats.races[r];
              return (
                <button className={`race ${overlay === r ? 'on' : ''}`} key={r} onClick={() => setOverlay(overlay === r ? null : r)}>
                  <i style={{ background: RACES[r].color }} />
                  <div className="rb">
                    <div className="rt"><b>{RACES[r].plural}</b><span>{Math.round(s.pop)} / {s.cap}</span></div>
                    <div className="meter"><u style={{ width: `${s.cap ? (s.pop / s.cap) * 100 : 0}%`, background: RACES[r].color }} /><em style={{ left: `${s.appeal * 100}%` }} /></div>
                    <span className="dim">{s.wish}</span>
                  </div>
                </button>
              );
            })}
            <p className="dim pad">Tap a race to colour its homes on the map: green homes are happy, red ones are emptying. The white marker shows where each race is heading.</p>
          </div>
        )}
        {tab === 'army' && <ArmyTab g={g} city={city} flash={flash} />}
      </aside>
    </div>
  );
}

function ArmyTab({ g, city, flash }: { g: Game; city: City; flash: (t: string) => void }) {
  const armies = armiesAt(g, city.id, 'player');
  const [target, setTarget] = useState<number | 'garrison'>(armies[0]?.id ?? 'garrison');
  const [open, setOpen] = useState<number | null>(null);
  const [hire, setHire] = useState(false);
  const army = armies.find((a) => a.id === target) ?? null;
  const list = army ? army.regs : city.garrison;
  const playerArmies = g.armies.filter((a) => a.owner === 'player').length;
  const run = (fn: (gg: Game) => string | null | boolean) => { const e = act(fn); if (typeof e === 'string') flash(e); else if (e === true) sfx('coin'); };

  return (
    <div className="scroll">
      <div className="seg wrap">
        {armies.map((a) => <button key={a.id} className={target === a.id ? 'on' : ''} onClick={() => setTarget(a.id)}>{HERO_CLASSES[a.hero.cls].glyph} {a.hero.name}</button>)}
        <button className={!army ? 'on' : ''} onClick={() => setTarget('garrison')}>🏰 Garrison</button>
      </div>
      {army && <HeroCard g={g} army={army} />}
      {!army && <p className="dim pad">The garrison defends this city. It costs half upkeep but cannot march.</p>}

      <h4>Regiments · {list.length}/{MAX_REGS}</h4>
      {list.length === 0 && <p className="dim pad">None yet. Recruit below.</p>}
      {list.map((r) => (
        <RegRow key={r.id} g={g} city={city} r={r} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} run={run}
          moveLabel={army ? 'To garrison' : armies[0] ? `To ${armies[0].hero.name}` : null}
          onMove={() => act(() => transfer(list, army ? city.garrison : armies[0].regs, r))}
          onDisband={() => { if (window.confirm('Disband this regiment for good?')) act((gg) => disband(gg, list, r)); }} />
      ))}

      <h4>Recruit into {army ? `${army.hero.name}'s army` : 'the garrison'}</h4>
      <div className="grid2">
        {UNITS.map((u) => {
          const err = canRecruit(g, city, u.id, list);
          return (
            <button key={u.id} className={`bcard ${err ? 'off' : ''}`} onClick={() => { if (!canRecruit(g, city, u.id, list)) sfx('march'); run((gg) => (canRecruit(gg, city, u.id, list) ?? recruit(gg, city, u.id, list))); }}>
              <span className="bg">{KIND[u.kind]}</span>
              <span className="bn">{u.name}</span>
              <span className="bc">{u.cost}g · {u.men} {u.needs ? RACES[u.race].plural.toLowerCase() : 'people'}</span>
              <span className="bd">{err && err !== 'Not enough gold' ? err : u.desc}</span>
            </button>
          );
        })}
      </div>

      <h4>Heroes</h4>
      {!hire && <button className="big" onClick={() => setHire(true)}>Hire a hero · {HERO_COST * playerArmies} gold</button>}
      {hire && (
        <div className="grid2">
          {(Object.keys(HERO_CLASSES) as HeroClass[]).map((c) => (
            <button key={c} className="bcard" onClick={() => { run((gg) => hireHero(gg, city, c)); setHire(false); }}>
              <span className="bg">{HERO_CLASSES[c].glyph}</span><span className="bn">{HERO_CLASSES[c].name}</span><span className="bd">{HERO_CLASSES[c].desc}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function HeroCard({ g, army }: { g: Game; army: Army }) {
  const h = army.hero;
  const cd = HERO_CLASSES[h.cls];
  return (
    <div className="card">
      <span className="eyebrow">{cd.name} · level {h.level}</span>
      <h3>{cd.glyph} {h.name}</h3>
      <div className="meter thin"><u style={{ width: `${(h.xp / (h.level * 100)) * 100}%`, background: '#d8ad61' }} /></div>
      {h.wounded > 0 && <p className="warn">Wounded: {h.wounded} days.</p>}
      <div className="stats">
        {(['might', 'command', 'arcana'] as const).map((k) => (
          <div key={k}><b>{heroStat(h, k)}</b><span>{k}</span>{h.points > 0 && <button className="plus" onClick={() => act(() => spendPoint(h, k))}>+</button>}</div>
        ))}
      </div>
      {h.points > 0 && <p className="hint">{h.points} point{h.points > 1 ? 's' : ''} to spend.</p>}
      {h.items.length > 0 && <span className="dim">Carries: {h.items.map((i) => i.name).join(', ')}</span>}
      {g.stash.length > 0 && (
        <div className="sub">
          <span className="dim">Treasury</span>
          {g.stash.map((it) => (
            <button key={it.id} onClick={() => act((gg) => equipItem(gg, h, it))}>
              Equip {it.name} ({it.slot}{it.might ? ` · +${it.might} might` : ''}{it.command ? ` · +${it.command} command` : ''}{it.arcana ? ` · +${it.arcana} arcana` : ''})
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function RegRow({ g, city, r, open, onToggle, run, moveLabel, onMove, onDisband }: {
  g: Game; city: City; r: Regiment; open: boolean; onToggle: () => void; run: (fn: (gg: Game) => string | null | boolean) => void;
  moveLabel: string | null; onMove: () => void; onDisband: () => void;
}) {
  const d = UNIT[r.unit];
  const wErr = equipBlock(g, city, r, 'wt'), aErr = equipBlock(g, city, r, 'at');
  const lvl = regLevel(r);
  return (
    <div className={`reg ${open ? 'open' : ''}`}>
      <button className="reg-head" onClick={onToggle}>
        <span className="bg">{KIND[d.kind]}</span>
        <span className="rn"><b>{d.name}</b><span className="dim">{WEAPON_TIERS[r.wt]} · {ARMOUR_TIERS[r.at]}{lvl ? ` · ★${lvl}` : ''}</span></span>
        <span className="rm">{r.men}<small>/{d.men}</small></span>
      </button>
      {open && (
        <div className="reg-body">
          <button disabled={r.wt >= 2} className={wErr ? 'off' : ''} onClick={() => run((gg) => (equipBlock(gg, city, r, 'wt') ?? equip(gg, city, r, 'wt')))}>
            {r.wt >= 2 ? 'Best weapons' : `${WEAPON_TIERS[r.wt + 1]} weapons · ${TIER_COST[r.wt + 1].gold}g ${TIER_COST[r.wt + 1].ore} ore`}
          </button>
          <button disabled={r.at >= 2} className={aErr ? 'off' : ''} onClick={() => run((gg) => (equipBlock(gg, city, r, 'at') ?? equip(gg, city, r, 'at')))}>
            {r.at >= 2 ? 'Best armour' : `${ARMOUR_TIERS[r.at + 1]} armour · ${TIER_COST[r.at + 1].gold}g ${TIER_COST[r.at + 1].ore} ore`}
          </button>
          {r.men < d.men && <button onClick={() => run((gg) => refill(gg, city, r))}>Refill ranks · {refillCost(r)}g</button>}
          {moveLabel && <button onClick={onMove}>{moveLabel}</button>}
          <button className="danger" onClick={onDisband}>Disband</button>
        </div>
      )}
    </div>
  );
}
