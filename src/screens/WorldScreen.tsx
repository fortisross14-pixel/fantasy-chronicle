import { Link } from 'react-router-dom';
import { Crown, Eye, Flame, Shield, Sparkles, Swords, Trophy } from 'lucide-react';
import { useGame } from '../store/GameContext';
import { fighterName, topFame, topPower } from '../engine/selectors';
import { FighterAvatar, KingdomFlag, PageHeader, Pill, Section, Stat } from '../components/UI';

const phaseAction={opening:'Open the Year',spring:'Simulate Spring',summer:'Run Kingdom Championships',junior:'Run World Juniors',autumn:'Simulate Autumn',relic_challenge:'Run Relic Challenges',convergence:'Run Grand Convergence',grand_contract:'Run Grand Contract',year_end:'Close Year & Off-season'} as const;
export function WorldScreen(){
  const {world,nextPhase}=useGame(); if(!world)return null;
  const power=topPower(world,1)[0],fame=topFame(world,1)[0];
  const topGuild=Object.values(world.guilds).sort((a,b)=>a.powerRank-b.powerRank)[0];
  const openContracts=Object.values(world.contracts).filter(c=>c.status==='open').sort((a,b)=>b.difficulty-a.difficulty||a.openedYear-b.openedYear);
  const activeWars=Object.values(world.wars).filter(w=>w.status==='active');
  const events=world.events.slice(0,8);
  const seasonPhases=['opening','spring','summer','junior','autumn','relic_challenge','convergence','grand_contract','year_end'] as const;
  const phaseMeta=(p:string)=>{
    if(['spring','summer','autumn'].includes(p)){const a=Object.values(world.contracts).flatMap(c=>c.attemptHistory).filter(x=>x.year===world.year&&x.phase===p);return `${a.length} contracts`;}
    if(p==='summer')return `${Object.values(world.tournaments).filter(t=>t.year===world.year&&t.type==='kingdom').length} tournaments`;
    if(p==='junior')return Object.values(world.tournaments).some(t=>t.year===world.year&&t.type==='junior_world')?'completed':'pending';
    if(p==='relic_challenge')return `${Object.values(world.relicChallenges).filter(c=>c.year===world.year).length} challenges`;
    if(p==='convergence')return Object.values(world.tournaments).some(t=>t.year===world.year&&t.type==='grand_convergence')?'completed':'pending';
    if(p==='grand_contract')return Object.values(world.grandContracts).some(g=>g.year===world.year)?'completed':'pending';
    if(p==='year_end')return world.yearEndHistory.some(r=>r.year===world.year)?'complete review':'pending';
    return 'opening';
  };
  const showcase=world.lastShowcase;
  let showcaseLink:string|undefined, showcaseTitle:string|undefined, showcaseSub:string|undefined;
  if(showcase?.kind==='tournament'){
    const t=world.tournaments[showcase.primaryId], m=t?.matches.find(x=>x.id===showcase.secondaryId);
    if(t&&m){const winner=world.fighters[m.winnerId]; showcaseLink=t.type==='grand_convergence'?`/showcase/convergence/${t.id}`:`/showcase/tournament/${t.id}/${m.id}`;showcaseTitle=`${t.name}: ${fighterName(world,winner)} wins`;showcaseSub=t.type==='grand_convergence'?'Season finale presentation available':m.upset?'Major upset recorded':'Detailed fight replay available';}
  } else if(showcase?.kind==='contract'){
    const c=world.contracts[showcase.primaryId], idx=Number(showcase.secondaryId??-1), a=c?.attemptHistory[idx];
    if(c&&a){showcaseLink=`/showcase/contract/${c.id}/${idx}`;showcaseTitle=c.title;showcaseSub=`${world.guilds[a.guildId]?.name??'Guild'} · ${a.success?'success':'failed expedition'}`;}
  } else if(showcase?.kind==='draft'){
    const y=Number(showcase.primaryId), d=world.draftHistory.find(x=>x.year===y); if(d){showcaseLink=`/ceremonies/draft/${y}`;showcaseTitle=`Year ${y} Guild Selection`;showcaseSub=`${d.graduateIds.length} graduates · ${d.picks.length} signed by major guilds`;}
  } else if(showcase?.kind==='relic_challenge'){
    const c=world.relicChallenges[showcase.primaryId];if(c){const r=world.guildRelics[c.relicId];showcaseLink=`/relics/challenges/${c.id}`;showcaseTitle=`Relic Challenge: ${r?.name??'Relic'}`;showcaseSub=`${world.guilds[c.challengerGuildId].name} vs ${world.guilds[c.defenderGuildId].name} · 4 vs 4 replay available`;}
  } else if(showcase?.kind==='grand_contract'){
    const c=world.grandContracts[showcase.primaryId];if(c){showcaseLink=`/grand-contracts/${c.id}`;showcaseTitle=`${c.name}: ${c.winnerGuildId?world.guilds[c.winnerGuildId].name:'Grand Contract'}`;showcaseSub='Three-guild season finale · full stage simulation available';}
  } else if(showcase?.kind==='year_end'){
    const r=world.yearEndHistory.find(x=>String(x.year)===showcase.primaryId);if(r){showcaseLink=`/year-end/${r.year}`;showcaseTitle=`Year ${r.year} Year-End`;showcaseSub=`Retirements, new students and Year ${r.nextYear} guild selection`; }
  } else if(showcase?.kind==='war'){
    const w=world.wars[showcase.primaryId]; if(w){showcaseLink=`/wars/${w.id}`;showcaseTitle=w.type==='civil'?`${world.kingdoms[w.kingdomId].shortName} Civil War`:`War for ${w.provinceName}`;showcaseSub=`${w.status} · ${w.stage}`;}
  }
  return <>
    <PageHeader eyebrow={`Year ${world.year} · ${world.phase}`} title="The Known World" subtitle="Follow the houses, schools and guilds shaping this age." actions={<button className="primary hero-sim" onClick={nextPhase}><Sparkles size={17}/>{phaseAction[world.phase]}</button>}/>
    <div className="hero-grid">
      <div className="feature-card world-feature"><span className="eyebrow">Current age</span><h2>Year {world.year}</h2><p>The world is in <b>{world.phase}</b>. {openContracts.length} contracts remain open and {activeWars.length} wars are active.</p><div className="phase-track clickable">{seasonPhases.map(p=><Link key={p} to={`/year/${world.year}/phase/${p}`} className={p===world.phase?'active':''} title={`Open ${p.replace('_',' ')} details`}><b>{p==='relic_challenge'?'REL':p==='grand_contract'?'GC':p==='year_end'?'YR':p.slice(0,3).toUpperCase()}</b><small>{phaseMeta(p)}</small></Link>)}</div></div>
      {power&&<Link to={`/fighters/${power.id}`} className="feature-card"><div className="feature-top"><FighterAvatar fighter={power}/><Pill tone={power.rarity}>{power.rarity}</Pill></div><span className="eyebrow">World Power #1</span><h3>{fighterName(world,power)}</h3><strong className="mega-number">{power.currentPower}</strong><p>{world.guilds[power.guildId??'']?.name??'Independent'} · {power.discipline}</p></Link>}
      {fame&&<Link to={`/fighters/${fame.id}`} className="feature-card"><div className="feature-top"><FighterAvatar fighter={fame}/><Trophy/></div><span className="eyebrow">World Fame #1</span><h3>{fighterName(world,fame)}</h3><strong className="mega-number">{fame.fame}</strong><p>{fame.careerWins}-{fame.careerLosses} career record</p></Link>}
      {topGuild&&<Link to={`/guilds/${topGuild.id}`} className="feature-card" style={{borderColor:topGuild.color}}><div className="feature-top"><Shield/><Pill tone={topGuild.alignment}>{topGuild.alignment}</Pill></div><span className="eyebrow">Most Powerful Guild</span><h3>{topGuild.name}</h3><strong className="mega-number">{topGuild.powerRating}</strong><p>{topGuild.element} · Prestige #{topGuild.prestigeRank}</p></Link>}
    </div>

    {(world.draftHistory[0]?.year===world.year || world.seasonJournal.politicalEvents.length>0) && <Section title="This year's storylines"><div className="storyline-grid">{world.draftHistory[0]?.year===world.year&&<Link to={`/ceremonies/draft/${world.year}`} className="storyline-card"><Sparkles/><div><span className="eyebrow">Guild Selection</span><h3>{world.draftHistory[0].picks.length} new recruits</h3><p>The graduating class has entered senior life.</p></div></Link>}{world.seasonJournal.politicalEvents.slice(-2).map((p,i)=><div className="storyline-card" key={i}><Crown/><div><span className="eyebrow">Political development</span><h3>{p}</h3><p>The event will be preserved in the Year {world.year} Chronicle.</p></div></div>)}</div></Section>}

    <Section title="Eight Kingdoms" right={<Link to="/kingdoms" className="text-link">View all</Link>}><div className="kingdom-grid">{Object.values(world.kingdoms).map(k=><Link to={`/kingdoms/${k.id}`} className="kingdom-card" key={k.id} style={{'--kingdom':k.colorPrimary} as React.CSSProperties}><div className="kingdom-banner"><KingdomFlag kingdom={k} size="sm"/><span>{k.shortName}</span></div><h3>{k.name}</h3><p>{k.theme}</p><div className="mini-stats"><span>King <b>{k.kingName}</b></span><span>Title <b>{k.realmTitle.replace('_',' ')}</b></span><span>Disputed <b>{k.disputedProvinceIds.length}</b></span><span>Stability <b>{k.stability}</b></span><span>Houses <b>{k.familyIds.length}</b></span></div></Link>)}</div></Section>

    <div className="split-grid">
      <Section title="Major open contracts" right={<Link to="/contracts" className="text-link">Contract board</Link>}><div className="stack">{openContracts.slice(0,5).map(c=><Link className="list-row" to={`/contracts/${c.id}`} key={c.id}><div className="contract-stars">{'★'.repeat(c.difficulty)}</div><div className="row-main"><strong>{c.title}</strong><span>Open {world.year-c.openedYear+1} years · {c.alignmentRequirement}</span></div><div className="row-side"><b>{c.threatPower}</b><small>threat</small></div></Link>)}</div></Section>
      <Section title="Latest chronicle"><div className="event-feed">{events.length?events.map(e=><div className={`event importance-${e.importance}`} key={e.id}><div className="event-icon">{e.type==='war'?<Swords/>:e.type==='contract'?<Flame/>:e.type==='tournament'?<Trophy/>:<Sparkles/>}</div><div><strong>{e.title}</strong><p>{e.description}</p><small>Year {e.year} · {e.phase}</small></div></div>):<p>No events yet. Simulate the next event to begin the chronicle.</p>}</div></Section>
    </div>

    {showcaseLink&&<Section title="Latest showcase"><Link className="showcase-callout" to={showcaseLink}><div className="showcase-icon"><Eye/></div><div><span className="eyebrow">Replay available</span><h3>{showcaseTitle}</h3><p>{showcaseSub}</p></div><span className="showcase-cta">WATCH</span></Link></Section>}
    <Section title="World at a glance"><div className="stats-grid"><Stat label="Named fighters" value={Object.keys(world.fighters).length}/><Stat label="Persistent families" value={Object.keys(world.families).length}/><Stat label="Schools" value={Object.keys(world.schools).length}/><Stat label="Guilds" value={Object.keys(world.guilds).length}/><Stat label="Open contracts" value={openContracts.length}/><Stat label="Relic challenges" value={Object.keys(world.relicChallenges).length}/><Stat label="Active wars" value={activeWars.length}/></div></Section>
  </>;
}
