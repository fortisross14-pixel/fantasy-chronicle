import type { Fighter, Rarity } from './types';

const kingdoms = ['shenrai','valeria','qasira','skeldmark','eryndor','pyrrhos','asterra','orundar'] as const;
const eliteCounts:Record<string,number>={shenrai:10,valeria:9,qasira:9,skeldmark:9,eryndor:9,pyrrhos:9,asterra:9,orundar:9};
const commonCounts:Record<string,number>=Object.fromEntries(kingdoms.map(k=>[k,6]));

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

export function ensurePortrait(fighter: Fighter){
  fighter.portraitKey = portraitFor(fighter.kingdomId, fighter.rarity, fighter.portraitSeed);
  return fighter.portraitKey;
}
