import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FileCode2,
  FileUp,
  Flag,
  FlipVertical2,
  ListOrdered,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SAMPLE_GAMES } from '../data/openings';
import { stockfishEngine } from '../services/stockfishEngine';
import type {
  AnalyzedMove,
  BoardTheme,
  EngineLine,
  GameAnalysisSummary,
  ParsedGame,
} from '../types/chess';
import {
  CLASSIFICATION_META,
  DEFAULT_FEN,
  buildGameSummary,
  detectOpeningFromMoves,
  formatEvalLabel,
  formatSanDisplay,
  getBoardMaterial,
  normalizeScoreToWhiteCp,
  parsePgnGame,
  playChessSound,
} from '../utils/chessHelpers';
import { ChessBoard, type BoardArrow } from './ChessBoard';
import { EvalBar } from './EvalBar';
import { EvalChart } from './EvalChart';

interface PgnAnalyzerViewProps {
  parsedGame: ParsedGame;
  analyzedMoves: AnalyzedMove[];
  summary: GameAnalysisSummary | null;
  flipped: boolean;
  onFlipChange: (flipped: boolean) => void;
  onLoadPgn: (pgn: string, autoAnalyze?: boolean) => void;
  onAnalysisComplete: (moves: AnalyzedMove[], summary: GameAnalysisSummary) => void;
}

type InspectorTab = 'review' | 'moves' | 'import';

function formatNps(nps?: number): string | null {
  if (!nps || nps <= 0) return null;
  if (nps >= 1_000_000) return `${(nps / 1_000_000).toFixed(2)}M n/s`;
  if (nps >= 1_000) return `${Math.round(nps / 1_000)}k n/s`;
  return `${nps} n/s`;
}

