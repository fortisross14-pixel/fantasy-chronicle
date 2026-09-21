import { kingdomSeeds } from '../data/seedData';
import { monsterVisuals } from '../data/artifacts';
import type { CombatBeat, Contract, ContractObjectiveType, ContractSeason, DraftClassRecord, Family, Fighter, GrandContract, GrandContractStage, Guild, GuildSeasonRecord, Rarity, RealmTitle, RelicChallenge, SeasonPhase, SeasonPhasePlan, ConvergenceCampaign, ThreatKind, Tournament, TournamentMatch, War, WorldEvent, WorldState, YearEndRecord } from '../data/types';
import { recalcRankings } from './createWorld';
import { hashSeed, SeededRng } from './rng';
import { simulateContractRun, simulateDuel, simulateTeamBattle } from './combat';
import { portraitFor } from '../data/portraits';
import { chooseDevelopmentPath, developmentPathMeta, powerForDevelopmentAge, recordPowerHistory, retirementAgeFor, updateFighterPower } from './development';
import { generatePersonality } from '../data/personality';
import { refreshNarrativeLayer, initializeStorylines } from './story';

const phaseOrder: SeasonPhase[] = ['opening','spring','summer','junior','autumn','relic_challenge','convergence','grand_contract','year_end'];
const rarityRange: Record<Rarity,[number,number]> = { common:[55,69], uncommon:[70,77], rare:[78,84], epic:[85,89], legend:[90,95], generational:[96,100] };
const rarityWeight: Record<Rarity,number> = { common:0, uncommon:2, rare:6, epic:12, legend:20, generational:30 };

const contractTemplates = [
  ['Raiders of the Hollow Road','good','Protect travelers from a band that has seized the old royal road.'],
  ['The Glass Marsh Horror','neutral','A creature beneath the marsh has begun taking livestock and hunters.'],
  ['The Missing Heir','good','A noble heir vanished while traveling between two frontier towns.'],
  ['Steal the Sapphire Reliquary','evil','A wealthy patron wants a sacred reliquary removed without royal permission.'],
  ['Ashfang Wyvern','neutral','A young wyvern nests above a valuable mountain pass.'],
  ['Silence the Witness','evil','A witness threatens to expose a powerful criminal network.'],
  ['Defend Redwater Village','good','Local defenders cannot withstand the creatures gathering outside the walls.'],
  ['Vault of the First Magus','neutral','An arcane vault has opened for the first time in centuries.'],
  ['Break the Iron Caravan','evil','A heavily guarded tax caravan crosses an isolated valley.'],
  ['The Bone Orchard','neutral','Travelers disappear among trees that should have died decades ago.'],
] as const;

function clamp(v:number,min=0,max=100){ return Math.max(min,Math.min(max,Math.round(v))); }
function event(state:WorldState, payload:Omit<WorldEvent,'id'|'year'|'phase'> & { phase?:SeasonPhase }) {
  const e:WorldEvent = { id:`event-${state.year}-${state.events.length+1}`, year:state.year, phase:payload.phase ?? state.phase, importance:payload.importance, type:payload.type, title:payload.title, description:payload.description, entityIds:payload.entityIds, historical:payload.historical };
  state.events.unshift(e); state.lastEventId=e.id; if(state.events.length>600) state.events.length=600; return e;
}
function fullName(state:WorldState,f:Fighter){ return `${f.firstName} ${state.families[f.familyId]?.name ?? ''}`.trim(); }
function familyScore(state:WorldState,f:Family){
  const heroes=f.fighterIds.map(id=>state.fighters[id]).filter(Boolean).filter(x=>x.status!=='dead'&&x.status!=='inactive').sort((a,b)=>b.currentPower-a.currentPower).slice(0,4);
  const heroScore=Math.min(100,heroes.reduce((s,h)=>s+rarityWeight[h.rarity]+Math.max(0,h.currentPower-70)/2,0));
  return f.capacity*.35+f.reputation*.25+heroScore*.20+f.leaderSkill*.10+f.crownLoyalty*.10;
}
function elementModifier(a:Fighter,b:Fighter){
  if(!a.element||!b.element||a.element==='air'||b.element==='air') return 0;
  const beats:Record<string,string>={water:'fire',fire:'plant',plant:'water'};
  return beats[a.element]===b.element?4:beats[b.element]===a.element?-4:0;
}
function disciplineModifier(a:Fighter,b:Fighter){
  const beats:Record<string,string>={ sword:'wizard', wizard:'war', poison:'war', martial:'poison', ranger:'wizard', shadow:'ranger', war:'martial', mystic:'shadow' };
  return beats[a.discipline]===b.discipline?2:beats[b.discipline]===a.discipline?-2:0;
}
function duel(state:WorldState,a:Fighter,b:Fighter,rng:SeededRng):Fighter{
  const aEff=a.currentPower+elementModifier(a,b)+disciplineModifier(a,b)-a.fatigue*.04-a.injuries.reduce((s,i)=>s+i.powerPenalty,0)+rng.float(-2.5,2.5);
  const bEff=b.currentPower+elementModifier(b,a)+disciplineModifier(b,a)-b.fatigue*.04-b.injuries.reduce((s,i)=>s+i.powerPenalty,0)+rng.float(-2.5,2.5);
  const p=Math.max(.02,Math.min(.98,1/(1+Math.exp(-(aEff-bEff)/7))));
  const winner=rng.chance(p)?a:b; const loser=winner.id===a.id?b:a;
  winner.careerWins++; loser.careerLosses++; winner.fame+=rng.int(1,3); winner.fatigue=clamp(winner.fatigue+rng.int(3,8)); loser.fatigue=clamp(loser.fatigue+rng.int(4,10));
  return winner;
}
function runTournament(state:WorldState,name:string,type:Tournament['type'],participants:Fighter[],rng:SeededRng,kingdomId?:string):Tournament|undefined{
  if(participants.length<2) return undefined;
  let size=1; while(size*2<=participants.length) size*=2; size=Math.min(size,type==='kingdom'?16:32);
  let field=rng.shuffle(participants).sort((a,b)=> (b.currentPower+b.fame*.08)-(a.currentPower+a.fame*.08)).slice(0,size);
  // Shuffle top seeds across the bracket without making it fully random.
  field=field.map((f,i)=>({f,key:i%2===0?i/2:size-1-Math.floor(i/2)})).sort((a,b)=>a.key-b.key).map(x=>x.f);
  const seededField=[...field];
  const matches:TournamentMatch[]=[]; let round=1;
  while(field.length>1){
    const next:Fighter[]=[];
    for(let i=0;i<field.length;i+=2){
      const a=field[i],b=field[i+1]; const result=simulateDuel(state,a,b,rng); const winner=result.winner; const loser=result.loser;
      winner.careerWins++; loser.careerLosses++; winner.fame+=type==='grand_convergence'?rng.int(4,7):type==='junior_world'?rng.int(3,5):rng.int(2,4); if(field.length===2) loser.fame+=type==='grand_convergence'?15:type==='junior_world'?8:5; winner.fatigue=clamp(winner.fatigue+rng.int(3,8)); loser.fatigue=clamp(loser.fatigue+rng.int(4,10));
      const matchId=`${type}-${state.year}-${matches.length+1}`;
      matches.push({id:matchId,round,fighterAId:a.id,fighterBId:b.id,winnerId:winner.id,scoreText:`${winner.currentPower} power over ${loser.currentPower}`,combatLog:result.log,turns:result.turns,winProbabilityA:result.winProbabilityA,upset:result.upset});
      next.push(winner);
    }
    field=next;round++;
  }
  const champion=field[0]; champion.fame += type==='grand_convergence'?60:type==='junior_world'?25:18;
  champion.achievements.push({year:state.year,title:name,category:'tournament',magnitude:type==='grand_convergence'?5:type==='junior_world'?4:3});
  if(champion.guildId){ const g=state.guilds[champion.guildId]; g.fame+=type==='grand_convergence'?25:8; if(type==='grand_convergence')g.titles++; }
  const fam=state.families[champion.familyId]; fam.reputation=clamp(fam.reputation+(type==='grand_convergence'?6:type==='junior_world'?4:2));
  const school=state.schools[champion.schoolId]; if(type==='junior_world')school.juniorTitles++; if(type==='grand_convergence')school.worldChampionsProduced++;
  const t:Tournament={id:`tournament-${type}-${state.year}-${kingdomId??'world'}`,name,type,year:state.year,kingdomId,participantIds:seededField.map(f=>f.id),matches,championId:champion.id,completed:true};
  state.tournaments[t.id]=t;
  const finalMatch=matches[matches.length-1]; if(finalMatch) state.lastShowcase={kind:'tournament',primaryId:t.id,secondaryId:finalMatch.id};
  event(state,{importance:type==='grand_convergence'?5:type==='junior_world'?4:3,type:'tournament',title:`${fullName(state,champion)} wins ${name}`,description:`${fullName(state,champion)} claims the ${name}, adding a major victory to ${fam.name} family history.`,entityIds:[champion.id,champion.familyId,champion.guildId??''].filter(Boolean),historical:true});
  return t;
}

