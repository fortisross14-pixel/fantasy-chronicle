import { useCallback, useEffect, useRef, useState } from 'react';
import { Play } from '../game/play';
import type { Save } from '../game/sim';
import { LOOK, Store } from '../game/store';
import { Audio } from './audio';
import { art, usePlay } from './bits';
import { Hud } from './Hud';
import { Selection } from './Panel';
import { ALL, Banner, Levels, mapOf, open, Options, Over, Photo, Title } from './Screens';

const store = new Store(), audio = new Audio();
interface Run { level: number; save: Save | null; key: number }

function Table({ play, act }: { play: Play; act: { next: () => void; again: () => void; leave: () => void; dawn: (() => void) | null } }) {
  usePlay(play);
  return <>
    <Hud play={play}><Selection play={play} /></Hud>
    {play.cine && <div className="bars" onClick={() => play.cine!.t > 1 && play.cut()}><i /><i /></div>}
    <Banner play={play} /><Photo play={play} /><Over play={play} {...act} />
    {play.menu && <Options store={store} audio={audio} play={play} close={() => { play.menu = false; play.poke(); }} leave={act.leave} retry={act.again} />}
    {play.gone && <div className="veil"><div className="options panel"><h2>The picture was lost</h2><p>The graphics chip gave up. Your castle is saved.</p><button type="button" className="btn gold big" onClick={() => location.reload()}>Open it again</button></div></div>}
  </>;
}

export function App() {
  const holder = useRef<HTMLDivElement>(null), [run, setRun] = useState<Run | null>(null), [play, setPlay] = useState<Play | null>(null), [page, setPage] = useState<'title' | 'levels'>('title'), [opts, setOpts] = useState(false), [ready, setReady] = useState(false), [slow, setSlow] = useState(false), [bad, setBad] = useState('');
  const start = useCallback((level: number, save: Save | null) => setRun((r) => ({ level, save, key: (r?.key ?? 0) + 1 })), []);
  const title = useCallback(() => { setPage('title'); setRun(null); setPlay(null); holder.current?.replaceChildren(); audio.set('title', 0, 0, 'birds'); }, []);
  useEffect(() => { store.onState = () => setSlow(store.slow); void store.load().then(() => { audio.volume(store.book.opts.music, store.book.opts.sfx); setReady(true); const at = import.meta.env.DEV && new URLSearchParams(location.search).get('start'); if (at) { for (let i = 1; i < +at; i++) store.book.done[i] = 3; start(+at, null); } else title(); }); const w = () => audio.wake(); addEventListener('pointerdown', w); addEventListener('keydown', w); return () => { removeEventListener('pointerdown', w); removeEventListener('keydown', w); }; }, [title, start]);
  useEffect(() => {
    if (!run || !holder.current) return; let alive = true, mine: Play | null = null; const cv = document.createElement('canvas'); cv.className = 'world'; cv.tabIndex = -1; holder.current.replaceChildren(cv); setPlay(null); setBad('');
    const look = store.book.slots[run.level]?.look ?? LOOK;
    // let the loading picture appear before the heavy work begins
    const t = setTimeout(() => { Play.open(cv, store, run.level, 'game', audio, run.save, { ...LOOK, ...look }, () => alive).then((p) => { if (!p) return; mine = p; p.onSkip = () => skip(); if (!alive) { p.close(); return; } if (import.meta.env.DEV) (window as unknown as { game: Play }).game = p; setTimeout(() => alive && setPlay(p), 260); }).catch((e: Error) => { console.error(e); if (alive) setBad(/webgl|context/i.test(String(e?.message)) ? 'This browser cannot draw the castle. It needs WebGL 2.' : 'The castle could not be loaded. Check the connection and try again.'); }); }, 60);
    return () => { alive = false; clearTimeout(t); mine?.close(); };
  }, [run]);

  /** No lesson, thank you: straight to the first real castle. */
  const skip = useCallback(() => { if (!store.book.seen.includes('lesson')) store.book.seen.push('lesson'); delete store.book.slots[0]; void store.save(); start(1, store.book.slots[1]?.last ?? null); }, [start]);
  const begin = useCallback((level: number, fresh: boolean) => { const s = store.book.slots[level]; if (fresh) { delete store.book.slots[level]; } start(level, fresh ? null : s?.last ?? null); }, [start]);
  const leave = () => { play?.keep(); void store.save(); title(); }, lv = run?.level ?? 1, game = !!run, wait = !play && !!run, dawn = store.book.slots[lv]?.dawn;
  return (
    <div className="app">
      <div ref={holder} className="holder" />
      {ready && !game && <div className={`front${wait ? ' waiting' : ''}`}>{page === 'title' ? <Title store={store} go={(n) => begin(n, !store.book.slots[n])} levels={() => { audio.ui('open'); setPage('levels'); }} options={() => { audio.ui('open'); setOpts(true); }} /> : <Levels store={store} first={Math.max(...ALL.filter((k) => open(store, k)))} skip={skip} start={(n, f) => begin(n, f)} close={() => setPage('title')} />}</div>}
      {opts && <Options store={store} audio={audio} play={null} close={() => setOpts(false)} />}
      {game && play && <Table play={play} act={{ leave, again: () => begin(lv, true), next: () => { play.goOn(); play.keep(); void store.save(); if (store.book.slots[lv + 1]) { title(); setPage('levels'); } else begin(lv + 1, true); }, dawn: dawn ? () => { store.book.slots[lv].last = dawn; start(lv, dawn); } : null }} />}
      {(wait || !ready) && <div className={`loading${game || !ready ? '' : ' soft'}`}>{game && <div className="scene" style={{ backgroundImage: `url(${art(`level/${lv}`)})` }} />}<div className="what">{bad ? <><h2>{bad}</h2><button type="button" className="btn gold big" onClick={() => location.reload()}>Try again</button></> : <>{game && <><h2>{mapOf(lv).name}</h2><p>{mapOf(lv).line}</p></>}{!ready && slow && <p>Waiting for your saved castles. The browser is slow to answer.</p>}<i className="mill" /></>}</div></div>}
    </div>
  );
}
