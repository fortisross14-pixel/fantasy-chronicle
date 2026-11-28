import { useEffect, useRef, useState } from 'react';
import { CityScene, type Ghost } from '../city/city3d';
import {
  AGES, ARMOUR_TIERS, BUILDING, BUILDINGS, CATS, CITY_DEF, GATE, GRID_W, HERO_CLASSES, MAX_REGS, RACES, RACE_IDS, FORKS, RARITIES, TECH, TECHS, UNIT, UNITS, WEAPON_TIERS,
  type BuildingCat, type HeroClass, type RaceId,
} from '../game/data';
import {
  HERO_COST, TAX_NAMES, armiesAt, armyCap, bldOf, canRecruit, costText, countOf, demolish, disband, equip, equipBlock, equipItem, has, heroStat, hireHero,
  houseAppeal, houseCap, links, mark, place, placeBlock, playerRegs, racePop, recruit, recruitCost, refill, refillCost, regLevel, researchBlock, spendPoint,
  startResearch, stats, tierCost, transfer, buildCost, techCost, foodLinks, MILL_REACH, supplyPer, pickFork, forkOf,
  type Army, type Game, type Regiment,
} from '../game/state';
import { heroSlots } from '../game/legacy';
import { sfx } from './audio';
import { Icon } from './Icon';
import { Thumb } from './thumbs';
import { act } from './store';

type Tab = 'build' | 'people' | 'army' | 'research';
const TABS: [Tab, string][] = [['build', 'Build'], ['people', 'People'], ['army', 'Army'], ['research', 'Research']];
const ageWord = (n: number) => AGES[n];