function inferThreatKind(title:string):ThreatKind{
  const t=title.toLowerCase();
  if(t.includes('wyvern')||t.includes('dragon')||t.includes('wyrm'))return 'dragon';
  if(t.includes('marsh')||t.includes('orchard')||t.includes('creature')||t.includes('beast'))return 'beast';
  if(t.includes('vault')||t.includes('magus')||t.includes('rift'))return 'arcane';
  if(t.includes('witness'))return 'assassin';
  if(t.includes('caravan')||t.includes('raider')||t.includes('road'))return 'bandit';
  if(t.includes('heir'))return 'assassin';
  return 'ruin';
}
function inferObjectiveType(title:string,alignment:'good'|'evil'|'neutral'):ContractObjectiveType{
  const t=title.toLowerCase();
  if(t.includes('steal')||t.includes('silence')||t.includes('caravan'))return 'heist';
  if(t.includes('missing')||t.includes('defend')||t.includes('protect'))return 'rescue';
  if(t.includes('vault')||t.includes('orchard')||t.includes('rift'))return 'exploration';
  return 'combat';
}
function generateContract(state:WorldState,rng:SeededRng,preferredAlignment?:'good'|'evil'|'neutral') : Contract {
  const pool=preferredAlignment?contractTemplates.filter(t=>t[1]==='neutral'||t[1]===preferredAlignment):contractTemplates;
  const [title,alignmentRequirement,description]=rng.pick(pool.length?pool:contractTemplates);
  const roll=rng.next(); const difficulty=(roll<.30?1:roll<.56?2:roll<.77?3:roll<.90?4:roll<.97?5:roll<.995?6:7) as 1|2|3|4|5|6|7;
  const id=`contract-${state.year}-${Object.keys(state.contracts).length+1}`;
  const threatKind=inferThreatKind(title); const visuals=monsterVisuals[threatKind];
  let artifactRewardId:string|undefined;
  if(difficulty>=5&&rng.chance(difficulty>=6?.7:.32)){
    const available=Object.values(state.artifacts).filter(a=>!a.holderId&&!a.contractId);
    if(available.length){const artifact=rng.pick(available);artifactRewardId=artifact.id;artifact.contractId=id;}
  }
  const contract:Contract={id,title:`${title} ${rng.int(2,999)}`,kingdomId:rng.pick(Object.keys(state.kingdoms)),alignmentRequirement,difficulty,threatPower:58+difficulty*7+rng.int(-2,5),rewardGold:1200*difficulty*difficulty+rng.int(300,2500),rewardFame:difficulty*8,openedYear:state.year,status:'open',attemptHistory:[],description,objectiveType:inferObjectiveType(title,alignmentRequirement),threatKind,visualKey:rng.pick(visuals),artifactRewardId};
  state.contracts[id]=contract; return contract;
}
function fighterArtifactBonus(state:WorldState,f:Fighter){return (f.artifactIds??[]).reduce((sum,id)=>sum+(state.artifacts[id]?.powerBonus??0),0);}
function partyPower(state:WorldState,party:Fighter[]){ const w=[1,.72,.52,.38,.26]; return party.reduce((s,f,i)=>s+(f.currentPower+fighterArtifactBonus(state,f))*w[i],0)/(party.reduce((s,_f,i)=>s+w[i],0)||1)+Math.min(8,party.length*1.2); }
function contractParty(state:WorldState,g:Guild,c:Contract){
  const roster=g.fighterIds.map(id=>state.fighters[id]).filter(Boolean).filter(f=>f.status==='guild'&&f.health>0).sort((a,b)=>(b.currentPower+b.stats.endurance*.08)-(a.currentPower+a.stats.endurance*.08));
  return roster.slice(0,Math.min(5,Math.max(1,Math.ceil(c.difficulty*.75))));
}
function attemptContractForGuild(state:WorldState,rng:SeededRng,c:Contract,g:Guild,phase:ContractSeason,plannedFighterIds?:string[]){
  if(c.status!=='open')return false;
  let party=(plannedFighterIds??[]).map(id=>state.fighters[id]).filter(Boolean).filter(f=>f.status==='guild'&&f.health>0);
  if(!party.length)party=contractParty(state,g,c); if(!party.length)return false;
  const knowledgeBonus=Math.min(12,(state.year-c.openedYear)*.35+c.attemptHistory.length*.8); const adjustedThreat=c.threatPower-knowledgeBonus;
  const run=simulateContractRun(state,party,c.objectiveType??'combat',c.title,Math.round(adjustedThreat),rng);
  const success=run.success; const casualties:string[]=[]; const injuries:string[]=[];
  if(success){
    c.status='completed'; c.completedYear=state.year;c.completedByGuildId=g.id; g.gold+=c.rewardGold;g.fame+=c.rewardFame;
    party.forEach(f=>{f.fame+=Math.max(2,Math.round(c.rewardFame*.5));f.achievements.push({year:state.year,title:c.title,category:'contract',magnitude:c.difficulty}); state.families[f.familyId].reputation=clamp(state.families[f.familyId].reputation+Math.max(1,c.difficulty-2));});
    if(c.artifactRewardId&&state.artifacts[c.artifactRewardId]){const artifact=state.artifacts[c.artifactRewardId];const bearer=[...party].sort((a,b)=>b.currentPower-a.currentPower)[0];artifact.holderId=bearer.id;artifact.foundYear=state.year;bearer.artifactIds??=[];bearer.artifactIds.push(artifact.id);bearer.fame+=15;bearer.achievements.push({year:state.year,title:`Recovered ${artifact.name}`,category:'contract',magnitude:4});event(state,{importance:5,type:'contract',title:`${artifact.name} is recovered`,description:`${fullName(state,bearer)} claims ${artifact.name} after ${g.name} completes ${c.title}.`,entityIds:[c.id,bearer.id,artifact.id],historical:true});}
    event(state,{importance:c.difficulty>=6?5:c.difficulty>=4?4:2,type:'contract',title:`${g.name} completes ${c.title}`,description:`${g.name} completes its ${phase} assignment: a ${c.difficulty}★ ${c.objectiveType} contract.`,entityIds:[c.id,g.id,...party.map(f=>f.id)],historical:c.difficulty>=5});
  }else{
    for(const f of party){
      const danger=Math.max(0,c.difficulty-3)*.025+Math.max(0,c.threatPower-f.currentPower)*.002;
      if(rng.chance(danger*.28) && f.rarity!=='generational'){
        f.status='dead'; casualties.push(f.id);considerHallOfLegends(state,f); if(!state.seasonJournal.deathIds.includes(f.id))state.seasonJournal.deathIds.push(f.id); if(f.guildId){const fg=state.guilds[f.guildId];fg.fighterIds=fg.fighterIds.filter(id=>id!==f.id);} event(state,{importance:f.rarity==='legend'||f.rarity==='epic'?5:4,type:'fighter',title:`${fullName(state,f)} falls on contract`,description:`${fullName(state,f)} is killed during the failed attempt on ${c.title}.`,entityIds:[f.id,c.id,f.familyId],historical:true});
      }else if(rng.chance(Math.min(.65,danger*3+.08))){ injuries.push(f.id); f.health=clamp(f.health-rng.int(12,30)); f.injuries.push({id:`inj-${state.year}-${f.id}-${f.injuries.length}`,name:rng.pick(['Broken ribs','Deep wound','Burn trauma','Crushed shoulder','Poison sickness']),severity:c.difficulty>=6?3:2,powerPenalty:rng.int(1,4),recoveryYears:1}); }
    }
    event(state,{importance:c.difficulty>=5?4:2,type:'contract',title:`${g.name} fails ${c.title}`,description:`The ${g.name} ${phase} expedition retreats. ${casualties.length?`${casualties.length} fighter${casualties.length>1?'s':''} lost. `:''}${injuries.length?`${injuries.length} injured.`:'The party survives.'}`,entityIds:[c.id,g.id,...party.map(f=>f.id)],historical:c.difficulty>=5});
  }
  c.attemptHistory.push({year:state.year,phase,guildId:g.id,fighterIds:party.map(f=>f.id),success,casualties,injuries,objectiveType:c.objectiveType,turns:run.turns,finalProgress:run.finalProgress}); state.lastShowcase={kind:'contract',primaryId:c.id,secondaryId:String(c.attemptHistory.length-1)}; return true;
}
function pickSeasonContract(state:WorldState,rng:SeededRng,g:Guild,phase:ContractSeason,reserved=new Set<string>()){
  let candidates=Object.values(state.contracts).filter(c=>c.status==='open'&&!reserved.has(c.id)&&(c.alignmentRequirement==='neutral'||c.alignmentRequirement===g.alignment)&&!c.attemptHistory.some(a=>a.year===state.year&&a.phase===phase&&a.guildId===g.id));
  if(!candidates.length){for(let i=0;i<3&&!candidates.length;i++){generateContract(state,rng,rng.chance(.55)?g.alignment:'neutral');candidates=Object.values(state.contracts).filter(c=>c.status==='open'&&!reserved.has(c.id)&&(c.alignmentRequirement==='neutral'||c.alignmentRequirement===g.alignment)&&!c.attemptHistory.some(a=>a.year===state.year&&a.phase===phase&&a.guildId===g.id));}}
  if(!candidates.length)return undefined;
  return candidates.map(c=>{const party=contractParty(state,g,c);const pwr=partyPower(state,party);const objectiveBonus=(g.preferredObjectives??[]).includes(c.objectiveType)?6:0; const danger=Math.max(0,c.threatPower-pwr); const riskMod=(g.riskTolerance??50)/100; const fit=-Math.abs(pwr-c.threatPower)*.30+c.rewardFame*.25+c.rewardGold/8000+objectiveBonus-danger*(1-riskMod)*.18+rng.float(-4,4);return {c,fit};}).sort((a,b)=>b.fit-a.fit)[0]?.c;
}
function buildSeasonPlan(state:WorldState,rng:SeededRng,phase:ContractSeason):SeasonPhasePlan{
  state.seasonJournal.phasePlans ??= {};
  const existing=state.seasonJournal.phasePlans[phase];
  if(existing?.year===state.year)return existing;
  const reserved=new Set<string>();
  const assignments:SeasonPhasePlan['assignments']=[];
  const guilds=Object.values(state.guilds).sort((a,b)=>a.powerRank-b.powerRank);
  for(const g of guilds){
    const count=rng.int(1,2);let awarded=0,guard=0;
    while(awarded<count&&guard++<12){
      let c=pickSeasonContract(state,rng,g,phase,reserved);
      if(!c){generateContract(state,rng,g.alignment);c=pickSeasonContract(state,rng,g,phase,reserved);}
      if(!c)break;
      const party=contractParty(state,g,c);
      if(!party.length){generateContract(state,rng,g.alignment);continue;}
      assignments.push({contractId:c.id,guildId:g.id,fighterIds:party.map(f=>f.id)});reserved.add(c.id);awarded++;
    }
    while(awarded<1&&guard++<18){
      const c=generateContract(state,rng,g.alignment);const party=contractParty(state,g,c);if(!party.length)continue;
      assignments.push({contractId:c.id,guildId:g.id,fighterIds:party.map(f=>f.id)});reserved.add(c.id);awarded++;
    }
  }
  const valid=assignments.filter(a=>state.contracts[a.contractId]&&state.guilds[a.guildId]);
  const hardest=[...valid].sort((a,b)=>state.contracts[b.contractId].difficulty-state.contracts[a.contractId].difficulty||state.contracts[b.contractId].threatPower-state.contracts[a.contractId].threatPower)[0];
  const oldest=[...valid].sort((a,b)=>state.contracts[a.contractId].openedYear-state.contracts[b.contractId].openedYear||state.contracts[b.contractId].difficulty-state.contracts[a.contractId].difficulty)[0];
  const heroTrial=[...valid].sort((a,b)=>{
    const best=(x:typeof a)=>Math.max(...x.fighterIds.map(id=>state.fighters[id]?.currentPower??0));
    const ca=state.contracts[a.contractId],cb=state.contracts[b.contractId];
    return (best(b)+cb.difficulty*9+cb.threatPower*.15)-(best(a)+ca.difficulty*9+ca.threatPower*.15);
  })[0];
  const featuredContractIds:string[]=[];const featuredReasons:Record<string,string>={};
  const add=(a:typeof hardest|undefined,reason:string)=>{if(a&&!featuredContractIds.includes(a.contractId)){featuredContractIds.push(a.contractId);featuredReasons[a.contractId]=reason;}};
  add(hardest,'The most dangerous assignment of the campaign.');
  if(oldest){const c=state.contracts[oldest.contractId];add(oldest,`This contract has remained open for ${state.year-c.openedYear+1} year${state.year-c.openedYear+1===1?'':'s'}.`);}
  if(heroTrial){const best=heroTrial.fighterIds.map(id=>state.fighters[id]).filter(Boolean).sort((a,b)=>b.currentPower-a.currentPower)[0];add(heroTrial,best?`${fullName(state,best)} (${best.currentPower} Power) faces one of the campaign's toughest tests.`:'An elite party faces a difficult test.');}
  if(featuredContractIds.length<3){const extras=[...valid].filter(a=>!featuredContractIds.includes(a.contractId)).sort((a,b)=>{const ca=state.contracts[a.contractId],cb=state.contracts[b.contractId];return (cb.difficulty*14+(state.year-cb.openedYear)*3+cb.threatPower*.25)-(ca.difficulty*14+(state.year-ca.openedYear)*3+ca.threatPower*.25);});for(const extra of extras){if(featuredContractIds.length>=3)break;const c=state.contracts[extra.contractId],best=extra.fighterIds.map(id=>state.fighters[id]).filter(Boolean).sort((a,b)=>b.currentPower-a.currentPower)[0];add(extra,best?`A ${c.difficulty}★ assignment led by ${fullName(state,best)} (${best.currentPower} Power).`:`A notable ${c.difficulty}★ assignment.`);}}
  const label=phase[0].toUpperCase()+phase.slice(1);
  const plan:SeasonPhasePlan={year:state.year,phase,status:'preview',assignments:valid,featuredContractIds:featuredContractIds.slice(0,3),featuredReasons,intro:`Guilds rush to complete contracts during the ${label.toLowerCase()} campaign. ${valid.length} assignments have been awarded across the eight guilds. A few deserve special attention.`};
  state.seasonJournal.phasePlans[phase]=plan;return plan;
}

