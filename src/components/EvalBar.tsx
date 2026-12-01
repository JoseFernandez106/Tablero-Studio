import React from 'react';
import { cpToWinPercent, formatEvalLabel } from '../utils/chessHelpers';

interface EvalBarProps {
  evalCp: number;
  mate: number | null;
  flipped: boolean;
}

export const EvalBar: React.FC<EvalBarProps> = ({ evalCp, mate, flipped }) => {
  const winPct = mate !== null ? (mate > 0 ? 100 : 0) : cpToWinPercent(evalCp);
  // White fills from bottom when not flipped, or from top when flipped
  const whiteScale = Math.max(0.03, Math.min(0.97, winPct / 100));
  const label = formatEvalLabel(evalCp, mate);
  const whiteAdvantage = mate !== null ? mate > 0 : evalCp >= 0;

  return (
    <div
      className="relative flex flex-col w-7 sm:w-8 shrink-0 rounded-md overflow-hidden border border-white/10 bg-[#1B1E24] select-none"
      aria-label={`Evaluación Stockfish: ${label}`}
    >
      {/* Black background fills entire bar; white bar scales smoothly via transform */}
      <div
        className={`absolute inset-x-0 ${flipped ? 'top-0 origin-top' : 'bottom-0 origin-bottom'} h-full bg-[#F1F5F9] transition-transform duration-200 ease-out`}
        style={{ transform: `scaleY(${whiteScale})` }}
      />

      {/* Numeric Score Label */}
      <span
        className={`relative z-10 w-full text-center font-mono tabular-nums text-[10px] font-semibold tracking-tight py-1.5 ${
          whiteAdvantage
            ? flipped
              ? 'text-slate-900 mt-0'
              : 'text-slate-900 mt-auto'
            : flipped
              ? 'text-slate-100 mt-auto'
              : 'text-slate-100 mt-0'
        }`}
      >
        {label}
      </span>
    </div>
  );
};
