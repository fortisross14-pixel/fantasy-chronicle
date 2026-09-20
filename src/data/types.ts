export type Alignment = 'good' | 'evil';
export type Element = 'fire' | 'water' | 'plant' | 'air';
export type Discipline = 'sword' | 'martial' | 'wizard' | 'poison' | 'ranger' | 'war' | 'shadow' | 'mystic';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legend' | 'generational';
export type FamilyType = 'ruling' | 'noble' | 'commercial' | 'religious' | 'military' | 'scholarly' | 'common';
export type FighterStatus = 'student' | 'guild' | 'wanderer' | 'inactive' | 'retired' | 'dead';
export type SeasonPhase = 'opening' | 'spring' | 'summer' | 'junior' | 'autumn' | 'convergence' | 'grand_contract' | 'year_end';
export type DevelopmentPath = 'young_warrior' | 'wise_learner' | 'steady_hand' | 'late_bloomer' | 'long_prime';

export interface Stats {
  strength: number;
  speed: number;
  technique: number;
  mind: number;
  spirit: number;
  endurance: number;
}

export interface Injury {
  id: string;
  name: string;
  severity: 1 | 2 | 3;
  powerPenalty: number;
  recoveryYears: number;
  permanent?: boolean;
}

export interface CombatBeat {
  second: number;
  text: string;
  actorId?: string;
  tone: 'neutral' | 'advantage' | 'critical' | 'danger' | 'finish' | 'system';
}

export interface FighterAchievement {
  year: number;
  title: string;
  category: 'tournament' | 'contract' | 'war' | 'family' | 'record';
  magnitude: number;
}

export interface PowerHistoryEntry { year: number; age: number; power: number; }

export interface Fighter {
  id: string;
  firstName: string;
  familyId: string;
  kingdomId: string;
  schoolId: string;
  guildId?: string;
  alignment?: Alignment;
  element?: Element;
  discipline: Discipline;
  age: number;
  schoolYear?: 1 | 2 | 3 | 4 | 5;
  rarity: Rarity;
  peakPower: number;
  currentPower: number;
  developmentPath: DevelopmentPath;
  developmentVariance: number;
  powerHistory: PowerHistoryEntry[];
  stats: Stats;
  fame: number;
  powerRank?: number;
  fameRank?: number;
  health: number;
  fatigue: number;
  injuries: Injury[];
  status: FighterStatus;
  portraitSeed: number;
  portraitKey?: string;
  retirementAge: number;
  farewellSeason?: number;
  hallOfLegendsYear?: number;
  careerWins: number;
  careerLosses: number;
  achievements: FighterAchievement[];
  artifactIds: string[];
  joinedGuildYear?: number;
}

export interface FamilyHistoryEntry {
  year: number;
  text: string;
  type: 'status' | 'succession' | 'war' | 'hero' | 'economy';
}

export interface Family {
  id: string;
  kingdomId: string;
  name: string;
  type: FamilyType;
  reputation: number;
  capacity: number;
  leaderName: string;
  leaderAge: number;
  leaderSkill: number;
  leaderFighterId?: string;
  heirName?: string;
  fighterIds: string[];
  crownLoyalty: number;
  yearsInCurrentStatus: number;
  history: FamilyHistoryEntry[];
  relationScores: Record<string, number>;
  crestKey: string;
  color: string;
}

export interface SchoolSeasonRecord {
  year: number;
  prestige: number;
  prestigeChange: number;
  bestStudentId?: string;
  juniorChampionId?: string;
  worldChampionId?: string;
  graduates: number;
  guildDraftPicks: number;
}

export interface School {
  id: string;
  kingdomId: string;
  name: string;
  discipline: Discipline;
  prestige: number;
  studentIds: string[];
  alumniIds: string[];
  juniorTitles: number;
  worldChampionsProduced: number;
  badgeKey: string;
  seasonHistory: SchoolSeasonRecord[];
}

export interface Guild {
  id: string;
  name: string;
  alignment: Alignment;
  element: Element;
  motto: string;
  fighterIds: string[];
  maxRoster: number;
  powerRating: number;
  fame: number;
  prestige: number;
  gold: number;
  powerRank: number;
  fameRank: number;
  prestigeRank: number;
  goldRank: number;
  color: string;
  accent: string;
  titles: number;
  seasonHistory: GuildSeasonRecord[];
}

export interface Province {
  id: string;
  kingdomId: string;
  name: string;
  frontierWith?: string;
}

export interface RulerReign {
  startYear: number;
  endYear?: number;
  rulerName: string;
  familyId: string;
  accession: 'founding' | 'succession' | 'civil_war';
  endReason?: string;
  note?: string;
}

export interface Kingdom {
  id: string;
  name: string;
  shortName: string;
  theme: string;
  capital: string;
  colorPrimary: string;
  colorSecondary: string;
  rulerFamilyId: string;
  kingName: string;
  kingAge: number;
  kingStats: {
    martial: number;
    diplomacy: number;
    ambition: number;
    stability: number;
  };
  heirName: string;
  heirAge: number;
  familyIds: string[];
  schoolIds: string[];
  provinceIds: string[];
  frontierProvinceIds: string[];
  stability: number;
  militaryStrength: number;
  activeWarIds: string[];
  flagKey: string;
  rulerHistory: RulerReign[];
}

export interface ContractAttempt {
  year: number;
  guildId: string;
  fighterIds: string[];
  success: boolean;
  casualties: string[];
  injuries: string[];
  combatLog?: CombatBeat[];
}

export type ThreatKind = 'dragon' | 'beast' | 'undead' | 'arcane' | 'bandit' | 'assassin' | 'demon' | 'ruin';

