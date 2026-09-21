import type { ContractObjectiveType, DisputedProvince, GuildRelic, SaveSlotMeta, ThreatKind, WorldState } from '../data/types';
import { artifactSeeds, monsterVisuals } from '../data/artifacts';
import { disputedProvinceSeeds, guildRelicSeeds } from '../data/relics';
import { portraitFor } from '../data/portraits';
import { powerForDevelopmentAge } from '../engine/development';
import type { DevelopmentPath } from '../data/types';
import { fighterLegacyScore } from '../engine/selectors';
import { generatePersonality, guildDoctrineById, houseFlavor, schoolPhilosophy } from '../data/personality';
import { hashSeed, SeededRng } from '../engine/rng';
import { refreshNarrativeLayer, initializeStorylines } from '../engine/story';

const DB_NAME = 'fantasy-chronicle-db';
const DB_VERSION = 1;
const STORE = 'saves';


function threatKindFor(title:string):ThreatKind {
  const t=title.toLowerCase();
  if(t.includes('dragon')||t.includes('wyrm')||t.includes('wyvern'))return 'dragon';
  if(t.includes('marsh')||t.includes('beast')||t.includes('orchard'))return 'beast';
  if(t.includes('tower')||t.includes('king')||t.includes('tomb'))return 'undead';
  if(t.includes('vault')||t.includes('magus')||t.includes('rift'))return 'arcane';
  if(t.includes('witness')||t.includes('heir'))return 'assassin';
  if(t.includes('caravan')||t.includes('road')||t.includes('raider'))return 'bandit';
  return 'ruin';
}

