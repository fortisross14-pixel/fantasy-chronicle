import { Crown, ScrollText, Hammer, Camera, Check, ChevronLeft, Download, Castle, Lock, Play as Go, RotateCcw, Save as Disk, Settings, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FOES, LEVELS, levelOf, RANKS, type Rank } from '../game/data';
import { handSize, PLANS } from '../game/loop';
import { handOf, purse, type Play } from '../game/play';
import { fromKey, keyOf, type Store } from '../game/store';
import { MAPS } from '../world/maps';
import type { Tier } from '../world/quality';
import { art, Btn, gift, RANK_ICON, ResIcon, Stars, many, usePhone } from './bits';
import { POWER_ICON } from './Hud';
import { BUILT, look, refresh, VERSION } from './update';
import { useInstall } from './install';
import type { Audio } from './audio';

export const mapOf = (level: number) => MAPS[levelOf(level).map];
/** Has had the lesson, or said no to it, or played before there was one. */
export const knows = ({ book }: Store) => !!book.done[0] || book.seen.includes('lesson') || [book.done, book.slots, book.best].some((o) => Object.keys(o).some((k) => +k > 0));
export const open = (store: Store, level: number, rank: Rank = 0) => (rank ? level > 0 && !!store.book.done[keyOf(level, (rank - 1) as Rank)] : level === 0 || (level === 1 ? knows(store) : !!store.book.done[level - 1]));
/** Where to go after a win: the next castle, at the same rank when that is open there. */
export const onward = (store: Store, level: number, rank: Rank): [number, Rank] | null => (level >= 10 ? null : [level + 1, rank && open(store, level + 1, rank) ? rank : 0]);
const RANKED: Rank[] = [0, 1, 2];
export const ALL = [0, ...LEVELS.map((_, i) => i + 1)];
const TAUGHT: [string, string][] = [['build/lumber', 'Wood and stone'], ['tower/archer1', 'Towers and the eye'], ['wall/gate1', 'Walls and gates'], ['unit/hero', 'Your lord'], ['build/garden', 'Beauty']];
const when = (t: number) => { if (!t) return 'never'; const s = (Date.now() - t) / 1000; return s < 50 ? 'just now' : s < 3000 ? `${Math.round(s / 60)} min ago` : new Date(t).toLocaleString([], { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }); };