export interface Artifact {
  id: string;
  name: string;
  rarity: 'rare' | 'epic' | 'legendary';
  kind: 'weapon' | 'armor' | 'focus' | 'relic';
  powerBonus: number;
  description: string;
  iconKey: string;
  holderId?: string;
  foundYear?: number;
  contractId?: string;
}

export interface Contract {
  id: string;
  title: string;
  kingdomId?: string;
  alignmentRequirement: Alignment | 'neutral';
  difficulty: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  threatPower: number;
  rewardGold: number;
  rewardFame: number;
  openedYear: number;
  status: 'open' | 'active' | 'completed';
  attemptHistory: ContractAttempt[];
  description: string;
  threatKind?: ThreatKind;
  visualKey?: string;
  artifactRewardId?: string;
  completedYear?: number;
  completedByGuildId?: string;
}

export interface TournamentMatch {
  id: string;
  round: number;
  fighterAId: string;
  fighterBId: string;
  winnerId: string;
  scoreText: string;
  combatLog?: CombatBeat[];
  winProbabilityA?: number;
  upset?: boolean;
}

export interface Tournament {
  id: string;
  name: string;
  type: 'kingdom' | 'junior_world' | 'grand_convergence';
  year: number;
  kingdomId?: string;
  participantIds: string[];
  matches: TournamentMatch[];
  championId?: string;
  completed: boolean;
}

export interface WarFaction {
  familyIds: string[];
  fighterIds: string[];
  strength: number;
}

export interface War {
  id: string;
  type: 'foreign' | 'civil';
  yearStarted: number;
  kingdomId: string;
  opponentKingdomId?: string;
  challengerFamilyId?: string;
  provinceId?: string;
  provinceName?: string;
  stage: string;
  attacker?: WarFaction;
  defender?: WarFaction;
  crown?: WarFaction;
  challenger?: WarFaction;
  events: string[];
  status: 'active' | 'resolved';
  winner?: 'crown' | 'challenger' | string;
}


export type GrandContractPlacement = 'winner' | 2 | 3 | 'dnq';

export interface GuildSeasonRecord {
  year: number;
  guildId: string;
  prestige: number;
  prestigeChange: number;
  seasonScore: number;
  contractsAwarded: number;
  contractsResolved: number;
  bestFighterId?: string;
  grandContractPlacement: GrandContractPlacement;
  grandContractId?: string;
}

export interface GrandContractStage {
  index: number;
  name: string;
  description: string;
  guildIds: string[];
  scores: Record<string, number>;
  eliminatedGuildId?: string;
  leaderGuildId?: string;
  combatLog: CombatBeat[];
}

export interface GrandContract {
  id: string;
  year: number;
  name: string;
  formatKey: string;
  subtitle: string;
  description: string;
  threatKind: ThreatKind;
  visualKey?: string;
  qualifiedGuildIds: string[];
  stages: GrandContractStage[];
  thirdGuildId?: string;
  runnerUpGuildId?: string;
  winnerGuildId?: string;
  completed: boolean;
}

export interface YearEndRecord {
  year: number;
  nextYear: number;
  championId?: string;
  grandContractId?: string;
  guildOfYearId?: string;
  retirementIds: string[];
  deathIds: string[];
  newStudentIds: string[];
  graduateIds: string[];
  draftYear?: number;
  familyRise?: string;
  familyFall?: string;
  politicalEvents: string[];
}

export interface DraftPickRecord {
  pick: number;
  guildId: string;
  fighterId: string;
  releasedFighterId?: string;
}

export interface DraftClassRecord {
  year: number;
  graduateIds: string[];
  picks: DraftPickRecord[];
  undraftedIds: string[];
}

export interface SeasonJournal {
  year: number;
  retirementIds: string[];
  deathIds: string[];
  familyRise?: string;
  familyFall?: string;
  politicalEvents: string[];
  draftYear?: number;
}

export interface WorldEvent {
  id: string;
  year: number;
  phase: SeasonPhase;
  importance: 1 | 2 | 3 | 4 | 5;
  type: 'system' | 'fighter' | 'guild' | 'family' | 'kingdom' | 'contract' | 'tournament' | 'war';
  title: string;
  description: string;
  entityIds: string[];
  historical: boolean;
}

export interface ChronicleEntry {
  year: number;
  championId?: string;
  juniorChampionId?: string;
  powerOneId?: string;
  fameOneId?: string;
  guildOfYearId?: string;
  greatestContractId?: string;
  majorPoliticalEvent?: string;
  breakthroughFighterId?: string;
  retirements: string[];
  deaths: string[];
  familyRise?: string;
  familyFall?: string;
  greatestWarId?: string;
  deathOfYearId?: string;
  artifactFoundId?: string;
  grandContractId?: string;
}

export interface WorldState {
  version: number;
  seed: number;
  year: number;
  phase: SeasonPhase;
  kingdoms: Record<string, Kingdom>;
  families: Record<string, Family>;
  schools: Record<string, School>;
  guilds: Record<string, Guild>;
  fighters: Record<string, Fighter>;
  contracts: Record<string, Contract>;
  artifacts: Record<string, Artifact>;
  tournaments: Record<string, Tournament>;
  grandContracts: Record<string, GrandContract>;
  wars: Record<string, War>;
  events: WorldEvent[];
  chronicles: ChronicleEntry[];
  draftHistory: DraftClassRecord[];
  yearEndHistory: YearEndRecord[];
  seasonJournal: SeasonJournal;
  lastEventId?: string;
  lastShowcase?: { kind: 'tournament' | 'contract' | 'war' | 'draft' | 'grand_contract' | 'year_end'; primaryId: string; secondaryId?: string };
}

export interface SaveSlotMeta {
  slot: 1 | 2 | 3;
  name: string;
  year: number;
  updatedAt: string;
  seed: number;
}
