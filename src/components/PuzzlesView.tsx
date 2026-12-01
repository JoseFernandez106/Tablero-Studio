import React, { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  Eye,
  Flame,
  Heart,
  Lightbulb,
  Play,
  Puzzle,
  RotateCcw,
  Trophy,
  XCircle,
  Zap,
} from 'lucide-react';
import { BOT_PROFILES } from '../services/botEngine';
import { syncTrainingProgressToProfile } from '../services/cloudService';
import {
  loadLocalProgress,
  updatePuzzleProgress,
  type PuzzleProgress,
} from '../services/localProgress';
import type { BoardTheme, PieceStyle, PublicProfile } from '../types/chess';
import { formatSanDisplay, playChessSound, triggerHaptic } from '../utils/chessHelpers';
import { ChessBoard, type BoardArrow } from './ChessBoard';

type PuzzleCategory = 'Todas' | 'Táctica' | 'Mate' | 'Finales';
type PuzzleModeTab = 'trainer' | 'survival' | 'coordinates';

interface ChessPuzzle {
  id: string;
  title: string;
  category: Exclude<PuzzleCategory, 'Todas'>;
  rating: number;
  fen: string;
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
    explanation: '¡Dxe6+! gana la torre limpiamente y deja sin defensa al rey rival.',
  },
  {
    id: 'puz-greek-gift',
    title: 'El Regalo Griego (Axh7+)',
    category: 'Táctica',
    rating: 1460,
    fen: 'r1bq1rk1/pppn1ppp/4pn2/3p4/1b1P4/2NBPN2/PPPB1PPP/R2Q1RK1 w - - 0 8',
    solutionUci: ['d3h7'],
    hintIdea: 'Cuando h7 solo lo defiende el rey, el alfil de d3 apunta directo al enroque.',
    explanation: '¡Axh7+! (Sacrificio Griego). Si Cxh7 o Rxh7 sigue Cg5+ y Dh5 con ataque ganador al enroque.',
  },
  {
    id: 'puz-queen-sac-mate2',
    title: 'Invasión en la Octava Fila',
    category: 'Mate',
    rating: 1380,
    fen: '6k1/5ppp/4p3/8/8/2Q5/5PPP/4R1K1 w - - 0 1',
    solutionUci: ['c3c8'],
    hintIdea: 'La octava fila negra está completamente sin defensores. Entra con la pieza más poderosa.',
    explanation: '¡Dc8#! Jaque mate instantáneo en la última fila.',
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
    hintIdea: 'En finales de peón y rey, nunca empujes el peón antes de tiempo. Avanza tu rey para tomar espacio.',
    explanation: '¡Rd4! mantiene el control de las casillas clave y evita que el rey negro tome la oposición directa.',
  },
  {
    id: 'puz-promotion-tactic',
    title: 'Coronación Decisiva',
    category: 'Finales',
    rating: 1410,
    fen: '8/3P2k1/8/8/8/8/3K4/8 w - - 0 1',
    solutionUci: ['d7d8q'],
    hintIdea: 'Tu peón pasado está a un paso de transformar la partida.',
    explanation: '¡d8=D! Promociona a dama con ventaja decisiva para ejecutar el mate elemental de dama contra rey.',
  },
  {
    id: 'puz-bishop-mate2',
    title: 'Batería Dama + Alfil',
    category: 'Mate',
    rating: 1490,
    fen: '2kr4/pppr4/8/8/3B4/1Q6/PP3PPP/6K1 w - - 0 1',
    solutionUci: ['d4a7'],
    hintIdea: 'Busca la línea que rompe la defensa de a7/b8 abriendo paso hacia el enroque largo.',
    explanation: '¡Axa7! amenaza mate imparable explotando la falta de aire del enroque largo.',
  },
];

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

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function randomSquare(): string {
  const f = FILES[Math.floor(Math.random() * 8)];
  const r = RANKS[Math.floor(Math.random() * 8)];
  return `${f}${r}`;
}

