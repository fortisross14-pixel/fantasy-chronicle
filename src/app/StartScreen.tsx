import { useState } from 'react';
import { BookOpen, Play, Trash2 } from 'lucide-react';
import { useGame } from '../store/GameContext';

export function StartScreen(){
  const {saves,newGame,load,removeSave,loading}=useGame();const [seed,setSeed]=useState('');
  if(loading)return <div className="splash"><div className="logo-orb">FC</div><h1>Fantasy Chronicle</h1><p>Opening the annals…</p></div>;
  return <main className="start-screen">
    <div className="start-hero"><div className="logo-orb big">FC</div><div><span className="eyebrow">Persistent fantasy world simulation</span><h1>Fantasy Chronicle</h1><p>Eight kingdoms. 192 houses. 32 schools. Eight guilds. Let history create the legends.</p></div></div>
    <div className="seed-box"><label>Optional world seed</label><input value={seed} onChange={e=>setSeed(e.target.value.replace(/\D/g,''))} placeholder="Leave blank for a random world" /></div>
    <div className="save-grid">{([1,2,3] as const).map(slot=>{const save=saves.find(s=>s.slot===slot);return <div className="save-card" key={slot}><div className="save-slot">SAVE {slot}</div>{save?<><h3>{save.name}</h3><p>Year {save.year} · Seed {save.seed}</p><small>{new Date(save.updatedAt).toLocaleString()}</small><div className="save-actions"><button className="primary" onClick={()=>load(slot)}><Play size={16}/>Continue</button><button className="icon-button danger" onClick={()=>removeSave(slot)} title="Delete save"><Trash2 size={17}/></button></div></>:<><BookOpen size={30}/><h3>Empty Chronicle</h3><p>Begin a new recorded age.</p><button className="primary" onClick={()=>newGame(slot,seed?Number(seed):undefined)}><Play size={16}/>Create World</button></>}</div>})}</div>
  </main>;
}
