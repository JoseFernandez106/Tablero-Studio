import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Brain,
  CheckCircle2,
  Clock,
  Crown,
  Eye,
  FileText,
  Flag,
  FlipVertical2,
  Handshake,
  History,
  Lightbulb,
  ListOrdered,
  Lock,
  MoreHorizontal,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  Shuffle,
  Sparkles,
  Swords,
  Trash2,
  Undo2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { OPENING_CATALOG, type OpeningCategory, type OpeningEntry } from '../data/openings';
import {
  ALL_CHAMPION_BOT_IDS,
  BOT_MOOD_LABELS,
  BOT_PROFILES,
  computeBotMove,
  evaluateDrawOffer,
  reactToPlayerMove,
  type BotId,
} from '../services/botEngine';
import {
  isProActive,
  recordFischerAppealOutcome,
  saveCloudGame,
} from '../services/cloudService';
import { evaluateFischerAppeal, type FischerAppealVerdict } from '../services/fairPlay';
import {
  deleteSavedGame,
  loadLocalProgress,
  markOpeningMastered,
  recordBotOutcome,
  saveGameToHistory,
} from '../services/localProgress';
import { stockfishEngine } from '../services/stockfishEngine';
import type {
  BoardTheme,
  BotMood,
  EngineLine,
  LegendMedalStats,
  MoveClassification,
  ParsedMove,
  PieceColor,
  PieceStyle,
  PublicProfile,
  SavedGameRecord,
  TimeControlId,
  UserPreferences,
  UserPrivate,
} from '../types/chess';
import {
  CLASSIFICATION_META,
  DEFAULT_FEN,
  classifyMove,
  formatSanDisplay,
  getBoardMaterial,
  getCapturedPieces,
  normalizeScoreToWhiteCp,
  playChessSound,
  triggerHaptic,
} from '../utils/chessHelpers';
import { generatePositionalCoachReport } from '../utils/positionalCoach';
import { AmenadielChatWidget } from './AmenadielChatWidget';
import { CapturedPiecesStrip } from './CapturedPiecesStrip';
import { ChessBoard, type BoardArrow, type QueuedPremove } from './ChessBoard';
import { ClassificationBadge } from './ClassificationBadge';
import { EvalBar } from './EvalBar';

interface BotArenaViewProps {
  preferences: UserPreferences;
  profile: PublicProfile | null;
  priv: UserPrivate | null;
  appealMode?: boolean;
  onExitAppeal?: () => void;
  onAppealResolved?: () => void;
  onOpenPlans: () => void;
  onUpdatePreferences: (partial: Partial<UserPreferences>) => void;
  onSendGameToAnalyzer: (pgn: string, playedAsBlack: boolean) => void;
  onImmersiveChange?: (immersive: boolean) => void;
}

interface ArenaMoveRecord {
  ply: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  classification?: MoveClassification;
  comment?: string;
}

type MatchOpponent = BotId | 'local2p';

const OPENING_CATEGORIES: Array<'Todas' | OpeningCategory> = [
  'Todas',
  '1. e4 Abiertas',
  'Defensa Siciliana',
  'Semiabiertas',
  '1. d4 Cerradas',
  'Defensas Indias',
  'Flanco e Irregulares',
];

