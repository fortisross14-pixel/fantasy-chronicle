import { Link, useNavigate } from 'react-router-dom';
import { Crown, Eye, Flame, Gem, Shield, Sparkles, Swords, Trophy } from 'lucide-react';
import { useGame } from '../store/GameContext';
import { fighterName, topFame, topPower } from '../engine/selectors';
import { assetUrl, FighterAvatar, GuildMark, KingdomFlag, PageHeader, Pill, Section } from '../components/UI';

const phaseAction={opening:'Open the Year',spring:'Simulate Spring',summer:'Run Kingdom Championships',junior:'Run World Juniors',autumn:'Simulate Autumn',relic_challenge:'Run Relic Challenges',convergence:'Run Grand Convergence',grand_contract:'Run Grand Contract',year_end:'Close Year & Off-season'} as const;
const seasonPhases=['opening','spring','summer','junior','autumn','relic_challenge','convergence','grand_contract','year_end'] as const;

export function WorldScreen(){
  const {world,nextPhase,prepareSeason,prepareConvergence}=useGame();const navigate=useNavigate();if(!world)return null;
  const stories=world.storylines.filter(s=>s.year===world.year).sort((a,b)=>b.priority-a.priority);
  const main=stories[0];const side=stories.slice(1,5);
  const topGuild=Object.values(world.guilds).sort((a,b)=>a.prestigeRank-b.prestigeRank)[0];
  const power=topPower(world,1)[0],fame=topFame(world,1)[0];
  const openContracts=Object.values(world.contracts).filter(c=>c.status==='open').sort((a,b)=>b.difficulty-a.difficulty||a.openedYear-b.openedYear);
  const recentMoments=world.iconicMoments.slice(0,4);
  const phaseMeta=(p:string)=>{
    if(['spring','summer','autumn'].includes(p)){const a=Object.values(world.contracts).flatMap(c=>c.attemptHistory).filter(x=>x.year===world.year&&x.phase===p);return `${a.length} contracts`;}
    if(p==='junior')return Object.values(world.tournaments).some(t=>t.year===world.year&&t.type==='junior_world')?'completed':'pending';
    if(p==='relic_challenge')return `${Object.values(world.relicChallenges).filter(c=>c.year===world.year).length} challenges`;
    if(p==='convergence')return Object.values(world.tournaments).some(t=>t.year===world.year&&t.type==='grand_convergence')?'completed':'pending';
    if(p==='grand_contract')return Object.values(world.grandContracts).some(g=>g.year===world.year)?'completed':'pending';
    if(p==='year_end')return world.yearEndHistory.some(r=>r.year===world.year)?'complete':'pending';
    return 'opening';
  };
  const runPrimary=()=>{if(world.phase==='spring'||world.phase==='summer'||world.phase==='autumn'){prepareSeason(world.phase);navigate(`/year/${world.year}/phase/${world.phase}`);return;}if(world.phase==='convergence'){prepareConvergence();navigate(`/year/${world.year}/phase/convergence`);return;}nextPhase();};
  const primaryLabel=(world.phase==='spring'||world.phase==='summer'||world.phase==='autumn')?`Preview ${world.phase[0].toUpperCase()+world.phase.slice(1)}`:world.phase==='convergence'?'Open Grand Convergence':phaseAction[world.phase];
  const mainF=main?.entityIds.map(id=>world.fighters[id]).find(Boolean);const mainC=main?.entityIds.map(id=>world.contracts[id]).find(Boolean);const mainG=main?.entityIds.map(id=>world.guilds[id]).find(Boolean);const mainK=main?.entityIds.map(id=>world.kingdoms[id]).find(Boolean);
  const mainLink=mainF?`/fighters/${mainF.id}`:mainC?`/contracts/${mainC.id}`:mainG?`/guilds/${mainG.id}`:mainK?`/kingdoms/${mainK.id}`:'/stories';
  const mainImage=mainC?.visualKey?assetUrl(mainC.visualKey):undefined;
  return <>
    <PageHeader eyebrow={`Year ${world.year} · ${world.phase.replace('_',' ')}`} title="Fantasy Chronicle" subtitle="The world moves. Legends are remembered because their stories keep changing." actions={<button className="primary hero-sim" onClick={runPrimary}><Sparkles size={17}/>{primaryLabel}</button>}/>

    <div className="chronicle-season-strip">{seasonPhases.map(p=><Link key={p} to={`/year/${world.year}/phase/${p}`} className={p===world.phase?'active':''}><b>{p==='relic_challenge'?'REL':p==='grand_contract'?'GCT':p==='year_end'?'YR':p==='convergence'?'CON':p.slice(0,3).toUpperCase()}</b><span>{p.replace('_',' ')}</span><small>{phaseMeta(p)}</small></Link>)}</div>

    <div className="magazine-hero-grid">
      <Link to={mainLink} className={`main-story-card ${mainImage?'has-image':''}`} style={mainImage?{backgroundImage:`linear-gradient(90deg,rgba(7,18,27,.96) 0%,rgba(7,18,27,.78) 48%,rgba(7,18,27,.2) 100%),url(${mainImage})`}:undefined}>
        <span className="story-kicker">MAIN STORY</span><h1>{main?.title??'A New Year Begins'}</h1><p>{main?.updates.at(-1)?.text??main?.summary??'The great houses, schools and guilds begin another year of rivalry, contracts and ambition.'}</p>
        <div className="main-story-entities">{mainF&&<><FighterAvatar fighter={mainF}/><div><b>{fighterName(world,mainF)}</b><span>{mainF.epithet??mainF.signatureMove.name}</span></div></>}{mainG&&<><Shield/><div><b>{mainG.name}</b><span>{mainG.doctrine}</span></div></>}{mainK&&<><KingdomFlag kingdom={mainK}/><div><b>{mainK.name}</b><span>Stability {mainK.stability}</span></div></>}</div><span className="story-open">Open story →</span>
      </Link>
      <div className="stories-watch"><div className="section-heading"><div><span className="eyebrow">Story Director</span><h2>Stories to watch</h2></div><Link to="/stories">View all</Link></div>{side.map(s=>{const f=s.entityIds.map(id=>world.fighters[id]).find(Boolean);const g=s.entityIds.map(id=>world.guilds[id]).find(Boolean);const k=s.entityIds.map(id=>world.kingdoms[id]).find(Boolean);const c=s.entityIds.map(id=>world.contracts[id]).find(Boolean);const to=f?`/fighters/${f.id}`:g?`/guilds/${g.id}`:k?`/kingdoms/${k.id}`:c?`/contracts/${c.id}`:'/stories';return <Link to={to} className="watch-story" key={s.id}>{f?<FighterAvatar fighter={f} size="sm"/>:s.type==='relic_hunt'?<Gem/>:s.type==='crown_crisis'?<Crown/>:<Sparkles/>}<div><span>{s.type.replaceAll('_',' ')}</span><strong>{s.title}</strong><p>{s.updates.at(-1)?.text??s.summary}</p></div></Link>})}{!side.length&&<p className="muted-copy">Simulate the year and the Story Director will identify meaningful threads.</p>}</div>
    </div>

    <div className="world-dashboard-grid">
      <Section title="Recent iconic moments" right={<Link to="/stories" className="text-link">Archive</Link>}><div className="iconic-list">{recentMoments.map(m=><div className={`iconic-row importance-${m.importance}`} key={m.id}><span>Y{m.year}</span><div><strong>{m.title}</strong><p>{m.summary}</p></div><b>{'★'.repeat(m.importance)}</b></div>)}{!recentMoments.length&&<div className="empty">No event has met the iconic-moment threshold yet. Ordinary wins stay in the Chronicle; only rare, world-shaping moments appear here.</div>}</div></Section>
      <Section title="The world right now"><div className="at-glance-cards">{power&&<Link to={`/fighters/${power.id}`}><FighterAvatar fighter={power}/><span>Power #1</span><b>{fighterName(world,power)}</b><small>{power.currentPower} Power</small></Link>}{fame&&<Link to={`/fighters/${fame.id}`}><FighterAvatar fighter={fame}/><span>Fame #1</span><b>{fighterName(world,fame)}</b><small>{fame.fame} lifetime Fame</small></Link>}{topGuild&&<Link to={`/guilds/${topGuild.id}`}><GuildMark guild={topGuild}/><span>Prestige #1</span><b>{topGuild.name}</b><small>{topGuild.prestige} Prestige</small></Link>}</div></Section>
    </div>

    <div className="world-dashboard-grid three">
      <Section title="Major open contracts" right={<Link to="/contracts" className="text-link">All contracts</Link>}><div className="stack">{openContracts.slice(0,5).map(c=><Link className="list-row" to={`/contracts/${c.id}`} key={c.id}><div className="contract-stars">{'★'.repeat(c.difficulty)}</div><div className="row-main"><strong>{c.title}</strong><span>{c.objectiveType} · open {world.year-c.openedYear+1} years</span></div><b>{c.threatPower}</b></Link>)}</div></Section>
      <Section title="Guild standings"><div className="compact-ranking">{Object.values(world.guilds).sort((a,b)=>a.prestigeRank-b.prestigeRank).map(g=><Link to={`/guilds/${g.id}`} key={g.id}><span>#{g.prestigeRank}</span><b>{g.name}</b><small>{g.prestige} PRESTIGE · PWR #{g.powerRank}</small></Link>)}</div></Section>
      <Section title="Kingdom status"><div className="compact-ranking">{Object.values(world.kingdoms).sort((a,b)=>b.disputedProvinceIds.length-a.disputedProvinceIds.length).map(k=><Link to={`/kingdoms/${k.id}`} key={k.id}><KingdomFlag kingdom={k} size="sm"/><b>{k.shortName}</b><small>{k.realmTitle.replace('_',' ')} · {k.disputedProvinceIds.length} disputed</small></Link>)}</div></Section>
    </div>

    <Section title="Latest chronicle"><div className="event-feed magazine-feed">{world.events.slice(0,8).map(e=><div className={`event importance-${e.importance}`} key={e.id}><div className="event-icon">{e.type==='war'?<Swords/>:e.type==='contract'?<Flame/>:e.type==='tournament'?<Trophy/>:<Sparkles/>}</div><div><strong>{e.title}</strong><p>{e.description}</p><small>Year {e.year} · {e.phase}</small></div></div>)}</div></Section>
  </>;
}
