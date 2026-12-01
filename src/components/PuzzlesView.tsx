import React, { useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  CheckCircle2,
  ChevronRight,
  Eye,
  Flame,
  Lightbulb,
  Puzzle,
  RotateCcw,
  Trophy,
  XCircle,
} from 'lucide-react';
import { BOT_PROFILES } from '../services/botEngine';
import {
  loadLocalProgress,
  updatePuzzleProgress,
  type PuzzleProgress,
} from '../services/localProgress';
import type { BoardTheme, PieceStyle } from '../types/chess';
import { formatSanDisplay, playChessSound, triggerHaptic } from '../utils/chessHelpers';
import { ChessBoard, type BoardArrow } from './ChessBoard';

type PuzzleCategory = 'Todas' | 'Táctica' | 'Mate' | 'Finales';

interface ChessPuzzle {
  id: string;
  title: string;
  category: Exclude<PuzzleCategory, 'Todas'>;
  rating: number;
  fen: string;
  /** Alternating player / forced-reply UCI sequence starting with player's move */
  solutionUci: string[];
  hintIdea: string;
  explanation: string;
}

const PUZZLES: ChessPuzzle[] = [
  {
    id: 'puz-backrank-1',
    title: 'Mate en el Pasillo',
    category: 'Mate',
    rating: 1050,
    fen: '6k1/5ppp/8/8/8/1q6/5PPP/3R2K1 w - - 0 1',
    solutionUci: ['d1d8'],
    hintIdea: 'La última fila de las negras no tiene escapatoria. Aprovecha que sus peones bloquean al rey.',
    explanation: '¡Td8#! Al estar encerrado tras sus propios peones de f7, g7 y h7, el rey negro no puede huir de la columna d.',
  },
  {
    id: 'puz-deflect-mate2',
    title: 'Sacrificio de Desviación (Mate en 2)',
    category: 'Mate',
    rating: 1280,
    fen: '3r2k1/5ppp/5q2/8/8/3Q4/6PP/3R2K1 w - - 0 1',
    solutionUci: ['d3d8', 'f6d8', 'd1d8'],
    hintIdea: 'La dama negra de f6 sobrecarga la defensa de d8. ¿Qué ocurre si sacrificas tu dama primero?',
    explanation: '¡Dxd8+! obliga a Dxd8, y entonces Txd8# remata en la octava fila gracias a la clavada previa.',
  },
  {
    id: 'puz-knight-fork-royal',
    title: 'Horquilla Real de Caballo',
    category: 'Táctica',
    rating: 1180,
    fen: '3k4/pp4pp/7q/4N3/8/8/PP4PP/6K1 w - - 0 1',
    solutionUci: ['e5f7'],
    hintIdea: 'Busca una casilla donde tu caballo ataque al rey y a la dama negra al mismo tiempo.',
    explanation: '¡Cf7+! da jaque al rey en d8 y captura la dama de h6 a la siguiente jugada sin compensación.',
  },
  {
    id: 'puz-smothered-1',
    title: 'Mate de la Coz (Legado de Philidor)',
    category: 'Mate',
    rating: 1540,
    fen: '5rk1/5Npp/8/8/8/1Q6/6PP/6K1 w - - 0 1',
    solutionUci: ['f7h6', 'g8h8', 'b3g8', 'f8g8', 'h6f7'],
    hintIdea: 'Empieza con un jaque doble para forzar al rey al rincón, y luego sacrifica la dama para encerrarlo.',
    explanation: '¡Ch6+! (jaque doble) Rh8, ¡Dg8+! Txg8, ¡Cf7#! El famoso Mate de la Coz ejecutado a la perfección.',
  },
  {
    id: 'puz-pin-win',
    title: 'Ataque sobre la Pieza Clavada',
    category: 'Táctica',
    rating: 1220,
    fen: '4k3/8/4r3/8/8/8/4Q3/4R1K1 w - - 0 1',
    solutionUci: ['e2e6'],
    hintIdea: 'La torre negra de e6 está clavada frente a su rey. Simplemente tómala con tu pieza de menor riesgo.',
    explanation: '¡Dxe6+! gana la torre limpiamente porque el caballo o alfil que intente bloquear ya no existe, y si el rey huye queda sin torre.',
  },
  {
    id: 'puz-greek-gift',
    title: 'El Regalo Griego (Axh7+)',
    category: 'Táctica',
    rating: 1460,
    fen: 'r1bq1rk1/pppn1ppp/4pn2/3p4/1b1P4/2NBPN2/PPPB1PPP/R2Q1RK1 w - - 0 8',
    solutionUci: ['d3h7'],
    hintIdea: 'Cuando el caballo defensor falta o puede ser apartado y h7 solo lo defiende el rey, el alfil de d3 apunta directo.',
    explanation: '¡Axh7+! (Sacrificio Griego). Si Nxh7 o Kxh7 sigue Cg5+ y Dh5 con ataque ganador al enroque.',
  },
  {
    id: 'puz-queen-sac-mate2',
    title: 'Desviación en la Séptima Fila',
    category: 'Mate',
    rating: 1380,
    fen: '6k1/5ppp/4p3/8/8/2Q5/5PPP/4R1K1 w - - 0 1',
    solutionUci: ['c3c8'],
    hintIdea: 'La octava fila negra está completamente sin defensores. Entra con la pieza más poderosa.',
    explanation: '¡Dc8#! Jaque mate instantáneo en la última fila. Controlar los puntos de invasión decide partidas en segundos.',
  },
  {
    id: 'puz-arabian-mate',
    title: 'Mate Árabe (Torre + Caballo)',
    category: 'Mate',
    rating: 1310,
    fen: '7k/8/5N2/8/8/8/6R1/6K1 w - - 0 1',
    solutionUci: ['g2g8'],
    hintIdea: 'Tu caballo en f6 corta las casillas g8 y h7 del rey rival… y además defiende g8.',
    explanation: '¡Tg8#! Es el Mate Árabe puro: el caballo protege a la torre y bloquea la fuga por h7.',
  },
  {
    id: 'puz-skewer-endgame',
    title: 'Enfilada de Torre en el Final',
    category: 'Finales',
    rating: 1290,
    fen: '8/8/8/3k4/8/8/R2r4/3K4 w - - 0 1',
    solutionUci: ['a2d2'],
    hintIdea: 'La torre negra quedó mal coordinada respecto al rey. ¿Qué captura directa resuelve el final?',
    explanation: '¡Txd2+! captura la torre dando jaque al mismo tiempo y gana el final de inmediato.',
  },
  {
    id: 'puz-opposition-key',
    title: 'Oposición Clásica de Reyes',
    category: 'Finales',
    rating: 1360,
    fen: '8/8/4k3/8/4P3/4K3/8/8 w - - 0 1',
    solutionUci: ['e3d4'],
    hintIdea: 'En finales de peón y rey, nunca empujes el peón antes de tiempo. Avanza tu rey delante o al costado para ganar espacio.',
    explanation: '¡Rd4! (o Rf4) mantiene el control de las casillas clave e5/c5 y evita que el rey negro tome la oposición directa.',
  },
  {
    id: 'puz-promotion-tactic',
    title: 'Coronación con Jaque Intermedio',
    category: 'Finales',
    rating: 1410,
    fen: '8/3P2k1/8/8/8/8/3K4/8 w - - 0 1',
    solutionUci: ['d7d8q'],
    hintIdea: 'Tu peón pasado está a un paso de transformar la partida.',
    explanation: '¡d8=D! Promociona a dama con ventaja decisiva para ejecutar el mate elemental de dama contra rey.',
  },
  {
    id: 'puz-bishop-mate2',
    title: 'Batería Dama + Alfil (Boden)',
    category: 'Mate',
    rating: 1490,
    fen: '2kr4/pppr4/8/8/3B4/1Q6/PP3PPP/6K1 w - - 0 1',
    solutionUci: ['d4a7'],
    hintIdea: 'Busca la línea que rompe la defensa de a7/b8 o abre la diagonal hacia c8.',
    explanation: '¡Axa7! amenaza mate imparable en b8 o Qa8/Qb7 explotando la falta de aire del enroque largo.',
  },
];

