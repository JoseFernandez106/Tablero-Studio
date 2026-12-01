import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  BookOpen,
  Check,
  Copy,
  Cpu,
  Eraser,
  FlipVertical2,
  Grid,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { fetchOpeningExplorer } from '../services/platformApi';
import { stockfishEngine } from '../services/stockfishEngine';
import type { BoardTheme, EngineLine, ExplorerResponse, PieceStyle } from '../types/chess';
import {
  DEFAULT_FEN,
  formatEvalLabel,
  normalizeScoreToWhiteCp,
} from '../utils/chessHelpers';
import { ChessBoard, type BoardArrow } from './ChessBoard';
import { ChessPiece } from './ChessPieces';
import { EvalBar } from './EvalBar';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

const EDITOR_PALETTE: Array<{ key: string; label: string }> = [
  { key: 'wk', label: 'Rey B' },
  { key: 'wq', label: 'Dama B' },
  { key: 'wr', label: 'Torre B' },
  { key: 'wb', label: 'Alfil B' },
  { key: 'wn', label: 'Caballo B' },
  { key: 'wp', label: 'Peón B' },
  { key: 'bk', label: 'Rey N' },
  { key: 'bq', label: 'Dama N' },
  { key: 'br', label: 'Torre N' },
  { key: 'bb', label: 'Alfil N' },
  { key: 'bn', label: 'Caballo N' },
  { key: 'bp', label: 'Peón N' },
];

type PiecePlacementGrid = Record<string, string>; // e.g. { e1: 'wk', e8: 'bk' }

function fenToGrid(fenStr: string): PiecePlacementGrid {
  const boardPart = fenStr.split(' ')[0] || '';
  const rows = boardPart.split('/');
  const map: PiecePlacementGrid = {};
  for (let r = 0; r < 8 && r < rows.length; r++) {
    let f = 0;
    for (const ch of rows[r]) {
      if (/[1-8]/.test(ch)) {
        f += Number(ch);
      } else {
        const isWhite = ch === ch.toUpperCase();
        const key = `${isWhite ? 'w' : 'b'}${ch.toLowerCase()}`;
        if (f < 8) {
          map[`${FILES[f]}${RANKS[r]}`] = key;
          f++;
        }
      }
    }
  }
  return map;
}

function gridToFen(
  grid: PiecePlacementGrid,
  turn: 'w' | 'b',
  castling: { K: boolean; Q: boolean; k: boolean; q: boolean }
): string {
  const rows: string[] = [];
  for (let r = 0; r < 8; r++) {
    let row = '';
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const sq = `${FILES[f]}${RANKS[r]}`;
      const pk = grid[sq];
      if (!pk) {
        empty++;
      } else {
        if (empty > 0) {
          row += String(empty);
          empty = 0;
        }
        const ch = pk[0] === 'w' ? pk[1].toUpperCase() : pk[1].toLowerCase();
        row += ch;
      }
    }
    if (empty > 0) row += String(empty);
    rows.push(row);
  }
  const castlingStr =
    `${castling.K ? 'K' : ''}${castling.Q ? 'Q' : ''}${castling.k ? 'k' : ''}${castling.q ? 'q' : ''}` || '-';
  return `${rows.join('/')} ${turn} ${castlingStr} - 0 1`;
}

interface OpeningExplorerViewProps {
  boardTheme?: BoardTheme;
  pieceStyle?: PieceStyle;
}

