// A province you hold: a clearing where settlers build, then work its land or live as a suburb.
import { useEffect, useRef, useState } from 'react';
import { CityScene, type Ghost } from '../city/city3d';
import { CITY_DEF, GATHER_KIND, POST_DEFS, PROV_SIZE, SITE_KIND } from '../game/data';
import {
  clock, costText, exposure, kindsOf, workable, yieldShare, postMove, postMoveBlock, clearing, firstOf, postKind, postMenu, postMaxOf, provSize, postBuilding, postCap, postModel, postName, postPlace, postPlaceBlock, postRemove, siteYield, supplied,
  type Game,
} from '../game/state';
import { sfx } from './audio';
import { Icon } from './Icon';
import { act } from './store';
import { Thumb } from './thumbs';
import { TrainPanel } from './CityView';


const EXPO = { safe: 'Safe', watch: 'Guarded', danger: 'Exposed' } as const;

export function OutpostView({ g, id, onMap }: { g: Game; id: string; onMap: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<CityScene | null>(null);
  const c = g.cities[id], def = CITY_DEF[id], k = SITE_KIND[def.site!];
  const post = c.post!;
  const { w: POST_W, h: POST_H } = clearing(c);
  const first = firstOf(c), town = postKind(c) === 'town';
  const [tool, setTool] = useState<string | null>(post.town.bl.length ? null : first);
  const [spot, setSpot] = useState<number | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [moving, setMoving] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const flash = (t: string) => { sfx('error'); setNote(t); window.setTimeout(() => setNote((m) => (m === t ? '' : m)), 2400); };

  const d = tool ? POST_DEFS[tool] : null;
  // the footprint snaps inside the clearing, so tapping near the trees puts a building flush against them
  const at = (tile: number, w: number, h: number) => ({ x: Math.max(0, Math.min(POST_W - w, (tile % POST_W) - Math.floor(w / 2))), y: Math.max(0, Math.min(POST_H - h, Math.floor(tile / POST_W) - Math.floor(h / 2))) });
  const live = useRef({ tool, spot, moving });
  live.current = { tool, spot, moving };

  const build = (tile: number) => {
    const t = live.current.tool;
    if (!t) return;
    const D = POST_DEFS[t], p = at(tile, D.w, D.h);
    const e = act((gg) => postPlace(gg, id, t, p.x, p.y, D.w, D.h));
    if (e) { flash(e); return; }
    sfx('build');
    // after the hall, go straight on to houses; anything else stays in hand for another
    if (t === first) setTool(town ? 'townhouse' : 'house');
  };

  useEffect(() => {
    const sc = new CityScene(canvasRef.current!, def.biome, { w: POST_W, h: POST_H, gate: false, wild: workable(id) });
    sceneRef.current = sc;
    sc.onTap = (tile) => {
      const L = live.current;
      if (tile === null) { setSel(null); setSpot(null); return; }
      if (L.moving !== null) {
        const b = g.cities[id].post?.town.bl.find((q) => q.id === L.moving);
        if (!b) { setMoving(null); return; }
        const p = at(tile, b.w, b.h), e = act((gg) => postMove(gg, id, b.id, p.x, p.y));
        if (e) flash(e); else { sfx('build'); sceneRef.current?.burst(p.x + b.w / 2, p.y + b.h / 2, 'dust'); setMoving(null); }
        return;
      }
      if (L.tool) { setSpot(tile); build(tile); return; }
      const o = g.cities[id].post?.town.occ[tile] ?? 0;
      setSel(o > 0 ? o : null);
    };
    sc.onHover = (tile) => { if ((live.current.tool || live.current.moving !== null) && tile !== null) setSpot(tile); };
    sc.onPaint = (tile) => { if (!live.current.tool && live.current.moving === null) return false; setSpot(tile); return true; };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setTool(null); setSpot(null); setMoving(null); } };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); sc.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const sc = sceneRef.current;
    if (!sc || !c.post) return;
    let ghost: Ghost | null = null;
    const mv = moving !== null ? c.post.town.bl.find((q) => q.id === moving) : undefined;
    if (mv && spot !== null) { const p = at(spot, mv.w, mv.h); ghost = { ...p, model: mv.model ?? postModel(g, c, mv.def), w: mv.w, h: mv.h, ok: !postMoveBlock(g, id, mv.id, p.x, p.y), radius: 0 }; }
    else if (d && spot !== null) { const p = at(spot, d.w, d.h); ghost = { ...p, model: postModel(g, c, tool!), w: d.w, h: d.h, ok: !postPlaceBlock(g, id, tool!, p.x, p.y, d.w, d.h), radius: 0 }; }
    sc.sync(c.post.town, { lifted: moving, labels: (b) => `${postName(c, b.def)} ready`, sel, ghost, bad: new Set(), heat: null, reach: null, pop: g.t < c.post.arrive ? 0 : c.post.pop }, true);
  });

  if (!c.post || c.owner !== 'player') {
    return <div className="city-wrap"><div className="side"><div className="card"><h3>{def.name}</h3><p className="warn">This outpost is no longer yours.</p><button className="primary big" onClick={onMap}>Back to the map</button></div></div></div>;
  }
  const y = siteYield(g, c), ex = exposure(g, id), cut = !supplied(g).has(id);
  const walking = g.t < post.arrive;
  const site = postBuilding(c);
  const queue = post.town.bl.filter((b) => b.left);
  const selB = sel !== null ? post.town.bl.find((b) => b.id === sel) : undefined;
  const hasHall = post.town.bl.some((b) => b.def === first);

  return (
    <div className="city-wrap">
      <div className="city-stage">
        <canvas ref={canvasRef} />
        <div className="city-title"><h2>{def.name}</h2><span>{town ? 'Town' : 'Outpost'} · {PROV_SIZE[provSize(id)].name} · {kindsOf(id).map((x) => SITE_KIND[x].name).join(' · ')} · {Math.floor(post.pop)} {town ? 'people' : 'villagers'}</span></div>
        {tool && (
          <div className="stage-hint">
            {postName(c, tool)}: click to place · Esc stops
            <button onClick={() => { setTool(null); setSpot(null); }}>Done</button>
          </div>
        )}
        {moving !== null && <div className="stage-hint">Moving: click where it goes · Esc drops it back<button onClick={() => setMoving(null)}>Done</button></div>}
        {!tool && walking && <div className="stage-hint">Settlers on the way · {clock(post.arrive - g.t)}</div>}
        <div className="b-cam">
          <button aria-label="Zoom in" onClick={() => sceneRef.current?.rig.zoomBy(0.8)}><Icon n="plus" size={18} /></button>
          <button aria-label="Zoom out" onClick={() => sceneRef.current?.rig.zoomBy(1.25)}><Icon n="minus" size={18} /></button>
          <button aria-label="Turn left" onClick={() => sceneRef.current?.rig.turnBy(0.4)}><Icon n="turnl" size={18} /></button>
          <button aria-label="Turn right" onClick={() => sceneRef.current?.rig.turnBy(-0.4)}><Icon n="turnr" size={18} /></button>
        </div>
        {note && <div className="b-msg">{note}</div>}
      </div>
      <aside className="side wide">
        <div className="scroll">
          <div className="card accent">
            <span className="eyebrow">Province · {walking ? 'settlers on the way' : cut ? 'cut off' : EXPO[ex.level]}</span>
            <div className="big-row"><b>{cut ? '0' : `+${Math.round(y.total)}`}</b><span>a minute to your capital</span></div>
            {!cut && y.total > 0 && <div className="yield-row">{Object.entries(y.out).filter(([, v]) => (v ?? 0) >= 0.5).map(([r, v]) => <span key={r}><Icon n={r} size={16} />+{Math.round(v!)}</span>)}{y.tax > 0 && <em>incl. {Math.round(y.tax)} tax</em>}</div>}
            <div className="rows">
              <div><Icon n="people" size={18} /><span>{Math.floor(post.pop)} {town ? 'people' : 'villagers'} · room for {postCap(c)}</span><em>{y.builders ? `${y.builders} building` : town ? `${Math.round(y.tax)} gold in taxes` : y.idle ? `${y.idle} idle, paying tax` : y.gatherers ? `${Math.round(y.staffed * 100)}% staffed` : 'idle'}</em></div>
            </div>
            {cut && <p className="warn">No chain of your land links it to the capital.</p>}
            {ex.level === 'danger' && !walking && <p className="warn">{ex.who} nearby could burn it. Guard it from the map.</p>}
          </div>

          {queue.length > 0 && (
            <div className="card">
              <span className="eyebrow">Building{walking ? ' · starts when the settlers arrive' : ''}</span>
              {queue.map((b) => (
                <div key={b.id} className="post-q">
                  <Thumb b={b.model ?? b.def} size={34} />
                  <span><b>{postName(c, b.def)}</b><i><u style={{ width: `${(1 - (b.left ?? 0) / (b.total ?? 1)) * 100}%` }} /></i></span>
                  <em>{b === site && !walking ? clock(((b.left ?? 0) * 4) / Math.max(1, y.builders)) : 'waiting'}</em>
                </div>
              ))}
            </div>
          )}

          {selB && (
            <div className="card">
              <div className="selcard">
                <Thumb b={selB.model ?? selB.def} size={72} />
                <div><h3>{postName(c, selB.def)}</h3><p className="hint">{selB.left ? 'Under construction' : POST_DEFS[selB.def].desc}</p></div>
              </div>
              {selB.def === 'barracks' && !selB.left && <TrainPanel g={g} place={id} bldId={selB.id} def="barracks" run={(fn) => { const e = act(fn); if (typeof e === 'string') flash(e); }} />}
              <button onClick={() => { setMoving(selB.id); setTool(null); setSel(null); }}><Icon n="move" size={18} />Move</button>
              {selB.def !== first && <button className="danger" onClick={() => { act((gg) => postRemove(gg, id, selB.id)); setSel(null); }}>{selB.left ? 'Cancel · full refund' : 'Pull down · half refund'}</button>}
            </div>
          )}

          <div className="card">
            <span className="eyebrow">Lay out</span>
            <div className="post-build">
              {postMenu(c).map((key) => {
                const D = POST_DEFS[key];
                const n = post.town.bl.filter((b) => b.def === key).length, max = postMaxOf(g, c, key);
                const locked = !hasHall && key !== first;
                const full = n >= max;
                return (
                  <button key={key} className={tool === key ? 'on' : ''} disabled={locked || full} onClick={() => { setTool(tool === key ? null : key); setSpot(null); setSel(null); }}>
                    <Thumb b={postModel(g, c, key)} size={38} />
                    <span><b>{postName(c, key)}{max >= 99 ? (n ? ` · ${n}` : '') : max > 1 ? ` · ${n}/${max}` : ''}</b><em>{full ? (post.town.bl.some((b) => b.def === key && b.left) ? 'Under way' : 'Built') : locked ? `Build the ${POST_DEFS[first].name.toLowerCase()} first` : `${costText(D.cost) || 'Free'} · ${D.secs}s${GATHER_KIND[key] && yieldShare(id, GATHER_KIND[key]) < 1 ? ' · 60% here' : ''}`}</em></span>
                  </button>
                );
              })}
            </div>
            <p className="dim">{key0(c.post.town.bl.length, k.gatherer, true)}</p>
          </div>
          <button className="primary big" onClick={onMap}><Icon n="arrow" size={18} />Back to the map</button>
        </div>
      </aside>
    </div>
  );
}

/** The next step, in one short line. */
function key0(n: number, gatherer: string, edge: boolean) {
  return n === 0 ? `First the hall, then houses, then a ${gatherer.toLowerCase()}.` : `Villagers build one thing at a time.${edge ? ' Woodcutters, quarries and mines stand at the edge. Villagers without work pay tax.' : ''}`;
}
