import { Bell, Camera, Eye, FastForward, Flame, Hammer, Lock, Menu, Pause, Play as Go, RotateCw, Snowflake, Target, X, Zap, Undo2, Check, Moon, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BUILDS, FOES, NIGHTS, POWERS, RANKS, RES, RES_NAME, TOWERS, WALLS, type FoeKind, type Group, type PowerKind, type Res, type Unlock } from '../game/data';
import { GRADE, type Play, type Tool } from '../game/play';
import { side } from '../game/sim';
import type { FeatureKind } from '../castle/plan';
import type { TowerKind } from '../castle/towers';
import { ANSWERS, GUESTS, PLANS } from '../game/loop';
import { Dawn, Omens } from './Dawn';
import { PhoneTop } from './PhoneTop';
import { art, Btn, clock, Cost, givenBy, many, ResIcon, SHIELD, usePhone } from './bits';

export const POWER_ICON: Record<PowerKind, ReactNode> = { volley: <Target />, masons: <Hammer />, lightning: <Zap />, frost: <Snowflake />, meteor: <Flame /> };
const KEYS = ['Z', 'X', 'C', 'V', 'B'];

function Stores({ play }: { play: Play }) {
  const { sim } = play, inc = sim.income, cap = sim.cap, pp = sim.people, sp = sim.splendour, want = sim.def.splendour, [open, setOpen] = useState<string | null>(null), prev = useRef<Record<string, number>>({}), [bump, setBump] = useState<Record<string, number>>({});
  useEffect(() => { const b: Record<string, number> = {}; for (const r of RES) if (prev.current[r] !== undefined && sim.res[r] - prev.current[r] > 12) b[r] = Date.now(); if (Object.keys(b).length) setBump((o) => ({ ...o, ...b })); for (const r of RES) prev.current[r] = sim.res[r]; });
  const essence = sim.has.has('build:arcanum') || sim.res.essence > 0, list = RES.filter((r) => r !== 'essence' || essence);
  return (
    <div className="stores">
      <div className="row">
        {list.map((r) => { const full = sim.res[r] >= cap - 0.5; return (
          <button key={r} type="button" className={`res${full ? ' full' : ''}`} onClick={() => setOpen(open === r ? null : r)} aria-label={`${RES_NAME[r]}: ${Math.floor(sim.res[r])}`}>
            <span className={`ic${Date.now() - (bump[r] ?? 0) < 700 ? ' bump' : ''}`}><ResIcon r={r} size={26} /></span><span><b>{Math.floor(sim.res[r])}</b><small>{full ? 'full' : `+${Math.round(inc[r])} a min`}</small></span>
          </button>); })}
      </div>
      <div className="row two">
        <button type="button" className={`res small${pp.used > pp.have ? ' short' : ''}`} onClick={() => setOpen(open === 'people' ? null : 'people')}><ResIcon r="people" size={21} /><b>{pp.have - pp.used}</b><small>free of {pp.have}</small></button>
        <button type="button" className="res small" onClick={() => setOpen(open === 'splendour' ? null : 'splendour')}><ResIcon r="splendour" size={21} /><b>{sp}</b><small>{sp >= want ? 'splendid' : `of ${want}`}</small><i className="meter"><i style={{ width: `${Math.min(100, (sp / want) * 100)}%` }} /></i></button>
      </div>
      {(sim.guests.length > 0 || sim.plans.length > 0) && <div className="friends">{sim.guests.map((g) => <button key={g} type="button" title={`${GUESTS[g].name}. ${GUESTS[g].line}`} onClick={() => setOpen(open === g ? null : g)}><img src={art(GUESTS[g].pic)} alt={GUESTS[g].name} /></button>)}{sim.plans.map((g) => <button key={g} type="button" className="plan" title={`${PLANS[g].name}. ${PLANS[g].line} ${PLANS[g].but}`} onClick={() => setOpen(open === g ? null : g)}><img src={art(PLANS[g].pic)} alt={PLANS[g].name} /></button>)}</div>}
      {open && <p className="note panel" onClick={() => setOpen(null)}>{GUESTS[open] ? `${GUESTS[open].name}. ${GUESTS[open].line}` : PLANS[open] ? `${PLANS[open].name}. ${PLANS[open].line} ${PLANS[open].but}` : open === 'people' ? 'Towers, workshops and soldiers need people. Houses and a bigger keep bring them.' : open === 'splendour' ? `How fine the castle looks. More splendour, more gold at dawn. Reach ${want} for a crown.${sim.mark !== null ? ` At ${sim.mark}, somebody asks to stay.` : ''}` : `${RES_NAME[open as Res]}: room for ${cap}. A storehouse or a bigger keep makes more room.`}</p>}
    </div>
  );
}

