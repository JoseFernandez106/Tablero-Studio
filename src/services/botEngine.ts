import { Chess, type Square } from 'chess.js';
import type { EngineLine, PieceColor } from '../types/chess';
import { normalizeScoreToWhiteCp } from '../utils/chessHelpers';
import { stockfishEngine } from './stockfishEngine';

export type BotId = 'fischer' | 'stockfish_max';

export interface BotMoveResult {
  uci: string;
  san: string;
  from: string;
  to: string;
  promotion?: string;
  commentary: string;
  depth: number;
  nps?: number;
  evalWhiteCp: number;
  mateWhite: number | null;
}

interface FischerBookLine {
  prefix: string;
  choices: Array<{ san: string; note: string }>;
}

// Authentic Bobby Fischer 1972 Peak Repertoire (White: 1.e4, Ruy Lopez, Sozin; Black: Najdorf, KID, Grunfeld)
const FISCHER_OPENING_BOOK: FischerBookLine[] = [
  // White Move 1: "Best by test"
  {
    prefix: '',
    choices: [{ san: 'e4', note: '«1. e4 — la mejor por experiencia». Control directo del centro y apertura de líneas para dama y alfil.' }],
  },
  // Black vs 1. e4 -> Sicilian Najdorf!
  {
    prefix: 'e4',
    choices: [{ san: 'c5', note: 'Defensa Siciliana: mi arma favorita contra 1. e4 para luchar por la iniciativa desde la primera jugada.' }],
  },
  // Black vs 1. d4 -> King's Indian / Grunfeld
  {
    prefix: 'd4',
    choices: [{ san: 'Nf6', note: 'Respuesta flexible india: controlo e4 y preparo estructuras dinámicas de India de Rey o Grünfeld.' }],
  },
  {
    prefix: 'd4 Nf6 c4',
    choices: [{ san: 'g6', note: 'Fianchetto de rey: el alfil en g7 será el motor de todo el contrajuego negro.' }],
  },
  {
    prefix: 'd4 Nf6 c4 g6 Nc3',
    choices: [
      { san: 'Bg7', note: 'Desarrollo del alfil a la gran diagonal, fiel a mi repertorio de la India de Rey.' },
      { san: 'd5', note: 'Defensa Grünfeld: golpe inmediato en el centro para activar todas las piezas.' },
    ],
  },
  {
    prefix: 'd4 Nf6 c4 g6 Nc3 Bg7 e4',
    choices: [{ san: 'd6', note: 'India de Rey clásica: contengo e5 y preparo la ruptura ...e5 o ...c5.' }],
  },
  // White vs 1...e5 -> Ruy Lopez
  {
    prefix: 'e4 e5',
    choices: [{ san: 'Nf3', note: 'Desarrollo clásico atacando e5 y preparando la Apertura Española.' }],
  },
  {
    prefix: 'e4 e5 Nf3 Nc6',
    choices: [{ san: 'Bb5', note: 'Apertura Española (Ruy López): presión duradera sobre el flanco de dama y el centro.' }],
  },
  {
    prefix: 'e4 e5 Nf3 Nc6 Bb5 a6',
    choices: [
      { san: 'Ba4', note: 'Mantengo la tensión sobre el caballo de c6 y la diagonal a4-e8.' },
      { san: 'Bxc6', note: 'Variante del Cambio de Fischer: deterioro la estructura negra buscando un final ganador.' },
    ],
  },
  {
    prefix: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6',
    choices: [{ san: 'O-O', note: 'Enroque rápido: aseguro mi rey antes de iniciar la batalla central.' }],
  },
  // White vs Sicilian -> Open Sicilian + Sozin Attack (Bc4)
  {
    prefix: 'e4 c5',
    choices: [{ san: 'Nf3', note: 'Siciliana Abierta: busco juego dinámico de piezas y ataque directo al rey.' }],
  },
  {
    prefix: 'e4 c5 Nf3 d6',
    choices: [{ san: 'd4', note: 'Ruptura central inmediata para abrir columnas y diagonales.' }],
  },
  {
    prefix: 'e4 c5 Nf3 Nc6',
    choices: [{ san: 'd4', note: 'Abro el centro para aprovechar mi ventaja de desarrollo.' }],
  },
  {
    prefix: 'e4 c5 Nf3 d6 d4 cxd4',
    choices: [{ san: 'Nxd4', note: 'Centralizo el caballo en d4 con total dominio espacial.' }],
  },
  {
    prefix: 'e4 c5 Nf3 Nc6 d4 cxd4',
    choices: [{ san: 'Nxd4', note: 'Caballo centralizado; las blancas obtienen juego libre para todas sus piezas.' }],
  },
  {
    prefix: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6',
    choices: [{ san: 'Nc3', note: 'Defiendo e4 desarrollando naturalmente.' }],
  },
  {
    prefix: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6',
    choices: [{ san: 'Bc4', note: 'Ataque Fischer-Sozin: coloco el alfil en la diagonal más agresiva apuntando a f7.' }],
  },
  {
    prefix: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6',
    choices: [
      { san: 'Bc4', note: 'Variante Fischer-Sozin contra la Najdorf: presión directa sobre e6 y f7.' },
      { san: 'Bg5', note: 'Línea principal crítica contra la Najdorf, clavando el caballo y preparando f4.' },
    ],
  },
  // Black in Najdorf
  {
    prefix: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3',
    choices: [{ san: 'a6', note: 'Defensa Siciliana Najdorf: controlo b5 y preparo la expansión en el flanco de dama con ...e5.' }],
  },
  {
    prefix: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5',
    choices: [{ san: 'e6', note: 'Contengo el sacrificio en e6 y mantengo flexibilidad para ...Qb6 o ...Be7.' }],
  },
  {
    prefix: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bc4',
    choices: [{ san: 'e6', note: 'Bloqueo la diagonal del alfil blanco y preparo ...b5 con iniciativa.' }],
  },
  {
    prefix: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3',
    choices: [{ san: 'e5', note: 'Ruptura clásica de Najdorf: gano espacio central y expulso el caballo de d4.' }],
  },
];