function migrateState(state:WorldState):WorldState {
  const next=structuredClone(state) as WorldState;
  next.version=101;
  if((next.phase as string)==='chronicle') next.phase='year_end';
  next.artifacts ??= Object.fromEntries(artifactSeeds.map(a=>[a.id,{...a}]));
  next.draftHistory ??= [];
  next.grandContracts ??= {};
  next.yearEndHistory ??= [];
  next.storylines ??= []; next.iconicMoments ??= [];
  for(const g of Object.values(next.guilds)){
    g.prestige ??= Math.max(20,Math.min(85,50 + (g.fameRank ? (9-g.fameRank)*3 : 0)));
    g.prestigeRank ??= 0;
    g.seasonHistory ??= [];
    g.relicIds ??= [];
    g.badgeKey ??= `/assets/guilds/${g.id}.svg`;
    g.soulGuild ??= false;
    const doctrine=guildDoctrineById[g.id]??{doctrine:'A pragmatic guild that adapts to circumstance.',riskTolerance:55,casualtyTolerance:45,preferredObjectives:['combat'] as any};
    g.doctrine ??= doctrine.doctrine; g.riskTolerance ??= doctrine.riskTolerance; g.casualtyTolerance ??= doctrine.casualtyTolerance; g.preferredObjectives ??= doctrine.preferredObjectives;
  }
  next.seasonJournal ??= {year:next.year,retirementIds:[],deathIds:[],politicalEvents:[]};
  if(next.seasonJournal.year!==next.year)next.seasonJournal={year:next.year,retirementIds:[],deathIds:[],politicalEvents:[]};
  Object.values(next.guilds).sort((a,b)=>b.prestige-a.prestige).forEach((g,i)=>g.prestigeRank=i+1);
  const paths:DevelopmentPath[]=['young_warrior','wise_learner','steady_hand','late_bloomer','long_prime'];
  for(const f of Object.values(next.fighters)) {
    f.artifactIds ??= [];
    f.portraitKey = portraitFor(f.kingdomId,f.rarity,f.portraitSeed);
    if(!f.personalityTraits?.length||!f.ambition||!f.temperament||!f.signatureMove){const prng=new SeededRng(hashSeed(next.seed,f.id,'personality-v9'));const p=generatePersonality(prng,f.discipline,f.alignment);f.personalityTraits=p.traits;f.ambition=p.ambition;f.temperament=p.temperament;f.signatureMove=p.signatureMove;}
    f.relationshipScores ??= {};
    if(!f.developmentPath){
      const ranked=paths.map(path=>({path,delta:Math.abs(powerForDevelopmentAge(f.peakPower,f.age,path,0)-f.currentPower)})).sort((a,b)=>a.delta-b.delta);
      f.developmentPath=ranked[0].path;
    }
    const base=powerForDevelopmentAge(f.peakPower,f.age,f.developmentPath,0);
    f.developmentVariance ??= Math.max(-2,Math.min(2,f.currentPower-base));
    f.powerHistory ??= [{year:next.year,age:f.age,power:f.currentPower}];
    if((f.status==='retired'||f.status==='dead')&&!f.hallOfLegendsYear&&fighterLegacyScore(next,f)>=260)f.hallOfLegendsYear=f.farewellSeason??next.year;
  }
  for(const family of Object.values(next.families)){
    family.relationScores ??= {};
    family.crestKey ??= `/assets/families/${family.kingdomId}/${family.id}.svg`; const hf=houseFlavor(family.type); family.houseTrait ??= hf.trait; family.houseMotto ??= hf.motto;
  }
  for(const kingdom of Object.values(next.kingdoms)){
    const ids=kingdom.familyIds;
    for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
      const a=next.families[ids[i]],b=next.families[ids[j]];if(!a||!b)continue;
      if(a.relationScores[b.id]===undefined){const raw=((next.seed + i*37 + j*53 + ids[i].length*11)%41)-20;a.relationScores[b.id]=raw;b.relationScores[a.id]=raw;}
    }
  }
  for(const school of Object.values(next.schools)){
    school.badgeKey ??= `/assets/schools/${school.id}.svg`;
    school.seasonHistory ??= []; const sf=schoolPhilosophy(school.discipline); school.philosophy ??= sf.philosophy; school.trainingFocus ??= sf.focus;
  }
  for(const k of Object.values(next.kingdoms)) {
    k.flagKey ??= `/assets/flags/${k.id}.svg`;
    k.rulerHistory ??= [{ startYear: 1, rulerName: k.kingName, familyId: k.rulerFamilyId, accession: 'founding', note: 'Lineage reconstructed when this save was upgraded to Chronicle v1.01.' }];
  }
  let visualIndex=0;
  for(const c of Object.values(next.contracts)){
    c.threatKind ??= threatKindFor(c.title);
    const visuals=monsterVisuals[c.threatKind]; c.visualKey ??= visuals[visualIndex++%visuals.length];
    if(!c.objectiveType){const t=c.title.toLowerCase();c.objectiveType=(t.includes('steal')||t.includes('witness')||t.includes('caravan'))?'heist':(t.includes('missing')||t.includes('defend')||t.includes('protect'))?'rescue':(t.includes('vault')||t.includes('orchard')||t.includes('rift'))?'exploration':'combat';}
    for(const [i,a] of c.attemptHistory.entries()){a.objectiveType??=c.objectiveType;a.phase??=(i%3===0?'spring':i%3===1?'summer':'autumn');}
  }
  next.relicChallenges ??= {};
  if(!next.disputedProvinces||!Object.keys(next.disputedProvinces).length){
    next.disputedProvinces={};const kingdomIds=Object.keys(next.kingdoms);for(const k of Object.values(next.kingdoms))k.disputedProvinceIds=[];
    disputedProvinceSeeds.forEach((seed,i)=>{const [id,name,type]=seed;const ownerKingdomId=kingdomIds[Math.floor(i/2)%kingdomIds.length];const province:DisputedProvince={id,name,type,ownerKingdomId,originalOwnerKingdomId:ownerKingdomId,history:[]};next.disputedProvinces[id]=province;next.kingdoms[ownerKingdomId].disputedProvinceIds.push(id);});
  }
  if(!next.guildRelics||!Object.keys(next.guildRelics).length){
    next.guildRelics={};const guilds=Object.values(next.guilds);for(const g of guilds)g.relicIds=[];
    guildRelicSeeds.forEach((seed,i)=>{const owner=guilds[i%guilds.length];const relic:GuildRelic={...seed,ownerGuildId:owner.id,ownershipHistory:[{year:1,guildId:owner.id,reason:'migration'}]};next.guildRelics[relic.id]=relic;owner.relicIds.push(relic.id);});
  }
  for(const relic of Object.values(next.guildRelics)){
    if(!relic.ownershipHistory?.length){
      const challenges=Object.values(next.relicChallenges??{}).filter(c=>c.relicId===relic.id).sort((a,b)=>a.year-b.year);
      const firstOwner=challenges[0]?.defenderGuildId??relic.ownerGuildId;
      relic.ownershipHistory=[{year:1,guildId:firstOwner,reason:'migration'}];
      for(const c of challenges){if(c.winnerGuildId===c.challengerGuildId&&relic.ownershipHistory.at(-1)?.guildId!==c.winnerGuildId)relic.ownershipHistory.push({year:c.year,guildId:c.winnerGuildId,reason:'challenge',challengeId:c.id});}
      if(relic.ownershipHistory.at(-1)?.guildId!==relic.ownerGuildId)relic.ownershipHistory.push({year:next.year,guildId:relic.ownerGuildId,reason:'migration'});
    }
  }
  for(const g of Object.values(next.guilds)){const majors=(g.relicIds??[]).filter(id=>next.guildRelics[id]?.tier==='major').length;g.soulGuild=majors===3;if(g.soulGuild)g.prestige=Math.max(g.prestige,95);}
  const rewardContracts=Object.values(next.contracts).filter(c=>c.status==='open'&&c.difficulty>=5&&!c.artifactRewardId).sort((a,b)=>b.difficulty-a.difficulty).slice(0,4);
  const freeArtifacts=Object.values(next.artifacts).filter(a=>!a.holderId&&!a.contractId);
  rewardContracts.forEach((c,i)=>{const a=freeArtifacts[i];if(a){c.artifactRewardId=a.id;a.contractId=c.id;}});
  initializeStorylines(next);refreshNarrativeLayer(next);
  return next;
}

interface StoredSave {
  slot: 1 | 2 | 3;
  name: string;
  updatedAt: string;
  state: WorldState;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'slot' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveGame(slot: 1 | 2 | 3, state: WorldState, name = `Chronicle ${slot}`): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put({ slot, name, updatedAt: new Date().toISOString(), state } satisfies StoredSave);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadGame(slot: 1 | 2 | 3): Promise<WorldState | undefined> {
  const db = await openDb();
  const value = await new Promise<StoredSave | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(slot);
    req.onsuccess = () => resolve(req.result as StoredSave | undefined);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return value?.state ? migrateState(value.state) : undefined;
}

export async function listSaveSlots(): Promise<SaveSlotMeta[]> {
  const db = await openDb();
  const values = await new Promise<StoredSave[]>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result as StoredSave[]);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return values.map(v => ({ slot: v.slot, name: v.name, year: v.state.year, updatedAt: v.updatedAt, seed: v.state.seed })).sort((a,b)=>a.slot-b.slot);
}

export async function deleteSave(slot: 1 | 2 | 3): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(slot);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