export const OpeningExplorerView: React.FC<OpeningExplorerViewProps> = ({
  boardTheme = 'graphite',
  pieceStyle = 'classic',
}) => {
  const [subMode, setSubMode] = useState<'explorer' | 'editor'>('explorer');
  const [fen, setFen] = useState<string>(DEFAULT_FEN);
  const [fenInput, setFenInput] = useState<string>(DEFAULT_FEN);
  const [fenError, setFenError] = useState<string | null>(null);
  const [flipped, setFlipped] = useState<boolean>(false);
  const [historyFens, setHistoryFens] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [copiedFen, setCopiedFen] = useState<boolean>(false);

  // Interactive Board Editor State
  const [editorGrid, setEditorGrid] = useState<PiecePlacementGrid>(() => fenToGrid(DEFAULT_FEN));
  const [selectedBrush, setSelectedBrush] = useState<string>('wq'); // pieceKey or 'erase'
  const [editorTurn, setEditorTurn] = useState<'w' | 'b'>('w');
  const [editorCastling, setEditorCastling] = useState({ K: true, Q: true, k: true, q: true });
  const [editorError, setEditorError] = useState<string | null>(null);

  const [lines, setLines] = useState<EngineLine[]>([]);
  const [thinking, setThinking] = useState<boolean>(false);
  const abortRef = useRef<AbortController | null>(null);

  const [database, setDatabase] = useState<'masters' | 'lichess'>('masters');
  const [explorerData, setExplorerData] = useState<ExplorerResponse | null>(null);
  const [explorerLoading, setExplorerLoading] = useState<boolean>(false);
  const [explorerError, setExplorerError] = useState<string | null>(null);

  useEffect(() => {
    setFenInput(fen);
  }, [fen]);

  useEffect(() => {
    if (subMode === 'editor') return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const timer = window.setTimeout(async () => {
      setThinking(true);
      try {
        const res = await stockfishEngine.evaluatePosition(
          fen,
          15,
          3,
          (progressLines) => {
            if (!controller.signal.aborted) setLines(progressLines);
          },
          controller.signal
        );
        if (!controller.signal.aborted) {
          setLines(res.lines);
          setThinking(false);
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') setThinking(false);
      }
    }, 100);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [fen, subMode]);

  useEffect(() => {
    if (subMode === 'editor') return;
    let cancelled = false;
    setExplorerLoading(true);
    setExplorerError(null);

    fetchOpeningExplorer(fen, database)
      .then((data) => {
        if (!cancelled) {
          setExplorerData(data);
          setExplorerLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setExplorerError((err as Error).message);
          setExplorerLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [fen, database, subMode]);

  const handleBoardMove = (from: string, to: string, promotion?: string): boolean => {
    const chess = new Chess(fen);
    try {
      const m = chess.move({ from, to, promotion: promotion || 'q' });
      if (!m) return false;
      setHistoryFens((prev) => [...prev, fen]);
      setLastMove({ from, to });
      setFen(chess.fen());
      return true;
    } catch {
      return false;
    }
  };

  const handleExplorerMoveClick = (uci: string) => {
    if (uci.length < 4) return;
    handleBoardMove(uci.slice(0, 2), uci.slice(2, 4), uci[4]);
  };

  const handleLoadFen = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const test = new Chess(fenInput.trim());
      setFenError(null);
      setHistoryFens((prev) => [...prev, fen]);
      setLastMove(null);
      setFen(test.fen());
      setEditorGrid(fenToGrid(test.fen()));
    } catch {
      setFenError('FEN inválido. Verifica las piezas, ambos reyes, turno y enroques.');
    }
  };

  const handleCopyFen = () => {
    const target =
      subMode === 'editor' ? gridToFen(editorGrid, editorTurn, editorCastling) : fen;
    void navigator.clipboard?.writeText(target);
    setCopiedFen(true);
    window.setTimeout(() => setCopiedFen(false), 1800);
  };

  const handleEditorSquareClick = (sq: string) => {
    setEditorError(null);
    setEditorGrid((prev) => {
      const next = { ...prev };
      if (selectedBrush === 'erase' || prev[sq] === selectedBrush) {
        delete next[sq];
      } else {
        next[sq] = selectedBrush;
      }
      return next;
    });
  };

  const handleApplyEditedPosition = () => {
    const candidateFen = gridToFen(editorGrid, editorTurn, editorCastling);
    try {
      const validated = new Chess(candidateFen);
      setEditorError(null);
      setHistoryFens((prev) => [...prev, fen]);
      setLastMove(null);
      setFen(validated.fen());
      setSubMode('explorer');
    } catch {
      setEditorError(
        'Posición inválida: asegúrate de colocar exactamente un Rey Blanco y un Rey Negro sin jaque ilegal ni peones en filas 1 u 8.'
      );
    }
  };

  const { evalCp, mate } = useMemo(() => {
    const turn = new Chess(fen).turn();
    const top = lines[0];
    if (!top) return { evalCp: 18, mate: null };
    return {
      evalCp: normalizeScoreToWhiteCp(top.scoreCp, top.mate, turn),
      mate: top.mate !== null ? (turn === 'w' ? top.mate : -top.mate) : null,
    };
  }, [fen, lines]);

  const arrows = useMemo<BoardArrow[]>(() => {
    const uci = lines[0]?.pvUci[0];
    if (!uci || uci.length < 4) return [];
    return [{ from: uci.slice(0, 2), to: uci.slice(2, 4), color: 'emerald' }];
  }, [lines]);

  return (
    <div className="space-y-4">
      {/* Sub-tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubMode('explorer')}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
              subMode === 'explorer'
                ? 'bg-[#81B64C] text-white border-[#81B64C]'
                : 'bg-[#211F1C] text-[#C8C3BA] border-white/[0.08]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Explorador de Aperturas
          </button>
          <button
            type="button"
            onClick={() => {
              setEditorGrid(fenToGrid(fen));
              setSubMode('editor');
            }}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
              subMode === 'editor'
                ? 'bg-[#D9A441] text-[#141310] border-[#D9A441]'
                : 'bg-[#211F1C] text-[#C8C3BA] border-white/[0.08]'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            Editor Libre de Tablero
          </button>
        </div>

        <button
          type="button"
          onClick={handleCopyFen}
          className="min-h-[38px] px-3 rounded-lg bg-[#211F1C] hover:bg-[#2C2925] border border-white/10 text-xs font-semibold text-[#F3F1EC] inline-flex items-center gap-1.5 cursor-pointer"
        >
          {copiedFen ? <Check className="w-3.5 h-3.5 text-[#95C662]" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copiedFen ? 'FEN Copiado' : 'Copiar FEN'}</span>
        </button>
      </div>

      {subMode === 'editor' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6">
            <div className="max-w-[520px] w-full mx-auto">
              <div className="grid grid-cols-8 aspect-square rounded-xl overflow-hidden border-2 border-[#3A3732] select-none">
                {(flipped ? [...RANKS].reverse() : RANKS).map((rank, rIdx) =>
                  (flipped ? [...FILES].reverse() : FILES).map((file, fIdx) => {
                    const sq = `${file}${rank}`;
                    const isLight = (rIdx + fIdx) % 2 === 0;
                    const pieceKey = editorGrid[sq];
                    return (
                      <button
                        key={sq}
                        type="button"
                        onClick={() => handleEditorSquareClick(sq)}
                        className="relative flex items-center justify-center cursor-pointer hover:brightness-110 transition-all"
                        style={{
                          backgroundColor: isLight ? '#EEEED2' : '#769656',
                        }}
                        aria-label={`Editar casilla ${sq}`}
                      >
                        {pieceKey && (
                          <ChessPiece
                            pieceKey={pieceKey}
                            pieceStyle={pieceStyle}
                            className="w-[84%] h-[84%] drop-shadow"
                          />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl bg-[#211F1C] border border-white/[0.08] p-4 space-y-4">
            <div>
              <h2 className="font-display font-bold text-base text-[#F3F1EC]">
                Editor Libre de Posición
              </h2>
              <p className="text-xs text-[#B4B0A8]">
                Elige una pieza (o el borrador) y toca cualquier casilla para construir tu posición o estudiar un final personalizado.
              </p>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {EDITOR_PALETTE.map((item) => {
                const active = selectedBrush === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setSelectedBrush(item.key)}
                    title={item.label}
                    className={`aspect-square rounded-xl border flex items-center justify-center p-1.5 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#81B64C]/25 border-[#81B64C]'
                        : 'bg-[#161512] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <ChessPiece pieceKey={item.key} pieceStyle={pieceStyle} className="w-full h-full" />
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setSelectedBrush('erase')}
                title="Borrar pieza"
                className={`aspect-square rounded-xl border flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
                  selectedBrush === 'erase'
                    ? 'bg-[#CA3431]/25 border-[#CA3431] text-[#F4A5A3]'
                    : 'bg-[#161512] border-white/10 text-[#B4B0A8]'
                }`}
              >
                <Eraser className="w-4 h-4" />
                Borrar
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-[#161512] border border-white/[0.07] space-y-2">
                <span className="text-[11px] font-semibold text-[#B4B0A8]">Turno de juego</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditorTurn('w')}
                    className={`min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer ${
                      editorTurn === 'w' ? 'bg-[#81B64C] text-white' : 'bg-[#26231F] text-[#B4B0A8]'
                    }`}
                  >
                    Blancas
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorTurn('b')}
                    className={`min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer ${
                      editorTurn === 'b' ? 'bg-[#81B64C] text-white' : 'bg-[#26231F] text-[#B4B0A8]'
                    }`}
                  >
                    Negras
                  </button>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#161512] border border-white/[0.07] space-y-2">
                <span className="text-[11px] font-semibold text-[#B4B0A8]">Enroques disponibles</span>
                <div className="grid grid-cols-4 gap-1">
                  {(['K', 'Q', 'k', 'q'] as const).map((flag) => (
                    <button
                      key={flag}
                      type="button"
                      onClick={() =>
                        setEditorCastling((c) => ({ ...c, [flag]: !c[flag] }))
                      }
                      className={`min-h-[34px] rounded-lg text-xs font-mono font-bold cursor-pointer ${
                        editorCastling[flag]
                          ? 'bg-[#D9A441]/25 text-[#E8BC66] border border-[#D9A441]/40'
                          : 'bg-[#26231F] text-[#7D7970]'
                      }`}
                    >
                      {flag === 'K' ? 'O-O B' : flag === 'Q' ? 'O-O-O B' : flag === 'k' ? 'O-O N' : 'O-O-O N'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {editorError && (
              <div className="p-3 rounded-lg bg-[#CA3431]/15 border border-[#CA3431]/35 text-xs text-[#F4D0CE]">
                {editorError}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setEditorGrid({ e1: 'wk', e8: 'bk' })}
                className="min-h-[40px] px-3 rounded-lg bg-[#2C2925] text-xs font-semibold text-[#F3F1EC] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Solo Reyes
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditorGrid(fenToGrid(DEFAULT_FEN));
                  setEditorTurn('w');
                  setEditorCastling({ K: true, Q: true, k: true, q: true });
                }}
                className="min-h-[40px] px-3 rounded-lg bg-[#2C2925] text-xs font-semibold text-[#F3F1EC] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Inicial
              </button>
              <button
                type="button"
                onClick={() => setFlipped((v) => !v)}
                className="min-h-[40px] px-3 rounded-lg bg-[#2C2925] text-xs font-semibold text-[#F3F1EC] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FlipVertical2 className="w-3.5 h-3.5" />
                Voltear
              </button>
              <button
                type="button"
                onClick={handleApplyEditedPosition}
                className="flex-1 min-h-[40px] px-4 rounded-lg bg-[#81B64C] hover:bg-[#93C75D] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Cpu className="w-3.5 h-3.5" />
                Analizar con Stockfish 19
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
          <div className="lg:col-span-6 flex flex-col gap-3">
            <div className="flex items-stretch gap-2 sm:gap-3">
              <EvalBar evalCp={evalCp} mate={mate} flipped={flipped} />
              <div className="flex-1 max-w-[560px] mx-auto">
                <ChessBoard
                  fen={fen}
                  flipped={flipped}
                  theme={boardTheme}
                  pieceStyle={pieceStyle}
                  lastMove={lastMove}
                  arrows={arrows}
                  interactive={true}
                  onMove={handleBoardMove}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#211F1C] border border-white/[0.08]">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={historyFens.length === 0}
                  onClick={() => {
                    if (historyFens.length === 0) return;
                    const prev = historyFens[historyFens.length - 1];
                    setHistoryFens((h) => h.slice(0, -1));
                    setLastMove(null);
                    setFen(prev);
                  }}
                  className="min-h-[42px] sm:min-h-[36px] px-3.5 rounded-md bg-[#2C2925] hover:bg-[#38342F] disabled:opacity-40 text-xs font-medium text-[#F3F1EC] transition-colors cursor-pointer"
                >
                  Retroceder
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHistoryFens([]);
                    setLastMove(null);
                    setFen(DEFAULT_FEN);
                  }}
                  className="min-h-[42px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3.5 rounded-md bg-[#2C2925] hover:bg-[#38342F] text-xs font-medium text-[#F3F1EC] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Inicial</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setFlipped((v) => !v)}
                className="min-h-[42px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3.5 rounded-md bg-[#2C2925] hover:bg-[#38342F] text-xs font-medium text-[#F3F1EC] transition-colors cursor-pointer"
              >
                <FlipVertical2 className="w-3.5 h-3.5" />
                <span>Voltear</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-4">
            <div className="rounded-xl bg-[#211F1C] border border-white/[0.08] p-4 space-y-3">
              <h2 className="font-display font-bold text-base text-[#F3F1EC]">
                Posición y Explorador (FEN)
              </h2>
              <form onSubmit={handleLoadFen} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={fenInput}
                  onChange={(e) => setFenInput(e.target.value)}
                  aria-label="Cadena FEN"
                  className="flex-1 min-h-[42px] px-3 py-2 rounded-lg bg-[#161512] border border-white/12 font-mono text-xs text-[#F3F1EC] focus:outline-none focus:border-[#81B64C]"
                />
                <button
                  type="submit"
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-[#81B64C] hover:bg-[#93C75D] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  Cargar FEN
                </button>
              </form>
              {fenError && <p className="text-xs text-[#F4A5A3]">{fenError}</p>}
            </div>

            <div className="rounded-xl bg-[#211F1C] border border-white/[0.08] p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 font-semibold text-[#F3F1EC]">
                  <Cpu className="w-4 h-4 text-[#95C662]" />
                  <span>Stockfish 19 · Análisis MultiPV (3 Líneas)</span>
                </div>
                {thinking && <span className="text-[#95C662]">Calculando…</span>}
              </div>

              <div className="divide-y divide-white/[0.06]">
                {lines.map((line) => {
                  const turn = new Chess(fen).turn();
                  const cpW = normalizeScoreToWhiteCp(line.scoreCp, line.mate, turn);
                  const mateW = line.mate !== null ? (turn === 'w' ? line.mate : -line.mate) : null;
                  return (
                    <div key={line.multipv} className="py-2 flex items-center gap-3 text-xs">
                      <span className="font-mono tabular-nums font-bold w-14 text-center py-0.5 rounded bg-[#161512] border border-white/10 text-[#95C662] shrink-0">
                        {formatEvalLabel(cpW, mateW)}
                      </span>
                      <span className="font-mono text-[#F3F1EC] truncate flex-1">
                        {line.pvSan.slice(0, 7).join(' ')}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-[#7D7970]">
                        p.{line.depth}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl bg-[#211F1C] border border-white/[0.08] overflow-hidden">
              <div className="p-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3 bg-[#1B1A17]">
                <div className="flex items-center gap-2 min-w-0">
                  <BookOpen className="w-4 h-4 text-[#D9A441] shrink-0" />
                  <div className="min-w-0">
                    <h3 className="text-xs font-semibold text-[#F3F1EC] truncate">
                      Base de Aperturas ({explorerData?.opening?.eco || 'ECO'})
                    </h3>
                    <p className="text-[11px] text-[#B4B0A8] truncate">
                      {explorerData?.opening?.name || 'Mueve piezas en el tablero para explorar teoría'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 p-1 rounded-md bg-[#161512] border border-white/10 shrink-0">
                  <button
                    type="button"
                    onClick={() => setDatabase('masters')}
                    className={`min-h-[34px] px-2.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                      database === 'masters'
                        ? 'bg-[#2B2823] text-[#95C662]'
                        : 'text-[#B4B0A8] hover:text-[#F3F1EC]'
                    }`}
                  >
                    Maestros
                  </button>
                  <button
                    type="button"
                    onClick={() => setDatabase('lichess')}
                    className={`min-h-[34px] px-2.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                      database === 'lichess'
                        ? 'bg-[#2B2823] text-[#95C662]'
                        : 'text-[#B4B0A8] hover:text-[#F3F1EC]'
                    }`}
                  >
                    Comunidad
                  </button>
                </div>
              </div>

              {explorerLoading ? (
                <div className="p-6 text-center text-xs text-[#B4B0A8]">
                  Consultando estadísticas de aperturas…
                </div>
              ) : explorerError ? (
                <div className="p-6 text-center text-xs text-[#B4B0A8]">{explorerError}</div>
              ) : !explorerData || explorerData.moves.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#B4B0A8]">
                  Sin partidas registradas en esta posición de apertura.
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {explorerData.moves.map((m) => {
                    const total = m.white + m.draws + m.black;
                    const wPct = total > 0 ? Math.round((m.white / total) * 100) : 0;
                    const dPct = total > 0 ? Math.round((m.draws / total) * 100) : 0;
                    const bPct = Math.max(0, 100 - wPct - dPct);

                    return (
                      <button
                        key={m.uci}
                        type="button"
                        onClick={() => handleExplorerMoveClick(m.uci)}
                        className="w-full min-h-[44px] px-4 py-2.5 flex items-center gap-3 hover:bg-white/[0.03] transition-colors cursor-pointer text-left"
                      >
                        <span className="font-mono font-semibold text-xs text-[#F3F1EC] w-14 shrink-0">
                          {m.san}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-[#B4B0A8] w-20 shrink-0">
                          {total.toLocaleString('es-ES')} part.
                        </span>
                        <div className="flex-1 h-4 rounded overflow-hidden flex text-[10px] font-mono font-semibold">
                          {wPct > 0 && (
                            <div
                              className="bg-[#EFECE5] text-[#1E1D1A] flex items-center justify-center"
                              style={{ width: `${wPct}%` }}
                            >
                              {wPct >= 14 ? `${wPct}%` : ''}
                            </div>
                          )}
                          {dPct > 0 && (
                            <div
                              className="bg-[#7D7970] text-white flex items-center justify-center"
                              style={{ width: `${dPct}%` }}
                            >
                              {dPct >= 14 ? `${dPct}%` : ''}
                            </div>
                          )}
                          {bPct > 0 && (
                            <div
                              className="bg-[#2C2925] text-[#F3F1EC] flex items-center justify-center border-l border-white/10"
                              style={{ width: `${bPct}%` }}
                            >
                              {bPct >= 14 ? `${bPct}%` : ''}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
