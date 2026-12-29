import { ArrowLeft, ArrowUp, Check, Hammer, Lock, Minus, Palette, Plus, RotateCcw, RotateCw, Trash2, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { typeOf, units, type PartKind, type Shape } from '../castle/parts';
import { FORK, MASTERY } from '../game/loop';
import { BUILDS, CROWNS, KEEPS, PARTS, RES, RES_NAME, TOWERS, SQUADS, TRAIN, TURRETS, WINGS, TROOPS, WALLS, plus, type Bag, type Res, type Unlock } from '../game/data';
import { CLOTHS, ROOFS, STONES } from '../game/look';
import type { Play } from '../game/play';
import type { Struct } from '../game/types';
import type { FeatureKind } from '../castle/plan';
import type { TowerKind } from '../castle/towers';
import { art, Btn, Cost, givenBy, many, nameOf, picOf, ResIcon } from './bits';
import { hot } from './Hud';

const Head = ({ play, pic, name, sub, level, top }: { play: Play; pic: string; name: string; sub: string; level?: number; top?: number }) => <header><img src={art(pic)} alt="" draggable={false} /><div><h3>{name}</h3>{level !== undefined && <span className="pips" aria-label={`Level ${level}`}>{Array.from({ length: top ?? 3 }, (_, i) => <i key={i} className={i < level ? 'on' : ''} />)}</span>}<p>{sub}</p></div><button type="button" className="x" onClick={() => play.choose(null)} aria-label="Close"><X size={20} /></button></header>;

function facts(play: Play, s: Struct): [string, string][] {
  const { sim } = play, hp: [string, string] = ['Strength', `${Math.round(s.hp)} of ${Math.round(s.max)}`];
  if (s.type === 'tower') { const l = TOWERS[s.kind as TowerKind].levels[s.level - 1]; return [['Each strike', `${Math.round(l.dmg * sim.power)}${l.shots ? ` x ${l.shots}` : ''}`], ['Reach', `${Math.round(sim.reach(s, 5))} m`], hp, ['Crew', String(sim.crew(s.kind as TowerKind, s.level))], ['Fallen to it', String(s.kills)]]; }
  if (s.type === 'keep') return [hp, ['Homes', String(KEEPS[s.level - 1].people + sim.part('great'))], ['Stores', String(sim.cap)]];
  if (s.type === 'build') { const m = sim.makes(s), out: [string, string][] = RES.filter((r) => m[r]).map((r) => [`${RES_NAME[r]} a minute`, `+${Math.round(m[r]!)}`]); if (s.kind === 'lumber' && s.yield < 0.75) out.push(['Trees around', 'too few']); return [...out, hp]; }
  return [hp];
}
const better = (s: Struct): string => { const l = s.level + 1; if (s.type === 'tower') { const a = TOWERS[s.kind as TowerKind].levels[s.level - 1], b = TOWERS[s.kind as TowerKind].levels[l - 1]; return b ? `Strikes ${Math.round((b.dmg * (b.shots ?? 1) / b.every) / (a.dmg * (a.shots ?? 1) / a.every) * 100 - 100)}% harder, reaches ${b.range - a.range} m further` : ''; } if (s.type === 'keep') { const k = KEEPS[l - 1]; return k ? `Homes for ${k.people - KEEPS[l - 2].people} more, more and bigger parts` : ''; } if (s.type === 'wall' || s.type === 'gate') return `${l === 2 ? 'Stone' : 'Great wall'}, ${s.type === 'gate' ? WALLS[l as 2]?.gateHp : WALLS[l as 2]?.hp} strength`; return s.kind === 'house' ? 'Room for more people' : s.kind === 'barracks' || s.kind === 'archery' ? 'Room for one more squad' : s.kind === 'store' ? 'Room for 700 more' : s.kind === 'smith' ? `Everyone hits 12% harder. ${l === 2 ? 'Arms knights' : 'Arms the royal guard'}` : 'Works harder'; };

function Trade({ play }: { play: Play }) {
  const { sim } = play, kinds = RES.filter((r) => r !== 'essence' || sim.has.has('build:arcanum')), [a, setA] = useState<Res>('gold'), [b, setB] = useState<Res>('stone'), [n, setN] = useState(100), get = Math.floor(n * sim.rate(a, b)), Pick = ({ v, set }: { v: Res; set: (r: Res) => void }) => <div className="pick">{kinds.map((r) => <button key={r} type="button" className={v === r ? 'on' : ''} onClick={() => set(r)} aria-label={RES_NAME[r]}><ResIcon r={r} size={24} /></button>)}</div>;
  return <div className="trade"><div className="seg3" role="group" aria-label="How much">{[100, 300, 1000].map((q) => <button key={q} type="button" className={n === q ? 'on' : ''} onClick={() => setN(q)}>{q}</button>)}</div><Pick v={a} set={setA} /><Btn tone="gold" disabled={a === b || sim.res[a] < n} onClick={() => { if (sim.trade(a, b, n)) { play.audio.ui('coin'); play.poke(); } }}>{n} <ResIcon r={a} size={18} /> for {get} <ResIcon r={b} size={18} /></Btn><Pick v={b} set={setB} /></div>;
}
function Hire({ play, at }: { play: Play; at: Struct }) {
  const { sim } = play, r = sim.roomIn(at);
  return <div className="hire"><p>{r.used} of {many(r.have, 'squad')}</p>{SQUADS.filter((k) => TRAIN[k].at.includes(at.kind as 'barracks')).map((k) => { const won = sim.has.has(`squad:${k}`), need = won ? sim.whyNotTrain(k, at) : `Won at ${givenBy(`squad:${k}`)}`; return <button key={k} type="button" className={need ? 'shut' : sim.whyNotSquad(k, at) ? 'poor' : ''} onClick={() => (need ? play.nope(need) : play.hire(k, at))} title={TROOPS[k].line}><img src={art(`unit/${k}`)} alt="" /><b>{TROOPS[k].name}</b>{need ? <small><Lock size={14} />{need}</small> : <Cost bag={TROOPS[k].cost} play={play} size={15} />}</button>; })}</div>;
}
/** Seen from above, the front at the bottom: what stands where, and where there is room. */
/** What a part gives when it is this big. */
const gives = (p: Shape) => { const d = PARTS[p.kind], n = units(p); return p.kind === 'roof' ? d.gain(0) : d.each ? d.gain(Math.round(d.each * n)) : `${Math.round(d.splendour * n)} splendour`; };
const soft = (w: string | null) => !w || /^Not enough/.test(w);
const plain = (kind: PartKind): Shape => ({ kind, x: 0, z: 0, ry: 0, w: typeOf(kind) === 'wing' ? 8.7 : 4.8, d: 4.8, floors: 1 });
const SHELF = [['Halls', WINGS], ['Towers', TURRETS], ['Top', CROWNS]] as const;
/** Everything that can be added to the keep. */
function Shelf({ play }: { play: Play }) {
  const { sim } = play, r = sim.room, [tab, setTab] = useState(0);
  return <div className="keepkit"><p>Halls and towers<b>{r.used} of {r.have}</b></p><div className="seg3" role="tablist">{SHELF.map(([n], i) => <button key={n} type="button" role="tab" aria-selected={tab === i} className={tab === i ? 'on' : ''} onClick={() => { setTab(i); play.audio.ui('click'); }}>{n}</button>)}</div>
    <div className="kinds" onPointerLeave={() => play.peekCrown(null)}>{SHELF[tab][1].map((k) => { const d = PARTS[k], on = sim.crown?.kind === k, low = d.from > sim.keep.level; return <button key={k} type="button" title={`${d.line} ${gives(plain(k))}`} className={`${on ? 'on' : low ? 'shut' : sim.can(d.cost) ? '' : 'poor'}${hot(play, `part:${k}`)}`} onPointerEnter={(e) => { if (tab === 2 && e.pointerType === 'mouse') play.peekCrown(on || low ? null : k); }} onClick={() => play.startPart(k)}><img src={art(`part/${k}`)} alt="" draggable={false} /><b>{d.name}</b>{on ? <small><Check size={14} />There now</small> : low ? <small><Lock size={13} />Keep {d.from}</small> : <Cost bag={d.cost} play={play} size={14} />}</button>; })}</div></div>;
}
/** The hall or tower in your hands. */
function Drafting({ play }: { play: Play }) {
  const { sim } = play, f = play.draft!, p = f.p, d = PARTS[p.kind], old = f.id < 0 ? null : sim.partOf(f.id), wing = typeOf(p.kind) === 'wing', busy = !!old && old.built < 1, back = RES.some((r) => f.back[r]);
  const row = (what: 'w' | 'd' | 'floors' | 'ry', name: string, v: string, less: ReactNode = <Minus size={18} />, more: ReactNode = <Plus size={18} />) => <div><span>{name}</span><button type="button" onClick={() => play.nudge(what, -1)} aria-label={`${name}: less`}>{less}</button><b>{v}</b><button type="button" onClick={() => play.nudge(what, 1)} aria-label={`${name}: more`}>{more}</button></div>;
  return <aside className="sel panel place"><header><img src={art(`part/${p.kind}`)} alt="" draggable={false} /><div><h3>{d.name}</h3><p>{busy ? (sim.keep.built < 1 ? 'Waits for the keep' : `Going up: ${Math.round(old!.built * 100)}%`) : gives(p)}</p>{!!d.each && !busy && <p className="gold">+{Math.round(d.splendour * units(p))} splendour</p>}</div><button type="button" className="x" onClick={() => { play.letGo(); play.poke(); }} aria-label="Back to the keep"><ArrowLeft size={20} /></button></header>
    {!busy && <div className="sizes">{row('w', wing ? 'Width' : 'Thickness', `${p.w.toFixed(wing ? 0 : 1)} m`)}{wing && row('d', 'Depth', `${p.d.toFixed(1)} m`)}{row('floors', 'Height', many(p.floors, 'floor'))}{(wing || p.kind === 'square' || p.kind === 'bell') && row('ry', 'Turn', `${Math.round((p.ry * 180) / Math.PI)}°`, <RotateCcw size={18} />, <RotateCw size={18} />)}</div>}
    <div className="acts">{!busy && (f.same ? <p className="how">Pull an arrow to change it.</p> : <Btn tone="gold" className={`up${hot(play, 'part-build')}`} disabled={!soft(f.why)} onClick={() => play.buildPart()}><span>{old ? 'Change it' : 'Build'}<Cost bag={f.cost} play={play} size={16} /></span>{!soft(f.why) ? <small>{f.why}</small> : back ? <small>You get back <Cost bag={f.back} size={14} /></small> : null}</Btn>)}{old && <Btn className="sell" onClick={() => play.dropPart(old)}><Trash2 size={18} />{old.fresh ? 'Undo' : 'Pull down'}<Cost bag={sim.partWorth(old)} size={16} /></Btn>}</div></aside>;
}
export function StylePanel({ play, close }: { play: Play; close: () => void }) {
  useEffect(() => { play.styling = true; return () => { play.styling = false; }; }, [play]); // no glow on the chosen part while you pick a stone
  const { sim, look } = play, Sw = <K extends string>({ list, now, pre, set }: { list: Record<K, { name: string; swatch: string }>; now: K; pre: string; set: (k: K) => void }) => <div className="swatches">{(Object.keys(list) as K[]).map((k) => { const lock = !sim.has.has(`${pre}:${k}` as Unlock); return <button key={k} type="button" className={`${now === k ? 'on' : ''}${lock ? ' locked' : ''}`} onClick={() => (lock ? play.nope(`Won at ${givenBy(`${pre}:${k}` as Unlock)}`) : set(k))}><i style={{ background: list[k].swatch }}>{lock && <Lock size={16} />}</i>{list[k].name}</button>; })}</div>;
  return <aside className="sel panel stylepanel"><header><div><h3>Stone, roofs and colours</h3></div><button type="button" className={`x${hot(play, 'styled')}`} onClick={close} aria-label="Close"><X size={20} /></button></header><Sw list={STONES} now={look.stone} pre="stone" set={(stone) => play.restyle({ stone })} /><Sw list={ROOFS} now={look.roof} pre="roof" set={(roof) => play.restyle({ roof })} /><div className="cloths">{CLOTHS.map((c) => <button key={c} type="button" className={look.cloth === c ? 'on' : ''} style={{ background: c }} onClick={() => play.restyle({ cloth: c })} aria-label={`Banner colour ${c}`} />)}</div></aside>;
}

/** The third level is a fork: one way or the other. */
function Fork({ play, s }: { play: Play; s: Struct }) {
  const { sim } = play, up = s.level === 2 ? sim.next(s) : null, cost = up ? up.cost : sim.relearnCost(s), shut = up?.why && !/^Not enough/.test(up.why) ? up.why : null;
  return <div className="fork"><p>{shut ?? (up ? 'Level 3: choose one' : s.mastery ? 'It has learned' : 'Choose one, for nothing')}{!shut && (up || Object.keys(cost).length > 0) && <Cost bag={cost} crew={up ? sim.crew(s.kind as TowerKind, 3) - sim.crew(s.kind as TowerKind, 2) : 0} play={play} size={15} />}</p><div>{FORK[s.kind as TowerKind].map((w) => { const on = s.mastery === w; return <button key={w} type="button" className={on ? 'on' : ''} disabled={!!shut || on} onClick={() => play.master(s, w)}><b>{on && <Check size={16} />}{MASTERY[w].name}</b><small>{MASTERY[w].line}</small></button>; })}</div></div>;
}
export function Selection({ play }: { play: Play }) {
  const { sim, sel: s, squad: q, picked } = play, [style, setStyle] = useState(false); if (style) return <StylePanel play={play} close={() => setStyle(false)} />;
  if (picked.length > 1) return <aside className="sel panel"><header><div><h3>{picked.length} squads</h3></div><button type="button" className="x" onClick={() => play.choose(null)} aria-label="Close"><X size={20} /></button></header><div className="group">{picked.map((o) => <button key={o.id} type="button" onClick={() => play.choose(null, o)} aria-label={`Only ${TROOPS[o.kind].name}`}><img src={art(`unit/${o.kind}`)} alt="" draggable={false} /><b>{o.men.filter((m) => !m.dead).length}</b></button>)}</div><p className="how">{play.touch ? 'Tap' : 'Right-click'} the ground to send them all.</p></aside>;
  if (q) { const d = TROOPS[q.kind], live = q.men.filter((m) => !m.dead).length; return <aside className="sel panel"><Head play={play} pic={`unit/${q.kind}`} name={d.name} sub={q.kind === 'hero' && !live ? 'Down. Back at dawn.' : `${live} of ${d.count}`} /><p className="line">{d.line}</p><p className="how">{play.touch ? 'Tap' : 'Right-click'} the ground to send them there.</p>{q.kind !== 'hero' && <Btn onClick={() => { sim.disband(q); play.choose(null); }}><Trash2 size={18} />Send home<Cost bag={Object.fromEntries(Object.entries(d.cost).map(([k, v]) => [k, Math.round(v! * 0.4)]))} size={15} /></Btn>}</aside>; }
  if (!s) return null; if (s.type === 'keep' && !s.ruin && play.draft) return <Drafting play={play} />;
  const next = sim.next(s), top = s.type === 'keep' ? 5 : s.type === 'build' && !BUILDS[s.kind as FeatureKind].up ? 0 : 3, line = s.ruin ? 'Only rubble left. The foundations still stand.' : s.built < 1 ? `Going up: ${Math.round(s.built * 100)}%` : s.type === 'tower' ? TOWERS[s.kind as TowerKind].line : s.type === 'build' ? BUILDS[s.kind as FeatureKind].line : s.type === 'keep' ? 'If it falls, all is lost.' : s.type === 'gate' ? 'Open by day, shut by night.' : 'It holds them where your towers can see them.';
  const run = s.type === 'wall' || s.type === 'gate' ? sim.linked(s).filter((w) => w.level === s.level && !w.ruin && w.built >= 1) : [], runCost = run.reduce<Bag>((a, w) => { const n = sim.next(w); return n ? plus(a, n.cost) : a; }, {});
  return (
    <aside className="sel panel">
      <Head play={play} pic={picOf(s)} name={nameOf(s)} sub={line} level={top ? s.level : undefined} top={top} />
      {!s.ruin && s.built >= 1 && <dl>{facts(play, s).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      {s.type === 'keep' && !s.ruin && <Shelf play={play} />}
      {s.kind === 'market' && s.built >= 1 && !s.ruin && <Trade play={play} />}
      {(s.kind === 'barracks' || s.kind === 'archery') && s.built >= 1 && !s.ruin && <Hire play={play} at={s} />}
      {s.type === 'tower' && s.level >= 2 && !s.ruin && s.built >= 1 && <Fork play={play} s={s} />}
      <div className="acts">
        {s.ruin ? <Btn tone="gold" onClick={() => play.mend(s)}><Hammer size={18} />Rebuild<Cost bag={sim.rebuildCost(s)} play={play} size={16} /></Btn>
          : next && s.built >= 1 && !(s.type === 'tower' && s.level === 2) ? <Btn tone="gold" className={`up${hot(play, 'up')}`} disabled={!!next.why && !/^Not enough/.test(next.why)} onClick={() => play.upgrade([s])}><span><ArrowUp size={18} />{s.type === 'keep' ? 'Raise the keep' : `Level ${next.level}`}<Cost bag={next.cost} crew={s.type === 'tower' ? sim.crew(s.kind as TowerKind, next.level) - sim.crew(s.kind as TowerKind, s.level) : 0} play={play} size={16} /></span><small>{next.why && !/^Not enough/.test(next.why) ? next.why : better(s)}</small></Btn> : null}
        {!s.ruin && run.length > 1 && next && <Btn onClick={() => play.upgrade(run)}><ArrowUp size={18} />The whole wall ({run.length})<Cost bag={runCost} play={play} size={16} /></Btn>}
        {s.type === 'keep' && <Btn className={hot(play, 'style')} onClick={() => { play.audio.ui('open'); setStyle(true); }}><Palette size={18} />Stone, roofs and colours</Btn>}
        {s.type !== 'keep' && <Btn className="sell" onClick={() => play.sell(s)}><Trash2 size={18} />{s.ruin ? 'Clear away' : s.fresh ? 'Undo' : 'Pull down'}<Cost bag={sim.worth(s)} size={16} /></Btn>}
      </div>
    </aside>
  );
}