/** The sun crosses this arch by day, the moon by night. */
function Arch({ play }: { play: Play }) {
  const { sim } = play, day = sim.phase === 'day', night = sim.phase === 'night', total = sim.dayLen, foes = sim.foes.reduce((n, f) => n + (f.dead ? 0 : 1), 0), all = Object.values(sim.plan.count).reduce((a, b) => a + (b ?? 0), 0) + (sim.plan.boss ? 1 : 0);
  const p = day ? (sim.free ? 0.5 : 1 - Math.max(0, sim.clock) / total) : sim.phase === 'dusk' ? sim.since / 5 * 0.06 : sim.phase === 'dawn' ? 0.96 : 0.06 + 0.88 * (1 - Math.exp(-sim.since / 80)), a = Math.PI * (1 - p), x = 160 + Math.cos(a) * 138, y = 70 - Math.sin(a) * 56, len = Math.PI * Math.sqrt((138 ** 2 + 56 ** 2) / 2), soon = day && !sim.free && sim.clock < 20;
  const known = sim.plan.fronts.slice(0, sim.plan.fronts.length - sim.plan.hidden);
  return (
    <div className={`arch${day ? '' : ' night'}${soon ? ' soon' : ''}`}>
      <svg viewBox="0 0 320 78" aria-hidden="true">
        <path d="M22 70A138 56 0 0 1 298 70" className="way" /><path d="M22 70A138 56 0 0 1 298 70" className="gone" strokeDasharray={`${len * p} 999`} />
        {[0.25, 0.5, 0.75].map((q) => <circle key={q} cx={160 - Math.cos(q * Math.PI) * 138} cy={70 - Math.sin(q * Math.PI) * 56} r="2.4" className="stud" />)}
        <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>{day || sim.phase === 'dawn' ? <g className="sun">{Array.from({ length: 12 }, (_, i) => <path key={i} d="M-2.1 -9.6 0 -16.5 2.1 -9.6z" transform={`rotate(${i * 30})`} />)}<circle r="8.6" /></g> : <path className="moon" d="M4.5 -9.8A10.4 10.4 0 1 0 4.5 9.8 8.2 8.2 0 0 1 4.5 -9.8z" />}</g>
      </svg>
      <div className="words">
        {day && (sim.free ? <><h2>Peace</h2><p>{sim.stats.nights} nights held</p></> : <><h2>{sim.plan.last ? 'Last night' : `Night ${sim.attack}`}{!sim.held && <b>{clock(sim.clock)}</b>}</h2><p>{sim.plan.boss ? FOES[sim.plan.boss].name : `${sim.attack} of ${sim.def.attacks}`}{sim.rank && !sim.plan.boss ? `, ${RANKS[sim.rank].name}` : ''}{sim.plan.night !== 'clear' ? `, ${NIGHTS[sim.plan.night].name.toLowerCase()}` : ''}</p></>)}
        {sim.phase === 'dusk' && <><h2>The sun is down</h2><p>They come from the {play.words(known)}</p></>}
        {night && <><h2>{foes}<b>at the walls</b></h2><p>{Math.min(all, sim.stats.kills)} fallen this siege</p></>}
        {sim.phase === 'dawn' && <><h2>Dawn</h2><p>You held</p></>}
      </div>
      {(night || sim.keep.hp < sim.keep.max * 0.98) && <div className={`life${sim.keep.hp < sim.keep.max * 0.35 ? ' low' : ''}`}><span>Keep</span><i><i style={{ width: `${(sim.keep.hp / sim.keep.max) * 100}%` }} /></i></div>}
      {sim.boss && !sim.boss.dead && <div className="life boss"><span>{sim.boss.def.name}</span><i><i style={{ width: `${Math.max(0, sim.boss.hp / sim.boss.max) * 100}%` }} /><s style={{ left: '33.3%' }} /><s style={{ left: '66.6%' }} /></i></div>}
    </div>
  );
}

