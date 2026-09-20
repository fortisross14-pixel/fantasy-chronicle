import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, Eye, Gem, Play, Sparkles, Swords, Trophy } from 'lucide-react';
import { useGame } from '../store/GameContext';
import type { ContractSeason, SeasonPhase } from '../data/types';
import { fighterName } from '../engine/selectors';
import { FighterAvatar, GuildMark, PageHeader, Pill, Section, Stat } from '../components/UI';

const labels:Record<string,string>={opening:'Opening',spring:'Spring',summer:'Summer',junior:'World Juniors',autumn:'Autumn',relic_challenge:'Relic Challenges',convergence:'Grand Convergence',grand_contract:'Grand Contract',year_end:'Year End'};
const contractPhases:ContractSeason[]=['spring','summer','autumn'];
const roundName=(r:number)=>r===1?'Round of 32':r===2?'Round of 16':r===3?'Quarterfinals':r===4?'Semifinal':'Final';

export function YearPhaseScreen(){
  const {year,phase}=useParams();
  const {world,prepareSeason,resolveSeason,prepareConvergence,convergenceToSemis,convergenceSemifinal,convergenceFinal}=useGame();
  if(!world)return null;
  const y=Number(year),p=(phase??'spring') as SeasonPhase;
  const plan=contractPhases.includes(p as ContractSeason)&&y===world.year?world.seasonJournal.phasePlans?.[p as ContractSeason]:undefined;
  const campaign=p==='convergence'&&y===world.year?world.seasonJournal.convergenceCampaign:undefined;
  const [watchIds,setWatchIds]=useState<string[]>([]);
  useEffect(()=>{if(plan?.status==='preview')setWatchIds(plan.featuredContractIds);},[plan?.year,plan?.phase,plan?.status]);

  const attempts=Object.values(world.contracts).flatMap(c=>c.attemptHistory.map((a,i)=>({contract:c,attempt:a,index:i}))).filter(x=>x.attempt.year===y&&x.attempt.phase===p);
  const wins=attempts.filter(x=>x.attempt.success);
  const guildCounts=Object.values(world.guilds).map(g=>({guild:g,attempts:attempts.filter(x=>x.attempt.guildId===g.id),wins:wins.filter(x=>x.attempt.guildId===g.id)})).sort((a,b)=>b.wins.length-a.wins.length||b.attempts.length-a.attempts.length);
  const kingdomTournaments=Object.values(world.tournaments).filter(t=>t.year===y&&t.type==='kingdom');
  const junior=Object.values(world.tournaments).find(t=>t.year===y&&t.type==='junior_world');
  const convergence=Object.values(world.tournaments).find(t=>t.year===y&&t.type==='grand_convergence');
  const grand=Object.values(world.grandContracts).find(g=>g.year===y);
  const relics=Object.values(world.relicChallenges).filter(c=>c.year===y);
  const record=world.yearEndHistory.find(r=>r.year===y);
  const events=world.events.filter(e=>e.year===y&&e.phase===p);

  const featuredAssignments=useMemo(()=>plan?.featuredContractIds.map(id=>plan.assignments.find(a=>a.contractId===id)).filter(Boolean)??[],[plan]);
  const otherAssignments=useMemo(()=>plan?.assignments.filter(a=>!plan.featuredContractIds.includes(a.contractId))??[],[plan]);
  const toggleWatch=(id:string)=>setWatchIds(curr=>curr.includes(id)?curr.filter(x=>x!==id):[...curr,id]);

  const seasonPreview=plan?.status==='preview'&&y===world.year&&world.phase===p;
  const seasonLabel=labels[p]??p;
  return <>
    <PageHeader eyebrow={`Year ${y} · Seasonal archive`} title={`${seasonLabel} — Year ${y}`} subtitle={seasonPreview?'Preview the campaign before results are revealed. Choose which secondary assignments you want to watch in detail.':'Everything recorded in this stage of the year. Open any contract, fighter, tournament or replay directly from here.'}/>

    {contractPhases.includes(p as ContractSeason)&&seasonPreview&&plan&&<>
      <div className="campaign-narrative"><span className="eyebrow">Before the results</span><h2>{seasonLabel} Campaign</h2><p>{plan.intro}</p></div>
      <Section title="Key contracts to watch"><div className="spotlight-contract-grid">{featuredAssignments.map(a=>{if(!a)return null;const c=world.contracts[a.contractId],g=world.guilds[a.guildId];const fighters=a.fighterIds.map(id=>world.fighters[id]).filter(Boolean);return <article className="spotlight-contract" key={a.contractId}><div className="spotlight-top"><div><span className="contract-stars">{'★'.repeat(c.difficulty)}</span><h3>{c.title}</h3></div><GuildMark guild={g}/></div><p>{plan.featuredReasons[c.id]}</p><div className="spotlight-meta"><span>{c.objectiveType}</span><span>Open {y-c.openedYear+1} yr</span><span>Threat {c.threatPower}</span></div><div className="party-strip">{fighters.slice(0,5).map(f=><Link to={`/fighters/${f.id}`} key={f.id}><FighterAvatar fighter={f} size="sm"/><span>{fighterName(world,f)}</span><b>{f.currentPower}</b></Link>)}</div><Pill tone="gold">Automatically followed</Pill></article>})}</div></Section>
      <Section title="The rest of the contracts" right={<div className="selection-actions"><button className="ghost-button" onClick={()=>setWatchIds(plan.assignments.map(a=>a.contractId))}>Select all</button><button className="ghost-button" onClick={()=>setWatchIds(plan.featuredContractIds)}>Skip extras</button></div>}><div className="campaign-assignment-list">{otherAssignments.map(a=>{const c=world.contracts[a.contractId],g=world.guilds[a.guildId],selected=watchIds.includes(c.id);const best=a.fighterIds.map(id=>world.fighters[id]).filter(Boolean).sort((x,z)=>z.currentPower-x.currentPower)[0];return <button className={`campaign-assignment ${selected?'selected':''}`} key={c.id} onClick={()=>toggleWatch(c.id)}><span className="watch-check">{selected?<Check size={15}/>:null}</span><span className="contract-stars">{'★'.repeat(c.difficulty)}</span><div><strong>{c.title}</strong><small>{g.name} · {c.objectiveType}{best?` · led by ${fighterName(world,best)} (${best.currentPower})`:''}</small></div><span>{selected?'Watch':'Skip'}</span></button>})}</div></Section>
      <div className="campaign-resolve-bar"><div><strong>{watchIds.length} of {plan.assignments.length} assignments selected for detailed follow-up.</strong><span>All contracts will still be resolved; selection only controls what you want surfaced afterward.</span></div><button className="primary big-action" onClick={()=>resolveSeason(p as ContractSeason)}><Play size={17}/>Resolve {seasonLabel} Campaign</button></div>
    </>}

    {contractPhases.includes(p as ContractSeason)&&!seasonPreview&&<>
      {plan?.resultSummary&&<div className="campaign-narrative result"><span className="eyebrow">After the campaign</span><h2>{seasonLabel} Results</h2><p>{plan.resultSummary}</p></div>}
      <div className="stats-grid"><Stat label="Contracts awarded" value={attempts.length}/><Stat label="Completed" value={wins.length}/><Stat label="Failed" value={attempts.length-wins.length}/><Stat label="Guilds active" value={new Set(attempts.map(x=>x.attempt.guildId)).size}/><Stat label="Highest difficulty" value={attempts.length?`${Math.max(...attempts.map(x=>x.contract.difficulty))}★`:'—'}/></div>
      {watchIds.length>0&&attempts.length>0&&<Section title="Your selected replays"><div className="table-list">{attempts.filter(x=>watchIds.includes(x.contract.id)).map(({contract,attempt,index})=><Link className="list-row" to={`/showcase/contract/${contract.id}/${index}`} key={`${contract.id}-${index}`}><Eye/><div className="row-main"><strong>{contract.title}</strong><span>{world.guilds[attempt.guildId].name} · {contract.difficulty}★ · {attempt.success?'completed':'failed'}</span></div><Pill tone={attempt.success?'good':'danger'}>WATCH</Pill></Link>)}</div></Section>}
      <Section title="Guild assignments"><div className="season-guild-grid">{guildCounts.map(({guild,attempts:ga,wins:gw})=><div className="season-guild-card" key={guild.id}><Link className="season-guild-head" to={`/guilds/${guild.id}`}><GuildMark guild={guild}/><div><strong>{guild.name}</strong><span>{ga.length} awarded · {gw.length} resolved</span></div></Link>{ga.length?<div className="stack">{ga.map(({contract,attempt,index})=><Link className="season-contract-row" to={`/showcase/contract/${contract.id}/${index}`} key={`${contract.id}-${index}`}><div><span className="contract-stars">{'★'.repeat(contract.difficulty)}</span><strong>{contract.title}</strong><small>{contract.objectiveType} · {world.kingdoms[contract.kingdomId??'']?.shortName??'World contract'}</small></div><Pill tone={attempt.success?'good':'danger'}>{attempt.success?'WIN':'FAILED'}</Pill></Link>)}</div>:<div className="empty">No assignment recorded.</div>}</div>)}</div></Section>
      <Section title="All contract attempts"><div className="table-list">{attempts.sort((a,b)=>b.contract.difficulty-a.contract.difficulty).map(({contract,attempt,index})=>{const guild=world.guilds[attempt.guildId];return <Link className="list-row" to={`/showcase/contract/${contract.id}/${index}`} key={`${contract.id}-${index}`}><span className="contract-stars">{'★'.repeat(contract.difficulty)}</span><div className="row-main"><strong>{contract.title}</strong><span>{guild.name} · {contract.objectiveType} · {attempt.fighterIds.length} fighters</span></div><div className="row-side"><Pill tone={attempt.success?'good':'danger'}>{attempt.success?'Completed':'Failed'}</Pill><small><Eye size={12}/> replay</small></div></Link>})}</div></Section>
    </>}

    {contractPhases.includes(p as ContractSeason)&&y===world.year&&world.phase===p&&!plan&&<div className="big-empty"><Sparkles/><h2>{seasonLabel} is ready</h2><p>Generate the assignments first so you can see the stories before the results.</p><button className="primary" onClick={()=>prepareSeason(p as ContractSeason)}>Preview {seasonLabel}</button></div>}

    {p==='summer'&&kingdomTournaments.length>0&&<Section title="Kingdom Championships"><div className="table-list">{kingdomTournaments.map(t=>{const champ=t.championId?world.fighters[t.championId]:undefined;return <Link className="list-row" to={`/tournaments/${t.id}`} key={t.id}><Trophy/><div className="row-main"><strong>{t.name}</strong><span>{champ?fighterName(world,champ):'No champion recorded'}</span></div><Pill>Bracket</Pill></Link>})}</div></Section>}
    {p==='junior'&&<Section title="World Junior Championship">{junior?<Link className="showcase-callout" to={`/tournaments/${junior.id}`}><Trophy/><div><span className="eyebrow">Junior world championship</span><h3>{junior.championId?fighterName(world,world.fighters[junior.championId]):'No champion'}</h3><p>{junior.participantIds.length} students entered.</p></div><span className="showcase-cta">OPEN</span></Link>:<div className="empty">This stage has not been simulated for Year {y}.</div>}</Section>}
    {p==='relic_challenge'&&<Section title="Relic Challenges"><div className="table-list">{relics.map(c=>{const relic=world.guildRelics[c.relicId],winner=world.guilds[c.winnerGuildId];return <Link className="list-row" to={`/relics/challenges/${c.id}`} key={c.id}><Gem/><div className="row-main"><strong>{relic.name}</strong><span>{world.guilds[c.challengerGuildId].name} vs {world.guilds[c.defenderGuildId].name}</span></div><div className="row-side"><b>{winner.name}</b><small>{relic.tier}</small></div></Link>})}{!relics.length&&<div className="empty">No relic challenge was recorded.</div>}</div></Section>}

    {p==='convergence'&&<ConvergenceCampaignBlock year={y}/>} 

    {p==='grand_contract'&&<Section title="Grand Contract">{grand?<Link className="showcase-callout" to={`/grand-contracts/${grand.id}`}><Sparkles/><div><span className="eyebrow">Guild season finale</span><h3>{grand.name}</h3><p>{grand.winnerGuildId?`${world.guilds[grand.winnerGuildId].name} won the three-guild finale.`:'Finale pending.'}</p></div><span className="showcase-cta">WATCH</span></Link>:<div className="empty">The Grand Contract has not been simulated for Year {y}.</div>}</Section>}
    {p==='year_end'&&<Section title="Year-End / Off-season">{record?<Link className="showcase-callout" to={`/year-end/${y}`}><Sparkles/><div><span className="eyebrow">Season sealed</span><h3>Year {y} Year-End</h3><p>{record.retirementIds.length} retirements · {record.newStudentIds.length} new students · {record.graduateIds.length} graduates.</p></div><span className="showcase-cta">OPEN</span></Link>:<div className="empty">No year-end record exists yet.</div>}</Section>}
    {events.length>0&&<Section title="Stage chronicle"><div className="event-feed">{events.map(e=><div className={`event importance-${e.importance}`} key={e.id}><div className="event-icon"><Swords/></div><div><strong>{e.title}</strong><p>{e.description}</p></div></div>)}</div></Section>}
  </>;
}

