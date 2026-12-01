import { Chess } from 'chess.js';
import { OPENING_BOOK } from '../data/openings';
import type {
  AnalyzedMove,
  ClassificationCounts,
  GameAnalysisSummary,
  GameHeaders,
  GamePhase,
  MoveClassification,
  ParsedGame,
  ParsedMove,
  PieceColor,
} from '../types/chess';

export const DEFAULT_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/**
 * Clean raw PGN string (removes unsupported nested comments or fixes common Chess.com/Lichess quirks)
 * while extracting clock comments if present.
 */
export function parsePgnGame(rawPgn: string): ParsedGame {
  const trimmed = rawPgn.trim();
  if (!trimmed) {
    throw new Error('El texto PGN está vacío.');
  }

  const chess = new Chess();
  try {
    chess.loadPgn(trimmed, { strict: false });
  } catch {
    // Attempt cleanup of non-standard annotations / glyphs if strict failed
    const cleaned = trimmed
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/\$\d+/g, ' ')
      .replace(/\r\n/g, '\n');
    chess.loadPgn(cleaned, { strict: false });
  }

  const rawHeaders = chess.getHeaders();
  const headers: GameHeaders = {
    White: rawHeaders.White || 'Blancas',
    Black: rawHeaders.Black || 'Negras',
    WhiteElo: rawHeaders.WhiteElo,
    BlackElo: rawHeaders.BlackElo,
    Event: rawHeaders.Event,
    Site: rawHeaders.Site,
    Date: rawHeaders.Date,
    Result: rawHeaders.Result || '*',
    ECO: rawHeaders.ECO,
    Opening: rawHeaders.Opening,
    TimeControl: rawHeaders.TimeControl,
    Termination: rawHeaders.Termination,
  };

  // Extract clock annotations indexed by FEN after move
  const commentMap = new Map<string, string>();
  for (const entry of chess.getComments()) {
    commentMap.set(entry.fen, entry.comment);
  }

  const history = chess.history({ verbose: true });
  if (history.length === 0) {
    throw new Error('No se encontraron jugadas válidas en el PGN.');
  }

  const initialFen = history[0].before;
  const moves: ParsedMove[] = history.map((m, idx) => {
    const comment = commentMap.get(m.after);
    let clock: string | undefined;
    if (comment) {
      const clkMatch = comment.match(/\[%clk\s+([^\]]+)\]/);
      if (clkMatch) clock = clkMatch[1];
    }
    return {
      ply: idx + 1,
      moveNumber: Math.floor(idx / 2) + 1,
      color: m.color,
      san: m.san,
      uci: `${m.from}${m.to}${m.promotion || ''}`,
      from: m.from,
      to: m.to,
      promotion: m.promotion,
      fenBefore: m.before,
      fenAfter: m.after,
      captured: m.captured,
      flags: m.flags,
      clock,
    };
  });

  return {
    headers,
    moves,
    initialFen,
    pgn: trimmed,
  };
}

/**
 * Convert centipawn score (from White's perspective) to Win% [0, 100] for White.
 * Matches Lichess/Chess.com logistic win probability model.
 */