/** One shield for each road they will use tonight, and how well it is watched. */
function Roads({ play }: { play: Play }) {
  const { sim, routes } = play; if (sim.phase !== 'day' || sim.free || !routes.length || play.lesson?.has('roads') === false) return null; const g = sim.land.map.gates;
  return <div className="roads">{routes.map((r) => <button key={r.front} type="button" className={`road g${r.grade}`} onClick={() => { const q = play.routes.find((o) => o.front === r.front)!, p = q.pts.find(([x, z]) => Math.hypot(x, z) < 46) ?? q.pts[0]; if (p) play.goto(p[0], p[1], 92); if (!play.scout) play.look3(true); }}><b>{side(g[r.front].x, g[r.front].z)}</b><span>{GRADE[r.grade]}</span></button>)}{!sim.free && sim.plan.answers.length > 0 && <button type="button" className="road learnt" title="What they learned from you" onClick={() => !play.scout && play.look3(true)}><b>{sim.plan.answers.length > 1 && !sim.plan.veiled ? `${sim.plan.answers.length} answers` : ANSWERS[sim.plan.answers[0]].name}</b><span>they learned</span></button>}{sim.plan.hidden > 0 && <span className="road hid"><b>?</b><span>one more road</span></span>}</div>;
}

/** Glows while the lesson waits for it. */
export const hot = (play: Play, id: string) => (play.lesson?.press === id ? ' hot' : '');

function Controls({ play }: { play: Play }) {
  const n = play.paused ? 0 : play.speed;
  return <div className="controls">
    {!play.lesson && play.sim.undoable && <button type="button" className="round" onClick={() => play.undo()} aria-label="Take the last step back" title="One step back (Ctrl+Z)"><Undo2 size={22} /></button>}
    {!play.yard && <div className="seg" role="group" aria-label="Speed"><button type="button" className={n === 0 ? 'on' : ''} onClick={() => play.setSpeed(0)} aria-label={play.paused ? 'Go on' : 'Pause'} title="Space">{play.paused ? <Go size={20} /> : <Pause size={20} />}</button>{[1, 2, 3].map((k) => <button type="button" key={k} className={n === k ? 'on' : ''} onClick={() => play.setSpeed(k)} aria-label={`Speed ${k}`} title={`Key ${k}`}>{k === 1 ? <Go size={18} /> : k === 2 ? <FastForward size={20} /> : <span className="x3">x3</span>}</button>)}</div>}
    <button type="button" className={`round${play.scout ? ' on' : ''}${hot(play, 'eye')}`} onClick={() => play.look3(!play.scout)} aria-label="Scouts' view" title="Scouts' view (Tab)"><Eye size={22} /></button>
    <button type="button" className="round" onClick={() => play.shoot(true)} aria-label="Take a picture" title="Take a picture (F)"><Camera size={21} /></button>
    <button type="button" className="round" onClick={() => { play.menu = true; play.audio.ui('open'); play.poke(); }} aria-label="Menu" title="Menu (Esc)"><Menu size={22} /></button>
  </div>;
}

