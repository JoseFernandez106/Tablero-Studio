import React, { useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { X } from 'lucide-react';
import type { BoardTheme, MoveClassification, PieceColor, PieceStyle } from '../types/chess';
import { ChessPiece } from './ChessPieces';
import { ClassificationBadge } from './ClassificationBadge';

export interface BoardArrow {
  from: string;
  to: string;
  color: 'emerald' | 'amber' | 'sky';
}

export interface QueuedPremove {
  from: string;
  to: string;
  promotion?: string;
}

interface ChessBoardProps {
  fen: string;
  flipped?: boolean;
  theme?: BoardTheme;
  pieceStyle?: PieceStyle;
  lastMove?: { from: string; to: string } | null;
  classification?: MoveClassification | null;
  arrows?: BoardArrow[];
  interactive?: boolean;
  onMove?: (from: string, to: string, promotion?: string) => boolean;
  /** Optional player color enabled for queuing premoves while waiting for the opponent */
  premoveColor?: PieceColor | null;
  queuedPremove?: QueuedPremove | null;
  onPremoveChange?: (premove: QueuedPremove | null) => void;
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
    frameBg: '#22211D',
    frameBorder: 'rgba(129, 182, 76, 0.25)',
    light: '#EEEED2',
    dark: '#769656',
    highlight: 'rgba(246, 246, 105, 0.56)',
    coordLight: '#769656',
    coordDark: '#EEEED2',
  },
  walnut: {
    frameBg: '#261E17',
    frameBorder: 'rgba(181, 136, 99, 0.28)',
    light: '#F0D9B5',
    dark: '#B58863',
    highlight: 'rgba(245, 198, 70, 0.52)',
    coordLight: '#B58863',
    coordDark: '#F0D9B5',
  },
  graphite: {
    frameBg: '#1E1D1A',
    frameBorder: 'rgba(243, 241, 236, 0.14)',
    light: '#DFDFDC',
    dark: '#676661',
    highlight: 'rgba(129, 182, 76, 0.45)',
    coordLight: '#676661',
    coordDark: '#DFDFDC',
  },
  slate: {
    frameBg: '#1B2127',
    frameBorder: 'rgba(110, 140, 160, 0.25)',
    light: '#DEE3E6',
    dark: '#6D8A9E',
    highlight: 'rgba(217, 164, 65, 0.45)',
    coordLight: '#6D8A9E',
    coordDark: '#DEE3E6',
  },
  marble: {
    frameBg: '#1D1B19',
    frameBorder: 'rgba(217, 164, 65, 0.35)',
    light: '#F4F1EA',
    dark: '#4D5D53',
    highlight: 'rgba(217, 164, 65, 0.48)',
    coordLight: '#4D5D53',
    coordDark: '#F4F1EA',
  },
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

interface ActiveDragState {
  from: string;
  pieceKey: string;
  startX: number;
  startY: number;
  clientX: number;
  clientY: number;
  isTouch: boolean;
  isDragging: boolean;
  hoverSquare: string | null;
  isPremove: boolean;
}

/**
 * Geometric pseudo-legal premove targets (Chess.com-style):
 * allows forward/diagonal pawn premoves (for recaptures), knight jumps,
 * king steps + castling squares, and ray moves including first blocker square.
 */
function getPremoveTargets(chess: Chess, fromSq: string, color: PieceColor): Set<string> {
  const targets = new Set<string>();
  const piece = chess.get(fromSq as Square);
  if (!piece || piece.color !== color) return targets;

  const f0 = FILES.indexOf(fromSq[0]);
  const r0 = parseInt(fromSq[1], 10); // 1..8
  if (f0 < 0 || Number.isNaN(r0)) return targets;

  const inBounds = (f: number, r: number) => f >= 0 && f < 8 && r >= 1 && r <= 8;
  const toSq = (f: number, r: number) => `${FILES[f]}${r}`;

  if (piece.type === 'p') {
    const dir = color === 'w' ? 1 : -1;
    const homeRank = color === 'w' ? 2 : 7;
    if (inBounds(f0, r0 + dir)) targets.add(toSq(f0, r0 + dir));
    if (r0 === homeRank && inBounds(f0, r0 + dir * 2)) targets.add(toSq(f0, r0 + dir * 2));
    if (inBounds(f0 - 1, r0 + dir)) targets.add(toSq(f0 - 1, r0 + dir));
    if (inBounds(f0 + 1, r0 + dir)) targets.add(toSq(f0 + 1, r0 + dir));
    return targets;
  }

  if (piece.type === 'n') {
    const jumps = [
      [1, 2], [2, 1], [-1, 2], [-2, 1],
      [1, -2], [2, -1], [-1, -2], [-2, -1],
    ];
    for (const [df, dr] of jumps) {
      if (inBounds(f0 + df, r0 + dr)) targets.add(toSq(f0 + df, r0 + dr));
    }
    return targets;
  }

  if (piece.type === 'k') {
    for (let df = -1; df <= 1; df++) {
      for (let dr = -1; dr <= 1; dr++) {
        if (df === 0 && dr === 0) continue;
        if (inBounds(f0 + df, r0 + dr)) targets.add(toSq(f0 + df, r0 + dr));
      }
    }
    const home = color === 'w' ? 1 : 8;
    if (fromSq === `e${home}`) {
      targets.add(`g${home}`);
      targets.add(`c${home}`);
    }
    return targets;
  }

  const dirs: Array<[number, number]> = [];
  if (piece.type === 'b' || piece.type === 'q') {
    dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
  }
  if (piece.type === 'r' || piece.type === 'q') {
    dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
  }

  for (const [df, dr] of dirs) {
    let f = f0 + df;
    let r = r0 + dr;
    while (inBounds(f, r)) {
      const sq = toSq(f, r);
      targets.add(sq);
      // Stop ray after first piece (friendly or enemy) so recaptures work naturally
      if (chess.get(sq as Square)) break;
      f += df;
      r += dr;
    }
  }

  return targets;
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  flipped = false,
  theme = 'emerald',
  pieceStyle = 'classic',
  lastMove = null,
  classification = null,
  arrows = [],
  interactive = true,
  onMove,
  premoveColor = null,
  queuedPremove = null,
  onPremoveChange,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [dragState, setDragState] = useState<ActiveDragState | null>(null);
  const [userArrows, setUserArrows] = useState<BoardArrow[]>([]);
  const [markedSquares, setMarkedSquares] = useState<Record<string, 'crimson' | 'emerald' | 'amber'>>({});
  const [rightDragFrom, setRightDragFrom] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: PieceColor;
    isPremove: boolean;
  } | null>(null);

  const gridRef = useRef<HTMLDivElement | null>(null);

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

  const isPremovePhase = Boolean(premoveColor && turn !== premoveColor && onPremoveChange);

  const legalTargets = useMemo(() => {
    const map = new Map<string, boolean>();
    if (!selectedSquare) return map;

    if (interactive) {
      try {
        const moves = chess.moves({ square: selectedSquare as Square, verbose: true });
        for (const m of moves) {
          map.set(m.to, Boolean(m.captured || m.isEnPassant()));
        }
      } catch {
        // ignore
      }
      return map;
    }

    if (isPremovePhase && premoveColor) {
      const pTargets = getPremoveTargets(chess, selectedSquare, premoveColor);
      for (const sq of pTargets) {
        map.set(sq, Boolean(chess.get(sq as Square)));
      }
    }

    return map;
  }, [chess, selectedSquare, interactive, isPremovePhase, premoveColor]);

  const displayRanks = flipped ? [...RANKS].reverse() : RANKS;
  const displayFiles = flipped ? [...FILES].reverse() : FILES;
  const palette = THEME_CONFIG[theme];

  const getSquareFromPoint = (clientX: number, clientY: number): string | null => {
    const el = gridRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const col = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
    const row = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
    return `${displayFiles[col]}${displayRanks[row]}`;
  };

  const attemptMove = (from: string, to: string): boolean => {
    if (from === to) return false;

    if (interactive && onMove) {
      try {
        const moves = chess.moves({ square: from as Square, verbose: true });
        const matching = moves.filter((m) => m.to === to);
        if (matching.length === 0) return false;

        if (matching.some((m) => m.promotion)) {
          setPendingPromotion({ from, to, color: turn, isPremove: false });
          setSelectedSquare(null);
          return true;
        }

        const ok = onMove(from, to);
        if (ok) {
          setSelectedSquare(null);
          setUserArrows([]);
          setMarkedSquares({});
        }
        return ok;
      } catch {
        return false;
      }
    }

    if (isPremovePhase && premoveColor && onPremoveChange) {
      const pTargets = getPremoveTargets(chess, from, premoveColor);
      if (!pTargets.has(to)) return false;

      const piece = chess.get(from as Square);
      const promoRank = premoveColor === 'w' ? '8' : '1';
      if (piece?.type === 'p' && to[1] === promoRank) {
        setPendingPromotion({ from, to, color: premoveColor, isPremove: true });
        setSelectedSquare(null);
        return true;
      }

      onPremoveChange({ from, to });
      setSelectedSquare(null);
      setUserArrows([]);
      setMarkedSquares({});
      return true;
    }

    return false;
  };

  const handleSquareTap = (sqName: string) => {
    if (pendingPromotion) return;
    setUserArrows([]);
    setMarkedSquares({});

    const canAct = interactive || isPremovePhase;
    if (!canAct) return;

    const activeColor = interactive ? turn : premoveColor;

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
    if (piece && piece.color === activeColor) {
      setSelectedSquare(sqName);
    } else {
      setSelectedSquare(null);
      if (isPremovePhase && queuedPremove && onPremoveChange) {
        onPremoveChange(null);
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pendingPromotion) return;

    // Desktop right-click: arrow drawing, square highlighting, or cancel queued premove
    if (e.button === 2) {
      const sq = getSquareFromPoint(e.clientX, e.clientY);
      if (sq) setRightDragFrom(sq);
      return;
    }

    const canAct = interactive || isPremovePhase;
    if (e.button !== 0) return;

    // Clear right-click markings on any left-click
    if (Object.keys(markedSquares).length > 0 || userArrows.length > 0) {
      setMarkedSquares({});
      setUserArrows([]);
    }
    if (!canAct) return;

    const sq = getSquareFromPoint(e.clientX, e.clientY);
    if (!sq) return;

    const activeColor = interactive ? turn : premoveColor;
    const piece = chess.get(sq as Square);

    // If user clicks a legal destination for an already selected piece, move immediately
    if (selectedSquare && selectedSquare !== sq && legalTargets.has(sq)) {
      attemptMove(selectedSquare, sq);
      return;
    }

    if (piece && piece.color === activeColor) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setSelectedSquare(sq);
      setDragState({
        from: sq,
        pieceKey: `${piece.color}${piece.type}`,
        startX: e.clientX,
        startY: e.clientY,
        clientX: e.clientX,
        clientY: e.clientY,
        isTouch: e.pointerType === 'touch',
        isDragging: false,
        hoverSquare: sq,
        isPremove: isPremovePhase,
      });
    } else {
      handleSquareTap(sq);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
    const isDragging = dragState.isDragging || dist > 6;
    const visualY = dragState.isTouch ? e.clientY - 26 : e.clientY;
    const hoverSq = getSquareFromPoint(e.clientX, visualY);

    setDragState((prev) =>
      prev
        ? {
            ...prev,
            clientX: e.clientX,
            clientY: e.clientY,
            isDragging,
            hoverSquare: hoverSq,
          }
        : null
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 2 && rightDragFrom) {
      const toSq = getSquareFromPoint(e.clientX, e.clientY);
      if (toSq && toSq !== rightDragFrom) {
        setUserArrows((prev) => {
          const exists = prev.some((a) => a.from === rightDragFrom && a.to === toSq);
          if (exists) {
            return prev.filter((a) => !(a.from === rightDragFrom && a.to === toSq));
          }
          return [...prev, { from: rightDragFrom, to: toSq, color: 'amber' }];
        });
      } else if (isPremovePhase && queuedPremove && onPremoveChange) {
        // Single right-click cancels queued premove just like Chess.com
        onPremoveChange(null);
        setSelectedSquare(null);
      } else if (toSq === rightDragFrom) {
        setMarkedSquares((prev) => {
          const next = { ...prev };
          const cur = next[toSq];
          if (!cur) next[toSq] = 'crimson';
          else if (cur === 'crimson') next[toSq] = 'emerald';
          else if (cur === 'emerald') next[toSq] = 'amber';
          else delete next[toSq];
          return next;
        });
      }
      setRightDragFrom(null);
      return;
    }

    if (!dragState) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (dragState.isDragging) {
      const visualY = dragState.isTouch ? e.clientY - 26 : e.clientY;
      const dropSq = getSquareFromPoint(e.clientX, visualY);
      if (dropSq && dropSq !== dragState.from) {
        attemptMove(dragState.from, dropSq);
      }
    }

    setDragState(null);
  };

  const handlePointerCancel = () => {
    setDragState(null);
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

  const combinedArrows = useMemo(() => [...arrows, ...userArrows], [arrows, userArrows]);
  const squareSizePx = gridRef.current ? gridRef.current.getBoundingClientRect().width / 8 : 56;

  // Anchored Chess.com-style promotion column placement
  const promotionAnchor = useMemo(() => {
    if (!pendingPromotion) return null;
    const fIdx = FILES.indexOf(pendingPromotion.to[0]);
    const rIdx = RANKS.indexOf(pendingPromotion.to[1]);
    if (fIdx < 0 || rIdx < 0) return null;
    const visualCol = flipped ? 7 - fIdx : fIdx;
    const visualRow = flipped ? 7 - rIdx : rIdx;
    const isTopEdge = visualRow <= 3;
    return {
      visualCol,
      isTopEdge,
      pieces: isTopEdge ? (['q', 'n', 'r', 'b'] as const) : (['b', 'r', 'n', 'q'] as const),
    };
  }, [pendingPromotion, flipped]);

  return (
    <div
      className="relative w-full aspect-square select-none rounded-xl p-1.5 sm:p-2.5 shadow-2xl"
      style={{
        backgroundColor: palette.frameBg,
        border: `1px solid ${palette.frameBorder}`,
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Inner recessed tournament playing surface */}
      <div
        ref={gridRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        style={{ touchAction: interactive || isPremovePhase ? 'none' : 'auto' }}
        className="relative w-full h-full rounded-md overflow-hidden ring-1 ring-black/60 shadow-inner"
      >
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
              const isQueuedPremoveSq =
                isPremovePhase &&
                queuedPremove &&
                (queuedPremove.from === sqName || queuedPremove.to === sqName);
              const isKingInCheck = inCheck && piece?.type === 'k' && piece.color === turn;
              const isLegalTarget = legalTargets.has(sqName);
              const isCaptureTarget = legalTargets.get(sqName) === true;
              const isBeingDragged = dragState?.isDragging && dragState.from === sqName;
              const isDragHover =
                dragState?.isDragging &&
                dragState.hoverSquare === sqName &&
                isLegalTarget;

              const showBadge =
                Boolean(classification) &&
                lastMove?.to === sqName &&
                classification !== 'forced';

              const markColor = markedSquares[sqName];
              const markBg =
                markColor === 'crimson'
                  ? 'rgba(220, 62, 56, 0.56)'
                  : markColor === 'emerald'
                    ? 'rgba(116, 184, 72, 0.55)'
                    : markColor === 'amber'
                      ? 'rgba(232, 174, 48, 0.55)'
                      : null;

              const squareBg = isLight
                ? `linear-gradient(135deg, ${palette.light} 0%, ${palette.light}f2 100%)`
                : `linear-gradient(135deg, ${palette.dark} 0%, ${palette.dark}eb 100%)`;

              return (
                <div
                  key={sqName}
                  role="button"
                  tabIndex={-1}
                  aria-label={`Casilla ${sqName}${piece ? ' con pieza' : ''}`}
                  className="relative flex items-center justify-center cursor-pointer group"
                  style={{
                    background: squareBg,
                  }}
                >
                  {/* Hover or drop target indicator */}
                  {isDragHover && (
                    <div
                      className={`absolute inset-0 ring-4 ring-inset z-20 pointer-events-none ${
                        isPremovePhase ? 'ring-[#E24C48]/80' : 'ring-white/65'
                      }`}
                    />
                  )}

                  {/* Last Move, Selected, Premove, or Right-Click Marked Highlight */}
                  {(markBg || isQueuedPremoveSq || isLastMove || isSelected) && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        backgroundColor: markBg
                          ? markBg
                          : isQueuedPremoveSq
                            ? 'rgba(218, 68, 63, 0.46)'
                            : isSelected
                              ? isPremovePhase
                                ? 'rgba(218, 68, 63, 0.36)'
                                : 'rgba(129, 182, 76, 0.50)'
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
                          'radial-gradient(circle, rgba(202,52,49,0.92) 0%, rgba(202,52,49,0.45) 55%, transparent 80%)',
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
                  {piece && !isBeingDragged && (
                    <div
                      className={`relative z-10 w-[88%] h-[88%] transition-transform duration-100 pointer-events-none ${
                        (interactive && piece.color === turn) ||
                        (isPremovePhase && piece.color === premoveColor)
                          ? 'sm:group-hover:scale-[1.05]'
                          : ''
                      }`}
                    >
                      <ChessPiece pieceKey={`${piece.color}${piece.type}`} pieceStyle={pieceStyle} />
                    </div>
                  )}

                  {/* Legal / Premove Destination Indicators */}
                  {isLegalTarget && !isCaptureTarget && (
                    <div
                      className={`absolute z-20 w-[28%] h-[28%] rounded-full pointer-events-none ${
                        isPremovePhase ? 'bg-[#D94540]/45' : 'bg-black/28'
                      }`}
                    />
                  )}
                  {isLegalTarget && isCaptureTarget && (
                    <div
                      className={`absolute z-20 inset-[6%] rounded-full border-[4px] sm:border-[5px] pointer-events-none ${
                        isPremovePhase ? 'border-[#D94540]/55' : 'border-black/28'
                      }`}
                    />
                  )}

                  {/* Animated Move Classification Badge */}
                  {showBadge && classification && (
                    <div className="absolute top-[3%] right-[3%] w-[30%] h-[30%] max-w-[18px] max-h-[18px] min-w-[12px] min-h-[12px] z-30 pointer-events-none">
                      <ClassificationBadge
                        classification={classification}
                        size="board"
                        animate
                        animateKey={`${lastMove?.from}-${lastMove?.to}-${fen}`}
                      />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* SVG Arrows Overlay */}
        {combinedArrows.length > 0 && (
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
                <polygon points="0 0, 4 2, 0 4" fill="rgba(129, 182, 76, 0.92)" />
              </marker>
              <marker
                id="arrow-amber"
                markerWidth="4"
                markerHeight="4"
                refX="2.4"
                refY="2"
                orient="auto"
              >
                <polygon points="0 0, 4 2, 0 4" fill="rgba(217, 164, 65, 0.90)" />
              </marker>
              <marker
                id="arrow-sky"
                markerWidth="4"
                markerHeight="4"
                refX="2.4"
                refY="2"
                orient="auto"
              >
                <polygon points="0 0, 4 2, 0 4" fill="rgba(92, 139, 176, 0.90)" />
              </marker>
            </defs>
            {combinedArrows.map((arrow, idx) => {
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
                emerald: 'rgba(129, 182, 76, 0.92)',
                amber: 'rgba(217, 164, 65, 0.90)',
                sky: 'rgba(92, 139, 176, 0.90)',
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

        {/* Chess.com-style Anchored Column Promotion Selector */}
        {pendingPromotion && promotionAnchor && (
          <div
            onClick={() => setPendingPromotion(null)}
            className="absolute inset-0 z-40 bg-black/40 backdrop-blur-[1px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                left: `${promotionAnchor.visualCol * 12.5}%`,
                width: '12.5%',
              }}
              className={`absolute ${
                promotionAnchor.isTopEdge ? 'top-0 rounded-b-lg' : 'bottom-0 rounded-t-lg'
              } bg-[#F3F1EC] shadow-[0_12px_32px_rgba(0,0,0,0.65)] ring-1 ring-black/30 overflow-hidden flex flex-col`}
            >
              {!promotionAnchor.isTopEdge && (
                <button
                  type="button"
                  onClick={() => setPendingPromotion(null)}
                  className="w-full py-1.5 bg-[#2B2823] hover:bg-[#38342E] text-[#DFDCD4] flex items-center justify-center cursor-pointer transition-colors"
                  aria-label="Cancelar coronación"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {promotionAnchor.pieces.map((promo) => {
                const labelMap: Record<typeof promo, string> = {
                  q: 'Coronar Dama',
                  n: 'Coronar Caballo',
                  r: 'Coronar Torre',
                  b: 'Coronar Alfil',
                };
                return (
                  <button
                    key={promo}
                    type="button"
                    aria-label={labelMap[promo]}
                    title={labelMap[promo]}
                    onClick={() => {
                      if (pendingPromotion.isPremove) {
                        onPremoveChange?.({
                          from: pendingPromotion.from,
                          to: pendingPromotion.to,
                          promotion: promo,
                        });
                      } else {
                        onMove?.(pendingPromotion.from, pendingPromotion.to, promo);
                      }
                      setPendingPromotion(null);
                    }}
                    className="w-full aspect-square p-1 flex items-center justify-center hover:bg-[#81B64C]/28 active:bg-[#81B64C]/45 transition-colors cursor-pointer border-b border-black/10 last:border-b-0"
                  >
                    <ChessPiece pieceKey={`${pendingPromotion.color}${promo}`} pieceStyle={pieceStyle} />
                  </button>
                );
              })}

              {promotionAnchor.isTopEdge && (
                <button
                  type="button"
                  onClick={() => setPendingPromotion(null)}
                  className="w-full py-1.5 bg-[#2B2823] hover:bg-[#38342E] text-[#DFDCD4] flex items-center justify-center cursor-pointer transition-colors"
                  aria-label="Cancelar coronación"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Floating Dragged Piece (Touch + Desktop Pointer Drag) */}
      {dragState && dragState.isDragging && (
        <div
          className="fixed pointer-events-none z-50 drop-shadow-[0_12px_18px_rgba(0,0,0,0.65)]"
          style={{
            width: `${squareSizePx * 1.12}px`,
            height: `${squareSizePx * 1.12}px`,
            left: dragState.clientX,
            top: dragState.isTouch ? dragState.clientY - 26 : dragState.clientY,
            transform: 'translate(-50%, -50%)',
          }}
        >
          <ChessPiece pieceKey={dragState.pieceKey} pieceStyle={pieceStyle} />
        </div>
      )}
    </div>
  );
};
