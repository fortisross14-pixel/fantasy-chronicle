import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Crown, Shield, Trophy } from 'lucide-react';
import { useGame } from '../store/GameContext';
import { fighterName } from '../engine/selectors';
import { assetUrl, ContractTurnSimulator, FighterAvatar, GuildMark, PageHeader, Pill, Section, Stat } from '../components/UI';
import type { GrandContractStage, WorldState } from '../data/types';

function StageSimulation({world,stage}:{world:WorldState;stage:GrandContractStage}){
  const [selected,setSelected]=useState(stage.leaderGuildId??stage.guildIds[0]);const run=selected?stage.runs?.[selected]:undefined;
  return <div className="grand-stage-sim"><div className="stage-guild-tabs">{[...stage.guildIds].sort((a,b)=>stage.scores[b]-stage.scores[a]).map(gid=><button key={gid} className={selected===gid?'active':''} onClick={()=>setSelected(gid)}><GuildMark guild={world.guilds[gid]}/><span>{world.guilds[gid].name}</span><b>{stage.scores[gid]}</b></button>)}</div>{run&&selected&&<ContractTurnSimulator world={world} turns={run.turns} title={`${world.guilds[selected].name} · ${run.objectiveType}`}/>}</div>;
}

export function GrandContractScreen(){
  const {id}=useParams();const {world}=useGame();if(!world)return null;const c=world.grandContracts[id??''];if(!c)return <p>Grand Contract not found.</p>;
  const winner=c.winnerGuildId?world.guilds[c.winnerGuildId]:undefined;const runner=c.runnerUpGuildId?world.guilds[c.runnerUpGuildId]:undefined;const third=c.thirdGuildId?world.guilds[c.thirdGuildId]:undefined;
  const best=(gid?:string)=>gid?world.guilds[gid].fighterIds.map(fid=>world.fighters[fid]).filter(Boolean).filter(f=>f.status!=='dead').sort((a,b)=>b.currentPower-a.currentPower||b.fame-a.fame)[0]:undefined;
  return <>
    <PageHeader eyebrow={`Year ${c.year} · Guild Season Finale`} title={c.name} subtitle={c.subtitle}/>
    <div className="grand-contract-hero">{c.visualKey&&<img src={assetUrl(c.visualKey)} alt=""/>}<div className="grand-contract-copy"><span className="eyebrow">Annual Grand Contract</span><h2>{c.description}</h2><p>Three guilds qualify. Every stage is now resolved as an objective turn by turn: progress, HP, healing and completion speed all matter.</p></div></div>
    <div className="grand-podium">{winner&&<Link to={`/guilds/${winner.id}`} className="podium-card winner"><Crown/><GuildMark guild={winner}/><span>WINNER</span><h2>{winner.name}</h2>{best(winner.id)&&<div className="podium-hero"><FighterAvatar fighter={best(winner.id)!} size="sm"/><b>{fighterName(world,best(winner.id)!)}</b></div>}</Link>}{runner&&<Link to={`/guilds/${runner.id}`} className="podium-card runner"><Trophy/><GuildMark guild={runner}/><span>2ND</span><h3>{runner.name}</h3></Link>}{third&&<Link to={`/guilds/${third.id}`} className="podium-card third"><Shield/><GuildMark guild={third}/><span>3RD · ELIMINATED</span><h3>{third.name}</h3></Link>}</div>
    <div className="stats-grid"><Stat label="Qualified guilds" value="3"/><Stat label="Stages" value={c.stages.length}/><Stat label="Winner prestige" value={winner?.prestige??'—'} sub={winner?`World #${winner.prestigeRank}`:undefined}/><Stat label="Format" value={c.formatKey.replaceAll('-',' ')}/></div>
    <Section title="Grand Contract simulation"><div className="grand-stage-stack">{c.stages.map(stage=><article className="grand-stage" key={stage.index}><div className="grand-stage-head"><div className="stage-number">{stage.index}</div><div><span className="eyebrow">Stage {stage.index}</span><h3>{stage.name}</h3><p>{stage.description}</p></div>{stage.eliminatedGuildId&&<Pill tone="danger">{world.guilds[stage.eliminatedGuildId].name} eliminated</Pill>}</div><div className="stage-scores">{[...stage.guildIds].sort((a,b)=>stage.scores[b]-stage.scores[a]).map((gid,i)=><Link to={`/guilds/${gid}`} key={gid} className={gid===stage.leaderGuildId?'leader':''}><span>#{i+1}</span><GuildMark guild={world.guilds[gid]}/><b>{world.guilds[gid].name}</b><strong>{stage.scores[gid]}</strong></Link>)}</div><StageSimulation world={world} stage={stage}/></article>)}</div></Section>
    <Section title="Qualified guilds"><div className="guild-grid">{c.qualifiedGuildIds.map((gid,i)=>{const g=world.guilds[gid],h=g.seasonHistory.find(x=>x.year===c.year),f=best(gid);return <Link className="guild-card" to={`/guilds/${gid}`} key={gid} style={{'--guild':g.color,'--accent':g.accent} as React.CSSProperties}><div className="guild-head"><GuildMark guild={g}/><Pill>{i===0?'#1 seed':i===1?'#2 seed':'#3 seed'}</Pill></div><h3>{g.name}</h3><p>Year score {h?.seasonScore??'—'} · Prestige {g.prestige}</p>{f&&<div className="mini-roster"><div><FighterAvatar fighter={f} size="sm"/><span>Best fighter <b>{fighterName(world,f)}</b></span></div></div>}</Link>})}</div></Section>
  </>;
}
