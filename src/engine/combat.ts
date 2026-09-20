import type { CombatBeat, CombatTurn, ContractObjectiveType, ContractRun, ContractTurn, Fighter, TurnAction, WorldState } from '../data/types';
import { SeededRng } from './rng';

export interface DuelResult {
  winner: Fighter;
  loser: Fighter;
  winProbabilityA: number;
  effectiveA: number;
  effectiveB: number;
  upset: boolean;
  log: CombatBeat[];
  turns: CombatTurn[];
}

const attackNames: Record<Fighter['discipline'], string[]> = {
  sword: ['Cross Cut','Guard Break','Rising Slash','Counter Edge'],
  martial: ['Palm Rush','Sweep Kick','Body Combination','Redirect Strike'],
  wizard: ['Arcane Bolt','Binding Sigil','Star Lance','Force Wave'],
  poison: ['Venom Cut','Smoke Fang','Toxic Needle','Withering Slash'],
  ranger: ['Piercing Shot','Twin Arrow','Marked Shot','Quick Volley'],
  war: ['Crushing Blow','Shield Ram','Iron Swing','Warhammer Arc'],
  shadow: ['Blindside Strike','Phantom Cut','Shadow Step','Silent Fang'],
  mystic: ['Spirit Palm','Seal Break','Astral Pulse','Soul Spear'],
};

function clamp(v:number,min=0,max=100){return Math.max(min,Math.min(max,v));}
function fullName(state:WorldState,f:Fighter){return `${f.firstName} ${state.families[f.familyId]?.name ?? ''}`.trim();}
function hasTrait(f:Fighter,t:string){return (f.personalityTraits??[]).includes(t as any);}

export function elementalModifier(a:Fighter,b:Fighter){
  if(!a.element||!b.element||a.element==='air'||b.element==='air') return 0;
  const beats:Record<string,string>={water:'fire',fire:'plant',plant:'water'};
  return beats[a.element]===b.element?4:beats[b.element]===a.element?-4:0;
}

export function disciplineModifier(a:Fighter,b:Fighter){
  const beats:Record<string,string>={ sword:'wizard', wizard:'war', poison:'war', martial:'poison', ranger:'wizard', shadow:'ranger', war:'martial', mystic:'shadow' };
  return beats[a.discipline]===b.discipline?2:beats[b.discipline]===a.discipline?-2:0;
}

function relicStatBonus(state:WorldState,f:Fighter,stat:keyof Fighter['stats']|'all'|'hp'|'healing'|'contract'){
  if(!f.guildId)return 0; const g=state.guilds[f.guildId]; if(!g)return 0;
  let total=0;
  for(const id of g.relicIds??[]){const r=state.guildRelics?.[id]; if(!r)continue; if(r.bonusStat===stat||r.bonusStat==='all')total+=r.bonusValue;}
  if(g.soulGuild){ if(stat==='hp')total+=35; else if(stat==='healing')total+=12; else if(stat==='contract')total+=10; else total+=10; }
  return total;
}

function artifactBonus(state:WorldState,f:Fighter){return (f.artifactIds??[]).reduce((sum,id)=>sum+(state.artifacts[id]?.powerBonus??0),0);}
function injuryPenalty(f:Fighter){return f.injuries.reduce((s,i)=>s+i.powerPenalty,0);}

export function fighterMaxHp(state:WorldState,f:Fighter){
  const endurance=effectiveStat(state,f,'endurance');
  const soulHp=relicStatBonus(state,f,'hp');
  return Math.round((72+endurance*1.18+f.currentPower*.43+artifactBonus(state,f)*2)*(1+soulHp/100));
}

function effectiveStat(state:WorldState,f:Fighter,key:keyof Fighter['stats']){const raw=f.stats[key]+relicStatBonus(state,f,key);return state.guilds[f.guildId??'']?.soulGuild?100:raw;}
function effectivePower(state:WorldState,a:Fighter,b:Fighter){
  return a.currentPower+artifactBonus(state,a)+elementalModifier(a,b)+disciplineModifier(a,b)-injuryPenalty(a)-a.fatigue*.025+(state.guilds[a.guildId??'']?.soulGuild?12:0);
}