function getFischerBookMove(sanHistory: string[]): { san: string; note: string } | null {
  const key = sanHistory.join(' ');
  const found = FISCHER_OPENING_BOOK.find((line) => line.prefix === key);
  if (!found || found.choices.length === 0) return null;
  // Pick primary choice (or slight variety when multiple iconic lines exist)
  const idx = found.choices.length > 1 && Math.random() < 0.25 ? 1 : 0;
  return found.choices[idx];
}

function scoreMoveLikeFischer(
  fenBefore: string,
  line: EngineLine,
  botColor: PieceColor
): number {
  const uci = line.pvUci[0];
  if (!uci || uci.length < 4) return -9999;

  const turn = botColor;
  const topCp = normalizeScoreToWhiteCp(line.scoreCp, line.mate, turn);
  let score = turn === 'w' ? topCp : -topCp;

  try {
    const chess = new Chess(fenBefore);
    const move = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined,
    });
    if (!move) return score;

    // 1. Fischer loved keeping the Bishop Pair and active Bishops
    const board = chess.board();
    let myBishops = 0;
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const p = board[r][f];
        if (p && p.color === botColor && p.type === 'b') myBishops++;
      }
    }
    if (myBishops >= 2) score += 8;

    // 2. Bonus for castling early & king safety
    if (move.isKingsideCastle()) score += 10;

    // 3. Bonus for central control & attacking bishop diagonals
    if (['e4', 'd4', 'e5', 'd5', 'c4', 'f4', 'c5'].includes(move.to)) {
      score += 6;
    }
    if (move.piece === 'b' && ['c4', 'b5', 'g5', 'f4', 'g7', 'b3'].includes(move.to)) {
      score += 7;
    }

    // 4. Initiative: checks & aggressive central/kingside activity
    if (chess.isCheck()) score += 8;
    if (move.captured) score += 4;

    // 5. Fischer's open-file Rook placement
    if (move.piece === 'r') {
      const fileChar = move.to[0];
      let hasOwnPawnOnFile = false;
      for (let r = 1; r <= 8; r++) {
        const p = chess.get(`${fileChar}${r}` as Square);
        if (p && p.color === botColor && p.type === 'p') {
          hasOwnPawnOnFile = true;
          break;
        }
      }
      if (!hasOwnPawnOnFile) score += 7;
    }
  } catch {
    // ignore
  }

  return score;
}

