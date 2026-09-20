import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { PropsWithChildren } from 'react';
import type { ContractSeason, SaveSlotMeta, WorldState } from '../data/types';
import { createWorld } from '../engine/createWorld';
import { prepareConvergence, prepareSeasonPhase, resolvePreparedSeasonPhase, simulateConvergenceFinal, simulateConvergenceSemifinal, simulateConvergenceToSemis, simulateNextPhase, simulateToYearEnd } from '../engine/simulation';
import { deleteSave, listSaveSlots, loadGame, saveGame } from '../persistence/indexedDb';

type Slot = 1 | 2 | 3;
interface GameContextValue {
  world?: WorldState;
  slot?: Slot;
  saves: SaveSlotMeta[];
  loading: boolean;
  newGame: (slot: Slot, seed?: number) => Promise<void>;
  load: (slot: Slot) => Promise<void>;
  save: () => Promise<void>;
  removeSave: (slot: Slot) => Promise<void>;
  nextPhase: () => void;
  prepareSeason: (phase: ContractSeason) => void;
  resolveSeason: (phase: ContractSeason) => void;
  prepareConvergence: () => void;
  convergenceToSemis: () => void;
  convergenceSemifinal: (index: 0 | 1) => void;
  convergenceFinal: () => void;
  yearEnd: () => void;
  refreshSlots: () => Promise<void>;
  exitToTitle: () => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: PropsWithChildren) {
  const [world, setWorld] = useState<WorldState>();
  const [slot, setSlot] = useState<Slot>();
  const [saves, setSaves] = useState<SaveSlotMeta[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshSlots = useCallback(async () => setSaves(await listSaveSlots()), []);
  useEffect(() => { refreshSlots().finally(() => setLoading(false)); }, [refreshSlots]);

  const newGame = useCallback(async (target: Slot, seed = Math.floor(Date.now() % 2_000_000_000)) => {
    const created = createWorld(seed);
    setWorld(created); setSlot(target);
    await saveGame(target, created, `World ${target}`); await refreshSlots();
  }, [refreshSlots]);

  const load = useCallback(async (target: Slot) => {
    setLoading(true); const state = await loadGame(target); if (state) { setWorld(state); setSlot(target); } setLoading(false);
  }, []);

  const save = useCallback(async () => { if (world && slot) { await saveGame(slot, world, `World ${slot}`); await refreshSlots(); } }, [world, slot, refreshSlots]);
  const removeSave = useCallback(async (target: Slot) => { await deleteSave(target); if (slot===target){setWorld(undefined);setSlot(undefined);} await refreshSlots(); }, [slot, refreshSlots]);

  const nextPhase = useCallback(() => setWorld(prev => prev ? simulateNextPhase(prev) : prev), []);
  const prepareSeason = useCallback((phase: ContractSeason) => setWorld(prev => prev ? prepareSeasonPhase(prev, phase) : prev), []);
  const resolveSeason = useCallback((phase: ContractSeason) => setWorld(prev => prev ? resolvePreparedSeasonPhase(prev, phase) : prev), []);
  const prepareConvergenceAction = useCallback(() => setWorld(prev => prev ? prepareConvergence(prev) : prev), []);
  const convergenceToSemis = useCallback(() => setWorld(prev => prev ? simulateConvergenceToSemis(prev) : prev), []);
  const convergenceSemifinal = useCallback((index: 0 | 1) => setWorld(prev => prev ? simulateConvergenceSemifinal(prev, index) : prev), []);
  const convergenceFinal = useCallback(() => setWorld(prev => prev ? simulateConvergenceFinal(prev) : prev), []);
  const yearEnd = useCallback(() => setWorld(prev => prev ? simulateToYearEnd(prev) : prev), []);

  useEffect(() => {
    if (!world || !slot) return;
    const handle = window.setTimeout(() => { saveGame(slot, world, `World ${slot}`).then(refreshSlots).catch(console.error); }, 350);
    return () => window.clearTimeout(handle);
  }, [world, slot, refreshSlots]);

  const value = useMemo<GameContextValue>(() => ({ world, slot, saves, loading, newGame, load, save, removeSave, nextPhase, prepareSeason, resolveSeason, prepareConvergence: prepareConvergenceAction, convergenceToSemis, convergenceSemifinal, convergenceFinal, yearEnd, refreshSlots, exitToTitle: () => { setWorld(undefined); setSlot(undefined); } }), [world, slot, saves, loading, newGame, load, save, removeSave, nextPhase, prepareSeason, resolveSeason, prepareConvergenceAction, convergenceToSemis, convergenceSemifinal, convergenceFinal, yearEnd, refreshSlots]);
  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used within GameProvider');
  return ctx;
}