function resolveSeasonPlanInPlace(state:WorldState,rng:SeededRng,phase:ContractSeason){
  const plan=buildSeasonPlan(state,new SeededRng(hashSeed(state.seed,state.year,phase,'plan-fallback')),phase);
  if(plan.status==='resolved')return plan;
  for(const assignment of plan.assignments){
    const c=state.contracts[assignment.contractId],g=state.guilds[assignment.guildId];if(!c||!g||c.status!=='open')continue;
    attemptContractForGuild(state,rng,c,g,phase,assignment.fighterIds);
  }
  const attempts=Object.values(state.contracts).flatMap(c=>c.attemptHistory.map((a,i)=>({c,a,i}))).filter(x=>x.a.year===state.year&&x.a.phase===phase);
  const wins=attempts.filter(x=>x.a.success).length;const failed=attempts.length-wins;
  const toughest=attempts.sort((a,b)=>b.c.difficulty-a.c.difficulty||b.c.threatPower-a.c.threatPower)[0];
  const oldest=attempts.sort((a,b)=>a.c.openedYear-b.c.openedYear)[0];
  const casualties=attempts.reduce((s,x)=>s+x.a.casualties.length,0);
  const notes:string[]=[];
  if(toughest)notes.push(`${state.guilds[toughest.a.guildId].name} ${toughest.a.success?'completed':'failed'} the ${toughest.c.difficulty}★ ${toughest.c.title}.`);
  if(oldest&&oldest.c.id!==toughest?.c.id&&oldest.a.success)notes.push(`The long-running ${oldest.c.title} was finally resolved after ${state.year-oldest.c.openedYear+1} years.`);
  if(casualties)notes.push(`${casualties} fighter${casualties===1?' was':'s were'} lost during the campaign.`);
  plan.status='resolved';plan.resultSummary=`${wins} of ${attempts.length} assignments were completed${failed?`, with ${failed} failed`:''}. ${notes.join(' ')}`;
  event(state,{importance:3,type:'guild',title:`${phase[0].toUpperCase()+phase.slice(1)} contracts complete`,description:plan.resultSummary,entityIds:[...new Set(attempts.map(x=>x.a.guildId))],historical:false});
  return plan;
}

function awardSeasonContracts(state:WorldState,rng:SeededRng,phase:ContractSeason){
  buildSeasonPlan(state,new SeededRng(hashSeed(state.seed,state.year,phase,'auto-plan')),phase);
  return resolveSeasonPlanInPlace(state,rng,phase);
}

export function prepareSeasonPhase(input:WorldState,phase:ContractSeason):WorldState{
  const state=structuredClone(input);if(state.year!==state.seasonJournal.year)state.seasonJournal={year:state.year,retirementIds:[],deathIds:[],politicalEvents:[]};
  buildSeasonPlan(state,new SeededRng(hashSeed(state.seed,state.year,phase,'preview')),phase);recalcRankings(state);refreshNarrativeLayer(state);return state;
}

export function resolvePreparedSeasonPhase(input:WorldState,phase:ContractSeason):WorldState{
  const state=structuredClone(input);const rng=new SeededRng(hashSeed(state.seed,state.year,phase,'resolve',state.events.length));
  resolveSeasonPlanInPlace(state,rng,phase);
  if(phase==='spring'){successionAndPolitics(state,rng,false);maybeStartForeignWar(state,rng);state.phase='summer';}
  if(phase==='summer'){runKingdomTournaments(state,rng);state.phase='junior';}
  if(phase==='autumn'){successionAndPolitics(state,rng,false);maybeStartForeignWar(state,rng);state.phase='relic_challenge';}
  recalcRankings(state);refreshNarrativeLayer(state);return state;
}

function targetRarity(state:WorldState,rng:SeededRng):Rarity{
  const active=Object.values(state.fighters).filter(f=>['student','guild','wanderer'].includes(f.status));
  const count=(r:Rarity)=>active.filter(f=>f.rarity===r).length;
  if(count('generational')===0&&rng.chance(.04))return 'generational';
  if(count('legend')<7&&rng.chance(.045))return 'legend';
  if(count('epic')<12&&rng.chance(.065))return 'epic';
  if(count('rare')<20&&rng.chance(.12))return 'rare';
  return rng.chance(.27)?'uncommon':'common';
}
function createStudent(state:WorldState,schoolId:string,rng:SeededRng,entryYear=state.year):Fighter{
  const school=state.schools[schoolId];const ks=kingdomSeeds.find(k=>k.id===school.kingdomId)!;const fams=Object.values(state.families).filter(f=>f.kingdomId===school.kingdomId);const family=rng.pick(fams);
  const rarity=targetRarity(state,rng);const [lo,hi]=rarityRange[rarity];const peakPower=rng.int(lo,hi);const developmentPath=chooseDevelopmentPath(rng);const developmentVariance=rng.int(-1,1);const currentPower=powerForDevelopmentAge(peakPower,17,developmentPath,developmentVariance);
  const id=`fighter-${entryYear}-${Object.keys(state.fighters).length+1}-${rng.int(100,999)}`; const favored:Record<string,string[]>={sword:['technique','strength'],martial:['speed','spirit','endurance'],wizard:['mind','spirit'],poison:['technique','mind'],ranger:['speed','technique'],war:['strength','endurance'],shadow:['speed','mind'],mystic:['spirit','mind']};
  const stats:any={}; for(const k of ['strength','speed','technique','mind','spirit','endurance'])stats[k]=clamp(currentPower+rng.int(favored[school.discipline].includes(k)?-2:-9,favored[school.discipline].includes(k)?7:4),35,100);
  const pool=rng.chance(.5)?ks.femaleNames:ks.maleNames;
  const portraitSeed=rng.int(1,2_000_000_000); const personality=generatePersonality(rng,school.discipline);
  const f:Fighter={id,firstName:rng.pick(pool),familyId:family.id,kingdomId:ks.id,schoolId,discipline:school.discipline,age:17,schoolYear:1,rarity,peakPower,currentPower,developmentPath,developmentVariance,powerHistory:[{year:entryYear,age:17,power:currentPower}],personalityTraits:personality.traits,ambition:personality.ambition,temperament:personality.temperament,signatureMove:personality.signatureMove,relationshipScores:{},stats,fame:0,health:100,fatigue:0,injuries:[],status:'student',portraitSeed,portraitKey:portraitFor(ks.id,rarity,portraitSeed),retirementAge:retirementAgeFor(developmentPath,rng),careerWins:0,careerLosses:0,achievements:[],artifactIds:[]};
  state.fighters[id]=f;school.studentIds.push(id);family.fighterIds.push(id);return f;
}
function fighterLegacyScore(state:WorldState,f:Fighter){
  const worldTitles=f.achievements.filter(a=>a.category==='tournament'&&a.magnitude>=5).length;
  const majorContracts=f.achievements.filter(a=>a.category==='contract'&&a.magnitude>=5).length;
  const warHonors=f.achievements.filter(a=>a.category==='war').length;
  return Math.round(f.fame+worldTitles*55+majorContracts*24+warHonors*14+(f.artifactIds?.length??0)*18+Math.max(0,f.careerWins-25)*.8);
}
function considerHallOfLegends(state:WorldState,f:Fighter){
  if(f.hallOfLegendsYear)return;
  const score=fighterLegacyScore(state,f);
  if(score<260)return;
  f.hallOfLegendsYear=state.year;
  f.achievements.push({year:state.year,title:'Inducted into the Hall of Legends',category:'record',magnitude:5});
  event(state,{importance:5,type:'fighter',title:`${fullName(state,f)} enters the Hall of Legends`,description:`A career worth ${score} legacy points earns ${fullName(state,f)} a permanent place among the greats.`,entityIds:[f.id,f.familyId,f.guildId??''].filter(Boolean),historical:true});
}
function announceFarewellSeasons(state:WorldState,rng:SeededRng){
  for(const f of Object.values(state.fighters).filter(x=>(x.status==='guild'||x.status==='wanderer')&&!x.farewellSeason)){
    if(f.age < f.retirementAge-1)continue;
    const elite=f.rarity==='legend'||f.rarity==='generational'||f.rarity==='epic';
    const chance=Math.min(.9,.22+Math.max(0,f.age-f.retirementAge+1)*.18+(elite?.10:0));
    if(!rng.chance(chance))continue;
    f.farewellSeason=state.year;
    event(state,{importance:elite?4:2,type:'fighter',title:`${fullName(state,f)} announces a farewell season`,description:`At age ${f.age}, ${fullName(state,f)} confirms Year ${state.year} will be the final campaign of a ${developmentPathMeta[f.developmentPath].label}.`,entityIds:[f.id,f.guildId??'',f.familyId].filter(Boolean),historical:elite});
  }
}

function ageAndGraduate(state:WorldState,rng:SeededRng,draftYear=state.year){
  const graduates:Fighter[]=[];const retirements:string[]=[];const newStudentIds:string[]=[];
  for(const f of Object.values(state.fighters)){
    if(f.status==='dead'||f.status==='retired')continue;
    f.age++;
    if (f.status==='inactive') continue;
    f.fatigue=Math.max(0,f.fatigue-rng.int(20,40));f.health=clamp(f.health+rng.int(15,30));
    f.injuries=f.injuries.filter(i=>{ if(i.permanent)return true;i.recoveryYears--;return i.recoveryYears>0; });
    updateFighterPower(f,f.age);recordPowerHistory(f,draftYear);
    if(f.status==='student'){
      if(f.schoolYear===5){ graduates.push(f); f.status='wanderer';f.schoolYear=undefined;state.schools[f.schoolId].studentIds=state.schools[f.schoolId].studentIds.filter(id=>id!==f.id);state.schools[f.schoolId].alumniIds.push(f.id); }
      else { f.schoolYear=((f.schoolYear??1)+1) as 1|2|3|4|5; }
    } else {
      const announced=f.farewellSeason===state.year;
      const natural=f.age>=f.retirementAge && rng.chance(.34+Math.max(0,f.age-f.retirementAge)*.17);
      if(announced||natural){
        f.status='retired';retirements.push(f.id);if(f.guildId){state.guilds[f.guildId].fighterIds=state.guilds[f.guildId].fighterIds.filter(id=>id!==f.id);}
        if(!f.farewellSeason)f.farewellSeason=state.year;
        event(state,{importance:f.rarity==='legend'||f.rarity==='generational'?4:2,type:'fighter',title:`${fullName(state,f)} retires`,description:`At the close of Year ${state.year}, ${fullName(state,f)} retires from active combat at age ${f.age}.`,entityIds:[f.id,f.familyId,f.guildId??''].filter(Boolean),historical:f.rarity==='legend'||f.rarity==='generational'});
        considerHallOfLegends(state,f);
      }
    }
  }
  for(const school of Object.values(state.schools)) while(school.studentIds.filter(id=>state.fighters[id]?.schoolYear===1).length<2){const student=createStudent(state,school.id,rng,draftYear);newStudentIds.push(student.id);}
  state.seasonJournal.retirementIds.push(...retirements.filter(id=>!state.seasonJournal.retirementIds.includes(id)));
  recalcRankings(state);
  const draft=draftGraduates(state,graduates,rng,draftYear); if(draft)state.seasonJournal.draftYear=draftYear;
  return {retirements,newStudentIds,graduates:graduates.map(f=>f.id),draft};
}

