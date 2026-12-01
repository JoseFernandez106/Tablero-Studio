import React from 'react';
import { cpToWinPercent, formatEvalLabel } from '../utils/chessHelpers';

interface EvalBarProps {
  evalCp: number;
  mate: number | null;
  flipped: boolean;
}

export const EvalBar: React.FC<EvalBarProps> = ({ evalCp, mate, flipped }) => {
  const winPct = mate !== null ? (mate > 0 ? 100 : 0) : cpToWinPercent(evalCp);
  const whiteScale = Math.max(0.03, Math.min(0.97, winPct / 100));
  const label = formatEvalLabel(evalCp, mate);
  const whiteAdvantage = mate !== null ? mate > 0 : evalCp >= 0;

  return (
    <div
      className="relative flex flex-col w-6 sm:w-8 shrink-0 rounded-lg overflow-hidden border border-white/15 bg-[#191E26] select-none shadow-inner"
      aria-label={`Evaluación Stockfish: ${label}`}
    >
      {/* White advantage bar */}
      <div
        className={`absolute inset-x-0 ${flipped ? 'top-0 origin-top' : 'bottom-0 origin-bottom'} h-full bg-[#ECEAE4] transition-transform duration-200 ease-out`}
        style={{ transform: `scaleY(${whiteScale})` }}
      />

      {/* Precision center equilibrium line */}
      <div className="absolute inset-x-0 top-1/2 h-[1px] bg-emerald-500/50 z-10 pointer-events-none" />

      {/* Quarter scale ticks */}
      <div className="absolute right-0 top-1/4 w-1.5 h-[1px] bg-slate-500/40 z-10 pointer-events-none" />
      <div className="absolute right-0 top-3/4 w-1.5 h-[1px] bg-slate-500/40 z-10 pointer-events-none" />

      {/* Numeric Score Label */}
      <span
        className={`relative z-20 w-full text-center font-mono tabular-nums text-[9px] sm:text-[10px] font-bold tracking-tight py-1.5 ${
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
