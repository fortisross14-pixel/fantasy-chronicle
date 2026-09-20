import { useEffect, useState } from 'react';
import type { PropsWithChildren, ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { CombatBeat, Family, Fighter, Guild, Kingdom, School, WorldState } from '../data/types';
import { fighterName, rarityLabel } from '../engine/selectors';


export function assetUrl(path?:string){
  if(!path)return '';
  if(/^(?:https?:|data:|blob:)/.test(path))return path;
  const base=import.meta.env.BASE_URL || '/';
  return `${base.replace(/\/$/,'')}/${path.replace(/^\//,'')}`;
}


export function BackButton({label='Back'}:{label?:string}) { const navigate=useNavigate(); return <button className="back-button" type="button" onClick={()=>navigate(-1)} aria-label="Go back">← <span>{label}</span></button>; }
export function KingdomFlag({ kingdom, size='md' }:{kingdom:Kingdom;size?:'sm'|'md'|'lg'}) { return <img className={`entity-emblem flag-${size}`} src={assetUrl(kingdom.flagKey||`/assets/flags/${kingdom.id}.svg`)} alt={`${kingdom.shortName} flag`}/>; }
export function FamilyCrest({ family, size='md' }:{family:Family;size?:'sm'|'md'|'lg'}) { return <img className={`entity-emblem crest-${size}`} src={assetUrl(family.crestKey||`/assets/families/${family.kingdomId}/${family.id}.svg`)} alt={`House ${family.name} crest`}/>; }
export function SchoolBadge({ school, size='md' }:{school:School;size?:'sm'|'md'|'lg'}) { return <img className={`entity-emblem school-${size}`} src={assetUrl(school.badgeKey||`/assets/schools/${school.id}.svg`)} alt={`${school.name} badge`}/>; }
export function PageHeader({ eyebrow, title, subtitle, actions }: { eyebrow?: string; title: string; subtitle?: string; actions?: ReactNode }) {
  return <header className="page-header"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{subtitle&&<p>{subtitle}</p>}</div>{actions&&<div className="header-actions">{actions}</div>}</header>;
}
export function Section({ title, right, children }: PropsWithChildren<{ title: string; right?: ReactNode }>) { return <section className="section"><div className="section-title"><h2>{title}</h2>{right}</div>{children}</section>; }
export function Stat({ label, value, sub }: { label:string; value:ReactNode; sub?:ReactNode }) { return <div className="stat"><span>{label}</span><strong>{value}</strong>{sub&&<small>{sub}</small>}</div>; }
export function Pill({ children, tone='default' }: PropsWithChildren<{ tone?:string }>) { return <span className={`pill pill-${tone}`}>{children}</span>; }
export function Progress({ value }: { value:number }) { return <div className="progress"><i style={{width:`${Math.max(0,Math.min(100,value))}%`}} /></div>; }

export function FighterAvatar({ fighter, size='md' }: { fighter:Fighter; size?:'sm'|'md'|'lg' }) {
  const src=assetUrl(fighter.portraitKey || '/assets/portraits/shenrai/common-01.png');
  return <div className={`avatar avatar-${size} avatar-portrait rarity-ring-${fighter.rarity}`}><img src={src} alt="" /></div>;
}
export function FighterRow({ state, fighter, rank }: { state:WorldState; fighter:Fighter; rank?:number }) {
  const family=state.families[fighter.familyId]; const guild=fighter.guildId?state.guilds[fighter.guildId]:undefined;
  return <Link className="list-row fighter-row" to={`/fighters/${fighter.id}`}>
    {rank!==undefined&&<div className="rank-number">{rank}</div>}<FighterAvatar fighter={fighter} size="sm" />
    <div className="row-main"><strong>{fighterName(state,fighter)}</strong><span>{family?.name} · {fighter.discipline} {fighter.element?`· ${fighter.element}`:''}</span></div>
    <div className="row-side"><b>{fighter.currentPower}</b><Pill tone={fighter.rarity}>{rarityLabel(fighter.rarity)}</Pill>{guild&&<small>{guild.name}</small>}</div>
  </Link>;
}

export function ProfileTabs({ tabs, active, onChange }: { tabs:Array<{id:string;label:string}>; active:string; onChange:(id:string)=>void }) {
  return <div className="profile-tabs" role="tablist">{tabs.map(tab=><button key={tab.id} className={active===tab.id?'active':''} onClick={()=>onChange(tab.id)} type="button">{tab.label}</button>)}</div>;
}
export function GuildMark({ guild }: { guild:Guild }) { return <div className="guild-mark" style={{background:`linear-gradient(145deg,${guild.color},${guild.accent})`}}>{guild.name.split(' ').map(w=>w[0]).join('').slice(0,2)}</div>; }
export function Empty({ children }: PropsWithChildren) { return <div className="empty">{children}</div>; }

export function CombatTimeline({ world, log }: { world:WorldState; log?:CombatBeat[] }) {
  if(!log?.length) return <div className="empty">No detailed combat log was recorded for this event.</div>;
  return <div className="combat-timeline">{log.map((beat,i)=>{const actor=beat.actorId?world.fighters[beat.actorId]:undefined;return <div className={`combat-beat tone-${beat.tone}`} key={`${beat.second}-${i}`}><time>{Math.floor(beat.second/60).toString().padStart(2,'0')}:{(beat.second%60).toString().padStart(2,'0')}</time><div>{actor&&<FighterAvatar fighter={actor} size="sm"/>}<p>{beat.text}</p></div></div>})}</div>;
}


export function CombatSimulator({ world, log, title='Simulation' }: { world:WorldState; log?:CombatBeat[]; title?:string }) {
  const [shown,setShown]=useState(0);const [playing,setPlaying]=useState(false);const [speed,setSpeed]=useState(1);
  useEffect(()=>{setShown(0);setPlaying(false)},[log]);
  useEffect(()=>{if(!playing||!log?.length||shown>=log.length)return;const timer=window.setTimeout(()=>setShown(v=>Math.min(log.length,v+1)),Math.max(180,850/speed));return()=>window.clearTimeout(timer)},[playing,shown,speed,log]);
  useEffect(()=>{if(log?.length&&shown>=log.length)setPlaying(false)},[shown,log]);
  if(!log?.length)return <div className="empty">No detailed combat log was recorded for this event.</div>;
  const visible=log.slice(0,shown);return <div className="combat-simulator"><div className="sim-controls"><div><span className="eyebrow">{title}</span><strong>{shown}/{log.length} events</strong></div><div className="sim-buttons"><button className="secondary" onClick={()=>{if(shown>=log.length)setShown(0);setPlaying(v=>!v)}}>{playing?'Pause':shown?'Continue':'Start simulation'}</button><button className="secondary" onClick={()=>{setPlaying(false);setShown(v=>Math.min(log.length,v+1))}}>Next</button><button className="secondary" onClick={()=>{setPlaying(false);setShown(0)}}>Reset</button><select value={speed} onChange={e=>setSpeed(Number(e.target.value))}><option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option></select></div></div>{shown===0?<div className="sim-ready">Press <b>Start simulation</b> to reveal the event beat by beat.</div>:<CombatTimeline world={world} log={visible}/>}</div>;
}
