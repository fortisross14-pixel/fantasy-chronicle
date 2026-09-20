import type { ContractObjectiveType, Discipline, FamilyType, FighterAmbition, PersonalityTrait, SignatureMove, Temperament } from './types';
import type { SeededRng } from '../engine/rng';

export const traitLabels:Record<PersonalityTrait,string>={
  ambitious:'Ambitious',loyal:'Loyal',proud:'Proud',cautious:'Cautious',reckless:'Reckless',compassionate:'Compassionate',ruthless:'Ruthless',patient:'Patient',disciplined:'Disciplined',showman:'Showman',stoic:'Stoic',curious:'Curious'
};
export const ambitionLabels:Record<FighterAmbition,string>={
  become_world_champion:'Become World Champion',complete_mythic_contract:'Complete a Mythic Contract',win_relic_glory:'Win glory through a Major Relic',honor_family:'Raise the family name',protect_kingdom:'Become a hero of the kingdom',surpass_rival:'Surpass a defining rival',become_legend:'Enter the Hall of Legends',seek_knowledge:'Master the deepest secrets of the discipline'
};
export const temperamentLabels:Record<Temperament,string>={calm:'Calm',fiery:'Fiery',calculating:'Calculating',fearless:'Fearless',reserved:'Reserved',mercurial:'Mercurial'};

const disciplineTraits:Record<Discipline,PersonalityTrait[]>={
  sword:['proud','disciplined','ambitious','patient'],martial:['disciplined','stoic','compassionate','patient'],wizard:['curious','patient','ambitious','cautious'],poison:['patient','ruthless','cautious','ambitious'],ranger:['cautious','loyal','curious','stoic'],war:['loyal','stoic','disciplined','reckless'],shadow:['cautious','patient','ruthless','ambitious'],mystic:['compassionate','patient','curious','stoic']
};
const allTraits:PersonalityTrait[]=['ambitious','loyal','proud','cautious','reckless','compassionate','ruthless','patient','disciplined','showman','stoic','curious'];
const ambitions:FighterAmbition[]=['become_world_champion','complete_mythic_contract','win_relic_glory','honor_family','protect_kingdom','surpass_rival','become_legend','seek_knowledge'];
const temperaments:Temperament[]=['calm','fiery','calculating','fearless','reserved','mercurial'];

export const signatureMovePools:Record<Discipline,SignatureMove[]>={
  sword:[
    {name:'Moonlit Draw',kind:'heavy',description:'A single precise cut released from stillness.',potency:1.18},
    {name:'Sevenfold Edge',kind:'attack',description:'A rapid chain of disciplined sword strikes.',potency:1.12},
    {name:'Kingsplitter',kind:'finisher',description:'A brutal downward blow reserved for a weakened foe.',potency:1.22},
  ],
  martial:[
    {name:'Empty Palm',kind:'attack',description:'Redirects momentum into a compact counterstrike.',potency:1.13},
    {name:'Heaven Step',kind:'heavy',description:'A sudden aerial combination built on superior speed.',potency:1.17},
    {name:'Iron Breath',kind:'guard',description:'A disciplined stance that absorbs punishment and resets rhythm.',potency:1.08},
  ],
  wizard:[
    {name:'Starfall Lance',kind:'spell',description:'A concentrated arcane strike built for overwhelming burst.',potency:1.2},
    {name:'Mirror Ward',kind:'guard',description:'A defensive spell that turns force aside.',potency:1.08},
    {name:'Astral Mend',kind:'heal',description:'A costly restorative spell used instead of attacking.',potency:1.18},
  ],
  poison:[
    {name:'Black Lotus',kind:'poison',description:'A precise poisoned cut designed to weaken stronger enemies.',potency:1.17},
    {name:'Serpent Kiss',kind:'attack',description:'A quick puncture followed by a retreat before retaliation.',potency:1.12},
    {name:'Night Venom',kind:'heavy',description:'A risky full-commitment strike coated in concentrated toxin.',potency:1.19},
  ],
  ranger:[
    {name:'Falcon Mark',kind:'attack',description:'A carefully aimed shot that punishes exposed defenses.',potency:1.15},
    {name:'Twin Comet',kind:'heavy',description:'Two arrows released almost simultaneously.',potency:1.18},
    {name:'Ghost Trail',kind:'guard',description:'Movement and concealment used to deny a clean target.',potency:1.08},
  ],
  war:[
    {name:'Gatebreaker',kind:'heavy',description:'A crushing strike built around raw strength and mass.',potency:1.22},
    {name:'Iron Wall',kind:'guard',description:'A defensive posture that turns endurance into survival.',potency:1.1},
    {name:'Bannerfall',kind:'finisher',description:'A decisive finishing blow meant to break morale as well as body.',potency:1.18},
  ],
  shadow:[
    {name:'Mirror Step',kind:'attack',description:'The fighter disappears from the obvious line and strikes from an angle.',potency:1.18},
    {name:'Silent Fang',kind:'heavy',description:'A committed ambush attack before the opponent can reset.',potency:1.2},
    {name:'Vanishing Guard',kind:'guard',description:'Evasion replaces blocking; the attacker finds empty space.',potency:1.08},
  ],
  mystic:[
    {name:'Soul Thread',kind:'spell',description:'A focused spirit strike that ignores brute-force defenses.',potency:1.16},
    {name:'Still Water',kind:'heal',description:'A meditative restoration that trades offense for recovery.',potency:1.18},
    {name:'Seal of Silence',kind:'guard',description:'A suppressive ward used to blunt an opponent’s strongest sequence.',potency:1.08},
  ],
};