// Filter only verified legal puzzles at runtime just in case
function buildVerifiedPuzzles(): ChessPuzzle[] {
  return PUZZLES.filter((p) => {
    try {
      const c = new Chess(p.fen);
      for (const uci of p.solutionUci) {
        const move = c.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length > 4 ? uci[4] : undefined,
        });
        if (!move) return false;
      }
      return true;
    } catch {
      return false;
    }
  });
}

interface PuzzlesViewProps {
  boardTheme: BoardTheme;
  pieceStyle: PieceStyle;
  spanishNotation: boolean;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
}

export const PuzzlesView: React.FC<PuzzlesViewProps> = ({
  boardTheme,
  pieceStyle,
  spanishNotation,
  soundEnabled,
  hapticsEnabled,
}) => {
  const verifiedPuzzles = useMemo(() => buildVerifiedPuzzles(), []);
  const [category, setCategory] = useState<PuzzleCategory>('Todas');
  const [puzzleIdx, setPuzzleIdx] = useState<number>(0);
  const [progress, setProgress] = useState<PuzzleProgress>(() => loadLocalProgress().puzzles);

  const filtered = useMemo(
    () =>
      category === 'Todas'
        ? verifiedPuzzles
        : verifiedPuzzles.filter((p) => p.category === category),
    [verifiedPuzzles, category]
  );

  const activePuzzle = filtered[puzzleIdx % filtered.length] || verifiedPuzzles[0];

  const [fen, setFen] = useState<string>(activePuzzle.fen);
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [status, setStatus] = useState<'playing' | 'solved' | 'wrong'>('playing');
  const [hintTier, setHintTier] = useState<0 | 1 | 2>(0);
  const [hadError, setHadError] = useState<boolean>(false);

  const loadPuzzle = (p: ChessPuzzle) => {
    setFen(p.fen);
    setStepIdx(0);
    setLastMove(null);
    setStatus('playing');
    setHintTier(0);
    setHadError(false);
  };

  const handleSelectCategory = (cat: PuzzleCategory) => {
    setCategory(cat);
    const list =
      cat === 'Todas' ? verifiedPuzzles : verifiedPuzzles.filter((p) => p.category === cat);
    setPuzzleIdx(0);
    if (list[0]) loadPuzzle(list[0]);
  };

  const handleNextPuzzle = () => {
    const nextIdx = (puzzleIdx + 1) % filtered.length;
    setPuzzleIdx(nextIdx);
    loadPuzzle(filtered[nextIdx]);
  };

  const turnColor = useMemo(() => new Chess(activePuzzle.fen).turn(), [activePuzzle.fen]);

  const hintArrows = useMemo<BoardArrow[]>(() => {
    if (hintTier < 2 || status !== 'playing') return [];
    const expectedUci = activePuzzle.solutionUci[stepIdx];
    if (!expectedUci || expectedUci.length < 4) return [];
    return [
      {
        from: expectedUci.slice(0, 2),
        to: expectedUci.slice(2, 4),
        color: 'emerald',
      },
    ];
  }, [hintTier, status, activePuzzle, stepIdx]);

  const handleMove = (from: string, to: string, promotion?: string): boolean => {
    if (status === 'solved') return false;
    const expectedUci = activePuzzle.solutionUci[stepIdx];
    if (!expectedUci) return false;

    const chess = new Chess(fen);
    try {
      const moved = chess.move({ from, to, promotion: promotion || 'q' });
      if (!moved) return false;
      const playedUci = `${from}${to}${moved.promotion || ''}`;

      if (playedUci !== expectedUci) {
        playChessSound('illegal', soundEnabled);
        triggerHaptic('error', hapticsEnabled);
        setHadError(true);
        setStatus('wrong');
        return false;
      }

      if (moved.san.includes('#')) playChessSound('end', soundEnabled);
      else if (moved.san.includes('+')) playChessSound('check', soundEnabled);
      else if (moved.captured) playChessSound('capture', soundEnabled);
      else playChessSound('move', soundEnabled);
      triggerHaptic(moved.captured ? 'capture' : 'move', hapticsEnabled);

      setLastMove({ from, to });
      const nextStep = stepIdx + 1;

      if (nextStep >= activePuzzle.solutionUci.length) {
        setFen(chess.fen());
        setStepIdx(nextStep);
        setStatus('solved');
        const updated = updatePuzzleProgress({
          puzzleId: activePuzzle.id,
          solvedCleanly: !hadError && hintTier < 2,
        });
        setProgress(updated);
        return true;
      }

      // Play bot's forced reply after a crisp beat
      setFen(chess.fen());
      setStepIdx(nextStep);
      const replyUci = activePuzzle.solutionUci[nextStep];
      window.setTimeout(() => {
        const replyChess = new Chess(chess.fen());
        const rMove = replyChess.move({
          from: replyUci.slice(0, 2),
          to: replyUci.slice(2, 4),
          promotion: replyUci.length > 4 ? replyUci[4] : undefined,
        });
        if (rMove) {
          playChessSound(rMove.captured ? 'capture' : 'move', soundEnabled);
          setFen(replyChess.fen());
          setLastMove({ from: rMove.from, to: rMove.to });
          setStepIdx(nextStep + 1);
          setStatus('playing');
        }
      }, 360);

      return true;
    } catch {
      return false;
    }
  };

  const expectedSan = useMemo(() => {
    const expectedUci = activePuzzle.solutionUci[stepIdx];
    if (!expectedUci) return '';
    try {
      const c = new Chess(fen);
      const m = c.move({
        from: expectedUci.slice(0, 2),
        to: expectedUci.slice(2, 4),
        promotion: expectedUci.length > 4 ? expectedUci[4] : undefined,
      });
      return m ? formatSanDisplay(m.san, spanishNotation) : '';
    } catch {
      return '';
    }
  }, [activePuzzle.solutionUci, stepIdx, fen, spanishNotation]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* LEFT: BOARD */}
      <div className="lg:col-span-7 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#211F1C] border border-white/[0.08]">
          <div className="flex items-center gap-2 min-w-0">
            <Puzzle className="w-4 h-4 text-[#95C662] shrink-0" />
            <span className="font-display font-bold text-sm text-[#F3F1EC] truncate">
              {activePuzzle.title}
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-[#B4B0A8] shrink-0">
            <span>{activePuzzle.category}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#D9A441] font-semibold">Elo {activePuzzle.rating}</span>
          </div>
        </div>

        <div className="max-w-[580px] w-full mx-auto">
          <ChessBoard
            fen={fen}
            flipped={turnColor === 'b'}
            theme={boardTheme}
            pieceStyle={pieceStyle}
            lastMove={lastMove}
            arrows={hintArrows}
            interactive={status !== 'solved'}
            onMove={handleMove}
          />
        </div>
      </div>

      {/* RIGHT: PROGRESS + AMENADIEL COACHING + CONTROLS */}
      <div className="lg:col-span-5 space-y-4">
        {/* Rating & Streak Scorecard */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="p-3 rounded-xl bg-[#211F1C] border border-white/[0.08]">
            <div className="text-[11px] text-[#B4B0A8]">Rating Táctico</div>
            <div className="text-xl font-display font-bold tabular-nums text-[#F3F1EC] mt-0.5">
              {progress.rating}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#211F1C] border border-white/[0.08]">
            <div className="text-[11px] text-[#B4B0A8] flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-[#E58F2A]" />
              <span>Racha</span>
            </div>
            <div className="text-xl font-display font-bold tabular-nums text-[#D9A441] mt-0.5">
              {progress.streak}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#211F1C] border border-white/[0.08]">
            <div className="text-[11px] text-[#B4B0A8] flex items-center gap-1">
              <Trophy className="w-3.5 h-3.5 text-[#95C662]" />
              <span>Resueltos</span>
            </div>
            <div className="text-xl font-display font-bold tabular-nums text-[#95C662] mt-0.5">
              {progress.solvedIds.length}/{verifiedPuzzles.length}
            </div>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(['Todas', 'Táctica', 'Mate', 'Finales'] as PuzzleCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => handleSelectCategory(cat)}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                category === cat
                  ? 'bg-[#81B64C] text-white'
                  : 'bg-[#211F1C] text-[#B4B0A8] hover:text-[#F3F1EC] border border-white/[0.08]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Amenadiel Puzzle Coach Card */}
        <div className="p-4 rounded-xl bg-[#211F1C] border border-white/[0.09] space-y-3.5">
          <div className="flex items-center gap-3">
            <img
              src={BOT_PROFILES.amenadiel.avatar}
              alt="Coach Amenadiel"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-lg object-cover border border-[#81B64C]/50 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#F3F1EC]">
                Amenadiel · Entrenamiento Táctico
              </div>
              <div className="text-xs text-[#95C662]">
                Juegan las {turnColor === 'w' ? 'Blancas' : 'Negras'}
              </div>
            </div>
          </div>

          {status === 'playing' && (
            <p className="p-3 rounded-lg bg-[#161512] border border-white/[0.07] text-xs text-[#DFDCD4] leading-relaxed">
              Encuentra la continuación ganadora sobre el tablero. Si necesitas ayuda, pide una pista de idea o revela la casilla clave.
            </p>
          )}

          {status === 'wrong' && (
            <div className="p-3 rounded-lg bg-[#2B1B1A] border border-[#CA3431]/45 flex items-start gap-2.5 text-xs text-[#F4D0CE]">
              <XCircle className="w-4 h-4 text-[#E44945] shrink-0 mt-0.5" />
              <span>
                Esa no es la jugada más incisiva. Revisa los jaques, capturas y amenazas sobre piezas desprotegidas e inténtalo de nuevo.
              </span>
            </div>
          )}

          {status === 'solved' && (
            <div className="p-3.5 rounded-lg bg-[#1E2719] border border-[#81B64C]/50 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-[#95C662]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>¡Problema resuelto con éxito!</span>
              </div>
              <p className="text-[#E6EDE0] leading-relaxed">{activePuzzle.explanation}</p>
            </div>
          )}

          {hintTier >= 1 && status !== 'solved' && (
            <div className="p-3 rounded-lg bg-[#161512] border border-[#D9A441]/35 text-xs text-[#F3DFB4] space-y-1.5">
              <p>{activePuzzle.hintIdea}</p>
              {hintTier >= 2 && expectedSan && (
                <div className="pt-1.5 border-t border-white/10 text-[#95C662]">
                  Jugada exacta: <strong className="font-mono text-sm">{expectedSan}</strong>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            {status !== 'solved' ? (
              <>
                <button
                  type="button"
                  onClick={() => setHintTier((t) => (t < 1 ? 1 : t))}
                  className="min-h-[42px] px-3 rounded-lg bg-[#2B2823] hover:bg-[#35312B] border border-white/10 text-xs font-semibold text-[#D9A441] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>Pista de Idea</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHintTier(2)}
                  className="min-h-[42px] px-3 rounded-lg bg-[#81B64C]/20 hover:bg-[#81B64C]/30 border border-[#81B64C]/40 text-xs font-semibold text-[#95C662] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Ver Jugada</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => loadPuzzle(activePuzzle)}
                  className="min-h-[44px] px-3 rounded-lg bg-[#2B2823] hover:bg-[#35312B] text-xs font-semibold text-[#F3F1EC] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Repetir</span>
                </button>
                <button
                  type="button"
                  onClick={handleNextPuzzle}
                  className="min-h-[44px] px-3 rounded-lg bg-[#81B64C] hover:bg-[#93C75D] text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>Siguiente Puzle</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}
          </div>

          {status !== 'solved' && (
            <button
              type="button"
              onClick={handleNextPuzzle}
              className="w-full min-h-[36px] text-xs text-[#B4B0A8] hover:text-[#F3F1EC] flex items-center justify-center gap-1 cursor-pointer"
            >
              <span>Saltar al siguiente problema</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