function preFightChance(state:WorldState,a:Fighter,b:Fighter){
  const ae=effectivePower(state,a,b)+(effectiveStat(state,a,'speed')-effectiveStat(state,b,'speed'))*.08;
  const be=effectivePower(state,b,a)+(effectiveStat(state,b,'speed')-effectiveStat(state,a,'speed'))*.08;
  return {ae,be,p:Math.max(.02,Math.min(.98,1/(1+Math.exp(-(ae-be)/7))))};
}

function isHealer(f:Fighter){return f.discipline==='wizard'||f.discipline==='mystic'||f.element==='plant';}
function actionsForTurn(state:WorldState,a:Fighter,b:Fighter,turn:number){
  const edge=effectiveStat(state,a,'speed')-effectiveStat(state,b,'speed');
  if(edge>=20)return 2;
  if(edge>=12&&turn%2===0)return 2;
  if(hasTrait(a,'reckless')&&edge>=8&&turn%3===0)return 2;
  return 1;
}

function damageFor(state:WorldState,a:Fighter,b:Fighter,rng:SeededRng,heavy=false){
  const physical=['sword','martial','war'].includes(a.discipline);
  const arcane=['wizard','mystic'].includes(a.discipline);
  const offense=physical?(effectiveStat(state,a,'strength')*.55+effectiveStat(state,a,'technique')*.45):arcane?(effectiveStat(state,a,'mind')*.55+effectiveStat(state,a,'spirit')*.45):(effectiveStat(state,a,'speed')*.35+effectiveStat(state,a,'technique')*.4+effectiveStat(state,a,'mind')*.25);
  const defense=(effectiveStat(state,b,'endurance')*.65+effectiveStat(state,b,'spirit')*.15+effectiveStat(state,b,'speed')*.2);
  const powerDiff=effectivePower(state,a,b)-effectivePower(state,b,a);
  let dmg=13+offense*.31-defense*.075+a.currentPower*.105+powerDiff*.24+rng.float(-5,5);
  if(heavy)dmg*=1.25;
  if(a.element==='fire')dmg*=1.07;
  if(hasTrait(a,'reckless'))dmg*=1.06; if(hasTrait(a,'ruthless')&&powerDiff>0)dmg*=1.04;
  if(hasTrait(b,'disciplined'))dmg*=.96; if(hasTrait(b,'patient'))dmg*=.98;
  if(state.guilds[a.guildId??'']?.soulGuild)dmg*=1.18;
  return Math.max(8,Math.round(dmg));
}

function healFor(state:WorldState,f:Fighter,rng:SeededRng){
  const base=15+effectiveStat(state,f,'spirit')*.17+effectiveStat(state,f,'mind')*.10+(f.element==='plant'?8:0)+relicStatBonus(state,f,'healing')+(hasTrait(f,'compassionate')?5:0);
  return Math.round(base+rng.float(-3,5));
}