/** Sparks on the evening wind. */
function Embers() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!, c = cv.getContext('2d')!; if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; let raf = 0, last = 0;
    const list = Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random(), v: 0.018 + Math.random() * 0.04, r: 0.7 + Math.random() * 1.9, p: Math.random() * 6.3 }));
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw); if (now - last < 30) return; const dt = Math.min(0.1, (now - last) / 1000), w = cv.clientWidth, h = cv.clientHeight; last = now; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      c.clearRect(0, 0, w, h); c.globalCompositeOperation = 'lighter';
      for (const e of list) { e.y -= e.v * dt; e.x += (0.012 + Math.sin(now / 1700 + e.p) * 0.012) * dt; if (e.y < -0.02) { e.y = 1.02; e.x = Math.random(); } const a = (0.35 + 0.35 * Math.sin(now / 420 + e.p * 3)) * Math.min(1, e.y * 2.2), x = e.x * w, y = e.y * h, g = c.createRadialGradient(x, y, 0, x, y, e.r * 4); g.addColorStop(0, `rgba(255,214,140,${a})`); g.addColorStop(0.3, `rgba(255,140,50,${a * 0.5})`); g.addColorStop(1, 'rgba(255,120,30,0)'); c.fillStyle = g; c.fillRect(x - e.r * 4, y - e.r * 4, e.r * 8, e.r * 8); }
    };
    raf = requestAnimationFrame(draw); return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} aria-hidden="true" />;
}
/** The home page: one painting (art/title.webp), the name, and the way in. */
export function Title({ store, go, levels, yard, options }: { store: Store; go: (level: number, rank: Rank) => void; levels: () => void; yard: () => void; options: () => void }) {
  const last = Object.entries(store.book.slots).filter(([k]) => k !== '0' || !store.book.done[0]).sort((a, b) => b[1].at - a[1].at)[0], [n, r] = last ? fromKey(last[0]) : ([knows(store) ? 1 : 0, 0] as [number, Rank]), [pic, setPic] = useState(''), root = useRef<HTMLElement>(null), app = useInstall();
  useEffect(() => { if (last) void store.pic(n).then((p) => p && setPic(p)); }, [store, n, !!last]);
  return <main className="title" ref={root} onPointerMove={(e) => { if (e.pointerType !== 'mouse') return; root.current?.style.setProperty('--mx', String((e.clientX / innerWidth) * 2 - 1)); root.current?.style.setProperty('--my', String((e.clientY / innerHeight) * 2 - 1)); }}>
    <div className="paint" style={{ backgroundImage: `url(${art('title')})` }} /><div className="dusk" /><Embers />
    <div className="col">
      <div className="name"><h1>Citadels<em>&amp; Legions</em></h1><p>Build a castle worth defending.</p></div>
      <nav>
        <button type="button" className="go" onClick={() => go(n, r)}><img src={pic || art(`level/${n}`)} alt="" draggable={false} /><span><b>{last ? 'Go on' : 'Lay the first stone'}</b><small>{last ? `${mapOf(n).name}${r ? `, ${RANKS[r].name}` : ''}${last[1].last.free ? ', held for good' : `, before night ${last[1].last.attack}`}` : n ? mapOf(n).name : 'A short lesson comes first'}</small></span></button>
        <div className="more"><button type="button" onClick={levels}><Castle size={20} />All castles</button><button type="button" onClick={yard} title="Build freely, with nobody at the gate"><Hammer size={20} />The Yard</button>{app.can && <button type="button" onClick={app.press} disabled={app.done}><app.Icon size={20} />{app.label}</button>}<button type="button" onClick={options}><Settings size={20} />Options</button></div>
        {app.text && <p className="how" aria-live="polite">{app.text}</p>}
      </nav>
      {store.behind && <p className="alarm">{store.state.text}</p>}
    </div></main>;
}

/** Plans: bought with crowns, two of them come along to a new castle. */
function Plans({ store, close }: { store: Store; close: () => void }) {
  const [, tick] = useState(0), b = store.book, have = purse(b), max = handSize(b.done), hand = handOf(b), set = (h: string[]) => { b.hand = h; void store.save(); tick((v) => v + 1); };
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }; addEventListener('keydown', f, true); return () => removeEventListener('keydown', f, true); }, [close]);
  return <div className="veil" role="dialog" aria-modal="true" aria-label="Plans"><div className="options plans panel">
    <header><h2>Plans</h2><p><Crown size={22} />{have}<span>{have === 1 ? 'crown' : 'crowns'} to spend</span></p><button type="button" className="x" onClick={close} aria-label="Close"><X size={24} /></button></header>
    <p>Each one changes how your next castle begins. Bring up to {max}: {hand.length} chosen.</p>
    <div className="deck">{Object.entries(PLANS).map(([id, p]) => { const own = b.plans.includes(id), on = hand.includes(id), poor = !own && have < p.crowns; return <article key={id} className={`${own ? 'own' : ''}${on ? ' on' : ''}`}><img src={art(p.pic)} alt="" /><h3>{p.name}</h3><p>{p.line}</p><p className="but">{p.but}</p>
      {own ? <Btn tone={on ? 'gold' : 'blue'} aria-pressed={on} disabled={!on && hand.length >= max} onClick={() => set(on ? hand.filter((q) => q !== id) : [...hand, id])}>{on ? <><Check size={18} />Comes along</> : 'Bring it'}</Btn> : <Btn disabled={poor} onClick={() => { b.plans.push(id); set(hand.length < max ? [...hand, id] : hand); }}><Crown size={18} />{p.crowns}{poor ? `, ${p.crowns - have} short` : ' to learn it'}</Btn>}</article>; })}</div>
  </div></div>;
}