// ------------------------------------------------------------ building
interface Card { id: string; name: string; line: string; pic: string; cost?: import('../game/data').Bag; crew?: number; per?: boolean; need?: Unlock; tool?: Tool; key?: string; left?: string }
type Tab = 'walls' | 'towers' | Group | 'men';
const TABS: [Tab, string, string][] = [['walls', 'Walls', 'wall/2'], ['towers', 'Towers', 'tower/archer2'], ['work', 'Work', 'build/lumber'], ['town', 'Town', 'build/market'], ['men', 'Soldiers', 'unit/swordsman'], ['beauty', 'Beauty', 'build/fountain']];
function cards(tab: Tab, play: Play): Card[] {
  const { sim } = play, build = (g: (k: FeatureKind) => boolean) => (Object.keys(BUILDS) as FeatureKind[]).filter(g).map((k): Card => { const d = BUILDS[k], n = [...sim.structs.values()].filter((s) => s.kind === k && !s.ruin).length; return { id: k, name: d.name, line: `${d.line}`, pic: `build/${k}`, cost: d.cost, crew: Math.max(0, -(d.people ?? 0)), need: `build:${k}`, tool: { t: 'build', kind: k, ry: 0, look: 0 }, left: d.max ? `${n} of ${d.max}` : undefined }; });
  if (tab === 'walls') return [...([1, 2, 3] as const).map((l): Card => ({ id: `w${l}`, name: WALLS[l].name, line: l === 1 ? 'Quick and cheap. Click where it starts, then where it ends.' : l === 2 ? 'Real masonry. Bowmen can stand on it.' : 'As high as a house, with stones the size of oxen.', pic: `wall/${l}`, cost: Object.fromEntries(Object.entries(WALLS[l].per).map(([k, v]) => [k, v * 10])), per: true, need: l === 3 ? 'wall:3' : undefined, tool: { t: 'wall', level: l } })), { id: 'gate', name: 'Gate', line: 'Set it into a straight wall. Closed at night. They will aim for it.', pic: 'wall/gate2', cost: WALLS[1].gate, tool: { t: 'gate' } }];
  if (tab === 'towers') return (Object.keys(TOWERS) as TowerKind[]).map((k) => ({ id: k, name: TOWERS[k].name, line: TOWERS[k].line, pic: `tower/${k}1`, cost: TOWERS[k].levels[0].cost, crew: play.sim.crew(k), need: `tower:${k}`, tool: { t: 'tower', kind: k } }));
  if (tab === 'men') return build((k) => BUILDS[k].group === 'defend');
  return build((k) => BUILDS[k].group === tab);
}
function Builder({ play }: { play: Play }) {
  const phone = usePhone(), [tab, setTab] = useState<Tab | null>(play.lesson || phone ? null : 'work'), [over, setOver] = useState<Card | null>(null), { sim } = play, night = sim.phase === 'night' || sim.phase === 'dusk', [force, setForce] = useState(false);
  useEffect(() => { setForce(false); }, [night]); play.openTab = (k) => setTab((k || null) as Tab | null); play.tab = tab;
  // on a phone the ground is worth more than the shelf: touching it puts the shelf away
  useEffect(() => { if (!phone || !tab || play.lesson) return; const c = play.canvas, f = () => { if (!play.tool) setTab(null); }; c.addEventListener('pointerdown', f); return () => c.removeEventListener('pointerdown', f); }, [phone, tab, play]);
  const list = tab ? cards(tab, play) : [], known = TABS.filter(([k]) => !play.lesson || play.lesson.has(k)), t = play.tool, on = (c: Card) => (c.tool && t ? (c.tool.t === 'wall' ? t.t === 'wall' && t.level === c.tool.level : c.tool.t === 'gate' ? t.t === 'gate' : c.tool.t === 'tower' ? t.t === 'tower' && t.kind === c.tool.kind : t.t === 'build' && 'kind' in c.tool && t.kind === c.tool.kind) : false), chosen = list.find(on), show = over ?? chosen;
  if (night && !force) return <div className="builder folded"><Powers play={play} /><button type="button" className="tab lone" onClick={() => setForce(true)}><Hammer size={20} />Build</button></div>;
  return (
    <div className="builder">
      {night && <button type="button" className="tab lone" onClick={() => setForce(false)}><Zap size={20} />Powers</button>}
      {tab && !t && <div className="tray panel">
        <div className="cards" key={tab}>{list.map((c) => { const locked = !!c.need && !sim.has.has(c.need), poor = !!c.cost && !sim.can(c.cost); return (
          <button key={c.id} type="button" className={`card${on(c) ? ' on' : ''}${hot(play, `card:${c.id}`)}${locked ? ' locked' : ''}${poor && !locked ? ' poor' : ''}`} onPointerEnter={(e) => e.pointerType === 'mouse' && setOver(c)} onPointerLeave={() => setOver(null)} onFocus={() => setOver(c)} onBlur={() => setOver(null)}
            onClick={() => { if (locked) { setOver(c); play.nope(`Won at ${givenBy(c.need!)}`); return; } if (on(c)) play.take(null); else { const tool = c.tool!; play.take(tool.t === 'build' ? { ...tool, ry: Math.round((play.stage.rig.want.yaw) / (Math.PI / 4)) * (Math.PI / 4) } : tool); } }}>
            <img src={art(c.pic)} alt="" draggable={false} /><b>{c.name}</b>{locked ? <span className="cost lock"><Lock size={15} />{givenBy(c.need!)}</span> : <Cost bag={c.cost!} crew={c.crew} play={play} size={15} />}{c.per && !locked && !play.yard && <em>for 10 m</em>}{c.left && !locked && <em>{c.left}</em>}
          </button>); })}</div>
        {show && <p className="line">{show.line}</p>}
      </div>}
      <nav className="tabs">{known.map(([k, n, pic]) => <button key={k} type="button" className={`tab${tab === k ? ' on' : ''}${hot(play, `tab:${k}`)}`} onClick={() => { play.audio.ui('click'); setOver(null); setTab(tab === k ? null : k); }}><img src={art(pic)} alt="" draggable={false} /><span>{n}</span></button>)}</nav>
    </div>
  );
}
function Powers({ play }: { play: Play }) {
  const { sim } = play, list = (Object.keys(POWERS) as PowerKind[]).filter((k) => sim.has.has(`power:${k}`));
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.ctrlKey || e.metaKey || e.repeat || play.menu || play.cine || play.over) return; const i = KEYS.indexOf(e.key.toUpperCase()); if (i >= 0 && list[i] && play.sim.phase === 'night') play.take({ t: 'power', kind: list[i] }); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); });
  return <div className="powers">{list.map((k, i) => { const d = POWERS[k], w = sim.wait[k] ?? 0, f = w > 0 ? w / d.wait : 0, poor = !sim.can(d.cost), on = play.tool?.t === 'power' && play.tool.kind === k, call = k === 'masons' && w <= 0 && sim.res.wood > 20 && [...sim.structs.values()].some((s) => !s.ruin && s.type !== 'build' && s.built >= 1 && s.hp < s.max * 0.5); return (
    <button key={k} type="button" className={`power${w > 0 ? ' wait' : ''}${poor ? ' poor' : ''}${on ? ' on' : ''}${call ? ' call' : ''}${hot(play, `power:${k}`)}`} onClick={() => (on ? play.take(null) : w > 0 ? play.nope(`${d.name}: ${Math.ceil(w)} seconds`) : poor ? play.nope('Not enough essence') : play.take({ t: 'power', kind: k }))} title={`${d.name}. ${d.line}`}>
      <svg viewBox="0 0 100 118" aria-hidden="true"><clipPath id={`pw${k}`}><path d={SHIELD} /></clipPath><path d={SHIELD} className="field" /><rect x="0" y="0" width="100" height={f * 118} className="shade" clipPath={`url(#pw${k})`} /><path d={SHIELD} className="rim" /></svg>
      <span className="glyph">{w > 0 ? <b>{Math.ceil(w)}</b> : POWER_ICON[k]}</span><span className="name">{d.name}</span><kbd>{KEYS[i]}</kbd>{!!d.cost.essence && <Cost bag={d.cost} play={play} size={14} />}
    </button>); })}</div>;
}

