import { Bell, Eye, Menu, Pause, Play as Go, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { FOES, NIGHTS, RES, RES_NAME } from '../game/data';
import { ANSWERS, GUESTS, PLANS } from '../game/loop';
import { GRADE, type Play } from '../game/play';
import { side } from '../game/sim';
import { art, clock, ResIcon } from './bits';

const short = (n: number) => (n >= 10000 ? `${Math.floor(n / 1000)}k` : String(Math.floor(n)));

/** On a phone: what you own in one line, what is coming in the next, and nothing else. Touch a line for more. */
export function PhoneTop({ play }: { play: Play }) {
  const { sim } = play, [open, setOpen] = useState(false), hot = (id: string) => (play.lesson?.press === id ? ' hot' : ''), cap = sim.cap, inc = sim.income, pp = sim.people, free = pp.have - pp.used, day = sim.phase === 'day', night = sim.phase === 'night';
  const list = RES.filter((r) => r !== 'essence' || sim.has.has('build:arcanum') || sim.res.essence > 0), foes = sim.foes.reduce((n, f) => n + (f.dead ? 0 : 1), 0), keep = sim.keep.hp / sim.keep.max, soon = day && !sim.free && !sim.held && sim.clock < 20;
  const [head, line] = play.yard ? ['The Yard', play.base.length > 0 && play.base.every((r) => r.grade === 3) ? 'Every road is strong' : 'Build as you like'] : night ? [`${foes} at the walls`, `Keep ${Math.ceil(keep * 100)}%`] : sim.phase === 'dusk' ? ['The sun is down', 'They are coming'] : sim.phase === 'dawn' ? ['Dawn', 'You held'] : sim.free ? ['Peace', `${sim.stats.nights} nights held`]
    : [sim.plan.last ? 'Last night' : `Night ${sim.attack}`, sim.plan.boss ? FOES[sim.plan.boss].name : `${sim.attack} of ${sim.def.attacks}${sim.plan.night !== 'clear' ? `, ${NIGHTS[sim.plan.night].name.toLowerCase()}` : ''}`];
  const scout = () => { setOpen(false); play.look3(!play.scout); }, roads = day && !sim.free && !play.tool && play.lesson?.has('roads') !== false ? play.routes : [], g = sim.land.map.gates;
  return <div className="ptop">
    <div className="pline">
      {play.yard ? <span className="pstores" /> : <button type="button" className="pstores" aria-expanded={open} aria-label="Stores" onClick={() => setOpen(!open)}>{list.map((r) => <span key={r} className={sim.res[r] >= cap - 0.5 ? 'full' : ''}><ResIcon r={r} size={20} /><b>{short(sim.res[r])}</b></span>)}<span className={free < 0 ? 'short' : ''}><ResIcon r="people" size={19} /><b>{free}</b></span></button>}
      <button type="button" className="pbtn" onClick={() => { play.menu = true; play.audio.ui('open'); play.poke(); }} aria-label="Menu"><Menu size={22} /></button>
    </div>
    <div className="pline">
      <button type="button" className={`pnow${night ? ' night' : ''}${soon ? ' soon' : ''}`} onClick={() => day && scout()} aria-label="What comes next">
        <span><b>{head}</b>{day && !sim.free && !sim.held && !play.yard && <em>{clock(sim.clock)}</em>}<small>{line}</small></span>
        {!play.yard && <i><i style={{ width: `${Math.max(0, night ? keep : day && !sim.free ? 1 - sim.clock / sim.dayLen : 1) * 100}%` }} /></i>}
      </button>
      {!play.lesson && day && sim.undoable && <button type="button" className="pbtn" onClick={() => play.undo()} aria-label="Take the last step back"><Undo2 size={21} /></button>}
      {!play.yard && <div className="pseg" role="group" aria-label="Speed"><button type="button" className={play.paused ? 'on' : ''} onClick={() => play.setSpeed(0)} aria-label={play.paused ? 'Go on' : 'Pause'}>{play.paused ? <Go size={20} /> : <Pause size={20} />}</button><button type="button" onClick={() => play.setSpeed(play.paused ? play.speed : (play.speed % 3) + 1)} aria-label={`Speed ${play.speed}`}>x{play.speed}</button></div>}
      <button type="button" className={`pbtn${play.scout ? ' on' : ''}${hot('eye')}`} onClick={scout} aria-label="Scouts' view"><Eye size={22} /></button>
    </div>
    {sim.boss && !sim.boss.dead && <div className="life boss"><span>{sim.boss.def.name}</span><i><i style={{ width: `${Math.max(0, sim.boss.hp / sim.boss.max) * 100}%` }} /><s style={{ left: '33.3%' }} /><s style={{ left: '66.6%' }} /></i></div>}
    {roads.length > 0 && !open && !play.scout && <div className="proads">{roads.map((r) => <button key={r.front} type="button" className={`g${r.grade}`} onClick={() => { const p = r.pts.find(([x, z]) => Math.hypot(x, z) < 46) ?? r.pts[0]; if (p) play.goto(p[0], p[1], 92); }}><span><b>{side(g[r.front].x, g[r.front].z)}</b> {GRADE[r.grade]}</span></button>)}{!!sim.plan.answers.length && <button type="button" className="learnt" onClick={scout}><span>{sim.plan.answers.length > 1 && !sim.plan.veiled ? `${sim.plan.answers.length} answers` : ANSWERS[sim.plan.answers[0]].name}</span></button>}{sim.plan.hidden > 0 && <button type="button" className="hid" onClick={scout}><span>? one more</span></button>}</div>}
    {day && !play.tool && !!hot('horn') && <button type="button" className={`horn${hot('horn')}`} onClick={() => play.horn()}><Bell size={18} />Sound the horn</button>}
    {open && <div className="pmore panel" onClick={() => setOpen(false)}>
      {list.map((r) => <p key={r}><ResIcon r={r} size={22} />{RES_NAME[r]}<b>{Math.floor(sim.res[r])} of {cap}</b><small>+{Math.round(inc[r])} a min</small></p>)}
      <p><ResIcon r="people" size={22} />People free<b>{free} of {pp.have}</b><small>houses bring more</small></p><p><ResIcon r="splendour" size={22} />Splendour<b>{sim.splendour} of {sim.def.splendour}</b><small>{sim.mark !== null ? `guest at ${sim.mark}` : 'gold at dawn'}</small></p>
      {[...sim.guests.map((k) => ({ ...GUESTS[k], but: '' })), ...sim.plans.map((k) => PLANS[k])].map((q) => <p key={q.name} className="friend"><img src={art(q.pic)} alt="" /><span><b>{q.name}.</b> {q.line} {q.but}</span></p>)}
    </div>}
  </div>;
}