export async function computeBotMove(params: {
  botId: BotId;
  fen: string;
  sanHistory: string[];
  signal?: AbortSignal;
}): Promise<BotMoveResult> {
  const { botId, fen, sanHistory, signal } = params;
  const chess = new Chess(fen);
  const botColor = chess.turn();

  // 1. Check Bobby Fischer Authentic Peak Opening Book first
  if (botId === 'fischer') {
    const bookChoice = getFischerBookMove(sanHistory);
    if (bookChoice) {
      const legal = chess.moves({ verbose: true }).find((m) => m.san === bookChoice.san);
      if (legal) {
        // Quick eval so eval bar stays accurate
        const evalRes = await stockfishEngine.evaluatePosition(legal.after, 10, 1, undefined, signal);
        return {
          uci: `${legal.from}${legal.to}${legal.promotion || ''}`,
          san: legal.san,
          from: legal.from,
          to: legal.to,
          promotion: legal.promotion,
          commentary: bookChoice.note,
          depth: 10,
          evalWhiteCp: evalRes.evalWhiteCp,
          mateWhite: evalRes.mateWhite,
        };
      }
    }
  }

  // 2. Stockfish 19 WASM Evaluation
  const searchDepth = botId === 'stockfish_max' ? 17 : 14;
  const multiPv = botId === 'fischer' ? 5 : 1;

  const evalRes = await stockfishEngine.evaluatePosition(
    fen,
    searchDepth,
    multiPv,
    undefined,
    signal
  );

  let chosenUci = evalRes.bestMoveUci || evalRes.lines[0]?.pvUci[0] || '';
  let chosenLine = evalRes.lines[0];

  // Fischer Digital: choose the most active/aggressive candidate within 18 cp of peak Stockfish accuracy
  if (botId === 'fischer' && evalRes.lines.length > 1) {
    const bestLine = evalRes.lines[0];
    const bestScore = normalizeScoreToWhiteCp(bestLine.scoreCp, bestLine.mate, botColor);
    const bestMoverScore = botColor === 'w' ? bestScore : -bestScore;

    const candidates = evalRes.lines.filter((line) => {
      if (!line.pvUci[0]) return false;
      const s = normalizeScoreToWhiteCp(line.scoreCp, line.mate, botColor);
      const moverS = botColor === 'w' ? s : -s;
      return bestMoverScore - moverS <= 18;
    });

    if (candidates.length > 0) {
      let bestFischerScore = -Infinity;
      for (const cand of candidates) {
        const fs = scoreMoveLikeFischer(fen, cand, botColor);
        if (fs > bestFischerScore) {
          bestFischerScore = fs;
          chosenLine = cand;
          chosenUci = cand.pvUci[0];
        }
      }
    }
  }

  if (!chosenUci || chosenUci.length < 4) {
    const fallback = chess.moves({ verbose: true })[0];
    if (!fallback) throw new Error('No hay jugadas legales disponibles.');
    chosenUci = `${fallback.from}${fallback.to}${fallback.promotion || ''}`;
  }

  const from = chosenUci.slice(0, 2);
  const to = chosenUci.slice(2, 4);
  const promotion = chosenUci.length > 4 ? chosenUci[4] : undefined;

  const played = chess.move({ from, to, promotion });
  if (!played) throw new Error('Error ejecutando la jugada del bot.');

  // Evaluate resulting position for EvalBar accuracy
  const afterCp = chosenLine
    ? normalizeScoreToWhiteCp(chosenLine.scoreCp, chosenLine.mate, botColor)
    : evalRes.evalWhiteCp;
  const afterMate =
    chosenLine && chosenLine.mate !== null
      ? botColor === 'w'
        ? chosenLine.mate
        : -chosenLine.mate
      : evalRes.mateWhite;

  // Build authentic in-character tactical commentary
  let commentary = '';
  if (botId === 'fischer') {
    if (chess.isCheckmate()) {
      commentary = 'Jaque mate. La coordinación de piezas y la iniciativa no dejaron escapatoria.';
    } else if (chess.isCheck()) {
      commentary = `${played.san}: golpe táctico con jaque para mantener la iniciativa y restringir al rey rival.`;
    } else if (played.isKingsideCastle() || played.isQueensideCastle()) {
      commentary = `${played.san}: rey a salvo y torre lista para entrar en las columnas centrales.`;
    } else if (played.captured) {
      commentary = `${played.san}: simplificación precisa o ganancia material calculada con exactitud.`;
    } else if (played.piece === 'b') {
      commentary = `${played.san}: ubico el alfil en una diagonal activa presionando puntos débiles de tu estructura.`;
    } else if (played.piece === 'r') {
      commentary = `${played.san}: tomo control de la columna clave para infiltrarme en campo enemigo.`;
    } else {
      commentary = `${played.san}: mejora armónica de piezas manteniendo máxima presión posicional (precisión ~2785 Elo).`;
    }
  } else {
    if (chess.isCheckmate()) {
      commentary = 'Jaque mate forzado calculado por Stockfish 19.';
    } else if (afterMate !== null) {
      commentary = `${played.san}: secuencia forzada hacia mate en ${Math.abs(afterMate)} jugadas.`;
    } else {
      commentary = `${played.san}: jugada #1 óptima de Stockfish 19 (Prof. ${chosenLine?.depth || searchDepth}).`;
    }
  }

  return {
    uci: chosenUci,
    san: played.san,
    from: played.from,
    to: played.to,
    promotion: played.promotion,
    commentary,
    depth: chosenLine?.depth || searchDepth,
    nps: chosenLine?.nps,
    evalWhiteCp: afterCp,
    mateWhite: afterMate,
  };
}
