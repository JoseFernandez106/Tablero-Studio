import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  AlertTriangle,
  Brain,
  Cpu,
  Crown,
  Eye,
  FileText,
  FlipVertical2,
  Lightbulb,
  RotateCcw,
  ShieldAlert,
  Swords,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { computeBotMove, type BotId } from '../services/botEngine';
import { stockfishEngine } from '../services/stockfishEngine';
import type {
  BoardTheme,
  EngineLine,
  MoveClassification,
  ParsedMove,
  PieceColor,
} from '../types/chess';
import {
  CLASSIFICATION_META,
  DEFAULT_FEN,
  classifyMove,
  formatEvalLabel,
  getBoardMaterial,
  normalizeScoreToWhiteCp,
  playChessSound,
} from '../utils/chessHelpers';
import { generatePositionalCoachReport } from '../utils/positionalCoach';
import { ChessBoard, type BoardArrow } from './ChessBoard';
import { ClassificationBadge } from './ClassificationBadge';
import { EvalBar } from './EvalBar';

interface BotArenaViewProps {
  onSendGameToAnalyzer: (pgn: string, playedAsBlack: boolean) => void;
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

const BOT_PROFILES: Record<
  BotId,
  {
    name: string;
    subtitle: string;
    elo: string;
    styleSummary: string;
    tags: string[];
  }
> = {
  fischer: {
    name: 'Bobby Fischer (Pico 1972)',
    subtitle: 'Estilo clásico implacable · Repertorio histórico exacto',
    elo: '2785 Elo',
    styleSummary:
      'Juega 1.e4, Apertura Española, Ataque Sozin, Siciliana Najdorf e India de Rey. Prioriza pareja de alfiles, columnas abiertas e iniciativa directa al rey.',
    tags: ['1. e4 / Najdorf', 'Pareja de alfiles', 'Iniciativa pura'],
  },
  stockfish_max: {
    name: 'Stockfish 19 Máximo',
    subtitle: 'Motor neuronal NNUE al límite · Cálculo táctico puro',
    elo: '3200+ Elo',
    styleSummary:
      'Calcula sin concesiones a máxima profundidad en tu navegador. Ideal para poner a prueba aperturas, finales exactos y defensa bajo presión.',
    tags: ['Stockfish 19 NNUE', 'Profundidad 17', 'Cero errores'],
  },
};

export const BotArenaView: React.FC<BotArenaViewProps> = ({ onSendGameToAnalyzer }) => {
  const [selectedBot, setSelectedBot] = useState<BotId>('fischer');
  const [playerColor, setPlayerColor] = useState<PieceColor>('w');
  const [trainingMode, setTrainingMode] = useState<boolean>(true);
  const [boardTheme, setBoardTheme] = useState<BoardTheme>('walnut');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  const [fen, setFen] = useState<string>(DEFAULT_FEN);
  const [history, setHistory] = useState<ArenaMoveRecord[]>([]);
  const [botThinking, setBotThinking] = useState<boolean>(false);
  const [botComment, setBotComment] = useState<string>(
    '«1. e4 — la mejor por experiencia». Haz tu primera jugada o inicia con negras.'
  );
  const [botTelemetry, setBotTelemetry] = useState<{ depth?: number; nps?: number }>({});

  // Live evaluation & Coach state (used in Training Mode)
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

  const botAbortRef = useRef<AbortController | null>(null);
  const coachAbortRef = useRef<AbortController | null>(null);

  const chessInstance = useMemo(() => new Chess(fen), [fen]);
  const turn = chessInstance.turn();
  const isGameOver = chessInstance.isGameOver();
  const isPlayerTurn = !isGameOver && turn === playerColor;
  const flipped = playerColor === 'b';

  const gameResultInfo = useMemo(() => {
    if (!isGameOver) return null;
    if (chessInstance.isCheckmate()) {
      const winner = turn === 'w' ? 'Negras' : 'Blancas';
      const playerWon = turn !== playerColor;
      return {
        result: turn === 'w' ? '0-1' : '1-0',
        label: playerWon
          ? `¡Victoria por jaque mate! Ganaste con ${winner}.`
          : `Jaque mate. Ganan las ${winner}.`,
      };
    }
    return {
      result: '1/2-1/2',
      label: 'Partida finalizada en tablas.',
    };
  }, [isGameOver, chessInstance, turn, playerColor]);

  // Reset / Start New Duel
  const startNewGame = useCallback(
    (newBot?: BotId, newColor?: PieceColor) => {
      botAbortRef.current?.abort();
      coachAbortRef.current?.abort();
      stockfishEngine.stopCurrent();

      const targetBot = newBot ?? selectedBot;
      const targetColor = newColor ?? playerColor;

      setFen(DEFAULT_FEN);
      setHistory([]);
      setBotThinking(false);
      setHintTier(0);
      setLastFeedback(null);
      setPlayerPreLines([]);
      setEvalWhiteCp(20);
      setMateWhite(null);
      setBotTelemetry({});
      setBotComment(
        targetBot === 'fischer'
          ? targetColor === 'w'
            ? 'Bobby Fischer: «Estoy listo con negras. Veremos cómo respondes a mi Siciliana o India de Rey».'
            : 'Bobby Fischer inicia con piezas blancas…'
          : 'Stockfish 19 Máximo listo. Juega con precisión desde la primera jugada.'
      );
    },
    [selectedBot, playerColor]
  );

  // Trigger Bot Turn automatically when it's bot's turn
  useEffect(() => {
    if (isGameOver || turn === playerColor) return;

    botAbortRef.current?.abort();
    const controller = new AbortController();
    botAbortRef.current = controller;

    setBotThinking(true);
    setHintTier(0);

    const timer = window.setTimeout(async () => {
      try {
        const sanHistory = history.map((h) => h.san);
        const res = await computeBotMove({
          botId: selectedBot,
          fen,
          sanHistory,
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

        if (moved.san.includes('#')) playChessSound('end', soundEnabled);
        else if (moved.san.includes('+')) playChessSound('check', soundEnabled);
        else if (moved.isKingsideCastle() || moved.isQueensideCastle())
          playChessSound('castle', soundEnabled);
        else if (moved.captured) playChessSound('capture', soundEnabled);
        else playChessSound('move', soundEnabled);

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
        setBotTelemetry({ depth: res.depth, nps: res.nps });
        setEvalWhiteCp(res.evalWhiteCp);
        setMateWhite(res.mateWhite);
        setBotThinking(false);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setBotThinking(false);
        }
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [fen, turn, playerColor, isGameOver, selectedBot, history, soundEnabled]);

  // Evaluate player's turn position in Training Mode for live Attack Plan & Hints
  useEffect(() => {
    if (!trainingMode || !isPlayerTurn || botThinking) return;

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
    }, 100);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [fen, trainingMode, isPlayerTurn, botThinking]);

  const coachReport = useMemo(() => {
    if (!trainingMode) return null;
    return generatePositionalCoachReport(fen, playerColor, history.length, playerPreLines);
  }, [trainingMode, fen, playerColor, history.length, playerPreLines]);

  const handlePlayerMove = (from: string, to: string, promotion?: string): boolean => {
    if (!isPlayerTurn || botThinking) return false;

    const chess = new Chess(fen);
    try {
      const moved = chess.move({ from, to, promotion: promotion || 'q' });
      if (!moved) return false;

      if (moved.san.includes('#')) playChessSound('end', soundEnabled);
      else if (moved.san.includes('+')) playChessSound('check', soundEnabled);
      else if (moved.isKingsideCastle() || moved.isQueensideCastle())
        playChessSound('castle', soundEnabled);
      else if (moved.captured) playChessSound('capture', soundEnabled);
      else playChessSound('move', soundEnabled);

      const uci = `${from}${to}${moved.promotion || ''}`;
      const newRecord: ArenaMoveRecord = {
        ply: history.length + 1,
        moveNumber: Math.floor(history.length / 2) + 1,
        color: moved.color,
        san: moved.san,
        uci,
        from: moved.from,
        to: moved.to,
        fenBefore: fen,
        fenAfter: chess.fen(),
      };

      // Instant Training Mode feedback comparing against pre-move Stockfish lines
      if (trainingMode && playerPreLines.length > 0) {
        const preBest = playerPreLines[0];
        const preBestUci = preBest?.pvUci[0] || uci;
        const preBestSan = preBest?.pvSan[0] || moved.san;
        const evalBeforeW = normalizeScoreToWhiteCp(preBest.scoreCp, preBest.mate, playerColor);
        const mateBeforeW =
          preBest.mate !== null ? (playerColor === 'w' ? preBest.mate : -preBest.mate) : null;

        // Run quick async post-move evaluation for instant feedback without blocking UI
        const parsedMove: ParsedMove = {
          ...newRecord,
          promotion: moved.promotion,
          captured: moved.captured,
          flags: moved.flags,
        };
        stockfishEngine
          .evaluatePosition(chess.fen(), 11, 1)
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
              isBookMove: history.length < 4 && preBestUci === uci,
              evalBeforeWhiteCp: evalBeforeW,
              evalAfterWhiteCp: afterRes.evalWhiteCp,
              mateBeforeWhite: mateBeforeW,
              mateAfterWhite: afterRes.mateWhite,
              bestMoveUci: preBestUci,
              secondBestGapCp: secGap,
            });

            newRecord.classification = classification;

            let note = '';
            if (classification === 'brilliant') {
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
      setHintTier(0);
      return true;
    } catch {
      return false;
    }
  };

  const handleUndoPair = () => {
    if (!trainingMode || botThinking || history.length === 0) return;
    botAbortRef.current?.abort();
    coachAbortRef.current?.abort();
    stockfishEngine.stopCurrent();

    // Revert back to player's previous turn
    let targetIdx = history.length - 1;
    while (targetIdx >= 0 && history[targetIdx].color !== playerColor) {
      targetIdx--;
    }
    if (targetIdx < 0) {
      startNewGame();
      return;
    }

    const sliced = history.slice(0, targetIdx);
    const nextFen = sliced.length > 0 ? sliced[sliced.length - 1].fenAfter : DEFAULT_FEN;
    setHistory(sliced);
    setFen(nextFen);
    setLastFeedback(null);
    setHintTier(0);
  };

  const handleExportToAnalyzer = () => {
    const whiteName = playerColor === 'w' ? 'Tú' : BOT_PROFILES[selectedBot].name;
    const blackName = playerColor === 'b' ? 'Tú' : BOT_PROFILES[selectedBot].name;
    const resTag = gameResultInfo?.result || '*';
    const moveTokens: string[] = [];
    for (let i = 0; i < history.length; i += 2) {
      const w = history[i];
      const b = history[i + 1];
      moveTokens.push(`${w.moveNumber}. ${w.san}${b ? ` ${b.san}` : ''}`);
    }
    const pgn = `[Event "Duelo de Entrenamiento — Tablero Studio"]\n[White "${whiteName}"]\n[Black "${blackName}"]\n[Result "${resTag}"]\n\n${moveTokens.join(' ')} ${resTag}`;
    onSendGameToAnalyzer(pgn, playerColor === 'b');
  };

  const hintArrows = useMemo<BoardArrow[]>(() => {
    if (!trainingMode || hintTier < 2 || !coachReport?.hintBestMoveUci) return [];
    const uci = coachReport.hintBestMoveUci;
    if (uci.length < 4) return [];
    return [{ from: uci.slice(0, 2), to: uci.slice(2, 4), color: 'emerald' }];
  }, [trainingMode, hintTier, coachReport?.hintBestMoveUci]);

  const lastMove = history.length > 0 ? history[history.length - 1] : null;
  const materialDiff = useMemo(() => {
    const m = getBoardMaterial(fen);
    return m.white - m.black;
  }, [fen]);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Top Bot Selector & Match Settings */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
        {(Object.keys(BOT_PROFILES) as BotId[]).map((id) => {
          const bot = BOT_PROFILES[id];
          const active = selectedBot === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSelectedBot(id);
                startNewGame(id, playerColor);
              }}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3.5 ${
                active
                  ? 'bg-[#151D29] border-emerald-500/50 shadow-lg'
                  : 'bg-[#121720] border-white/[0.08] hover:border-white/20'
              }`}
            >
              {/* Bespoke Vector Bot Emblem */}
              <div
                className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border ${
                  id === 'fischer'
                    ? 'bg-amber-500/12 border-amber-500/35 text-amber-400'
                    : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-400'
                }`}
              >
                {id === 'fischer' ? (
                  <Crown className="w-6 h-6" />
                ) : (
                  <Cpu className="w-6 h-6" />
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-sm sm:text-base text-slate-100 truncate">
                    {bot.name}
                  </h2>
                  <span className="font-mono tabular-nums text-xs font-semibold text-emerald-400 shrink-0">
                    {bot.elo}
                  </span>
                </div>
                <p className="text-xs text-slate-400">{bot.subtitle}</p>
                <p className="text-[11px] text-slate-400 leading-relaxed pt-0.5">
                  {bot.styleSummary}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Arena Grid: Board + Coach */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        {/* LEFT COLUMN: BOARD + EVAL + MATCH CONTROLS */}
        <div className="lg:col-span-7 flex flex-col gap-2.5 sm:gap-3">
          {/* Bot Status Bar (Top) */}
          <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-[#121720] border border-white/[0.09]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-3.5 h-3.5 rounded-sm shrink-0 border ${
                  playerColor === 'b'
                    ? 'bg-[#F4EFE3] border-slate-400'
                    : 'bg-[#262B35] border-slate-500'
                }`}
              />
              <span className="font-semibold text-xs sm:text-sm text-slate-100 truncate">
                {BOT_PROFILES[selectedBot].name}
              </span>
              {botThinking && (
                <span className="text-xs text-emerald-400 font-medium">Pensando…</span>
              )}
            </div>
            <div className="flex items-center gap-2 font-mono tabular-nums text-xs text-slate-400 shrink-0">
              {botTelemetry.depth && <span>p.{botTelemetry.depth}</span>}
              {((playerColor === 'b' && materialDiff > 0) ||
                (playerColor === 'w' && materialDiff < 0)) && (
                <span className="text-emerald-400 font-semibold">
                  +{Math.abs(materialDiff)}
                </span>
              )}
            </div>
          </div>

          {/* Game Over Banner */}
          {gameResultInfo && (
            <div className="p-3.5 rounded-lg bg-emerald-500/12 border border-emerald-500/35 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-emerald-200">{gameResultInfo.label}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportToAnalyzer}
                  className="min-h-[38px] px-3 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold cursor-pointer"
                >
                  Revisar en Analizador / PDF
                </button>
                <button
                  type="button"
                  onClick={() => startNewGame()}
                  className="min-h-[38px] px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/15 text-slate-100 font-medium cursor-pointer"
                >
                  Revancha
                </button>
              </div>
            </div>
          )}

          {/* EvalBar + Interactive Board */}
          <div className="flex items-stretch gap-2 sm:gap-3">
            {trainingMode && (
              <EvalBar evalCp={evalWhiteCp} mate={mateWhite} flipped={flipped} />
            )}
            <div className="flex-1 min-w-0 max-w-[600px] mx-auto">
              <ChessBoard
                fen={fen}
                flipped={flipped}
                theme={boardTheme}
                lastMove={lastMove ? { from: lastMove.from, to: lastMove.to } : null}
                classification={trainingMode ? lastMove?.classification ?? null : null}
                arrows={hintArrows}
                interactive={isPlayerTurn && !botThinking}
                onMove={handlePlayerMove}
              />
            </div>
          </div>

          {/* Player Status Bar (Bottom) */}
          <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-[#121720] border border-white/[0.09]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-3.5 h-3.5 rounded-sm shrink-0 border ${
                  playerColor === 'w'
                    ? 'bg-[#F4EFE3] border-slate-400'
                    : 'bg-[#262B35] border-slate-500'
                }`}
              />
              <span className="font-semibold text-xs sm:text-sm text-slate-100">
                Tú ({playerColor === 'w' ? 'Blancas' : 'Negras'})
              </span>
              {isPlayerTurn && !botThinking && (
                <span className="text-xs font-mono text-emerald-400">Tu turno</span>
              )}
            </div>
            <div className="flex items-center gap-2 font-mono tabular-nums text-xs text-emerald-400">
              {((playerColor === 'w' && materialDiff > 0) ||
                (playerColor === 'b' && materialDiff < 0)) && (
                <span>+{Math.abs(materialDiff)}</span>
              )}
            </div>
          </div>

          {/* Match Controls Strip (Android 44px+ hitboxes) */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-[#121720] border border-white/[0.09]">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => startNewGame()}
                className="min-h-[42px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-md bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Nueva</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const nextColor: PieceColor = playerColor === 'w' ? 'b' : 'w';
                  setPlayerColor(nextColor);
                  startNewGame(selectedBot, nextColor);
                }}
                className="min-h-[42px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-md bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
              >
                <FlipVertical2 className="w-3.5 h-3.5" />
                <span>Jugar con {playerColor === 'w' ? 'Negras' : 'Blancas'}</span>
              </button>

              {trainingMode && (
                <button
                  type="button"
                  disabled={botThinking || history.length === 0}
                  onClick={handleUndoPair}
                  className="min-h-[42px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-md bg-white/5 hover:bg-white/10 disabled:opacity-40 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Deshacer</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <select
                value={boardTheme}
                onChange={(e) => setBoardTheme(e.target.value as BoardTheme)}
                aria-label="Tema del tablero"
                className="min-h-[40px] sm:min-h-[36px] bg-[#0B0E14] text-xs text-slate-200 border border-white/10 rounded-md px-2.5 focus:outline-none focus:border-emerald-500 cursor-pointer"
              >
                <option value="walnut">Nogal Maestro</option>
                <option value="emerald">Torneo Esmeralda</option>
                <option value="graphite">Grafito Pro</option>
                <option value="slate">Pizarra Azul</option>
              </select>

              <button
                type="button"
                onClick={() => setSoundEnabled((v) => !v)}
                className="min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center rounded-md text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label={soundEnabled ? 'Silenciar' : 'Activar sonido'}
              >
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: TACTICAL COACH, ATTACK PLAN & MOVE HISTORY */}
        <div className="lg:col-span-5 space-y-4">
          {/* Mode Switcher: Training vs Pure Duel */}
          <div className="rounded-xl bg-[#121720] border border-white/[0.09] p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-100">
                Asistente de Entrenamiento en Vivo
              </div>
              <div className="text-[11px] text-slate-400">
                Plan de ataque, alertas tácticas y pistas paso a paso
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTrainingMode((v) => !v)}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                trainingMode
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-[#0B0E14] text-slate-300 border border-white/15'
              }`}
            >
              {trainingMode ? 'Entrenador Activo' : 'Modo Torneo Puro'}
            </button>
          </div>

          {/* Bot Commentary Box */}
          <div className="rounded-xl bg-[#121720] border border-white/[0.09] p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-amber-300">
                {BOT_PROFILES[selectedBot].name}
              </span>
              {lastMove && (
                <span className="font-mono text-slate-400">
                  Última: {lastMove.moveNumber}.
                  {lastMove.color === 'b' ? '..' : ''} {lastMove.san}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-200 leading-relaxed">{botComment}</p>
          </div>

          {/* Training Mode Panels */}
          {trainingMode && coachReport && (
            <div className="rounded-xl bg-[#121720] border border-white/[0.09] p-4 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
                <div className="flex items-center gap-2">
                  <Brain className="w-4 h-4 text-emerald-400" />
                  <h3 className="font-display font-bold text-sm text-slate-100">
                    Entrenador Táctico y Plan de Ataque
                  </h3>
                </div>
                <span className="font-mono tabular-nums text-xs font-semibold px-2 py-0.5 rounded bg-[#0B0E14] border border-white/10 text-emerald-400">
                  {coachReport.evalLabel}
                </span>
              </div>

              {/* Instant Player Last Move Feedback */}
              {lastFeedback && (
                <div className="p-3 rounded-lg bg-[#0B0E14] border border-white/[0.08] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ClassificationBadge classification={lastFeedback.classification} size="sm" />
                      <span
                        className="text-xs font-bold"
                        style={{
                          color: CLASSIFICATION_META[lastFeedback.classification].color,
                        }}
                      >
                        Tu jugada {lastFeedback.san} ·{' '}
                        {CLASSIFICATION_META[lastFeedback.classification].label}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{lastFeedback.note}</p>
                </div>
              )}

              {/* Threats & Hanging Piece Alerts */}
              {coachReport.threatsAndAlerts.length > 0 && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-red-300">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>Alertas Tácticas Inmediatas</span>
                  </div>
                  <ul className="space-y-1 text-xs text-red-200/90">
                    {coachReport.threatsAndAlerts.map((alert, i) => (
                      <li key={i} className="leading-relaxed">
                        • {alert}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Attack Plan */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                  <Swords className="w-4 h-4 shrink-0" />
                  <span>{coachReport.attackPlanTitle}</span>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {coachReport.attackPlanSteps.map((step, idx) => (
                    <li key={idx} className="leading-relaxed flex gap-2">
                      <span className="font-mono text-emerald-400 shrink-0">{idx + 1}.</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Positional Tips */}
              {coachReport.positionalTips.length > 0 && (
                <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-400">
                    Consejos Posicionales
                  </div>
                  {coachReport.positionalTips.map((tip, i) => (
                    <p key={i} className="text-xs text-slate-300 leading-relaxed">
                      • {tip}
                    </p>
                  ))}
                </div>
              )}

              {/* Progressive 2-Level Tactical Hint Buttons */}
              {isPlayerTurn && !botThinking && (
                <div className="pt-2 border-t border-white/[0.08] space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setHintTier((t) => (t < 1 ? 1 : t))}
                      className="min-h-[42px] px-3 rounded-lg bg-[#181F2B] hover:bg-[#212A3A] border border-white/10 text-xs font-semibold text-amber-300 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                      <span>Pista de Idea</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHintTier(2)}
                      className="min-h-[42px] px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs font-semibold text-emerald-300 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver Mejor Jugada</span>
                    </button>
                  </div>

                  {hintTier >= 1 && (
                    <div className="p-3 rounded-lg bg-[#0B0E14] border border-amber-500/30 text-xs text-amber-200 space-y-1">
                      <p>{coachReport.hintLevel1}</p>
                      {hintTier >= 2 && coachReport.hintBestMoveSan && (
                        <div className="pt-1.5 border-t border-white/10 text-emerald-300 space-y-1">
                          <div>
                            Jugada recomendada:{' '}
                            <strong className="font-mono text-sm">
                              {coachReport.hintBestMoveSan}
                            </strong>
                          </div>
                          {coachReport.hintContinuation && (
                            <div className="font-mono text-[11px] text-slate-400">
                              Línea: {coachReport.hintContinuation}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {!trainingMode && (
            <div className="rounded-xl bg-[#121720] border border-white/[0.09] p-4 flex items-center gap-3 text-xs text-slate-400">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Modo Torneo Puro activo: las pistas, alertas y barra de evaluación están ocultas. Activa el entrenador en cualquier momento si necesitas ayuda.
              </span>
            </div>
          )}

          {/* Played Moves & Export to Analyzer */}
          <div className="rounded-xl bg-[#121720] border border-white/[0.09] overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.08] bg-[#0E131B] flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">
                Jugadas del Duelo ({history.length})
              </span>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportToAnalyzer}
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-md bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/30 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Analizar / PDF</span>
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-400">
                Mueve una pieza en el tablero para iniciar el duelo.
              </div>
            ) : (
              <div className="p-3 max-h-52 overflow-y-auto grid grid-cols-2 gap-x-4 gap-y-1 text-xs font-mono">
                {Array.from({ length: Math.ceil(history.length / 2) }).map((_, i) => {
                  const w = history[i * 2];
                  const b = history[i * 2 + 1];
                  return (
                    <React.Fragment key={i}>
                      <div className="flex items-center gap-1.5 py-0.5 text-slate-200">
                        <span className="text-slate-500 w-6">{w.moveNumber}.</span>
                        {w.classification && (
                          <ClassificationBadge classification={w.classification} size="xs" />
                        )}
                        <span>{w.san}</span>
                      </div>
                      <div className="flex items-center gap-1.5 py-0.5 text-slate-200">
                        {b && (
                          <>
                            {b.classification && (
                              <ClassificationBadge classification={b.classification} size="xs" />
                            )}
                            <span>{b.san}</span>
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
    </div>
  );
};