function draftGraduates(state:WorldState,graduates:Fighter[],rng:SeededRng,recordYear=state.year):DraftClassRecord|undefined{
  if(!graduates.length)return undefined;
  graduates.sort((a,b)=>b.peakPower-a.peakPower||b.currentPower-a.currentPower);
  const guildOrder=Object.values(state.guilds).sort((a,b)=>a.powerRating-b.powerRating);
  const drafted=new Set<string>();const picks:DraftClassRecord['picks']=[];let pickNo=1;
  for(let round=0;round<2;round++){
    for(const g of guildOrder){
      if(!graduates.some(f=>!drafted.has(f.id)))break;
      const roster=g.fighterIds.map(id=>state.fighters[id]).filter(Boolean).filter(f=>f.status==='guild');
      const candidate=graduates.filter(f=>!drafted.has(f.id)).sort((a,b)=>(b.peakPower+b.currentPower*.4)-(a.peakPower+a.currentPower*.4))[0];if(!candidate)continue;
      const weakest=[...roster].sort((a,b)=>a.currentPower-b.currentPower||b.age-a.age)[0];
      const shouldTake=roster.length<8 || (roster.length<10 && (round===0||candidate.rarity!=='common')) || (roster.length>=10 && weakest && candidate.peakPower>weakest.currentPower+5);
      if(!shouldTake)continue;
      let releasedFighterId:string|undefined;
      if(roster.length>=10&&weakest){releasedFighterId=weakest.id;weakest.status='wanderer';weakest.guildId=undefined;weakest.alignment=undefined;weakest.element=undefined;g.fighterIds=g.fighterIds.filter(id=>id!==weakest.id);event(state,{importance:1,type:'guild',title:`${g.name} releases ${fullName(state,weakest)}`,description:`The guild makes room before the annual selection.`,entityIds:[g.id,weakest.id],historical:false});}
      candidate.status='guild';candidate.guildId=g.id;candidate.alignment=g.alignment;candidate.element=g.element;candidate.joinedGuildYear=recordYear;g.fighterIds.push(candidate.id);drafted.add(candidate.id);
      picks.push({pick:pickNo++,guildId:g.id,fighterId:candidate.id,releasedFighterId});
      const imp=candidate.rarity==='legend'||candidate.rarity==='generational'?5:candidate.rarity==='epic'?4:2;
      event(state,{importance:imp,type:'guild',title:`${g.name} recruits ${fullName(state,candidate)}`,description:`The ${candidate.rarity.toUpperCase()} ${candidate.discipline} joins ${g.name} from ${state.schools[candidate.schoolId].name}.`,entityIds:[g.id,candidate.id,candidate.familyId,candidate.schoolId],historical:imp>=4});
    }
  }
  for (const graduate of graduates) {
    if (drafted.has(graduate.id)) continue;
    const remainsVisible = graduate.currentPower >= 76 && rng.chance(.18);
    graduate.status = remainsVisible ? 'wanderer' : 'inactive';
  }
  const record:DraftClassRecord={year:recordYear,graduateIds:graduates.map(f=>f.id),picks,undraftedIds:graduates.filter(f=>!drafted.has(f.id)).map(f=>f.id)};
  state.draftHistory.unshift(record);
  const top=graduates[0];event(state,{importance:top.rarity==='legend'||top.rarity==='generational'?5:3,type:'guild',title:`Year ${recordYear} Guild Selection`,description:`${graduates.length} school seniors graduate. ${picks.length} are selected by major guilds${top?`, led by ${fullName(state,top)} (${top.rarity})`:''}.`,entityIds:[...picks.slice(0,4).map(p=>p.fighterId)],historical:true});
  return record;
}
function reviewFamilies(state:WorldState,rng:SeededRng){
  let rise:string|undefined,fall:string|undefined;
  for(const kingdom of Object.values(state.kingdoms)){
    const fs=kingdom.familyIds.map(id=>state.families[id]);
    for(const f of fs){ f.yearsInCurrentStatus++;if(f.leaderFighterId&&state.fighters[f.leaderFighterId]){f.leaderAge=state.fighters[f.leaderFighterId].age;f.leaderSkill=state.fighters[f.leaderFighterId].currentPower;}else f.leaderAge++; const drift=f.type==='commercial'?rng.int(-5,7):rng.int(-3,5);f.capacity=clamp(f.capacity+drift);f.reputation=clamp(f.reputation+rng.int(-2,3)); if(f.leaderAge>78&&rng.chance(.18)){const hero=f.fighterIds.map(id=>state.fighters[id]).filter(Boolean).filter(x=>(x.status==='guild'||x.status==='wanderer'||x.status==='retired')&&x.age>=25).sort((a,b)=>b.currentPower-a.currentPower)[0];if(hero&&rng.chance(.6)){f.leaderFighterId=hero.id;f.leaderName=fullName(state,hero);f.leaderAge=hero.age;f.leaderSkill=hero.currentPower;}else{f.leaderFighterId=undefined;f.leaderName=f.heirName??f.leaderName;f.leaderAge=rng.int(32,55);f.leaderSkill=rng.int(45,92);}f.heirName=undefined;} }
    const swap=(type:Family['type'],chance:number,margin:number)=>{
      const holders=fs.filter(f=>f.type===type);const candidates=fs.filter(f=>f.type==='common'||(type==='noble'&&['military','commercial'].includes(f.type))).sort((a,b)=>familyScore(state,b)-familyScore(state,a));
      if(!holders.length||!candidates.length||!rng.chance(chance))return;
      const weak=[...holders].sort((a,b)=>familyScore(state,a)-familyScore(state,b))[0],strong=candidates[0];
      if(familyScore(state,strong)>familyScore(state,weak)+margin){ const old=strong.type;strong.type=type;weak.type='common';strong.yearsInCurrentStatus=0;weak.yearsInCurrentStatus=0;strong.history.push({year:state.year,text:`House ${strong.name} rose from ${old} to ${type}.`,type:'status'});weak.history.push({year:state.year,text:`House ${weak.name} lost ${type} status and returned to common rank.`,type:'status'});rise=`House ${strong.name} rose to ${type}`;fall=`House ${weak.name} lost ${type} status`;state.seasonJournal.familyRise=rise;state.seasonJournal.familyFall=fall;event(state,{importance:type==='noble'?4:3,type:'family',title:`House ${strong.name} rises`,description:`In ${kingdom.name}, House ${strong.name} displaces House ${weak.name} among the ${type} families.`,entityIds:[strong.id,weak.id,kingdom.id],historical:true}); }
    };
    swap('commercial',.28,10);swap('military',.20,12);swap('scholarly',.18,12);swap('noble',.18,13);
  }
  return {rise,fall};
}
function successionAndPolitics(state:WorldState,rng:SeededRng,annualPass=false){
  let majorPoliticalEvent:string|undefined;
  for(const k of Object.values(state.kingdoms)){
    if(annualPass){
      k.kingAge++;
      k.stability=clamp(k.stability+rng.int(-3,3)+(k.kingStats.stability-k.stability)*.06,20,95);
      const deathChance=k.kingAge<60?.005:k.kingAge<70?.025:k.kingAge<80?.07:.16;
      if(rng.chance(deathChance)){
        const old=k.kingName; const previousReign=k.rulerHistory?.at(-1); if(previousReign&&!previousReign.endYear){previousReign.endYear=state.year-1;previousReign.endReason=`${old} died; succession passed within House ${state.families[k.rulerFamilyId].name}.`;}
        k.kingName=k.heirName;k.kingAge=k.heirAge;k.heirAge=rng.int(16,30);const royal=state.families[k.rulerFamilyId];const seed=kingdomSeeds.find(x=>x.id===k.id)!;const pool=rng.chance(.5)?seed.maleNames:seed.femaleNames;k.heirName=`${rng.pick(pool)} ${royal.name}`;k.kingStats={martial:rng.int(42,92),diplomacy:rng.int(42,92),ambition:rng.int(30,92),stability:rng.int(40,92)};k.stability=clamp((k.stability+k.kingStats.stability)/2+rng.int(-10,5));royal.leaderName=k.kingName;royal.leaderAge=k.kingAge;royal.leaderSkill=Math.round((k.kingStats.martial+k.kingStats.diplomacy+k.kingStats.stability)/3);k.rulerHistory??=[];k.rulerHistory.push({startYear:state.year,rulerName:k.kingName,familyId:k.rulerFamilyId,accession:'succession',note:`Inherited the crown after the death of ${old}.`});
        majorPoliticalEvent=`${old} died; ${k.kingName} inherited ${k.name}`;state.seasonJournal.politicalEvents.push(majorPoliticalEvent);event(state,{importance:5,type:'kingdom',title:`Succession in ${k.name}`,description:`${old} dies. ${k.kingName} inherits the throne with royal stability now at ${k.stability}.`,entityIds:[k.id,k.rulerFamilyId],historical:true});
      }
    } else {
      k.stability=clamp(k.stability+rng.int(-1,1),20,95);
    }
    const activeCivil=Object.values(state.wars).find(w=>w.type==='civil'&&w.kingdomId===k.id&&w.status==='active');
    if(activeCivil){ advanceCivilWar(state,activeCivil,rng);continue; }
    if(k.activeWarIds.length) continue;
    const nobles=k.familyIds.map(id=>state.families[id]).filter(f=>f.type==='noble').sort((a,b)=>familyScore(state,b)-familyScore(state,a));const challenger=nobles[0];if(!challenger)continue;
    const royal=state.families[k.rulerFamilyId];const royalScore=familyScore(state,royal)*.80+k.stability*.20;const challenge=familyScore(state,challenger)+Math.max(0,70-k.stability)*.8+Math.max(0,68-k.kingStats.stability)*.5;
    const recentCivil=Object.values(state.wars).some(w=>w.type==='civil'&&w.kingdomId===k.id&&state.year-w.yearStarted<9);
    const crisisChance=.028+Math.max(0,64-k.stability)/155+Math.max(0,58-k.kingStats.stability)/220;
    if(!recentCivil&&k.stability<64&&challenge>royalScore-3&&rng.chance(crisisChance)){
      const war=createCivilWar(state,k.id,challenger.id,rng);state.wars[war.id]=war;k.activeWarIds.push(war.id);majorPoliticalEvent=`House ${challenger.name} challenged House ${royal.name} in ${k.name}`;state.seasonJournal.politicalEvents.push(majorPoliticalEvent);state.lastShowcase={kind:'war',primaryId:war.id};event(state,{importance:5,type:'war',title:`Civil war begins in ${k.name}`,description:`House ${challenger.name} challenges the rule of House ${royal.name}. Every family must choose Crown, Challenger or neutrality.`,entityIds:[war.id,k.id,challenger.id,royal.id],historical:true});
    }
  }
  return majorPoliticalEvent;
}
function createCivilWar(state:WorldState,kingdomId:string,challengerId:string,rng:SeededRng):War{
  const k=state.kingdoms[kingdomId],royal=state.families[k.rulerFamilyId],challenger=state.families[challengerId];const crownFamilies=[royal.id],challengerFamilies=[challenger.id];
  for(const fid of k.familyIds){if(fid===royal.id||fid===challenger.id)continue;const f=state.families[fid];const stability=state.kingdoms[kingdomId].stability;const crownRelation=f.relationScores?.[royal.id]??0;const challengerRelation=f.relationScores?.[challenger.id]??0;const crownU=f.crownLoyalty+royal.reputation*.25+stability*.20+(f.type==='religious'?12:0)+crownRelation*.38+rng.int(-24,24);const challengeU=(100-f.crownLoyalty)+challenger.reputation*.35+challenger.capacity*.35+Math.max(0,70-stability)*.6+(f.type==='noble'?8:0)+challengerRelation*.38+rng.int(-26,26);if(Math.max(crownU,challengeU)<55)continue;(crownU>=challengeU?crownFamilies:challengerFamilies).push(fid);}
  const faction=(familyIds:string[])=>{const fighterIds=familyIds.flatMap(fid=>state.families[fid].fighterIds).filter(id=>{const f=state.fighters[id];return f&&f.kingdomId===kingdomId&&(f.status==='guild'||f.status==='wanderer');});const famStrength=familyIds.reduce((s,id)=>s+state.families[id].capacity*.35+state.families[id].reputation*.15,0);const heroStrength=fighterIds.map(id=>state.fighters[id].currentPower).sort((a,b)=>b-a).slice(0,8).reduce((s,v)=>s+v*.3,0);return {familyIds,fighterIds,strength:Math.round(famStrength+heroStrength)};};
  return {id:`civil-${kingdomId}-${state.year}`,type:'civil',yearStarted:state.year,kingdomId,challengerFamilyId:challengerId,stage:'factions',crown:faction(crownFamilies),challenger:faction(challengerFamilies),events:[],status:'active'};
}

