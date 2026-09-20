import type { CombatBeat, Fighter, WorldState } from '../data/types';
import { SeededRng } from './rng';

export interface DuelResult {
  winner: Fighter;
  loser: Fighter;
  winProbabilityA: number;
  effectiveA: number;
  effectiveB: number;
  upset: boolean;
  log: CombatBeat[];
}

const beats: Record<string, string[]> = {
  sword: ['presses with a measured blade combination','feints high and cuts low','steps inside with a precise counter','drives forward behind a guarded slash'],
  martial: ['closes distance with a rapid combination','redirects the attack and answers with a palm strike','changes stance and attacks the body','uses footwork to force a bad angle'],
  wizard: ['shapes a focused arcane bolt','raises a ward and answers with a spell','casts a binding sigil across the arena','channels a heavy burst of magic'],
  poison: ['scores a glancing poisoned cut','uses smoke to disguise a fast strike','works patiently toward an exposed opening','coats the next attack with a weakening toxin'],
  ranger: ['creates space and fires','rolls away and answers from range','threads a shot through the guard','uses terrain to gain a clean angle'],
  war: ['absorbs the impact and advances','swings with crushing force','locks the center of the arena down','forces the opponent backward with raw pressure'],
  shadow: ['vanishes from the direct line of attack','appears on the blind side with a fast strike','uses a decoy step to create an opening','breaks rhythm with an unexpected angle'],
  mystic: ['centers their spirit and redirects the attack','answers with a controlled pulse of energy','uses a protective seal to blunt the blow','turns defense into a sudden spiritual strike'],
};

function clamp(v:number,min=0,max=100){return Math.max(min,Math.min(max,v));}
function fullName(state:WorldState,f:Fighter){return `${f.firstName} ${state.families[f.familyId]?.name ?? ''}`.trim();}

export function elementalModifier(a:Fighter,b:Fighter){
  if(!a.element||!b.element||a.element==='air'||b.element==='air') return 0;
  const beats:Record<string,string>={water:'fire',fire:'plant',plant:'water'};
  return beats[a.element]===b.element?4:beats[b.element]===a.element?-4:0;
}

export function disciplineModifier(a:Fighter,b:Fighter){
  const beats:Record<string,string>={ sword:'wizard', wizard:'war', poison:'war', martial:'poison', ranger:'wizard', shadow:'ranger', war:'martial', mystic:'shadow' };
  return beats[a.discipline]===b.discipline?2:beats[b.discipline]===a.discipline?-2:0;
}

function statEdge(a:Fighter,b:Fighter){
  const keyByDiscipline:Record<string,Array<keyof Fighter['stats']>>={
    sword:['technique','strength'], martial:['speed','endurance'], wizard:['mind','spirit'], poison:['technique','mind'],
    ranger:['speed','technique'], war:['strength','endurance'], shadow:['speed','mind'], mystic:['spirit','mind'],
  };
  const keys=keyByDiscipline[a.discipline];
  const aAvg=keys.reduce((s,k)=>s+a.stats[k],0)/keys.length;
  const bAvg=keys.reduce((s,k)=>s+b.stats[k],0)/keys.length;
  return clamp((aAvg-bAvg)*.08,-3,3);
}

function effectivePower(state:WorldState,a:Fighter,b:Fighter,rng:SeededRng){
  const injury=a.injuries.reduce((s,i)=>s+i.powerPenalty,0);
  const artifact=(a.artifactIds??[]).reduce((sum,id)=>sum+(state.artifacts[id]?.powerBonus??0),0);
  const health=(a.health-80)*.025;
  const fatigue=-a.fatigue*.035;
  const form=rng.float(-2.25,2.25);
  return a.currentPower+artifact+elementalModifier(a,b)+disciplineModifier(a,b)+statEdge(a,b)+health+fatigue-injury+form;
}

function addBeat(log:CombatBeat[], second:number, text:string, actorId?:string, tone:CombatBeat['tone']='neutral'){
  log.push({second,text,actorId,tone});
}