interface PuzzlesViewProps {
  boardTheme: BoardTheme;
  pieceStyle: PieceStyle;
  spanishNotation: boolean;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  profile: PublicProfile | null;
}

export const PuzzlesView: React.FC<PuzzlesViewProps> = ({
  boardTheme,
  pieceStyle,
  spanishNotation,
  soundEnabled,
  hapticsEnabled,
  profile,
}) => {
  const verifiedPuzzles = useMemo(() => buildVerifiedPuzzles(), []);
  const [modeTab, setModeTab] = useState<PuzzleModeTab>('trainer');

  // --- Classic Trainer State ---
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

  // --- Survival / Rush Mode State ---
  const [survivalRule, setSurvivalRule] = useState<'3lives' | '3min'>('3lives');
  const [survivalActive, setSurvivalActive] = useState<boolean>(false);
  const [survivalOver, setSurvivalOver] = useState<boolean>(false);
  const [survivalScore, setSurvivalScore] = useState<number>(0);
  const [survivalLives, setSurvivalLives] = useState<number>(3);
  const [survivalSecLeft, setSurvivalSecLeft] = useState<number>(180);
  const [survivalIdx, setSurvivalIdx] = useState<number>(0);
  const [survivalFen, setSurvivalFen] = useState<string>(verifiedPuzzles[0].fen);
  const [survivalStep, setSurvivalStep] = useState<number>(0);
  const [survivalLastMove, setSurvivalLastMove] = useState<{ from: string; to: string } | null>(null);

  // --- Coordinate Trainer State ---
  const [coordActive, setCoordActive] = useState<boolean>(false);
  const [coordOver, setCoordOver] = useState<boolean>(false);
  const [coordSecLeft, setCoordSecLeft] = useState<number>(30);
  const [coordScore, setCoordScore] = useState<number>(0);
  const [coordMistakes, setCoordMistakes] = useState<number>(0);
  const [coordTarget, setCoordTarget] = useState<string>(() => randomSquare());
  const [coordFlipped, setCoordFlipped] = useState<boolean>(false);
  const [coordFlash, setCoordFlash] = useState<{ sq: string; ok: boolean } | null>(null);

  const syncCloudStats = (nextProgress: PuzzleProgress, bestRush?: number, bestCoord?: number) => {
    if (!profile) return;
    const today = new Date().toISOString().slice(0, 10);
    const ach = [...(profile.achievements || [])];
    if (nextProgress.streak >= 5 && !ach.includes('puzzle_streak_5')) {
      ach.push('puzzle_streak_5');
    }
    const nextDailyStreak =
      profile.lastDailyDate === today
        ? profile.dailyStreak
        : profile.dailyStreak + 1;

    void syncTrainingProgressToProfile(profile.uid, {
      puzzleRating: nextProgress.rating,
      dailyStreak: nextDailyStreak,
      lastDailyDate: today,
      achievements: ach,
      ...(typeof bestRush === 'number' && bestRush > (profile.puzzleBestRush || 0)
        ? { puzzleBestRush: bestRush }
        : {}),
      ...(typeof bestCoord === 'number' && bestCoord > (profile.coordBestScore || 0)
        ? { coordBestScore: bestCoord }
        : {}),
    }).catch(() => {});
  };

  // Survival 3-minute countdown
  useEffect(() => {
    if (!survivalActive || survivalOver || survivalRule !== '3min') return;
    const t = window.setInterval(() => {
      setSurvivalSecLeft((s) => {
        if (s <= 1) {
          setSurvivalActive(false);
          setSurvivalOver(true);
          playChessSound('end', soundEnabled);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [survivalActive, survivalOver, survivalRule, soundEnabled]);

  // Sync best survival rush score on finish
  useEffect(() => {
    if (survivalOver && profile && survivalScore > (profile.puzzleBestRush || 0)) {
      syncCloudStats(progress, survivalScore, undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [survivalOver]);

  // Coordinate 30-second countdown
  useEffect(() => {
    if (!coordActive || coordOver) return;
    const t = window.setInterval(() => {
      setCoordSecLeft((s) => {
        if (s <= 1) {
          setCoordActive(false);
          setCoordOver(true);
          playChessSound('end', soundEnabled);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [coordActive, coordOver, soundEnabled]);

  useEffect(() => {
    if (coordOver && profile && coordScore > (profile.coordBestScore || 0)) {
      syncCloudStats(progress, undefined, coordScore);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coordOver]);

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
        syncCloudStats(updated);
        return true;
      }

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
      }, 340);

      return true;
    } catch {
      return false;
    }
  };

  // --- Survival handlers ---
  const startSurvival = (rule: '3lives' | '3min') => {
    setSurvivalRule(rule);
    setSurvivalScore(0);
    setSurvivalLives(3);
    setSurvivalSecLeft(180);
    setSurvivalOver(false);
    setSurvivalActive(true);
    const startIdx = Math.floor(Math.random() * verifiedPuzzles.length);
    setSurvivalIdx(startIdx);
    setSurvivalFen(verifiedPuzzles[startIdx].fen);
    setSurvivalStep(0);
    setSurvivalLastMove(null);
    playChessSound('start', soundEnabled);
  };

  const advanceSurvivalPuzzle = () => {
    const nextIdx = (survivalIdx + 1) % verifiedPuzzles.length;
    setSurvivalIdx(nextIdx);
    setSurvivalFen(verifiedPuzzles[nextIdx].fen);
    setSurvivalStep(0);
    setSurvivalLastMove(null);
  };

  const handleSurvivalMove = (from: string, to: string, promotion?: string): boolean => {
    if (!survivalActive || survivalOver) return false;
    const puz = verifiedPuzzles[survivalIdx % verifiedPuzzles.length];
    const expectedUci = puz.solutionUci[survivalStep];
    if (!expectedUci) return false;

    const chess = new Chess(survivalFen);
    try {
      const moved = chess.move({ from, to, promotion: promotion || 'q' });
      if (!moved) return false;
      const playedUci = `${from}${to}${moved.promotion || ''}`;

      if (playedUci !== expectedUci) {
        playChessSound('illegal', soundEnabled);
        triggerHaptic('error', hapticsEnabled);
        setSurvivalLives((prev) => {
          const nextLives = prev - 1;
          if (survivalRule === '3lives' && nextLives <= 0) {
            setSurvivalActive(false);
            setSurvivalOver(true);
            playChessSound('end', soundEnabled);
          } else {
            window.setTimeout(advanceSurvivalPuzzle, 280);
          }
          return Math.max(0, nextLives);
        });
        return false;
      }

      playChessSound(moved.captured ? 'capture' : 'move', soundEnabled);
      setSurvivalLastMove({ from, to });
      const nextStep = survivalStep + 1;

      if (nextStep >= puz.solutionUci.length) {
        setSurvivalFen(chess.fen());
        setSurvivalScore((s) => s + 1);
        window.setTimeout(advanceSurvivalPuzzle, 260);
        return true;
      }

      setSurvivalFen(chess.fen());
      setSurvivalStep(nextStep);
      const replyUci = puz.solutionUci[nextStep];
      window.setTimeout(() => {
        const replyChess = new Chess(chess.fen());
        const rMove = replyChess.move({
          from: replyUci.slice(0, 2),
          to: replyUci.slice(2, 4),
          promotion: replyUci.length > 4 ? replyUci[4] : undefined,
        });
        if (rMove) {
          setSurvivalFen(replyChess.fen());
          setSurvivalLastMove({ from: rMove.from, to: rMove.to });
          setSurvivalStep(nextStep + 1);
        }
      }, 250);
      return true;
    } catch {
      return false;
    }
  };

  // --- Coordinate trainer handler ---
  const startCoordDrill = () => {
    setCoordScore(0);
    setCoordMistakes(0);
    setCoordSecLeft(30);
    setCoordOver(false);
    setCoordActive(true);
    setCoordTarget(randomSquare());
    playChessSound('start', soundEnabled);
  };

  const handleCoordClick = (sq: string) => {
    if (!coordActive || coordOver) return;
    if (sq === coordTarget) {
      playChessSound('move', soundEnabled);
      setCoordScore((s) => s + 1);
      setCoordFlash({ sq, ok: true });
      setCoordTarget(randomSquare());
    } else {
      playChessSound('illegal', soundEnabled);
      setCoordMistakes((m) => m + 1);
      setCoordFlash({ sq, ok: false });
    }
    window.setTimeout(() => setCoordFlash(null), 260);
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

  const coordColors = useMemo(() => {
    if (boardTheme === 'walnut') return { light: '#E6D3B3', dark: '#9B6B43' };
    if (boardTheme === 'graphite') return { light: '#D8DCE0', dark: '#687380' };
    if (boardTheme === 'slate') return { light: '#DCE6F2', dark: '#54799C' };
    if (boardTheme === 'marble') return { light: '#F2F0EB', dark: '#706B63' };
    return { light: '#EEEED2', dark: '#769656' };
  }, [boardTheme]);

  return (
    <div className="space-y-4">
      {/* Sub-mode Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'trainer' as const, label: 'Puzles & Finales', icon: Puzzle },
          { id: 'survival' as const, label: 'Supervivencia / Contrarreloj', icon: Zap },
          { id: 'coordinates' as const, label: 'Entrenador de Coordenadas', icon: Compass },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = modeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setModeTab(tab.id)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#81B64C] text-white border-[#81B64C]'
                  : 'bg-[#211F1C] text-[#C8C3BA] border-white/[0.08] hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* MODE 1: CLASSIC PUZZLE TRAINER */}
      {modeTab === 'trainer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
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

          <div className="lg:col-span-5 space-y-4">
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
      )}

      {/* MODE 2: SURVIVAL / 3-MIN RUSH */}
      {modeTab === 'survival' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7">
            <div className="max-w-[560px] w-full mx-auto">
              <ChessBoard
                fen={survivalFen}
                flipped={new Chess(verifiedPuzzles[survivalIdx % verifiedPuzzles.length].fen).turn() === 'b'}
                theme={boardTheme}
                pieceStyle={pieceStyle}
                lastMove={survivalLastMove}
                interactive={survivalActive && !survivalOver}
                onMove={handleSurvivalMove}
              />
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl bg-[#211F1C] border border-white/[0.08] p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-base text-[#F3F1EC] flex items-center gap-2">
                  <Zap className="w-4 h-4 text-[#D9A441]" />
                  Modo Supervivencia & Contrarreloj
                </h2>
                {profile && (
                  <span className="text-xs font-mono text-[#D9A441]">
                    Récord: {Math.max(profile.puzzleBestRush || 0, survivalScore)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-[#161512] border border-white/[0.07]">
                  <div className="text-[11px] text-[#B4B0A8]">Aciertos seguidos</div>
                  <div className="text-2xl font-display font-bold tabular-nums text-[#95C662]">
                    {survivalScore}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#161512] border border-white/[0.07]">
                  <div className="text-[11px] text-[#B4B0A8]">
                    {survivalRule === '3lives' ? 'Vidas restantes' : 'Tiempo restante'}
                  </div>
                  {survivalRule === '3lives' ? (
                    <div className="flex items-center gap-1.5 mt-1">
                      {[0, 1, 2].map((i) => (
                        <Heart
                          key={i}
                          className={`w-5 h-5 ${
                            i < survivalLives ? 'text-[#E44945] fill-[#E44945]' : 'text-[#3A3732]'
                          }`}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="text-2xl font-mono font-bold tabular-nums text-[#D9A441]">
                      {Math.floor(survivalSecLeft / 60)}:
                      {(survivalSecLeft % 60).toString().padStart(2, '0')}
                    </div>
                  )}
                </div>
              </div>

              {survivalOver && (
                <div className="p-3.5 rounded-xl bg-[#81B64C]/15 border border-[#81B64C]/40 text-xs text-[#DCEFC6]">
                  <strong>¡Ronda completada!</strong> Resolviste {survivalScore} puzles tácticos.
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => startSurvival('3lives')}
                  className="min-h-[44px] px-3 rounded-xl bg-[#81B64C] hover:bg-[#93C75D] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Heart className="w-3.5 h-3.5" />
                  <span>3 Vidas (Sin reloj)</span>
                </button>
                <button
                  type="button"
                  onClick={() => startSurvival('3min')}
                  className="min-h-[44px] px-3 rounded-xl bg-[#D9A441] hover:bg-[#E7B553] text-[#141310] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Contrarreloj 3 min</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODE 3: COORDINATE TRAINER */}
      {modeTab === 'coordinates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7">
            <div className="max-w-[520px] w-full mx-auto relative">
              <div className="grid grid-cols-8 aspect-square rounded-xl overflow-hidden border-2 border-[#3A3732] select-none">
                {(coordFlipped ? [...RANKS].reverse() : RANKS).map((rank, rIdx) =>
                  (coordFlipped ? [...FILES].reverse() : FILES).map((file, fIdx) => {
                    const sq = `${file}${rank}`;
                    const isLight = (rIdx + fIdx) % 2 === 0;
                    const flash = coordFlash?.sq === sq ? coordFlash : null;
                    return (
                      <button
                        key={sq}
                        type="button"
                        onClick={() => handleCoordClick(sq)}
                        className="relative flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
                        style={{
                          backgroundColor: flash
                            ? flash.ok
                              ? '#81B64C'
                              : '#CA3431'
                            : isLight
                              ? coordColors.light
                              : coordColors.dark,
                        }}
                        aria-label={`Casilla ${sq}`}
                      >
                        {!coordActive && !coordOver && (
                          <span
                            className="text-[10px] font-mono opacity-40"
                            style={{ color: isLight ? '#333' : '#eee' }}
                          >
                            {sq}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              {coordActive && !coordOver && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="px-6 py-3 rounded-2xl bg-black/70 backdrop-blur-xs border border-white/20 text-4xl font-display font-extrabold text-[#F3F1EC] tracking-wider shadow-2xl">
                    {coordTarget}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl bg-[#211F1C] border border-white/[0.08] p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-base text-[#F3F1EC] flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[#95C662]" />
                  Entrenador de Coordenadas (30s)
                </h2>
                {profile && (
                  <span className="text-xs font-mono text-[#D9A441]">
                    Récord: {Math.max(profile.coordBestScore || 0, coordScore)}
                  </span>
                )}
              </div>

              <p className="text-xs text-[#B4B0A8] leading-relaxed">
                Toca la casilla indicada en pantalla lo más rápido posible sin mirar las letras. Entrenar la vista del tablero acelera tu cálculo en Bala y Blitz.
              </p>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-[#161512] border border-white/[0.07]">
                  <div className="text-[11px] text-[#B4B0A8]">Tiempo</div>
                  <div className="text-xl font-mono font-bold text-[#D9A441]">{coordSecLeft}s</div>
                </div>
                <div className="p-3 rounded-xl bg-[#161512] border border-white/[0.07]">
                  <div className="text-[11px] text-[#B4B0A8]">Aciertos</div>
                  <div className="text-xl font-display font-bold text-[#95C662]">{coordScore}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#161512] border border-white/[0.07]">
                  <div className="text-[11px] text-[#B4B0A8]">Fallos</div>
                  <div className="text-xl font-display font-bold text-[#F4A5A3]">{coordMistakes}</div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCoordFlipped((f) => !f)}
                  className="min-h-[42px] px-3 rounded-xl bg-[#2B2823] text-xs font-semibold text-[#F3F1EC] cursor-pointer"
                >
                  Vista: {coordFlipped ? 'Negras' : 'Blancas'}
                </button>
                <button
                  type="button"
                  onClick={startCoordDrill}
                  className="flex-1 min-h-[42px] px-4 rounded-xl bg-[#81B64C] hover:bg-[#93C75D] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{coordActive ? 'Reiniciar 30s' : 'Comenzar 30s'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
