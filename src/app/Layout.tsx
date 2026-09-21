import { BarChart3, BookOpen, Castle, ChevronDown, ChevronLeft, ClipboardList, Gem, Home, Menu, Shield, Sparkles, Swords, Trophy, UsersRound, Newspaper } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useMemo, useState } from 'react';
import { useGame } from '../store/GameContext';
import { fighterName } from '../engine/selectors';

const nav=[['/','World',Home],['/stories','Stories',Newspaper],['/guilds','Guilds',Shield],['/fighters','Fighters',Swords],['/families','Families',UsersRound],['/schools','Schools',BookOpen],['/contracts','Contracts',ClipboardList],['/relics','Relics',Gem],['/tournaments','Tournaments',Trophy],['/kingdoms','Kingdoms',Castle],['/wars','Wars',Swords],['/rankings','Rankings',BarChart3],['/history','History',Sparkles]] as const;
const phaseAction={opening:'Open Year',spring:'Spring Contracts',summer:'Kingdom Championships',junior:'World Juniors',autumn:'Autumn Campaign',relic_challenge:'Relic Challenges',convergence:'Grand Convergence',grand_contract:'Grand Contract',year_end:'Year-End / Off-season'} as const;

function entityLabel(world:NonNullable<ReturnType<typeof useGame>['world']>,segments:string[]){
  const [root,id]=segments;
  if(!id)return nav.find(([to])=>to===`/${root}`)?.[1]??root.replaceAll('-',' ');
  if(root==='fighters')return fighterName(world,world.fighters[id]);
  if(root==='kingdoms')return world.kingdoms[id]?.shortName??id;
  if(root==='families')return world.families[id]?`House ${world.families[id].name}`:id;
  if(root==='guilds')return world.guilds[id]?.name??id;
  if(root==='schools')return world.schools[id]?.name??id;
  if(root==='contracts')return world.contracts[id]?.title??id;
  if(root==='relics')return world.guildRelics[id]?.name??id;
  if(root==='year')return `Year ${id}`;
  if(root==='year-showcase')return `Year ${id} Showcase`;
  if(root==='tournaments')return world.tournaments[id]?.name??id;
  if(root==='wars')return world.wars[id]?.type==='civil'?'Civil War':world.wars[id]?.provinceName??'War';
  if(root==='grand-contracts')return world.grandContracts[id]?.name??'Grand Contract';
  if(root==='year-end')return `Year ${id} Review`;
  return id.replaceAll('-',' ');
}

export function Layout(){
  const {world,nextPhase,prepareSeason,prepareConvergence,yearEnd,exitToTitle}=useGame();const [open,setOpen]=useState(false);const location=useLocation();const navigate=useNavigate();
  const crumbs=useMemo(()=>{
    if(!world)return[];
    const seg=location.pathname.split('/').filter(Boolean);
    if(!seg.length)return[];
    const out:Array<{label:string;to?:string}>=[];
    const add=(label:string,to?:string)=>out.push({label,to});
    const root=seg[0];
    const rootNav=nav.find(([to])=>to===`/${root}`);
    if(rootNav)add(rootNav[1],`/${root}`);

    if(root==='year'&&seg[1]){
      add(`Year ${seg[1]}`,`/`);
      if(seg[2]==='phase'&&seg[3])add(phaseAction[seg[3] as keyof typeof phaseAction]??seg[3].replaceAll('_',' '));
      return out;
    }
    if(root==='year-showcase'&&seg[1]){add(`Year ${seg[1]} Showcase`);return out;}
    if(root==='year-end'&&seg[1]){add(`Year ${seg[1]} Review`);return out;}
    if(root==='showcase'){
      if(seg[1]==='tournament'&&seg[2]){const t=world.tournaments[seg[2]];add('Tournaments','/tournaments');if(t)add(t.name,`/tournaments/${t.id}`);add('Fight replay');}
      else if(seg[1]==='contract'&&seg[2]){const c=world.contracts[seg[2]];add('Contracts','/contracts');if(c)add(c.title,`/contracts/${c.id}`);add('Expedition replay');}
      else if(seg[1]==='convergence'&&seg[2]){const t=world.tournaments[seg[2]];add('Tournaments','/tournaments');if(t)add(t.name,`/tournaments/${t.id}`);add('Finale');}
      return out;
    }
    if(root==='relics'&&seg[1]==='challenges'&&seg[2]){add('Relic Challenge');return out;}
    if(root==='grand-contracts'&&seg[1]){const gc=world.grandContracts[seg[1]];add('Guilds','/guilds');add(gc?.name??'Grand Contract');return out;}
    if(root==='ceremonies'&&seg[1]==='draft'){add('Guilds','/guilds');add(`Year ${seg[2]??world.year} Guild Selection`);return out;}
    if(seg[1])add(entityLabel(world,[root,seg[1]]));
    return out;
  },[world,location.pathname]);
  if(!world)return null;
  const runPrimary=()=>{if(world.phase==='spring'||world.phase==='summer'||world.phase==='autumn'){prepareSeason(world.phase);navigate(`/year/${world.year}/phase/${world.phase}`);return;}if(world.phase==='convergence'){prepareConvergence();navigate(`/year/${world.year}/phase/convergence`);return;}nextPhase();};
  const primaryLabel=(world.phase==='spring'||world.phase==='summer'||world.phase==='autumn')?`Preview ${world.phase[0].toUpperCase()+world.phase.slice(1)}`:world.phase==='convergence'?'Open Grand Convergence':phaseAction[world.phase];
  return <div className="app-shell">
    <aside className={`sidebar ${open?'open':''}`}><Link to="/" className="brand" onClick={()=>setOpen(false)}><div className="logo-orb">FC</div><div><strong>Fantasy Chronicle</strong><span>Year {world.year}</span></div></Link><nav>{nav.map(([to,label,Icon])=><NavLink key={to} to={to} end={to==='/' } onClick={()=>setOpen(false)}><Icon size={18}/><span>{label}</span></NavLink>)}</nav><button className="title-link" onClick={exitToTitle}>Save slots / Exit</button></aside>
    <div className="main-column"><header className="topbar"><div className="topbar-left"><button className="mobile-menu" onClick={()=>setOpen(v=>!v)}><Menu/></button>{location.pathname!=='/'&&<button className="back-button compact" onClick={()=>navigate(-1)}><ChevronLeft size={17}/><span>Back</span></button>}<div className="breadcrumbs"><Link to="/">World</Link>{crumbs.map((c,i)=><span key={`${c.label}-${i}`}>› {c.to&&i<crumbs.length-1?<Link to={c.to}>{c.label}</Link>:<b>{c.label}</b>}</span>)}</div></div><div className="topbar-right"><div className="season-chip"><span>YEAR {world.year}</span><strong>{world.phase.toUpperCase().replace('_',' ')}</strong></div><div className="sim-actions"><button onClick={runPrimary} className="primary"><Sparkles size={16}/>{primaryLabel}</button><button onClick={yearEnd} className="secondary">Finish year<ChevronDown size={16}/></button></div></div></header><main className="content" key={location.pathname}><Outlet/></main></div>
    <nav className="mobile-nav">{nav.slice(0,4).map(([to,label,Icon])=><NavLink key={to} to={to} end={to==='/' }><Icon/><span>{label}</span></NavLink>)}<button onClick={()=>setOpen(true)}><Menu/><span>More</span></button></nav>
  </div>
}
