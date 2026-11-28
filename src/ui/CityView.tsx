import { useEffect, useRef, useState } from 'react';
import { CityScene, type Ghost } from '../city/city3d';
import {
  AGES, ARMOUR_TIERS, BUILDING, QUARTERS, TIER_NAMES, TRADE_LOT, TRADE_PRICE, BUILDINGS, CATS, CITY_DEF, GATE, GRID_H, GRID_W, HERO_CLASSES, MAX_REGS, RACES, RACE_IDS, FORKS, RARITIES, TECH, TECHS, UNIT, UNITS, WEAPON_TIERS,
  type BuildingCat, type HeroClass, type RaceId,
} from '../game/data';
import {
  HERO_COST, TAX_NAMES, crews, sites, buyGoods, tradePrice, buildSecs, houseTier, trainBlock, startTraining, cancelTraining, trainKey, trainSecs, trainedAt, drillYards, allRegs, spare, researching, training, armiesAt, armyCap, bldOf, canRecruit, costText, countOf, demolish, disband, equip, equipBlock, equipItem, has, heroStat, hireHero,
  houseAppeal, houseCap, links, mark, place, placeBlock, moveBlock, moveBuilding, playerRegs, racePop, recruit, recruitCost, refill, refillCost, regLevel, researchBlock, spendPoint,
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

  // tools that are not buildings: the bulldozer, and picking a building up to move it
  const [moving, setMoving] = useState<number | null>(null);
  const [hoverB, setHoverB] = useState<number | null>(null);
  const special = tool === 'bulldoze' || tool === 'move';
  const movingB = moving !== null ? bldOf(g.town, moving) : undefined;
  const def = tool && !special ? BUILDING[tool] : movingB ? BUILDING[movingB.def] : null;
  const fw = movingB ? (turned ? movingB.h : movingB.w) : def ? (turned ? def.h : def.w) : 0, fh = movingB ? (turned ? movingB.w : movingB.h) : def ? (turned ? def.w : def.h) : 0;
  // the footprint follows the pointer and snaps inside the city
  const snap = (tile: number, w: number, h: number) => ({ x: Math.max(0, Math.min(GRID_W - w, (tile % GRID_W) - Math.floor(w / 2))), y: Math.max(0, Math.min(GRID_H - h, Math.floor(tile / GRID_W) - Math.floor(h / 2))) });
  // ...and leans onto a road within two tiles, so a building lands beside the street you aimed at
  const magnet = (tile: number, id: string, w: number, h: number) => {
    const p = snap(tile, w, h);
    if (placeBlock(g, id, p.x, p.y, w, h) !== 'Must touch a road') return p;
    let best: { x: number; y: number } | null = null, bd = 99;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const q = { x: p.x + dx, y: p.y + dy }, d = Math.abs(dx) + Math.abs(dy);
      if (d < bd && q.x >= 0 && q.y >= 0 && q.x + w <= GRID_W && q.y + h <= GRID_H && !placeBlock(g, id, q.x, q.y, w, h)) { best = q; bd = d; }
    }
    return best ?? p;
  };
  const magnetMove = (tile: number, id: number, w: number, h: number) => {
    const p = snap(tile, w, h);
    if (moveBlock(g, id, p.x, p.y, w, h) !== 'Must touch a road') return p;
    for (const d of [1, 2]) for (const [dx, dy] of [[0, d], [0, -d], [d, 0], [-d, 0], [d, d], [-d, -d], [d, -d], [-d, d]]) { const q = { x: p.x + dx, y: p.y + dy }; if (!moveBlock(g, id, q.x, q.y, w, h)) return q; }
    return p;
  };
  const ghostAt = (tile: number) => (moving !== null ? magnetMove(tile, moving, fw, fh) : tool && tool !== 'road' && !special ? magnet(tile, tool, fw, fh) : snap(tile, fw, fh));
  const live = useRef({ tool, spot, fw, fh, moving });
  live.current = { tool, spot, fw, fh, moving };

  const bulldoze = (tile: number) => {
    const o = g.town.occ[tile];
    if (o === 0) return;
    const b = o > 0 ? bldOf(g.town, o) : null;
    if (b?.def === 'townhall') { flash('The town hall stays'); return; }
    act((gg) => demolish(gg, tile));
    sfx(o === -1 ? 'click' : 'build');
  };
  const drop = (tile: number) => {
    const L = live.current;
    const b = L.moving !== null ? bldOf(g.town, L.moving) : undefined;
    if (!b) return;
    const p = magnetMove(tile, b.id, L.fw, L.fh);
    const e = act((gg) => moveBuilding(gg, b.id, p.x, p.y, L.fw, L.fh));
    if (e) { flash(e); return; }
    sfx('build');
    sceneRef.current?.burst(p.x + L.fw / 2, p.y + L.fh / 2, 'dust');
    setMoving(null); setTurned(false);
  };
  const build = (tile: number) => {
    const L = live.current;
    if (L.tool === 'bulldoze') { bulldoze(tile); return; }
    if (L.tool === 'move') { if (L.moving !== null) drop(tile); else { const o = g.town.occ[tile]; if (o > 0) { setMoving(o); setTurned(false); setSpot(tile); } } return; }
    if (!L.tool) return;
    const p = magnet(tile, L.tool, L.fw, L.fh);
    const err = placeBlock(g, L.tool, p.x, p.y, L.fw, L.fh);
    if (err) { flash(err); return; }
    act((gg) => place(gg, L.tool!, p.x, p.y, L.fw, L.fh));
    sfx('build');
    // keep the tool in hand, Anno-style, so a row of houses is a few clicks
  };

  useEffect(() => {
    const sc = new CityScene(canvasRef.current!, CITY_DEF[g.home].biome);
    sceneRef.current = sc;
    sc.onTap = (tile) => {
      const L = live.current;
      if (tile === null) { setSel(null); setSpot(null); return; }
      if (L.tool === 'road') { if (g.town.occ[tile] === 0 && act((gg) => place(gg, 'road', tile % GRID_W, Math.floor(tile / GRID_W), 1, 1))) sfx('click'); return; }
      if (L.tool) { setSpot(tile); build(tile); return; }
      const o = g.town.occ[tile];
      setSel(o > 0 ? o : null);
      if (o > 0) setTab('build');
    };
    sc.onHover = (tile) => {
      const L = live.current;
      if (L.tool === 'bulldoze' || (L.tool === 'move' && L.moving === null)) { const o = tile !== null ? g.town.occ[tile] : 0; setHoverB(o > 0 ? o : null); return; }
      if (L.tool && L.tool !== 'road' && tile !== null) setSpot(tile);
    };
    sc.onPaint = (tile) => {
      if (live.current.tool === 'bulldoze') { bulldoze(tile); return true; } // drag to clear a stretch of road or several buildings
      if (live.current.tool === 'move' && live.current.moving === null) return false;
      if (live.current.tool && live.current.tool !== 'road') { setSpot(tile); return true; } // dragging a finger moves the building
      if (live.current.tool !== 'road') return false;
      if (g.town.occ[tile] === 0 && act((gg) => place(gg, 'road', tile % GRID_W, Math.floor(tile / GRID_W), 1, 1))) sfx('click');
      return true;
    };
    act((gg) => mark(gg, 'city'));
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { if (live.current.moving !== null) setMoving(null); else { setTool(null); setSpot(null); } }
      if (e.key.toLowerCase() === 'r') setTurned((t) => !t);
    };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); sc.dispose(); };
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
    if (movingB && spot !== null) {
      const p = ghostAt(spot);
      ghost = { ...p, model: movingB.model ?? BUILDING[movingB.def].model ?? movingB.def, w: fw, h: fh, ok: !moveBlock(g, movingB.id, p.x, p.y, fw, fh), radius: 0 };
    } else if (def && !special && tool !== 'road' && spot !== null) {
      const p = ghostAt(spot);
      ghost = { ...p, model: def.model ?? tool!, w: fw, h: fh, ok: !placeBlock(g, tool!, p.x, p.y, fw, fh), radius: def.appeal ? def.radius ?? 0 : tool === 'mill' || tool === 'bakery' ? MILL_REACH : 0 };
    }
    const sd = selB ? BUILDING[selB.def] : null;
    if (tool === 'bulldoze' && hoverB !== null) bad.add(hoverB);
    sc.sync(g.town, { labels: (b) => finishLabel(b.def), lifted: moving, builders: crews(g) * 4, sel: (tool === 'move' && moving === null ? hoverB : null) ?? selB?.id ?? null, ghost, bad, heat, reach: selB && (sd?.appeal || selB.def === 'mill' || selB.def === 'bakery') ? { x: selB.x + selB.w / 2, y: selB.y + selB.h / 2, r: sd?.appeal ? sd.radius ?? 0 : MILL_REACH } : null, pop: s.pop });
  });

  const goTo = (def: string) => {
    const b = g.town.bl.find((x) => x.def === def && !x.left);
    if (!b) { flash(`Build a ${BUILDING[def].name} first`); return; }
    setTab('build'); setTool(null); setSel(b.id); sceneRef.current?.focus(b.x + b.w / 2, b.y + b.h / 2);
  };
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
            {tool === 'road' ? 'Tap or drag to lay road' : tool === 'bulldoze' ? 'Bulldoze: tap or drag over what should go · Esc stops' : tool === 'move' ? (movingB ? `Moving the ${BUILDING[movingB.def].name}: click where it goes · R turns · Esc drops it back` : 'Move: tap the building to pick up') : `${def!.name}: click to place · R turns · Esc stops`}
            {((tool !== 'road' && !special && def!.w !== def!.h) || (movingB && movingB.w !== movingB.h)) && <button onClick={() => setTurned(!turned)}>Turn</button>}
            <button onClick={() => { setTool(null); setSpot(null); }}>Done</button>
          </div>
        )}
        {!tool && s.unlinked > 0 && <div className="stage-hint warnbox">{s.unlinked} building{s.unlinked > 1 ? 's' : ''} in red touch no road and do nothing</div>}
        <div className="stage-chips">
          {researching(g).map((r) => <div key={r.id} className="research-chip"><Icon n="research" size={14} />{TECH[r.id].name}<i><u style={{ width: `${(1 - r.left / r.total) * 100}%` }} /></i></div>)}
          {sites(g).length > 0 && <div className="research-chip"><Icon n="hammer" size={14} />{sites(g).length} being built · {Math.min(crews(g), sites(g).length)} of {crews(g)} crews at work</div>}
        </div>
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
                    {selB.left ? <p className="hint">Under construction</p> : BUILDING[selB.def].house ? <div className="big-row"><b>{Math.round(selB.pop)}</b><span>of {houseCap(g, selB)} living here</span></div> : <p className="hint">{BUILDING[selB.def].desc}</p>}
                  </div>
                </div>
                {selB.left ? (
                  <div className="sub">
                    <div className="meter"><u style={{ width: `${(1 - selB.left / (selB.total ?? 1)) * 100}%`, background: '#e0a040' }} /></div>
                    <span className="dim">{sites(g).indexOf(selB) < crews(g) ? `Builders at work · ${Math.ceil(selB.left)} s left` : `Waiting for a crew (${sites(g).indexOf(selB) - crews(g) + 1} ahead of it) · ${buildSecs(selB.def)} s to build`}</span>
                  </div>
                ) : null}
                {!selB.left && BUILDING[selB.def].house && (() => {
                  const t = houseTier(houseAppeal(g, selB, links(g.town).ok).near);
                  return <span className="dim"><b>{TIER_NAMES[t.tier - 1]}</b>{t.wants.length ? ` · grows with a ${t.wants.join(' and a ')} nearby` : ' · fully grown'}</span>;
                })()}
                {!selB.left && (selB.def === 'townhall' || selB.def === 'market') && (
                  <div className="sub">
                    <span className="eyebrow">Merchants · buy {TRADE_LOT} for gold</span>
                    <div className="trade">
                      {(Object.keys(TRADE_PRICE) as (keyof typeof TRADE_PRICE)[]).map((r) => (
                        <button key={r} disabled={g.res.gold < tradePrice(g, r)} onClick={() => run((gg) => buyGoods(gg, r))}><Icon n={r} size={18} />{TRADE_LOT} {r} · {tradePrice(g, r)} gold</button>
                      ))}
                    </div>
                    <span className="dim">Prices rise with each purchase and ease back over a few minutes.</span>
                  </div>
                )}
                {!selB.left && QUARTERS[selB.def] !== undefined && selB.def !== 'citadel' && <TrainPanel g={g} place="home" bldId={selB.id} def={selB.def} run={run} />}
                {!selB.left && g.labs[selB.def] && <div className="sub"><span className="eyebrow">Researching {TECH[g.labs[selB.def].id].name}</span><div className="meter"><u style={{ width: `${(1 - g.labs[selB.def].left / g.labs[selB.def].total) * 100}%`, background: '#d8ad61' }} /></div><span className="dim">{Math.ceil(g.labs[selB.def].left)} s left</span></div>}
                {(selB.def === 'mill' || selB.def === 'bakery') && <p className="dim">Serves {foodLinks(g, links(g.town).ok).byMill.get(selB.id)?.length ?? 0} of up to 3 {selB.def === 'mill' ? 'farms' : 'milled farms'} within {MILL_REACH} tiles (lit green).</p>}
                {selB.def === 'farm' && <p className="dim">{foodLinks(g, links(g.town).ok).baked.has(selB.id) ? 'Milled and baked: triple food.' : foodLinks(g, links(g.town).ok).milled.has(selB.id) ? 'Milled: double food. A bakery nearby adds half again.' : 'Not milled. A windmill within 12 tiles doubles it.'}</p>}
                {!selB.left && TECHS.filter((t) => t.at === selB.def && !has(g, t.id) && t.age <= g.age && (!t.race || t.race === g.race) && g.labs[selB.def]?.id !== t.id).map((t) => <TechRow key={t.id} g={g} id={t.id} run={run} />)}
                {selB.def !== 'townhall' && <button className="danger" onClick={() => { act((gg) => demolish(gg, selB.y * GRID_W + selB.x)); setSel(null); }}>{selB.left ? 'Cancel · full refund' : 'Demolish · half refund'}</button>}
              </div>
            )}
            {g.age === 1 && !TECHS.some((t) => t.race === g.race && has(g, t.id)) && (
              <button className="strip" onClick={() => setTab('research')}><Icon n="flag" size={18} /><span><b>Founding oath</b> · choose one of two</span><Icon n="arrow" size={16} /></button>
            )}
            {nextAge && !has(g, nextAge) && !g.labs.townhall && !researchBlock(g, nextAge) && (
              <button className="strip gold" onClick={() => run((gg) => startResearch(gg, nextAge))}><Icon n="crest" size={18} /><span><b>{TECH[nextAge].name}</b> · {costText(techCost(g, nextAge))}</span><Icon n="arrow" size={16} /></button>
            )}
            <div className="tools">
              <button className={tool === 'bulldoze' ? 'on danger' : ''} onClick={() => { setTool(tool === 'bulldoze' ? null : 'bulldoze'); setMoving(null); setSel(null); }}><Icon n="bulldoze" size={20} />Bulldoze</button>
              <button className={tool === 'move' ? 'on' : ''} onClick={() => { setTool(tool === 'move' ? null : 'move'); setMoving(null); setSel(null); }}><Icon n="move" size={20} />Move</button>
            </div>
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
                    <span className="dim"><b>{spare(g, r)}</b> could be called up · about {Math.floor(spare(g, r) / supplyPer(g, r))} regiment{Math.floor(spare(g, r) / supplyPer(g, r)) === 1 ? '' : 's'}</span>
                  </div>
                </button>
              );
            })}
            <p className="dim pad">Tap a race to colour its homes: green are happy, red are emptying. Other races move in when you build their homes and what they like nearby.</p>
          </div>
        )}

        {tab === 'army' && <ArmyTab g={g} flash={flash} goTo={goTo} />}

        {tab === 'research' && (
          <div className="scroll">
            {researching(g).map((r) => <div key={r.id} className="card accent"><span className="eyebrow">Researching at the {BUILDING[TECH[r.id].at].name}</span><h3>{TECH[r.id].name}</h3><div className="meter"><u style={{ width: `${(1 - r.left / r.total) * 100}%`, background: '#d8ad61' }} /></div><span className="dim">{Math.ceil(r.left)} seconds left</span></div>)}
            <p className="dim pad">Research happens inside buildings. Each building works on one thing at a time, so a library and a barracks can research side by side.</p>
            {g.age === 1 && !TECHS.some((t) => t.race === g.race && has(g, t.id)) && (
              <div className="card accent">
                <span className="eyebrow">Founding oath · you may swear only one</span>
                {TECHS.filter((t) => t.race === g.race).map((t) => <TechRow key={t.id} g={g} id={t.id} run={run} />)}
              </div>
            )}
            <h4>Available now</h4>
            {TECHS.filter((t) => !has(g, t.id) && t.age <= g.age && !researching(g).some((r) => r.id === t.id) && (!t.race || (t.race === g.race && !(t.rival && has(g, t.rival))))).map((t) => <TechRow key={t.id} g={g} id={t.id} run={run} showAt onGo={() => goTo(t.at)} />)}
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

/** The words that rise over a building when it is finished: what it adds. */
function finishLabel(def: string): string {
  const d = BUILDING[def];
  if (d.house) return `+${d.house.cap} homes`;
  if (d.out) return Object.entries(d.out).map(([r, v]) => `+${v} ${r}`).join(' ');
  if (QUARTERS[def]) return `+${QUARTERS[def]} regiments`;
  return `${d.name} ready`;
}

function TechRow({ g, id, run, showAt, onGo }: { g: Game; id: string; run: (fn: (gg: Game) => string | null | boolean) => void; showAt?: boolean; onGo?: () => void }) {
  const t = TECH[id], err = researchBlock(g, id);
  if (onGo) return (
    <div className="tech">
      <div><b>{t.name}</b><span className="dim">{BUILDING[t.at].name} · {t.desc}</span><span className="bc">{costText(techCost(g, id))} · {t.secs}s</span></div>
      <button onClick={onGo}>Go to the {BUILDING[t.at].name}</button>
    </div>
  );
  return (
    <div className={`tech ${err ? 'off' : ''}`}>
      <div><b>{t.name}</b><span className="dim">{showAt ? `${BUILDING[t.at].name} · ` : ''}{t.desc}</span><span className="bc">{costText(techCost(g, id))} · {t.secs}s</span>{err && <span className="warn">{err}</span>}</div>
      <button className={err ? '' : 'primary'} onClick={() => run((gg) => startResearch(gg, id))}>{id.startsWith('age') ? 'Advance' : 'Research'}</button>
    </div>
  );
}

function ArmyTab({ g, flash, goTo }: { g: Game; flash: (t: string) => void; goTo: (def: string) => void }) {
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
  const total = allRegs(g).length, queued = training(g).length;

  return (
    <div className="scroll">
      <div className="card">
        <span className="eyebrow">Regiments</span>
        <div className="big-row"><b>{total}{queued ? `+${queued}` : ''}</b><span>of {armyCap(g)} your barracks can quarter</span></div>
        <span className="dim">Soldiers are your people: each regiment calls up its men from your homes, and thinned ranks refill from them too. For more regiments, build another barracks, archery range or stables, here or in a province.</span>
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
          onDisband={() => { if (window.confirm('Send this regiment home? Its soldiers go back to their homes.')) act((gg) => disband(list, r, gg)); }} />
      ))}

      <h4>Train</h4>
      <p className="dim pad">Regiments are trained inside buildings. Tap one to open its training.</p>
      {drillYards(g).map((y) => {
        const q = g.train[trainKey(y.place, y.b.id)] ?? [];
        return (
          <button key={y.place + y.b.id} className="strip" onClick={() => (y.place === 'home' ? goTo(y.def) : flash(`Open ${y.name.replace('Barracks at ', '')} from the world map to train there`))}>
            <Thumb b={y.def} size={30} /><span><b>{y.name}</b> · {q.length ? `${UNIT[q[0].unit].name} ${Math.round((1 - q[0].left / q[0].total) * 100)}%${q.length > 1 ? ` · ${q.length - 1} waiting` : ''}` : 'idle'}</span><Icon n="arrow" size={16} />
          </button>
        );
      })}
      {!drillYards(g).length && <p className="warn pad">No barracks. Build one in the Military list.</p>}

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

/** Training inside a military building: what it can raise, and its queue. */
export function TrainPanel({ g, place, bldId, def, run }: { g: Game; place: string; bldId: number; def: string; run: (fn: (gg: Game) => string | null | boolean) => void }) {
  const key = trainKey(place, bldId), q = g.train[key] ?? [];
  const units = UNITS.filter((u) => u.needs !== 'never' && trainedAt(u.id) === def && (u.race === g.race || !u.needs || u.id === 'militia' || (!u.lvl && racePop(g, u.race) > 0)) && (place === 'home' || !u.age || u.age <= 2));
  return (
    <div className="sub">
      <span className="eyebrow">Training · quarters {QUARTERS[def] ?? 2} regiments</span>
      {q.map((j, i) => (
        <div key={j.id} className="post-q">
          <Thumb u={j.unit} size={34} />
          <span><b>{UNIT[j.unit].name}</b><i><u style={{ width: `${i === 0 ? (1 - j.left / j.total) * 100 : 0}%` }} /></i></span>
          <em>{i === 0 ? `${Math.ceil(j.left)} s` : 'next'}</em>
          <button className="mini" onClick={() => act((gg) => cancelTraining(gg, key, i))} aria-label="Cancel">✕</button>
        </div>
      ))}
      <div className="grid2">
        {units.map((u) => {
          const err = trainBlock(g, place, bldId, u.id);
          const locked = u.age > g.age || (!!u.lvl && g.lvl < u.lvl);
          return (
            <button key={u.id} disabled={locked} className={`bcard ${err ? 'off' : ''}`} onClick={() => { if (!err) sfx('march'); run((gg) => startTraining(gg, place, bldId, u.id)); }}>
              <span className="bg"><Thumb u={u.id} size={48} /></span>
              <span className="bn">{u.name}</span>
              <span className="bc">{locked ? `${AGES[u.age]} age` : `${costText(recruitCost(g, u.id))} · ${trainSecs(g, u.id)}s`}</span>
              <span className="bd">{err && !locked && !err.startsWith('Not enough') ? err : `${u.men} ${u.id === 'militia' ? 'townsfolk' : RACES[u.race].plural.toLowerCase()} from your homes · ${u.desc}`}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
