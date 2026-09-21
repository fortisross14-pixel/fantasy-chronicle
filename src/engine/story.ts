import type { Fighter, FighterRelationship, IconicMoment, Storyline, StorylineType, WorldState } from '../data/types';
import { fighterName, fighterRivalries } from './selectors';

function active(f:Fighter){return f.status==='guild'||f.status==='wanderer';}
function addStory(state:WorldState,type:StorylineType,title:string,summary:string,entityIds:string[],priority:number){
  const id=`story-${state.year}-${type}-${entityIds[0]??state.storylines.length}`;
  if(state.storylines.some(s=>s.id===id))return;
  state.storylines.push({id,year:state.year,type,title,summary,entityIds,priority,status:'active',updates:[]});
}
function addMoment(state:WorldState,m:Omit<IconicMoment,'id'> & {id?:string}){
  const id=m.id??`moment-${m.year}-${m.category}-${m.entityIds.join('-')}-${m.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,24)}`;
  if(state.iconicMoments.some(x=>x.id===id))return;
  state.iconicMoments.unshift({...m,id});
  if(state.iconicMoments.length>240)state.iconicMoments.length=240;
}

export function initializeStorylines(state:WorldState){
  state.storylines ??=[]; state.iconicMoments ??=[];
  const fighters=Object.values(state.fighters).filter(active);
  const farewell=fighters.filter(f=>f.farewellSeason===state.year).sort((a,b)=>b.fame-a.fame)[0];
  if(farewell)addStory(state,'farewell','The Last Campaign',`${fighterName(state,farewell)} has announced a final season. Every major event may be the last.`,[farewell.id],98);
  const prodigy=Object.values(state.fighters).filter(f=>f.status==='student'&&f.age<=20&&(f.rarity==='legend'||f.rarity==='generational'||f.currentPower>=79)).sort((a,b)=>b.currentPower-a.currentPower)[0];
  if(prodigy)addStory(state,'rising_star','The Prodigy',`${fighterName(state,prodigy)}, age ${prodigy.age}, is already ${prodigy.currentPower} Power at ${state.schools[prodigy.schoolId].name}.`,[prodigy.id,prodigy.schoolId],92);
  const relicGuild=Object.values(state.guilds).map(g=>({g,n:(g.relicIds??[]).filter(id=>state.guildRelics[id]?.tier==='major').length})).filter(x=>x.n>=2).sort((a,b)=>b.n-a.n)[0];
  if(relicGuild)addStory(state,'relic_hunt','One Relic Away',`${relicGuild.g.name} controls ${relicGuild.n} of the 3 Major Relics. One more would create the Soul Guild.`,[relicGuild.g.id,...relicGuild.g.relicIds],96);
  const oldContract=Object.values(state.contracts).filter(c=>c.status==='open'&&state.year-c.openedYear+1>=6).sort((a,b)=>(state.year-a.openedYear)-(state.year-b.openedYear)||b.difficulty-a.difficulty)[0];
  if(oldContract)addStory(state,'impossible_contract','The Unfinished Contract',`${oldContract.title} has resisted the guilds for ${state.year-oldContract.openedYear+1} years.`,[oldContract.id],88);
  const crisis=Object.values(state.kingdoms).sort((a,b)=>a.stability-b.stability)[0];
  if(crisis&&crisis.stability<62)addStory(state,'crown_crisis','A Crown Under Pressure',`${crisis.kingName} rules ${crisis.shortName} with only ${crisis.stability} Stability. Noble houses are watching.`,[crisis.id,crisis.rulerFamilyId],84);
  const rivalCandidate=fighters.map(f=>({f,r:fighterRivalries(state,f.id)[0]})).filter(x=>x.r&&x.r.meetings>=3).sort((a,b)=>(b.r?.score??0)-(a.r?.score??0))[0];
  if(rivalCandidate?.r){const opp=state.fighters[rivalCandidate.r.fighterId];addStory(state,'rivalry','The Rivalry Continues',`${fighterName(state,rivalCandidate.f)} and ${fighterName(state,opp)} have met ${rivalCandidate.r.meetings} times. The balance is ${rivalCandidate.r.wins}-${rivalCandidate.r.losses}.`,[rivalCandidate.f.id,opp.id],90);}
  const crisisGuild=Object.values(state.guilds).sort((a,b)=>a.prestige-b.prestige||b.powerRank-a.powerRank)[0];
  if(crisisGuild&&crisisGuild.prestige<42)addStory(state,'guild_crisis','A Guild in Crisis',`${crisisGuild.name} begins the year at only ${crisisGuild.prestige} Prestige. Its doctrine is under pressure to produce results.`,[crisisGuild.id],70);
  const risingHouse=Object.values(state.families).filter(f=>f.type!=='ruling'&&f.reputation>=82&&f.capacity>=80).sort((a,b)=>(b.reputation+b.capacity)-(a.reputation+a.capacity))[0];
  if(risingHouse)addStory(state,'dynasty_rise','A House on the Rise',`House ${risingHouse.name} now combines ${risingHouse.reputation} Reputation with ${risingHouse.capacity} Capacity.`,[risingHouse.id,risingHouse.kingdomId],72);
  state.storylines=state.storylines.sort((a,b)=>b.priority-a.priority).slice(0,24);
}

