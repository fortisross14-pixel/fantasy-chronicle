import { Navigate, Route, Routes } from 'react-router-dom';
import { useGame } from '../store/GameContext';
import { StartScreen } from './StartScreen';
import { Layout } from './Layout';
import { WorldScreen } from '../screens/WorldScreen';
import { KingdomsScreen, KingdomScreen } from '../screens/KingdomScreens';
import { FamiliesScreen, FamilyScreen } from '../screens/FamilyScreens';
import { GuildsScreen, GuildScreen } from '../screens/GuildScreens';
import { SchoolsScreen, SchoolScreen } from '../screens/SchoolScreens';
import { FightersScreen, FighterScreen } from '../screens/FighterScreens';
import { ContractsScreen, ContractScreen } from '../screens/ContractScreens';
import { TournamentsScreen, TournamentScreen } from '../screens/TournamentScreens';
import { HistoryScreen } from '../screens/HistoryScreen';
import { WarScreen } from '../screens/WarScreen';
import { WarDetailScreen } from '../screens/WarDetailScreen';
import { ConvergenceFinaleScreen, DraftCeremonyScreen } from '../screens/CeremonyScreens';
import { RankingsScreen } from '../screens/RankingsScreen';
import { ContractAttemptShowcase, TournamentMatchShowcase } from '../screens/ShowcaseScreens';
import { GrandContractScreen } from '../screens/GrandContractScreen';
import { YearEndScreen } from '../screens/YearEndScreen';
import { RelicChallengeScreen, RelicDetailScreen, RelicsScreen } from '../screens/RelicScreens';
import { YearPhaseScreen } from '../screens/YearPhaseScreen';
import { YearShowcaseScreen } from '../screens/YearShowcaseScreen';
import { StoriesScreen } from '../screens/StoriesScreen';

export function App(){const {world}=useGame();if(!world)return <StartScreen/>;return <Routes><Route element={<Layout/>}><Route index element={<WorldScreen/>}/><Route path="kingdoms" element={<KingdomsScreen/>}/><Route path="kingdoms/:id" element={<KingdomScreen/>}/><Route path="families" element={<FamiliesScreen/>}/><Route path="families/:id" element={<FamilyScreen/>}/><Route path="guilds" element={<GuildsScreen/>}/><Route path="guilds/:id" element={<GuildScreen/>}/><Route path="schools" element={<SchoolsScreen/>}/><Route path="schools/:id" element={<SchoolScreen/>}/><Route path="fighters" element={<FightersScreen/>}/><Route path="fighters/:id" element={<FighterScreen/>}/><Route path="contracts" element={<ContractsScreen/>}/><Route path="contracts/:id" element={<ContractScreen/>}/><Route path="relics" element={<RelicsScreen/>}/><Route path="relics/:id" element={<RelicDetailScreen/>}/><Route path="relics/challenges/:id" element={<RelicChallengeScreen/>}/><Route path="tournaments" element={<TournamentsScreen/>}/><Route path="tournaments/:id" element={<TournamentScreen/>}/><Route path="wars" element={<WarScreen/>}/><Route path="wars/:id" element={<WarDetailScreen/>}/><Route path="rankings" element={<RankingsScreen/>}/><Route path="history" element={<HistoryScreen/>}/><Route path="stories" element={<StoriesScreen/>}/><Route path="showcase/tournament/:tournamentId/:matchId" element={<TournamentMatchShowcase/>}/><Route path="showcase/contract/:contractId/:attemptIndex" element={<ContractAttemptShowcase/>}/><Route path="showcase/convergence/:tournamentId" element={<ConvergenceFinaleScreen/>}/><Route path="grand-contracts/:id" element={<GrandContractScreen/>}/><Route path="year/:year/phase/:phase" element={<YearPhaseScreen/>}/><Route path="year-showcase/:year" element={<YearShowcaseScreen/>}/><Route path="year-end/:year" element={<YearEndScreen/>}/><Route path="ceremonies/draft/:year" element={<DraftCeremonyScreen/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Route></Routes>}
