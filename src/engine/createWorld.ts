import { guildSeeds, kingdomSeeds, legacyContractSeeds } from '../data/seedData';
import { artifactSeeds, monsterVisuals } from '../data/artifacts';
import { disputedProvinceSeeds, guildRelicSeeds } from '../data/relics';
import type { Artifact, Contract, DisputedProvince, Family, Fighter, Guild, GuildRelic, Kingdom, Rarity, School, Stats, ThreatKind, WorldState } from '../data/types';
import { hashSeed, SeededRng } from './rng';
import { assignUniqueActiveElitePortraits, portraitFor } from '../data/portraits';
import { chooseDevelopmentPath, powerForDevelopmentAge, recordPowerHistory, retirementAgeFor } from './development';
import { generatePersonality, guildDoctrineById, houseFlavor, schoolPhilosophy } from '../data/personality';
import { refreshNarrativeLayer, initializeStorylines } from './story';

const rarityRanges: Record<Rarity, [number, number]> = {
  common: [55, 69], uncommon: [70, 77], rare: [78, 84], epic: [85, 89], legend: [90, 95], generational: [96, 100],
};

const familyBase: Record<Family['type'], [number, number]> = {
  ruling: [78, 92], noble: [68, 88], commercial: [62, 91], religious: [65, 88], military: [65, 88], scholarly: [62, 86], common: [28, 67],
};

const disciplineWeights: Record<Fighter['discipline'], Array<keyof Stats>> = {
  sword: ['technique', 'strength'], martial: ['speed', 'spirit', 'endurance'], wizard: ['mind', 'spirit'], poison: ['technique', 'mind'],
  ranger: ['speed', 'technique'], war: ['strength', 'endurance'], shadow: ['speed', 'mind'], mystic: ['spirit', 'mind'],
};