export function cpToWinPercent(cp: number): number {
  const clamped = Math.max(-2000, Math.min(2000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

/**
 * Compute single-move accuracy [0, 100] from win% loss for the moving side.
 */
export function moveWinLossToAccuracy(winBeforeForMover: number, winAfterForMover: number): number {
  const diff = Math.max(0, winBeforeForMover - winAfterForMover);
  if (diff <= 0.4) return 100;
  const raw = 103.1668 * Math.exp(-0.04354 * diff) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

/**
 * Normalize mate scores into large centipawn equivalents from White's perspective.
 */
export function normalizeScoreToWhiteCp(
  scoreCp: number | null,
  mate: number | null,
  turn: PieceColor
): number {
  const sign = turn === 'w' ? 1 : -1;
  if (mate !== null) {
    // Mate in N (positive means side-to-move delivers mate)
    const mateVal = mate > 0 ? 10000 - mate * 10 : -10000 - mate * 10;
    return mateVal * sign;
  }
  if (scoreCp !== null) {
    return scoreCp * sign;
  }
  return 0;
}

/**
 * Format centipawn/mate advantage cleanly (always from White's perspective: +1.4, -0.8, M3, -M2)
 */
export function formatEvalLabel(cpFromWhite: number, mateFromWhite: number | null): string {
  if (mateFromWhite !== null) {
    return mateFromWhite > 0 ? `M${mateFromWhite}` : `-M${Math.abs(mateFromWhite)}`;
  }
  const pawns = cpFromWhite / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

/**
 * Compute material count on board for a FEN (non-king pieces) to determine game phase & sacrifice checks.
 */
export function getBoardMaterial(fen: string): { white: number; black: number; totalNonPawn: number } {
  const boardPart = fen.split(' ')[0];
  const values: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  let white = 0;
  let black = 0;
  let totalNonPawn = 0;

  for (const ch of boardPart) {
    const lower = ch.toLowerCase();
    const val = values[lower];
    if (!val) continue;
    if (ch === ch.toUpperCase()) {
      white += val;
    } else {
      black += val;
    }
    if (lower !== 'p') {
      totalNonPawn += val;
    }
  }

  return { white, black, totalNonPawn };
}

export function detectGamePhase(ply: number, fen: string): GamePhase {
  const { totalNonPawn } = getBoardMaterial(fen);
  if (totalNonPawn <= 24) return 'endgame';
  if (ply <= 20 && totalNonPawn >= 50) return 'opening';
  return 'middlegame';
}

/**
 * Match ECO opening from played SAN moves.
 */
export function detectOpeningFromMoves(moves: ParsedMove[]): { eco: string; name: string; bookDepthPly: number } {
  const sanList = moves.map((m) => m.san);
  let bestMatch = { eco: 'A00', name: 'Apertura Irregular', bookDepthPly: 0 };

  for (const entry of OPENING_BOOK) {
    const bookMoves = entry.moves.split(' ');
    if (bookMoves.length > sanList.length) continue;
    let matches = true;
    for (let i = 0; i < bookMoves.length; i++) {
      if (sanList[i] !== bookMoves[i]) {
        matches = false;
        break;
      }
    }
    if (matches && bookMoves.length >= bestMatch.bookDepthPly) {
      bestMatch = {
        eco: entry.eco,
        name: entry.name,
        bookDepthPly: bookMoves.length,
      };
    }
  }

  return bestMatch;
}

/**
 * Classify a move using Stockfish evaluations before and after the move,
 * plus sacrifice / forced / opening book heuristics.
 */
export function classifyMove(params: {
  move: ParsedMove;
  isBookMove: boolean;
  evalBeforeWhiteCp: number;
  evalAfterWhiteCp: number;
  mateBeforeWhite: number | null;
  mateAfterWhite: number | null;
  bestMoveUci: string;
  secondBestGapCp: number;
}): {
  classification: MoveClassification;
  cpLoss: number;
  winBeforeMover: number;
  winAfterMover: number;
} {
  const {
    move,
    isBookMove,
    evalBeforeWhiteCp,
    evalAfterWhiteCp,
    mateBeforeWhite,
    mateAfterWhite,
    bestMoveUci,
    secondBestGapCp,
  } = params;

  const isWhite = move.color === 'w';
  const winWhiteBefore = cpToWinPercent(evalBeforeWhiteCp);
  const winWhiteAfter = cpToWinPercent(evalAfterWhiteCp);

  const winBeforeMover = isWhite ? winWhiteBefore : 100 - winWhiteBefore;
  const winAfterMover = isWhite ? winWhiteAfter : 100 - winWhiteAfter;

  const evalBeforeMover = isWhite ? evalBeforeWhiteCp : -evalBeforeWhiteCp;
  const evalAfterMover = isWhite ? evalAfterWhiteCp : -evalAfterWhiteCp;
  const cpLoss = Math.max(0, evalBeforeMover - evalAfterMover);
  const winLoss = Math.max(0, winBeforeMover - winAfterMover);

  if (isBookMove) {
    return { classification: 'book', cpLoss, winBeforeMover, winAfterMover };
  }

  // Check if only 1 legal move existed
  try {
    const c = new Chess(move.fenBefore);
    if (c.moves().length === 1) {
      return { classification: 'forced', cpLoss: 0, winBeforeMover, winAfterMover };
    }
  } catch {
    // ignore
  }

  const playedBest = move.uci === bestMoveUci;

  // Missed mate or walked into forced mate
  const hadForcedMate = mateBeforeWhite !== null && (isWhite ? mateBeforeWhite > 0 : mateBeforeWhite < 0);
  const allowedOppMate = mateAfterWhite !== null && (isWhite ? mateAfterWhite < 0 : mateAfterWhite > 0);
  const stillHasMate = mateAfterWhite !== null && (isWhite ? mateAfterWhite > 0 : mateAfterWhite < 0);

  if (allowedOppMate && !hadForcedMate) {
    return { classification: 'blunder', cpLoss: Math.max(cpLoss, 400), winBeforeMover, winAfterMover };
  }
  if (hadForcedMate && !stillHasMate && evalAfterMover < 250) {
    return { classification: 'blunder', cpLoss: Math.max(cpLoss, 350), winBeforeMover, winAfterMover };
  }

  // Check material sacrifice for Brilliant detection
  const matBefore = getBoardMaterial(move.fenBefore);
  const matAfter = getBoardMaterial(move.fenAfter);
  const moverMatDrop = isWhite
    ? matBefore.white - matAfter.white - (matBefore.black - matAfter.black)
    : matBefore.black - matAfter.black - (matBefore.white - matAfter.white);

  if (playedBest || winLoss <= 1.2) {
    // Check if it's a sound sacrifice (leaves piece vulnerable or sacrifices material >= 2 pawns) while staying winning/equal
    if (moverMatDrop >= 2 && evalAfterMover >= -40 && !move.promotion) {
      return { classification: 'brilliant', cpLoss, winBeforeMover, winAfterMover };
    }
    // Great move: the ONLY good move (gap to 2nd best >= 140cp) in a critical position
    if (playedBest && secondBestGapCp >= 140 && winBeforeMover >= 35 && winBeforeMover <= 88) {
      return { classification: 'great', cpLoss, winBeforeMover, winAfterMover };
    }
    if (playedBest || winLoss <= 0.4) {
      return { classification: 'best', cpLoss, winBeforeMover, winAfterMover };
    }
    return { classification: 'excellent', cpLoss, winBeforeMover, winAfterMover };
  }

  if (winLoss <= 4.5) {
    return { classification: 'excellent', cpLoss, winBeforeMover, winAfterMover };
  }
  if (winLoss <= 9.5) {
    return { classification: 'good', cpLoss, winBeforeMover, winAfterMover };
  }
  if (winLoss <= 17.5) {
    return { classification: 'inaccuracy', cpLoss, winBeforeMover, winAfterMover };
  }
  if (winLoss <= 28.5) {
    return { classification: 'mistake', cpLoss, winBeforeMover, winAfterMover };
  }
  return { classification: 'blunder', cpLoss, winBeforeMover, winAfterMover };
}

/**
 * Generate a clear, human-readable tactical explanation in Spanish for a move.
 */
export function buildCoachNote(params: {
  move: ParsedMove;
  classification: MoveClassification;
  bestMoveSan: string;
  cpLoss: number;
  mateBeforeWhite: number | null;
  mateAfterWhite: number | null;
  evalAfterWhiteCp: number;
  openingName?: string;
}): string {
  const { move, classification, bestMoveSan, cpLoss, mateBeforeWhite, mateAfterWhite, evalAfterWhiteCp, openingName } = params;
  const isWhite = move.color === 'w';
  const sideLabel = isWhite ? 'Las blancas' : 'Las negras';

  if (classification === 'book') {
    return openingName
      ? `${move.san} forma parte de la teoría principal (${openingName}).`
      : `${move.san} es una jugada teórica estándar de apertura.`;
  }
  if (classification === 'forced') {
    return `${move.san} es la única jugada legal disponible en esta posición.`;
  }
  if (classification === 'brilliant') {
    return `¡Sacrificio brillante! ${move.san} entrega material de forma precisa manteniendo la iniciativa táctica.`;
  }
  if (classification === 'great') {
    return `¡Jugada única! ${move.san} era el único recurso preciso para sostener o ampliar la ventaja.`;
  }
  if (classification === 'best') {
    if (mateAfterWhite !== null && (isWhite ? mateAfterWhite > 0 : mateAfterWhite < 0)) {
      return `${move.san} es la jugada óptima y conduce a mate forzado en ${Math.abs(mateAfterWhite)} jugadas.`;
    }
    return `${move.san} coincide con la primera recomendación de Stockfish 19.`;
  }
  if (classification === 'excellent') {
    return `${move.san} es una continuación muy sólida, prácticamente equivalente a ${bestMoveSan || 'la mejor línea'}.`;
  }
  if (classification === 'good') {
    return `${move.san} es aceptable, aunque ${bestMoveSan || 'otra jugada'} conservaba algo más de presión.`;
  }

  const oppMate = mateAfterWhite !== null && (isWhite ? mateAfterWhite < 0 : mateAfterWhite > 0);
  const missedMate = mateBeforeWhite !== null && (isWhite ? mateBeforeWhite > 0 : mateBeforeWhite < 0);

  if (classification === 'inaccuracy') {
    return `Imprecisión (${(cpLoss / 100).toFixed(1)} peones). ${sideLabel} cedieron iniciativa; ${bestMoveSan} era más precisa.`;
  }
  if (classification === 'mistake') {
    if (missedMate) {
      return `Error táctico: se escapó una secuencia de mate forzado con ${bestMoveSan}.`;
    }
    return `Error importante: ${move.san} pierde cerca de ${(cpLoss / 100).toFixed(1)} peones de ventaja. La mejor respuesta era ${bestMoveSan}.`;
  }

  // Blunder
  if (oppMate) {
    return `Error grave: ${move.san} permite mate forzado del rival en ${Math.abs(mateAfterWhite!)} jugadas. Era necesario jugar ${bestMoveSan}.`;
  }
  if (missedMate) {
    return `Error grave: se omitió un remate ganador con ${bestMoveSan}, dejando escapar la partida.`;
  }

  const evalText = formatEvalLabel(evalAfterWhiteCp, mateAfterWhite);
  return `Error grave (${move.san}): la evaluación cambia drásticamente a ${evalText}. ${bestMoveSan} mantenía la posición bajo control.`;
}

export const CLASSIFICATION_META: Record<
  MoveClassification,
  {
    label: string;
    short: string;
    color: string;
    bg: string;
    border: string;
    pdfRgb: [number, number, number];
  }
> = {
  brilliant: {
    label: 'Brillante',
    short: '!!',
    color: '#22D3EE',
    bg: 'rgba(34, 211, 238, 0.14)',
    border: 'rgba(34, 211, 238, 0.4)',
    pdfRgb: [6, 182, 212],
  },
  great: {
    label: 'Genial',
    short: '!',
    color: '#60A5FA',
    bg: 'rgba(96, 165, 250, 0.14)',
    border: 'rgba(96, 165, 250, 0.4)',
    pdfRgb: [59, 130, 246],
  },
  best: {
    label: 'Mejor',
    short: '★',
    color: '#10B981',
    bg: 'rgba(16, 185, 129, 0.14)',
    border: 'rgba(16, 185, 129, 0.4)',
    pdfRgb: [16, 185, 129],
  },
  excellent: {
    label: 'Excelente',
    short: '✓',
    color: '#34D399',
    bg: 'rgba(52, 211, 153, 0.12)',
    border: 'rgba(52, 211, 153, 0.35)',
    pdfRgb: [52, 211, 153],
  },
  good: {
    label: 'Buena',
    short: '•',
    color: '#A3E635',
    bg: 'rgba(163, 230, 53, 0.12)',
    border: 'rgba(163, 230, 53, 0.35)',
    pdfRgb: [132, 204, 22],
  },
  book: {
    label: 'Libro',
    short: 'L',
    color: '#D4A373',
    bg: 'rgba(212, 163, 115, 0.14)',
    border: 'rgba(212, 163, 115, 0.38)',
    pdfRgb: [180, 130, 80],
  },
  forced: {
    label: 'Única',
    short: '→',
    color: '#94A3B8',
    bg: 'rgba(148, 163, 184, 0.14)',
    border: 'rgba(148, 163, 184, 0.35)',
    pdfRgb: [148, 163, 184],
  },
  inaccuracy: {
    label: 'Imprecisión',
    short: '?!',
    color: '#FBBF24',
    bg: 'rgba(251, 191, 36, 0.14)',
    border: 'rgba(251, 191, 36, 0.4)',
    pdfRgb: [245, 158, 11],
  },
  mistake: {
    label: 'Error',
    short: '?',
    color: '#FB923C',
    bg: 'rgba(251, 146, 60, 0.15)',
    border: 'rgba(251, 146, 60, 0.42)',
    pdfRgb: [234, 88, 12],
  },
  blunder: {
    label: 'Grave',
    short: '??',
    color: '#F87171',
    bg: 'rgba(248, 113, 113, 0.16)',
    border: 'rgba(248, 113, 113, 0.45)',
    pdfRgb: [220, 38, 38],
  },
};

function createEmptyCounts(): ClassificationCounts {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  };
}

/**
 * Compute full game summary metrics (Accuracy %, ACPL, Estimated Elo, Phase breakdown, Critical Moments).
 */
export function buildGameSummary(
  analyzedMoves: AnalyzedMove[],
  headers: GameHeaders,
  detectedOpening: { eco: string; name: string }
): GameAnalysisSummary {
  const whiteCounts = createEmptyCounts();
  const blackCounts = createEmptyCounts();

  const whiteAccs: number[] = [];
  const blackAccs: number[] = [];
  const whiteLosses: number[] = [];
  const blackLosses: number[] = [];

  const phaseAcc = {
    opening: { w: [] as number[], b: [] as number[], count: 0 },
    middlegame: { w: [] as number[], b: [] as number[], count: 0 },
    endgame: { w: [] as number[], b: [] as number[], count: 0 },
  };

  for (const m of analyzedMoves) {
    const counts = m.color === 'w' ? whiteCounts : blackCounts;
    if (m.classification !== 'forced') {
      counts[m.classification] += 1;
    }

    const acc = m.classification === 'book' || m.classification === 'forced'
      ? 100
      : moveWinLossToAccuracy(m.winPercentBefore, m.winPercentAfter);

    const cappedLoss = Math.min(600, m.cpLoss);

    if (m.color === 'w') {
      whiteAccs.push(acc);
      whiteLosses.push(cappedLoss);
      phaseAcc[m.phase].w.push(acc);
    } else {
      blackAccs.push(acc);
      blackLosses.push(cappedLoss);
      phaseAcc[m.phase].b.push(acc);
    }
    phaseAcc[m.phase].count += 1;
  }

  const avg = (arr: number[], fallback = 0) =>
    arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : fallback;

  const whiteAccuracy = Number(avg(whiteAccs, 100).toFixed(1));
  const blackAccuracy = Number(avg(blackAccs, 100).toFixed(1));
  const whiteAcpl = Math.round(avg(whiteLosses, 0));
  const blackAcpl = Math.round(avg(blackLosses, 0));

  const baseWhiteElo = parseInt(headers.WhiteElo || '1500', 10) || 1500;
  const baseBlackElo = parseInt(headers.BlackElo || '1500', 10) || 1500;
  const avgGameElo = (baseWhiteElo + baseBlackElo) / 2;

  const estimatePerformanceElo = (acc: number, acpl: number) => {
    // Calibrated approximation combining accuracy & ACPL anchored to modern rating curve
    const accComponent = 400 + Math.pow(Math.max(0, acc) / 100, 2.3) * 2450;
    const acplComponent = Math.max(400, 2900 - acpl * 13.5);
    const blended = accComponent * 0.65 + acplComponent * 0.35;
    // Lightly anchor towards realistic range when ratings exist
    const finalElo = headers.WhiteElo || headers.BlackElo
      ? blended * 0.78 + avgGameElo * 0.22
      : blended;
    return Math.round(Math.max(400, Math.min(3150, finalElo)) / 5) * 5;
  };

  // Pick top 4 critical moments (largest win% swing or brilliant moves)
  const criticalMoments = [...analyzedMoves]
    .filter((m) => ['blunder', 'mistake', 'brilliant', 'great'].includes(m.classification))
    .sort((a, b) => {
      const scoreA = a.classification === 'brilliant' ? 25 : Math.abs(a.winPercentBefore - a.winPercentAfter);
      const scoreB = b.classification === 'brilliant' ? 25 : Math.abs(b.winPercentBefore - b.winPercentAfter);
      return scoreB - scoreA;
    })
    .slice(0, 4)
    .sort((a, b) => a.ply - b.ply);

  return {
    whiteAccuracy,
    blackAccuracy,
    whiteAcpl,
    blackAcpl,
    whiteEstElo: estimatePerformanceElo(whiteAccuracy, whiteAcpl),
    blackEstElo: estimatePerformanceElo(blackAccuracy, blackAcpl),
    whiteCounts,
    blackCounts,
    phases: {
      opening: {
        whiteAcc: phaseAcc.opening.w.length ? Number(avg(phaseAcc.opening.w).toFixed(1)) : null,
        blackAcc: phaseAcc.opening.b.length ? Number(avg(phaseAcc.opening.b).toFixed(1)) : null,
        moves: phaseAcc.opening.count,
      },
      middlegame: {
        whiteAcc: phaseAcc.middlegame.w.length ? Number(avg(phaseAcc.middlegame.w).toFixed(1)) : null,
        blackAcc: phaseAcc.middlegame.b.length ? Number(avg(phaseAcc.middlegame.b).toFixed(1)) : null,
        moves: phaseAcc.middlegame.count,
      },
      endgame: {
        whiteAcc: phaseAcc.endgame.w.length ? Number(avg(phaseAcc.endgame.w).toFixed(1)) : null,
        blackAcc: phaseAcc.endgame.b.length ? Number(avg(phaseAcc.endgame.b).toFixed(1)) : null,
        moves: phaseAcc.endgame.count,
      },
    },
    criticalMoments,
    openingName: headers.Opening || detectedOpening.name,
    eco: headers.ECO || detectedOpening.eco,
  };
}

/**
 * Optional Spanish Algebraic Notation (C, A, T, D, R) converter for display.
 */
export function formatSanDisplay(san: string, spanishNotation: boolean): string {
  if (!spanishNotation || !san) return san;
  return san
    .replace(/^N/, 'C')
    .replace(/^B/, 'A')
    .replace(/^R/, 'T')
    .replace(/^Q/, 'D')
    .replace(/^K/, 'R')
    .replace(/=N/, '=C')
    .replace(/=B/, '=A')
    .replace(/=R/, '=T')
    .replace(/=Q/, '=D');
}

/**
 * Convert UCI move sequence to SAN list starting from a given FEN.
 */
export function uciListToSan(fen: string, uciMoves: string[]): string[] {
  const temp = new Chess(fen);
  const result: string[] = [];
  for (const uci of uciMoves) {
    if (!uci || uci.length < 4) break;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci[4] : undefined;
    try {
      const m = temp.move({ from, to, promotion });
      if (!m) break;
      result.push(m.san);
    } catch {
      break;
    }
  }
  return result;
}

// Web Audio API synthesized chess sound effects
let audioCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playChessSound(type: 'move' | 'capture' | 'check' | 'castle' | 'end', enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.connect(gain);
  gain.connect(ctx.destination);

  if (type === 'move') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.06);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.start(now);
    osc.stop(now + 0.07);
  } else if (type === 'capture') {
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.start(now);
    osc.stop(now + 0.09);
  } else if (type === 'castle') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(250, now);
    osc.frequency.setValueAtTime(190, now + 0.05);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.start(now);
    osc.stop(now + 0.12);
  } else if (type === 'check') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.12);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.start(now);
    osc.stop(now + 0.14);
  } else if (type === 'end') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.setValueAtTime(554.37, now + 0.09);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.start(now);
    osc.stop(now + 0.26);
  }
}