function duelAction(state:WorldState,actor:Fighter,target:Fighter,hp:Record<string,number>,maxHp:Record<string,number>,rng:SeededRng,turn:number):TurnAction{
  const hpPct=hp[actor.id]/maxHp[actor.id];
  const signature=actor.signatureMove;
  const sigChance=.12+(hasTrait(actor,'showman')?.10:0)+(hasTrait(actor,'proud')?.03:0);
  if(signature?.kind==='heal'&&hpPct<.62&&rng.chance(.55)){
    const amount=Math.min(maxHp[actor.id]-hp[actor.id],Math.round(healFor(state,actor,rng)*signature.potency));hp[actor.id]+=amount;
    return {actorId:actor.id,targetId:actor.id,kind:'heal',label:signature.name,text:`${fullName(state,actor)} uses ${signature.name} and restores ${amount} HP.`,healing:amount};
  }
  if(signature?.kind==='guard'&&hpPct<.48&&rng.chance(.42)){
    const amount=Math.min(maxHp[actor.id]-hp[actor.id],Math.round((8+effectiveStat(state,actor,'endurance')*.08)*signature.potency));hp[actor.id]+=amount;
    return {actorId:actor.id,targetId:actor.id,kind:'guard',label:signature.name,text:`${fullName(state,actor)} uses ${signature.name}, steadies the fight and recovers ${amount} HP.`,healing:amount};
  }
  if(isHealer(actor)&&hpPct<.52&&rng.chance((actor.element==='plant'?.62:.45)+(hasTrait(actor,'cautious')?.08:0)+(hasTrait(actor,'compassionate')?.08:0))){
    const amount=Math.min(maxHp[actor.id]-hp[actor.id],healFor(state,actor,rng)); hp[actor.id]+=amount;
    return {actorId:actor.id,targetId:actor.id,kind:'heal',label:actor.element==='plant'?'Verdant Renewal':'Restoration',text:`${fullName(state,actor)} restores ${amount} HP.`,healing:amount};
  }
  const useSignature=!!signature&&['attack','heavy','spell','poison','finisher'].includes(signature.kind)&&rng.chance(sigChance);
  const heavy=useSignature?signature.kind==='heavy'||signature.kind==='finisher':rng.chance(.22+Math.max(0,effectiveStat(state,actor,'strength')-85)*.008);
  let dmg=damageFor(state,actor,target,rng,heavy);
  if(useSignature)dmg=Math.round(dmg*(signature.potency||1.12));
  const critical=rng.chance(Math.max(.05,(effectiveStat(state,actor,'technique')-70)/180)+(hasTrait(actor,'showman')?.03:0)); if(critical)dmg=Math.round(dmg*1.28);
  dmg=Math.min(hp[target.id],dmg); if(turn===1&&dmg>=hp[target.id])dmg=Math.max(0,hp[target.id]-1); hp[target.id]-=dmg;
  const label=useSignature?signature.name:(heavy?`Heavy ${rng.pick(attackNames[actor.discipline])}`:rng.pick(attackNames[actor.discipline]));
  const kind=hp[target.id]<=0?'finisher':useSignature?signature.kind:actor.discipline==='poison'?'poison':actor.discipline==='wizard'?'spell':heavy?'heavy':'attack';
  return {actorId:actor.id,targetId:target.id,kind,label,text:`${fullName(state,actor)} uses ${label} for ${dmg} damage${critical?' (critical)':''}.`,damage:dmg,critical};
}

function turnsToBeatLog(state:WorldState,turns:CombatTurn[]):CombatBeat[]{
  const out:CombatBeat[]=[];let second=0;
  for(const t of turns){out.push({second,text:`TURN ${t.turn}`,tone:'system'});second+=4;for(const a of t.actions){out.push({second,actorId:a.actorId,text:a.text,tone:a.kind==='heal'?'advantage':a.kind==='finisher'?'finish':a.critical?'critical':'neutral'});second+=5;}out.push({second,text:t.summary,tone:'system'});second+=5;}
  return out;
}

export function simulateDuel(state:WorldState,a:Fighter,b:Fighter,rng:SeededRng):DuelResult{
  const {ae,be,p}=preFightChance(state,a,b); const maxHp={[a.id]:fighterMaxHp(state,a),[b.id]:fighterMaxHp(state,b)}; const hp={[a.id]:maxHp[a.id],[b.id]:maxHp[b.id]}; const turns:CombatTurn[]=[];
  let winner:Fighter|undefined;
  for(let turn=1;turn<=10&&!winner;turn++){
    const actions:TurnAction[]=[]; const order=[a,b].sort((x,y)=>effectiveStat(state,y,'speed')-effectiveStat(state,x,'speed')||rng.float(-1,1));
    for(const actor of order){const target=actor.id===a.id?b:a;if(hp[actor.id]<=0||hp[target.id]<=0)continue;const count=actionsForTurn(state,actor,target,turn);for(let n=0;n<count&&hp[target.id]>0;n++)actions.push(duelAction(state,actor,target,hp,maxHp,rng,turn));if(hp[target.id]<=0){winner=actor;break;}}
    if(turn===10&&!winner){winner=(hp[a.id]/maxHp[a.id])>=(hp[b.id]/maxHp[b.id])?a:b;hp[winner.id===a.id?b.id:a.id]=0;actions.push({actorId:winner.id,targetId:winner.id===a.id?b.id:a.id,kind:'finisher',label:'Decision Finish',text:`${fullName(state,winner)} takes the final exchange and closes the fight.`});}
    turns.push({turn,actions,combatants:[a,b].map(f=>({fighterId:f.id,hp:Math.max(0,hp[f.id]),maxHp:maxHp[f.id],defeated:hp[f.id]<=0})),summary:`${fullName(state,a)} ${Math.max(0,hp[a.id])}/${maxHp[a.id]} HP · ${fullName(state,b)} ${Math.max(0,hp[b.id])}/${maxHp[b.id]} HP`});
  }
  winner??=a; const loser=winner.id===a.id?b:a; const favorite=p>=.5?a:b; return {winner,loser,winProbabilityA:p,effectiveA:ae,effectiveB:be,upset:winner.id!==favorite.id&&Math.abs(p-.5)>.08,turns,log:turnsToBeatLog(state,turns)};
}

