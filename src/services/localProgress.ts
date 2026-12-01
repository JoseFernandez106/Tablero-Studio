import type { BotId } from './botEngine';
import type { LegendMedalStats, SavedGameRecord, UserPreferences } from '../types/chess';

const STORAGE_KEY = 'tablero_studio_progress_v1';

export interface PuzzleProgress {
  rating: number;
  streak: number;
  bestStreak: number;
  solvedIds: string[];
}

export interface LocalProgressState {
  preferences: UserPreferences;
  legendMedals: Partial<Record<BotId, LegendMedalStats>>;
  masteredOpenings: string[];
  savedGames: SavedGameRecord[];
  puzzles: PuzzleProgress;
}

const DEFAULT_PROGRESS: LocalProgressState = {
  preferences: {
    boardTheme: 'emerald',
    pieceStyle: 'classic',
    spanishNotation: false,
    soundEnabled: true,
    hapticsEnabled: true,
    analysisDepth: 12,
  },
  legendMedals: {},
  masteredOpenings: [],
  savedGames: [],
  puzzles: {
    rating: 1200,
    streak: 0,
    bestStreak: 0,
    solvedIds: [],
  },
};

export function loadLocalProgress(): LocalProgressState {
  if (typeof window === 'undefined') return DEFAULT_PROGRESS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<LocalProgressState>;
    return {
      preferences: { ...DEFAULT_PROGRESS.preferences, ...(parsed.preferences || {}) },
      legendMedals: parsed.legendMedals || {},
      masteredOpenings: Array.isArray(parsed.masteredOpenings) ? parsed.masteredOpenings : [],
      savedGames: Array.isArray(parsed.savedGames) ? parsed.savedGames : [],
      puzzles: { ...DEFAULT_PROGRESS.puzzles, ...(parsed.puzzles || {}) },
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

function saveLocalProgress(state: LocalProgressState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function updatePreferences(partial: Partial<UserPreferences>): UserPreferences {
  const current = loadLocalProgress();
  const nextPrefs = { ...current.preferences, ...partial };
  saveLocalProgress({ ...current, preferences: nextPrefs });
  return nextPrefs;
}

export function recordBotOutcome(
  botId: BotId,
  outcome: 'win' | 'draw' | 'loss'
): Partial<Record<BotId, LegendMedalStats>> {
  const current = loadLocalProgress();
  const prev = current.legendMedals[botId] || { wins: 0, draws: 0, losses: 0 };
  const updated: LegendMedalStats = {
    wins: prev.wins + (outcome === 'win' ? 1 : 0),
    draws: prev.draws + (outcome === 'draw' ? 1 : 0),
    losses: prev.losses + (outcome === 'loss' ? 1 : 0),
  };
  const nextMedals = { ...current.legendMedals, [botId]: updated };
  saveLocalProgress({ ...current, legendMedals: nextMedals });
  return nextMedals;
}

export function markOpeningMastered(openingId: string): string[] {
  const current = loadLocalProgress();
  if (current.masteredOpenings.includes(openingId)) return current.masteredOpenings;
  const next = [...current.masteredOpenings, openingId];
  saveLocalProgress({ ...current, masteredOpenings: next });
  return next;
}

export function saveGameToHistory(record: Omit<SavedGameRecord, 'id' | 'dateIso'>): SavedGameRecord[] {
  const current = loadLocalProgress();
  const newItem: SavedGameRecord = {
    ...record,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    dateIso: new Date().toISOString(),
  };

  // Deduplicate identical consecutive PGN saves (e.g. re-analyzing the exact same game)
  const filtered = current.savedGames.filter(
    (g) => !(g.pgn.trim() === newItem.pgn.trim() && g.source === newItem.source)
  );
  const next = [newItem, ...filtered].slice(0, 40);
  saveLocalProgress({ ...current, savedGames: next });
  return next;
}

export function deleteSavedGame(id: string): SavedGameRecord[] {
  const current = loadLocalProgress();
  const next = current.savedGames.filter((g) => g.id !== id);
  saveLocalProgress({ ...current, savedGames: next });
  return next;
}

export function updatePuzzleProgress(params: {
  puzzleId: string;
  solvedCleanly: boolean;
}): PuzzleProgress {
  const current = loadLocalProgress();
  const prev = current.puzzles;
  const nextStreak = params.solvedCleanly ? prev.streak + 1 : 0;
  const delta = params.solvedCleanly ? 16 : -12;
  const nextRating = Math.max(600, Math.min(2800, prev.rating + delta));
  const nextSolved =
    params.solvedCleanly && !prev.solvedIds.includes(params.puzzleId)
      ? [...prev.solvedIds, params.puzzleId]
      : prev.solvedIds;

  const nextPuzzles: PuzzleProgress = {
    rating: nextRating,
    streak: nextStreak,
    bestStreak: Math.max(prev.bestStreak, nextStreak),
    solvedIds: nextSolved,
  };
  saveLocalProgress({ ...current, puzzles: nextPuzzles });
  return nextPuzzles;
}
