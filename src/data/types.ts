export type Alignment = 'good' | 'evil';
export type Element = 'fire' | 'water' | 'plant' | 'air';
export type Discipline = 'sword' | 'martial' | 'wizard' | 'poison' | 'ranger' | 'war' | 'shadow' | 'mystic';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legend' | 'generational';
export type FamilyType = 'ruling' | 'noble' | 'commercial' | 'religious' | 'military' | 'scholarly' | 'common';
export type FighterStatus = 'student' | 'guild' | 'wanderer' | 'inactive' | 'retired' | 'dead';
export type SeasonPhase = 'opening' | 'spring' | 'summer' | 'junior' | 'autumn' | 'relic_challenge' | 'convergence' | 'grand_contract' | 'year_end';
export type ContractSeason = 'spring' | 'summer' | 'autumn';
export type DevelopmentPath = 'young_warrior' | 'wise_learner' | 'steady_hand' | 'late_bloomer' | 'long_prime';
export type PersonalityTrait = 'ambitious'|'loyal'|'proud'|'cautious'|'reckless'|'compassionate'|'ruthless'|'patient'|'disciplined'|'showman'|'stoic'|'curious';
export type FighterAmbition = 'become_world_champion'|'complete_mythic_contract'|'win_relic_glory'|'honor_family'|'protect_kingdom'|'surpass_rival'|'become_legend'|'seek_knowledge';
export type Temperament = 'calm'|'fiery'|'calculating'|'fearless'|'reserved'|'mercurial';
export type StorylineType = 'rising_star'|'farewell'|'rivalry'|'relic_hunt'|'impossible_contract'|'crown_crisis'|'guild_crisis'|'revenge'|'dynasty_rise';


export interface SignatureMove {
  name: string;
  kind: 'attack'|'heavy'|'spell'|'heal'|'poison'|'guard'|'finisher';
  description: string;
  potency: number;
}

export interface FighterRelationship {
  fighterId: string;
  score: number;
  kind: 'ally'|'friend'|'respect'|'rival'|'enemy';
  sinceYear: number;
  lastEvent?: string;
}

export interface StorylineUpdate {
  phase: SeasonPhase;
  headline: string;
  text: string;
  importance: 1|2|3|4|5;
}

export interface Storyline {
  id: string;
  year: number;
  type: StorylineType;
  title: string;
  summary: string;
  entityIds: string[];
  priority: number;
  status: 'active'|'resolved';
  updates: StorylineUpdate[];
}

export interface IconicMoment {
  id: string;
  year: number;
  phase: SeasonPhase;
  category: 'fighter'|'contract'|'tournament'|'guild'|'family'|'kingdom'|'relic'|'war';
  title: string;
  summary: string;
  entityIds: string[];
  importance: 1|2|3|4|5;
}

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



export interface CombatantFrame {
  fighterId: string;
  hp: number;
  maxHp: number;
  defeated?: boolean;
}

export interface TurnAction {
  actorId: string;
  targetId?: string;
  kind: 'attack' | 'heavy' | 'spell' | 'heal' | 'poison' | 'guard' | 'finisher' | 'objective';
  label: string;
  text: string;
  damage?: number;
  healing?: number;
  progress?: number;
  critical?: boolean;
}

export interface CombatTurn {
  turn: number;
  actions: TurnAction[];
  combatants: CombatantFrame[];
  summary: string;
}

export type ContractObjectiveType = 'combat' | 'exploration' | 'heist' | 'rescue';

export interface ContractTurn {
  turn: number;
  progress: number;
  actions: TurnAction[];
  party: CombatantFrame[];
  enemyHp?: number;
  enemyMaxHp?: number;
  alert?: number;
  summary: string;
}

export interface ContractRun {
  objectiveType: ContractObjectiveType;
  success: boolean;
  turns: ContractTurn[];
  finalProgress: number;
  finishTurn: number;
  score: number;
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
  personalityTraits: PersonalityTrait[];
  ambition: FighterAmbition;
  temperament: Temperament;
  signatureMove: SignatureMove;
  epithet?: string;
  relationshipScores: Record<string, FighterRelationship>;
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
  houseTrait: string;
  houseMotto: string;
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
  philosophy: string;
  trainingFocus: string;
  seasonHistory: SchoolSeasonRecord[];
}

export interface Guild {
  id: string;
  name: string;
  alignment: Alignment;
  element: Element;
  motto: string;
  doctrine: string;
  riskTolerance: number;
  casualtyTolerance: number;
  preferredObjectives: ContractObjectiveType[];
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
  relicIds: string[];
  soulGuild: boolean;
  badgeKey: string;
}

