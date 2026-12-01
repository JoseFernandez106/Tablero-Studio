import React, { useEffect, useState } from 'react';
import { ChessPiece } from './ChessPieces';

interface SplashScreenProps {
  onDismiss: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onDismiss }) => {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 980);
    const doneTimer = window.setTimeout(onDismiss, 1300);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onDismiss]);

  return (
    <div
      onClick={onDismiss}
      role="dialog"
      aria-label="Bienvenida a Ajedrez"
      className={`fixed inset-0 z-[70] flex flex-col items-center justify-center bg-[#161512] px-6 cursor-pointer select-none transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="animate-splash-reveal flex flex-col items-center text-center max-w-sm space-y-5">
        <div className="relative w-20 h-20 rounded-2xl bg-[#211F1C] border border-[#81B64C]/45 shadow-[0_18px_48px_rgba(0,0,0,0.6)] flex items-center justify-center">
          <div className="w-13 h-13">
            <ChessPiece pieceKey="wn" pieceStyle="classic" />
          </div>
          <span className="absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full bg-[#2CE0C3] border-2 border-white text-[#0B2D26] font-mono font-bold text-[11px] flex items-center justify-center shadow-md">
            !!
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2">
            <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-[#F3F1EC]">
              Ajedrez
            </h1>
            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#81B64C]/15 text-[#81B64C] border border-[#81B64C]/30">
              v1.0
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#B4B0A8]">
            Duelos Online · Campeones Mundiales · Amenadiel IA · Stockfish 19
          </p>
        </div>

        <div className="w-44 space-y-2">
          <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
            <div className="h-full bg-[#81B64C] rounded-full animate-[pulse_1s_ease-in-out_infinite] w-3/4" />
          </div>
          <p className="text-[11px] text-[#7D7970]">Toca para entrar</p>
        </div>
      </div>
    </div>
  );
};