// ------------------------------------------------------------ what to do next, one thing at a time
function Tip({ play }: { play: Play }) {
  const { sim } = play; if (!play.opts.hints || play.level > 2 || !play.level || play.yard || sim.phase !== 'day' || sim.free || play.tool || play.scout || play.chance || play.report) return null; const seen = play.store.book.seen, all = [...sim.structs.values()], n = (k: string) => all.filter((s) => s.kind === k).length, near = (kind: string) => [...sim.land.nodes].filter((q) => q.kind === kind && !all.some((s) => Math.hypot(s.x - q.x, s.z - q.z) < 4)).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0], open = (t: Tab) => play.openTab(t);
  const trees = () => { let b: { x: number; z: number } | null = null, best = 0; for (let i = 0; i < 40; i++) { const a = i * 2.4, r = 24 + (i % 8) * 4, x = Math.sin(a) * r, z = Math.cos(a) * r; if (sim.whyNotBuild('lumber', x, z, 0)) continue; let c = 0; for (const t of sim.land.trees) if (t.alive && Math.hypot(t.x - x, t.z - z) < 24) c++; if (c > best) { best = c; b = { x, z }; } } return b; };
  const tool = (t: Tool, tab: Tab, at?: { x: number; z: number } | null) => () => { if (at) play.goto(at.x, at.z, 66); open(tab); play.take(t); }, road = play.routes[0]?.pts.find(([x, z]) => Math.hypot(x, z) < 34), rd = road ? { x: road[0], z: road[1] } : null; const st = near('stone');
  const tip: { text: string; go?: string; act?: () => void } | null = !n('lumber') ? { text: 'A castle starts with wood. Set woodcutters among trees.', go: 'Woodcutters', act: () => tool({ t: 'build', kind: 'lumber', ry: 0, look: 0 }, 'work', trees())() }
    : !n('quarry') && st ? { text: 'Stone comes from grey rock.', go: 'Quarry', act: tool({ t: 'build', kind: 'quarry', ry: 0, look: 0 }, 'work', st) }
    : !all.some((s) => s.type === 'tower') ? { text: `Tonight they come from the ${play.words(sim.plan.fronts)}. Put an archer tower by that road.`, go: 'Archer tower', act: tool({ t: 'tower', kind: 'archer' }, 'towers', rd) }
    : sim.people.have - sim.people.used < 2 ? { text: 'No hands left for more work. Houses bring people.', go: 'House', act: tool({ t: 'build', kind: 'house', ry: 0, look: 0 }, 'work') }
    : !all.some((s) => s.type === 'wall') ? { text: 'A palisade holds them under your arrows.', go: 'Palisade', act: tool({ t: 'wall', level: 1 }, 'walls', rd) }
    : !seen.includes('scout') ? { text: "Look through the scouts' eyes: on red ground, nobody sees them coming.", go: 'Show me', act: () => play.look3(true) }
    : !n('barracks') && sim.attack > 1 ? { text: 'Soldiers can stand where no tower reaches.', go: 'Barracks', act: tool({ t: 'build', kind: 'barracks', ry: 0, look: 0 }, 'men') }
    : sim.squads.length < 2 && all.some((s) => s.kind === 'barracks' && s.built >= 1 && !s.ruin) ? { text: 'Soldiers are trained in the barracks. A smithy or an archery range opens more.', go: 'Barracks', act: () => { const b = all.find((s) => s.kind === 'barracks')!; play.goto(b.x, b.z, 60); play.choose(b); } }
    : sim.squads.length > 1 && !seen.includes('orders') ? { text: play.touch ? 'Tap a flag, then the ground, to send soldiers there.' : 'Hold left and draw a frame round your soldiers. Right-click sends them.' } : null;
  if (!tip) return null; return <div className="tip panel"><p>{tip.text}</p>{tip.go && <Btn tone="gold" onClick={tip.act}>{tip.go}</Btn>}</div>;
}

