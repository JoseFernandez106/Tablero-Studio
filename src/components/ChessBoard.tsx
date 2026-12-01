import React, { useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { BoardTheme, MoveClassification } from '../types/chess';
import { CLASSIFICATION_META } from '../utils/chessHelpers';
import { ChessPiece } from './ChessPieces';

export interface BoardArrow {
  from: string;
  to: string;
  color: 'emerald' | 'amber' | 'sky';
}

interface ChessBoardProps {
  fen: string;
  flipped?: boolean;
  theme?: BoardTheme;
  lastMove?: { from: string; to: string } | null;
  classification?: MoveClassification | null;
  arrows?: BoardArrow[];
  interactive?: boolean;
  onMove?: (from: string, to: string, promotion?: string) => boolean;
}

const THEME_CONFIG: Record<
  BoardTheme,
  {
    frameBg: string;
    frameBorder: string;
    light: string;
    dark: string;
    highlight: string;
    coordLight: string;
    coordDark: string;
  }
> = {
  emerald: {
    frameBg: '#1B221D',
    frameBorder: 'rgba(115, 149, 82, 0.28)',
    light: '#EEEED2',
    dark: '#739552',
    highlight: 'rgba(246, 246, 105, 0.56)',
    coordLight: '#739552',
    coordDark: '#EEEED2',
  },
  walnut: {
    frameBg: '#271D15',
    frameBorder: 'rgba(181, 136, 99, 0.32)',
    light: '#F0D9B5',
    dark: '#B58863',
    highlight: 'rgba(245, 198, 70, 0.52)',
    coordLight: '#B58863',
    coordDark: '#F0D9B5',
  },
  graphite: {
    frameBg: '#161B24',
    frameBorder: 'rgba(148, 163, 184, 0.24)',
    light: '#DDE3EC',
    dark: '#556173',
    highlight: 'rgba(52, 211, 153, 0.42)',
    coordLight: '#556173',
    coordDark: '#DDE3EC',
  },
  slate: {
    frameBg: '#18212B',
    frameBorder: 'rgba(110, 140, 160, 0.28)',
    light: '#DEE3E6',
    dark: '#6D8A9E',
    highlight: 'rgba(56, 189, 248, 0.44)',
    coordLight: '#6D8A9E',
    coordDark: '#DEE3E6',
  },
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  flipped = false,
  theme = 'emerald',
  lastMove = null,
  classification = null,
  arrows = [],
  interactive = true,
  onMove,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [dragFrom, setDragFrom] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: 'w' | 'b';
  } | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const boardMatrix = useMemo(() => chess.board(), [chess]);
  const inCheck = useMemo(() => chess.isCheck(), [chess]);
  const turn = chess.turn();

  const legalTargets = useMemo(() => {
    if (!selectedSquare || !interactive) return new Map<string, boolean>();
    const map = new Map<string, boolean>();
    try {
      const moves = chess.moves({ square: selectedSquare as Square, verbose: true });
      for (const m of moves) {
        map.set(m.to, Boolean(m.captured || m.isEnPassant()));
      }
    } catch {
      // ignore
    }
    return map;
  }, [chess, selectedSquare, interactive]);

  const displayRanks = flipped ? [...RANKS].reverse() : RANKS;
  const displayFiles = flipped ? [...FILES].reverse() : FILES;
  const palette = THEME_CONFIG[theme];

  const attemptMove = (from: string, to: string) => {
    if (!interactive || !onMove || from === to) return false;
    try {
      const moves = chess.moves({ square: from as Square, verbose: true });
      const matching = moves.filter((m) => m.to === to);
      if (matching.length === 0) return false;

      if (matching.some((m) => m.promotion)) {
        setPendingPromotion({ from, to, color: turn });
        setSelectedSquare(null);
        return true;
      }

      const ok = onMove(from, to);
      if (ok) {
        setSelectedSquare(null);
      }
      return ok;
    } catch {
      return false;
    }
  };

  const handleSquareClick = (sqName: string) => {
    if (!interactive || pendingPromotion) return;

    if (selectedSquare) {
      if (selectedSquare === sqName) {
        setSelectedSquare(null);
        return;
      }
      if (legalTargets.has(sqName)) {
        attemptMove(selectedSquare, sqName);
        return;
      }
    }

    const piece = chess.get(sqName as Square);
    if (piece && piece.color === turn) {
      setSelectedSquare(sqName);
    } else {
      setSelectedSquare(null);
    }
  };

  const squareToSvgCoords = (sq: string): { x: number; y: number } | null => {
    const fIdx = FILES.indexOf(sq[0]);
    const rIdx = RANKS.indexOf(sq[1]);
    if (fIdx < 0 || rIdx < 0) return null;
    const visualCol = flipped ? 7 - fIdx : fIdx;
    const visualRow = flipped ? 7 - rIdx : rIdx;
    return {
      x: visualCol * 100 + 50,
      y: visualRow * 100 + 50,
    };
  };

  return (
    <div
      className="relative w-full aspect-square select-none touch-manipulation rounded-xl p-1.5 sm:p-2.5 shadow-2xl"
      style={{
        backgroundColor: palette.frameBg,
        border: `1px solid ${palette.frameBorder}`,
      }}
    >
      {/* Inner recessed tournament playing surface */}
      <div className="relative w-full h-full rounded-md overflow-hidden ring-1 ring-black/60 shadow-inner">
        <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
          {displayRanks.map((rank, visualRowIdx) =>
            displayFiles.map((file, visualColIdx) => {
              const sqName = `${file}${rank}`;
              const boardRow = RANKS.indexOf(rank);
              const boardCol = FILES.indexOf(file);
              const isLight = (boardRow + boardCol) % 2 === 0;
              const piece = boardMatrix[boardRow]?.[boardCol];
              const isSelected = selectedSquare === sqName;
              const isLastMove = lastMove?.from === sqName || lastMove?.to === sqName;
              const isKingInCheck = inCheck && piece?.type === 'k' && piece.color === turn;
              const isLegalTarget = legalTargets.has(sqName);
              const isCaptureTarget = legalTargets.get(sqName) === true;

              const showBadge =
                classification &&
                lastMove?.to === sqName &&
                classification !== 'forced';

              const badgeMeta = showBadge ? CLASSIFICATION_META[classification] : null;

              const squareBg = isLight
                ? `linear-gradient(135deg, ${palette.light} 0%, ${palette.light}f2 100%)`
                : `linear-gradient(135deg, ${palette.dark} 0%, ${palette.dark}eb 100%)`;

              return (
                <div
                  key={sqName}
                  role="button"
                  tabIndex={-1}
                  aria-label={`Casilla ${sqName}${piece ? ' con pieza' : ''}`}
                  onClick={() => handleSquareClick(sqName)}
                  onDragOver={(e) => {
                    if (interactive) e.preventDefault();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragFrom && interactive) {
                      attemptMove(dragFrom, sqName);
                    }
                    setDragFrom(null);
                  }}
                  className="relative flex items-center justify-center cursor-pointer group"
                  style={{
                    background: squareBg,
                  }}
                >
                  {/* Subtle hover outline on desktop */}
                  {interactive && (
                    <div className="absolute inset-0 opacity-0 group-hover:opacity-100 ring-1 ring-inset ring-black/15 pointer-events-none transition-opacity duration-100" />
                  )}

                  {/* Last Move or Selected Highlight */}
                  {(isLastMove || isSelected) && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        backgroundColor: isSelected
                          ? 'rgba(16, 185, 129, 0.48)'
                          : palette.highlight,
                      }}
                    />
                  )}

                  {/* King in Check Radial Glow */}
                  {isKingInCheck && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(220,38,38,0.92) 0%, rgba(220,38,38,0.45) 55%, transparent 80%)',
                      }}
                    />
                  )}

                  {/* Rank Coordinate */}
                  {visualColIdx === 0 && (
                    <span
                      className="absolute top-0.5 left-1 text-[9px] sm:text-[10px] font-mono font-bold leading-none pointer-events-none opacity-85"
                      style={{ color: isLight ? palette.coordLight : palette.coordDark }}
                    >
                      {rank}
                    </span>
                  )}

                  {/* File Coordinate */}
                  {visualRowIdx === 7 && (
                    <span
                      className="absolute bottom-0.5 right-1 text-[9px] sm:text-[10px] font-mono font-bold leading-none pointer-events-none opacity-85"
                      style={{ color: isLight ? palette.coordLight : palette.coordDark }}
                    >
                      {file}
                    </span>
                  )}

                  {/* Chess Piece */}
                  {piece && (
                    <div
                      draggable={interactive && piece.color === turn}
                      onDragStart={() => {
                        if (interactive && piece.color === turn) {
                          setDragFrom(sqName);
                          setSelectedSquare(sqName);
                        }
                      }}
                      className={`relative z-10 w-[88%] h-[88%] transition-transform duration-100 ${
                        interactive && piece.color === turn
                          ? 'cursor-grab active:cursor-grabbing sm:hover:scale-[1.04] active:scale-95'
                          : ''
                      }`}
                    >
                      <ChessPiece pieceKey={`${piece.color}${piece.type}`} />
                    </div>
                  )}

                  {/* Legal Move Indicators */}
                  {isLegalTarget && !isCaptureTarget && (
                    <div className="absolute z-20 w-[28%] h-[28%] rounded-full bg-black/28 pointer-events-none" />
                  )}
                  {isLegalTarget && isCaptureTarget && (
                    <div className="absolute z-20 inset-[6%] rounded-full border-[4px] sm:border-[5px] border-black/28 pointer-events-none" />
                  )}

                  {/* Move Classification Badge */}
                  {badgeMeta && (
                    <div
                      className="absolute top-0.5 right-0.5 z-30 w-4 h-4 sm:w-5 sm:h-5 rounded-full flex items-center justify-center text-[9px] sm:text-[10px] font-bold text-slate-950 shadow-md border border-slate-950/50 pointer-events-none"
                      style={{ backgroundColor: badgeMeta.color }}
                      title={badgeMeta.label}
                    >
                      {badgeMeta.short}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* SVG Arrows Overlay */}
        {arrows.length > 0 && (
          <svg
            viewBox="0 0 800 800"
            className="absolute inset-0 w-full h-full pointer-events-none z-20"
          >
            <defs>
              <marker
                id="arrow-emerald"
                markerWidth="4"
                markerHeight="4"
                refX="2.4"
                refY="2"
                orient="auto"
              >
                <polygon points="0 0, 4 2, 0 4" fill="rgba(16, 185, 129, 0.92)" />
              </marker>
              <marker
                id="arrow-amber"
                markerWidth="4"
                markerHeight="4"
                refX="2.4"
                refY="2"
                orient="auto"
              >
                <polygon points="0 0, 4 2, 0 4" fill="rgba(245, 158, 11, 0.88)" />
              </marker>
              <marker
                id="arrow-sky"
                markerWidth="4"
                markerHeight="4"
                refX="2.4"
                refY="2"
                orient="auto"
              >
                <polygon points="0 0, 4 2, 0 4" fill="rgba(56, 189, 248, 0.88)" />
              </marker>
            </defs>
            {arrows.map((arrow, idx) => {
              const p1 = squareToSvgCoords(arrow.from);
              const p2 = squareToSvgCoords(arrow.to);
              if (!p1 || !p2) return null;

              const dx = p2.x - p1.x;
              const dy = p2.y - p1.y;
              const len = Math.hypot(dx, dy);
              if (len < 1) return null;

              const shorten = 22;
              const endX = p2.x - (dx / len) * shorten;
              const endY = p2.y - (dy / len) * shorten;

              const strokeMap = {
                emerald: 'rgba(16, 185, 129, 0.9)',
                amber: 'rgba(245, 158, 11, 0.86)',
                sky: 'rgba(56, 189, 248, 0.86)',
              };

              return (
                <line
                  key={`${arrow.from}-${arrow.to}-${idx}`}
                  x1={p1.x}
                  y1={p1.y}
                  x2={endX}
                  y2={endY}
                  stroke={strokeMap[arrow.color]}
                  strokeWidth="15"
                  strokeLinecap="round"
                  markerEnd={`url(#arrow-${arrow.color})`}
                />
              );
            })}
          </svg>
        )}

        {/* Pawn Promotion Picker Modal */}
        {pendingPromotion && (
          <div className="absolute inset-0 z-40 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
            <div className="bg-[#121720] border border-white/15 rounded-xl p-4 shadow-2xl space-y-3">
              <p className="text-xs font-semibold text-slate-200 text-center">
                Elige pieza de coronación
              </p>
              <div className="flex items-center gap-2">
                {(['q', 'r', 'b', 'n'] as const).map((promo) => (
                  <button
                    key={promo}
                    type="button"
                    onClick={() => {
                      onMove?.(pendingPromotion.from, pendingPromotion.to, promo);
                      setPendingPromotion(null);
                    }}
                    className="w-12 h-12 sm:w-14 sm:h-14 p-1.5 rounded-lg bg-[#1A212D] hover:bg-emerald-500/20 border border-white/10 hover:border-emerald-500/50 transition-colors cursor-pointer"
                  >
                    <ChessPiece pieceKey={`${pendingPromotion.color}${promo}`} />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPendingPromotion(null)}
                className="w-full min-h-[40px] py-1.5 text-xs text-slate-400 hover:text-white transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
