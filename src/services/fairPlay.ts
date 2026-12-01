import { Chess } from 'chess.js';
import type { PieceColor } from '../types/chess';
import { normalizeScoreToWhiteCp } from '../utils/chessHelpers';
import { stockfishEngine } from './stockfishEngine';

export interface FairPlayTelemetry {
  tabSwitches: number;
  moveDurationsMs: number[];
}

export interface FairPlayEvaluation {
  checkedMoves: number;
  accuracy: number;
  acpl: number;
  topMoveRate: number;
  tabSwitches: number;
  roboticTiming: boolean;
  suspicious: boolean;
  summary: string;
}

export interface FischerAppealVerdict {
  passed: boolean;
  accuracy: number;
  acpl: number;
  tabSwitches: number;
  verdictTitle: string;
  amenadielVerdict: string;
}

function calcStdDev(values: number[]): number {
  if (values.length < 3) return 9999;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

/**
 * Evaluates a finished PvP match (sampled moves after opening) for Fair Play signals.
 */
export async function evaluatePvpFairPlay(params: {
  pgn: string;
  playerColor: PieceColor;
  telemetry: FairPlayTelemetry;
}): Promise<FairPlayEvaluation> {
  const { pgn, playerColor, telemetry } = params;
  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch {
    return {
      checkedMoves: 0,
      accuracy: 70,
      acpl: 45,
      topMoveRate: 0.4,
      tabSwitches: telemetry.tabSwitches,
      roboticTiming: false,
      suspicious: false,
      summary: 'Partida demasiado corta para análisis Fair Play.',
    };
  }

  const verboseMoves = chess.history({ verbose: true });
  const playerMoves = verboseMoves.filter((m) => m.color === playerColor).slice(4); // skip basic opening book

  if (playerMoves.length < 10) {
    return {
      checkedMoves: playerMoves.length,
      accuracy: 75,
      acpl: 40,
      topMoveRate: 0.45,
      tabSwitches: telemetry.tabSwitches,
      roboticTiming: false,
      suspicious: false,
      summary: 'Menos de 10 jugadas fuera de apertura; sin señal de anomalía.',
    };
  }

  // Sample up to 14 evenly distributed moves so post-game evaluation stays fast (<2.5s)
  const sampleStep = Math.max(1, Math.floor(playerMoves.length / 14));
  const sampled = playerMoves.filter((_, idx) => idx % sampleStep === 0).slice(0, 14);

  let topMatches = 0;
  let totalCpLoss = 0;

  for (const m of sampled) {
    const beforeEval = await stockfishEngine.evaluatePosition(m.before, 9, 1);
    const afterEval = await stockfishEngine.evaluatePosition(m.after, 9, 1);
    const uci = `${m.from}${m.to}${m.promotion || ''}`;
    if (beforeEval.bestMoveUci === uci) {
      topMatches++;
    }
    const cpBefore = normalizeScoreToWhiteCp(beforeEval.evalWhiteCp, beforeEval.mateWhite, m.color);
    const cpAfter = normalizeScoreToWhiteCp(afterEval.evalWhiteCp, afterEval.mateWhite, m.color);
    const diff = m.color === 'w' ? cpBefore - cpAfter : cpAfter - cpBefore;
    totalCpLoss += Math.max(0, Math.min(500, diff));
  }

  const checkedMoves = sampled.length;
  const topMoveRate = topMatches / checkedMoves;
  const acpl = Math.round(totalCpLoss / checkedMoves);
  const accuracy = Math.max(10, Math.min(100, Math.round(103 * Math.exp(-0.0085 * acpl))));

  const stdDev = calcStdDev(telemetry.moveDurationsMs.slice(4));
  const avgDuration =
    telemetry.moveDurationsMs.length > 0
      ? telemetry.moveDurationsMs.reduce((a, b) => a + b, 0) / telemetry.moveDurationsMs.length
      : 4000;
  // Extremely consistent non-instant pace (e.g. 2.5s-5s with <550ms variance) is a strong bot-copying tell
  const roboticTiming =
    telemetry.moveDurationsMs.length >= 12 && avgDuration > 1800 && stdDev < 550;

  const suspicious =
    (accuracy >= 96 && acpl <= 10 && topMoveRate >= 0.85) ||
    (accuracy >= 93 && topMoveRate >= 0.8 && (telemetry.tabSwitches >= 3 || roboticTiming)) ||
    (telemetry.tabSwitches >= 5 && accuracy >= 88);

  return {
    checkedMoves,
    accuracy,
    acpl,
    topMoveRate,
    tabSwitches: telemetry.tabSwitches,
    roboticTiming,
    suspicious,
    summary: suspicious
      ? `Precisión ${accuracy}% (${acpl} ACPL, ${Math.round(topMoveRate * 100)}% top-1, ${telemetry.tabSwitches} cambios de ventana).`
      : `Juego humano consistente (${accuracy}% precisión, ${acpl} ACPL).`,
  };
}

/**
 * Evaluates an appeal match played vs Bobby Fischer to decide whether a suspended player
 * is genuinely strong/clean or cheated again.
 */
export async function evaluateFischerAppeal(params: {
  pgn: string;
  playerColor: PieceColor;
  outcome: 'win' | 'draw' | 'loss';
  skillLevel: string;
  telemetry: FairPlayTelemetry;
}): Promise<FischerAppealVerdict> {
  const { pgn, playerColor, outcome, skillLevel, telemetry } = params;
  const analysis = await evaluatePvpFairPlay({ pgn, playerColor, telemetry });

  // Disqualify immediately if player left the app/tab multiple times during their appeal
  if (telemetry.tabSwitches >= 2) {
    return {
      passed: false,
      accuracy: analysis.accuracy,
      acpl: analysis.acpl,
      tabSwitches: telemetry.tabSwitches,
      verdictTitle: 'Apelación denegada por cambio de ventana',
      amenadielVerdict:
        `Amenadiel detectó ${telemetry.tabSwitches} salidas de la pantalla durante la partida contra Fischer. La apelación exige permanecer dentro del tablero sin ayudas externas.`,
    };
  }

  // Disqualify if the appeal itself showed robotic engine-copying patterns
  if (analysis.roboticTiming || (analysis.accuracy >= 98 && analysis.acpl <= 6 && analysis.checkedMoves >= 12)) {
    return {
      passed: false,
      accuracy: analysis.accuracy,
      acpl: analysis.acpl,
      tabSwitches: telemetry.tabSwitches,
      verdictTitle: 'Patrón artificial detectado por Amenadiel',
      amenadielVerdict:
        `Aunque jugaste con ${analysis.accuracy}% de precisión, el ritmo mecánico de tus jugadas coincide con asistencia externa. Tu caso queda para revisión manual del administrador.`,
    };
  }

  // Fair standard:
  // - Winning or drawing vs Fischer cleanly ALWAYS passes!
  // - Even against 2785 Fischer, an amateur who plays >=18 clean moves with strong fighting chess (>=72% accuracy) proves human skill without cheating!
  const strongHumanPerformance =
    outcome === 'win' ||
    outcome === 'draw' ||
    (analysis.checkedMoves >= 10 &&
      analysis.accuracy >= (skillLevel === 'principiante' ? 66 : 74) &&
      telemetry.tabSwitches === 0);

  if (strongHumanPerformance) {
    return {
      passed: true,
      accuracy: analysis.accuracy,
      acpl: analysis.acpl,
      tabSwitches: telemetry.tabSwitches,
      verdictTitle: 'Cuenta restaurada · Juego limpio verificado',
      amenadielVerdict:
        outcome === 'win'
          ? `¡Increíble victoria frente a Bobby Fischer con ${analysis.accuracy}% de precisión limpia! Amenadiel confirma tu talento real y restaura tu acceso completo.`
          : outcome === 'draw'
            ? `¡Excelentes tablas ante Bobby Fischer (${analysis.accuracy}% precisión) sin salir del tablero! Amenadiel verifica que eres un jugador legítimo y restaura tu cuenta.`
            : `Demostraste un ajedrez combativo y humano (${analysis.accuracy}% precisión, 0 salidas de pantalla) frente a Fischer. Amenadiel levanta la suspensión de tu cuenta.`,
    };
  }

  return {
    passed: false,
    accuracy: analysis.accuracy,
    acpl: analysis.acpl,
    tabSwitches: telemetry.tabSwitches,
    verdictTitle: 'Prueba insuficiente para restaurar aún',
    amenadielVerdict:
      `Lograste ${analysis.accuracy}% de precisión (${analysis.acpl} ACPL). Necesitas aguantar al menos una batalla sólida (>74% precisión) o lograr tablas/victoria ante Fischer para demostrar tu nivel real.`,
  };
}
