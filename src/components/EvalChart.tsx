import React from 'react';
import type { AnalyzedMove } from '../types/chess';
import { CLASSIFICATION_META, cpToWinPercent, formatEvalLabel } from '../utils/chessHelpers';

interface EvalChartProps {
  moves: AnalyzedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

export const EvalChart: React.FC<EvalChartProps> = ({ moves, currentPly, onSelectPly }) => {
  if (moves.length === 0) {
    return (
      <div className="h-28 flex items-center justify-center text-xs text-slate-400 border border-white/10 rounded-lg bg-[#12161E]">
        Ejecuta el análisis con Stockfish 19 para generar la gráfica de ventaja.
      </div>
    );
  }

  const width = 440;
  const height = 112;
  const values = [50, ...moves.map((m) => cpToWinPercent(m.evalAfterCp))];
  const totalPts = values.length;

  const getX = (idx: number) => (idx / Math.max(1, totalPts - 1)) * width;
  const getY = (pct: number) => height - (pct / 100) * height;

  const linePoints = values.map((v, i) => `${getX(i).toFixed(1)},${getY(v).toFixed(1)}`).join(' ');
  const areaPoints = `0,${height} ${linePoints} ${width},${height}`;

  const activeMove = currentPly > 0 ? moves[currentPly - 1] : null;
  const activeX = getX(Math.min(currentPly, totalPts - 1));

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>Curva de ventaja (Blancas / Negras)</span>
        <span className="font-mono tabular-nums text-slate-300">
          {activeMove
            ? `${activeMove.moveNumber}.${activeMove.color === 'b' ? '..' : ''} ${activeMove.san} (${formatEvalLabel(activeMove.evalAfterCp, activeMove.mateAfter)})`
            : 'Posición inicial'}
        </span>
      </div>

      <div className="relative rounded-lg overflow-hidden border border-white/10 bg-[#12161E]">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-24 block cursor-pointer"
          preserveAspectRatio="none"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const targetPly = Math.round(ratio * moves.length);
            onSelectPly(targetPly);
          }}
        >
          {/* 50% Equal line */}
          <line
            x1="0"
            y1={height / 2}
            x2={width}
            y2={height / 2}
            stroke="rgba(148, 163, 184, 0.25)"
            strokeDasharray="4 4"
            strokeWidth="1"
          />

          {/* White Advantage Area */}
          <polygon points={areaPoints} fill="rgba(241, 245, 249, 0.86)" />

          {/* Accent Line */}
          <polyline
            fill="none"
            stroke="#10B981"
            strokeWidth="2"
            points={linePoints}
          />

          {/* Critical Move Markers */}
          {moves.map((m, idx) => {
            if (!['blunder', 'mistake', 'brilliant'].includes(m.classification)) return null;
            const cx = getX(idx + 1);
            const cy = getY(cpToWinPercent(m.evalAfterCp));
            return (
              <circle
                key={m.ply}
                cx={cx}
                cy={cy}
                r="3.5"
                fill={CLASSIFICATION_META[m.classification].color}
                stroke="#0E1116"
                strokeWidth="1"
              />
            );
          })}

          {/* Current Ply Indicator */}
          <line
            x1={activeX}
            y1="0"
            x2={activeX}
            y2={height}
            stroke="#F59E0B"
            strokeWidth="1.5"
          />
        </svg>
      </div>
    </div>
  );
};
