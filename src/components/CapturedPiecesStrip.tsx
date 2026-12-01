import React from 'react';
import type { PieceColor } from '../types/chess';
import { ChessPiece } from './ChessPieces';

interface CapturedPiecesStripProps {
  capturedPieces: Array<'q' | 'r' | 'b' | 'n' | 'p'>;
  /** Color of the captured pieces shown (opposite of the player who captured them) */
  capturedPieceColor: PieceColor;
  materialAdvantage?: number;
}

export const CapturedPiecesStrip: React.FC<CapturedPiecesStripProps> = ({
  capturedPieces,
  capturedPieceColor,
  materialAdvantage = 0,
}) => {
  if (capturedPieces.length === 0 && materialAdvantage <= 0) return null;

  return (
    <div className="inline-flex items-center gap-1.5 min-w-0">
      {capturedPieces.length > 0 && (
        <div className="flex items-center -space-x-1.5 pr-0.5">
          {capturedPieces.map((type, idx) => (
            <div
              key={`${type}-${idx}`}
              className="w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.55)]"
            >
              <ChessPiece pieceKey={`${capturedPieceColor}${type}`} />
            </div>
          ))}
        </div>
      )}
      {materialAdvantage > 0 && (
        <span className="font-mono tabular-nums text-[11px] font-semibold text-[#95C662] shrink-0">
          +{materialAdvantage}
        </span>
      )}
    </div>
  );
};