const TIME_CONTROLS: Array<{ id: TimeControlId; label: string; baseSec: number; incSec: number }> = [
  { id: 'none', label: 'Sin reloj', baseSec: 0, incSec: 0 },
  { id: '1+0', label: '1+0 Bala', baseSec: 60, incSec: 0 },
  { id: '3+2', label: '3+2 Blitz', baseSec: 180, incSec: 2 },
  { id: '10+0', label: '10+0 Rápida', baseSec: 600, incSec: 0 },
];

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const BotArenaView: React.FC<BotArenaViewProps> = ({
  preferences,
  profile,
  priv,
  appealMode = false,
  onExitAppeal,
  onAppealResolved,
  onOpenPlans,
  onUpdatePreferences,
  onSendGameToAnalyzer,
  onImmersiveChange,
}) => {
  const { boardTheme, pieceStyle, spanishNotation, soundEnabled, hapticsEnabled } = preferences;
  const userHasPro = isProActive(profile);

  // Stage: Lobby | VS Intro | Match
  const [viewMode, setViewMode] = useState<'lobby' | 'vs' | 'match'>('lobby');
  const [opponentMode, setOpponentMode] = useState<MatchOpponent>('amenadiel');
  const [selectedBot, setSelectedBot] = useState<BotId>('amenadiel');
  const [colorPref, setColorPref] = useState<'w' | 'b' | 'random'>('w');
  const [playerColor, setPlayerColor] = useState<PieceColor>('w');
  const [trainingMode, setTrainingMode] = useState<boolean>(true);
  const [timeControl, setTimeControl] = useState<TimeControlId>('none');
  const [autoFlip2P, setAutoFlip2P] = useState<boolean>(false);
  const [studyOpeningModal, setStudyOpeningModal] = useState<OpeningEntry | null>(null);
  const [studyPly, setStudyPly] = useState<number>(0);

  // Appeal evaluation state (Bobby Fischer fair-play test)
  const [appealVerdict, setAppealVerdict] = useState<FischerAppealVerdict | null>(null);
  const [appealEvaluating, setAppealEvaluating] = useState<boolean>(false);
  const appealTabSwitchesRef = useRef<number>(0);
  const appealMoveDurationsRef = useRef<number[]>([]);
  const appealTurnStartRef = useRef<number>(Date.now());

  // Local Persistent Progress
  const [legendMedals, setLegendMedals] = useState<Partial<Record<BotId, LegendMedalStats>>>(
    () => loadLocalProgress().legendMedals
  );
  const [masteredOpenings, setMasteredOpenings] = useState<string[]>(
    () => loadLocalProgress().masteredOpenings
  );
  const [savedGames, setSavedGames] = useState<SavedGameRecord[]>(
    () => loadLocalProgress().savedGames
  );

  // Amenadiel Opening Encyclopedia State
  const [selectedOpeningId, setSelectedOpeningId] = useState<string>('ruy-lopez-base');
  const [openingSearch, setOpeningSearch] = useState<string>('');
  const [openingCategory, setOpeningCategory] = useState<'Todas' | OpeningCategory>('Todas');

  // Active Match State
  const [fen, setFen] = useState<string>(DEFAULT_FEN);
  const [history, setHistory] = useState<ArenaMoveRecord[]>([]);
  const [botThinking, setBotThinking] = useState<boolean>(false);
  const [botComment, setBotComment] = useState<string>(BOT_PROFILES.amenadiel.greeting);
  const [botMood, setBotMood] = useState<BotMood>('calm');
  const [botTelemetry, setBotTelemetry] = useState<{ depth?: number; nps?: number }>({});
  const [queuedPremove, setQueuedPremove] = useState<QueuedPremove | null>(null);
  const [manualFlip, setManualFlip] = useState<boolean>(false);

  // Clocks & Termination State
  const [whiteTimeSec, setWhiteTimeSec] = useState<number>(0);
  const [blackTimeSec, setBlackTimeSec] = useState<number>(0);
  const [manualTermination, setManualTermination] = useState<{
    result: '1-0' | '0-1' | '1/2-1/2';
    reason: 'resign' | 'draw' | 'flag';
    label: string;
    playerOutcome: 'win' | 'draw' | 'loss';
  } | null>(null);
  const [confirmResign, setConfirmResign] = useState<boolean>(false);
  const [postGameDismissed, setPostGameDismissed] = useState<boolean>(false);

  // Mobile Zero-Scroll Drawers & Inline Hint State
  const [mobileSheet, setMobileSheet] = useState<'none' | 'coach' | 'moves' | 'menu'>('none');
  const [showInlineHintStrip, setShowInlineHintStrip] = useState<boolean>(false);

  // Live Evaluation & Coach State
  const [evalWhiteCp, setEvalWhiteCp] = useState<number>(20);
  const [mateWhite, setMateWhite] = useState<number | null>(null);
  const [playerPreLines, setPlayerPreLines] = useState<EngineLine[]>([]);
  const [hintTier, setHintTier] = useState<0 | 1 | 2>(0);
  const [lastFeedback, setLastFeedback] = useState<{
    classification: MoveClassification;
    san: string;
    bestSan: string;
    cpLoss: number;
    note: string;
  } | null>(null);
  const [theoryDeviation, setTheoryDeviation] = useState<{
    playedSan: string;
    expectedSan: string;
  } | null>(null);

  const botAbortRef = useRef<AbortController | null>(null);
  const coachAbortRef = useRef<AbortController | null>(null);
  const queuedPremoveRef = useRef<QueuedPremove | null>(null);
  const recordedMatchRef = useRef<boolean>(false);
  const lowClockWarnedRef = useRef<{ w: boolean; b: boolean }>({ w: false, b: false });

  const isLocal2P = opponentMode === 'local2p';
  const effectiveTrainingMode = trainingMode && !appealMode;

  useEffect(() => {
    onImmersiveChange?.(viewMode !== 'lobby');
    return () => onImmersiveChange?.(false);
  }, [viewMode, onImmersiveChange]);

  useEffect(() => {
    queuedPremoveRef.current = queuedPremove;
  }, [queuedPremove]);

  const selectedOpening = useMemo(() => {
    if (isLocal2P || selectedBot !== 'amenadiel' || selectedOpeningId === 'free') return null;
    return OPENING_CATALOG.find((o) => o.id === selectedOpeningId) || null;
  }, [isLocal2P, selectedBot, selectedOpeningId]);

  const openingMovesList = useMemo(
    () => (selectedOpening ? selectedOpening.moves.split(' ') : []),
    [selectedOpening]
  );

  const filteredOpenings = useMemo(() => {
    const q = openingSearch.trim().toLowerCase();
    return OPENING_CATALOG.filter((o) => {
      if (openingCategory !== 'Todas' && o.category !== openingCategory) return false;
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        o.eco.toLowerCase().includes(q) ||
        (o.summary || '').toLowerCase().includes(q)
      );
    });
  }, [openingSearch, openingCategory]);

  const chessInstance = useMemo(() => new Chess(fen), [fen]);
  const turn = chessInstance.turn();
  const isBoardGameOver = chessInstance.isGameOver();
  const isGameOver = isBoardGameOver || manualTermination !== null;
  const isPlayerTurn =
    viewMode === 'match' && !isGameOver && (isLocal2P || turn === playerColor);

  // Track visibility changes & move timing during active Fischer Appeal match
  useEffect(() => {
    if (!appealMode || viewMode !== 'match' || isGameOver) return;
    const onVisibility = () => {
      if (document.hidden) {
        appealTabSwitchesRef.current += 1;
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [appealMode, viewMode, isGameOver]);

  const flipped = useMemo(() => {
    if (isLocal2P) {
      return autoFlip2P ? turn === 'b' : manualFlip;
    }
    return playerColor === 'b';
  }, [isLocal2P, autoFlip2P, turn, manualFlip, playerColor]);

  const gameResultInfo = useMemo(() => {
    if (manualTermination) return manualTermination;
    if (!isBoardGameOver) return null;
    if (chessInstance.isCheckmate()) {
      const winnerSide = turn === 'w' ? 'Negras' : 'Blancas';
      const playerWon = isLocal2P ? true : turn !== playerColor;
      return {
        result: (turn === 'w' ? '0-1' : '1-0') as '1-0' | '0-1',
        reason: 'checkmate' as const,
        label: isLocal2P
          ? `¡Jaque mate! Ganan las ${winnerSide}.`
          : playerWon
            ? `¡Victoria por jaque mate! Venciste con ${winnerSide}.`
            : `Jaque mate. Ganan las ${winnerSide}.`,
        playerOutcome: (playerWon ? 'win' : 'loss') as 'win' | 'loss',
      };
    }
    return {
      result: '1/2-1/2' as const,
      reason: 'draw' as const,
      label: 'Partida finalizada en tablas.',
      playerOutcome: 'draw' as const,
    };
  }, [manualTermination, isBoardGameOver, chessInstance, turn, isLocal2P, playerColor]);

  const theoryStatus = useMemo(() => {
    if (isLocal2P || selectedBot !== 'amenadiel' || !selectedOpening || openingMovesList.length === 0) {
      return null;
    }
    let matchedCount = 0;
    for (let i = 0; i < Math.min(history.length, openingMovesList.length); i++) {
      if (history[i].san === openingMovesList[i]) {
        matchedCount++;
      } else {
        break;
      }
    }
    const stillInBook = matchedCount === history.length && matchedCount < openingMovesList.length;
    const completedBook = matchedCount === openingMovesList.length;
    const expectedNextSan = stillInBook ? openingMovesList[matchedCount] : null;
    return {
      matchedCount,
      totalCount: openingMovesList.length,
      stillInBook,
      completedBook,
      expectedNextSan,
    };
  }, [isLocal2P, selectedBot, selectedOpening, openingMovesList, history]);

  // Mark mastered ECO opening once reached
  useEffect(() => {
    if (selectedOpening && theoryStatus?.completedBook) {
      const updated = markOpeningMastered(selectedOpening.id);
      setMasteredOpenings(updated);
    }
  }, [selectedOpening, theoryStatus?.completedBook]);

  const buildMatchPgn = useCallback(
    (resultTag: string) => {
      const botProfile = BOT_PROFILES[selectedBot];
      const whiteName = isLocal2P
        ? 'Jugador 1 (Blancas)'
        : playerColor === 'w'
          ? 'Tú'
          : `${botProfile.name} (${botProfile.elo})`;
      const blackName = isLocal2P
        ? 'Jugador 2 (Negras)'
        : playerColor === 'b'
          ? 'Tú'
          : `${botProfile.name} (${botProfile.elo})`;

      const moveTokens: string[] = [];
      for (let i = 0; i < history.length; i += 2) {
        const w = history[i];
        const b = history[i + 1];
        moveTokens.push(`${w.moveNumber}. ${w.san}${b ? ` ${b.san}` : ''}`);
      }
      const openingHeader = selectedOpening
        ? `[ECO "${selectedOpening.eco}"]\n[Opening "${selectedOpening.name}"]\n`
        : '';
      return `[Event "${isLocal2P ? 'Duelo Local 2J' : appealMode ? 'Apelación Oficial Fair Play' : 'Duelo'} — Ajedrez"]\n[White "${whiteName}"]\n[Black "${blackName}"]\n[Result "${resultTag}"]\n${openingHeader}\n${moveTokens.join(' ')} ${resultTag}`;
    },
    [selectedBot, isLocal2P, appealMode, playerColor, history, selectedOpening]
  );

  // Record Legend Medal + Save Completed Game once per finished match (+ Fischer Appeal check)
  useEffect(() => {
    if (viewMode !== 'match' || !gameResultInfo || recordedMatchRef.current || history.length === 0) {
      return;
    }
    recordedMatchRef.current = true;
    setPostGameDismissed(false);

    const pgn = buildMatchPgn(gameResultInfo.result);
    const botProfile = BOT_PROFILES[selectedBot];

    if (!isLocal2P) {
      const medals = recordBotOutcome(selectedBot, gameResultInfo.playerOutcome);
      setLegendMedals(medals);
    }

    const updatedHistory = saveGameToHistory({
      title: isLocal2P ? 'Duelo Local 2 Jugadores' : `Tú vs ${botProfile.name}`,
      white: isLocal2P
        ? 'Jugador 1'
        : playerColor === 'w'
          ? 'Tú'
          : botProfile.name,
      black: isLocal2P
        ? 'Jugador 2'
        : playerColor === 'b'
          ? 'Tú'
          : botProfile.name,
      result: gameResultInfo.result,
      pgn,
      source: isLocal2P ? 'local2p' : 'bot',
      eco: selectedOpening?.eco,
      openingName: selectedOpening?.name,
    });
    setSavedGames(updatedHistory);

    if (profile && !isLocal2P) {
      void saveCloudGame({
        ownerUid: profile.uid,
        whiteUid: playerColor === 'w' ? profile.uid : `bot:${selectedBot}`,
        blackUid: playerColor === 'b' ? profile.uid : `bot:${selectedBot}`,
        whiteName: playerColor === 'w' ? profile.displayName : botProfile.name,
        blackName: playerColor === 'b' ? profile.displayName : botProfile.name,
        mode: appealMode ? 'appeal' : 'bot',
        timeControl,
        result: gameResultInfo.result,
        winner:
          gameResultInfo.playerOutcome === 'win'
            ? playerColor
            : gameResultInfo.playerOutcome === 'draw'
              ? 'draw'
              : playerColor === 'w'
                ? 'b'
                : 'w',
        pgn,
        eco: selectedOpening?.eco || '',
        openingName: selectedOpening?.name || `Vs ${botProfile.name}`,
        accuracyWhite: 0,
        accuracyBlack: 0,
      }).catch(() => {});
    }

    if (appealMode && selectedBot === 'fischer' && profile) {
      setAppealEvaluating(true);
      setAppealVerdict(null);
      void (async () => {
        try {
          const verdict = await evaluateFischerAppeal({
            pgn,
            playerColor,
            outcome: gameResultInfo.playerOutcome,
            skillLevel: profile.skillLevel || 'intermedio',
            telemetry: {
              tabSwitches: appealTabSwitchesRef.current,
              moveDurationsMs: appealMoveDurationsRef.current,
            },
          });
          await recordFischerAppealOutcome({
            uid: profile.uid,
            prevAttempts: priv?.appealAttempts || 0,
            passed: verdict.passed,
          });
          setAppealVerdict(verdict);
          if (verdict.passed) {
            onAppealResolved?.();
          }
        } catch (err) {
          setAppealVerdict({
            passed: false,
            accuracy: 0,
            acpl: 0,
            tabSwitches: appealTabSwitchesRef.current,
            verdictTitle: 'No se pudo completar la evaluación',
            amenadielVerdict:
              err instanceof Error ? err.message : 'Intenta nuevamente verificar tu partida ante Fischer.',
          });
        } finally {
          setAppealEvaluating(false);
        }
      })();
    }
  }, [
    viewMode,
    gameResultInfo,
    history.length,
    buildMatchPgn,
    selectedBot,
    isLocal2P,
    playerColor,
    selectedOpening,
    profile,
    priv?.appealAttempts,
    appealMode,
    timeControl,
    onAppealResolved,
  ]);

  const startArenaSession = useCallback(
    (mode: MatchOpponent, skipIntro = false, forceAppeal = false) => {
      if (mode !== 'local2p' && !forceAppeal && !appealMode) {
        const botMeta = BOT_PROFILES[mode];
        if (botMeta.isProOnly && !userHasPro) {
          onOpenPlans();
          return;
        }
      }

      botAbortRef.current?.abort();
      coachAbortRef.current?.abort();
      stockfishEngine.stopCurrent();

      setOpponentMode(mode);
      if (mode !== 'local2p') {
        setSelectedBot(mode);
      }

      const opening =
        mode === 'amenadiel' && selectedOpeningId !== 'free'
          ? OPENING_CATALOG.find((o) => o.id === selectedOpeningId) || null
          : null;

      let resolvedColor: PieceColor = 'w';
      if (mode !== 'local2p') {
        if (opening) {
          resolvedColor = opening.side || 'w';
        } else if (colorPref === 'random') {
          resolvedColor = Math.random() < 0.5 ? 'w' : 'b';
        } else {
          resolvedColor = colorPref;
        }
      }

      const tc = TIME_CONTROLS.find((t) => t.id === (forceAppeal ? '10+0' : timeControl)) || TIME_CONTROLS[0];
      if (forceAppeal) {
        setTimeControl('10+0');
        setTrainingMode(false);
      }

      const initialMsg =
        mode === 'local2p'
          ? 'Modo presencial 2 Jugadores: pasen el dispositivo tras cada jugada.'
          : forceAppeal
            ? 'Prueba de Apelación Oficial: demuestra tu nivel real frente a Bobby Fischer sin cambiar de pantalla ni usar ayudas.'
            : opening
              ? `Practicaremos ${opening.eco}, ${opening.name}. ${opening.summary || ''}`
              : BOT_PROFILES[mode].greeting;

      recordedMatchRef.current = false;
      lowClockWarnedRef.current = { w: false, b: false };
      appealTabSwitchesRef.current = 0;
      appealMoveDurationsRef.current = [];
      appealTurnStartRef.current = Date.now();
      setAppealVerdict(null);
      setAppealEvaluating(false);

      setPlayerColor(resolvedColor);
      setManualFlip(false);
      setFen(DEFAULT_FEN);
      setHistory([]);
      setBotThinking(false);
      setQueuedPremove(null);
      setHintTier(0);
      setShowInlineHintStrip(false);
      setLastFeedback(null);
      setTheoryDeviation(null);
      setPlayerPreLines([]);
      setEvalWhiteCp(20);
      setMateWhite(null);
      setBotTelemetry({});
      setBotComment(initialMsg);
      setBotMood('calm');
      setManualTermination(null);
      setConfirmResign(false);
      setPostGameDismissed(false);
      setMobileSheet('none');
      setWhiteTimeSec(tc.baseSec);
      setBlackTimeSec(tc.baseSec);

      playChessSound('start', soundEnabled);

      if (mode === 'local2p' || skipIntro) {
        setViewMode('match');
      } else {
        setViewMode('vs');
      }
    },
    [selectedOpeningId, colorPref, timeControl, soundEnabled, appealMode, userHasPro, onOpenPlans]
  );

  // Auto-launch monitored Fischer appeal duel when appealMode flips to true
  useEffect(() => {
    if (appealMode) {
      startArenaSession('fischer', true, true);
    }
  }, [appealMode, startArenaSession]);

  // Brief ~1.1s VS Intro Banner auto-transition
  useEffect(() => {
    if (viewMode !== 'vs') return;
    const timer = window.setTimeout(() => {
      setViewMode('match');
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [viewMode]);

  // Active Chess Clock Countdown when Time Control != 'none'
  useEffect(() => {
    if (viewMode !== 'match' || timeControl === 'none' || isGameOver || history.length === 0) {
      return;
    }

    const interval = window.setInterval(() => {
      if (turn === 'w') {
        setWhiteTimeSec((prev) => {
          const next = Math.max(0, prev - 0.25);
          if (next <= 10 && next > 0 && !lowClockWarnedRef.current.w) {
            lowClockWarnedRef.current.w = true;
            playChessSound('tick', soundEnabled);
          }
          if (next <= 0) {
            playChessSound('end', soundEnabled);
            setManualTermination({
              result: '0-1',
              reason: 'flag',
              label: '¡Se acabó el tiempo de Blancas! Ganan las Negras.',
              playerOutcome: isLocal2P ? 'win' : playerColor === 'b' ? 'win' : 'loss',
            });
          }
          return next;
        });
      } else {
        setBlackTimeSec((prev) => {
          const next = Math.max(0, prev - 0.25);
          if (next <= 10 && next > 0 && !lowClockWarnedRef.current.b) {
            lowClockWarnedRef.current.b = true;
            playChessSound('tick', soundEnabled);
          }
          if (next <= 0) {
            playChessSound('end', soundEnabled);
            setManualTermination({
              result: '1-0',
              reason: 'flag',
              label: '¡Se acabó el tiempo de Negras! Ganan las Blancas.',
              playerOutcome: isLocal2P ? 'win' : playerColor === 'w' ? 'win' : 'loss',
            });
          }
          return next;
        });
      }
    }, 250);

    return () => window.clearInterval(interval);
  }, [viewMode, timeControl, isGameOver, history.length, turn, soundEnabled, isLocal2P, playerColor]);

  const exitMatchToLobby = () => {
    botAbortRef.current?.abort();
    coachAbortRef.current?.abort();
    stockfishEngine.stopCurrent();
    setQueuedPremove(null);
    setBotThinking(false);
    setViewMode('lobby');
    if (appealMode) {
      onExitAppeal?.();
    }
  };

  // Trigger Bot Turn automatically
  useEffect(() => {
    if (viewMode !== 'match' || isLocal2P || isGameOver || turn === playerColor) return;

    botAbortRef.current?.abort();
    const controller = new AbortController();
    botAbortRef.current = controller;

    setBotThinking(true);
    setHintTier(0);
    setShowInlineHintStrip(false);

    const timer = window.setTimeout(async () => {
      try {
        const sanHistory = history.map((h) => h.san);
        const res = await computeBotMove({
          botId: selectedBot,
          fen,
          sanHistory,
          openingMoves: selectedBot === 'amenadiel' ? openingMovesList : undefined,
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        const nextChess = new Chess(fen);
        const moved = nextChess.move({
          from: res.from,
          to: res.to,
          promotion: res.promotion || 'q',
        });
        if (!moved) return;

        if (moved.san.includes('#')) {
          playChessSound('end', soundEnabled);
          triggerHaptic('end', hapticsEnabled);
        } else if (moved.san.includes('+')) {
          playChessSound('check', soundEnabled);
          triggerHaptic('check', hapticsEnabled);
        } else if (moved.isKingsideCastle() || moved.isQueensideCastle()) {
          playChessSound('castle', soundEnabled);
          triggerHaptic('move', hapticsEnabled);
        } else if (moved.captured) {
          playChessSound('capture', soundEnabled);
          triggerHaptic('capture', hapticsEnabled);
        } else {
          playChessSound('move', soundEnabled);
          triggerHaptic('move', hapticsEnabled);
        }

        // Apply increment to bot clock
        const tc = TIME_CONTROLS.find((t) => t.id === timeControl);
        if (tc && tc.incSec > 0) {
          if (moved.color === 'w') setWhiteTimeSec((s) => s + tc.incSec);
          else setBlackTimeSec((s) => s + tc.incSec);
        }

        const nextRecord: ArenaMoveRecord = {
          ply: history.length + 1,
          moveNumber: Math.floor(history.length / 2) + 1,
          color: moved.color,
          san: moved.san,
          uci: res.uci,
          from: moved.from,
          to: moved.to,
          fenBefore: fen,
          fenAfter: nextChess.fen(),
          comment: res.commentary,
        };

        setHistory((prev) => [...prev, nextRecord]);
        setFen(nextChess.fen());
        setBotComment(res.commentary);
        setBotMood(res.mood);
        setBotTelemetry({ depth: res.depth, nps: res.nps });
        setEvalWhiteCp(res.evalWhiteCp);
        setMateWhite(res.mateWhite);
        setBotThinking(false);
        appealTurnStartRef.current = Date.now();

        const pending = queuedPremoveRef.current;
        if (pending && !nextChess.isGameOver()) {
          setQueuedPremove(null);
          try {
            const checkMove = new Chess(nextChess.fen()).move({
              from: pending.from,
              to: pending.to,
              promotion: pending.promotion || 'q',
            });
            if (checkMove) {
              const updatedHistory = [...history, nextRecord];
              window.setTimeout(() => {
                executePlayerMove(
                  pending.from,
                  pending.to,
                  pending.promotion,
                  nextChess.fen(),
                  updatedHistory
                );
              }, 85);
            }
          } catch {
            // discard illegal premove
          }
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setBotThinking(false);
        }
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    viewMode,
    isLocal2P,
    fen,
    turn,
    playerColor,
    isGameOver,
    selectedBot,
    history,
    openingMovesList,
    soundEnabled,
    hapticsEnabled,
    timeControl,
  ]);

  // Evaluate active player's turn position in Training Mode (disabled during Appeal)
  useEffect(() => {
    if (viewMode !== 'match' || !effectiveTrainingMode || !isPlayerTurn || botThinking || isLocal2P) return;

    coachAbortRef.current?.abort();
    const controller = new AbortController();
    coachAbortRef.current = controller;

    const timer = window.setTimeout(async () => {
      try {
        const res = await stockfishEngine.evaluatePosition(
          fen,
          13,
          3,
          (lines) => {
            if (!controller.signal.aborted) {
              setPlayerPreLines(lines);
            }
          },
          controller.signal
        );
        if (!controller.signal.aborted) {
          setPlayerPreLines(res.lines);
          setEvalWhiteCp(res.evalWhiteCp);
          setMateWhite(res.mateWhite);
        }
      } catch {
        // ignore abort
      }
    }, 90);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [viewMode, effectiveTrainingMode, isPlayerTurn, botThinking, isLocal2P, fen]);

  const coachReport = useMemo(() => {
    if (viewMode !== 'match' || !effectiveTrainingMode || isLocal2P) return null;
    return generatePositionalCoachReport(fen, playerColor, history.length, playerPreLines);
  }, [viewMode, effectiveTrainingMode, isLocal2P, fen, playerColor, history.length, playerPreLines]);

  const executePlayerMove = (
    from: string,
    to: string,
    promotion?: string,
    fenOverride?: string,
    historyOverride?: ArenaMoveRecord[]
  ): boolean => {
    const activeFen = fenOverride ?? fen;
    const activeHistory = historyOverride ?? history;
    const chess = new Chess(activeFen);
    if (chess.isGameOver()) return false;
    if (!isLocal2P && chess.turn() !== playerColor) return false;

    try {
      const moved = chess.move({ from, to, promotion: promotion || 'q' });
      if (!moved) return false;

      if (moved.san.includes('#')) {
        playChessSound('end', soundEnabled);
        triggerHaptic('end', hapticsEnabled);
      } else if (moved.san.includes('+')) {
        playChessSound('check', soundEnabled);
        triggerHaptic('check', hapticsEnabled);
      } else if (moved.isKingsideCastle() || moved.isQueensideCastle()) {
        playChessSound('castle', soundEnabled);
        triggerHaptic('move', hapticsEnabled);
      } else if (moved.captured) {
        playChessSound('capture', soundEnabled);
        triggerHaptic('capture', hapticsEnabled);
      } else {
        playChessSound('move', soundEnabled);
        triggerHaptic('move', hapticsEnabled);
      }

      // Record human move timing for appeal fair-play check
      if (appealMode) {
        const elapsed = Date.now() - appealTurnStartRef.current;
        if (elapsed > 0) appealMoveDurationsRef.current.push(elapsed);
      }

      // Apply increment
      const tc = TIME_CONTROLS.find((t) => t.id === timeControl);
      if (tc && tc.incSec > 0) {
        if (moved.color === 'w') setWhiteTimeSec((s) => s + tc.incSec);
        else setBlackTimeSec((s) => s + tc.incSec);
      }

      const uci = `${from}${to}${moved.promotion || ''}`;
      const newRecord: ArenaMoveRecord = {
        ply: activeHistory.length + 1,
        moveNumber: Math.floor(activeHistory.length / 2) + 1,
        color: moved.color,
        san: moved.san,
        uci,
        from: moved.from,
        to: moved.to,
        fenBefore: activeFen,
        fenAfter: chess.fen(),
      };

      // Check Opening Theory Compliance when training with Amenadiel
      let deviatedFromTheory = false;
      if (!isLocal2P && selectedBot === 'amenadiel' && theoryStatus?.stillInBook && theoryStatus.expectedNextSan) {
        if (moved.san !== theoryStatus.expectedNextSan) {
          deviatedFromTheory = true;
          const deviationMsg = `Te desviaste de ${selectedOpening?.name}: jugaste ${moved.san}, la teoría era ${theoryStatus.expectedNextSan}.`;
          setTheoryDeviation({
            playedSan: moved.san,
            expectedSan: theoryStatus.expectedNextSan,
          });
          setBotComment(deviationMsg);
          setBotMood('concerned');
        } else {
          setTheoryDeviation(null);
        }
      }

      // Immediate Bot Reaction (check/capture/castle before async eval)
      if (!isLocal2P && !deviatedFromTheory) {
        const immediateReaction = reactToPlayerMove({
          botId: selectedBot,
          san: moved.san,
          isCheck: moved.san.includes('+'),
          isCapture: Boolean(moved.captured),
          isCastle: moved.isKingsideCastle() || moved.isQueensideCastle(),
        });
        if (immediateReaction) {
          setBotComment(immediateReaction.commentary);
          setBotMood(immediateReaction.mood);
        }
      }

      if (!isLocal2P && effectiveTrainingMode && !fenOverride && playerPreLines.length > 0) {
        const preBest = playerPreLines[0];
        const preBestUci = preBest?.pvUci[0] || uci;
        const preBestSan = preBest?.pvSan[0] || moved.san;
        const evalBeforeW = normalizeScoreToWhiteCp(preBest.scoreCp, preBest.mate, playerColor);
        const mateBeforeW =
          preBest.mate !== null ? (playerColor === 'w' ? preBest.mate : -preBest.mate) : null;

        const parsedMove: ParsedMove = {
          ...newRecord,
          promotion: moved.promotion,
          captured: moved.captured,
          flags: moved.flags,
        };
        stockfishEngine
          .evaluatePosition(chess.fen(), 10, 1)
          .then((afterRes) => {
            const secGap =
              playerPreLines.length >= 2
                ? Math.abs(
                    normalizeScoreToWhiteCp(
                      playerPreLines[0].scoreCp,
                      playerPreLines[0].mate,
                      playerColor
                    ) -
                      normalizeScoreToWhiteCp(
                        playerPreLines[1].scoreCp,
                        playerPreLines[1].mate,
                        playerColor
                      )
                  )
                : 0;

            const { classification, cpLoss } = classifyMove({
              move: parsedMove,
              isBookMove:
                Boolean(
                  selectedBot === 'amenadiel' &&
                    theoryStatus?.stillInBook &&
                    moved.san === theoryStatus.expectedNextSan
                ) ||
                (activeHistory.length < 4 && preBestUci === uci),
              evalBeforeWhiteCp: evalBeforeW,
              evalAfterWhiteCp: afterRes.evalWhiteCp,
              mateBeforeWhite: mateBeforeW,
              mateAfterWhite: afterRes.mateWhite,
              bestMoveUci: preBestUci,
              secondBestGapCp: secGap,
            });

            newRecord.classification = classification;

            // Dynamic second-stage reaction on brilliant / blunder / mistake
            if (!deviatedFromTheory) {
              const richReaction = reactToPlayerMove({
                botId: selectedBot,
                san: moved.san,
                classification,
                isCheck: moved.san.includes('+'),
                isCapture: Boolean(moved.captured),
                isCastle: moved.isKingsideCastle() || moved.isQueensideCastle(),
              });
              if (richReaction) {
                setBotComment(richReaction.commentary);
                setBotMood(richReaction.mood);
              }
            }

            let note = '';
            if (classification === 'book') {
              note = `Jugada teórica exacta (${moved.san}). Sigues el esquema principal de la apertura.`;
            } else if (classification === 'brilliant') {
              note = `¡Sacrificio brillante! ${moved.san} crea problemas tácticos concretos.`;
            } else if (classification === 'best' || classification === 'great') {
              note = `¡Exacto! ${moved.san} mantiene el plan óptimo de ataque y defensa.`;
            } else if (classification === 'excellent' || classification === 'good') {
              note = `Buena decisión. ${preBestSan !== moved.san ? `También existía ${preBestSan}.` : ''}`;
            } else if (classification === 'inaccuracy') {
              note = `Imprecisión (-${(cpLoss / 100).toFixed(1)}). ${preBestSan} era más precisa para tu plan.`;
            } else {
              note = `Cuidado: ${moved.san} cede ventaja importante (-${(cpLoss / 100).toFixed(1)}). ${preBestSan} protegía mejor la posición.`;
            }

            setLastFeedback({
              classification,
              san: moved.san,
              bestSan: preBestSan,
              cpLoss,
              note,
            });
          })
          .catch(() => {});
      }

      setHistory((prev) => [...prev, newRecord]);
      setFen(chess.fen());
      setQueuedPremove(null);
      setHintTier(0);
      setShowInlineHintStrip(false);
      return true;
    } catch {
      return false;
    }
  };

  const handlePlayerMove = (from: string, to: string, promotion?: string): boolean => {
    if (!isPlayerTurn || botThinking) return false;
    return executePlayerMove(from, to, promotion);
  };

  const handlePremoveChange = (pm: QueuedPremove | null) => {
    setQueuedPremove(pm);
    if (pm) {
      playChessSound('premove', soundEnabled);
    }
  };

  const handleUndo = () => {
    if (appealMode || botThinking || history.length === 0 || isGameOver) return;
    botAbortRef.current?.abort();
    coachAbortRef.current?.abort();
    stockfishEngine.stopCurrent();
    setQueuedPremove(null);

    if (isLocal2P) {
      const sliced = history.slice(0, -1);
      const nextFen = sliced.length > 0 ? sliced[sliced.length - 1].fenAfter : DEFAULT_FEN;
      setHistory(sliced);
      setFen(nextFen);
      return;
    }

    let targetIdx = history.length - 1;
    while (targetIdx >= 0 && history[targetIdx].color !== playerColor) {
      targetIdx--;
    }
    if (targetIdx < 0) {
      startArenaSession(opponentMode, true);
      return;
    }

    const sliced = history.slice(0, targetIdx);
    const nextFen = sliced.length > 0 ? sliced[sliced.length - 1].fenAfter : DEFAULT_FEN;
    setHistory(sliced);
    setFen(nextFen);
    setLastFeedback(null);
    setTheoryDeviation(null);
    setHintTier(0);
    setShowInlineHintStrip(false);
  };

  const handleOfferDraw = () => {
    if (isGameOver) return;
    if (isLocal2P) {
      playChessSound('draw', soundEnabled);
      setManualTermination({
        result: '1/2-1/2',
        reason: 'draw',
        label: 'Tablas acordadas entre ambos jugadores.',
        playerOutcome: 'draw',
      });
      setMobileSheet('none');
      return;
    }

    const botColor: PieceColor = playerColor === 'w' ? 'b' : 'w';
    const res = evaluateDrawOffer(selectedBot, evalWhiteCp, botColor, history.length);
    setBotComment(res.reply);
    setBotMood(res.mood);
    setMobileSheet('none');

    if (res.accepted) {
      playChessSound('draw', soundEnabled);
      setManualTermination({
        result: '1/2-1/2',
        reason: 'draw',
        label: `${BOT_PROFILES[selectedBot].name} aceptó tu oferta de tablas.`,
        playerOutcome: 'draw',
      });
    } else {
      playChessSound('illegal', soundEnabled);
    }
  };

  const handleResignConfirmed = () => {
    if (isGameOver) return;
    playChessSound('resign', soundEnabled);
    triggerHaptic('end', hapticsEnabled);
    const winnerRes = isLocal2P
      ? turn === 'w'
        ? '0-1'
        : '1-0'
      : playerColor === 'w'
        ? '0-1'
        : '1-0';
    const winnerSide = winnerRes === '1-0' ? 'Blancas' : 'Negras';

    setConfirmResign(false);
    setMobileSheet('none');
    setManualTermination({
      result: winnerRes,
      reason: 'resign',
      label: isLocal2P
        ? `Rendición. Ganan las ${winnerSide}.`
        : `Te rendiste ante ${BOT_PROFILES[selectedBot].name}.`,
      playerOutcome: isLocal2P ? 'win' : 'loss',
    });
  };

  const handleExportToAnalyzer = () => {
    const resTag = gameResultInfo?.result || '*';
    const pgn = buildMatchPgn(resTag);
    exitMatchToLobby();
    onSendGameToAnalyzer(pgn, !isLocal2P && playerColor === 'b');
  };

  const handleQuickHint = () => {
    if (!effectiveTrainingMode || isLocal2P) return;
    if (!showInlineHintStrip || hintTier === 0) {
      setShowInlineHintStrip(true);
      setHintTier(2);
    } else {
      setShowInlineHintStrip(false);
      setHintTier(0);
    }
  };

  const hintArrows = useMemo<BoardArrow[]>(() => {
    if (viewMode !== 'match' || isLocal2P || appealMode) return [];
    if (selectedBot === 'amenadiel' && theoryStatus?.stillInBook && theoryStatus.expectedNextSan && hintTier >= 2) {
      try {
        const tmp = new Chess(fen);
        const match = tmp.moves({ verbose: true }).find((m) => m.san === theoryStatus.expectedNextSan);
        if (match) return [{ from: match.from, to: match.to, color: 'emerald' }];
      } catch {
        // fallback
      }
    }
    if (!effectiveTrainingMode || hintTier < 2 || !coachReport?.hintBestMoveUci) return [];
    const uci = coachReport.hintBestMoveUci;
    if (uci.length < 4) return [];
    return [{ from: uci.slice(0, 2), to: uci.slice(2, 4), color: 'emerald' }];
  }, [viewMode, isLocal2P, appealMode, selectedBot, theoryStatus, fen, effectiveTrainingMode, hintTier, coachReport?.hintBestMoveUci]);

  const lastMove = history.length > 0 ? history[history.length - 1] : null;
  const materialDiff = useMemo(() => {
    const m = getBoardMaterial(fen);
    return m.white - m.black;
  }, [fen]);
  const capturedMap = useMemo(() => getCapturedPieces(fen), [fen]);
  const activeProfile = BOT_PROFILES[selectedBot];
  const moodMeta = BOT_MOOD_LABELS[botMood];

  // =========================================================================
  // STAGE 1: CHESS.COM-STYLE LOBBY
  // =========================================================================
  if (viewMode === 'lobby') {
    return (
      <div className="space-y-6">
        {/* Featured Coach Card: Amenadiel + Opening Library */}
        <section className="rounded-xl bg-[#211F1C] border border-white/[0.09] overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-white/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#1B1A17]">
            <button
              type="button"
              onClick={() => {
                setOpponentMode('amenadiel');
                setSelectedBot('amenadiel');
              }}
              className="flex items-center gap-4 text-left cursor-pointer group"
            >
              <img
                src={BOT_PROFILES.amenadiel.avatar}
                alt="Retrato de Amenadiel"
                referrerPolicy="no-referrer"
                className={`w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-xl object-cover shrink-0 border-2 transition-colors ${
                  selectedBot === 'amenadiel' && opponentMode !== 'local2p'
                    ? 'border-[#81B64C]'
                    : 'border-white/15 group-hover:border-white/30'
                }`}
              />
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="font-display font-bold text-lg sm:text-xl text-[#F3F1EC]">
                    {BOT_PROFILES.amenadiel.name}
                  </h1>
                  <span className="font-mono tabular-nums text-xs font-semibold text-[#D9A441]">
                    {BOT_PROFILES.amenadiel.elo}
                  </span>
                  {legendMedals.amenadiel && legendMedals.amenadiel.wins > 0 && (
                    <span className="inline-flex items-center gap-1 text-xs font-mono text-[#95C662]">
                      <Crown className="w-3.5 h-3.5 text-[#D9A441]" />
                      {legendMedals.amenadiel.wins}
                    </span>
                  )}
                </div>
                <p className="text-xs font-medium text-[#95C662]">
                  {BOT_PROFILES.amenadiel.subtitle}
                </p>
                <p className="text-xs text-[#B4B0A8] max-w-2xl leading-relaxed">
                  {BOT_PROFILES.amenadiel.styleSummary}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => startArenaSession('amenadiel')}
              className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#81B64C] hover:bg-[#93C75D] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-sm shrink-0"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Entrenar con Amenadiel</span>
            </button>
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#D9A441] shrink-0" />
                <h2 className="text-xs sm:text-sm font-semibold text-[#F3F1EC]">
                  Biblioteca de Aperturas ({OPENING_CATALOG.length} líneas · {masteredOpenings.length} dominadas)
                </h2>
              </div>

              <div className="relative w-full md:w-72">
                <Search className="w-3.5 h-3.5 text-[#7D7970] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={openingSearch}
                  onChange={(e) => setOpeningSearch(e.target.value)}
                  placeholder="Buscar apertura o código ECO (ej. Siciliana, C65)…"
                  className="w-full min-h-[40px] pl-8 pr-3 py-1.5 rounded-lg bg-[#161512] border border-white/10 text-xs text-[#F3F1EC] placeholder:text-[#7D7970] focus:outline-none focus:border-[#81B64C]"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {OPENING_CATEGORIES.map((cat) => {
                const active = openingCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setOpeningCategory(cat)}
                    className={`min-h-[36px] px-3 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#81B64C] text-white'
                        : 'bg-[#1B1A17] text-[#B4B0A8] hover:text-[#F3F1EC] border border-white/[0.07]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[300px] overflow-y-auto pr-1">
              <button
                type="button"
                onClick={() => {
                  setOpponentMode('amenadiel');
                  setSelectedBot('amenadiel');
                  setSelectedOpeningId('free');
                }}
                className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                  selectedBot === 'amenadiel' && selectedOpeningId === 'free'
                    ? 'bg-[#2B2823] border-[#81B64C]'
                    : 'bg-[#1B1A17] border-white/[0.07] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#F3F1EC]">
                  <span>Modo Libre Guiado</span>
                  <span className="font-mono text-[11px] text-[#95C662]">Todas</span>
                </div>
                <p className="text-[11px] text-[#B4B0A8] mt-1 leading-relaxed">
                  Juega cualquier apertura desde cero con consejos tácticos y planes en vivo.
                </p>
              </button>

              {filteredOpenings.map((op, idx) => {
                const opKey = op.id || `${op.eco}-${idx}`;
                const active = selectedBot === 'amenadiel' && selectedOpeningId === opKey;
                const mastered = masteredOpenings.includes(opKey);
                return (
                  <div
                    key={opKey}
                    onClick={() => {
                      setOpponentMode('amenadiel');
                      setSelectedBot('amenadiel');
                      setSelectedOpeningId(opKey);
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setOpponentMode('amenadiel');
                        setSelectedBot('amenadiel');
                        setSelectedOpeningId(opKey);
                      }
                    }}
                    className={`text-left p-3 rounded-lg border transition-colors cursor-pointer space-y-1.5 ${
                      active
                        ? 'bg-[#2B2823] border-[#81B64C]'
                        : 'bg-[#1B1A17] border-white/[0.07] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#F3F1EC] truncate flex items-center gap-1.5">
                        {mastered && <CheckCircle2 className="w-3.5 h-3.5 text-[#95C662] shrink-0" />}
                        <span className="truncate">{op.name}</span>
                      </span>
                      <span className="font-mono text-[11px] text-[#D9A441] shrink-0">
                        {op.eco}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#B4B0A8]">
                      <span className="font-mono truncate text-[#7D7970]">{op.moves}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setStudyOpeningModal(op);
                          setStudyPly(0);
                        }}
                        className="px-2 py-0.5 rounded bg-[#81B64C]/18 hover:bg-[#81B64C]/30 text-[#95C662] text-[10px] font-semibold shrink-0 cursor-pointer"
                      >
                        Estudiar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Historical Legends, Stockfish 19 & Local 2-Player Roster */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="font-display font-bold text-base sm:text-lg text-[#F3F1EC]">
              Todos los Campeones Mundiales, Tal (Gratis) y Stockfish 19
            </h2>
            <span className="text-xs text-[#B4B0A8]">
              Mikhail Tal, Amenadiel y Stockfish son 100% gratis · PRO desbloquea a todos los Campeones
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {ALL_CHAMPION_BOT_IDS.map((id) => {
              const bot = BOT_PROFILES[id];
              const active = opponentMode === id;
              const stats = legendMedals[id];
              const isLocked = Boolean(bot.isProOnly && !userHasPro);
              const isFreeAppeal = id === 'fischer' && (profile?.banned || priv?.appealStatus === 'eligible');
              const effectivelyLocked = isLocked && !isFreeAppeal;

              return (
                <div
                  key={id}
                  onClick={() => {
                    setOpponentMode(id);
                    setSelectedBot(id);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setOpponentMode(id);
                      setSelectedBot(id);
                    }
                  }}
                  className={`p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                    active
                      ? 'bg-[#282520] border-[#81B64C]'
                      : 'bg-[#211F1C] border-white/[0.08] hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <img
                      src={bot.avatar}
                      alt={`Retrato de ${bot.name}`}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-xl object-cover shrink-0 border border-white/15 bg-[#161512]"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <h3 className="font-display font-bold text-sm text-[#F3F1EC] truncate flex items-center gap-1.5">
                          <span className="truncate">{bot.name}</span>
                          {bot.isProOnly && !isFreeAppeal && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#D9A441]/18 text-[#E8BC66] border border-[#D9A441]/35 text-[9px] font-bold shrink-0">
                              <Crown className="w-2.5 h-2.5" />
                              PRO
                            </span>
                          )}
                          {isFreeAppeal && (
                            <span className="px-1.5 py-0.5 rounded bg-[#81B64C]/25 text-[#95C662] text-[9px] font-bold shrink-0">
                              APELACIÓN
                            </span>
                          )}
                        </h3>
                        <span className="font-mono tabular-nums text-xs font-bold text-[#D9A441] shrink-0">
                          {bot.elo}
                        </span>
                      </div>
                      <p className="text-[11px] font-medium text-[#95C662]">
                        {bot.era} · {bot.subtitle}
                      </p>
                      <p className="text-xs text-[#B4B0A8] leading-relaxed">{bot.styleSummary}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/[0.07] gap-2">
                    <div className="text-[11px] font-mono text-[#B4B0A8] flex items-center gap-2">
                      {stats && (stats.wins > 0 || stats.draws > 0) ? (
                        <span className="inline-flex items-center gap-1 text-[#D9A441] font-semibold">
                          <Crown className="w-3.5 h-3.5" />
                          <span>
                            {stats.wins}V · {stats.draws}E
                          </span>
                        </span>
                      ) : (
                        <span className="text-[#7D7970]">
                          {effectivelyLocked ? 'Disponible en Plan PRO' : active ? 'Rival seleccionado' : 'Sin duelo aún'}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (effectivelyLocked) {
                          onOpenPlans();
                        } else {
                          startArenaSession(id, false, isFreeAppeal);
                        }
                      }}
                      className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                        effectivelyLocked
                          ? 'bg-[#D9A441]/18 hover:bg-[#D9A441]/30 text-[#E8BC66] border border-[#D9A441]/40'
                          : active
                            ? 'bg-[#81B64C] hover:bg-[#93C75D] text-white'
                            : 'bg-[#2C2925] hover:bg-[#81B64C] text-[#F3F1EC] hover:text-white'
                      }`}
                    >
                      {effectivelyLocked ? <Lock className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                      <span>{effectivelyLocked ? 'Desbloquear' : 'Jugar'}</span>
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Local 2-Player Same Device Card */}
            <div
              onClick={() => setOpponentMode('local2p')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setOpponentMode('local2p');
                }
              }}
              className={`p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                opponentMode === 'local2p'
                  ? 'bg-[#282520] border-[#81B64C]'
                  : 'bg-[#211F1C] border-white/[0.08] hover:border-white/20'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div className="w-16 h-16 rounded-xl bg-[#161512] border border-white/15 flex items-center justify-center shrink-0">
                  <Users className="w-7 h-7 text-[#D9A441]" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-sm sm:text-base text-[#F3F1EC] truncate">
                      2 Jugadores Local
                    </h3>
                    <span className="font-mono text-xs font-bold text-[#95C662] shrink-0">
                      Offline
                    </span>
                  </div>
                  <p className="text-[11px] font-medium text-[#D9A441]">
                    Tablero presencial cara a cara
                  </p>
                  <p className="text-xs text-[#B4B0A8] leading-relaxed">
                    Juega con un amigo en el mismo teléfono o PC con reloj real y giro opcional tras cada jugada.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/[0.07] gap-2">
                <span className="text-[11px] text-[#7D7970]">Sin conexión requerida</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    startArenaSession('local2p');
                  }}
                  className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    opponentMode === 'local2p'
                      ? 'bg-[#81B64C] hover:bg-[#93C75D] text-white'
                      : 'bg-[#2C2925] hover:bg-[#81B64C] text-[#F3F1EC] hover:text-white'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Abrir Tablero</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Match Settings + Personalization Bar */}
        <section className="rounded-xl bg-[#211F1C] border border-white/[0.09] p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-4">
            {/* Color Choice */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#B4B0A8]">Tus piezas:</span>
              <div className="inline-flex items-center p-1 rounded-lg bg-[#161512] border border-white/10">
                {(
                  [
                    { id: 'w', label: 'Blancas' },
                    { id: 'random', label: 'Aleatorio' },
                    { id: 'b', label: 'Negras' },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setColorPref(c.id)}
                    className={`min-h-[34px] px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1 ${
                      colorPref === c.id
                        ? 'bg-[#2C2925] text-[#F3F1EC]'
                        : 'text-[#7D7970] hover:text-[#F3F1EC]'
                    }`}
                  >
                    {c.id === 'random' && <Shuffle className="w-3 h-3" />}
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Time Control */}
            <div className="flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-[#D9A441]" />
              <select
                value={timeControl}
                onChange={(e) => setTimeControl(e.target.value as TimeControlId)}
                aria-label="Control de tiempo"
                className="min-h-[38px] bg-[#161512] text-xs text-[#F3F1EC] border border-white/10 rounded-lg px-2.5 cursor-pointer"
              >
                {TIME_CONTROLS.map((tc) => (
                  <option key={tc.id} value={tc.id}>
                    {tc.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Piece Style */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#B4B0A8]">Piezas:</span>
              <select
                value={pieceStyle}
                onChange={(e) => onUpdatePreferences({ pieceStyle: e.target.value as PieceStyle })}
                aria-label="Estilo visual de piezas"
                className="min-h-[38px] bg-[#161512] text-xs text-[#F3F1EC] border border-white/10 rounded-lg px-2.5 cursor-pointer"
              >
                <option value="classic">Clásico Torneo</option>
                <option value="wood">Madera Tallada</option>
                <option value="modern">Pizarra Moderna</option>
              </select>
            </div>

            {/* Mode Toggle */}
            <button
              type="button"
              onClick={() => setTrainingMode((v) => !v)}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer border ${
                trainingMode
                  ? 'bg-[#2B2823] border-[#81B64C]/55 text-[#95C662]'
                  : 'bg-[#161512] border-white/10 text-[#B4B0A8]'
              }`}
            >
              {trainingMode ? 'Asistente Táctico Activo' : 'Torneo Puro (Sin ayudas)'}
            </button>

            <button
              type="button"
              onClick={() => onUpdatePreferences({ spanishNotation: !spanishNotation })}
              className="min-h-[38px] px-3 rounded-lg bg-[#161512] border border-white/10 text-xs font-mono text-[#B4B0A8] hover:text-[#F3F1EC] cursor-pointer"
            >
              Notación: {spanishNotation ? 'ES (C/A/T/D/R)' : 'INT (N/B/R/Q/K)'}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.07]">
            <label className="inline-flex items-center gap-2 text-xs text-[#B4B0A8] cursor-pointer">
              <input
                type="checkbox"
                checked={autoFlip2P}
                onChange={(e) => setAutoFlip2P(e.target.checked)}
                className="rounded border-white/20 bg-[#161512] accent-[#81B64C]"
              />
              <span>En 2 Jugadores: voltear tablero automáticamente al cambiar turno</span>
            </label>

            <button
              type="button"
              onClick={() => startArenaSession(opponentMode)}
              className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 rounded-lg bg-[#81B64C] hover:bg-[#93C75D] text-white text-sm font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Swords className="w-4 h-4" />
              <span>
                {opponentMode === 'local2p'
                  ? 'Iniciar Duelo 2 Jugadores'
                  : `Iniciar Partida vs ${BOT_PROFILES[opponentMode].name}`}
              </span>
            </button>
          </div>
        </section>

        {/* Saved Recent Games History */}
        {savedGames.length > 0 && (
          <section className="rounded-xl bg-[#211F1C] border border-white/[0.09] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#F3F1EC]">
                <History className="w-4 h-4 text-[#D9A441]" />
                <span>Partidas Recientes Guardadas ({savedGames.length})</span>
              </div>
              <span className="text-[11px] text-[#7D7970]">Guardadas en tu dispositivo</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {savedGames.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-lg bg-[#161512] border border-white/[0.07] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#F3F1EC] truncate">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-[#B4B0A8] font-mono">
                      {item.result}
                      {item.eco ? ` · ${item.eco}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSendGameToAnalyzer(item.pgn, false)}
                      className="min-h-[34px] px-2.5 rounded bg-[#81B64C]/20 hover:bg-[#81B64C]/35 text-[#95C662] text-[11px] font-semibold cursor-pointer"
                    >
                      Analizar
                    </button>
                    <button
                      type="button"
                      onClick={() => setSavedGames(deleteSavedGame(item.id))}
                      aria-label="Eliminar partida guardada"
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded hover:bg-white/10 text-[#7D7970] hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Free Interactive Opening Book Study Modal */}
        {studyOpeningModal && (
          <div
            onClick={() => setStudyOpeningModal(null)}
            className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-lg w-full rounded-2xl bg-[#211F1C] border border-white/15 p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-mono text-[#D9A441]">
                    {studyOpeningModal.eco} · {studyOpeningModal.category || 'Apertura ECO'}
                  </span>
                  <h3 className="font-display font-bold text-base text-[#F3F1EC]">
                    {studyOpeningModal.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setStudyOpeningModal(null)}
                  className="p-1.5 rounded-lg bg-white/5 text-[#B4B0A8]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {(() => {
                const sans = studyOpeningModal.moves.split(' ').filter(Boolean);
                const c = new Chess();
                const clampedPly = Math.min(studyPly, sans.length);
                let lastM: { from: string; to: string } | null = null;
                for (let i = 0; i < clampedPly; i++) {
                  try {
                    const mv = c.move(sans[i]);
                    if (mv) lastM = { from: mv.from, to: mv.to };
                  } catch {
                    break;
                  }
                }
                return (
                  <div className="space-y-3">
                    <div className="max-w-[320px] mx-auto">
                      <ChessBoard
                        fen={c.fen()}
                        flipped={studyOpeningModal.side === 'b'}
                        theme={boardTheme}
                        pieceStyle={pieceStyle}
                        lastMove={lastM}
                        interactive={false}
                      />
                    </div>
                    <p className="text-xs text-[#DFDCD4] bg-[#161512] border border-white/10 rounded-lg p-3 leading-relaxed">
                      {studyOpeningModal.summary || 'Estudia la secuencia exacta jugada a jugada antes de practicarla contra Amenadiel.'}
                    </p>
                    <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                      {sans.map((s, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setStudyPly(idx + 1)}
                          className={`px-2 py-1 rounded cursor-pointer ${
                            clampedPly === idx + 1
                              ? 'bg-[#81B64C] text-white font-bold'
                              : 'bg-[#161512] text-[#C8C3BA] hover:bg-white/10'
                          }`}
                        >
                          {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                          {formatSanDisplay(s, spanishNotation)}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setStudyPly((p) => Math.max(0, p - 1))}
                        className="min-h-[40px] rounded-xl bg-[#2B2823] text-xs font-semibold text-[#F3F1EC]"
                      >
                        Anterior
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudyPly((p) => Math.min(sans.length, p + 1))}
                        className="min-h-[40px] rounded-xl bg-[#2B2823] text-xs font-semibold text-[#F3F1EC]"
                      >
                        Siguiente
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const targetId = studyOpeningModal.id || 'free';
                          setSelectedOpeningId(targetId);
                          setStudyOpeningModal(null);
                          startArenaSession('amenadiel');
                        }}
                        className="min-h-[40px] rounded-xl bg-[#81B64C] hover:bg-[#93C75D] text-xs font-semibold text-white"
                      >
                        Practicar
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // STAGE 1.5: BRIEF SKIPPABLE "VS" DUEL INTRO BANNER
  // =========================================================================
  if (viewMode === 'vs' && !isLocal2P) {
    return (
      <div
        onClick={() => setViewMode('match')}
        className="fixed inset-0 z-[60] bg-[#161512] flex items-center justify-center p-6 cursor-pointer select-none"
      >
        <div className="animate-vs-reveal max-w-md w-full rounded-2xl bg-[#211F1C] border border-[#81B64C]/40 p-6 text-center space-y-5 shadow-2xl">
          <div className="text-xs font-mono uppercase tracking-widest text-[#95C662]">
            Preparando Tablero
          </div>

          <div className="flex items-center justify-center gap-5">
            <div className="flex flex-col items-center gap-2">
              <div className="w-16 h-16 rounded-2xl bg-[#161512] border border-white/15 flex items-center justify-center font-display font-bold text-lg text-[#F3F1EC]">
                TÚ
              </div>
              <span className="text-xs text-[#B4B0A8]">
                {playerColor === 'w' ? 'Blancas' : 'Negras'}
              </span>
            </div>

            <div className="font-display font-bold text-2xl text-[#D9A441]">VS</div>

            <div className="flex flex-col items-center gap-2">
              <img
                src={activeProfile.avatar}
                alt={activeProfile.name}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl object-cover border-2 border-[#81B64C]"
              />
              <span className="text-xs font-semibold text-[#F3F1EC]">{activeProfile.name}</span>
            </div>
          </div>

          <div className="space-y-1">
            <div className="font-mono text-sm font-bold text-[#D9A441]">{activeProfile.elo}</div>
            <p className="text-xs text-[#B4B0A8] italic leading-relaxed">
              {activeProfile.greeting}
            </p>
          </div>

          <div className="text-[11px] text-[#7D7970]">Toca para comenzar al instante</div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // STAGE 2: ZERO-SCROLL 1-SCREEN DEDICATED MATCH VIEW (100dvh FIT)
  // =========================================================================
  const topSideIsWhite = flipped;
  const bottomSideIsWhite = !flipped;
  const topClock = topSideIsWhite ? whiteTimeSec : blackTimeSec;
  const bottomClock = bottomSideIsWhite ? whiteTimeSec : blackTimeSec;
  const isTopTurn = !isGameOver && (topSideIsWhite ? turn === 'w' : turn === 'b');
  const isBottomTurn = !isGameOver && (bottomSideIsWhite ? turn === 'w' : turn === 'b');

  return (
    <div className="fixed inset-0 z-50 bg-[#161512] flex flex-col h-[100dvh] overflow-hidden">
      {/* Compact Dedicated Match Top Bar */}
      <header className="h-12 shrink-0 bg-[#1B1A17] border-b border-white/[0.08] px-3 sm:px-5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={exitMatchToLobby}
          className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-[#262421] hover:bg-[#312E2B] text-xs font-semibold text-[#F3F1EC] cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Salir</span>
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display font-bold text-sm text-[#F3F1EC] truncate">
            {isLocal2P ? 'Duelo 2 Jugadores' : activeProfile.name}
          </span>
          {!isLocal2P && (
            <span className="font-mono tabular-nums text-xs text-[#D9A441] shrink-0">
              {activeProfile.elo}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {appealMode && (
            <span className="px-2 py-1 rounded bg-[#D9A441]/20 border border-[#D9A441]/45 text-[10px] font-bold text-[#F3D89B] whitespace-nowrap">
              Apelación Fair Play
            </span>
          )}
          {!isLocal2P && !appealMode && (
            <button
              type="button"
              onClick={() => setTrainingMode((v) => !v)}
              className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                trainingMode
                  ? 'bg-[#81B64C] text-white'
                  : 'bg-[#262421] text-[#B4B0A8] border border-white/10'
              }`}
            >
              {trainingMode ? 'Asistente ON' : 'Torneo'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onUpdatePreferences({ soundEnabled: !soundEnabled })}
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-[#262421] text-[#B4B0A8] hover:text-[#F3F1EC] cursor-pointer"
            aria-label={soundEnabled ? 'Silenciar efectos' : 'Activar efectos'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main 1-Viewport Grid */}
      <div className="flex-1 min-h-0 max-w-[1380px] w-full mx-auto px-2 sm:px-5 py-2 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-5 items-stretch overflow-hidden">
        {/* LEFT / CENTER ARENA: FITS 100% INSIDE 1 SCREEN WITHOUT VERTICAL SCROLL */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-1.5 min-h-0 h-full">
          {/* Top Opponent Header + Reactive Speech Bubble */}
          <div className="shrink-0 rounded-xl bg-[#211F1C] border border-white/[0.08] px-2.5 py-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {!isLocal2P ? (
                  <img
                    src={activeProfile.avatar}
                    alt={activeProfile.name}
                    referrerPolicy="no-referrer"
                    className={`w-9 h-9 rounded-lg object-cover shrink-0 border-2 ${
                      botThinking ? 'border-[#81B64C]' : 'border-white/15'
                    }`}
                  />
                ) : (
                  <div className="w-9 h-9 rounded-lg bg-[#161512] border border-white/15 flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4 text-[#D9A441]" />
                  </div>
                )}

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-display font-bold text-xs sm:text-sm text-[#F3F1EC] truncate">
                      {isLocal2P
                        ? topSideIsWhite
                          ? 'Jugador Blancas'
                          : 'Jugador Negras'
                        : activeProfile.name}
                    </span>
                    {!isLocal2P && (
                      <span
                        className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#161512] border border-white/10"
                        style={{ color: moodMeta.color }}
                      >
                        {botThinking ? 'Pensando…' : moodMeta.label}
                      </span>
                    )}
                    {isLocal2P && isTopTurn && (
                      <span className="text-[11px] font-mono text-[#95C662]">Turno</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <CapturedPiecesStrip
                      capturedPieces={
                        topSideIsWhite ? capturedMap.capturedByWhite : capturedMap.capturedByBlack
                      }
                      capturedPieceColor={topSideIsWhite ? 'b' : 'w'}
                      materialAdvantage={
                        topSideIsWhite && materialDiff > 0
                          ? materialDiff
                          : !topSideIsWhite && materialDiff < 0
                            ? -materialDiff
                            : 0
                      }
                    />
                  </div>
                </div>
              </div>

              {timeControl !== 'none' && (
                <div
                  className={`font-mono tabular-nums text-sm sm:text-base font-bold px-2.5 py-1 rounded-lg border shrink-0 ${
                    isTopTurn
                      ? topClock <= 10
                        ? 'bg-[#3B1818] border-[#E44945] text-[#FCA5A5]'
                        : 'bg-[#2B2823] border-[#81B64C] text-[#F3F1EC]'
                      : 'bg-[#161512] border-white/10 text-[#7D7970]'
                  }`}
                >
                  {formatClock(topClock)}
                </div>
              )}
            </div>

            {!isLocal2P && (
              <div className="px-2.5 py-1.5 rounded-lg bg-[#161512] border border-white/[0.06] text-[11px] sm:text-xs text-[#E8E4DA] leading-snug line-clamp-2">
                {botComment}
              </div>
            )}
          </div>

          {/* Board Container Constrained to Remaining Viewport Height */}
          <div className="flex-1 min-h-0 flex items-center justify-center gap-1.5 sm:gap-2.5">
            {effectiveTrainingMode && !isLocal2P && (
              <div className="h-full max-h-[min(86vw,calc(100dvh-285px))] lg:max-h-[min(100%,calc(100dvh-245px))] flex items-stretch">
                <EvalBar evalCp={evalWhiteCp} mate={mateWhite} flipped={flipped} />
              </div>
            )}
            <div className="w-[min(88vw,calc(100dvh-285px))] lg:w-[min(100%,calc(100dvh-245px))] max-w-[580px] aspect-square">
              <ChessBoard
                fen={fen}
                flipped={flipped}
                theme={boardTheme}
                pieceStyle={pieceStyle}
                lastMove={lastMove ? { from: lastMove.from, to: lastMove.to } : null}
                classification={
                  effectiveTrainingMode && !isLocal2P ? lastMove?.classification ?? null : null
                }
                arrows={hintArrows}
                interactive={isPlayerTurn && !botThinking}
                onMove={handlePlayerMove}
                premoveColor={isGameOver || isLocal2P ? null : playerColor}
                queuedPremove={queuedPremove}
                onPremoveChange={handlePremoveChange}
              />
            </div>
          </div>

          {/* Inline Instant Hint / Premove Micro-Strip (Zero Scroll!) */}
          {showInlineHintStrip && effectiveTrainingMode && !isLocal2P && coachReport && (
            <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#1E2719] border border-[#81B64C]/45 text-xs text-[#E4F0D9]">
              <span className="truncate">
                <strong className="font-mono text-[#95C662]">
                  {selectedBot === 'amenadiel' &&
                  theoryStatus?.stillInBook &&
                  theoryStatus.expectedNextSan
                    ? formatSanDisplay(theoryStatus.expectedNextSan, spanishNotation)
                    : formatSanDisplay(coachReport.hintBestMoveSan || '...', spanishNotation)}
                </strong>{' '}
                · {coachReport.attackPlanTitle}
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowInlineHintStrip(false);
                  setHintTier(0);
                }}
                className="text-[#95C662] hover:text-white px-1 cursor-pointer"
                aria-label="Ocultar pista"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {queuedPremove && !showInlineHintStrip && (
            <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-1 rounded-lg bg-[#2D1A19] border border-[#E24C48]/45 text-xs text-[#F5C6C4]">
              <span>
                Pre-jugada:{' '}
                <strong className="font-mono">
                  {queuedPremove.from}→{queuedPremove.to}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setQueuedPremove(null)}
                className="px-2 py-0.5 rounded bg-white/10 text-[#F3F1EC] cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}

          {/* Bottom Player Strip */}
          <div className="shrink-0 flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#211F1C] border border-white/[0.08]">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-3.5 h-3.5 rounded-xs shrink-0 border ${
                  bottomSideIsWhite
                    ? 'bg-[#EFECE5] border-white/40'
                    : 'bg-[#2C2925] border-white/30'
                }`}
              />
              <span className="font-semibold text-xs sm:text-sm text-[#F3F1EC] truncate">
                {isLocal2P
                  ? bottomSideIsWhite
                    ? 'Jugador Blancas'
                    : 'Jugador Negras'
                  : `Tú (${playerColor === 'w' ? 'Blancas' : 'Negras'})`}
              </span>
              {isBottomTurn && (
                <span className="text-[11px] font-mono text-[#95C662] shrink-0">Tu turno</span>
              )}
              <CapturedPiecesStrip
                capturedPieces={
                  bottomSideIsWhite ? capturedMap.capturedByWhite : capturedMap.capturedByBlack
                }
                capturedPieceColor={bottomSideIsWhite ? 'b' : 'w'}
                materialAdvantage={
                  bottomSideIsWhite && materialDiff > 0
                    ? materialDiff
                    : !bottomSideIsWhite && materialDiff < 0
                      ? -materialDiff
                      : 0
                }
              />
            </div>

            {timeControl !== 'none' && (
              <div
                className={`font-mono tabular-nums text-sm sm:text-base font-bold px-2.5 py-1 rounded-lg border shrink-0 ${
                  isBottomTurn
                    ? bottomClock <= 10
                      ? 'bg-[#3B1818] border-[#E44945] text-[#FCA5A5]'
                      : 'bg-[#2B2823] border-[#81B64C] text-[#F3F1EC]'
                    : 'bg-[#161512] border-white/10 text-[#7D7970]'
                }`}
              >
                {formatClock(bottomClock)}
              </div>
            )}
          </div>

          {/* 1-Row Instant Thumb Action Dock Directly Below Board */}
          <div className="shrink-0 grid grid-cols-5 gap-1.5 pb-safe">
            {!isLocal2P ? (
              <button
                type="button"
                disabled={!effectiveTrainingMode || !isPlayerTurn || botThinking}
                onClick={handleQuickHint}
                className={`min-h-[44px] rounded-xl border text-[11px] font-semibold flex flex-col sm:flex-row items-center justify-center gap-1 cursor-pointer disabled:opacity-35 transition-colors ${
                  showInlineHintStrip
                    ? 'bg-[#81B64C]/25 border-[#81B64C] text-[#95C662]'
                    : 'bg-[#211F1C] border-white/[0.09] text-[#D9A441] hover:bg-[#2B2823]'
                }`}
              >
                <Lightbulb className="w-4 h-4 shrink-0" />
                <span>Pista</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setManualFlip((v) => !v)}
                className="min-h-[44px] rounded-xl bg-[#211F1C] border border-white/[0.09] text-[11px] font-semibold text-[#F3F1EC] flex flex-col sm:flex-row items-center justify-center gap-1 cursor-pointer hover:bg-[#2B2823]"
              >
                <FlipVertical2 className="w-4 h-4 shrink-0" />
                <span>Voltear</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileSheet(mobileSheet === 'coach' ? 'none' : 'coach')}
              className="lg:hidden min-h-[44px] rounded-xl bg-[#211F1C] border border-white/[0.09] text-[11px] font-semibold text-[#95C662] flex flex-col items-center justify-center gap-1 cursor-pointer hover:bg-[#2B2823]"
            >
              <Brain className="w-4 h-4 shrink-0" />
              <span>Coach</span>
            </button>

            <button
              type="button"
              onClick={() => startArenaSession(opponentMode, true, appealMode)}
              className="hidden lg:flex min-h-[44px] rounded-xl bg-[#211F1C] border border-white/[0.09] text-xs font-semibold text-[#F3F1EC] items-center justify-center gap-1.5 cursor-pointer hover:bg-[#2B2823]"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>Reiniciar</span>
            </button>

            <button
              type="button"
              disabled={appealMode || botThinking || history.length === 0 || isGameOver}
              onClick={handleUndo}
              className="min-h-[44px] rounded-xl bg-[#211F1C] border border-white/[0.09] text-[11px] font-semibold text-[#F3F1EC] flex flex-col sm:flex-row items-center justify-center gap-1 cursor-pointer disabled:opacity-35 hover:bg-[#2B2823]"
            >
              <Undo2 className="w-4 h-4 shrink-0" />
              <span>Deshacer</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileSheet(mobileSheet === 'moves' ? 'none' : 'moves')}
              className="lg:hidden min-h-[44px] rounded-xl bg-[#211F1C] border border-white/[0.09] text-[11px] font-semibold text-[#F3F1EC] flex flex-col items-center justify-center gap-1 cursor-pointer hover:bg-[#2B2823]"
            >
              <ListOrdered className="w-4 h-4 shrink-0" />
              <span>Jugadas</span>
            </button>

            <button
              type="button"
              disabled={isGameOver}
              onClick={handleOfferDraw}
              className="hidden lg:flex min-h-[44px] rounded-xl bg-[#211F1C] border border-white/[0.09] text-xs font-semibold text-[#F3F1EC] items-center justify-center gap-1.5 cursor-pointer disabled:opacity-35 hover:bg-[#2B2823]"
            >
              <Handshake className="w-4 h-4 shrink-0 text-[#D9A441]" />
              <span>Tablas</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileSheet(mobileSheet === 'menu' ? 'none' : 'menu')}
              className="lg:hidden min-h-[44px] rounded-xl bg-[#211F1C] border border-white/[0.09] text-[11px] font-semibold text-[#F3F1EC] flex flex-col items-center justify-center gap-1 cursor-pointer hover:bg-[#2B2823]"
            >
              <MoreHorizontal className="w-4 h-4 shrink-0" />
              <span>Menú</span>
            </button>

            <button
              type="button"
              disabled={isGameOver}
              onClick={() => setConfirmResign((v) => !v)}
              className="hidden lg:flex min-h-[44px] rounded-xl bg-[#211F1C] border border-white/[0.09] text-xs font-semibold text-[#F4A5A3] items-center justify-center gap-1.5 cursor-pointer disabled:opacity-35 hover:bg-[#2B1B1A]"
            >
              <Flag className="w-4 h-4 shrink-0" />
              <span>Rendirse</span>
            </button>
          </div>

          {/* Inline Desktop Resign Confirmation Strip */}
          {confirmResign && !isGameOver && (
            <div className="hidden lg:flex shrink-0 items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#2B1B1A] border border-[#CA3431]/50 text-xs">
              <span className="text-[#F4D0CE] font-medium">
                ¿Confirmas que deseas rendirte en esta partida?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResignConfirmed}
                  className="px-3 py-1 rounded bg-[#CA3431] hover:bg-[#DC3D3A] text-white font-semibold cursor-pointer"
                >
                  Sí, rendirse
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResign(false)}
                  className="px-3 py-1 rounded bg-white/10 text-[#F3F1EC] cursor-pointer"
                >
                  Seguir jugando
                </button>
              </div>
            </div>
          )}
        </div>

        {/* DESKTOP RIGHT COLUMN: AMENADIEL PLAN + FEEDBACK + MOVES */}
        <div className="hidden lg:flex lg:col-span-5 flex-col gap-3 min-h-0 h-full overflow-y-auto pr-1">
          {selectedBot === 'amenadiel' && !isLocal2P && selectedOpening && theoryStatus && (
            <div className="rounded-xl bg-[#211F1C] border border-white/[0.09] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <BookOpen className="w-4 h-4 text-[#D9A441] shrink-0" />
                  <span className="font-display font-bold text-xs sm:text-sm text-[#F3F1EC] truncate">
                    {selectedOpening.eco} · {selectedOpening.name}
                  </span>
                </div>
                <span className="font-mono tabular-nums text-xs text-[#95C662] shrink-0">
                  {theoryStatus.matchedCount}/{theoryStatus.totalCount}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#161512] overflow-hidden">
                <div
                  className="h-full bg-[#81B64C] transition-all duration-200"
                  style={{
                    width: `${Math.round((theoryStatus.matchedCount / theoryStatus.totalCount) * 100)}%`,
                  }}
                />
              </div>
              <p className="text-xs text-[#B4B0A8] leading-relaxed">{selectedOpening.summary}</p>
              {theoryDeviation && (
                <div className="p-2.5 rounded-lg bg-[#2A2218] border border-[#D9A441]/40 flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#F3DFB4]">
                    Desviación: <strong>{theoryDeviation.playedSan}</strong> en vez de{' '}
                    <strong className="font-mono">{theoryDeviation.expectedSan}</strong>.
                  </span>
                  <button
                    type="button"
                    onClick={handleUndo}
                    className="px-2.5 py-1 rounded bg-[#D9A441] text-[#161512] font-semibold cursor-pointer shrink-0"
                  >
                    Corregir
                  </button>
                </div>
              )}
            </div>
          )}

          {effectiveTrainingMode && !isLocal2P && coachReport && (
            <div className="rounded-xl bg-[#211F1C] border border-white/[0.09] p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-2.5">
                <div className="flex items-center gap-2">
                  <Brain className="w-4 h-4 text-[#95C662]" />
                  <h3 className="font-display font-bold text-sm text-[#F3F1EC]">
                    Entrenador Amenadiel · Plan de Ataque
                  </h3>
                </div>
                <span className="font-mono tabular-nums text-xs font-semibold px-2 py-0.5 rounded bg-[#161512] border border-white/10 text-[#95C662]">
                  {coachReport.evalLabel}
                </span>
              </div>

              {lastFeedback && (
                <div className="p-3 rounded-lg bg-[#161512] border border-white/[0.07] space-y-1">
                  <div className="flex items-center gap-2">
                    <ClassificationBadge
                      classification={lastFeedback.classification}
                      size="sm"
                      animate
                      animateKey={lastFeedback.san + history.length}
                    />
                    <span
                      className="text-xs font-bold"
                      style={{ color: CLASSIFICATION_META[lastFeedback.classification].color }}
                    >
                      Tu jugada {formatSanDisplay(lastFeedback.san, spanishNotation)} ·{' '}
                      {CLASSIFICATION_META[lastFeedback.classification].label}
                    </span>
                  </div>
                  <p className="text-xs text-[#B4B0A8] leading-relaxed">{lastFeedback.note}</p>
                </div>
              )}

              {coachReport.threatsAndAlerts.length > 0 && (
                <div className="p-3 rounded-lg bg-[#2B1B1A] border border-[#CA3431]/40 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F4A5A3]">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>Alertas Tácticas</span>
                  </div>
                  <ul className="space-y-1 text-xs text-[#F4D0CE]">
                    {coachReport.threatsAndAlerts.map((alert, i) => (
                      <li key={i}>• {alert}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#95C662]">
                  <Swords className="w-4 h-4 shrink-0" />
                  <span>{coachReport.attackPlanTitle}</span>
                </div>
                <ul className="space-y-1 text-xs text-[#D5D1C8]">
                  {coachReport.attackPlanSteps.map((step, idx) => (
                    <li key={idx} className="leading-relaxed flex gap-2">
                      <span className="font-mono text-[#D9A441] shrink-0">{idx + 1}.</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {isPlayerTurn && !botThinking && (
                <div className="pt-2 border-t border-white/[0.08] space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setHintTier((t) => (t < 1 ? 1 : t))}
                      className="min-h-[38px] px-3 rounded-lg bg-[#2A2823] hover:bg-[#35322C] border border-white/10 text-xs font-semibold text-[#D9A441] flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                      <span>Pista de Idea</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHintTier(2)}
                      className="min-h-[38px] px-3 rounded-lg bg-[#81B64C]/20 hover:bg-[#81B64C]/30 border border-[#81B64C]/45 text-xs font-semibold text-[#95C662] flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver Mejor Jugada</span>
                    </button>
                  </div>
                  {hintTier >= 1 && (
                    <div className="p-2.5 rounded-lg bg-[#161512] border border-[#D9A441]/35 text-xs text-[#F3DFB4] space-y-1">
                      <p>{coachReport.hintLevel1}</p>
                      {hintTier >= 2 && (
                        <div className="pt-1 border-t border-white/10 text-[#95C662]">
                          Recomendada:{' '}
                          <strong className="font-mono">
                            {formatSanDisplay(coachReport.hintBestMoveSan, spanishNotation)}
                          </strong>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {!effectiveTrainingMode && !isLocal2P && (
            <div className="rounded-xl bg-[#211F1C] border border-white/[0.09] p-4 flex items-center gap-3 text-xs text-[#B4B0A8]">
              <AlertTriangle className="w-4 h-4 text-[#D9A441] shrink-0" />
              <span>
                {appealMode
                  ? 'Prueba oficial contra Bobby Fischer: pistas desactivadas para validar tu juego limpio.'
                  : 'Modo Torneo Puro activo: pistas y barra de evaluación desactivadas.'}
              </span>
            </div>
          )}

          {!isLocal2P && !appealMode && (
            <AmenadielChatWidget
              isPro={userHasPro}
              isSignedIn={Boolean(profile)}
              fen={fen}
              pgnMoves={history.map((h) => h.san).join(' ')}
              evalLabel={coachReport?.evalLabel}
              bestMoveSan={coachReport?.hintBestMoveSan}
              playerColor={playerColor}
              context="match"
              onOpenPlans={onOpenPlans}
              compact
            />
          )}

          {/* Moves List Card */}
          <div className="rounded-xl bg-[#211F1C] border border-white/[0.09] overflow-hidden flex-1 min-h-[160px] flex flex-col">
            <div className="px-4 py-2.5 border-b border-white/[0.08] bg-[#1B1A17] flex items-center justify-between gap-2 shrink-0">
              <span className="text-xs font-semibold text-[#F3F1EC]">
                Planilla ({history.length})
              </span>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportToAnalyzer}
                  className="min-h-[32px] inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-[#81B64C] hover:bg-[#93C75D] text-white text-xs font-semibold cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Analizar / PDF</span>
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <div className="p-4 text-center text-xs text-[#B4B0A8]">
                Mueve o arrastra una pieza en el tablero para comenzar.
              </div>
            ) : (
              <div className="p-3 overflow-y-auto grid grid-cols-2 gap-x-4 gap-y-1 text-xs font-mono">
                {Array.from({ length: Math.ceil(history.length / 2) }).map((_, i) => {
                  const w = history[i * 2];
                  const b = history[i * 2 + 1];
                  return (
                    <React.Fragment key={i}>
                      <div className="flex items-center gap-1.5 py-0.5 text-[#F3F1EC]">
                        <span className="text-[#7D7970] w-6">{w.moveNumber}.</span>
                        {w.classification && (
                          <ClassificationBadge classification={w.classification} size="xs" />
                        )}
                        <span>{formatSanDisplay(w.san, spanishNotation)}</span>
                      </div>
                      <div className="flex items-center gap-1.5 py-0.5 text-[#F3F1EC]">
                        {b && (
                          <>
                            {b.classification && (
                              <ClassificationBadge classification={b.classification} size="xs" />
                            )}
                            <span>{formatSanDisplay(b.san, spanishNotation)}</span>
                          </>
                        )}
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MOBILE BOTTOM SHEET DRAWER (COACH / MOVES / MENU) */}
      {mobileSheet !== 'none' && (
        <div
          onClick={() => setMobileSheet('none')}
          className="lg:hidden fixed inset-0 z-[60] bg-black/60 backdrop-blur-xs flex items-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[75dvh] rounded-t-3xl bg-[#211F1C] border-t border-white/15 flex flex-col overflow-hidden pb-safe"
          >
            <div className="w-10 h-1.5 bg-white/20 rounded-full mx-auto my-2.5 shrink-0" />
            <div className="px-4 pb-3 border-b border-white/[0.08] flex items-center justify-between">
              <span className="font-display font-bold text-sm text-[#F3F1EC]">
                {mobileSheet === 'coach'
                  ? 'Amenadiel · Plan de Ataque'
                  : mobileSheet === 'moves'
                    ? `Jugadas de la Partida (${history.length})`
                    : 'Opciones de Partida'}
              </span>
              <button
                type="button"
                onClick={() => setMobileSheet('none')}
                className="p-1.5 rounded-lg bg-white/5 text-[#B4B0A8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 text-xs">
              {mobileSheet === 'coach' && (
                <>
                  {selectedBot === 'amenadiel' && selectedOpening && theoryStatus && (
                    <div className="p-3 rounded-lg bg-[#161512] border border-white/10 space-y-1.5">
                      <div className="font-semibold text-[#D9A441]">
                        {selectedOpening.eco} · {selectedOpening.name} ({theoryStatus.matchedCount}/
                        {theoryStatus.totalCount})
                      </div>
                      <p className="text-[#B4B0A8]">{selectedOpening.summary}</p>
                    </div>
                  )}
                  {lastFeedback && (
                    <div className="p-3 rounded-lg bg-[#161512] border border-white/10 space-y-1">
                      <div className="flex items-center gap-2">
                        <ClassificationBadge classification={lastFeedback.classification} size="sm" />
                        <span className="font-bold text-[#F3F1EC]">
                          {lastFeedback.san} · {CLASSIFICATION_META[lastFeedback.classification].label}
                        </span>
                      </div>
                      <p className="text-[#B4B0A8]">{lastFeedback.note}</p>
                    </div>
                  )}
                  {coachReport ? (
                    <>
                      <div className="font-semibold text-[#95C662]">
                        {coachReport.attackPlanTitle}
                      </div>
                      <ul className="space-y-1.5 text-[#DFDCD4]">
                        {coachReport.attackPlanSteps.map((s, idx) => (
                          <li key={idx}>
                            <strong className="text-[#D9A441]">{idx + 1}.</strong> {s}
                          </li>
                        ))}
                      </ul>
                      {coachReport.threatsAndAlerts.length > 0 && (
                        <div className="p-3 rounded-lg bg-[#2B1B1A] border border-[#CA3431]/40 text-[#F4D0CE] space-y-1">
                          {coachReport.threatsAndAlerts.map((a, idx) => (
                            <div key={idx}>• {a}</div>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="text-[#B4B0A8]">
                      {appealMode
                        ? 'En apelación oficial las pistas de ayuda están desactivadas.'
                        : 'Activa el Asistente Táctico para ver análisis y planes en tiempo real.'}
                    </p>
                  )}
                  {!isLocal2P && !appealMode && (
                    <div className="pt-2">
                      <AmenadielChatWidget
                        isPro={userHasPro}
                        isSignedIn={Boolean(profile)}
                        fen={fen}
                        pgnMoves={history.map((h) => h.san).join(' ')}
                        evalLabel={coachReport?.evalLabel}
                        bestMoveSan={coachReport?.hintBestMoveSan}
                        playerColor={playerColor}
                        context="match"
                        onOpenPlans={onOpenPlans}
                        compact
                      />
                    </div>
                  )}
                </>
              )}

              {mobileSheet === 'moves' && (
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono">
                  {history.length === 0 ? (
                    <p className="col-span-2 text-center text-[#B4B0A8] py-4">
                      Aún no hay jugadas registradas.
                    </p>
                  ) : (
                    Array.from({ length: Math.ceil(history.length / 2) }).map((_, i) => {
                      const w = history[i * 2];
                      const b = history[i * 2 + 1];
                      return (
                        <React.Fragment key={i}>
                          <div className="flex items-center gap-1.5 text-[#F3F1EC]">
                            <span className="text-[#7D7970] w-6">{w.moveNumber}.</span>
                            {w.classification && (
                              <ClassificationBadge classification={w.classification} size="xs" />
                            )}
                            <span>{formatSanDisplay(w.san, spanishNotation)}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[#F3F1EC]">
                            {b && (
                              <>
                                {b.classification && (
                                  <ClassificationBadge classification={b.classification} size="xs" />
                                )}
                                <span>{formatSanDisplay(b.san, spanishNotation)}</span>
                              </>
                            )}
                          </div>
                        </React.Fragment>
                      );
                    })
                  )}
                </div>
              )}

              {mobileSheet === 'menu' && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isGameOver}
                      onClick={handleOfferDraw}
                      className="min-h-[44px] px-3 rounded-xl bg-[#2B2823] text-[#F3F1EC] font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
                    >
                      <Handshake className="w-4 h-4 text-[#D9A441]" />
                      <span>Ofrecer Tablas</span>
                    </button>
                    <button
                      type="button"
                      disabled={isGameOver}
                      onClick={() => setConfirmResign((v) => !v)}
                      className="min-h-[44px] px-3 rounded-xl bg-[#2B1B1A] text-[#F4A5A3] font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
                    >
                      <Flag className="w-4 h-4" />
                      <span>Rendirse</span>
                    </button>
                  </div>

                  {confirmResign && !isGameOver && (
                    <div className="p-3 rounded-xl bg-[#2B1B1A] border border-[#CA3431]/50 space-y-2">
                      <p className="text-[#F4D0CE] font-medium">¿Confirmar rendición?</p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={handleResignConfirmed}
                          className="min-h-[40px] rounded-lg bg-[#CA3431] text-white font-semibold"
                        >
                          Sí, rendirse
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResign(false)}
                          className="min-h-[40px] rounded-lg bg-white/10 text-[#F3F1EC]"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => startArenaSession(opponentMode, true)}
                      className="min-h-[44px] px-3 rounded-xl bg-[#2B2823] text-[#F3F1EC] font-semibold flex items-center justify-center gap-2"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Reiniciar</span>
                    </button>
                    {history.length > 0 && (
                      <button
                        type="button"
                        onClick={handleExportToAnalyzer}
                        className="min-h-[44px] px-3 rounded-xl bg-[#81B64C] text-white font-semibold flex items-center justify-center gap-2"
                      >
                        <FileText className="w-4 h-4" />
                        <span>Analizar / PDF</span>
                      </button>
                    )}
                  </div>

                  <div className="pt-2 border-t border-white/[0.08] grid grid-cols-2 gap-2">
                    <select
                      value={boardTheme}
                      onChange={(e) => {
                        const val = e.target.value as BoardTheme;
                        if (val === 'marble' && !userHasPro) {
                          onOpenPlans();
                          return;
                        }
                        onUpdatePreferences({ boardTheme: val });
                      }}
                      aria-label="Tema de tablero"
                      className="min-h-[40px] bg-[#161512] text-xs text-[#F3F1EC] border border-white/10 rounded-lg px-2.5"
                    >
                      <option value="emerald">Torneo Clásico</option>
                      <option value="walnut">Nogal Maestro</option>
                      <option value="graphite">Grafito</option>
                      <option value="slate">Pizarra Azul</option>
                      <option value="marble">{userHasPro ? 'Mármol Imperial' : 'Mármol Imperial (PRO)'}</option>
                    </select>
                    <select
                      value={pieceStyle}
                      onChange={(e) =>
                        onUpdatePreferences({ pieceStyle: e.target.value as PieceStyle })
                      }
                      aria-label="Estilo de piezas"
                      className="min-h-[40px] bg-[#161512] text-xs text-[#F3F1EC] border border-white/10 rounded-lg px-2.5"
                    >
                      <option value="classic">Piezas Clásicas</option>
                      <option value="wood">Madera Tallada</option>
                      <option value="modern">Pizarra Moderna</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* POST-GAME SUMMARY MODAL */}
      {gameResultInfo && !postGameDismissed && (
        <div className="fixed inset-0 z-[65] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-2xl bg-[#211F1C] border border-white/15 p-5 space-y-4 shadow-2xl animate-vs-reveal">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                    gameResultInfo.playerOutcome === 'win'
                      ? 'bg-[#81B64C]/25 text-[#95C662]'
                      : gameResultInfo.playerOutcome === 'draw'
                        ? 'bg-[#D9A441]/25 text-[#D9A441]'
                        : 'bg-[#CA3431]/25 text-[#F4A5A3]'
                  }`}
                >
                  <Crown className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-[#F3F1EC]">
                    {gameResultInfo.playerOutcome === 'win'
                      ? '¡Victoria!'
                      : gameResultInfo.playerOutcome === 'draw'
                        ? 'Tablas'
                        : 'Partida Terminada'}
                  </h3>
                  <p className="text-xs font-mono text-[#D9A441]">
                    Resultado: {gameResultInfo.result} · {history.length} jugadas
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPostGameDismissed(true)}
                className="p-1 rounded hover:bg-white/10 text-[#B4B0A8] cursor-pointer"
                aria-label="Cerrar resumen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#DFDCD4] leading-relaxed">{gameResultInfo.label}</p>

            {!isLocal2P && (
              <div className="p-3 rounded-xl bg-[#161512] border border-white/[0.07] flex items-start gap-2.5 text-xs text-[#B4B0A8]">
                <img
                  src={activeProfile.avatar}
                  alt={activeProfile.name}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-lg object-cover shrink-0"
                />
                <span className="leading-relaxed">{botComment}</span>
              </div>
            )}

            {appealMode && (
              <div
                className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                  appealVerdict?.passed
                    ? 'bg-[#81B64C]/15 border-[#81B64C]/45 text-[#DCEFC6]'
                    : 'bg-[#2B2216] border-[#D9A441]/40 text-[#F3DFB4]'
                }`}
              >
                {appealEvaluating ? (
                  <div className="flex items-center gap-2 font-semibold">
                    <Sparkles className="w-4 h-4 animate-pulse text-[#D9A441]" />
                    <span>Amenadiel está auditando tus partidas y tu duelo contra Fischer…</span>
                  </div>
                ) : appealVerdict ? (
                  <>
                    <div className="font-bold">{appealVerdict.verdictTitle}</div>
                    <p className="leading-relaxed">{appealVerdict.amenadielVerdict}</p>
                  </>
                ) : null}
              </div>
            )}

            <div className="space-y-2 pt-1">
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportToAnalyzer}
                  className="w-full min-h-[44px] rounded-xl bg-[#81B64C] hover:bg-[#93C75D] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Brain className="w-4 h-4" />
                  <span>Revisar partida con Amenadiel / PDF</span>
                </button>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => startArenaSession(opponentMode, true, appealMode)}
                  className="min-h-[42px] rounded-xl bg-[#2B2823] hover:bg-[#35312B] text-[#F3F1EC] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Revancha</span>
                </button>
                <button
                  type="button"
                  onClick={exitMatchToLobby}
                  className="min-h-[42px] rounded-xl bg-[#161512] hover:bg-[#2B2823] border border-white/10 text-[#B4B0A8] text-xs font-semibold cursor-pointer"
                >
                  {appealMode ? 'Salir de Apelación' : 'Volver al Lobby'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