export function Levels({ store, start, close, first, skip }: { store: Store; start: (level: number, rank: Rank, fresh: boolean) => void; close: () => void; first: number; skip: () => void }) {
  const [n, setN] = useState(first), [pics, setPics] = useState<Record<number, string>>({}), [who, setWho] = useState(''), [sure, setSure] = useState(false), [deck, setDeck] = useState(false), hand = handOf(store.book), rich = purse(store.book), d = levelOf(n), m = mapOf(n), free = open(store, n), [want, setWant] = useState<Rank>(0), top = RANKED.filter((r) => open(store, n, r)).length, rank = (want < top ? want : 0) as Rank, key = keyOf(n, rank), slot = store.book.slots[key], stars = store.book.done[n] ?? 0, best = Math.max(0, ...RANKED.map((r) => store.book.best[keyOf(n, r)] ?? 0)), row = useRef<HTMLDivElement>(null);
  useEffect(() => { ALL.forEach((k) => { if (store.book.done[k]) void store.pic(k).then((p) => p && setPics((o) => ({ ...o, [k]: p }))); }); }, [store]);
  useEffect(() => { setWho(''); setSure(false); const l = RANKED.filter((r) => store.book.slots[keyOf(n, r)]).sort((a, b) => store.book.slots[keyOf(n, b)].at - store.book.slots[keyOf(n, a)].at)[0]; setWant(l ?? RANKED.find((r) => open(store, n, r) && !store.book.done[keyOf(n, r)]) ?? 0); row.current?.children[n]?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }, [n]);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') setN((v) => Math.min(10, v + 1)); if (e.key === 'ArrowLeft') setN((v) => Math.max(0, v - 1)); if (e.key === 'Escape') close(); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [close]);
  return <main className={`levels${free ? '' : ' shut'}`}>{deck && <Plans store={store} close={() => setDeck(false)} />}
    <div className="scene" key={n} style={{ backgroundImage: `url(${art(`level/${n}`)})` }} />
    <button type="button" className="round back" onClick={close} aria-label="Back"><ChevronLeft size={26} /></button>
    <section>
      <h2>{m.name}</h2><p className="ep">{m.line}</p>
      <dl><div><dt>Nights</dt><dd>{d.attacks}</dd></div><div className="enemy"><dt>The last night</dt><dd><img src={art(`foe/${d.boss}`)} alt="" />{FOES[d.boss].name}</dd></div>{!!best && <div><dt>Splendour</dt><dd><ResIcon r="splendour" size={20} />{best}</dd></div>}</dl>
      {n === 0 ? <div className="taught"><p>You will learn</p><ul>{TAUGHT.map(([pic, t]) => <li key={t}><img src={art(pic)} alt="" />{t}</li>)}</ul></div> : <div className="gifts"><p>{stars ? 'It gave you' : 'Hold it, and win'}</p><div>{d.gift.map((u) => { const g = gift(u); return <button key={u} type="button" className={who === u ? 'on' : ''} onClick={() => setWho(who === u ? '' : u)} onPointerEnter={(e) => e.pointerType === 'mouse' && setWho(u)} aria-label={g.name}>{g.pic ? <img src={art(g.pic)} alt="" /> : g.icon ? <span className="ico">{POWER_ICON[g.icon as 'volley']}</span> : <i style={{ background: g.swatch ?? '#d9a441' }} />}</button>; })}</div><p className="line">{who ? <><b>{gift(who as never).name}.</b> {gift(who as never).line}</> : ' '}</p></div>}
      {n > 0 && free && <div className="ranks"><div role="group" aria-label="How hard">{RANKED.map((r) => { const I = r < top ? RANK_ICON[r] : Lock, won = store.book.done[keyOf(n, r)] ?? 0; return <button key={r} type="button" className={`r${r}${r === rank ? ' on' : ''}`} disabled={r >= top} aria-pressed={r === rank} onClick={() => { setWant(r); setSure(false); }}><I size={19} /><b>{RANKS[r].name}</b>{won ? <Stars n={won} size={14} /> : null}</button>; })}</div><p>{RANKS[rank].line}{top < 3 && rank === top - 1 ? ` Win, and ${RANKS[top].name} opens.` : ''}</p></div>}
      <div className="go">{!free ? <><p className="lockline"><Lock size={20} />Hold {mapOf(n - 1).name} first.</p>{n === 1 && <Btn className="big" onClick={skip}><span>I know how to play</span></Btn>}</> : slot ? <><Btn tone="gold" className="big" onClick={() => start(n, rank, false)}><span>Go on</span><small>{slot.last.free ? 'Your castle stands' : `Before night ${slot.last.attack} of ${d.attacks}`}</small></Btn>{sure ? <Btn tone="red" className="big" onClick={() => start(n, rank, true)}><span>Yes, tear it down</span><small>This castle will be gone</small></Btn> : <Btn className="big" onClick={() => setSure(true)}><RotateCcw size={20} />Start again</Btn>}</> : <Btn tone="gold" className="big" onClick={() => start(n, rank, true)}><span>{n ? 'Build here' : 'Learn here'}</span></Btn>}{n > 0 && free && (rich > 0 || store.book.plans.length > 0) && <Btn className="big planrow" onClick={() => setDeck(true)}><ScrollText size={20} /><span>Plans</span>{hand.map((p) => <img key={p} src={art(PLANS[p].pic)} alt={PLANS[p].name} title={PLANS[p].name} />)}<em><Crown size={17} />{rich}</em></Btn>}</div>
    </section>
    <div className="shelf" ref={row}>{ALL.map((k) => { const l = levelOf(k), o = open(store, k); return <button key={k} type="button" className={`${k === n ? 'on' : ''}${o ? '' : ' shut'}`} onClick={() => setN(k)} aria-label={`${k}. ${MAPS[l.map].name}${o ? '' : ', locked'}`}><img src={pics[k] ?? art(`level/${k}`)} alt="" /><b>{k}</b>{!o ? <Lock size={18} /> : store.book.done[k] ? <Stars n={store.book.done[k]} size={15} /> : null}{([2, 1] as Rank[]).filter((r) => store.book.done[keyOf(k, r)]).slice(0, 1).map((r) => { const I = RANK_ICON[r]; return <span key={r} className={`medal r${r}`} title={`Held as ${RANKS[r].name}`}><I size={17} /></span>; })}</button>; })}</div>
  </main>;
}