export type ProvinceType = 'core' | 'land' | 'sea';
export type RealmTitle = 'kingdom' | 'high_kingdom' | 'empire';

export interface Province {
  id: string;
  kingdomId: string;
  name: string;
  frontierWith?: string;
  type?: ProvinceType;
}

export interface DisputedProvince {
  id: string;
  name: string;
  type: 'land' | 'sea';
  ownerKingdomId: string;
  originalOwnerKingdomId: string;
  history: Array<{year:number;fromKingdomId:string;toKingdomId:string;warId?:string}>;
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
  coreProvinceIds: string[];
  disputedProvinceIds: string[];
  realmTitle: RealmTitle;
  titleHistory: Array<{year:number;title:RealmTitle;disputedCount:number}>;
}

export interface ContractAttempt {
  year: number;
  phase: ContractSeason;
  guildId: string;
  fighterIds: string[];
  success: boolean;
  casualties: string[];
  injuries: string[];
  combatLog?: CombatBeat[];
  objectiveType?: ContractObjectiveType;
  turns?: ContractTurn[];
  finalProgress?: number;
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
  objectiveType: ContractObjectiveType;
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
  turns?: CombatTurn[];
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
  provinceType?: 'land' | 'sea';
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
  runs?: Record<string, ContractRun>;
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


export interface RelicOwnershipEntry {
  year: number;
  guildId: string;
  reason: 'founding' | 'challenge' | 'migration';
  challengeId?: string;
}

export interface GuildRelic {
  id: string;
  name: string;
  tier: 'minor' | 'major';
  description: string;
  bonusStat: keyof Stats | 'all' | 'healing' | 'hp' | 'contract';
  bonusValue: number;
  prestigeValue: number;
  ownerGuildId: string;
  iconKey: string;
  ownershipHistory: RelicOwnershipEntry[];
}

export interface RelicChallenge {
  id: string;
  year: number;
  relicId: string;
  challengerGuildId: string;
  defenderGuildId: string;
  challengerFighterIds: string[];
  defenderFighterIds: string[];
  winnerGuildId: string;
  turns: CombatTurn[];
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


export interface SeasonContractAssignment {
  contractId: string;
  guildId: string;
  fighterIds: string[];
}

export interface SeasonPhasePlan {
  year: number;
  phase: ContractSeason;
  status: 'preview' | 'resolved';
  assignments: SeasonContractAssignment[];
  featuredContractIds: string[];
  featuredReasons: Record<string, string>;
  intro: string;
  resultSummary?: string;
}

export interface ConvergenceCampaign {
  year: number;
  tournamentId: string;
  status: 'preview' | 'semifinals' | 'final' | 'completed';
  participantIds: string[];
  favoriteIds: string[];
  contenderId?: string;
  semifinalistIds: string[];
  finalistIds: string[];
  preNarrative: string;
  stageNarrative?: string;
  finalNarrative?: string;
  revealedSemifinalIndexes?: number[];
  finalRevealed?: boolean;
}

export interface SeasonJournal {
  year: number;
  retirementIds: string[];
  deathIds: string[];
  familyRise?: string;
  familyFall?: string;
  politicalEvents: string[];
  draftYear?: number;
  phasePlans?: Partial<Record<ContractSeason, SeasonPhasePlan>>;
  convergenceCampaign?: ConvergenceCampaign;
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
  guildRelics: Record<string, GuildRelic>;
  relicChallenges: Record<string, RelicChallenge>;
  disputedProvinces: Record<string, DisputedProvince>;
  tournaments: Record<string, Tournament>;
  grandContracts: Record<string, GrandContract>;
  wars: Record<string, War>;
  events: WorldEvent[];
  storylines: Storyline[];
  iconicMoments: IconicMoment[];
  chronicles: ChronicleEntry[];
  draftHistory: DraftClassRecord[];
  yearEndHistory: YearEndRecord[];
  seasonJournal: SeasonJournal;
  lastEventId?: string;
  lastShowcase?: { kind: 'tournament' | 'contract' | 'war' | 'draft' | 'relic_challenge' | 'grand_contract' | 'year_end'; primaryId: string; secondaryId?: string };
}

export interface SaveSlotMeta {
  slot: 1 | 2 | 3;
  name: string;
  year: number;
  updatedAt: string;
  seed: number;
}