/** The master mason, who explains one thing at a time. */
function Teacher({ play }: { play: Play }) {
  const l = play.lesson!, w = l.words, s = l.step, [ask, setAsk] = useState(false), t = l.today; if (l.over || !w) return null; const day = play.sim.phase === 'day';
  const look = play.touch || (!play.mouseSeen && matchMedia('(pointer: coarse)').matches) ? ['Drag to move', 'Pinch to come nearer', 'Twist to turn'] : ['Hold right and drag to move', 'Wheel to come nearer', 'Q and E to turn'];
  return <div className={`teach panel${l.joy < 0.9 ? ' joy' : ''}`} key={s?.id ?? 'wait'}>
    <img src={art('unit/mason')} alt="" draggable={false} />
    <div><h3>{w.title}</h3><p>{w.line}</p>
      {s?.id === 'look' && <ul>{look.map((q, i) => <li key={q} className={l.ticks[i] ? 'ok' : ''}>{l.ticks[i] ? <Check size={17} /> : <i />}{q}</li>)}</ul>}
      {ask ? <div className="pair"><Btn tone="gold" onClick={() => play.onSkip()}>Skip the lesson</Btn><Btn onClick={() => setAsk(false)}>Stay</Btn></div>
        : <footer>{s?.yes ? <Btn tone="gold" onClick={() => { l.next(); }}>{s.yes}</Btn> : l.astray && day ? <Btn onClick={() => { const [x, z] = l.spots[0]; play.goto(x, z, 70); }}><Target size={18} />Show me</Btn> : l.age > 30 && s && !s.press?.(play, l).startsWith('horn') && day ? <Btn onClick={() => l.next(true)}>Next</Btn> : null}
          {day && <span className="dots" role="img" aria-label={`Day ${t.day}, ${t.done} of ${t.all}`}>{Array.from({ length: t.all }, (_, i) => <i key={i} className={i < t.done ? 'on' : i === t.done ? 'now' : ''} />)}</span>}
          <button type="button" className="skip" onClick={() => setAsk(true)}>Skip</button></footer>}
    </div></div>;
}
function Report({ play }: { play: Play }) {
  const phone = usePhone(), { sim, routes } = play, [who, setWho] = useState<FoeKind | null>(null); if (!play.scout || sim.phase !== 'day') return null; const list = (Object.entries(sim.plan.count) as [FoeKind, number][]).sort((a, b) => FOES[b[0]].worth - FOES[a[0]].worth), n = list.reduce((a, [, c]) => a + c, 0), weak = play.weakest(), g = sim.land.map.gates;
  return (
    <aside className="report panel">
      <header><h3>{play.yard ? 'The roads' : sim.free ? 'If you sound the horn' : 'Tonight'}</h3><button type="button" className="x" onClick={() => play.look3(false)} aria-label="Close"><X size={20} /></button></header>
      {play.yard ? <p className="lead">How an army would come, and where you would see it.</p> : <p className="lead">{n} of them, from the {play.words(sim.plan.fronts.slice(0, sim.plan.fronts.length - sim.plan.hidden))}{sim.plan.hidden ? '. And someone we did not see.' : '.'}</p>}
      {!play.yard && <Omens play={play} />}
      <div className="who">{sim.plan.boss && <button type="button" className={`face boss${who === sim.plan.boss ? ' on' : ''}`} onClick={() => setWho(who === sim.plan.boss ? null : sim.plan.boss)}><img src={art(`foe/${sim.plan.boss}`)} alt={FOES[sim.plan.boss].name} /></button>}{list.map(([k, c]) => <button key={k} type="button" className={`face${who === k ? ' on' : ''}`} onClick={() => setWho(who === k ? null : k)}><img src={art(`foe/${k}`)} alt={FOES[k].name} /><b>{c}</b></button>)}</div>
      {who && <p className="line"><b>{FOES[who].name}.</b> {FOES[who].line}</p>}
      <ul>{routes.map((r) => <li key={r.front} className={`g${r.grade}`}><span>{side(g[r.front].x, g[r.front].z)}</span><i><i style={{ width: `${Math.min(100, (r.guard / r.need) * 62)}%` }} /></i><em>{GRADE[r.grade]}</em></li>)}</ul>
      {phone && !play.yard && !play.lesson && <Btn tone="gold" onClick={() => { play.look3(false); play.horn(); }}><Bell size={18} />{sim.free ? 'Call an attack' : sim.clock > 8 ? `Start now: ${sim.dare} ${sim.bold ? 'stone, 1 more spoil' : 'stone at dawn'}` : 'Here they come'}</Btn>}
      {!play.yard && !sim.free && sim.level > 0 && <div className="stakes"><p>Stakes across a road, for tonight<Cost bag={{ wood: sim.stakePrice }} play={play} size={16} /></p><div>{routes.map((r) => { const on = sim.stakes.some((q) => q.front === r.front); return <Btn key={r.front} tone={on ? 'gold' : 'blue'} aria-pressed={on} onClick={() => play.stake(r.front)}>{on && <Check size={16} />}{side(g[r.front].x, g[r.front].z)}</Btn>; })}</div></div>}
      {weak && weak.r.grade < 3 && <Btn onClick={() => play.goto(weak.x, weak.z, 58)}><Target size={18} />Weakest point</Btn>}
      <p className="key"><i className="bad" />nobody watches<i className="ok" />well watched</p>
    </aside>
  );
}