function realmTitleFor(count:number):RealmTitle{return count>=17?'empire':count>=8?'high_kingdom':'kingdom';}
function refreshRealmTitles(state:WorldState){
  for(const k of Object.values(state.kingdoms)){
    const count=k.disputedProvinceIds?.length??0;const next=realmTitleFor(count);if(k.realmTitle!==next){k.realmTitle=next;k.titleHistory??=[];k.titleHistory.push({year:state.year,title:next,disputedCount:count});const label=next==='empire'?'Empire':next==='high_kingdom'?'High Kingdom':'Kingdom';event(state,{importance:5,type:'kingdom',title:`${k.shortName} becomes a ${label}`,description:`With ${count} disputed provinces under its banner, ${k.name} is now recognized as a ${label}.`,entityIds:[k.id],historical:true});}}
}
function kingdomWarFaction(state:WorldState, kingdomId:string): { familyIds:string[]; fighterIds:string[]; strength:number } {
  const k=state.kingdoms[kingdomId];
  const familyIds=[...k.familyIds];
  const fighterIds=Object.values(state.fighters)
    .filter(f=>f.kingdomId===kingdomId&&(f.status==='guild'||f.status==='wanderer'))
    .sort((a,b)=>b.currentPower-a.currentPower).slice(0,12).map(f=>f.id);
  const heroStrength=fighterIds.slice(0,8).reduce((sum,id)=>sum+state.fighters[id].currentPower*.28,0);
  const nobleStrength=familyIds.map(id=>state.families[id]).reduce((sum,f)=>sum+(f.type==='noble'||f.type==='military'?f.capacity*.12:0)+(f.type==='commercial'?f.capacity*.05:0),0);
  return {familyIds,fighterIds,strength:Math.round(k.militaryStrength*2+heroStrength+nobleStrength)};
}
function advanceForeignWars(state:WorldState,rng:SeededRng){
  for(const war of Object.values(state.wars).filter(w=>w.type==='foreign'&&w.status==='active')){
    if(!war.attacker||!war.defender||!war.opponentKingdomId)continue;
    if(war.stage==='campaign'){
      war.stage='major_battle';war.events.push(`Forces maneuver toward ${war.provinceName}.`);event(state,{importance:3,type:'war',title:`Campaign for ${war.provinceName}`,description:`${state.kingdoms[war.kingdomId].shortName} and ${state.kingdoms[war.opponentKingdomId].shortName} prepare for a decisive ${war.provinceType??'land'} battle.`,entityIds:[war.id,war.kingdomId,war.opponentKingdomId],historical:true});continue;
    }
    if(war.stage==='major_battle'){
      const atk=war.attacker.strength+rng.int(-35,35),def=war.defender.strength+rng.int(-35,35);const attackerWins=atk>def;war.status='resolved';war.stage='resolved';war.winner=attackerWins?war.kingdomId:war.opponentKingdomId;
      const winnerId=attackerWins?war.kingdomId:war.opponentKingdomId,loserId=attackerWins?war.opponentKingdomId:war.kingdomId;const winnerFaction=attackerWins?war.attacker:war.defender;const heroId=winnerFaction.fighterIds.map(id=>state.fighters[id]).filter(Boolean).sort((a,b)=>b.currentPower-a.currentPower)[0]?.id;
      if(heroId){const hero=state.fighters[heroId];hero.fame+=20;hero.achievements.push({year:state.year,title:`Hero of ${war.provinceName}`,category:'war',magnitude:4});state.families[hero.familyId].reputation=clamp(state.families[hero.familyId].reputation+4);}
      if(attackerWins&&war.provinceId){const province=state.disputedProvinces[war.provinceId];if(province){const oldOwner=province.ownerKingdomId;state.kingdoms[oldOwner].disputedProvinceIds=state.kingdoms[oldOwner].disputedProvinceIds.filter(id=>id!==province.id);state.kingdoms[war.kingdomId].disputedProvinceIds.push(province.id);province.ownerKingdomId=war.kingdomId;province.history.push({year:state.year,fromKingdomId:oldOwner,toKingdomId:war.kingdomId,warId:war.id});}}
      state.kingdoms[war.kingdomId].activeWarIds=state.kingdoms[war.kingdomId].activeWarIds.filter(id=>id!==war.id);state.kingdoms[war.opponentKingdomId].activeWarIds=state.kingdoms[war.opponentKingdomId].activeWarIds.filter(id=>id!==war.id);refreshRealmTitles(state);
      war.events.push(`${state.kingdoms[winnerId].shortName} wins the decisive battle.`);state.seasonJournal.politicalEvents.push(`${state.kingdoms[winnerId].shortName} won the war for ${war.provinceName}`);state.lastShowcase={kind:'war',primaryId:war.id};event(state,{importance:4,type:'war',title:`${state.kingdoms[winnerId].shortName} wins ${war.provinceName}`,description:`${state.kingdoms[winnerId].name} defeats ${state.kingdoms[loserId].name}${attackerWins?' and takes the disputed province':' and retains the disputed province'}.`,entityIds:[war.id,winnerId,loserId,...(heroId?[heroId]:[])],historical:true});
    }
  }
}
function maybeStartForeignWar(state:WorldState,rng:SeededRng){
  advanceForeignWars(state,rng);const active=Object.values(state.wars).filter(w=>w.status==='active');if(active.length>=2)return;
  const lastStart=Math.max(0,...Object.values(state.wars).map(w=>w.yearStarted));const drought=lastStart?state.year-lastStart:state.year;
  const startChance=active.length===1?Math.min(.10,.02+drought*.015):drought<=1?.05:drought===2?.16:drought===3?.40:drought===4?.85:1;
  const candidates=Object.values(state.kingdoms).filter(k=>!k.activeWarIds.length&&k.kingStats.ambition>=50).sort((a,b)=>b.kingStats.ambition-a.kingStats.ambition||b.militaryStrength-a.militaryStrength).slice(0,5);if(!candidates.length||!rng.chance(startChance))return;
  const attacker=rng.pick(candidates);const defenders=Object.values(state.kingdoms).filter(k=>k.id!==attacker.id&&!k.activeWarIds.length&&(k.disputedProvinceIds?.length??0)>0);if(!defenders.length)return;const defender=rng.pick(defenders);
  let owned=defender.disputedProvinceIds.map(id=>state.disputedProvinces[id]).filter(Boolean);if(!owned.length)return;const preferredType=rng.chance(.62)?'land':'sea';const sameType=owned.filter(p=>p.type===preferredType);const province=rng.pick(sameType.length?sameType:owned);
  const war:War={id:`foreign-${attacker.id}-${defender.id}-${state.year}-${Object.keys(state.wars).length+1}`,type:'foreign',yearStarted:state.year,kingdomId:attacker.id,opponentKingdomId:defender.id,provinceId:province.id,provinceName:province.name,provinceType:province.type,stage:'campaign',attacker:kingdomWarFaction(state,attacker.id),defender:kingdomWarFaction(state,defender.id),events:[`${attacker.kingName} declared war for ${province.name}.`],status:'active'};state.wars[war.id]=war;attacker.activeWarIds.push(war.id);defender.activeWarIds.push(war.id);state.seasonJournal.politicalEvents.push(`${attacker.shortName} declared war on ${defender.shortName} for ${province.name}`);state.lastShowcase={kind:'war',primaryId:war.id};event(state,{importance:4,type:'war',title:`${attacker.shortName} challenges for ${province.name}`,description:`${attacker.kingName} declares a ${province.type} war against ${defender.name}. Core provinces can never be taken; only disputed territory changes hands.`,entityIds:[war.id,attacker.id,defender.id,province.id],historical:true});
}
function updateCivilWarRelations(state:WorldState,war:War){
  if(!war.crown||!war.challenger)return;
  const crown=new Set(war.crown.familyIds),challenger=new Set(war.challenger.familyIds);const all=state.kingdoms[war.kingdomId].familyIds;
  for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
    const a=state.families[all[i]],b=state.families[all[j]];a.relationScores??={};b.relationScores??={};
    const same=(crown.has(a.id)&&crown.has(b.id))||(challenger.has(a.id)&&challenger.has(b.id));
    const opposed=(crown.has(a.id)&&challenger.has(b.id))||(challenger.has(a.id)&&crown.has(b.id));
    const delta=same?6:opposed?-14:0;if(!delta)continue;
    a.relationScores[b.id]=clamp((a.relationScores[b.id]??0)+delta,-100,100);b.relationScores[a.id]=a.relationScores[b.id];
  }
}
function advanceCivilWar(state:WorldState,war:War,rng:SeededRng){
  if(!war.crown||!war.challenger)return;
  if(war.stage==='factions'){state.lastShowcase={kind:'war',primaryId:war.id};war.stage='major_battle';war.events.push('The rival coalitions mobilize for a decisive field battle.');event(state,{importance:4,type:'war',title:'Civil-war factions mobilize',description:`The war in ${state.kingdoms[war.kingdomId].name} moves toward a major battle.`,entityIds:[war.id],historical:true});return;}
  if(war.stage==='major_battle'){state.lastShowcase={kind:'war',primaryId:war.id};const c=war.crown.strength+rng.int(-25,25),ch=war.challenger.strength+rng.int(-25,25);war.events.push(`Major battle: Crown ${c} vs Challenger ${ch}.`);war.stage='final';event(state,{importance:5,type:'war',title:`Major battle in ${state.kingdoms[war.kingdomId].name}`,description:`The Crown and Challenger armies clash. The war now moves toward its final decision.`,entityIds:[war.id,...war.crown.fighterIds.slice(0,3),...war.challenger.fighterIds.slice(0,3)],historical:true});return;}
  const crownPower=war.crown.strength+rng.int(-35,35),challengerPower=war.challenger.strength+rng.int(-35,35);const challengerWins=challengerPower>crownPower;war.status='resolved';war.winner=challengerWins?'challenger':'crown';state.lastShowcase={kind:'war',primaryId:war.id};war.stage='resolved';const k=state.kingdoms[war.kingdomId],oldRoyal=state.families[k.rulerFamilyId],chall=state.families[war.challengerFamilyId!];
  if(challengerWins){const oldRoyalId=k.rulerFamilyId;const previousRuler=k.kingName;const previousReign=k.rulerHistory?.at(-1);if(previousReign&&!previousReign.endYear){previousReign.endYear=state.year-1;previousReign.endReason=`House ${oldRoyal.name} lost the civil war to House ${chall.name}.`;}
    oldRoyal.type='common';chall.type='ruling';k.rulerFamilyId=chall.id;k.kingName=chall.leaderName;k.kingAge=chall.leaderAge;k.rulerHistory??=[];k.rulerHistory.push({startYear:state.year,rulerName:k.kingName,familyId:chall.id,accession:'civil_war',note:`House ${chall.name} defeated House ${oldRoyal.name}; ${previousRuler} lost the throne.`});k.heirName=chall.heirName??`${chall.name} Heir`;k.heirAge=rng.int(17,31);k.stability=rng.int(48,72);chall.reputation=clamp(chall.reputation+12);chall.capacity=clamp(chall.capacity+10);oldRoyal.capacity=clamp(oldRoyal.capacity-18);oldRoyal.reputation=clamp(oldRoyal.reputation-10);
    const oldNobles=k.familyIds.map(id=>state.families[id]).filter(f=>f.type==='noble');for(const n of oldNobles)n.type='common';
    const supporterCandidates=war.challenger.familyIds.filter(id=>id!==chall.id).map(id=>state.families[id]).sort((a,b)=>familyScore(state,b)-familyScore(state,a)).slice(0,3);for(const s of supporterCandidates){s.type='noble';s.capacity=clamp(s.capacity+6);s.reputation=clamp(s.reputation+5);s.history.push({year:state.year,text:`House ${s.name} was elevated to nobility for supporting House ${chall.name}.`,type:'war'});}
    chall.history.push({year:state.year,text:`House ${chall.name} won the civil war and became the ruling dynasty of ${k.name}.`,type:'war'});oldRoyal.history.push({year:state.year,text:`House ${oldRoyal.name} lost the throne to House ${chall.name} and fell to common rank.`,type:'war'});
    state.seasonJournal.politicalEvents.push(`House ${chall.name} seized the throne of ${k.shortName}`);event(state,{importance:5,type:'war',title:`House ${chall.name} seizes the throne`,description:`The challenger wins the civil war. House ${chall.name} becomes the ruling dynasty of ${k.name}; the victorious coalition selects a new nobility while House ${oldRoyal.name} falls from power.`,entityIds:[war.id,chall.id,oldRoyal.id,k.id],historical:true});
  }else{oldRoyal.capacity=clamp(oldRoyal.capacity+8);oldRoyal.reputation=clamp(oldRoyal.reputation+5);chall.capacity=clamp(chall.capacity-20);chall.reputation=clamp(chall.reputation-12);if(chall.capacity<45)chall.type='common';k.stability=clamp(k.stability+10);state.seasonJournal.politicalEvents.push(`The Crown defeated House ${chall.name} in ${k.shortName}`);event(state,{importance:5,type:'war',title:`The Crown defeats House ${chall.name}`,description:`The ruling dynasty survives the civil war. House ${chall.name} is broken politically after its failed challenge.`,entityIds:[war.id,chall.id,oldRoyal.id,k.id],historical:true});}
  updateCivilWarRelations(state,war);
  k.activeWarIds=k.activeWarIds.filter(id=>id!==war.id);
}