function partyFrames(state:WorldState,party:Fighter[],hp:Record<string,number>,maxHp:Record<string,number>){return party.map(f=>({fighterId:f.id,hp:Math.max(0,hp[f.id]),maxHp:maxHp[f.id],defeated:hp[f.id]<=0}));}
function contributorFor(state:WorldState,party:Fighter[],keys:Array<keyof Fighter['stats']>){return [...party].filter(f=>f.status!=='dead').sort((a,b)=>keys.reduce((s,k)=>s+effectiveStat(state,b,k),0)-keys.reduce((s,k)=>s+effectiveStat(state,a,k),0))[0];}

export function simulateContractRun(state:WorldState,party:Fighter[],objectiveType:ContractObjectiveType,title:string,threatPower:number,rng:SeededRng):ContractRun{
  const maxHp=Object.fromEntries(party.map(f=>[f.id,fighterMaxHp(state,f)])); const hp={...maxHp}; const turns:ContractTurn[]=[]; let progress=0,enemyMaxHp=Math.round(115+threatPower*4.1),enemyHp=enemyMaxHp,alert=0; let success=false;
  const maxTurns=9;
  for(let turn=1;turn<=maxTurns&&!success;turn++){
    const actions:TurnAction[]=[]; const living=party.filter(f=>hp[f.id]>0); if(!living.length)break;
    if(objectiveType==='combat'){
      for(const actor of [...living].sort((a,b)=>effectiveStat(state,b,'speed')-effectiveStat(state,a,'speed'))){
        if(enemyHp<=0)break;
        if(isHealer(actor)&&hp[actor.id]/maxHp[actor.id]<.45&&rng.chance(.45)){const amt=Math.min(maxHp[actor.id]-hp[actor.id],healFor(state,actor,rng));hp[actor.id]+=amt;actions.push({actorId:actor.id,targetId:actor.id,kind:'heal',label:'Restore',text:`${fullName(state,actor)} heals ${amt} HP.`,healing:amt});continue;}
        const offense=(actor.currentPower+effectiveStat(state,actor,'strength')*.16+effectiveStat(state,actor,'mind')*.1+artifactBonus(state,actor)+relicStatBonus(state,actor,'contract'));
        const useSignature=!!actor.signatureMove&&['attack','heavy','spell','poison','finisher'].includes(actor.signatureMove.kind)&&rng.chance(.11+(hasTrait(actor,'showman')?.08:0));
        let dmg=Math.max(12,Math.round(12+offense*.31-threatPower*.11+rng.float(-5,6))); if(actor.element==='fire')dmg=Math.round(dmg*1.06); if(hasTrait(actor,'reckless'))dmg=Math.round(dmg*1.05); if(useSignature)dmg=Math.round(dmg*actor.signatureMove.potency); if(state.guilds[actor.guildId??'']?.soulGuild)dmg=Math.round(dmg*1.18);dmg=Math.min(enemyHp,dmg);enemyHp-=dmg;const label=useSignature?actor.signatureMove.name:rng.pick(attackNames[actor.discipline]);actions.push({actorId:actor.id,kind:useSignature?actor.signatureMove.kind:actor.discipline==='wizard'?'spell':'attack',label,text:`${fullName(state,actor)} uses ${label} for ${dmg} damage.`,damage:dmg});
      }
      progress=Math.round(100*(1-enemyHp/enemyMaxHp));
      if(enemyHp>0){const target=rng.pick(living);const dmg=Math.max(8,Math.round(15+threatPower*.32-effectiveStat(state,target,'endurance')*.12+rng.float(-4,7)));hp[target.id]=Math.max(0,hp[target.id]-dmg);actions.push({actorId:target.id,targetId:target.id,kind:'objective',label:'Enemy counter',text:`The threat hits ${fullName(state,target)} for ${dmg}.`,damage:dmg});}
      success=enemyHp<=0;
    } else if(objectiveType==='exploration'){
      const hero=contributorFor(state,living,['mind','speed']); const avg=living.reduce((s,f)=>s+effectiveStat(state,f,'mind')+effectiveStat(state,f,'speed'),0)/(living.length*2);const gain=Math.round(8+avg*.105+relicStatBonus(state,hero,'contract')*.5+rng.float(-3,5));progress=Math.min(100,progress+gain);actions.push({actorId:hero.id,kind:'objective',label:'Discovery',text:`${fullName(state,hero)} maps a new route: +${gain}% explored.`,progress:gain});if(rng.chance(.32)){const target=rng.pick(living);const dmg=Math.max(4,Math.round(10+threatPower*.18-effectiveStat(state,target,'endurance')*.08+rng.float(-3,4)));hp[target.id]=Math.max(0,hp[target.id]-dmg);actions.push({actorId:target.id,kind:'objective',label:'Hazard',text:`A hazard costs ${fullName(state,target)} ${dmg} HP.`,damage:dmg});}success=progress>=100;
    } else if(objectiveType==='heist'){
      const hero=contributorFor(state,living,['speed','mind','technique']);const skill=(effectiveStat(state,hero,'speed')+effectiveStat(state,hero,'mind')+effectiveStat(state,hero,'technique'))/3;const gain=Math.round(7+skill*.11+relicStatBonus(state,hero,'contract')*.6+rng.float(-3,5));progress=Math.min(100,progress+gain);const alarmGain=Math.max(2,Math.round(17+threatPower*.12-skill*.12+rng.float(-4,6)));alert=Math.min(100,alert+alarmGain);actions.push({actorId:hero.id,kind:'objective',label:'Infiltration',text:`${fullName(state,hero)} advances the theft by ${gain}% · alert +${alarmGain}.`,progress:gain});if(alert>=100){actions.push({actorId:hero.id,kind:'objective',label:'Alarm',text:'The alarm is fully raised. The guild must withdraw.'});break;}success=progress>=100;
    } else {
      const hero=contributorFor(state,living,progress<50?['speed','mind']:['strength','technique']);const keys=progress<50?['speed','mind'] as const:['strength','technique'] as const;const skill=keys.reduce((s,k)=>s+effectiveStat(state,hero,k),0)/2;const gain=Math.round(8+skill*.10+rng.float(-2,5));progress=Math.min(100,progress+gain);actions.push({actorId:hero.id,kind:'objective',label:progress<55?'Locate':'Extract',text:`${fullName(state,hero)} drives the rescue forward by ${gain}%.`,progress:gain});if(progress>45&&rng.chance(.45)){const target=rng.pick(living);const dmg=Math.max(5,Math.round(11+threatPower*.22-effectiveStat(state,target,'endurance')*.09+rng.float(-3,5)));hp[target.id]=Math.max(0,hp[target.id]-dmg);actions.push({actorId:target.id,kind:'objective',label:'Guard attack',text:`Enemy guards hit ${fullName(state,target)} for ${dmg}.`,damage:dmg});}success=progress>=100;
    }
    turns.push({turn,progress,actions,party:partyFrames(state,party,hp,maxHp),enemyHp:objectiveType==='combat'?Math.max(0,enemyHp):undefined,enemyMaxHp:objectiveType==='combat'?enemyMaxHp:undefined,alert:objectiveType==='heist'?alert:undefined,summary:`Objective ${progress}%${objectiveType==='combat'?` · Enemy ${Math.max(0,enemyHp)}/${enemyMaxHp} HP`:objectiveType==='heist'?` · Alert ${alert}%`:''}`});
  }
  const remaining=party.reduce((s,f)=>s+Math.max(0,hp[f.id])/maxHp[f.id],0)/Math.max(1,party.length);const finishTurn=turns.length;const score=Math.round((success?120:progress)+remaining*25+Math.max(0,10-finishTurn)*3);return {objectiveType,success,turns,finalProgress:progress,finishTurn,score};
}