export function generatePersonality(rng:SeededRng,discipline:Discipline,alignment?:'good'|'evil'){
  const favored=(disciplineTraits[discipline]??[]).filter((x):x is PersonalityTrait=>allTraits.includes(x as PersonalityTrait));
  const first=rng.pick(favored.length?favored:allTraits);
  let second=rng.pick(allTraits.filter(t=>t!==first));
  if(alignment==='good'&&rng.chance(.35))second=rng.pick(['loyal','compassionate','disciplined'] as PersonalityTrait[]);
  if(alignment==='evil'&&rng.chance(.35))second=rng.pick(['ambitious','ruthless','proud'] as PersonalityTrait[]);
  const third=rng.chance(.38)?rng.pick(allTraits.filter(t=>t!==first&&t!==second)):undefined;
  const traits=[first,second,...(third?[third]:[])];
  const ambition=rng.pick(ambitions);
  const temperament=rng.pick(temperaments);
  const signatureMove=rng.pick(signatureMovePools[discipline]);
  return {traits,ambition,temperament,signatureMove};
}

export const guildDoctrineById:Record<string,{doctrine:string;riskTolerance:number;casualtyTolerance:number;preferredObjectives:ContractObjectiveType[]}>={
  dawnforge:{doctrine:'Seek visible victories. Dawnforge prefers direct combat, dangerous beasts and heroic interventions.',riskTolerance:78,casualtyTolerance:58,preferredObjectives:['combat','rescue']},
  tidewatch:{doctrine:'Protect people first. Tidewatch values rescue, defense and survival over spectacular risk.',riskTolerance:40,casualtyTolerance:25,preferredObjectives:['rescue','exploration']},
  'verdant-wardens':{doctrine:'Endure, restore and outlast. The Wardens favor exploration, monster control and healers.',riskTolerance:52,casualtyTolerance:30,preferredObjectives:['exploration','combat','rescue']},
  'skybound-concord':{doctrine:'Mobility solves problems. Skybound favors speed, scouting and flexible objectives.',riskTolerance:60,casualtyTolerance:38,preferredObjectives:['exploration','heist','rescue']},
  skybound:{doctrine:'Mobility solves problems. Skybound favors speed, scouting and flexible objectives.',riskTolerance:60,casualtyTolerance:38,preferredObjectives:['exploration','heist','rescue']},
  'ashen-hand':{doctrine:'Power must be demonstrated. The Ashen Hand seeks brutal combat and high-prestige targets.',riskTolerance:86,casualtyTolerance:72,preferredObjectives:['combat','heist']},
  'drowned-court':{doctrine:'Patience before violence. The Court favors manipulation, theft and carefully chosen fights.',riskTolerance:48,casualtyTolerance:40,preferredObjectives:['heist','exploration']},
  'black-briar':{doctrine:'Control the field before striking. Black Briar favors poison, relics and attritional contracts.',riskTolerance:67,casualtyTolerance:50,preferredObjectives:['heist','combat','exploration']},
  'night-tempest':{doctrine:'Chaos is opportunity. Night Tempest accepts volatile contracts and challenges rivals often.',riskTolerance:92,casualtyTolerance:68,preferredObjectives:['heist','combat']},
};

export function schoolPhilosophy(discipline:Discipline){
  const m:Record<Discipline,[string,string]>={
    sword:['Perfect one movement until it survives pressure.','Technique, timing and decisive finishes'],
    martial:['The body becomes reliable through repetition and control.','Speed, spirit and endurance'],
    wizard:['Understanding creates power before power creates victory.','Mind, spirit and spell preparation'],
    poison:['Win the fight before the opponent understands the danger.','Technique, mind and status control'],
    ranger:['Distance, awareness and position decide survival.','Speed, technique and scouting'],
    war:['Hold ground, break lines and remain standing.','Strength, endurance and group battle'],
    shadow:['Information and timing are weapons.','Speed, mind and first-strike advantage'],
    mystic:['Control oneself before trying to control the world.','Spirit, mind and restoration'],
  };return {philosophy:m[discipline][0],focus:m[discipline][1]};
}

export function houseFlavor(type:FamilyType){
  const map:Record<FamilyType,[string,string[]]>={
    ruling:['Dynastic',['The crown remembers loyalty.','A throne is held every day, not inherited once.']],
    noble:['Proud',['Honor is leverage.','Power without recognition is unfinished work.']],
    commercial:['Mercantile',['Every road has a price.','Coin travels farther than cavalry.']],
    religious:['Devout',['Legitimacy begins with belief.','The sacred outlives the crown.']],
    military:['Martial',['Service earns authority.','A border survives because someone stands on it.']],
    scholarly:['Learned',['Knowledge compounds across generations.','A wise house wins before swords leave their sheaths.']],
    common:['Adaptive',['Rise by surviving.','No house is ordinary forever.']],
  };return {trait:map[type][0],motto:map[type][1][0]};
}
