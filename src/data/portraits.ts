import type { Fighter, Rarity } from './types';

const kingdoms = ['shenrai','valeria','qasira','skeldmark','eryndor','pyrrhos','asterra','orundar'] as const;
const eliteCounts:Record<string,number>=Object.fromEntries(kingdoms.map(k=>[k,k==='shenrai'?13:12]));
const commonCounts:Record<string,number>=Object.fromEntries(kingdoms.map(k=>[k,5]));

export const portraitPools: Record<string,{elite:string[];common:string[]}> = Object.fromEntries(
  kingdoms.map(k => [k, {
    elite: Array.from({length:eliteCounts[k]},(_,i) => `/assets/portraits/${k}/elite-${String(i+1).padStart(2,'0')}.png`),
    common: Array.from({length:commonCounts[k]},(_,i) => `/assets/portraits/${k}/common-${String(i+1).padStart(2,'0')}.png`),
  }])
);

const eliteRarities: Rarity[] = ['epic','legend','generational'];

export function portraitFor(kingdomId:string, rarity:Rarity, seed:number){
  const pool = portraitPools[kingdomId] ?? portraitPools.shenrai;
  const choices = eliteRarities.includes(rarity) ? pool.elite : pool.common;
  return choices[Math.abs(seed) % choices.length];
}

export function assignUniqueActiveElitePortraits(state:{fighters:Record<string,Fighter>}){
  const active=['student','guild','wanderer'];
  for(const kingdomId of kingdoms){const pool=portraitPools[kingdomId].elite;const elite=Object.values(state.fighters).filter(f=>f.kingdomId===kingdomId&&active.includes(f.status)&&eliteRarities.includes(f.rarity)).sort((a,b)=>a.id.localeCompare(b.id));elite.forEach((f,i)=>{f.portraitKey=pool[(Math.abs(f.portraitSeed)+i)%pool.length];});}
}

export function ensurePortrait(fighter: Fighter){
  fighter.portraitKey = portraitFor(fighter.kingdomId, fighter.rarity, fighter.portraitSeed);
  return fighter.portraitKey;
}