function idify(...parts: string[]) { return parts.join('-').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
function clamp(v: number, min = 0, max = 100) { return Math.max(min, Math.min(max, Math.round(v))); }

function nameFor(rng: SeededRng, kingdom: typeof kingdomSeeds[number], surname: string) {
  const pool = rng.chance(0.48) ? kingdom.femaleNames : kingdom.maleNames;
  return `${rng.pick(pool)} ${surname}`;
}

function generateStats(rng: SeededRng, power: number, discipline: Fighter['discipline']): Stats {
  const keys: Array<keyof Stats> = ['strength', 'speed', 'technique', 'mind', 'spirit', 'endurance'];
  const favored = new Set(disciplineWeights[discipline]);
  const stats = {} as Stats;
  for (const key of keys) {
    stats[key] = clamp(power + rng.int(favored.has(key) ? -2 : -10, favored.has(key) ? 8 : 4), 40, 100);
  }
  return stats;
}

function makeFighter(opts: {
  id: string; rng: SeededRng; kingdom: typeof kingdomSeeds[number]; family: Family; school: School; rarity: Rarity;
  age: number; status: Fighter['status']; schoolYear?: 1|2|3|4|5; guild?: Guild;
}): Fighter {
  const [lo, hi] = rarityRanges[opts.rarity];
  const peakPower = opts.rng.int(lo, hi);
  const developmentPath = chooseDevelopmentPath(opts.rng);
  const developmentVariance = opts.rng.int(-1, 1);
  const currentPower = powerForDevelopmentAge(peakPower, opts.age, developmentPath, developmentVariance);
  const portraitSeed = opts.rng.int(1, 2_000_000_000);
  const personality = generatePersonality(opts.rng, opts.school.discipline, opts.guild?.alignment);
  return {
    id: opts.id,
    firstName: nameFor(opts.rng, opts.kingdom, '').trim(),
    familyId: opts.family.id,
    kingdomId: opts.kingdom.id,
    schoolId: opts.school.id,
    guildId: opts.guild?.id,
    alignment: opts.guild?.alignment,
    element: opts.guild?.element,
    discipline: opts.school.discipline,
    age: opts.age,
    schoolYear: opts.schoolYear,
    rarity: opts.rarity,
    peakPower,
    currentPower,
    developmentPath,
    developmentVariance,
    powerHistory: [{ year: 1, age: opts.age, power: currentPower }],
    personalityTraits: personality.traits, ambition: personality.ambition, temperament: personality.temperament, signatureMove: personality.signatureMove, relationshipScores: {},
    stats: generateStats(opts.rng, currentPower, opts.school.discipline),
    fame: opts.status === 'guild' ? Math.max(8, currentPower - 50 + opts.rng.int(0, 25)) : opts.status === 'wanderer' ? opts.rng.int(2, 18) : opts.rng.int(0, 6),
    health: 100,
    fatigue: 0,
    injuries: [],
    status: opts.status,
    portraitSeed,
    portraitKey: portraitFor(opts.kingdom.id, opts.rarity, portraitSeed),
    retirementAge: retirementAgeFor(developmentPath, opts.rng),
    careerWins: opts.status === 'guild' ? opts.rng.int(2, 40) : 0,
    careerLosses: opts.status === 'guild' ? opts.rng.int(0, 16) : 0,
    achievements: [],
    artifactIds: [],
    joinedGuildYear: opts.status === 'guild' ? -opts.rng.int(0, Math.max(0, opts.age - 22)) : undefined,
  };
}

export function createWorld(seed = Math.floor(Date.now() % 2_000_000_000)): WorldState {
  const rng = new SeededRng(seed);
  const kingdoms: Record<string, Kingdom> = {};
  const families: Record<string, Family> = {};
  const schools: Record<string, School> = {};
  const guilds: Record<string, Guild> = {};
  const fighters: Record<string, Fighter> = {};
  const contracts: Record<string, Contract> = {};
  const artifacts: Record<string, Artifact> = Object.fromEntries(artifactSeeds.map(a => [a.id, {...a}]));

  for (const gs of guildSeeds) {
    const doctrine=guildDoctrineById[gs.id];
    guilds[gs.id] = {
      ...gs, doctrine:doctrine.doctrine, riskTolerance:doctrine.riskTolerance, casualtyTolerance:doctrine.casualtyTolerance, preferredObjectives:doctrine.preferredObjectives, fighterIds: [], maxRoster: 10, powerRating: 0, fame: rng.int(45, 75), prestige: rng.int(42, 68), gold: rng.int(12000, 40000),
      powerRank: 0, fameRank: 0, prestigeRank: 0, goldRank: 0, titles: rng.int(0, 4), seasonHistory: [], relicIds: [], soulGuild: false, badgeKey: `/assets/guilds/${gs.id}.svg`,
    };
  }

  for (const ks of kingdomSeeds) {
    const familyIds: string[] = [];
    const schoolIds: string[] = [];
    for (const fs of ks.families) {
      const id = idify(ks.id, fs.name);
      const [lo, hi] = familyBase[fs.type];
      const surname = fs.name;
      const isRuling = fs.type === 'ruling';
      const leaderName = isRuling ? ks.king : nameFor(rng, ks, surname);
      const heirName = isRuling ? ks.heir : nameFor(rng, ks, surname);
      families[id] = {
        id, kingdomId: ks.id, name: fs.name, type: fs.type,
        reputation: clamp(rng.int(lo, hi) + (fs.type === 'common' ? -6 : 0)),
        capacity: clamp(rng.int(lo, hi)),
        leaderName, leaderAge: isRuling ? rng.int(43, 68) : rng.int(34, 70), leaderSkill: rng.int(48, 91), heirName,
        fighterIds: [], crownLoyalty: fs.type === 'noble' ? rng.int(40, 85) : rng.int(50, 95), yearsInCurrentStatus: rng.int(1, 65),
        history: [{ year: -rng.int(5, 30), text: `${fs.name} entered the recorded annals as a ${fs.type} family.`, type: 'status' }],
        relationScores: {},
        houseTrait: houseFlavor(fs.type).trait, houseMotto: houseFlavor(fs.type).motto,
        crestKey: `/assets/families/${ks.id}/${id}.svg`,
        color: ks.colors[0],
      };
      familyIds.push(id);
    }
    for (const ss of ks.schools) {
      const id = idify(ks.id, ss.name);
      const flavor=schoolPhilosophy(ss.discipline); schools[id] = { id, kingdomId: ks.id, name: ss.name, discipline: ss.discipline, prestige: rng.int(55, 88), studentIds: [], alumniIds: [], juniorTitles: rng.int(0, 5), worldChampionsProduced: rng.int(0, 3), badgeKey: `/assets/schools/${id}.svg`, philosophy:flavor.philosophy, trainingFocus:flavor.focus, seasonHistory: [] };
      schoolIds.push(id);
    }
    const ruling = familyIds.find(fid => families[fid].type === 'ruling')!;
    const kingFamily = families[ruling];
    kingdoms[ks.id] = {
      id: ks.id, name: ks.name, shortName: ks.shortName, theme: ks.theme, capital: ks.capital, colorPrimary: ks.colors[0], colorSecondary: ks.colors[1],
      rulerFamilyId: ruling, kingName: ks.king, kingAge: kingFamily.leaderAge,
      kingStats: { martial: rng.int(50, 90), diplomacy: rng.int(50, 90), ambition: rng.int(35, 88), stability: rng.int(55, 92) },
      heirName: ks.heir, heirAge: rng.int(18, 34), familyIds, schoolIds,
      provinceIds: [`${ks.id}-heartland`,`${ks.id}-highlands`,`${ks.id}-riverlands`,`${ks.id}-capital-district`],
      frontierProvinceIds: [],
      stability: rng.int(58, 88), militaryStrength: rng.int(58, 88), activeWarIds: [], flagKey: `/assets/flags/${ks.id}.svg`,
      rulerHistory: [{ startYear: 1, rulerName: ks.king, familyId: ruling, accession: 'founding', note: 'Ruler at the opening of the recorded Chronicle.' }],
      coreProvinceIds: [`${ks.id}-heartland`,`${ks.id}-highlands`,`${ks.id}-riverlands`,`${ks.id}-capital-district`], disputedProvinceIds: [], realmTitle: 'kingdom', titleHistory: [{year:1,title:'kingdom',disputedCount:4}],
    };
  }

  // Family relationships are kingdom-local and influence future civil-war loyalties.
  for (const kingdom of Object.values(kingdoms)) {
    const local = kingdom.familyIds.map(id => families[id]);
    for (let i=0;i<local.length;i++) for (let j=i+1;j<local.length;j++) {
      const a=local[i], b=local[j];
      let score=rng.int(-18,24);
      if(a.type==='ruling'||b.type==='ruling') score+=rng.int(6,20);
      if(a.type===b.type&&a.type!=='common') score+=rng.int(-3,10);
      score=clamp(score,-100,100);
      a.relationScores[b.id]=score; b.relationScores[a.id]=score;
    }
  }

  // Exact Year-1 rarity envelope across ~400 active named fighters.
  const studentRarities: Rarity[] = [
    'legend','epic','epic','rare','rare','rare','rare',
    ...Array(78).fill('uncommon'), ...Array(235).fill('common'),
  ] as Rarity[];
  const guildRarities: Rarity[] = [
    ...Array(6).fill('legend'), ...Array(10).fill('epic'), ...Array(14).fill('rare'), ...Array(18).fill('uncommon'), ...Array(16).fill('common'),
  ] as Rarity[];
  const wandererRarities: Rarity[] = [
    'rare','rare', ...Array(4).fill('uncommon'), ...Array(10).fill('common'),
  ] as Rarity[];
  const shuffledStudent = rng.shuffle(studentRarities);
  const shuffledGuild = rng.shuffle(guildRarities);
  const shuffledWanderer = rng.shuffle(wandererRarities);

  let fighterCounter = 1;
  let sr = 0;
  for (const ks of kingdomSeeds) {
    const kSchools = Object.values(schools).filter(s => s.kingdomId === ks.id);
    const kFamilies = Object.values(families).filter(f => f.kingdomId === ks.id);
    for (const school of kSchools) {
      for (let year = 1 as 1|2|3|4|5; year <= 5; year = (year + 1) as 1|2|3|4|5) {
        for (let i = 0; i < 2; i++) {
          const family = rng.pick(kFamilies);
          const rarity = shuffledStudent[sr++];
          const age = 16 + year;
          const id = `fighter-${fighterCounter++}`;
          const fighter = makeFighter({ id, rng, kingdom: ks, family, school, rarity, age, status: 'student', schoolYear: year });
          fighters[id] = fighter; school.studentIds.push(id); family.fighterIds.push(id);
        }
      }
    }
  }

  let gr = 0;
  const guildOrder = rng.shuffle(Object.values(guilds));
  for (const guild of guildOrder) {
    const count = 8;
    for (let i = 0; i < count; i++) {
      const ks = rng.pick(kingdomSeeds);
      const family = rng.pick(Object.values(families).filter(f => f.kingdomId === ks.id));
      const school = rng.pick(Object.values(schools).filter(s => s.kingdomId === ks.id));
      const rarity = shuffledGuild[gr++];
      const age = rng.int(22, 37);
      const id = `fighter-${fighterCounter++}`;
      const fighter = makeFighter({ id, rng, kingdom: ks, family, school, rarity, age, status: 'guild', guild });
      fighters[id] = fighter; guild.fighterIds.push(id); school.alumniIds.push(id); family.fighterIds.push(id);
    }
  }

  let wr = 0;
  for (let i = 0; i < 16; i++) {
    const ks = rng.pick(kingdomSeeds);
    const family = rng.pick(Object.values(families).filter(f => f.kingdomId === ks.id));
    const school = rng.pick(Object.values(schools).filter(s => s.kingdomId === ks.id));
    const id = `fighter-${fighterCounter++}`;
    const fighter = makeFighter({ id, rng, kingdom: ks, family, school, rarity: shuffledWanderer[wr++], age: rng.int(22, 39), status: 'wanderer' });
    fighters[id] = fighter; school.alumniIds.push(id); family.fighterIds.push(id);
  }

  // Strip duplicated surname placeholder from firstName and leave a culture-specific given name.
  for (const f of Object.values(fighters)) {
    f.firstName = f.firstName.split(' ')[0];
  }

  // Portraits are assigned from fixed kingdom pools for every fighter.

  // Some non-royal houses are already led by one of their senior heroes. This makes
  // a fighter capable of becoming house leader, rebel claimant and eventually monarch.
  for (const family of Object.values(families)) {
    if (family.type === 'ruling') continue;
    const candidates = family.fighterIds.map(id => fighters[id]).filter(Boolean)
      .filter(f => (f.status === 'guild' || f.status === 'wanderer') && f.age >= 25)
      .sort((a,b) => b.currentPower - a.currentPower);
    const chance = family.type === 'noble' || family.type === 'military' ? .55 : family.type === 'common' ? .18 : .32;
    if (candidates[0] && rng.chance(chance)) {
      const hero = candidates[0]; family.leaderFighterId = hero.id; family.leaderName = `${hero.firstName} ${family.name}`; family.leaderAge = hero.age; family.leaderSkill = hero.currentPower;
    }
  }

  const inferThreatKind = (title:string):ThreatKind => {
    const t=title.toLowerCase();
    if(t.includes('dragon')||t.includes('wyrm')||t.includes('wyvern'))return 'dragon';
    if(t.includes('tower')||t.includes('king')||t.includes('tomb'))return 'undead';
    if(t.includes('vault')||t.includes('rift')||t.includes('magus'))return 'arcane';
    if(t.includes('beast')||t.includes('marsh'))return 'beast';
    return 'ruin';
  };
  legacyContractSeeds.forEach((cs, i) => {
    const id = `contract-legacy-${i + 1}`;
    const threatKind=inferThreatKind(cs.title);
    const artList=monsterVisuals[threatKind];
    const artifactRewardId=artifactSeeds[i]?.id;
    if(artifactRewardId) artifacts[artifactRewardId].contractId=id;
    contracts[id] = {
      id, title: cs.title, alignmentRequirement: cs.alignmentRequirement, difficulty: cs.difficulty, threatPower: cs.threatPower,
      rewardGold: 5000 * cs.difficulty + rng.int(1000, 9000), rewardFame: cs.difficulty * 8,
      openedYear: 1 - cs.openedYearsAgo, status: 'open', attemptHistory: [], description: cs.description, objectiveType: threatKind==='ruin'||threatKind==='arcane'?'exploration':'combat',
      kingdomId: rng.pick(kingdomSeeds).id, threatKind, visualKey: artList[i%artList.length], artifactRewardId,
    };
  });

  const disputedProvinces:Record<string,DisputedProvince>={};
  const kingdomIds=kingdomSeeds.map(k=>k.id);
  disputedProvinceSeeds.forEach((seed,i)=>{const [id,name,type]=seed;const ownerKingdomId=kingdomIds[Math.floor(i/2)%kingdomIds.length];disputedProvinces[id]={id,name,type,ownerKingdomId,originalOwnerKingdomId:ownerKingdomId,history:[]};kingdoms[ownerKingdomId].disputedProvinceIds.push(id);});

  const guildRelics:Record<string,GuildRelic>={};
  const guildList=Object.values(guilds);
  guildRelicSeeds.forEach((seed,i)=>{const owner=i<3?guildList[i%guildList.length]:guildList[i%guildList.length];const relic={...seed,ownerGuildId:owner.id,ownershipHistory:[{year:1,guildId:owner.id,reason:'founding' as const}]};guildRelics[relic.id]=relic;owner.relicIds.push(relic.id);});
  const refreshSoul=()=>{for(const g of guildList){const majors=g.relicIds.filter(id=>guildRelics[id]?.tier==='major').length;g.soulGuild=majors===3;if(g.soulGuild)g.prestige=Math.max(g.prestige,95);}};refreshSoul();

  const state: WorldState = {
    version: 101, seed, year: 1, phase: 'opening', kingdoms, families, schools, guilds, fighters, contracts, artifacts, guildRelics, relicChallenges: {}, disputedProvinces,
    tournaments: {}, grandContracts: {}, wars: {}, events: [], storylines: [], iconicMoments: [], chronicles: [], draftHistory: [], yearEndHistory: [],
    seasonJournal: {year:1,retirementIds:[],deathIds:[],politicalEvents:[]},
  };

  recalcRankings(state);
  state.events.push({ id: 'event-world-founded', year: 1, phase: 'opening', importance: 3, type: 'system', title: 'Year 1 begins', description: 'Eight kingdoms enter a new recorded age. Old houses, schools and guilds already carry decades of history.', entityIds: [], historical: true });
  initializeStorylines(state); refreshNarrativeLayer(state);
  return state;
}

export function recalcRankings(state: WorldState) {
  assignUniqueActiveElitePortraits(state);
  const active = Object.values(state.fighters).filter(f => f.status === 'guild' || f.status === 'wanderer');
  active.sort((a,b) => b.currentPower - a.currentPower || b.fame - a.fame).forEach((f,i) => { f.powerRank = i + 1; });
  active.sort((a,b) => b.fame - a.fame || b.currentPower - a.currentPower).forEach((f,i) => { f.fameRank = i + 1; });
  for (const guild of Object.values(state.guilds)) {
    const roster = guild.fighterIds.map(id => state.fighters[id]).filter(Boolean).filter(f => f.status === 'guild').sort((a,b) => b.currentPower - a.currentPower);
    guild.powerRating = guild.soulGuild ? 100 : Math.round(roster.slice(0,5).reduce((sum,f,idx) => sum + f.currentPower * [1,.85,.7,.55,.4][idx], 0) / 3.5 || 0);
  }
  Object.values(state.guilds).sort((a,b) => b.powerRating - a.powerRating).forEach((g,i) => g.powerRank = i + 1);
  Object.values(state.guilds).sort((a,b) => b.fame - a.fame).forEach((g,i) => g.fameRank = i + 1);
  Object.values(state.guilds).sort((a,b) => b.prestige - a.prestige || b.powerRating-a.powerRating).forEach((g,i) => g.prestigeRank = i + 1);
  Object.values(state.guilds).sort((a,b) => b.gold - a.gold).forEach((g,i) => g.goldRank = i + 1);
}

export function worldSeedFromText(text: string) { return hashSeed(text || 'fantasy-chronicle'); }
