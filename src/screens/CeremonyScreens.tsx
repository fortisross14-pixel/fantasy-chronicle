import { Link, useParams } from 'react-router-dom';
import { Award, Crown, Eye, Shield, Sparkles, Swords, Trophy } from 'lucide-react';
import { useGame } from '../store/GameContext';
import { fighterName } from '../engine/selectors';
import { FighterAvatar, GuildMark, PageHeader, Pill, Section, Stat, TurnCombatSimulator } from '../components/UI';

export function DraftCeremonyScreen(){
  const {year}=useParams();const {world}=useGame();if(!world)return null;
  const y=Number(year);const record=world.draftHistory.find(d=>d.year===y);if(!record)return <p>Guild Selection record not found.</p>;
  const graduates=record.graduateIds.map(id=>world.fighters[id]).filter(Boolean).sort((a,b)=>b.peakPower-a.peakPower||b.currentPower-a.currentPower);
  const top=graduates[0];
  return <>
    <PageHeader eyebrow={`Year ${record.year} · Graduation Day`} title="Guild Selection" subtitle="School careers end here. The weakest guilds choose first, and a single class can reorder the balance of power."/>
    {top&&<div className="ceremony-hero"><div className="ceremony-rays"/><FighterAvatar fighter={top} size="lg"/><div><span className="eyebrow">Top graduate</span><h2>{fighterName(world,top)}</h2><p>{world.schools[top.schoolId].name} · House {world.families[top.familyId].name}</p><div><Pill tone={top.rarity}>{top.rarity}</Pill><Pill>{top.discipline}</Pill><Pill>Peak {top.peakPower}</Pill></div></div><Award/></div>}
    <div className="stats-grid"><Stat label="Graduates" value={record.graduateIds.length}/><Stat label="Guild selections" value={record.picks.length}/><Stat label="Undrafted" value={record.undraftedIds.length}/><Stat label="Elite prospects" value={graduates.filter(f=>['epic','legend','generational'].includes(f.rarity)).length}/></div>
    <Section title="Selection board"><div className="draft-board">{record.picks.map(p=>{const g=world.guilds[p.guildId],f=world.fighters[p.fighterId],released=p.releasedFighterId?world.fighters[p.releasedFighterId]:undefined;return <article className="draft-pick" key={`${p.pick}-${p.fighterId}`}><div className="draft-number">#{p.pick}</div><GuildMark guild={g}/><div className="draft-main"><span className="eyebrow">{g.name}</span><Link to={`/fighters/${f.id}`}><h3>{fighterName(world,f)}</h3></Link><p>{world.schools[f.schoolId].name} · {f.discipline}</p>{released&&<small>Roster move: released {fighterName(world,released)}</small>}</div><div className="draft-right"><FighterAvatar fighter={f}/><Pill tone={f.rarity}>{f.rarity}</Pill><b>{f.peakPower}</b></div></article>})}</div></Section>
    <Section title="Best remaining graduates"><div className="fighter-grid">{graduates.filter(f=>record.undraftedIds.includes(f.id)).slice(0,8).map(f=><Link className="fighter-card compact" to={`/fighters/${f.id}`} key={f.id}><FighterAvatar fighter={f}/><h3>{fighterName(world,f)}</h3><p>{f.discipline} · Peak {f.peakPower}</p><Pill tone={f.rarity}>{f.rarity}</Pill></Link>)}</div></Section>
  </>;
}

export function ConvergenceFinaleScreen(){
  const {tournamentId}=useParams();const {world}=useGame();if(!world)return null;
  const t=world.tournaments[tournamentId??''];if(!t||t.type!=='grand_convergence')return <p>Grand Convergence not found.</p>;
  const champion=t.championId?world.fighters[t.championId]:undefined;const final=t.matches.at(-1);const finalist=final?world.fighters[final.fighterAId===final.winnerId?final.fighterBId:final.fighterAId]:undefined;
  const maxRound=Math.max(...t.matches.map(m=>m.round));const semis=t.matches.filter(m=>m.round===maxRound-1);const upsetMatches=t.matches.filter(m=>m.upset);
  const entrants=t.participantIds.map(id=>world.fighters[id]).filter(Boolean).sort((a,b)=>b.currentPower-a.currentPower);
  return <>
    <PageHeader eyebrow={`Year ${t.year} · Season Finale`} title="The Grand Convergence" subtitle="Thirty-two renowned fighters enter. One leaves as world champion." actions={<Link className="secondary" to={`/tournaments/${t.id}`}><Trophy size={16}/>Full bracket</Link>}/>
    {champion&&<div className="finale-stage"><div className="finale-glow"/><div className="finale-runner">{finalist&&<><FighterAvatar fighter={finalist} size="lg"/><span>Runner-up</span><h3>{fighterName(world,finalist)}</h3><b>{finalist.currentPower}</b></>}</div><div className="finale-champion"><Crown/><FighterAvatar fighter={champion} size="lg"/><span className="eyebrow">World Champion</span><h1>{fighterName(world,champion)}</h1><div><Pill tone={champion.rarity}>{champion.rarity}</Pill><Pill>{world.guilds[champion.guildId??'']?.name??'Independent'}</Pill></div><strong>{champion.currentPower}</strong></div><div className="finale-trophy"><Trophy/></div></div>}
    <div className="stats-grid"><Stat label="Entrants" value={t.participantIds.length}/><Stat label="Upsets" value={upsetMatches.length}/><Stat label="Champion power" value={champion?.currentPower??'—'}/><Stat label="Champion fame" value={champion?.fame??'—'}/></div>
    <Section title="Final four"><div className="final-four">{semis.map(m=>[world.fighters[m.fighterAId],world.fighters[m.fighterBId]]).flat().filter(Boolean).map(f=><Link to={`/fighters/${f.id}`} className={`final-four-card ${f.id===champion?.id?'champion':''}`} key={f.id}><FighterAvatar fighter={f}/><h3>{fighterName(world,f)}</h3><span>{world.guilds[f.guildId??'']?.name??'Independent'}</span><b>{f.currentPower}</b></Link>)}</div></Section>
    {final&&<Section title="Simulate the Grand Convergence Final"><TurnCombatSimulator world={world} turns={final.turns} title="Grand Convergence Final"/></Section>}
    <Section title="Featured fights"><div className="stack">{[...upsetMatches.slice(-3),...(final?[final]:[])].filter((m,i,a)=>a.findIndex(x=>x.id===m.id)===i).map(m=>{const a=world.fighters[m.fighterAId],b=world.fighters[m.fighterBId],w=world.fighters[m.winnerId];return <Link className="showcase-callout compact-showcase" to={`/showcase/tournament/${t.id}/${m.id}`} key={m.id}><div className="showcase-icon"><Eye/></div><div><span className="eyebrow">{m.round===maxRound?'Final':m.upset?'Tournament upset':'Featured fight'}</span><h3>{fighterName(world,a)} vs {fighterName(world,b)}</h3><p>{fighterName(world,w)} wins{m.upset?' in an upset':''}.</p></div><span className="showcase-cta">WATCH</span></Link>})}</div></Section>
    <Section title="The field"><div className="entrant-strip">{entrants.slice(0,16).map((f,i)=><Link to={`/fighters/${f.id}`} key={f.id}><span>#{i+1}</span><FighterAvatar fighter={f} size="sm"/><b>{fighterName(world,f)}</b><small>{f.currentPower}</small></Link>)}</div></Section>
  </>;
}
