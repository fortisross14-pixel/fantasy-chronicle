import type { Fighter, WorldState } from '../data/types';
export const fighterName=(state:WorldState,fighter?:Fighter)=>fighter?`${fighter.firstName} ${state.families[fighter.familyId]?.name??''}`.trim():'—';
export const activeFighters=(state:WorldState)=>Object.values(state.fighters).filter(f=>f.status==='guild'||f.status==='wanderer');
export const topPower=(state:WorldState,n=10)=>activeFighters(state).sort((a,b)=>(a.powerRank??999)-(b.powerRank??999)).slice(0,n);
export const topFame=(state:WorldState,n=10)=>activeFighters(state).sort((a,b)=>(a.fameRank??999)-(b.fameRank??999)).slice(0,n);
export const familyDisplayType=(type:string)=>type.charAt(0).toUpperCase()+type.slice(1);
export const rarityLabel=(rarity:string)=>rarity.charAt(0).toUpperCase()+rarity.slice(1);

export function fighterLegacyScore(state:WorldState,f:Fighter){
  const worldTitles=f.achievements.filter(a=>a.category==='tournament'&&a.magnitude>=5).length;
  const majorContracts=f.achievements.filter(a=>a.category==='contract'&&a.magnitude>=5).length;
  const warHonors=f.achievements.filter(a=>a.category==='war').length;
  return Math.round(f.fame+worldTitles*55+majorContracts*24+warHonors*14+(f.artifactIds?.length??0)*18+Math.max(0,f.careerWins-25)*.8);
}

export interface RivalrySummary { fighterId:string; meetings:number; wins:number; losses:number; finals:number; lastYear:number; score:number; }
export function fighterRivalries(state:WorldState,fighterId:string):RivalrySummary[]{
  const map=new Map<string,RivalrySummary>();
  for(const t of Object.values(state.tournaments)){
    const maxRound=Math.max(0,...t.matches.map(m=>m.round));
    for(const m of t.matches){
      if(m.fighterAId!==fighterId&&m.fighterBId!==fighterId)continue;
      const opp=m.fighterAId===fighterId?m.fighterBId:m.fighterAId;if(!state.fighters[opp])continue;
      const row=map.get(opp)??{fighterId:opp,meetings:0,wins:0,losses:0,finals:0,lastYear:t.year,score:0};
      row.meetings++; if(m.winnerId===fighterId)row.wins++;else row.losses++; if(m.round===maxRound)row.finals++; row.lastYear=Math.max(row.lastYear,t.year);
      row.score=row.meetings*4+row.finals*7+Math.abs(row.wins-row.losses)*-1+(t.type==='grand_convergence'?5:0);
      map.set(opp,row);
    }
  }
  return [...map.values()].filter(r=>r.meetings>=2||r.finals>=1).sort((a,b)=>b.score-a.score||b.meetings-a.meetings).slice(0,8);
}