function Chancer({ play }: { play: Play }) {
  const q = play.chance; if (!q) return null; const face = q.c.who[0];
  return <div className="chance panel"><img src={art(face === 'goblin' ? 'foe/goblin' : face === 'hero' ? 'unit/hero' : face === 'horse' ? 'unit/knight' : 'build/house')} alt="" /><div><h3>{q.done ? q.done : q.c.title}</h3>{!q.done && <><p>{q.c.text}</p><div className="pair">{[q.c.a, q.c.b].map((o, i) => <Btn key={i} tone={i ? 'blue' : 'gold'} disabled={!!o.cost && !play.sim.can(o.cost)} onClick={() => play.answer(!i)}><b>{o.label}</b><small>{o.note}</small></Btn>)}</div></>}</div></div>;
}
function Tally({ play }: { play: Play }) {
  const r = play.report; if (!r || play.cine || play.dawn) return null;
  if (play.sel || play.squad) return null; // never over an open panel
  return <div className="tally panel" onClick={() => { play.report = null; play.poke(); }}><h3>Night {r.n} is over</h3><p>{r.kills} of them stayed. {r.lost ? `You lost ${many(r.lost, 'stretch of wall', 'stretches of wall')}.` : 'Not one stone fell.'}{r.hero ? ` Your new ${r.hero.name} felled ${r.hero.kills}.` : ''}</p><div className="gain"><Sparkles size={18} /><Cost bag={r.tribute} size={20} /></div></div>;
}
function Hand({ play }: { play: Play }) {
  const t = play.tool, g = play.ghost; if (!t) return null; const pic = t.t === 'wall' ? `wall/${t.level}` : t.t === 'gate' ? 'wall/gate2' : t.t === 'tower' ? `tower/${t.kind}1` : t.t === 'build' ? `build/${t.kind}` : '', at = play.waiting && g ? play.ghostAt() : null, wall = t.t === 'wall';
  return <>
    <div className="hand panel">{pic ? <img src={art(pic)} alt="" /> : t.t === 'power' && <span className="ico">{POWER_ICON[t.kind]}</span>}{t.t === 'power' ? <span>{play.touch ? 'Tap' : 'Click'} the ground: {POWERS[t.kind].line}</span> : <span>{wall ? (play.touch ? 'Drag a line for the wall' : play.from ? 'Click where it ends' : 'Click where it starts') : g?.why ?? (play.touch ? 'Tap where it should stand' : 'Click to build')}</span>}{t.t === 'build' && <Btn onClick={() => play.spin()}><RotateCw size={18} />Turn{!play.touch && <kbd>R</kbd>}</Btn>}<Btn className={hot(play, 'away')} onClick={() => play.take(null)}><X size={18} />Put away</Btn></div>
    {at && <div className="yesno" style={{ transform: `translate(${at.x}px, ${at.y}px)` }}><button type="button" className="yes" disabled={!!g?.why} onClick={() => play.commit()} aria-label="Build here"><Check size={26} /></button><button type="button" className="no" onClick={() => play.take(null)} aria-label="Cancel"><X size={24} /></button></div>}
  </>;
}
/** The Yard: placing for its own sake. */
function YardNote({ play }: { play: Play }) {
  const n = play.sim.structs.size - 1, all = play.base.length > 0 && play.base.every((r) => r.grade === 3), line = n < 1 ? 'Pick something below and set it down.' : all ? 'Every road is strong. Now make it beautiful.' : n < 12 ? 'Can you turn every road green?' : '';
  return <div className="yardnote panel"><h3>The Yard</h3>{line && <p>{line}</p>}</div>;
}
function Toasts({ play }: { play: Play }) { return <div className="toasts" aria-live="polite">{play.toasts.map((t) => <button key={t.id} type="button" className={`toast ${t.tone}`} onClick={() => t.x !== undefined && play.goto(t.x, t.z!, 54)}>{t.tone === 'warn' && <Bell size={18} />}{t.text}</button>)}</div>; }