function runKingdomTournaments(state:WorldState,rng:SeededRng){
  for(const k of Object.values(state.kingdoms)){const eligible=Object.values(state.fighters).filter(f=>f.kingdomId===k.id&&(f.status==='guild'||f.status==='wanderer'));runTournament(state,`${k.shortName} Championship`,'kingdom',eligible,rng,k.id);}
}
function runJunior(state:WorldState,rng:SeededRng){const students=Object.values(state.fighters).filter(f=>f.status==='student').sort((a,b)=>b.currentPower-a.currentPower).slice(0,48);return runTournament(state,'World Junior Championship','junior_world',students,rng);}

function convergenceScore(f:Fighter){return f.currentPower*.62+Math.min(100,f.fame*.11)+(f.rarity==='generational'?8:f.rarity==='legend'?5:f.rarity==='epic'?2:0);}
function seedConvergenceField(active:Fighter[]){const base=[...active].sort((a,b)=>convergenceScore(b)-convergenceScore(a)).slice(0,32);const size=base.length;return base.map((f,i)=>({f,key:i%2===0?i/2:size-1-Math.floor(i/2)})).sort((a,b)=>a.key-b.key).map(x=>x.f);}
function roundLabel(round:number){return round===1?'Round of 32':round===2?'Round of 16':round===3?'Quarterfinals':round===4?'Semifinals':'Final';}
function recordConvergenceMatch(state:WorldState,t:Tournament,a:Fighter,b:Fighter,round:number,rng:SeededRng){
  const result=simulateDuel(state,a,b,rng),winner=result.winner,loser=result.loser;winner.careerWins++;loser.careerLosses++;winner.fame+=rng.int(4,7);if(round===4)loser.fame+=8;if(round===5)loser.fame+=15;winner.fatigue=clamp(winner.fatigue+rng.int(3,8));loser.fatigue=clamp(loser.fatigue+rng.int(4,10));
  const id=`grand-convergence-${state.year}-${t.matches.length+1}`;t.matches.push({id,round,fighterAId:a.id,fighterBId:b.id,winnerId:winner.id,scoreText:`${winner.currentPower} power over ${loser.currentPower}`,combatLog:result.log,turns:result.turns,winProbabilityA:result.winProbabilityA,upset:result.upset});return winner;
}
function buildConvergencePreNarrative(state:WorldState,favorites:Fighter[],contender?:Fighter){
  const previous=Object.values(state.tournaments).filter(t=>t.type==='grand_convergence'&&t.year<state.year&&t.completed).sort((a,b)=>b.year-a.year)[0];
  const priorFinalists=previous?(()=>{const r=Math.max(...previous.matches.map(m=>m.round));const m=previous.matches.find(x=>x.round===r);return m?[m.fighterAId,m.fighterBId]:[];})():[];
  const names=favorites.map(f=>fullName(state,f));const clash=favorites.every(f=>priorFinalists.includes(f.id));
  return `The Grand Convergence opens with ${names.join(' and ')} as the leading favorites${clash?' after their clash last year':''}.${contender?` A new contender has emerged: ${fullName(state,contender)}, ${contender.currentPower} Power and ${contender.fame} Fame.`:''}`;
}
function prepareConvergenceInPlace(state:WorldState):ConvergenceCampaign{
  const existing=state.seasonJournal.convergenceCampaign;if(existing?.year===state.year)return existing;
  const active=Object.values(state.fighters).filter(f=>f.status==='guild'||f.status==='wanderer').sort((a,b)=>convergenceScore(b)-convergenceScore(a));const field=seedConvergenceField(active);
  const favorites=[...active].slice(0,2);const contender=active.filter(f=>!favorites.some(x=>x.id===f.id)).filter(f=>f.age<=27).sort((a,b)=>convergenceScore(b)-convergenceScore(a))[0]??active[2];
  const id=`tournament-grand_convergence-${state.year}-world`;const t:Tournament={id,name:'Grand Convergence',type:'grand_convergence',year:state.year,participantIds:field.map(f=>f.id),matches:[],completed:false};state.tournaments[id]=t;
  const campaign:ConvergenceCampaign={year:state.year,tournamentId:id,status:'preview',participantIds:field.map(f=>f.id),favoriteIds:favorites.map(f=>f.id),contenderId:contender?.id,semifinalistIds:[],finalistIds:[],preNarrative:buildConvergencePreNarrative(state,favorites,contender)};state.seasonJournal.convergenceCampaign=campaign;return campaign;
}
function simulateConvergenceToSemisInPlace(state:WorldState,rng:SeededRng){
  const campaign=prepareConvergenceInPlace(state);if(campaign.status!=='preview')return campaign;const t=state.tournaments[campaign.tournamentId];let field=campaign.participantIds.map(id=>state.fighters[id]).filter(Boolean);
  for(let round=1;round<=3&&field.length>4;round++){const next:Fighter[]=[];for(let i=0;i<field.length;i+=2)next.push(recordConvergenceMatch(state,t,field[i],field[i+1],round,rng));field=next;}
  campaign.semifinalistIds=field.map(f=>f.id);campaign.status='semifinals';
  const important=[...campaign.favoriteIds,...(campaign.contenderId?[campaign.contenderId]:[])];const eliminated=important.find(id=>!campaign.semifinalistIds.includes(id));let shock='';
  if(eliminated){const loss=t.matches.find(m=>(m.fighterAId===eliminated||m.fighterBId===eliminated)&&m.winnerId!==eliminated);if(loss){const winner=state.fighters[loss.winnerId];shock=`${fullName(state,state.fighters[eliminated])} was ${loss.upset?'shockingly ':''}eliminated by ${fullName(state,winner)} in the ${roundLabel(loss.round)}. `;}}
  const remain=important.filter(id=>campaign.semifinalistIds.includes(id)).map(id=>fullName(state,state.fighters[id]));campaign.stageNarrative=`${shock}${remain.length?`${remain.join(' and ')} ${remain.length===1?'remains':'remain'} among the favorites. `:''}The field is down to four.`;
  return campaign;
}
function simulateConvergenceSemifinalInPlace(state:WorldState,index:0|1,rng:SeededRng){
  const campaign=state.seasonJournal.convergenceCampaign??prepareConvergenceInPlace(state);if(campaign.status==='preview')simulateConvergenceToSemisInPlace(state,rng);const t=state.tournaments[campaign.tournamentId];
  const aId=campaign.semifinalistIds[index*2],bId=campaign.semifinalistIds[index*2+1];if(!aId||!bId)return campaign;const existing=t.matches.find(m=>m.round===4&&((m.fighterAId===aId&&m.fighterBId===bId)||(m.fighterAId===bId&&m.fighterBId===aId)));if(!existing)recordConvergenceMatch(state,t,state.fighters[aId],state.fighters[bId],4,rng);
  const semis=t.matches.filter(m=>m.round===4);if(semis.length===2){campaign.finalistIds=semis.map(m=>m.winnerId);campaign.status='final';campaign.stageNarrative=`The semifinals are complete. ${fullName(state,state.fighters[campaign.finalistIds[0]])} will face ${fullName(state,state.fighters[campaign.finalistIds[1]])} for the world title.`;}
  return campaign;
}
function simulateConvergenceFinalInPlace(state:WorldState,rng:SeededRng){
  const campaign=state.seasonJournal.convergenceCampaign??prepareConvergenceInPlace(state);if(campaign.status==='preview')simulateConvergenceToSemisInPlace(state,rng);if(campaign.status==='semifinals'){simulateConvergenceSemifinalInPlace(state,0,rng);simulateConvergenceSemifinalInPlace(state,1,rng);}if(campaign.status==='completed')return campaign;
  const t=state.tournaments[campaign.tournamentId],a=state.fighters[campaign.finalistIds[0]],b=state.fighters[campaign.finalistIds[1]];if(!a||!b)return campaign;const winner=recordConvergenceMatch(state,t,a,b,5,rng);winner.fame+=60;winner.achievements.push({year:state.year,title:'Grand Convergence',category:'tournament',magnitude:5});if(winner.guildId){const g=state.guilds[winner.guildId];g.fame+=25;g.titles++;}const fam=state.families[winner.familyId];fam.reputation=clamp(fam.reputation+6);state.schools[winner.schoolId].worldChampionsProduced++;t.championId=winner.id;t.completed=true;campaign.status='completed';
  const previousWins=Object.values(state.tournaments).filter(x=>x.type==='grand_convergence'&&x.completed&&x.year<state.year&&x.championId===winner.id).sort((x,y)=>y.year-x.year);const last=previousWins[0];campaign.finalNarrative=last?(state.year-last.year===1?`${fullName(state,winner)} defends the crown and wins back-to-back Grand Convergences.`:`${fullName(state,winner)} returns to the throne after ${state.year-last.year} years.`):`${fullName(state,winner)} wins the Grand Convergence for the first time.`;
  state.lastShowcase={kind:'tournament',primaryId:t.id,secondaryId:t.matches.at(-1)?.id};event(state,{importance:5,type:'tournament',title:`${fullName(state,winner)} wins the Grand Convergence`,description:campaign.finalNarrative,entityIds:[winner.id,winner.familyId,winner.guildId??''].filter(Boolean),historical:true});state.phase='grand_contract';return campaign;
}
function runConvergence(state:WorldState,rng:SeededRng){prepareConvergenceInPlace(state);simulateConvergenceToSemisInPlace(state,rng);simulateConvergenceSemifinalInPlace(state,0,rng);simulateConvergenceSemifinalInPlace(state,1,rng);simulateConvergenceFinalInPlace(state,rng);return state.tournaments[state.seasonJournal.convergenceCampaign!.tournamentId];}

export function prepareConvergence(input:WorldState):WorldState{const state=structuredClone(input);prepareConvergenceInPlace(state);recalcRankings(state);refreshNarrativeLayer(state);return state;}
export function simulateConvergenceToSemis(input:WorldState):WorldState{const state=structuredClone(input);simulateConvergenceToSemisInPlace(state,new SeededRng(hashSeed(state.seed,state.year,'convergence','early')));recalcRankings(state);refreshNarrativeLayer(state);return state;}
export function simulateConvergenceSemifinal(input:WorldState,index:0|1):WorldState{const state=structuredClone(input);simulateConvergenceSemifinalInPlace(state,index,new SeededRng(hashSeed(state.seed,state.year,'convergence','semi',index,state.events.length)));recalcRankings(state);refreshNarrativeLayer(state);return state;}
export function simulateConvergenceFinal(input:WorldState):WorldState{const state=structuredClone(input);simulateConvergenceFinalInPlace(state,new SeededRng(hashSeed(state.seed,state.year,'convergence','final',state.events.length)));recalcRankings(state);refreshNarrativeLayer(state);return state;}