export function CityView({ g }: { g: Game }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<CityScene | null>(null);
  const [tab, setTab] = useState<Tab>('build');
  const [cat, setCat] = useState<BuildingCat>('housing');
  const [tool, setTool] = useState<string | null>(null);
  const [turned, setTurned] = useState(false);
  const [spot, setSpot] = useState<number | null>(null); // tile the ghost is centred on
  const [sel, setSel] = useState<number | null>(null); // selected building id
  const [note, setNote] = useState('');
  const [overlay, setOverlay] = useState<RaceId | null>(null);
  const flash = (t: string) => { sfx('error'); setNote(t); window.setTimeout(() => setNote((m) => (m === t ? '' : m)), 2200); };

  const def = tool ? BUILDING[tool] : null;
  const fw = def ? (turned ? def.h : def.w) : 0, fh = def ? (turned ? def.w : def.h) : 0;
  const ghostAt = (tile: number) => ({ x: (tile % GRID_W) - Math.floor(fw / 2), y: Math.floor(tile / GRID_W) - Math.floor(fh / 2) });
  const live = useRef({ tool, spot, fw, fh });
  live.current = { tool, spot, fw, fh };

  const build = (tile: number) => {
    const L = live.current;
    if (!L.tool) return;
    const p = { x: (tile % GRID_W) - Math.floor(L.fw / 2), y: Math.floor(tile / GRID_W) - Math.floor(L.fh / 2) };
    const err = placeBlock(g, L.tool, p.x, p.y, L.fw, L.fh);
    if (err) { flash(err); return; }
    act((gg) => place(gg, L.tool!, p.x, p.y, L.fw, L.fh));
    sfx('build');
    setSpot(null);
  };

  useEffect(() => {
    const sc = new CityScene(canvasRef.current!, CITY_DEF[g.home].biome);
    sceneRef.current = sc;
    sc.onTap = (tile) => {
      const L = live.current;
      if (tile === null) { setSel(null); setSpot(null); return; }
      if (L.tool === 'road') { if (g.town.occ[tile] === 0 && act((gg) => place(gg, 'road', tile % GRID_W, Math.floor(tile / GRID_W), 1, 1))) sfx('click'); return; }
      if (L.tool) {
        // first tap shows where it will stand, a second tap on the same spot builds it
        if (L.spot !== null) {
          const a = { x: (L.spot % GRID_W) - Math.floor(L.fw / 2), y: Math.floor(L.spot / GRID_W) - Math.floor(L.fh / 2) };
          const x = tile % GRID_W, y = Math.floor(tile / GRID_W);
          if (x >= a.x && x < a.x + L.fw && y >= a.y && y < a.y + L.fh) { build(L.spot); return; }
        }
        setSpot(tile);
        return;
      }
      const o = g.town.occ[tile];
      setSel(o > 0 ? o : null);
      if (o > 0) setTab('build');
    };
    sc.onPaint = (tile) => {
      if (live.current.tool !== 'road') return false;
      if (g.town.occ[tile] === 0 && act((gg) => place(gg, 'road', tile % GRID_W, Math.floor(tile / GRID_W), 1, 1))) sfx('click');
      return true;
    };
    act((gg) => mark(gg, 'city'));
    return () => sc.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const s = stats(g);
  const selB = sel !== null ? bldOf(g.town, sel) : undefined;

  useEffect(() => {
    const sc = sceneRef.current;
    if (!sc) return;
    const { ok } = links(g.town);
    const bad = new Set<number>();
    for (const b of g.town.bl) if (!ok.has(b.id)) bad.add(b.id);
    let heat: Map<number, number> | null = null;
    if (overlay && tab === 'people') {
      heat = new Map();
      for (const b of g.town.bl) if (BUILDING[b.def].house?.race === overlay) heat.set(b.id, houseAppeal(g, b, ok).appeal);
    }
    // mills and bakeries: show exactly which farms they would serve, or do serve
    const millish = (d: string) => d === 'mill' || d === 'bakery';
    if ((tool && millish(tool) && spot !== null) || (selB && millish(selB.def))) {
      heat = new Map();
      const fl = foodLinks(g, ok);
      if (selB && millish(selB.def)) for (const id of fl.byMill.get(selB.id) ?? []) heat.set(id, 1);
      else {
        const p = ghostAt(spot!), cx = p.x + fw / 2, cy = p.y + fh / 2;
        const pool = g.town.bl.filter((b) => b.def === 'farm' && ok.has(b.id) && Math.max(Math.abs(b.x + b.w / 2 - cx), Math.abs(b.y + b.h / 2 - cy)) <= MILL_REACH && (tool === 'mill' ? !fl.milled.has(b.id) : fl.milled.has(b.id) && !fl.baked.has(b.id)));
        pool.slice(0, 3).forEach((b) => heat!.set(b.id, 1));
        for (const b of g.town.bl) if (b.def === 'farm' && ok.has(b.id) && !heat.has(b.id)) heat.set(b.id, 0.25);
      }
    }
    let ghost: Ghost | null = null;
    if (def && tool !== 'road' && spot !== null) {
      const p = ghostAt(spot);
      ghost = { ...p, w: fw, h: fh, ok: !placeBlock(g, tool!, p.x, p.y, fw, fh), radius: def.appeal ? def.radius ?? 0 : tool === 'mill' || tool === 'bakery' ? MILL_REACH : 0 };
    }
    const sd = selB ? BUILDING[selB.def] : null;
    sc.sync(g.town, { sel: selB?.id ?? null, ghost, bad, heat, reach: selB && (sd?.appeal || selB.def === 'mill' || selB.def === 'bakery') ? { x: selB.x + selB.w / 2, y: selB.y + selB.h / 2, r: sd?.appeal ? sd.radius ?? 0 : MILL_REACH } : null, pop: s.pop });
  });

  const pickTool = (id: string) => { setTool(tool === id ? null : id); setSel(null); setSpot(null); setTurned(false); };
  const run = (fn: (gg: Game) => string | null | boolean) => { const e = act(fn); if (typeof e === 'string') flash(e); else sfx('coin'); };
  const nextAge = g.age < 4 ? `age${g.age + 1}` : null;

  return (
    <div className="city-wrap">
      <div className="city-stage">
        <canvas ref={canvasRef} />
        <div className="city-title"><h2>{CITY_DEF[g.home].name}</h2><span>{ageWord(g.age)} · {Math.round(s.pop)} people</span></div>
        {tool && (
          <div className="stage-hint">
            {tool === 'road' ? 'Tap or drag to lay road' : spot === null ? `Tap where the ${def!.name} should stand` : 'Tap it again to build'}
            {tool !== 'road' && def!.w !== def!.h && <button onClick={() => setTurned(!turned)}>Turn</button>}
            {tool !== 'road' && spot !== null && <button className="primary" onClick={() => build(spot)}>Build</button>}
            <button onClick={() => { setTool(null); setSpot(null); }}>Done</button>
          </div>
        )}
        {!tool && s.unlinked > 0 && <div className="stage-hint warnbox">{s.unlinked} building{s.unlinked > 1 ? 's' : ''} in red touch no road and do nothing</div>}
        {g.research && <div className="research-chip">📜 {TECH[g.research.id].name}<i><u style={{ width: `${(1 - g.research.left / g.research.total) * 100}%` }} /></i></div>}
        <div className="b-cam">
          <button aria-label="Zoom in" onClick={() => sceneRef.current?.rig.zoomBy(0.8)}><Icon n="plus" size={18} /></button>
          <button aria-label="Zoom out" onClick={() => sceneRef.current?.rig.zoomBy(1.25)}><Icon n="minus" size={18} /></button>
          <button aria-label="Turn left" onClick={() => sceneRef.current?.rig.turnBy(0.4)}><Icon n="turnl" size={18} /></button>
          <button aria-label="Turn right" onClick={() => sceneRef.current?.rig.turnBy(-0.4)}><Icon n="turnr" size={18} /></button>
        </div>
        {note && <div className="b-msg">{note}</div>}
      </div>
      <aside className="side wide">
        <div className="tabs">{TABS.map(([t, n]) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}><Icon n={t} size={18} />{n}</button>)}</div>

        {tab === 'build' && (
          <div className="scroll">
            {selB && (
              <div className="card accent">
                <div className="selcard">
                  <Thumb b={selB.def} size={96} />
                  <div>
                    <h3>{BUILDING[selB.def].name}</h3>
                    {BUILDING[selB.def].house ? <div className="big-row"><b>{Math.round(selB.pop)}</b><span>of {houseCap(g, selB)} living here</span></div> : <p className="hint">{BUILDING[selB.def].desc}</p>}
                  </div>
                </div>
                {(selB.def === 'mill' || selB.def === 'bakery') && <p className="dim">Serves {foodLinks(g, links(g.town).ok).byMill.get(selB.id)?.length ?? 0} of up to 3 {selB.def === 'mill' ? 'farms' : 'milled farms'} within {MILL_REACH} tiles (lit green).</p>}
                {selB.def === 'farm' && <p className="dim">{foodLinks(g, links(g.town).ok).baked.has(selB.id) ? 'Milled and baked: triple food.' : foodLinks(g, links(g.town).ok).milled.has(selB.id) ? 'Milled: double food. A bakery nearby adds half again.' : 'Not milled. A windmill within 12 tiles doubles it.'}</p>}
                {TECHS.filter((t) => t.at === selB.def && !has(g, t.id) && t.age <= g.age && (!t.race || t.race === g.race)).map((t) => <TechRow key={t.id} g={g} id={t.id} run={run} />)}
                {selB.def !== 'townhall' && <button className="danger" onClick={() => { act((gg) => demolish(gg, selB.y * GRID_W + selB.x)); setSel(null); }}>Demolish · half refund</button>}
              </div>
            )}
            {g.age === 1 && !TECHS.some((t) => t.race === g.race && has(g, t.id)) && (
              <button className="strip" onClick={() => setTab('research')}><Icon n="flag" size={18} /><span><b>Founding oath</b> · choose one of two</span><Icon n="arrow" size={16} /></button>
            )}
            {nextAge && !has(g, nextAge) && !g.research && !researchBlock(g, nextAge) && (
              <button className="strip gold" onClick={() => run((gg) => startResearch(gg, nextAge))}><Icon n="crest" size={18} /><span><b>{TECH[nextAge].name}</b> · {costText(techCost(g, nextAge))}</span><Icon n="arrow" size={16} /></button>
            )}
            <div className="cats">
              {CATS.map((c) => <button key={c.id} className={cat === c.id ? 'on' : ''} onClick={() => { setCat(c.id); if (c.id === 'road') pickTool('road'); }}><Icon n={c.id} size={26} />{c.name}</button>)}
            </div>
            {CATS.filter((c) => c.id === cat).map((c) => (
              <div key={c.id}>
                <div className="grid2">
                  {BUILDINGS.filter((b) => b.cat === c.id && b.id !== 'townhall' && (!b.race || b.race === g.race) && (!b.house || b.house.race === g.race || racePop(g, b.house.race) > 0 || g.age >= 2)).map((b) => {
                    const sealed = !!b.lvl && g.lvl < b.lvl;
                    const locked = (b.age > g.age && !(g.tech.ironworks && (b.id === 'mine' || b.id === 'smelter'))) || sealed;
                    const full = !!b.max && countOf(g.town, b.id) >= b.max;
                    const cost = buildCost(g, b.id), early = g.tech.ironworks && (b.id === 'mine' || b.id === 'smelter');
                    const short = !locked && !full && (Object.keys(cost) as (keyof typeof cost)[]).some((r) => (cost[r] ?? 0) > g.res[r]);
                    return (
                      <button key={b.id} disabled={locked || full} className={`bcard ${tool === b.id ? 'on' : ''} ${short ? 'off' : ''}`} onClick={() => pickTool(b.id)}>
                        <span className="bg">{b.id === 'road' ? <Icon n="road" size={32} /> : <Thumb b={b.id} size={54} />}</span>
                        <span className="bn">{b.name}</span>
                        <span className="bc">{sealed ? `★ ${RACES[g.race].name} level ${b.lvl}` : locked ? `${ageWord(b.age)} age` : full ? 'Built' : `${b.race ? '★ ' : ''}${early ? 'Oath · ' : ''}${costText(cost)}`}</span>
                        <span className="bd">{b.desc}{b.id !== 'road' ? ` · ${b.w}×${b.h}` : ''}</span>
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
              <span className="eyebrow">Work</span>
              <div className="big-row"><b className={s.eff < 0.9 ? 'bad' : 'good'}>{Math.round(s.eff * 100)}%</b><span>{Math.round(s.workers)} workers for {s.jobs} jobs</span></div>
              {s.eff < 0.9 && <span className="warn">Too few workers: everything produces less. Build homes.</span>}
              <span className="dim">Taxes bring {Math.round(s.tax)} gold a minute · the army costs {Math.round(s.upkeep)}</span>
              <span className="dim">{s.farms} farm{s.farms === 1 ? '' : 's'}, {s.milled} milled, {s.baked} baked · people and troops eat {Math.round(s.eat)} food a minute</span>
              <div className="seg">{TAX_NAMES.map((n, i) => <button key={n} className={g.tax === i ? 'on' : ''} onClick={() => act((gg) => { gg.tax = i; })}>{n} tax</button>)}</div>
              <span className="dim">When workers are short, who gets them first:</span>
              <div className="seg">{(['balanced', 'food', 'industry'] as const).map((p) => <button key={p} className={g.priority === p ? 'on' : ''} onClick={() => act((gg) => { gg.priority = p; })}>{p === 'balanced' ? 'Balanced' : p === 'food' ? 'Food first' : 'Industry first'}</button>)}</div>
              <div className="workbars">
                {([['Food', s.effFood, s.jobsBy.food], ['Industry', s.effWork, s.jobsBy.industry], ['Town', s.effTown, s.jobsBy.town]] as const).map(([n, e, j]) => (
                  <div key={n}><span>{n}</span><div className="meter"><u style={{ width: `${e * 100}%`, background: e < 0.9 ? '#e8c14a' : '#62c98a' }} /></div><em>{Math.round(e * 100)}% of {j}</em></div>
                ))}
              </div>
            </div>
            {RACE_IDS.filter((r) => s.races[r].cap > 0 || r === g.race).map((r) => {
              const rs = s.races[r];
              return (
                <button className={`race ${overlay === r ? 'on' : ''}`} key={r} onClick={() => setOverlay(overlay === r ? null : r)}>
                  <i style={{ background: RACES[r].color }} />
                  <div className="rb">
                    <div className="rt"><b>{RACES[r].plural}</b><span>{Math.round(rs.pop)} / {rs.cap}</span></div>
                    <div className="meter"><u style={{ width: `${rs.cap ? (rs.pop / rs.cap) * 100 : 0}%`, background: RACES[r].color }} /><em style={{ left: `${rs.appeal * 100}%` }} /></div>
                    <span className="dim">{rs.wish} · {RACES[r].perk}</span>
                    <span className="dim">Supports <b>{Math.floor(rs.pop / supplyPer(g, r))}</b> regiment{Math.floor(rs.pop / supplyPer(g, r)) === 1 ? '' : 's'} now · {Math.floor(rs.cap / supplyPer(g, r))} when the homes are full</span>
                  </div>
                </button>
              );
            })}
            <p className="dim pad">Tap a race to colour its homes: green are happy, red are emptying. Other races move in when you build their homes and what they like nearby.</p>
          </div>
        )}

        {tab === 'army' && <ArmyTab g={g} flash={flash} />}

        {tab === 'research' && (
          <div className="scroll">
            {g.research && <div className="card accent"><span className="eyebrow">Researching</span><h3>{TECH[g.research.id].name}</h3><div className="meter"><u style={{ width: `${(1 - g.research.left / g.research.total) * 100}%`, background: '#d8ad61' }} /></div><span className="dim">{Math.ceil(g.research.left)} seconds left</span></div>}
            {g.age === 1 && !TECHS.some((t) => t.race === g.race && has(g, t.id)) && (
              <div className="card accent">
                <span className="eyebrow">Founding oath · you may swear only one</span>
                {TECHS.filter((t) => t.race === g.race).map((t) => <TechRow key={t.id} g={g} id={t.id} run={run} />)}
              </div>
            )}
            <h4>Available now</h4>
            {TECHS.filter((t) => !has(g, t.id) && t.age <= g.age && g.research?.id !== t.id && (!t.race || (t.race === g.race && !(t.rival && has(g, t.rival))))).map((t) => <TechRow key={t.id} g={g} id={t.id} run={run} showAt />)}
            <h4>Later ages</h4>
            {TECHS.filter((t) => t.age > g.age && !t.race).map((t) => <div className="tech off" key={t.id}><div><b>{t.name}</b><span className="dim">{ageWord(t.age)} age · {BUILDING[t.at].name} · {t.desc}</span></div></div>)}
            <h4>Known</h4>
            <p className="dim pad">{TECHS.filter((t) => has(g, t.id)).map((t) => t.name).join(' · ') || 'Nothing yet.'}</p>
          </div>
        )}
      </aside>
    </div>
  );
}

function TechRow({ g, id, run, showAt }: { g: Game; id: string; run: (fn: (gg: Game) => string | null | boolean) => void; showAt?: boolean }) {
  const t = TECH[id], err = researchBlock(g, id);
  return (
    <div className={`tech ${err ? 'off' : ''}`}>
      <div><b>{t.name}</b><span className="dim">{showAt ? `${BUILDING[t.at].name} · ` : ''}{t.desc}</span><span className="bc">{costText(techCost(g, id))} · {t.secs}s</span>{err && <span className="warn">{err}</span>}</div>
      <button className={err ? '' : 'primary'} onClick={() => run((gg) => startResearch(gg, id))}>{id.startsWith('age') ? 'Advance' : 'Research'}</button>
    </div>
  );
}

function ArmyTab({ g, flash }: { g: Game; flash: (t: string) => void }) {
  const armies = armiesAt(g, g.home, 'player');
  const garrison = g.cities[g.home].garrison;
  const [target, setTarget] = useState<number | 'garrison'>(armies[0]?.id ?? 'garrison');
  const [open, setOpen] = useState<number | null>(null);
  const [hire, setHire] = useState(false);
  const army = armies.find((a) => a.id === target) ?? null;
  const list = army ? army.regs : garrison;
  const heroes = g.armies.filter((a) => a.owner === 'player').length;
  const away = g.armies.filter((a) => a.owner === 'player' && !armies.includes(a));
  const run = (fn: (gg: Game) => string | null | boolean) => { const e = act(fn); if (typeof e === 'string') flash(e); else if (e === true || e === null) sfx('coin'); };
  const total = playerRegs(g).length;

  return (
    <div className="scroll">
      <div className="card">
        <span className="eyebrow">Regiments</span>
        <div className="big-row"><b>{total}</b><span>of {armyCap(g)} allowed in the {AGES[g.age]} age</span></div>
        <span className="dim">Each regiment needs 25 of its people living here. Thinned regiments refill by themselves while they rest in the city.</span>
      </div>
      <div className="seg wrap">
        {armies.map((a) => <button key={a.id} className={target === a.id ? 'on' : ''} onClick={() => setTarget(a.id)}><Icon n="hero" size={16} />{a.hero.name}</button>)}
        <button className={!army ? 'on' : ''} onClick={() => setTarget('garrison')}><Icon n="tower" size={16} />Garrison</button>
      </div>
      {away.length > 0 && <p className="dim pad">{away.map((a) => a.hero.name).join(', ')} {away.length > 1 ? 'are' : 'is'} away from the city.</p>}
      {army && <HeroCard g={g} army={army} />}
      {!army && <p className="dim pad">The garrison only defends the city. It cannot march.</p>}

      <h4>{army ? `${army.hero.name}'s army` : 'Garrison'} · {list.length}/{MAX_REGS}</h4>
      {list.length === 0 && <p className="dim pad">None yet. Recruit below.</p>}
      {list.map((r) => (
        <RegRow key={r.id} g={g} r={r} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} run={run}
          moveLabel={army ? 'To garrison' : armies[0] ? `To ${armies[0].hero.name}` : null}
          onMove={() => act(() => transfer(list, army ? garrison : armies[0].regs, r))}
          onDisband={() => { if (window.confirm('Disband this regiment for good?')) act(() => disband(list, r)); }} />
      ))}

      <h4>Recruit</h4>
      <div className="grid2">
        {UNITS.filter((u) => u.needs !== 'never' && (u.race === g.race || !u.needs || (!u.lvl && racePop(g, u.race) > 0))).map((u) => {
          const err = canRecruit(g, u.id, list);
          const sealed = !!u.lvl && g.lvl < u.lvl;
          const locked = u.age > g.age || sealed;
          return (
            <button key={u.id} disabled={locked} className={`bcard ${err ? 'off' : ''}`} onClick={() => { if (!err) sfx('march'); run((gg) => (canRecruit(gg, u.id, list) ?? recruit(gg, u.id, list))); }}>
              <span className="bg"><Thumb u={u.id} size={54} /></span>
              <span className="bn">{u.name}</span>
              <span className="bc">{sealed ? `★ ${RACES[g.race].name} level ${u.lvl}` : locked ? `${AGES[u.age]} age` : `${u.lvl ? '★ ' : ''}${costText(recruitCost(g, u.id))}`}</span>
              <span className="bd">{err && !locked && !err.startsWith('Not enough') ? err : `${u.men} ${u.needs ? RACES[u.race].plural.toLowerCase() : 'townsfolk'} · ${u.desc}`}</span>
            </button>
          );
        })}
      </div>

      <h4>Heroes</h4>
      {!hire && heroes < heroSlots(g.lvl) && <button className="big" onClick={() => setHire(true)}>Hire a hero · {HERO_COST * heroes} gold</button>}
      {heroes >= heroSlots(g.lvl) && <p className="dim pad">{heroes >= 3 ? 'You lead as many heroes as anyone can.' : `A ${heroes === 1 ? 'second' : 'third'} hero unlocks at ${RACES[g.race].name} legacy level ${heroes === 1 ? 4 : 8}.`}</p>}
      {hire && (
        <div className="grid2">
          {(Object.keys(HERO_CLASSES) as HeroClass[]).map((c) => (
            <button key={c} className="bcard" onClick={() => { run((gg) => hireHero(gg, c)); setHire(false); }}>
              <span className="bg"><Thumb u={`hero_${c}`} size={54} /></span><span className="bn">{HERO_CLASSES[c].name}</span><span className="bd">{HERO_CLASSES[c].desc}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function HeroCard({ g, army }: { g: Game; army: Army }) {
  const h = army.hero, cd = HERO_CLASSES[h.cls];
  return (
    <div className="card">
      <span className="eyebrow" style={{ color: RARITIES[h.rar ?? 0].color }}>{RARITIES[h.rar ?? 0].name} {cd.name} · level {h.level}</span>
      <h3>{h.name}</h3>
      <div className="meter thin"><u style={{ width: `${(h.xp / (h.level * 100)) * 100}%`, background: '#d8ad61' }} /></div>
      {h.wounded > 0 && <p className="warn">Wounded: back in {Math.ceil((h.wounded * 4) / 60)} min.</p>}
      <div className="stats">
        {(['might', 'command', 'arcana'] as const).map((k) => (
          <div key={k}><b>{heroStat(h, k)}</b><span>{k}</span>{h.points > 0 && <button className="plus" onClick={() => act(() => spendPoint(h, k))}>+</button>}</div>
        ))}
      </div>
      {h.points > 0 && <p className="hint">{h.points} point{h.points > 1 ? 's' : ''} to spend.</p>}
      {forkOf(h) ? <span className="dim">Path: <b>{forkOf(h)!.name}</b> · {forkOf(h)!.desc}</span> : h.level >= 3 ? (
        <div className="sub">
          <span className="eyebrow">Choose a path · for good</span>
          <div className="grid2">{FORKS[h.cls].map((f, i) => <button key={f.name} className="pick" onClick={() => act(() => pickFork(h, i + 1))}><b>{f.name}</b><span>{f.desc}</span></button>)}</div>
        </div>
      ) : <span className="dim">At level 3 {h.name} chooses a path: {FORKS[h.cls][0].name} or {FORKS[h.cls][1].name}.</span>}
      {h.items.length > 0 && <span className="dim">Carries: {h.items.map((i) => (i.relic ? `${i.name} (relic)` : i.name)).join(', ')}</span>}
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

function RegRow({ g, r, open, onToggle, run, moveLabel, onMove, onDisband }: {
  g: Game; r: Regiment; open: boolean; onToggle: () => void; run: (fn: (gg: Game) => string | null | boolean) => void;
  moveLabel: string | null; onMove: () => void; onDisband: () => void;
}) {
  const d = UNIT[r.unit];
  const wErr = equipBlock(g, r, 'wt'), aErr = equipBlock(g, r, 'at');
  const lvl = regLevel(r);
  return (
    <div className={`reg ${open ? 'open' : ''}`}>
      <button className="reg-head" onClick={onToggle}>
        <span className="bg"><Thumb u={r.unit} size={48} /></span>
        <span className="rn"><b>{d.name}</b><span className="dim">{WEAPON_TIERS[r.wt]} · {ARMOUR_TIERS[r.at]}{lvl ? ` · ★${lvl}` : ''}</span></span>
        <span className="rm">{r.men}<small>/{d.men}</small></span>
      </button>
      {open && (
        <div className="reg-body">
          <button disabled={r.wt >= 2} className={wErr ? 'off' : ''} onClick={() => run((gg) => (equipBlock(gg, r, 'wt') ?? equip(gg, r, 'wt')))}>
            {r.wt >= 2 ? 'Best weapons' : wErr?.startsWith('Research') ? wErr : `${WEAPON_TIERS[r.wt + 1]} weapons · ${costText(tierCost(g, r.wt + 1))}`}
          </button>
          <button disabled={r.at >= 2} className={aErr ? 'off' : ''} onClick={() => run((gg) => (equipBlock(gg, r, 'at') ?? equip(gg, r, 'at')))}>
            {r.at >= 2 ? 'Best armour' : aErr?.startsWith('Research') ? aErr : `${ARMOUR_TIERS[r.at + 1]} armour · ${costText(tierCost(g, r.at + 1))}`}
          </button>
          {r.men < d.men && <button onClick={() => run((gg) => refill(gg, r))}>Refill · {costText(refillCost(g, r))}</button>}
          {moveLabel && <button onClick={onMove}>{moveLabel}</button>}
          <button className="danger" onClick={onDisband}>Disband</button>
        </div>
      )}
    </div>
  );
}