function storylineText(state:WorldState,s:Storyline){
  const first=state.fighters[s.entityIds[0]];
  switch(s.type){
    case 'farewell': if(first)return `${fighterName(state,first)}: ${first.careerWins}-${first.careerLosses}, ${first.fame} Fame. ${first.status==='retired'?'The career is over.':'The farewell season continues.'}`; break;
    case 'rising_star': if(first)return `${fighterName(state,first)} is now ${first.currentPower} Power with ${first.fame} Fame.`; break;
    case 'relic_hunt': {const g=state.guilds[s.entityIds[0]];if(g){const n=g.relicIds.filter(id=>state.guildRelics[id]?.tier==='major').length;return `${g.name} currently holds ${n}/3 Major Relics${g.soulGuild?' and has become the Soul Guild.':'.'}`;}} break;
    case 'impossible_contract': {const c=state.contracts[s.entityIds[0]];if(c)return c.status==='completed'?`${c.title} has finally been completed after ${c.completedYear!-c.openedYear+1} years.`:`${c.title} remains open after ${c.attemptHistory.length} recorded attempts.`;} break;
    case 'crown_crisis': {const k=state.kingdoms[s.entityIds[0]];if(k)return `${k.kingName} now holds ${k.stability} Stability in ${k.shortName}.`; } break;
    case 'rivalry': if(first){const opp=state.fighters[s.entityIds[1]];const r=fighterRivalries(state,first.id).find(x=>x.fighterId===opp?.id);if(opp&&r)return `${fighterName(state,first)} vs ${fighterName(state,opp)}: ${r.wins}-${r.losses} through ${r.meetings} meetings.`;} break;
    case 'guild_crisis': {const g=state.guilds[s.entityIds[0]];if(g)return `${g.name}: ${g.prestige} Prestige, Power Rank #${g.powerRank}.`; } break;
    case 'dynasty_rise': {const f=state.families[s.entityIds[0]];if(f)return `House ${f.name} is now ${f.type}, ${f.reputation} Reputation / ${f.capacity} Capacity.`;} break;
  }
  return s.summary;
}

export function updateStorylines(state:WorldState){
  initializeStorylines(state);
  for(const s of state.storylines.filter(x=>x.year===state.year&&x.status==='active')){
    if(s.updates.some(u=>u.phase===state.phase))continue;
    const text=storylineText(state,s);
    const resolved=(s.type==='farewell'&&state.fighters[s.entityIds[0]]?.status==='retired')||(s.type==='impossible_contract'&&state.contracts[s.entityIds[0]]?.status==='completed')||(s.type==='relic_hunt'&&state.guilds[s.entityIds[0]]?.soulGuild);
    s.updates.push({phase:state.phase,headline:resolved?'Story resolved':state.phase.replace('_',' '),text,importance:resolved?5:2});
    if(resolved)s.status='resolved';
  }
}

export function rebuildFighterRelationships(state:WorldState){
  const score:Record<string,Record<string,{score:number;since:number;event:string}>>={};
  const add=(a:string,b:string,delta:number,year:number,event:string)=>{if(a===b||!state.fighters[a]||!state.fighters[b])return;score[a]??={};score[a][b]??={score:0,since:year,event};score[a][b].score+=delta;score[a][b].since=Math.min(score[a][b].since,year);score[a][b].event=event;};
  for(const g of Object.values(state.guilds)){const ids=g.fighterIds.filter(id=>state.fighters[id]);for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){add(ids[i],ids[j],8,state.year,`Guildmates in ${g.name}`);add(ids[j],ids[i],8,state.year,`Guildmates in ${g.name}`);}}
  for(const fam of Object.values(state.families)){const ids=fam.fighterIds.filter(id=>state.fighters[id]&&state.fighters[id].status!=='dead').slice(-12);for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){add(ids[i],ids[j],10,state.year,`House ${fam.name}`);add(ids[j],ids[i],10,state.year,`House ${fam.name}`);}}
  for(const t of Object.values(state.tournaments))for(const m of t.matches){const max=Math.max(0,...t.matches.map(x=>x.round));const d=m.round===max?-12:-5;add(m.fighterAId,m.fighterBId,d,t.year,`${t.name} meeting`);add(m.fighterBId,m.fighterAId,d,t.year,`${t.name} meeting`);}
  for(const c of Object.values(state.contracts))for(const a of c.attemptHistory){for(let i=0;i<a.fighterIds.length;i++)for(let j=i+1;j<a.fighterIds.length;j++){const d=a.success?4:2;add(a.fighterIds[i],a.fighterIds[j],d,a.year,`${c.title} expedition`);add(a.fighterIds[j],a.fighterIds[i],d,a.year,`${c.title} expedition`);}}
  for(const f of Object.values(state.fighters)){
    const rel:Record<string,FighterRelationship>={};for(const [id,x] of Object.entries(score[f.id]??{})){const v=Math.max(-100,Math.min(100,x.score));const kind:FighterRelationship['kind']=v<=-35?'enemy':v<=-12?'rival':v>=40?'friend':v>=15?'ally':'respect';rel[id]={fighterId:id,score:v,kind,sinceYear:x.since,lastEvent:x.event};}f.relationshipScores=rel;
  }
}