export function simulateTeamBattle(state:WorldState,teamA:Fighter[],teamB:Fighter[],rng:SeededRng):{winner:'a'|'b';turns:CombatTurn[]} {
  const all=[...teamA,...teamB];const maxHp=Object.fromEntries(all.map(f=>[f.id,fighterMaxHp(state,f)]));const hp={...maxHp};const turns:CombatTurn[]=[];let winner:'a'|'b'|undefined;
  const side=(f:Fighter)=>teamA.some(x=>x.id===f.id)?'a':'b';
  for(let turn=1;turn<=9&&!winner;turn++){
    const actions:TurnAction[]=[];const active=all.filter(f=>hp[f.id]>0).sort((a,b)=>effectiveStat(state,b,'speed')-effectiveStat(state,a,'speed'));
    for(const actor of active){const enemies=(side(actor)==='a'?teamB:teamA).filter(f=>hp[f.id]>0);if(!enemies.length){winner=side(actor);break;}const allies=(side(actor)==='a'?teamA:teamB).filter(f=>hp[f.id]>0);const hurt=allies.sort((x,y)=>hp[x.id]/maxHp[x.id]-hp[y.id]/maxHp[y.id])[0];if(isHealer(actor)&&hurt&&hp[hurt.id]/maxHp[hurt.id]<.42&&rng.chance(.42)){const amt=Math.min(maxHp[hurt.id]-hp[hurt.id],healFor(state,actor,rng));hp[hurt.id]+=amt;actions.push({actorId:actor.id,targetId:hurt.id,kind:'heal',label:'Team Heal',text:`${fullName(state,actor)} heals ${fullName(state,hurt)} for ${amt}.`,healing:amt});continue;}const target=enemies.sort((x,y)=>hp[x.id]-hp[y.id])[0];let dmg=damageFor(state,actor,target,rng,rng.chance(.18));dmg=Math.min(hp[target.id],Math.round(dmg*.82));hp[target.id]-=dmg;actions.push({actorId:actor.id,targetId:target.id,kind:hp[target.id]<=0?'finisher':'attack',label:rng.pick(attackNames[actor.discipline]),text:`${fullName(state,actor)} hits ${fullName(state,target)} for ${dmg}.`,damage:dmg});}
    if(!winner){const aAlive=teamA.some(f=>hp[f.id]>0),bAlive=teamB.some(f=>hp[f.id]>0);if(!aAlive)winner='b';else if(!bAlive)winner='a';}
    if(turn===9&&!winner){const aRatio=teamA.reduce((s,f)=>s+hp[f.id]/maxHp[f.id],0);const bRatio=teamB.reduce((s,f)=>s+hp[f.id]/maxHp[f.id],0);winner=aRatio>=bRatio?'a':'b';}
    turns.push({turn,actions,combatants:all.map(f=>({fighterId:f.id,hp:Math.max(0,hp[f.id]),maxHp:maxHp[f.id],defeated:hp[f.id]<=0})),summary:`Team A ${Math.round(teamA.reduce((s,f)=>s+Math.max(0,hp[f.id])/maxHp[f.id],0)*100/teamA.length)}% · Team B ${Math.round(teamB.reduce((s,f)=>s+Math.max(0,hp[f.id])/maxHp[f.id],0)*100/teamB.length)}%`});
  }
  return {winner:winner??'a',turns};
}

export function contractBattleLog(state:WorldState,party:Fighter[],title:string,threatPower:number,success:boolean,rng:SeededRng){
  const run=simulateContractRun(state,party,'combat',title,threatPower,rng);return turnsToBeatLog(state,run.turns.map(t=>({turn:t.turn,actions:t.actions,combatants:t.party,summary:t.summary})));
}