export const PgnAnalyzerView: React.FC<PgnAnalyzerViewProps> = ({
  parsedGame,
  analyzedMoves,
  summary,
  flipped,
  onFlipChange,
  onLoadPgn,
  onAnalysisComplete,
}) => {
  const [currentPly, setCurrentPly] = useState<number>(0);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('review');
  const [boardTheme, setBoardTheme] = useState<BoardTheme>('emerald');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [spanishNotation, setSpanishNotation] = useState<boolean>(false);
  const [showArrows, setShowArrows] = useState<boolean>(true);
  const [autoPlay, setAutoPlay] = useState<boolean>(false);

  // Stockfish Full Game Review state
  const [analysisDepth, setAnalysisDepth] = useState<number>(12);
  const [isAnalyzingGame, setIsAnalyzingGame] = useState<boolean>(false);
  const [analysisProgress, setAnalysisProgress] = useState<number>(0);
  const [partialAnalyzed, setPartialAnalyzed] = useState<AnalyzedMove[]>([]);
  const gameAbortRef = useRef<AbortController | null>(null);

  // Live MultiPV=3 engine evaluation
  const [liveEngineEnabled, setLiveEngineEnabled] = useState<boolean>(true);
  const [liveLines, setLiveLines] = useState<EngineLine[]>([]);
  const [isLiveThinking, setIsLiveThinking] = useState<boolean>(false);
  const liveAbortRef = useRef<AbortController | null>(null);

  // Exploratory "What-if" variation moves played manually on board
  const [explorationStack, setExplorationStack] = useState<
    Array<{ fen: string; from: string; to: string; san: string }>
  >([]);

  // Retry Mistakes Interactive Drill Mode
  const [retryMode, setRetryMode] = useState<boolean>(false);
  const [retryFeedback, setRetryFeedback] = useState<{
    type: 'prompt' | 'success' | 'wrong';
    message: string;
  } | null>(null);

  // PGN Import Form State
  const [pgnInput, setPgnInput] = useState<string>(parsedGame.pgn);
  const [pgnError, setPgnError] = useState<string | null>(null);

  const mobileStripRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setCurrentPly(0);
    setExplorationStack([]);
    setRetryMode(false);
    setRetryFeedback(null);
    setPartialAnalyzed([]);
    setAnalysisProgress(0);
    setPgnInput(parsedGame.pgn);
    setPgnError(null);
  }, [parsedGame]);

  const effectiveAnalyzed = analyzedMoves.length > 0 ? analyzedMoves : partialAnalyzed;

  const activeMainMove = useMemo(() => {
    if (currentPly <= 0 || currentPly > parsedGame.moves.length) return null;
    return parsedGame.moves[currentPly - 1];
  }, [parsedGame.moves, currentPly]);

  const activeAnalyzedMove = useMemo(() => {
    if (currentPly <= 0 || currentPly > effectiveAnalyzed.length) return null;
    return effectiveAnalyzed[currentPly - 1];
  }, [effectiveAnalyzed, currentPly]);

  const currentFen = useMemo(() => {
    if (explorationStack.length > 0) {
      return explorationStack[explorationStack.length - 1].fen;
    }
    if (currentPly === 0) return parsedGame.initialFen || DEFAULT_FEN;
    return activeMainMove ? activeMainMove.fenAfter : parsedGame.initialFen;
  }, [explorationStack, currentPly, parsedGame.initialFen, activeMainMove]);

  const lastMoveHighlight = useMemo(() => {
    if (explorationStack.length > 0) {
      const top = explorationStack[explorationStack.length - 1];
      return { from: top.from, to: top.to };
    }
    if (activeMainMove) {
      return { from: activeMainMove.from, to: activeMainMove.to };
    }
    return null;
  }, [explorationStack, activeMainMove]);

  const materialDiff = useMemo(() => {
    const mat = getBoardMaterial(currentFen);
    return mat.white - mat.black;
  }, [currentFen]);

  const openingMatch = useMemo(
    () => detectOpeningFromMoves(parsedGame.moves),
    [parsedGame.moves]
  );

  // Auto-scroll mobile horizontal move strip
  useEffect(() => {
    if (!mobileStripRef.current || currentPly <= 0) return;
    const activeBtn = mobileStripRef.current.querySelector<HTMLElement>(
      `[data-ply="${currentPly}"]`
    );
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [currentPly]);

  const goToPly = useCallback(
    (target: number, playAudio = true) => {
      const clamped = Math.max(0, Math.min(parsedGame.moves.length, target));
      setExplorationStack([]);
      setCurrentPly(clamped);

      if (playAudio && clamped > 0) {
        const m = parsedGame.moves[clamped - 1];
        if (m.san.includes('#')) playChessSound('end', soundEnabled);
        else if (m.san.includes('+')) playChessSound('check', soundEnabled);
        else if (m.flags.includes('k') || m.flags.includes('q')) playChessSound('castle', soundEnabled);
        else if (m.captured) playChessSound('capture', soundEnabled);
        else playChessSound('move', soundEnabled);
      }
    },
    [parsedGame.moves, soundEnabled]
  );

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setAutoPlay(false);
        if (explorationStack.length > 0) {
          setExplorationStack((prev) => prev.slice(0, -1));
        } else {
          goToPly(currentPly - 1);
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setAutoPlay(false);
        goToPly(currentPly + 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setAutoPlay(false);
        goToPly(0, false);
      } else if (e.key === 'End') {
        e.preventDefault();
        setAutoPlay(false);
        goToPly(parsedGame.moves.length);
      } else if (e.key.toLowerCase() === 'f') {
        onFlipChange(!flipped);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [currentPly, explorationStack.length, flipped, goToPly, onFlipChange, parsedGame.moves.length]);

  useEffect(() => {
    if (!autoPlay) return;
    if (currentPly >= parsedGame.moves.length) {
      setAutoPlay(false);
      return;
    }
    const timer = window.setTimeout(() => {
      goToPly(currentPly + 1);
    }, 850);
    return () => window.clearTimeout(timer);
  }, [autoPlay, currentPly, parsedGame.moves.length, goToPly]);

  useEffect(() => {
    if (!liveEngineEnabled || isAnalyzingGame) {
      setIsLiveThinking(false);
      return;
    }

    liveAbortRef.current?.abort();
    const controller = new AbortController();
    liveAbortRef.current = controller;

    const timer = window.setTimeout(async () => {
      setIsLiveThinking(true);
      try {
        const res = await stockfishEngine.evaluatePosition(
          currentFen,
          15,
          3,
          (progressLines) => {
            if (!controller.signal.aborted) {
              setLiveLines(progressLines);
            }
          },
          controller.signal
        );
        if (!controller.signal.aborted) {
          setLiveLines(res.lines);
          setIsLiveThinking(false);
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setIsLiveThinking(false);
        }
      }
    }, 120);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [currentFen, liveEngineEnabled, isAnalyzingGame]);

  const handleRunFullAnalysis = async () => {
    if (isAnalyzingGame) {
      gameAbortRef.current?.abort();
      stockfishEngine.stopCurrent();
      setIsAnalyzingGame(false);
      return;
    }

    liveAbortRef.current?.abort();
    const controller = new AbortController();
    gameAbortRef.current = controller;

    setIsAnalyzingGame(true);
    setAnalysisProgress(0);
    setPartialAnalyzed([]);
    setInspectorTab('review');

    try {
      const collected: AnalyzedMove[] = [];
      const results = await stockfishEngine.analyzeFullGame(
        parsedGame.moves,
        analysisDepth,
        (move, pct) => {
          collected.push(move);
          setPartialAnalyzed([...collected]);
          setAnalysisProgress(pct);
        },
        controller.signal
      );

      const finalSummary = buildGameSummary(results, parsedGame.headers, openingMatch);
      onAnalysisComplete(results, finalSummary);
      setIsAnalyzingGame(false);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        console.error(err);
      }
      setIsAnalyzingGame(false);
    }
  };

  const handleBoardMove = (from: string, to: string, promotion?: string): boolean => {
    const chess = new Chess(currentFen);
    try {
      const move = chess.move({ from, to, promotion: promotion || 'q' });
      if (!move) return false;

      if (move.san.includes('#')) playChessSound('end', soundEnabled);
      else if (move.san.includes('+')) playChessSound('check', soundEnabled);
      else if (move.captured) playChessSound('capture', soundEnabled);
      else playChessSound('move', soundEnabled);

      if (retryMode && activeAnalyzedMove) {
        const playedUci = `${from}${to}${move.promotion || ''}`;
        if (playedUci === activeAnalyzedMove.bestMoveUci || move.san === activeAnalyzedMove.bestMoveSan) {
          setRetryFeedback({
            type: 'success',
            message: `¡Excelente! ${formatSanDisplay(activeAnalyzedMove.bestMoveSan, spanishNotation)} era la jugada óptima de Stockfish.`,
          });
          setExplorationStack([{ fen: chess.fen(), from, to, san: move.san }]);
        } else {
          setRetryFeedback({
            type: 'wrong',
            message: `${formatSanDisplay(move.san, spanishNotation)} no es la mejor respuesta. Intenta otra jugada o revisa la flecha verde.`,
          });
        }
        return true;
      }

      setAutoPlay(false);
      setExplorationStack((prev) => [
        ...prev,
        { fen: chess.fen(), from, to, san: move.san },
      ]);
      return true;
    } catch {
      return false;
    }
  };

  const mistakesQueue = useMemo(
    () =>
      effectiveAnalyzed.filter((m) =>
        ['blunder', 'mistake'].includes(m.classification)
      ),
    [effectiveAnalyzed]
  );

  const startRetryDrill = () => {
    if (mistakesQueue.length === 0) return;
    const first = mistakesQueue[0];
    setRetryMode(true);
    setExplorationStack([]);
    setCurrentPly(first.ply - 1);
    onFlipChange(first.color === 'b');
    setRetryFeedback({
      type: 'prompt',
      message: `Turno de ${first.color === 'w' ? 'Blancas' : 'Negras'} (Jugada ${first.moveNumber}): en la partida se jugó ${formatSanDisplay(first.san, spanishNotation)}. Encuentra la mejor jugada.`,
    });
  };

  const nextRetryMistake = () => {
    if (mistakesQueue.length === 0) return;
    const currentIdx = mistakesQueue.findIndex((m) => m.ply - 1 === currentPly);
    const nextItem = mistakesQueue[(currentIdx + 1) % mistakesQueue.length];
    setExplorationStack([]);
    setCurrentPly(nextItem.ply - 1);
    onFlipChange(nextItem.color === 'b');
    setRetryFeedback({
      type: 'prompt',
      message: `Turno de ${nextItem.color === 'w' ? 'Blancas' : 'Negras'} (Jugada ${nextItem.moveNumber}): se jugó ${formatSanDisplay(nextItem.san, spanishNotation)}. Encuentra la mejor jugada.`,
    });
  };

  const boardArrows = useMemo<BoardArrow[]>(() => {
    if (!showArrows) return [];
    if (retryMode && retryFeedback?.type === 'prompt') return [];

    const arrows: BoardArrow[] = [];
    if (explorationStack.length === 0 && activeAnalyzedMove?.bestMoveUci) {
      const bestUci = activeAnalyzedMove.bestMoveUci;
      if (bestUci.length >= 4 && bestUci !== activeAnalyzedMove.uci) {
        arrows.push({
          from: bestUci.slice(0, 2),
          to: bestUci.slice(2, 4),
          color: 'emerald',
        });
      }
    } else if (liveLines[0]?.pvUci[0] && liveLines[0].pvUci[0].length >= 4) {
      const uci = liveLines[0].pvUci[0];
      arrows.push({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        color: 'emerald',
      });
    }
    return arrows;
  }, [showArrows, retryMode, retryFeedback?.type, explorationStack.length, activeAnalyzedMove, liveLines]);

  const { barEvalCp, barMate } = useMemo(() => {
    const chess = new Chess(currentFen);
    const turn = chess.turn();

    if (liveLines.length > 0 && (explorationStack.length > 0 || !activeAnalyzedMove)) {
      const top = liveLines[0];
      return {
        barEvalCp: normalizeScoreToWhiteCp(top.scoreCp, top.mate, turn),
        barMate: top.mate !== null ? (turn === 'w' ? top.mate : -top.mate) : null,
      };
    }

    if (activeAnalyzedMove) {
      return {
        barEvalCp: activeAnalyzedMove.evalAfterCp,
        barMate: activeAnalyzedMove.mateAfter,
      };
    }

    if (liveLines.length > 0) {
      const top = liveLines[0];
      return {
        barEvalCp: normalizeScoreToWhiteCp(top.scoreCp, top.mate, turn),
        barMate: top.mate !== null ? (turn === 'w' ? top.mate : -top.mate) : null,
      };
    }

    return { barEvalCp: 18, barMate: null };
  }, [currentFen, liveLines, explorationStack.length, activeAnalyzedMove]);

  const handlePgnSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      parsePgnGame(pgnInput);
      setPgnError(null);
      onLoadPgn(pgnInput, false);
      setInspectorTab('review');
    } catch (err) {
      setPgnError((err as Error).message || 'PGN inválido. Verifica la sintaxis.');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      setPgnInput(text);
      try {
        parsePgnGame(text);
        setPgnError(null);
        onLoadPgn(text, false);
        setInspectorTab('review');
      } catch (err) {
        setPgnError((err as Error).message || 'El archivo PGN no pudo ser procesado.');
      }
    };
    reader.readAsText(file);
  };

  const topPlayer = flipped
    ? { name: parsedGame.headers.White, elo: parsedGame.headers.WhiteElo, isWhite: true }
    : { name: parsedGame.headers.Black, elo: parsedGame.headers.BlackElo, isWhite: false };
  const bottomPlayer = flipped
    ? { name: parsedGame.headers.Black, elo: parsedGame.headers.BlackElo, isWhite: false }
    : { name: parsedGame.headers.White, elo: parsedGame.headers.WhiteElo, isWhite: true };

  const currentTurn = useMemo(() => new Chess(currentFen).turn(), [currentFen]);

  const renderPlayerBar = (player: { name: string; elo?: string; isWhite: boolean }) => {
    const adv = player.isWhite ? materialDiff : -materialDiff;
    const isTurn = (player.isWhite && currentTurn === 'w') || (!player.isWhite && currentTurn === 'b');
    const matchingClock =
      activeMainMove && activeMainMove.color === (player.isWhite ? 'w' : 'b')
        ? activeMainMove.clock
        : undefined;

    return (
      <div
        className={`flex items-center justify-between px-3 py-2 rounded-lg border transition-colors ${
          isTurn
            ? 'bg-[#151C27] border-emerald-500/35'
            : 'bg-[#121720] border-white/[0.08]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-3.5 h-3.5 rounded-sm shrink-0 border ${
              player.isWhite
                ? 'bg-[#F4EFE3] border-slate-400'
                : 'bg-[#262B35] border-slate-500'
            }`}
          />
          <span className="font-semibold text-xs sm:text-sm text-slate-100 truncate">
            {player.name}
          </span>
          {player.elo && (
            <span className="font-mono tabular-nums text-xs text-slate-400 shrink-0">
              {player.elo}
            </span>
          )}
          {adv > 0 && (
            <span className="font-mono tabular-nums text-xs font-semibold text-emerald-400 shrink-0">
              +{adv}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isTurn && (
            <span className="text-[11px] font-mono text-emerald-400 hidden sm:inline">
              Turno
            </span>
          )}
          {matchingClock && (
            <span className="font-mono tabular-nums text-xs text-slate-200 bg-[#0B0E14] px-2.5 py-0.5 rounded border border-white/10">
              {matchingClock}
            </span>
          )}
        </div>
      </div>
    );
  };

  const npsLabel = formatNps(liveLines[0]?.nps);
  const topDepth = liveLines[0]?.depth;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
      {/* LEFT / CENTER COLUMN: BOARD + CONTROLS + LIVE ENGINE */}
      <div className="lg:col-span-7 flex flex-col gap-2.5 sm:gap-3">
        {/* Exploratory Variation Banner */}
        {explorationStack.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg bg-amber-500/10 border border-amber-500/35 text-xs">
            <div className="flex items-center gap-2 text-amber-200 min-w-0">
              <Sparkles className="w-4 h-4 shrink-0 text-amber-400" />
              <span className="truncate">
                Variante libre:{' '}
                <strong className="font-mono">
                  {explorationStack.map((s) => formatSanDisplay(s.san, spanishNotation)).join(' ')}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setExplorationStack((prev) => prev.slice(0, -1))}
                className="min-h-[36px] px-3 py-1.5 rounded bg-white/10 hover:bg-white/15 text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                Deshacer
              </button>
              <button
                type="button"
                onClick={() => setExplorationStack([])}
                className="min-h-[36px] px-3 py-1.5 rounded bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400 transition-colors cursor-pointer whitespace-nowrap"
              >
                Volver a partida
              </button>
            </div>
          </div>
        )}

        {/* Retry Mistakes Banner */}
        {retryMode && retryFeedback && (
          <div
            className={`flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border text-xs ${
              retryFeedback.type === 'success'
                ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200'
                : retryFeedback.type === 'wrong'
                  ? 'bg-red-500/12 border-red-500/35 text-red-200'
                  : 'bg-sky-500/12 border-sky-500/35 text-sky-200'
            }`}
          >
            <div className="flex items-center gap-2 flex-1 min-w-[200px]">
              {retryFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              ) : retryFeedback.type === 'wrong' ? (
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
              ) : (
                <Target className="w-4 h-4 shrink-0 text-sky-400" />
              )}
              <span>{retryFeedback.message}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={nextRetryMistake}
                className="min-h-[36px] px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-white font-medium cursor-pointer whitespace-nowrap"
              >
                Siguiente error
              </button>
              <button
                type="button"
                onClick={() => {
                  setRetryMode(false);
                  setRetryFeedback(null);
                  setExplorationStack([]);
                }}
                className="min-h-[36px] px-3 py-1.5 rounded bg-black/30 hover:bg-black/50 text-slate-300 cursor-pointer whitespace-nowrap"
              >
                Salir
              </button>
            </div>
          </div>
        )}

        {/* Top Player */}
        {renderPlayerBar(topPlayer)}

        {/* EvalBar + Board Row */}
        <div className="flex items-stretch gap-2 sm:gap-3">
          <EvalBar evalCp={barEvalCp} mate={barMate} flipped={flipped} />
          <div className="flex-1 min-w-0 max-w-[600px] mx-auto">
            <ChessBoard
              fen={currentFen}
              flipped={flipped}
              theme={boardTheme}
              lastMove={lastMoveHighlight}
              classification={
                explorationStack.length === 0 ? activeAnalyzedMove?.classification : null
              }
              arrows={boardArrows}
              interactive={true}
              onMove={handleBoardMove}
            />
          </div>
        </div>

        {/* Bottom Player */}
        {renderPlayerBar(bottomPlayer)}

        {/* Mobile/Android Quick Horizontal Move Scroller (lg:hidden) */}
        <div
          ref={mobileStripRef}
          className="lg:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 px-1 rounded-lg bg-[#121720] border border-white/[0.08]"
        >
          <button
            type="button"
            onClick={() => goToPly(0, false)}
            className={`min-h-[36px] px-2.5 rounded text-xs font-mono shrink-0 transition-colors ${
              currentPly === 0 ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-400'
            }`}
          >
            Inicio
          </button>
          {parsedGame.moves.map((m, i) => {
            const ana = effectiveAnalyzed[i];
            const isCurrent = currentPly === m.ply && explorationStack.length === 0;
            const meta = ana ? CLASSIFICATION_META[ana.classification] : null;
            return (
              <button
                key={m.ply}
                type="button"
                data-ply={m.ply}
                onClick={() => {
                  setAutoPlay(false);
                  goToPly(m.ply);
                }}
                className={`min-h-[36px] px-2.5 rounded text-xs font-mono shrink-0 flex items-center gap-1 transition-colors ${
                  isCurrent
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold'
                    : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                {m.color === 'w' && <span className="text-slate-500">{m.moveNumber}.</span>}
                <span>{formatSanDisplay(m.san, spanishNotation)}</span>
                {meta && (
                  <span
                    className="w-3.5 h-3.5 rounded-full text-[8px] font-bold text-slate-950 flex items-center justify-center"
                    style={{ backgroundColor: meta.color }}
                  >
                    {meta.short}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Playback & Board Settings Bar (44px+ hitboxes on mobile) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#121720] border border-white/[0.09]">
          <div className="grid grid-cols-5 sm:flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setAutoPlay(false);
                goToPly(0, false);
              }}
              disabled={currentPly === 0 && explorationStack.length === 0}
              className="min-h-[44px] sm:min-h-[36px] sm:w-9 flex items-center justify-center rounded-md text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
              title="Inicio (Home)"
              aria-label="Ir al inicio"
            >
              <ChevronFirst className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setAutoPlay(false);
                if (explorationStack.length > 0) {
                  setExplorationStack((prev) => prev.slice(0, -1));
                } else {
                  goToPly(currentPly - 1);
                }
              }}
              disabled={currentPly === 0 && explorationStack.length === 0}
              className="min-h-[44px] sm:min-h-[36px] sm:w-9 flex items-center justify-center rounded-md text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
              title="Jugada anterior (←)"
              aria-label="Jugada anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setAutoPlay((v) => !v)}
              className={`min-h-[44px] sm:min-h-[36px] sm:w-9 flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                autoPlay
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
              title="Reproducción automática"
              aria-label="Reproducción automática"
            >
              {autoPlay ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setAutoPlay(false);
                goToPly(currentPly + 1);
              }}
              disabled={currentPly >= parsedGame.moves.length}
              className="min-h-[44px] sm:min-h-[36px] sm:w-9 flex items-center justify-center rounded-md text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
              title="Siguiente jugada (→)"
              aria-label="Siguiente jugada"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setAutoPlay(false);
                goToPly(parsedGame.moves.length);
              }}
              disabled={currentPly >= parsedGame.moves.length}
              className="min-h-[44px] sm:min-h-[36px] sm:w-9 flex items-center justify-center rounded-md text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
              title="Final (End)"
              aria-label="Ir al final"
            >
              <ChevronLast className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => onFlipChange(!flipped)}
              className="min-h-[40px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-2.5 rounded-md text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
              title="Voltear tablero (F)"
            >
              <FlipVertical2 className="w-3.5 h-3.5" />
              <span>Voltear</span>
            </button>

            <button
              type="button"
              onClick={() => setShowArrows((v) => !v)}
              className={`min-h-[40px] sm:min-h-[34px] px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                showArrows
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'text-slate-400 hover:text-white hover:bg-white/10'
              }`}
            >
              Flechas
            </button>

            <button
              type="button"
              onClick={() => setSpanishNotation((v) => !v)}
              className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-md text-xs font-mono font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
              title="Alternar notación Española (C/A/T/D/R) o Internacional"
            >
              {spanishNotation ? 'ES' : 'INT'}
            </button>

            <select
              value={boardTheme}
              onChange={(e) => setBoardTheme(e.target.value as BoardTheme)}
              aria-label="Tema del tablero"
              className="min-h-[40px] sm:min-h-[34px] bg-[#0B0E14] text-xs text-slate-200 border border-white/10 rounded-md px-2.5 focus:outline-none focus:border-emerald-500 cursor-pointer"
            >
              <option value="emerald">Torneo Esmeralda</option>
              <option value="walnut">Nogal Maestro</option>
              <option value="graphite">Grafito Pro</option>
              <option value="slate">Pizarra Azul</option>
            </select>

            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              className="min-h-[40px] min-w-[40px] sm:min-h-[34px] sm:min-w-[34px] flex items-center justify-center rounded-md text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label={soundEnabled ? 'Silenciar sonidos' : 'Activar sonidos'}
              title={soundEnabled ? 'Sonido activo' : 'Silenciado'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Technical Stockfish 19 MultiPV=3 Telemetry Panel */}
        <div className="rounded-xl bg-[#121720] border border-white/[0.09] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
              <Cpu className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Stockfish 19 WASM</span>
              <span className="text-slate-500 font-normal">·</span>
              <span className="font-mono tabular-nums text-[11px] font-normal text-slate-300">
                {topDepth ? `Prof. ${topDepth}` : 'MultiPV 3'}
                {npsLabel ? ` · ${npsLabel}` : ''}
              </span>
              {isLiveThinking && (
                <span className="text-[11px] font-normal text-emerald-400">Calculando…</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setLiveEngineEnabled((v) => !v)}
              className={`min-h-[34px] px-3 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                liveEngineEnabled
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'bg-white/5 text-slate-400 hover:text-white'
              }`}
            >
              {liveEngineEnabled ? 'Motor Activo' : 'Motor Pausado'}
            </button>
          </div>

          {!liveEngineEnabled ? (
            <p className="text-xs text-slate-400">
              Activa el motor en vivo para inspeccionar las 3 mejores variantes tácticas en tiempo real.
            </p>
          ) : liveLines.length === 0 ? (
            <p className="text-xs text-slate-400">
              {isAnalyzingGame
                ? 'Evaluando partida completa jugada por jugada…'
                : 'Iniciando análisis de posición…'}
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {liveLines.map((line) => {
                const chessTurn = new Chess(currentFen).turn();
                const cpW = normalizeScoreToWhiteCp(line.scoreCp, line.mate, chessTurn);
                const mateW = line.mate !== null ? (chessTurn === 'w' ? line.mate : -line.mate) : null;
                const evalText = formatEvalLabel(cpW, mateW);
                const positive = mateW !== null ? mateW > 0 : cpW >= 0;

                return (
                  <div
                    key={line.multipv}
                    className="py-2 flex items-center gap-3 text-xs"
                  >
                    <span
                      className={`font-mono tabular-nums font-bold w-14 text-center py-0.5 rounded shrink-0 ${
                        positive
                          ? 'bg-[#ECEAE4] text-slate-950'
                          : 'bg-[#1D2430] text-slate-100 border border-white/10'
                      }`}
                    >
                      {evalText}
                    </span>
                    <div className="flex-1 font-mono text-slate-200 truncate">
                      {line.pvSan.slice(0, 7).map((s) => formatSanDisplay(s, spanishNotation)).join(' ')}
                    </div>
                    <span className="font-mono tabular-nums text-[11px] text-slate-500 shrink-0">
                      p.{line.depth}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT COLUMN: STRUCTURED TECHNICAL INSPECTOR (5 cols on desktop) */}
      <div className="lg:col-span-5 rounded-xl bg-[#121720] border border-white/[0.09] overflow-hidden flex flex-col">
        {/* Game Context Header */}
        <div className="px-4 py-3.5 border-b border-white/[0.08] bg-[#0E131B]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-bold text-sm sm:text-base text-slate-100 truncate">
              {parsedGame.headers.White} vs. {parsedGame.headers.Black}
            </h2>
            <span className="font-mono tabular-nums text-xs font-semibold text-slate-300 shrink-0">
              {parsedGame.headers.Result || '*'}
            </span>
          </div>
          <p className="text-xs text-slate-400 truncate mt-0.5">
            {summary?.eco || parsedGame.headers.ECO || openingMatch.eco} ·{' '}
            {summary?.openingName || parsedGame.headers.Opening || openingMatch.name}
          </p>
        </div>

        {/* Clearly Separated Inspector Tabs */}
        <div className="grid grid-cols-3 border-b border-white/[0.09] bg-[#0E131B] px-2 pt-2 gap-1.5">
          {[
            { id: 'review' as const, label: 'Revisión', icon: Activity },
            { id: 'moves' as const, label: `Planilla (${parsedGame.moves.length})`, icon: ListOrdered },
            { id: 'import' as const, label: 'Cargar PGN', icon: FileCode2 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = inspectorTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInspectorTab(tab.id)}
                className={`min-h-[42px] px-2.5 rounded-t-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 border-t border-x ${
                  active
                    ? 'bg-[#121720] text-emerald-400 border-white/[0.1] -mb-[1px] pb-[1px]'
                    : 'bg-transparent text-slate-400 hover:text-slate-200 border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: PREMIUM GAME REVIEW */}
        {inspectorTab === 'review' && (
          <div className="p-4 space-y-4 overflow-y-auto lg:max-h-[760px]">
            {/* Launch Analysis Control */}
            <div className="p-3.5 rounded-lg bg-[#0E131B] border border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">
                    Análisis Técnico de Partida
                  </h3>
                  <p className="text-xs text-slate-400">
                    Precisión %, Elo estimado, fases y reporte PDF
                  </p>
                </div>
                <select
                  value={analysisDepth}
                  disabled={isAnalyzingGame}
                  onChange={(e) => setAnalysisDepth(Number(e.target.value))}
                  aria-label="Profundidad de análisis"
                  className="min-h-[38px] bg-[#181F2B] text-xs text-slate-200 border border-white/10 rounded-md px-2.5 focus:outline-none focus:border-emerald-500"
                >
                  <option value={10}>Rápido (Prof. 10)</option>
                  <option value={12}>Estándar (Prof. 12)</option>
                  <option value={15}>Profundo (Prof. 15)</option>
                  <option value={18}>Maestro (Prof. 18)</option>
                </select>
              </div>

              <button
                type="button"
                onClick={handleRunFullAnalysis}
                className={`w-full min-h-[44px] py-2.5 px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                  isAnalyzingGame
                    ? 'bg-red-500/20 text-red-300 border border-red-500/40 hover:bg-red-500/30'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                }`}
              >
                <Cpu className="w-4 h-4" />
                <span>
                  {isAnalyzingGame
                    ? `Detener Análisis (${analysisProgress}%)`
                    : summary
                      ? 'Reanalizar con Stockfish 19'
                      : 'Analizar Partida con Stockfish 19'}
                </span>
              </button>

              {isAnalyzingGame && (
                <div className="space-y-1">
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-150"
                      style={{ width: `${analysisProgress}%` }}
                    />
                  </div>
                  <p className="text-[11px] font-mono tabular-nums text-slate-400 text-right">
                    {partialAnalyzed.length} / {parsedGame.moves.length} medias jugadas evaluadas
                  </p>
                </div>
              )}
            </div>

            {/* Active Move Tactical Coach Insight */}
            {activeAnalyzedMove && (
              <div className="p-3.5 rounded-lg bg-[#0E131B] border border-white/[0.08] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="px-2 py-0.5 rounded text-xs font-bold text-slate-950"
                      style={{
                        backgroundColor: CLASSIFICATION_META[activeAnalyzedMove.classification].color,
                      }}
                    >
                      {CLASSIFICATION_META[activeAnalyzedMove.classification].short}{' '}
                      {CLASSIFICATION_META[activeAnalyzedMove.classification].label}
                    </span>
                    <span className="font-mono text-sm font-semibold text-slate-100">
                      {activeAnalyzedMove.moveNumber}.
                      {activeAnalyzedMove.color === 'b' ? '..' : ''}{' '}
                      {formatSanDisplay(activeAnalyzedMove.san, spanishNotation)}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-xs text-slate-400">
                    Eval: {formatEvalLabel(activeAnalyzedMove.evalAfterCp, activeAnalyzedMove.mateAfter)}
                  </span>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  {activeAnalyzedMove.coachNote}
                </p>

                {activeAnalyzedMove.bestMoveSan &&
                  activeAnalyzedMove.bestMoveUci !== activeAnalyzedMove.uci && (
                    <div className="pt-1 flex items-center justify-between text-xs text-emerald-400">
                      <span>
                        Mejor alternativa:{' '}
                        <strong className="font-mono">
                          {formatSanDisplay(activeAnalyzedMove.bestMoveSan, spanishNotation)}
                        </strong>
                      </span>
                      <span className="font-mono tabular-nums text-slate-400">
                        -{activeAnalyzedMove.cpLoss} cp
                      </span>
                    </div>
                  )}
              </div>
            )}

            {/* Eval Chart */}
            <EvalChart
              moves={effectiveAnalyzed}
              currentPly={currentPly}
              onSelectPly={(p) => goToPly(p, false)}
            />

            {/* Full Summary Scorecard */}
            {summary && (
              <div className="space-y-4">
                {mistakesQueue.length > 0 && !retryMode && (
                  <button
                    type="button"
                    onClick={startRetryDrill}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-[#181F2B] hover:bg-[#202938] border border-emerald-500/35 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Target className="w-4 h-4" />
                    <span>
                      Reintentar Errores ({mistakesQueue.length} momentos clave)
                    </span>
                  </button>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-[#0E131B] border border-white/[0.08] space-y-1">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#F4EFE3] inline-block shrink-0" />
                      <span className="truncate">{parsedGame.headers.White}</span>
                    </div>
                    <div className="text-2xl font-display font-bold tabular-nums text-slate-100">
                      {summary.whiteAccuracy.toFixed(1)}%
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                      <span>Elo est. {summary.whiteEstElo}</span>
                      <span>ACPL {summary.whiteAcpl}</span>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-[#0E131B] border border-white/[0.08] space-y-1">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#262B35] border border-slate-500 inline-block shrink-0" />
                      <span className="truncate">{parsedGame.headers.Black}</span>
                    </div>
                    <div className="text-2xl font-display font-bold tabular-nums text-slate-100">
                      {summary.blackAccuracy.toFixed(1)}%
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                      <span>Elo est. {summary.blackEstElo}</span>
                      <span>ACPL {summary.blackAcpl}</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-white/[0.08] overflow-hidden bg-[#0E131B]">
                  <div className="grid grid-cols-12 px-3 py-2 bg-white/[0.04] text-[11px] font-semibold text-slate-400">
                    <div className="col-span-6">Clasificación</div>
                    <div className="col-span-3 text-right">Blancas</div>
                    <div className="col-span-3 text-right">Negras</div>
                  </div>
                  <div className="divide-y divide-white/[0.05] text-xs">
                    {(
                      [
                        'brilliant',
                        'great',
                        'best',
                        'excellent',
                        'good',
                        'book',
                        'inaccuracy',
                        'mistake',
                        'blunder',
                      ] as const
                    ).map((key) => {
                      const meta = CLASSIFICATION_META[key];
                      return (
                        <div
                          key={key}
                          className="grid grid-cols-12 items-center px-3 py-1.5 hover:bg-white/[0.02]"
                        >
                          <div className="col-span-6 flex items-center gap-2">
                            <span
                              className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-slate-950 shrink-0"
                              style={{ backgroundColor: meta.color }}
                            >
                              {meta.short}
                            </span>
                            <span className="text-slate-200">{meta.label}</span>
                          </div>
                          <div className="col-span-3 text-right font-mono tabular-nums text-slate-200">
                            {summary.whiteCounts[key]}
                          </div>
                          <div className="col-span-3 text-right font-mono tabular-nums text-slate-200">
                            {summary.blackCounts[key]}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-lg border border-white/[0.08] overflow-hidden bg-[#0E131B]">
                  <div className="grid grid-cols-12 px-3 py-2 bg-white/[0.04] text-[11px] font-semibold text-slate-400">
                    <div className="col-span-6">Precisión por Fase</div>
                    <div className="col-span-3 text-right">Blancas</div>
                    <div className="col-span-3 text-right">Negras</div>
                  </div>
                  <div className="divide-y divide-white/[0.05] text-xs">
                    {[
                      { label: 'Apertura', stats: summary.phases.opening },
                      { label: 'Medio Juego', stats: summary.phases.middlegame },
                      { label: 'Final', stats: summary.phases.endgame },
                    ].map((phase) => (
                      <div key={phase.label} className="grid grid-cols-12 items-center px-3 py-2">
                        <div className="col-span-6 text-slate-200">
                          {phase.label}{' '}
                          <span className="text-[11px] text-slate-500">
                            ({phase.stats.moves})
                          </span>
                        </div>
                        <div className="col-span-3 text-right font-mono tabular-nums text-slate-200">
                          {phase.stats.whiteAcc !== null ? `${phase.stats.whiteAcc}%` : '—'}
                        </div>
                        <div className="col-span-3 text-right font-mono tabular-nums text-slate-200">
                          {phase.stats.blackAcc !== null ? `${phase.stats.blackAcc}%` : '—'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: TABULAR MOVE LIST */}
        {inspectorTab === 'moves' && (
          <div className="p-2 overflow-y-auto max-h-[680px]">
            <div className="grid grid-cols-12 px-3 py-2 text-[11px] font-semibold text-slate-400 border-b border-white/[0.08]">
              <div className="col-span-2">#</div>
              <div className="col-span-5">Blancas</div>
              <div className="col-span-5">Negras</div>
            </div>
            <div className="divide-y divide-white/[0.05]">
              {Array.from({ length: Math.ceil(parsedGame.moves.length / 2) }).map((_, rowIdx) => {
                const wMove = parsedGame.moves[rowIdx * 2];
                const bMove = parsedGame.moves[rowIdx * 2 + 1];
                const wAna = effectiveAnalyzed[rowIdx * 2];
                const bAna = effectiveAnalyzed[rowIdx * 2 + 1];

                const renderCell = (
                  m: typeof wMove | undefined,
                  ana: AnalyzedMove | undefined
                ) => {
                  if (!m) return <div className="col-span-5" />;
                  const isCurrent = currentPly === m.ply && explorationStack.length === 0;
                  const meta = ana ? CLASSIFICATION_META[ana.classification] : null;

                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setAutoPlay(false);
                        goToPly(m.ply);
                      }}
                      className={`col-span-5 min-h-[38px] flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded text-left text-xs transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                          : 'text-slate-200 hover:bg-white/5'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        {meta && (
                          <span
                            className="w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold text-slate-950 shrink-0"
                            style={{ backgroundColor: meta.color }}
                            title={meta.label}
                          >
                            {meta.short}
                          </span>
                        )}
                        <span className="font-mono truncate">
                          {formatSanDisplay(m.san, spanishNotation)}
                        </span>
                      </span>
                      {ana && (
                        <span className="font-mono tabular-nums text-[10px] text-slate-500 shrink-0">
                          {formatEvalLabel(ana.evalAfterCp, ana.mateAfter)}
                        </span>
                      )}
                    </button>
                  );
                };

                return (
                  <div key={rowIdx} className="grid grid-cols-12 items-center py-0.5 px-1">
                    <div className="col-span-2 px-2 font-mono tabular-nums text-xs text-slate-500">
                      {rowIdx + 1}.
                    </div>
                    {renderCell(wMove, wAna)}
                    {renderCell(bMove, bAna)}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: IMPORT PGN & SAMPLE GAMES */}
        {inspectorTab === 'import' && (
          <div className="p-4 space-y-4 overflow-y-auto lg:max-h-[760px]">
            <form onSubmit={handlePgnSubmit} className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="pgn-textarea" className="text-xs font-semibold text-slate-200">
                  Pega tu partida en formato PGN
                </label>
                <label className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-white/5 hover:bg-white/10 text-xs text-slate-300 cursor-pointer border border-white/10 transition-colors">
                  <FileUp className="w-3.5 h-3.5" />
                  <span>Subir .pgn</span>
                  <input
                    type="file"
                    accept=".pgn,.txt"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <textarea
                id="pgn-textarea"
                rows={7}
                value={pgnInput}
                onChange={(e) => setPgnInput(e.target.value)}
                placeholder='[White "Jugador 1"]&#10;[Black "Jugador 2"]&#10;&#10;1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ...'
                className="w-full rounded-lg bg-[#0B0E14] border border-white/15 p-3 text-xs font-mono text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
              />

              {pgnError && (
                <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-md px-3 py-2">
                  {pgnError}
                </p>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Cargar Partida en el Tablero
                </button>
                <button
                  type="button"
                  onClick={() => setPgnInput('')}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-medium transition-colors cursor-pointer"
                  title="Limpiar campo"
                  aria-label="Limpiar PGN"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </form>

            <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                <Flag className="w-3.5 h-3.5 text-emerald-400" />
                <span>Partidas Históricas de Ejemplo</span>
              </div>
              <div className="space-y-2">
                {SAMPLE_GAMES.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => {
                      setPgnInput(sample.pgn);
                      onLoadPgn(sample.pgn, false);
                      setInspectorTab('review');
                    }}
                    className="w-full min-h-[54px] text-left p-3 rounded-lg bg-[#0E131B] hover:bg-[#181F2B] border border-white/[0.08] hover:border-emerald-500/40 transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-slate-100">
                      {sample.title}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {sample.subtitle}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