export function captureIconicMoments(state:WorldState){
  state.iconicMoments??=[];
  const seriesSame=(a:any,b:any)=>a.type===b.type&&(a.type!=='kingdom'||a.kingdomId===b.kingdomId);
  for(const t of Object.values(state.tournaments).filter(t=>t.year===state.year&&t.matches.length)){
    const maxRound=Math.max(0,...t.matches.map(m=>m.round));
    for(const m of t.matches){
      const a=state.fighters[m.fighterAId],b=state.fighters[m.fighterBId],winner=state.fighters[m.winnerId];
      if(!a||!b||!winner)continue; const loser=winner.id===a.id?b:a;
      const deep=m.round>=Math.max(1,maxRound-1);
      const priorTitles=Object.values(state.tournaments).filter(x=>x.year<state.year&&x.completed&&x.championId===winner.id).length;
      if(deep&&winner.age<=23&&(loser.rarity==='legend'||loser.rarity==='generational')&&priorTitles===0&&m.round===maxRound){
        addMoment(state,{id:`moment-breakthrough-${t.id}-${winner.id}`,year:state.year,phase:state.phase,category:'tournament',title:`${fighterName(state,winner)} arrives on the world stage`,summary:`At age ${winner.age}, ${fighterName(state,winner)} wins a first major title by defeating ${fighterName(state,loser)}, a ${loser.rarity}.`,entityIds:[winner.id,loser.id,t.id],importance:5});
      }
      if(deep&&m.upset&&winner.currentPower+8<=loser.currentPower&&(loser.rarity==='legend'||loser.rarity==='generational'||m.round===maxRound)){
        addMoment(state,{id:`moment-upset-${t.id}-${m.id}`,year:state.year,phase:state.phase,category:'tournament',title:`${fighterName(state,winner)} shocks ${fighterName(state,loser)}`,summary:`A ${winner.currentPower}-Power underdog eliminates a ${loser.currentPower}-Power ${loser.rarity} in the ${m.round===maxRound?'final':'late rounds'} of ${t.name}.`,entityIds:[winner.id,loser.id,t.id],importance:m.round===maxRound?5:4});
      }
      if(m.round===maxRound&&(winner.farewellSeason===state.year||loser.farewellSeason===state.year)){
        const farewell=winner.farewellSeason===state.year?winner:loser; const won=winner.id===farewell.id;
        if(farewell.rarity==='legend'||farewell.rarity==='generational'||farewell.fame>=300)addMoment(state,{id:`moment-farewell-${t.id}-${farewell.id}`,year:state.year,phase:state.phase,category:'fighter',title:won?`${fighterName(state,farewell)} wins in the final campaign`:`${fighterName(state,farewell)} falls in a final farewell`,summary:won?`${fighterName(state,farewell)} claims ${t.name} during a farewell season.`:`${fighterName(state,farewell)} reaches the ${t.name} final but leaves without the title in a farewell season.`,entityIds:[farewell.id,t.id],importance:5});
      }
      const previous=Object.values(state.tournaments).filter(x=>x.year<state.year&&x.completed&&seriesSame(x,t)).sort((x,y)=>y.year-x.year);
      if(loser.id&&previous.length>=3&&previous[0].year===state.year-1&&previous[1].year===state.year-2&&previous[2].year===state.year-3&&previous.slice(0,3).every(x=>x.championId===loser.id)){
        addMoment(state,{id:`moment-streak-end-${t.id}-${loser.id}`,year:state.year,phase:state.phase,category:'tournament',title:`${fighterName(state,loser)}'s reign ends`,summary:`After winning ${t.name} three years in a row, ${fighterName(state,loser)} is finally defeated by ${fighterName(state,winner)}.`,entityIds:[loser.id,winner.id,t.id],importance:5});
      }
    }
    if(t.championId){
      const editions=Object.values(state.tournaments).filter(x=>seriesSame(x,t)&&x.championId===t.championId&&x.year<=t.year).sort((a,b)=>b.year-a.year);
      if(editions.length>=3&&editions[0].year===t.year&&editions[1].year===t.year-1&&editions[2].year===t.year-2&&(editions.length===3||editions[3].year!==t.year-3)){const f=state.fighters[t.championId];addMoment(state,{id:`moment-threepeat-${t.type}-${t.kingdomId??'world'}-${t.year}`,year:state.year,phase:state.phase,category:'tournament',title:`${fighterName(state,f)} wins three in a row`,summary:`A three-year dynasty is established in ${t.name}.`,entityIds:[f.id,t.id],importance:5});}
    }
  }
  for(const c of Object.values(state.contracts).filter(c=>c.completedYear===state.year&&c.completedByGuildId)){
    const years=(c.completedYear??state.year)-c.openedYear+1, failedBefore=Math.max(0,c.attemptHistory.filter(a=>!a.success).length);
    if(c.difficulty>=7||years>=8||(c.difficulty>=6&&failedBefore>=3))addMoment(state,{id:`moment-contract-${c.id}`,year:state.year,phase:state.phase,category:'contract',title:`${c.title} finally falls`,summary:`${state.guilds[c.completedByGuildId!].name} completes a ${c.difficulty}★ contract after ${years} year${years===1?'':'s'} and ${failedBefore} failed expedition${failedBefore===1?'':'s'}.`,entityIds:[c.id,c.completedByGuildId!],importance:5});
  }
  for(const challenge of Object.values(state.relicChallenges).filter(c=>c.year===state.year)){
    const relic=state.guildRelics[challenge.relicId],winner=state.guilds[challenge.winnerGuildId];
    if(relic?.tier==='major'&&winner?.soulGuild&&challenge.winnerGuildId===challenge.challengerGuildId)addMoment(state,{id:`moment-soul-${state.year}-${winner.id}`,year:state.year,phase:'relic_challenge',category:'relic',title:`${winner.name} becomes the Soul Guild`,summary:`Victory for ${relic.name} unites all three Major Relics under one banner.`,entityIds:[winner.id,relic.id,challenge.id],importance:5});
  }
  for(const k of Object.values(state.kingdoms)){
    const reign=k.rulerHistory.at(-1);if(reign?.startYear===state.year&&reign.accession==='civil_war')addMoment(state,{id:`moment-crown-${state.year}-${k.id}`,year:state.year,phase:state.phase,category:'kingdom',title:`House ${state.families[k.rulerFamilyId].name} takes the crown`,summary:`A civil war ends the previous dynasty in ${k.name}.`,entityIds:[k.id,k.rulerFamilyId],importance:5});
    const title=k.titleHistory?.at(-1);if(title?.year===state.year&&title.title==='empire')addMoment(state,{id:`moment-empire-${state.year}-${k.id}`,year:state.year,phase:state.phase,category:'kingdom',title:`${k.shortName} becomes an Empire`,summary:`Control of ${title.disputedCount} disputed provinces elevates ${k.name} to imperial status.`,entityIds:[k.id],importance:5});
  }
  // Iconic means iconic: preserve at most four moments per year, favoring the rarest/highest-impact events.
  const current=state.iconicMoments.filter(m=>m.year===state.year).sort((a,b)=>b.importance-a.importance||(['war','kingdom','relic','contract','tournament','fighter'].indexOf(a.category)-['war','kingdom','relic','contract','tournament','fighter'].indexOf(b.category))).slice(0,4);
  state.iconicMoments=[...current,...state.iconicMoments.filter(m=>m.year!==state.year)].slice(0,240);
}

export function awardEpithets(state:WorldState){
  for(const f of Object.values(state.fighters)){
    if(f.epithet)continue;
    const ach=f.achievements.map(a=>a.title.toLowerCase());
    if(ach.some(x=>x.includes('dragon')||x.includes('wyrm')))f.epithet='Dragonslayer';
    else if(state.iconicMoments.some(m=>m.entityIds[0]===f.id&&m.title.includes('survives at')))f.epithet='the Deathless';
    else if(f.achievements.some(a=>a.category==='tournament'&&a.magnitude>=5)&&f.fame>=250)f.epithet='the Crowned';
    else if(f.careerWins>=90)f.epithet='the Unbroken';
    else if(f.fame>=500)f.epithet='the Renowned';
  }
}

export function refreshNarrativeLayer(state:WorldState){
  updateStorylines(state);rebuildFighterRelationships(state);captureIconicMoments(state);awardEpithets(state);
}