function ConvergenceCampaignBlock({year}:{year:number}){
  const {world,prepareConvergence,convergenceToSemis,convergenceSemifinal,convergenceFinal}=useGame();if(!world)return null;
  const campaign=year===world.year?world.seasonJournal.convergenceCampaign:undefined;
  const t=campaign?world.tournaments[campaign.tournamentId]:Object.values(world.tournaments).find(x=>x.year===year&&x.type==='grand_convergence');
  if(!campaign){
    if(year===world.year&&world.phase==='convergence')return <div className="big-empty"><Trophy/><h2>The Grand Convergence is ready</h2><p>Reveal the field and the tournament narrative before any result is simulated.</p><button className="primary" onClick={prepareConvergence}>Reveal the field</button></div>;
    return <Section title="Grand Convergence">{t?<Link className="showcase-callout" to={`/showcase/convergence/${t.id}`}><Trophy/><div><span className="eyebrow">World championship</span><h3>{t.championId?fighterName(world,world.fighters[t.championId]):'No champion'}</h3><p>Open the completed bracket and fight replays.</p></div><span className="showcase-cta">WATCH</span></Link>:<div className="empty">No Grand Convergence is recorded for Year {year}.</div>}</Section>;
  }
  const favorites=campaign.favoriteIds.map(id=>world.fighters[id]).filter(Boolean);const contender=campaign.contenderId?world.fighters[campaign.contenderId]:undefined;
  const semifinalMatches=t?.matches.filter(m=>m.round===4)??[];const finalMatch=t?.matches.find(m=>m.round===5);
  return <>
    <div className="campaign-narrative convergence"><span className="eyebrow">Grand Convergence · Live tournament story</span><h2>{campaign.status==='preview'?'Before the first round':campaign.status==='semifinals'?'The field is down to four':campaign.status==='final'?'The final is set':'A new champion is crowned'}</h2><p>{campaign.status==='preview'?campaign.preNarrative:campaign.status==='completed'?campaign.finalNarrative:campaign.stageNarrative}</p></div>
    {campaign.status==='preview'&&<>
      <Section title="Favorites and contender"><div className="convergence-contenders">{[...favorites,...(contender?[contender]:[])].map((f,i)=><Link to={`/fighters/${f.id}`} className={`contender-card ${i===2?'new-contender':''}`} key={f.id}><FighterAvatar fighter={f} size="lg"/><span>{i<2?`Favorite #${i+1}`:'New contender'}</span><h3>{fighterName(world,f)}</h3><div><Pill tone={f.rarity}>{f.rarity}</Pill><Pill>{f.currentPower} Power</Pill><Pill>{f.fame} Fame</Pill></div></Link>)}</div></Section>
      <Section title="The 32-fighter field"><div className="field-grid">{campaign.participantIds.map((id,i)=>{const f=world.fighters[id];return <Link to={`/fighters/${id}`} key={id}><span>#{i+1}</span><FighterAvatar fighter={f} size="sm"/><div><strong>{fighterName(world,f)}</strong><small>{f.currentPower} Power · {f.fame} Fame</small></div></Link>})}</div></Section>
      <div className="campaign-resolve-bar"><div><strong>Simulate the opening rounds without revealing the semifinals yet.</strong><span>Round of 32, Round of 16 and Quarterfinals will resolve. Major upsets will be called out.</span></div><button className="primary big-action" onClick={convergenceToSemis}><Play size={17}/>Simulate to Semifinals</button></div>
    </>}
    {(campaign.status==='semifinals'||campaign.status==='final'||campaign.status==='completed')&&<Section title="Semifinals"><div className="semifinal-grid">{[0,1].map(index=>{const aId=campaign.semifinalistIds[index*2],bId=campaign.semifinalistIds[index*2+1];const a=world.fighters[aId],b=world.fighters[bId];if(!a||!b)return null;const match=semifinalMatches.find(m=>(m.fighterAId===aId&&m.fighterBId===bId)||(m.fighterAId===bId&&m.fighterBId===aId));const winner=match?world.fighters[match.winnerId]:undefined;return <article className="semifinal-card" key={index}><span className="eyebrow">Semifinal {index+1}</span><div className="versus-fighters"><Link to={`/fighters/${a.id}`}><FighterAvatar fighter={a}/><b>{fighterName(world,a)}</b><small>{a.currentPower} PWR</small></Link><span>VS</span><Link to={`/fighters/${b.id}`}><FighterAvatar fighter={b}/><b>{fighterName(world,b)}</b><small>{b.currentPower} PWR</small></Link></div>{match&&winner?<><div className="match-result"><strong>{fighterName(world,winner)} advances</strong>{match.upset&&<Pill tone="danger">UPSET</Pill>}</div><Link className="button-link" to={`/showcase/tournament/${t!.id}/${match.id}`}><Eye size={14}/>Watch semifinal</Link></>:campaign.status==='semifinals'?<button className="primary" onClick={()=>convergenceSemifinal(index as 0|1)}><Play size={15}/>Simulate semifinal {index+1}</button>:null}</article>})}</div></Section>}
    {(campaign.status==='final'||campaign.status==='completed')&&campaign.finalistIds.length===2&&<Section title="Grand Final"><div className="grand-final-card">{campaign.finalistIds.map(id=>{const f=world.fighters[id];return <Link to={`/fighters/${id}`} key={id}><FighterAvatar fighter={f} size="lg"/><h3>{fighterName(world,f)}</h3><span>{f.currentPower} Power · {f.fame} Fame</span></Link>})}<div className="final-vs">FINAL</div></div>{campaign.status==='final'?<button className="primary big-action centered" onClick={convergenceFinal}><Trophy size={17}/>Simulate Grand Final</button>:finalMatch&&<div className="final-result"><Trophy/><div><span className="eyebrow">Champion</span><h2>{fighterName(world,world.fighters[finalMatch.winnerId])}</h2><p>{campaign.finalNarrative}</p></div><Link className="button-link" to={`/showcase/tournament/${t!.id}/${finalMatch.id}`}><Eye size={14}/>Watch final</Link></div>}</Section>}
    {campaign.status!=='preview'&&t&&<Section title="Tournament so far"><div className="table-list">{t.matches.slice().reverse().slice(0,16).map(m=>{const a=world.fighters[m.fighterAId],b=world.fighters[m.fighterBId],w=world.fighters[m.winnerId];return <Link className="list-row" to={`/showcase/tournament/${t.id}/${m.id}`} key={m.id}><span>{roundName(m.round)}</span><div className="row-main"><strong>{fighterName(world,w)}</strong><span>def. {fighterName(world,w.id===a.id?b:a)}</span></div>{m.upset?<Pill tone="danger">UPSET</Pill>:<Eye size={14}/>}</Link>})}</div></Section>}
  </>;
}