function refreshSoulGuilds(state:WorldState){
  for(const g of Object.values(state.guilds)){const majors=(g.relicIds??[]).filter(id=>state.guildRelics[id]?.tier==='major').length;g.soulGuild=majors===3;if(g.soulGuild){g.prestige=Math.max(g.prestige,95);g.powerRating=100;}}
}
function runRelicChallenges(state:WorldState,rng:SeededRng){
  refreshSoulGuilds(state);const challengers=rng.shuffle(Object.values(state.guilds)).slice(0,rng.int(2,4));const used=new Set<string>();
  for(const challenger of challengers){if(used.has(challenger.id))continue;const targets=Object.values(state.guildRelics).filter(r=>r.ownerGuildId!==challenger.id).sort((a,b)=>(b.tier==='major'?20:0)+b.prestigeValue-((a.tier==='major'?20:0)+a.prestigeValue));if(!targets.length)continue;const top=targets.filter(r=>r.tier==='major').slice(0,3);const relic=rng.chance(.55)&&top.length?rng.pick(top):rng.pick(targets);const defender=state.guilds[relic.ownerGuildId];if(!defender||defender.id===challenger.id)continue;
    const a=guildParty(state,challenger.id,4),b=guildParty(state,defender.id,4);if(a.length<4||b.length<4)continue;const battle=simulateTeamBattle(state,a,b,rng);const winner=battle.winner==='a'?challenger:defender;const loser=winner.id===challenger.id?defender:challenger;
    const challengeId=`relic-${state.year}-${Object.keys(state.relicChallenges).length+1}`;
    if(winner.id===challenger.id){defender.relicIds=defender.relicIds.filter(id=>id!==relic.id);challenger.relicIds.push(relic.id);relic.ownerGuildId=challenger.id;relic.ownershipHistory??=[];relic.ownershipHistory.push({year:state.year,guildId:challenger.id,reason:'challenge',challengeId});}winner.prestige=clamp(winner.prestige+(relic.tier==='major'?6:3),15,100);loser.prestige=clamp(loser.prestige-(relic.tier==='major'?3:1),15,100);
    const challenge:RelicChallenge={id:challengeId,year:state.year,relicId:relic.id,challengerGuildId:challenger.id,defenderGuildId:defender.id,challengerFighterIds:a.map(f=>f.id),defenderFighterIds:b.map(f=>f.id),winnerGuildId:winner.id,turns:battle.turns};state.relicChallenges[challenge.id]=challenge;used.add(challenger.id);refreshSoulGuilds(state);state.lastShowcase={kind:'relic_challenge',primaryId:challenge.id};event(state,{importance:relic.tier==='major'?5:3,type:'guild',title:`${winner.name} wins ${relic.name}`,description:`${challenger.name} challenged ${defender.name} in a 4 vs 4 relic battle. ${winner.name} now holds ${relic.name}.`,entityIds:[challenge.id,relic.id,winner.id,loser.id],historical:relic.tier==='major'});
  }refreshSoulGuilds(state);recalcRankings(state);
}
function grandObjective(formatKey:string,stage:number):ContractObjectiveType{
  if(['seven-seals','fallen-star','worldroot'].includes(formatKey))return stage===3?'combat':'exploration';
  if(formatKey==='black-citadel')return stage===1?'rescue':'combat';
  if(formatKey==='moon-beast')return stage===1?'exploration':'combat';
  if(formatKey==='stormspire')return stage===1?'exploration':'combat';
  return 'combat';
}
const grandContractFormats = [
  {key:'wyrm-hunt',name:'The Crown of Wyrms',subtitle:'Three guilds enter the elder-dragon hunting grounds.',description:'A seasonal hunt across volcanic passes ends beneath the wings of an elder wyrm.',threatKind:'dragon' as ThreatKind,stats:['speed','technique','endurance'] as const,stages:['The Ashen Trail','The Broken Eyrie','The Elder Wyrm']},
  {key:'seven-seals',name:'The Labyrinth of Seven Seals',subtitle:'A shifting ruin rewards preparation, nerve and intelligence.',description:'The three qualified guilds descend through a ruin that rearranges itself around every expedition.',threatKind:'ruin' as ThreatKind,stats:['mind','endurance','technique'] as const,stages:['The Shifting Gates','The Hall of Mirrors','The Seventh Seal']},
  {key:'black-citadel',name:'The Siege of the Black Citadel',subtitle:'A fortress contract decided by assault, survival and command.',description:'Guilds race through an occupied fortress before the final assault on its hidden warlord.',threatKind:'bandit' as ThreatKind,stats:['strength','endurance','mind'] as const,stages:['Breach the Outer Wall','The Iron Courtyard','The Warlord Keep']},
  {key:'moon-beast',name:'The Hunt of the Moon Beast',subtitle:'Tracking first. Survival second. The final kill belongs to one guild.',description:'A legendary beast crosses three kingdoms under the winter moon, leaving only one trail.',threatKind:'beast' as ThreatKind,stats:['speed','mind','strength'] as const,stages:['Find the Trail','Survive the White Wood','The Moonlit Hunt']},
  {key:'fallen-star',name:'The Trial of the Fallen Star',subtitle:'Arcane hazards test the finest guilds of the year.',description:'A fallen star opens an unstable magical crater. Three guilds are invited; only one claims the core.',threatKind:'arcane' as ThreatKind,stats:['spirit','mind','endurance'] as const,stages:['The Outer Distortion','The Star Chamber','The Living Core']},
  {key:'demon-gate',name:'The Gate of Cinders',subtitle:'The year ends where the world is thinnest.',description:'A demonic breach must be crossed, sealed and finally destroyed from within.',threatKind:'demon' as ThreatKind,stats:['spirit','strength','technique'] as const,stages:['Cross the Gate','The Burning March','Seal the Rift']},
  {key:'stormspire',name:'The Stormspire Ascent',subtitle:'Three guilds climb. Weather, guardians and altitude remove the weak.',description:'A tower above the cloud line opens once each generation of storms, exposing an ancient prize at its summit.',threatKind:'arcane' as ThreatKind,stats:['speed','spirit','mind'] as const,stages:['The Lightning Stairs','Above the Cloudline','The Storm Crown']},
  {key:'worldroot',name:'The Trial of the Worldroot',subtitle:'An ancient living maze tests force, restraint and survival.',description:'The roots beneath Eryndor awaken and form a living underworld around a legendary heartwood chamber.',threatKind:'beast' as ThreatKind,stats:['endurance','technique','spirit'] as const,stages:['The Tangled Descent','The Living Maze','Heart of the Root']},
];

