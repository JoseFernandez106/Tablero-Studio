import React from 'react';

interface ChessPieceProps {
  pieceKey: string; // e.g., 'wp', 'bk', 'wq'
  className?: string;
}

export const ChessPiece: React.FC<ChessPieceProps> = ({ pieceKey, className = 'w-full h-full' }) => {
  switch (pieceKey) {
    case 'wp':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <path
            d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
            fill="#fff"
            stroke="#18181b"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'bp':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <path
            d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
            fill="#1f2937"
            stroke="#09090b"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'wn':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g fill="none" fillRule="evenodd" stroke="#18181b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M 22,10 C 32.5,11 38.5,18 38,39 L 15,39 C 15,30 25,32.5 23,18" fill="#fff" />
            <path d="M 24,18 C 24.38,20.91 18.45,25.37 16,27 C 13,29 13.18,31.34 11,31 C 9.958,30.06 12.41,27.96 11,28 C 10,28 11.19,29.23 10,30 C 9,30 5.997,31 6,26 C 6,24 12,14 12,14 C 12,14 13.89,12.1 14,10.5 C 13.27,9.506 13.5,8.5 13.5,7.5 C 14.5,6.5 16.5,10 16.5,10 L 18.5,10 C 18.5,10 19.28,8.008 21,7 C 22,7 22,10 22,10" fill="#fff" />
            <circle cx="15" cy="15.5" r="0.5" fill="#18181b" />
            <path d="M 14.933,15.75 A 0.5,1.5 30 1 1 14.067,15.25 A 0.5,1.5 30 1 1 14.933,15.75 z" fill="#18181b" stroke="none" />
          </g>
        </svg>
      );
    case 'bn':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g fill="none" fillRule="evenodd" stroke="#09090b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M 22,10 C 32.5,11 38.5,18 38,39 L 15,39 C 15,30 25,32.5 23,18" fill="#1f2937" />
            <path d="M 24,18 C 24.38,20.91 18.45,25.37 16,27 C 13,29 13.18,31.34 11,31 C 9.958,30.06 12.41,27.96 11,28 C 10,28 11.19,29.23 10,30 C 9,30 5.997,31 6,26 C 6,24 12,14 12,14 C 12,14 13.89,12.1 14,10.5 C 13.27,9.506 13.5,8.5 13.5,7.5 C 14.5,6.5 16.5,10 16.5,10 L 18.5,10 C 18.5,10 19.28,8.008 21,7 C 22,7 22,10 22,10" fill="#1f2937" />
            <circle cx="15" cy="15.5" r="0.8" fill="#e5e7eb" stroke="none" />
            <path d="M 9,23.5 A 0.5,0.5 0 1 1 8,23.5 A 0.5,0.5 0 1 1 9,23.5 z" fill="#e5e7eb" stroke="none" />
            <path d="M 24.55,10.4 L 24.1,11.85 L 24.6,12 C 27.75,13 30.25,14.49 32.5,18.75 C 34.75,23.01 35.75,29.06 35.25,39 L 35.2,39.5 L 37.45,39.5 L 37.5,39 C 38,28.94 36.62,22.15 34.25,17.66 C 31.88,13.17 28.46,11.02 25.06,10.5 L 24.55,10.4 z" fill="#e5e7eb" stroke="none" opacity="0.25" />
          </g>
        </svg>
      );
    case 'wb':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g fill="none" fillRule="evenodd" stroke="#18181b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <g fill="#fff" strokeLinecap="butt">
              <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
              <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
              <path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z" />
            </g>
            <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" strokeLinejoin="miter" />
          </g>
        </svg>
      );
    case 'bb':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g fill="none" fillRule="evenodd" stroke="#09090b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <g fill="#1f2937" strokeLinecap="butt">
              <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
              <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
              <path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z" />
            </g>
            <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke="#e5e7eb" strokeLinejoin="miter" />
          </g>
        </svg>
      );
    case 'wr':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g fill="#fff" fillRule="evenodd" stroke="#18181b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M 9,39 L 36,39 L 36,36 L 9,36 L 9,39 z" strokeLinecap="butt" />
            <path d="M 12,36 L 12,32 L 33,32 L 33,36 L 12,36 z" strokeLinecap="butt" />
            <path d="M 11,14 L 11,9 L 15,9 L 15,11 L 20,11 L 20,9 L 25,9 L 25,11 L 30,11 L 30,9 L 34,9 L 34,14" strokeLinecap="butt" />
            <path d="M 34,14 L 31,17 L 14,17 L 11,14" />
            <path d="M 31,17 L 31,29.5 L 14,29.5 L 14,17" strokeLinecap="butt" strokeLinejoin="miter" />
            <path d="M 31,29.5 L 32.5,32 L 12.5,32 L 14,29.5" />
            <path d="M 11,14 L 34,14" fill="none" strokeLinejoin="miter" />
          </g>
        </svg>
      );
    case 'br':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g fill="#1f2937" fillRule="evenodd" stroke="#09090b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M 9,39 L 36,39 L 36,36 L 9,36 L 9,39 z" strokeLinecap="butt" />
            <path d="M 12.5,32 L 14,29.5 L 31,29.5 L 32.5,32 L 12.5,32 z" strokeLinecap="butt" />
            <path d="M 12,36 L 12,32 L 33,32 L 33,36 L 12,36 z" strokeLinecap="butt" />
            <path d="M 14,29.5 L 14,16.5 L 31,16.5 L 31,29.5 L 14,29.5 z" strokeLinecap="butt" strokeLinejoin="miter" />
            <path d="M 14,16.5 L 11,14 L 34,14 L 31,16.5 L 14,16.5 z" strokeLinecap="butt" />
            <path d="M 11,14 L 11,9 L 15,9 L 15,11 L 20,11 L 20,9 L 25,9 L 25,11 L 30,11 L 30,9 L 34,9 L 34,14 L 11,14 z" strokeLinecap="butt" />
            <path d="M 12,35.5 L 33,35.5 L 33,35.5" fill="none" stroke="#e5e7eb" strokeWidth="1" strokeLinejoin="miter" />
            <path d="M 13,31.5 L 32,31.5" fill="none" stroke="#e5e7eb" strokeWidth="1" strokeLinejoin="miter" />
            <path d="M 14,29.5 L 31,29.5" fill="none" stroke="#e5e7eb" strokeWidth="1" strokeLinejoin="miter" />
            <path d="M 14,16.5 L 31,16.5" fill="none" stroke="#e5e7eb" strokeWidth="1" strokeLinejoin="miter" />
            <path d="M 11,14 L 34,14" fill="none" stroke="#e5e7eb" strokeWidth="1" strokeLinejoin="miter" />
          </g>
        </svg>
      );
    case 'wq':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g fill="#fff" fillRule="evenodd" stroke="#18181b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M 9,26 C 17.5,24.5 30,24.5 36,26 L 38.5,13.5 L 31,25 L 30.7,10.9 L 25.5,24.5 L 22.5,10 L 19.5,24.5 L 14.3,10.9 L 14,25 L 6.5,13.5 L 9,26 z" />
            <path d="M 9,26 C 9,28 10.5,28 11.5,30 C 12.5,31.5 12.5,31 12,33.5 C 10.5,34.5 10.5,36 10.5,36 C 9,37.5 11,38.5 11,38.5 C 17.5,39.5 27.5,39.5 34,38.5 C 34,38.5 35.5,37.5 34,36 C 34,36 34.5,34.5 33,33.5 C 32.5,31 32.5,31.5 33.5,30 C 34.5,28 36,28 36,26 C 27.5,24.5 17.5,24.5 9,26 z" />
            <path d="M 11.5,30 C 15,29 30,29 33.5,30" fill="none" />
            <path d="M 12,33.5 C 18,32.5 27,32.5 33,33.5" fill="none" />
            <circle cx="6" cy="12" r="2.2" />
            <circle cx="14" cy="9" r="2.2" />
            <circle cx="22.5" cy="8" r="2.2" />
            <circle cx="31" cy="9" r="2.2" />
            <circle cx="39" cy="12" r="2.2" />
          </g>
        </svg>
      );
    case 'bq':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g fill="#1f2937" fillRule="evenodd" stroke="#09090b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M 9,26 C 17.5,24.5 30,24.5 36,26 L 38.5,13.5 L 31,25 L 30.7,10.9 L 25.5,24.5 L 22.5,10 L 19.5,24.5 L 14.3,10.9 L 14,25 L 6.5,13.5 L 9,26 z" />
            <path d="M 9,26 C 9,28 10.5,28 11.5,30 C 12.5,31.5 12.5,31 12,33.5 C 10.5,34.5 10.5,36 10.5,36 C 9,37.5 11,38.5 11,38.5 C 17.5,39.5 27.5,39.5 34,38.5 C 34,38.5 35.5,37.5 34,36 C 34,36 34.5,34.5 33,33.5 C 32.5,31 32.5,31.5 33.5,30 C 34.5,28 36,28 36,26 C 27.5,24.5 17.5,24.5 9,26 z" />
            <path d="M 11,38.5 A 35,35 1 0 0 34,38.5" fill="none" stroke="#e5e7eb" strokeWidth="1" />
            <path d="M 11.5,30 C 15,29 30,29 33.5,30" fill="none" stroke="#e5e7eb" strokeWidth="1" />
            <path d="M 12,33.5 C 18,32.5 27,32.5 33,33.5" fill="none" stroke="#e5e7eb" strokeWidth="1" />
            <circle cx="6" cy="12" r="2.2" />
            <circle cx="14" cy="9" r="2.2" />
            <circle cx="22.5" cy="8" r="2.2" />
            <circle cx="31" cy="9" r="2.2" />
            <circle cx="39" cy="12" r="2.2" />
          </g>
        </svg>
      );
    case 'wk':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g fill="none" fillRule="evenodd" stroke="#18181b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M 22.5,11.63 L 22.5,6" />
            <path d="M 20,8 L 25,8" />
            <path d="M 22.5,25 C 22.5,25 27,17.5 25.5,14.5 C 25.5,14.5 24.5,12 22.5,12 C 20.5,12 19.5,14.5 19.5,14.5 C 18,17.5 22.5,25 22.5,25" fill="#fff" />
            <path d="M 11.5,37 C 17,40.5 27,40.5 32.5,37 L 32.5,30 C 32.5,30 41.5,25.5 38.5,19.5 C 34.5,13 25,16 22.5,23.5 L 22.5,27 L 22.5,23.5 C 19,16 9.5,13 6.5,19.5 C 3.5,25.5 11.5,29.5 11.5,29.5 L 11.5,37 z" fill="#fff" />
            <path d="M 11.5,30 C 17,27 27,27 32.5,30" />
            <path d="M 11.5,33.5 C 17,30.5 27,30.5 32.5,33.5" />
            <path d="M 11.5,37 C 17,34 27,34 32.5,37" />
          </g>
        </svg>
      );
    case 'bk':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g fill="none" fillRule="evenodd" stroke="#09090b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M 22.5,11.63 L 22.5,6" />
            <path d="M 22.5,25 C 22.5,25 27,17.5 25.5,14.5 C 25.5,14.5 24.5,12 22.5,12 C 20.5,12 19.5,14.5 19.5,14.5 C 18,17.5 22.5,25 22.5,25" fill="#1f2937" />
            <path d="M 11.5,37 C 17,40.5 27,40.5 32.5,37 L 32.5,30 C 32.5,30 41.5,25.5 38.5,19.5 C 34.5,13 25,16 22.5,23.5 L 22.5,27 L 22.5,23.5 C 19,16 9.5,13 6.5,19.5 C 3.5,25.5 11.5,29.5 11.5,29.5 L 11.5,37 z" fill="#1f2937" />
            <path d="M 20,8 L 25,8" />
            <path d="M 32,29.5 C 32,29.5 40.5,25.5 38.03,19.85 C 34.15,14 25,18 22.5,24.5 L 22.51,26.6 L 22.5,24.5 C 20,18 9.906,14 6.997,19.85 C 4.5,25.5 11.85,28.85 11.85,28.85" stroke="#e5e7eb" strokeWidth="1" />
            <path d="M 11.5,30 C 17,27 27,27 32.5,30" stroke="#e5e7eb" strokeWidth="1" />
            <path d="M 11.5,33.5 C 17,30.5 27,30.5 32.5,33.5" stroke="#e5e7eb" strokeWidth="1" />
            <path d="M 11.5,37 C 17,34 27,34 32.5,37" stroke="#e5e7eb" strokeWidth="1" />
          </g>
        </svg>
      );
    default:
      return null;
  }
};