export function Hud({ play, children }: { play: Play; children?: ReactNode }) {
  const { sim } = play, tags = useRef<HTMLDivElement>(null); useEffect(() => { play.tagsEl = tags.current; return () => { play.tagsEl = null; }; }, [play]);
  const phone = usePhone(), quiet = !!play.cine || !!play.over || !!play.photo;
  // whatever the lesson waits for must be in sight, also inside a panel that scrolls
  const press = play.lesson?.press, shown = play.sel?.id ?? play.tab; useEffect(() => { if (press) document.querySelector('.hud .hot')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [press, shown, phone]);
  return <>
    <div className="tags" ref={tags} />
    {!quiet && <div className={`hud${play.touch ? ' touch' : ''}${play.sel || play.squad ? ' side' : ''}${play.yard ? ' yard' : ''}${play.dawn?.open ? ' morning' : ''}${play.tool ? ' holding' : ''}`}>
      {phone && <PhoneTop play={play} />}
      <div className="topleft">{phone ? null : play.yard ? <YardNote play={play} /> : <Stores play={play} />}{play.lesson && <Teacher play={play} />}{play.scout && play.lesson?.has('report') !== false ? <Report play={play} /> : <Tip play={play} />}</div>
      <div className="topmid">{!phone && <>{!play.yard && <Arch play={play} />}<Roads play={play} /></>}{!phone && sim.phase === 'day' && !play.tool && (!sim.held || play.lesson?.press === 'horn') && <button type="button" className={`horn${hot(play, 'horn')}`} onClick={() => play.horn()}><Bell size={18} />{sim.held ? 'Sound the horn' : sim.free ? 'Call an attack' : sim.clock > 8 ? `Start now: ${sim.dare} ${sim.bold ? 'stone, 1 more spoil' : 'stone at dawn'}` : 'Here they come'}</button>}{play.dawn && !play.dawn.open && (sim.offer.length > 0 || sim.asking.length > 0) && <Btn tone="gold" className="claim" onClick={() => play.openDawn()}><Sparkles size={18} />{sim.offer.length ? 'Choose your spoils' : 'A guest is waiting'}</Btn>}<Toasts play={play} /></div>
      {!phone && <div className="topright"><Controls play={play} /></div>}
      <div className="bottom"><Hand play={play} /><Builder play={play} /></div>
      {children}<Chancer play={play} /><Tally play={play} /><Dawn play={play} />
      {sim.ruins.length > 1 && sim.phase === 'day' && !play.sel && !play.tool && !play.scout && <Btn tone="gold" className="mendall" onClick={() => play.mendAll()}><Hammer size={18} />Rebuild {sim.ruins.length} ruins<Cost bag={sim.ruins.reduce((a, s) => { for (const [k, v] of Object.entries(sim.rebuildCost(s))) a[k as Res] = (a[k as Res] ?? 0) + v; return a; }, {} as Record<Res, number>)} play={play} size={15} /></Btn>}
    </div>}
  </>;
}
