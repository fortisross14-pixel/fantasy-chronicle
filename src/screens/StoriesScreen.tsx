import { Link } from 'react-router-dom';
import { Crown, Gem, Shield, Sparkles, Swords, Trophy } from 'lucide-react';
import { useGame } from '../store/GameContext';
import { fighterName } from '../engine/selectors';
import { FighterAvatar, PageHeader, Pill, Section } from '../components/UI';

function entityLink(world:any,id:string){
  if(world.fighters[id])return `/fighters/${id}`;
  if(world.guilds[id])return `/guilds/${id}`;
  if(world.families[id])return `/families/${id}`;
  if(world.kingdoms[id])return `/kingdoms/${id}`;
  if(world.contracts[id])return `/contracts/${id}`;
  if(world.tournaments[id])return `/tournaments/${id}`;
  if(world.guildRelics[id])return `/relics/${id}`;
  return undefined;
}
function storyIcon(type:string){if(type==='relic_hunt')return <Gem/>;if(type==='crown_crisis'||type==='dynasty_rise')return <Crown/>;if(type==='guild_crisis')return <Shield/>;if(type==='rivalry'||type==='revenge')return <Swords/>;if(type==='farewell'||type==='rising_star')return <Sparkles/>;return <Trophy/>;}

export function StoriesScreen(){
  const {world}=useGame();if(!world)return null;
  const current=world.storylines.filter(s=>s.year===world.year).sort((a,b)=>b.priority-a.priority);
  const moments=[...world.iconicMoments].sort((a,b)=>b.year-a.year||b.importance-a.importance);
  return <><PageHeader eyebrow="Story Director" title="Stories & Iconic Moments" subtitle="The simulation underneath is large. This screen remembers the threads and moments worth caring about."/>
    <Section title={`Stories to watch — Year ${world.year}`}><div className="story-director-grid">{current.map(s=>{
      const f=world.fighters[s.entityIds[0]];const latest=s.updates.at(-1);const link=s.entityIds.map(id=>entityLink(world,id)).find(Boolean);
      const body=<article className={`story-director-card priority-${Math.min(5,Math.ceil(s.priority/20))}`}><div className="story-icon">{f?<FighterAvatar fighter={f}/>:storyIcon(s.type)}</div><div><div className="story-card-top"><span className="eyebrow">{s.type.replaceAll('_',' ')}</span><Pill tone={s.status==='resolved'?'good':'legend'}>{s.status}</Pill></div><h2>{s.title}</h2><p>{latest?.text??s.summary}</p>{latest&&<small>{latest.phase.replace('_',' ')} · {latest.headline}</small>}</div></article>;
      return link?<Link to={link} key={s.id}>{body}</Link>:<div key={s.id}>{body}</div>;
    })}{!current.length&&<div className="empty">The Story Director will identify the most important threads when the year opens.</div>}</div></Section>
    <Section title="Iconic moments"><div className="iconic-grid">{moments.slice(0,80).map(m=>{const f=m.entityIds.map(id=>world.fighters[id]).find(Boolean);const link=m.entityIds.map(id=>entityLink(world,id)).find(Boolean);const body=<article className={`iconic-card importance-${m.importance}`}><div>{f?<FighterAvatar fighter={f} size="sm"/>:<Sparkles/>}</div><div><span className="eyebrow">Year {m.year} · {m.category}</span><h3>{m.title}</h3><p>{m.summary}</p></div><strong>{'★'.repeat(m.importance)}</strong></article>;return link?<Link to={link} key={m.id}>{body}</Link>:<div key={m.id}>{body}</div>})}{!moments.length&&<div className="empty">No iconic moments have been recorded yet.</div>}</div></Section>
  </>;
}