export function simulateDuel(state:WorldState,a:Fighter,b:Fighter,rng:SeededRng):DuelResult{
  const aEff=effectivePower(state,a,b,rng);
  const bEff=effectivePower(state,b,a,rng);
  const pA=Math.max(.02,Math.min(.98,1/(1+Math.exp(-(aEff-bEff)/7))));
  const winner=rng.chance(pA)?a:b;
  const loser=winner.id===a.id?b:a;
  const favorite=pA>=.5?a:b;
  const upset=winner.id!==favorite.id && Math.abs(pA-.5)>.08;
  const log:CombatBeat[]=[];
  const duration=rng.int(78,176);
  const names=new Map([[a.id,fullName(state,a)],[b.id,fullName(state,b)]]);
  addBeat(log,0,`${names.get(a.id)} and ${names.get(b.id)} enter the circle.`,undefined,'system');
  if(a.element&&b.element&&a.element!==b.element){
    const mod=elementalModifier(a,b);
    if(mod>0)addBeat(log,8,`${a.element.toUpperCase()} carries an elemental edge over ${b.element}.`,a.id,'advantage');
    else if(mod<0)addBeat(log,8,`${b.element!.toUpperCase()} carries an elemental edge over ${a.element}.`,b.id,'advantage');
  }
  let second=18;
  const exchanges=rng.int(5,8);
  for(let i=0;i<exchanges;i++){
    const actor=rng.chance(.5)?a:b;
    const target=actor.id===a.id?b:a;
    const actorWinning=actor.id===winner.id;
    const roll=rng.next();
    let text=`${names.get(actor.id)} ${rng.pick(beats[actor.discipline])}.`;
    let tone:CombatBeat['tone']='neutral';
    if(roll<.14){text=`${names.get(actor.id)} lands a critical sequence on ${names.get(target.id)}.`;tone='critical';}
    else if(roll<.28){text=`${names.get(target.id)} reads the attack and counters cleanly.`;tone=target.id===winner.id?'advantage':'neutral';}
    else if(actorWinning&&roll>.72){text=`${names.get(actor.id)} takes control of the tempo.`;tone='advantage';}
    addBeat(log,second,text,actor.id,tone);
    second+=rng.int(11,22);
  }
  if(upset)addBeat(log,Math.max(second,duration-18),`${names.get(winner.id)} is threatening a major upset.`,winner.id,'critical');
  addBeat(log,duration,`${names.get(winner.id)} finds the decisive opening. ${names.get(loser.id)} cannot recover.`,winner.id,'finish');
  addBeat(log,duration+4,`${names.get(winner.id)} wins.`,winner.id,'system');
  return {winner,loser,winProbabilityA:pA,effectiveA:aEff,effectiveB:bEff,upset,log};
}

export function contractBattleLog(state:WorldState, party:Fighter[], title:string, threatPower:number, success:boolean, rng:SeededRng):CombatBeat[]{
  const log:CombatBeat[]=[];
  const names=party.map(f=>fullName(state,f));
  addBeat(log,0,`${names.join(', ')} begin the expedition: ${title}.`,undefined,'system');
  let second=15;
  for(let i=0;i<Math.min(7,party.length+4);i++){
    const actor=party[i%party.length];
    const risky=threatPower>actor.currentPower+rng.int(0,7);
    if(risky)addBeat(log,second,`${fullName(state,actor)} is driven back by the threat.`,actor.id,'danger');
    else addBeat(log,second,`${fullName(state,actor)} ${rng.pick(beats[actor.discipline])}.`,actor.id,'advantage');
    second+=rng.int(12,24);
  }
  if(success)addBeat(log,second,`The guild breaks the final resistance. ${title} is completed.`,party[0]?.id,'finish');
  else addBeat(log,second,`The expedition loses momentum and orders a retreat.`,undefined,'danger');
  return log;
}
