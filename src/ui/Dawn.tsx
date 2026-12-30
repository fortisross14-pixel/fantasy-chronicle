import { Check, Eye, Moon, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { FOES, NIGHTS } from '../game/data';
import { ANSWERS, GUESTS, SPOILS } from '../game/loop';
import type { Play } from '../game/play';
import type { SetPiece } from '../game/types';
import { art, Btn, Cost, many } from './bits';

export const SETS: Record<SetPiece, { name: string; line: string }> = {
  rush: { name: 'The rush', line: 'All of them at once.' },
  siege: { name: 'The siege', line: 'Rams, engines and giants.' },
  sky: { name: 'Over the walls', line: 'Most of them fly, climb or walk through stone.' },
};
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];

/** What is known about tonight beyond heads and roads. */
export function Omens({ play }: { play: Play }) {
  const { plan } = play.sim, shown = plan.veiled ? plan.answers.slice(0, -1) : plan.answers;
  return <>
    {plan.set && <p className="omen"><ShieldAlert size={18} />{SETS[plan.set].name}: {SETS[plan.set].line}</p>}
    {plan.night !== 'clear' && <p className="omen"><Moon size={18} />{NIGHTS[plan.night].name}: {NIGHTS[plan.night].line}</p>}
    {shown.map((a) => <div key={a} className="learned"><img src={art(ANSWERS[a].pic)} alt="" /><p><b>{ANSWERS[a].name}.</b> {ANSWERS[a].line} <em>{ANSWERS[a].way}</em></p></div>)}
    {plan.veiled && <div className="learned"><span>?</span><p>They have learned something else too. The scouts could not see what.</p></div>}
  </>;
}

/** The morning: what the night left, one choice, and what comes next. Every third morning closes a chapter. */
export function Dawn({ play }: { play: Play }) {
  const d = play.dawn, { sim } = play, [taken, setTaken] = useState<{ n: number; name: string } | null>(null); if (!d || !d.open || play.cine || play.menu) return null;
  const left = sim.def.attacks - sim.attack + 1, pick = sim.offer.length > 0, ask = !pick && sim.asking.length > 0, done = !pick && !ask, n = d.n;
  return <section className={`dawn panel${d.chapter ? ' chapter' : ''}`} aria-label="Morning">
    {d.chapter > 0 && <img className="far" src={art(`level/${play.level}`)} alt="" />}
    <header><h2>{d.chapter ? `Chapter ${ROMAN[d.chapter] ?? d.chapter} is over` : `Night ${n} is over`}</h2><p>{d.kills !== null && <>{d.kills} of them stayed. {d.lost ? `You lost ${many(d.lost, 'stretch of wall', 'stretches of wall')}. ` : 'Not one stone fell. '}{d.hero ? `Your new ${d.hero.name} felled ${d.hero.kills}.` : ''}</>}</p>{d.tribute && <Cost bag={d.tribute} size={20} />}</header>
    {pick && <><h3>They left something behind. Take one.</h3><div className="picks">{sim.offer.map((id) => <button key={id} type="button" onClick={() => { setTaken({ n, name: SPOILS[id].name }); play.spoil(id); }}><img src={art(SPOILS[id].pic)} alt="" draggable={false} /><b>{SPOILS[id].name}</b><small>{SPOILS[id].line(sim)}</small></button>)}</div></>}
    {ask && <><h3>Your castle is the talk of the land. Two ask to stay, one can.</h3><div className="picks">{sim.asking.map((id) => <button key={id} type="button" onClick={() => play.welcome(id)}><img src={art(GUESTS[id].pic)} alt="" draggable={false} /><b>{GUESTS[id].name}</b><small>{GUESTS[id].line}</small></button>)}</div></>}
    {done && <><div className="next">{taken?.n === n && <p className="got"><Check size={18} />{taken.name}</p>}<h3>{sim.plan.boss ? `Tonight: ${FOES[sim.plan.boss].name}` : d.chapter ? `${left} more ${left === 1 ? 'night' : 'nights'}, then ${FOES[sim.def.boss].name}` : `Night ${sim.attack}`}</h3><Omens play={play} /></div>
      <div className="pair"><Btn tone="gold" className="big" onClick={() => play.closeDawn()}>{d.chapter ? 'Go on' : 'To work'}</Btn>{d.chapter > 0 && <Btn className="big" onClick={() => play.onRest()}><span>Rest here</span><small>The castle is saved</small></Btn>}</div></>}
    {!done && <button type="button" className="later" onClick={() => play.closeDawn()}><Eye size={18} />Look at the castle first</button>}
  </section>;
}