function guildParty(state:WorldState,guildId:string,count=5){return state.guilds[guildId].fighterIds.map(id=>state.fighters[id]).filter(Boolean).filter(f=>f.status==='guild'&&f.health>30).sort((a,b)=>b.currentPower-a.currentPower||b.fame-a.fame).slice(0,count);}
function guildSeasonScore(state:WorldState,guildId:string,year=state.year){
  let score=0;
  for(const c of Object.values(state.contracts)){
    const attempts=c.attemptHistory.filter(a=>a.year===year&&a.guildId===guildId); score+=attempts.length*2;
    if(c.completedYear===year&&c.completedByGuildId===guildId)score+=10+c.difficulty*5;
  }
  for(const t of Object.values(state.tournaments).filter(t=>t.year===year&&t.completed)){
    const champ=t.championId?state.fighters[t.championId]:undefined;
    if(champ?.guildId===guildId)score+=t.type==='grand_convergence'?32:t.type==='kingdom'?9:0;
    const final=t.matches.at(-1); if(final){const loserId=final.fighterAId===final.winnerId?final.fighterBId:final.fighterAId;const loser=state.fighters[loserId];if(loser?.guildId===guildId)score+=t.type==='grand_convergence'?15:t.type==='kingdom'?4:0;}
    if(t.type==='grand_convergence'){const maxRound=Math.max(0,...t.matches.map(m=>m.round));for(const m of t.matches.filter(m=>m.round===maxRound-1)){for(const id of [m.fighterAId,m.fighterBId])if(state.fighters[id]?.guildId===guildId)score+=4;}}
  }
  const g=state.guilds[guildId];const relicScore=(g.relicIds??[]).reduce((sum,id)=>sum+(state.guildRelics[id]?.prestigeValue??0),0);const relicWins=Object.values(state.relicChallenges??{}).filter(c=>c.year===year&&c.winnerGuildId===guildId).length*6; return Math.round(score+g.powerRating*.08+g.prestige*.04+relicScore+relicWins+(g.soulGuild?30:0));
}
function stageGuildScore(state:WorldState,guildId:string,stat:keyof Fighter['stats'],rng:SeededRng,pressure=0){
  const party=guildParty(state,guildId); if(!party.length)return 0;
  const statAvg=party.reduce((s,f)=>s+f.stats[stat],0)/party.length;
  return Math.round(partyPower(state,party)*.78+statAvg*.22+state.guilds[guildId].prestige*.04+rng.float(-7-pressure,7));
}
function grandStageLog(state:WorldState,guildIds:string[],stageName:string,scores:Record<string,number>,winnerId:string,rng:SeededRng):CombatBeat[]{
  const log:CombatBeat[]=[];let sec=0; const verbs=['presses deeper into the objective','breaks through a dangerous obstacle','takes the lead','loses time under pressure','regroups and advances','finds a decisive opening'];
  log.push({second:0,text:`${stageName} begins. ${guildIds.map(id=>state.guilds[id].name).join(' · ')}`,tone:'system'});
  for(let r=0;r<8;r++){sec+=rng.int(12,28);const gid=guildIds[r%guildIds.length];const party=guildParty(state,gid,4);const actor=party.length?rng.pick(party):undefined;log.push({second:sec,actorId:actor?.id,text:`${state.guilds[gid].name} ${rng.pick(verbs)}${actor?` behind ${fullName(state,actor)}`:''}.`,tone:r%3===0?'critical':r%2===0?'advantage':'neutral'});}
  sec+=rng.int(18,35);const hero=guildParty(state,winnerId,1)[0];log.push({second:sec,actorId:hero?.id,text:`${state.guilds[winnerId].name} finishes ${stageName} in front with a stage score of ${scores[winnerId]}.`,tone:'finish'});return log;
}
function runGrandContract(state:WorldState,rng:SeededRng):GrandContract{
  recalcRankings(state);const ranked=Object.values(state.guilds).map(g=>({g,score:guildSeasonScore(state,g.id)})).sort((a,b)=>b.score-a.score||b.g.prestige-a.g.prestige);const qualified=ranked.slice(0,3).map(x=>x.g.id);const format=grandContractFormats[(state.year-1)%grandContractFormats.length];const id=`grand-contract-${state.year}`;const stages:GrandContractStage[]=[];
  const resolveStage=(guildIds:string[],idx:number,description:string)=>{const runs=Object.fromEntries(guildIds.map(gid=>{const run=simulateContractRun(state,guildParty(state,gid,4),grandObjective(format.key,idx),format.stages[idx-1],67+idx*9,rng);return [gid,run]}));const scores=Object.fromEntries(guildIds.map(gid=>[gid,runs[gid].score]));const order=[...guildIds].sort((a,b)=>scores[b]-scores[a]);return {runs,scores,order,stage:{index:idx,name:format.stages[idx-1],description,guildIds:[...guildIds],scores,leaderGuildId:order[0],combatLog:[],runs} as GrandContractStage};};
  const s1=resolveStage(qualified,1,'All three guilds attempt the objective turn by turn. The lowest score is eliminated.');const third=s1.order[2];s1.stage.eliminatedGuildId=third;stages.push(s1.stage);const finalists=s1.order.slice(0,2);
  const s2=resolveStage(finalists,2,'The surviving guilds continue. Faster completion and remaining HP create final-stage momentum.');stages.push(s2.stage);
  const s3=resolveStage(finalists,3,'The final objective decides the Grand Contract.');for(const gid of finalists)s3.scores[gid]+=Math.round(s2.scores[gid]*.15);s3.stage.scores=s3.scores;const finalOrder=[...finalists].sort((a,b)=>s3.scores[b]-s3.scores[a]);s3.stage.leaderGuildId=finalOrder[0];stages.push(s3.stage);const winner=finalOrder[0],runner=finalOrder[1];
  const grand:GrandContract={id,year:state.year,name:format.name,formatKey:format.key,subtitle:format.subtitle,description:format.description,threatKind:format.threatKind,visualKey:rng.pick(monsterVisuals[format.threatKind]),qualifiedGuildIds:qualified,stages,thirdGuildId:third,runnerUpGuildId:runner,winnerGuildId:winner,completed:true};state.grandContracts[id]=grand;const rewards:[[string,number,number],[string,number,number],[string,number,number]]=[[winner,12,36000],[runner,6,18000],[third,3,9000]];for(const [gid,fame,gold] of rewards){const g=state.guilds[gid];g.fame+=fame;g.gold+=gold;for(const f of guildParty(state,gid,4)){f.fame+=gid===winner?10:gid===runner?5:2;if(gid===winner)f.achievements.push({year:state.year,title:format.name,category:'contract',magnitude:5});}}state.lastShowcase={kind:'grand_contract',primaryId:id};event(state,{importance:5,type:'guild',title:`${state.guilds[winner].name} wins ${format.name}`,description:`The year-end Grand Contract ends with ${state.guilds[winner].name} winning a turn-based final objective over ${state.guilds[runner].name}.`,entityIds:[id,winner,runner,third],historical:true});return grand;
}
function finalizeGuildSeasons(state:WorldState){
  const grand=Object.values(state.grandContracts).find(g=>g.year===state.year);const scores=Object.values(state.guilds).map(g=>({g,score:guildSeasonScore(state,g.id)})).sort((a,b)=>b.score-a.score);const rankDelta=[3,2,1,0,0,-1,-2,-3];
  for(const [rank,item] of scores.entries()){
    const g=item.g;if(g.seasonHistory.some(h=>h.year===state.year))continue;
    const attempts=Object.values(state.contracts).flatMap(c=>c.attemptHistory.filter(a=>a.year===state.year&&a.guildId===g.id));const wins=attempts.filter(a=>a.success);
    let placement:GuildSeasonRecord['grandContractPlacement']='dnq';if(grand?.winnerGuildId===g.id)placement='winner';else if(grand?.runnerUpGuildId===g.id)placement=2;else if(grand?.thirdGuildId===g.id)placement=3;
    let delta=rankDelta[rank]??0;delta+=placement==='winner'?4:placement===2?2:placement===3?0:-1;if(wins.length===0)delta-=1;else if(wins.length>=3)delta+=1;if(g.prestige>78)delta-=1;if(g.prestige<34)delta+=1;
    const old=g.prestige;g.prestige=clamp(g.prestige+delta,15,95);const best=guildParty(state,g.id,10).sort((a,b)=>(b.currentPower+b.fame*.08)-(a.currentPower+a.fame*.08))[0];g.seasonHistory.unshift({year:state.year,guildId:g.id,prestige:g.prestige,prestigeChange:g.prestige-old,seasonScore:item.score,contractsAwarded:attempts.length,contractsResolved:wins.length,bestFighterId:best?.id,grandContractPlacement:placement,grandContractId:grand?.id});
  }recalcRankings(state);
}
function finalizeSchoolSeasons(state:WorldState,year:number,graduates:string[],draft?:DraftClassRecord){
  const junior=Object.values(state.tournaments).find(t=>t.year===year&&t.type==='junior_world');
  const convergence=Object.values(state.tournaments).find(t=>t.year===year&&t.type==='grand_convergence');
  for(const school of Object.values(state.schools)){
    if(school.seasonHistory?.some(h=>h.year===year))continue;
    school.seasonHistory??=[];
    const old=school.prestige;
    const juniorChampionId=junior?.championId&&state.fighters[junior.championId]?.schoolId===school.id?junior.championId:undefined;
    const worldChampionId=convergence?.championId&&state.fighters[convergence.championId]?.schoolId===school.id?convergence.championId:undefined;
    const graduateIds=graduates.filter(id=>state.fighters[id]?.schoolId===school.id);
    const draftPicks=(draft?.picks??[]).filter(p=>state.fighters[p.fighterId]?.schoolId===school.id).length;
    let delta=(juniorChampionId?3:0)+(worldChampionId?5:0)+Math.min(3,draftPicks)-(draftPicks===0?1:0);
    if(school.prestige>90)delta-=1;if(school.prestige<45)delta+=1;
    school.prestige=clamp(school.prestige+delta,30,99);
    const bestStudent=school.studentIds.map(id=>state.fighters[id]).filter(Boolean).sort((a,b)=>b.currentPower-a.currentPower)[0];
    school.seasonHistory.unshift({year,prestige:school.prestige,prestigeChange:school.prestige-old,bestStudentId:bestStudent?.id,juniorChampionId,worldChampionId,graduates:graduateIds.length,guildDraftPicks:draftPicks});
  }
}
function chronicle(state:WorldState){
  const yearEvents=state.events.filter(e=>e.year===state.year);
  recalcRankings(state);
  const power=Object.values(state.fighters).filter(f=>f.powerRank).sort((a,b)=>(a.powerRank??999)-(b.powerRank??999))[0];
  const fame=Object.values(state.fighters).filter(f=>f.fameRank).sort((a,b)=>(a.fameRank??999)-(b.fameRank??999))[0];
  const conv=Object.values(state.tournaments).find(t=>t.year===state.year&&t.type==='grand_convergence');
  const junior=Object.values(state.tournaments).find(t=>t.year===state.year&&t.type==='junior_world');
  const guild=Object.values(state.guilds).sort((a,b)=>(b.seasonHistory.find(h=>h.year===state.year)?.seasonScore??0)-(a.seasonHistory.find(h=>h.year===state.year)?.seasonScore??0))[0];
  const grandContract=Object.values(state.grandContracts).find(g=>g.year===state.year);
  const greatestContract=Object.values(state.contracts).filter(c=>c.completedYear===state.year).sort((a,b)=>b.difficulty-a.difficulty)[0];
  const breakthrough=Object.values(state.fighters).filter(f=>f.status==='guild'&&f.age<=24).sort((a,b)=>b.fame-a.fame||b.currentPower-a.currentPower)[0];
  const greatestWar=Object.values(state.wars).filter(w=>w.yearStarted===state.year||w.events.some(e=>e.includes('wins the decisive')||e.includes('Major battle'))).sort((a,b)=>(b.type==='civil'?2:1)-(a.type==='civil'?2:1))[0];
  const deaths=state.seasonJournal.deathIds;const deathOfYear=deaths.map(id=>state.fighters[id]).filter(Boolean).sort((a,b)=>b.fame-a.fame||b.currentPower-a.currentPower)[0];
  const artifactFound=Object.values(state.artifacts).filter(a=>a.foundYear===state.year).sort((a,b)=>b.powerBonus-a.powerBonus)[0];
  const political=state.seasonJournal.politicalEvents.at(-1)??yearEvents.find(e=>e.type==='war'||(e.type==='kingdom'&&e.importance>=4))?.title;
  state.chronicles.unshift({year:state.year,championId:conv?.championId,juniorChampionId:junior?.championId,powerOneId:power?.id,fameOneId:fame?.id,guildOfYearId:guild?.id,greatestContractId:greatestContract?.id,majorPoliticalEvent:political,breakthroughFighterId:breakthrough?.id,retirements:[...state.seasonJournal.retirementIds],deaths:[...deaths],familyRise:state.seasonJournal.familyRise,familyFall:state.seasonJournal.familyFall,greatestWarId:greatestWar?.id,deathOfYearId:deathOfYear?.id,artifactFoundId:artifactFound?.id,grandContractId:grandContract?.id});
  event(state,{importance:4,type:'system',title:`The Chronicle of Year ${state.year}`,description:`The annals close on Year ${state.year}. ${conv?.championId?`${fullName(state,state.fighters[conv.championId])} stands as World Champion.`:'The Grand Convergence leaves no recorded champion.'}`,entityIds:[conv?.championId??'',guild?.id??''].filter(Boolean),historical:true});
}

export function simulateNextPhase(input:WorldState):WorldState{
  const state=structuredClone(input);const rng=new SeededRng(hashSeed(state.seed,state.year,state.phase,state.events.length));
  if(!state.seasonJournal||state.seasonJournal.year!==state.year)state.seasonJournal={year:state.year,retirementIds:[],deathIds:[],politicalEvents:[]};
  switch(state.phase){
    case 'opening':
      if(state.year>1){reviewFamilies(state,rng);successionAndPolitics(state,rng,true);}refreshRealmTitles(state);refreshSoulGuilds(state);announceFarewellSeasons(state,rng);initializeStorylines(state);
      for(let i=0;i<rng.int(3,5);i++)generateContract(state,rng);recalcRankings(state);event(state,{importance:2,type:'system',title:`Year ${state.year} opens`,description:`Rankings are published, contracts appear on the board and the guilds prepare for a new campaign.`,entityIds:[],historical:false});state.phase='spring';break;
    case 'spring':awardSeasonContracts(state,rng,'spring');successionAndPolitics(state,rng,false);maybeStartForeignWar(state,rng);state.phase='summer';break;
    case 'summer':runKingdomTournaments(state,rng);awardSeasonContracts(state,rng,'summer');state.phase='junior';break;
    case 'junior':runJunior(state,rng);state.phase='autumn';break;
    case 'autumn':for(let i=0;i<rng.int(2,4);i++)generateContract(state,rng);awardSeasonContracts(state,rng,'autumn');successionAndPolitics(state,rng,false);maybeStartForeignWar(state,rng);state.phase='relic_challenge';break;
    case 'relic_challenge':runRelicChallenges(state,rng);state.phase='convergence';break;
    case 'convergence':runConvergence(state,rng);state.phase='grand_contract';break;
    case 'grand_contract':runGrandContract(state,rng);finalizeGuildSeasons(state);state.phase='year_end';break;
    case 'year_end':{
      finalizeGuildSeasons(state);chronicle(state);const endingYear=state.year;const conv=Object.values(state.tournaments).find(t=>t.year===endingYear&&t.type==='grand_convergence');const grand=Object.values(state.grandContracts).find(g=>g.year===endingYear);const guildOfYear=Object.values(state.guilds).sort((a,b)=>(b.seasonHistory.find(h=>h.year===endingYear)?.seasonScore??0)-(a.seasonHistory.find(h=>h.year===endingYear)?.seasonScore??0))[0];
      const offseason=ageAndGraduate(state,rng,endingYear+1);finalizeSchoolSeasons(state,endingYear,offseason.graduates,offseason.draft);const chron=state.chronicles.find(c=>c.year===endingYear);if(chron)chron.retirements=[...offseason.retirements];
      const record:YearEndRecord={year:endingYear,nextYear:endingYear+1,championId:conv?.championId,grandContractId:grand?.id,guildOfYearId:guildOfYear?.id,retirementIds:[...offseason.retirements],deathIds:[...state.seasonJournal.deathIds],newStudentIds:[...offseason.newStudentIds],graduateIds:[...offseason.graduates],draftYear:offseason.draft?.year,familyRise:state.seasonJournal.familyRise,familyFall:state.seasonJournal.familyFall,politicalEvents:[...state.seasonJournal.politicalEvents]};state.yearEndHistory.unshift(record);state.lastShowcase={kind:'year_end',primaryId:String(endingYear)};
      event(state,{importance:4,type:'system',title:`Year ${endingYear} closes`,description:`The Chronicle is sealed. ${offseason.retirements.length} fighters retire, ${offseason.newStudentIds.length} new students enter the schools, and the guilds prepare for Year ${endingYear+1}.`,entityIds:[...(grand?.winnerGuildId?[grand.winnerGuildId]:[])],historical:true});state.year=endingYear+1;state.phase='opening';state.seasonJournal={year:state.year,retirementIds:[],deathIds:[],politicalEvents:[]};break;
    }
  }
  recalcRankings(state);refreshNarrativeLayer(state);return state;
}

export function simulateToYearEnd(input:WorldState):WorldState{
  let state=structuredClone(input);const start=state.year;let guard=0;
  while(state.year===start&&guard++<10)state=simulateNextPhase(state);
  return state;
}