export function Options({ store, audio, play, close, leave, retry }: { store: Store; audio: Audio; play: Play | null; close: () => void; leave?: () => void; retry?: () => void }) {
  const phone = usePhone(), o = store.book.opts, [, tick] = useState(0), redraw = () => tick((v) => v + 1), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [newer, setNewer] = useState<string | null>(null), [sure, setSure] = useState(false), file = useRef<HTMLInputElement>(null), tier0 = useRef(o.tier), app = useInstall();
  const set = <K extends keyof typeof o>(k: K, v: (typeof o)[K]) => { o[k] = v; audio.volume(o.music, o.sfx); if (play) play.stage.rig.shakeScale = o.shake; redraw(); };
  useEffect(() => { store.onState = redraw; return () => { store.onState = () => {}; void store.save(); }; }, [store]);
  const check = async () => { setBusy(true); setMsg('Looking…'); const r = await look(); setBusy(false); setNewer(r.news === 'newer' ? r.version! : null); setMsg(r.news === 'same' ? 'You have the newest version.' : r.news === 'newer' ? `Version ${r.version} is out.` : 'No answer from the site. Are you online?'); };
  const save = async () => { setBusy(true); play?.keep(); const ok = await store.sure(); setBusy(false); setMsg(ok ? 'Saved, and checked.' : store.state.text); };
  const get = () => { play?.keep(); const a = document.createElement('a'); a.href = URL.createObjectURL(store.file()); a.download = `citadels-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); };
  return <div className="veil" role="dialog" aria-modal="true" aria-label="Options"><div className="options panel">
    <header><h2>{play ? 'Paused' : 'Options'}</h2><button type="button" className="x" onClick={close} aria-label="Close"><X size={24} /></button></header>
    {play && <div className="mainacts"><Btn tone="gold" className="big" onClick={close}><Go size={20} />Go on</Btn>{phone && play.mode === 'game' && <Btn className="big" onClick={() => { close(); play.shoot(true); }}><Camera size={18} />Picture</Btn>}{retry && (sure ? <Btn tone="red" className="big" onClick={retry}>Yes, tear it down</Btn> : <Btn className="big" onClick={() => setSure(true)}><RotateCcw size={18} />{play?.yard ? 'Clear the Yard' : 'Start this castle again'}</Btn>)}<Btn className="big" onClick={leave}>Leave to the title</Btn></div>}
    <div className="cols"><div>
      <label>Music<input type="range" min="0" max="1" step="0.05" value={o.music} onChange={(e) => set('music', +e.target.value)} /></label>
      <label>Sounds<input type="range" min="0" max="1" step="0.05" value={o.sfx} onChange={(e) => set('sfx', +e.target.value)} /></label>
      <label>Shaking<input type="range" min="0" max="1" step="0.25" value={o.shake} onChange={(e) => set('shake', +e.target.value)} /></label>
      <label className="tick"><input type="checkbox" checked={o.flash} onChange={(e) => set('flash', e.target.checked)} />Bright flashes</label>
      <label className="tick"><input type="checkbox" checked={o.hints} onChange={(e) => set('hints', e.target.checked)} />Tips on the first castles</label>
      <div className="qual"><p>Picture</p><div className="seg">{(['auto', 'low', 'medium', 'high', 'ultra'] as (Tier | 'auto')[]).map((t) => <button key={t} type="button" className={o.tier === t ? 'on' : ''} onClick={() => set('tier', t)}>{{ auto: 'Auto', low: 'Light', medium: 'Good', high: 'Fine', ultra: 'Finest' }[t]}</button>)}</div>{o.tier !== tier0.current && play && <small>Used from the next time a castle opens.</small>}</div>
    </div><div>
      <h3>Your castles</h3><p className={store.state.ok ? '' : 'bad'}>Last saved {when(store.state.at)}.{store.state.text ? ` ${store.state.text}` : ''}</p>
      <div className="pair"><Btn onClick={save} disabled={busy}><Disk size={18} />Save now</Btn><Btn onClick={get}><Download size={18} />To a file</Btn><Btn onClick={() => file.current?.click()}><Upload size={18} />From a file</Btn><input ref={file} type="file" accept="application/json,.json" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; const bad = await store.fromFile(f); if (bad) setMsg(bad); else { play?.forget(); location.reload(); } }} /></div>
      <h3>Version {VERSION}</h3><p>{BUILT}</p><div className="pair">{newer ? <Btn tone="gold" disabled={busy} onClick={async () => { setBusy(true); const bad = await refresh(store, () => play?.keep()); setBusy(false); if (bad) setMsg(bad); }}>Get version {newer}</Btn> : <Btn disabled={busy} onClick={check}>Look for a newer one</Btn>}{app.can && <Btn onClick={app.press} disabled={app.done}><app.Icon size={18} />{app.label}</Btn>}</div>{app.text && <p>{app.text}</p>}
      <p className="msg" aria-live="polite">{msg}</p>
    </div></div>
    {play && !play.touch && <p className="keys"><kbd>left</kbd> choose <kbd>left drag</kbd> choose many <kbd>right</kbd> send <kbd>G</kbd> everyone <kbd>right drag</kbd> or <kbd>W A S D</kbd> move <kbd>Q E</kbd> or <kbd>middle drag</kbd> turn <kbd>wheel</kbd> nearer <kbd>Space</kbd> pause <kbd>Tab</kbd> scouts <kbd>F</kbd> picture <kbd>U</kbd> raise a level</p>}
  </div></div>;
}

export function Photo({ play }: { play: Play }) {
  const p = play.photo, [msg, setMsg] = useState(''); if (!p) return null;
  const save = async () => { const b = await play.grab(); if (!b) { setMsg('That did not work'); return; } play.audio.ui('click'); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${mapOf(play.level).name.toLowerCase().replace(/\W+/g, '-')}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); setMsg('Saved to your downloads'); setTimeout(() => setMsg(''), 3000); };
  if (p.clean) return <button type="button" className="unclean" onClick={() => play.setPhoto({ clean: false })} aria-label="Show the controls" />;
  return <div className="photo panel"><label>Hour<input type="range" min="0" max="24" step="0.05" value={p.hour} onChange={(e) => play.setPhoto({ hour: +e.target.value })} /></label><label>Soft edges<input type="range" min="0" max="1" step="0.02" value={p.blur} onChange={(e) => play.setPhoto({ blur: +e.target.value })} /></label><label>Height<input type="range" min="0" max="34" step="0.5" value={p.lift} onChange={(e) => play.setPhoto({ lift: +e.target.value })} /></label>
    <div className="pair"><Btn tone="gold" onClick={save}><Camera size={18} />Save the picture</Btn><Btn onClick={() => play.setPhoto({ clean: true })}>Hide this</Btn><Btn onClick={() => play.shoot(false)}><X size={18} />Done</Btn></div>{msg && <p className="msg">{msg}</p>}</div>;
}

export function Banner({ play }: { play: Play }) { const b = play.banner; if (!b || play.photo || play.over || play.menu) return null; return <div className={`banner ${b.tone}${play.cine?.kind === 'boss' ? ' cine' : ''}`} key={b.title}><h2>{b.title}</h2><p>{b.line}</p></div>; }

export function Over({ play, next, on, again, leave, dawn }: { play: Play; next: (level: number, rank: Rank) => void; on: [number, Rank] | null; again: () => void; leave: () => void; dawn: (() => void) | null }) {
  const { sim } = play, d = levelOf(play.level), m = mapOf(play.level); if (!play.over) return null;
  if (play.over === 'lost') return <div className="over lost"><h2>The keep has fallen</h2><p>Night {sim.attack} of {d.attacks}{sim.rank ? `, ${RANKS[sim.rank].name}` : ''}.{sim.stats.kills > 0 && ` ${many(sim.stats.kills, 'of them lies', 'of them lie')} under the walls.`}</p><div className="go">{dawn && <Btn tone="gold" className="big" onClick={dawn}><span>Back to that morning</span><small>The castle as it stood at dawn</small></Btn>}<Btn tone={dawn ? undefined : 'gold'} className="big" onClick={again}><RotateCcw size={20} />Start again</Btn><Btn className="big quiet" onClick={leave}>Leave</Btn></div></div>;
  const s = sim.stars3, why: [boolean, string][] = [[true, 'The castle stands'], [sim.stats.lowKeep > 0.6, 'The keep was never in danger'], [sim.splendour >= d.splendour, `Splendour ${sim.splendour} of ${d.splendour}`]];
  const Medal = RANK_ICON[sim.rank], up = play.level && sim.rank < 2 ? ((sim.rank + 1) as Rank) : 0, Up = RANK_ICON[up]; return <div className="over won"><h2>{m.name} is yours</h2>{!!sim.rank && <p className={`asrank r${sim.rank}`}><Medal size={26} />Held as {RANKS[sim.rank].name}</p>}<Stars n={s} size={44} />{play.level > 0 && purse(play.store.book) > 1 && <p className="crowns"><Crown size={20} />{purse(play.store.book)} crowns to spend on plans</p>}<ul>{why.map(([ok, t]) => <li key={t} className={ok ? 'ok' : ''}>{ok ? <Check size={18} /> : <X size={18} />}{t}</li>)}</ul>
    {!play.level && <p className="known">Now you know how it is done. Ten castles are waiting, and none of them is this kind.</p>}
    {play.fresh && !sim.rank && !!d.gift.length && <div className="gifts won"><p>For your next castle</p><div>{d.gift.map((u) => { const g = gift(u); return <figure key={u}>{g.pic ? <img src={art(g.pic)} alt="" /> : g.icon ? <span className="ico">{POWER_ICON[g.icon as 'volley']}</span> : <i style={{ background: g.swatch ?? '#d9a441' }} />}<figcaption><b>{g.name}</b></figcaption></figure>; })}</div></div>}
    <div className="go">{on && <Btn tone="gold" className="big" onClick={() => next(...on)}><span>On to {mapOf(on[0]).name}</span>{!!on[1] && <small>{RANKS[on[1]].name}</small>}</Btn>}{!!up && <Btn className="big" onClick={() => next(play.level, up)}><Up size={20} /><span>Again as {RANKS[up].name}</span></Btn>}<Btn className="big" onClick={() => play.goOn()}><span>Keep building here</span></Btn><Btn className="big quiet" onClick={() => { play.over = null; play.goOn(); play.shoot(true); }}><Camera size={20} />Picture</Btn></div></div>;
}
