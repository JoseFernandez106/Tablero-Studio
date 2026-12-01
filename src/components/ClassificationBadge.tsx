import React from 'react';
import type { MoveClassification } from '../types/chess';
import { CLASSIFICATION_META } from '../utils/chessHelpers';

interface ClassificationBadgeProps {
  classification: MoveClassification;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'board';
  showTooltip?: boolean;
  animate?: boolean;
  animateKey?: string | number;
}

const SIZE_CLASSES: Record<NonNullable<ClassificationBadgeProps['size']>, string> = {
  xs: 'w-4 h-4',
  sm: 'w-[18px] h-[18px]',
  md: 'w-5 h-5',
  lg: 'w-6 h-6',
  board: 'w-full h-full',
};

const PALETTE: Record<
  MoveClassification,
  { top: string; bottom: string; rim: string; glow: string }
> = {
  brilliant: {
    top: '#2CE0C3',
    bottom: '#139B85',
    rim: '#094339',
    glow: 'rgba(44, 224, 195, 0.45)',
  },
  great: {
    top: '#6BA7D6',
    bottom: '#396F9D',
    rim: '#17324A',
    glow: 'rgba(107, 167, 214, 0.34)',
  },
  best: {
    top: '#95CC5E',
    bottom: '#5C8E2E',
    rim: '#233A0F',
    glow: 'rgba(149, 204, 94, 0.36)',
  },
  excellent: {
    top: '#9FC858',
    bottom: '#678D28',
    rim: '#27380D',
    glow: 'rgba(159, 200, 88, 0.25)',
  },
  good: {
    top: '#9CB282',
    bottom: '#6A7F52',
    rim: '#26301B',
    glow: 'rgba(156, 178, 130, 0.2)',
  },
  book: {
    top: '#C79F74',
    bottom: '#8B653E',
    rim: '#382614',
    glow: 'rgba(199, 159, 116, 0.24)',
  },
  forced: {
    top: '#A9B6C6',
    bottom: '#6D7B8C',
    rim: '#2B333E',
    glow: 'rgba(169, 182, 198, 0.2)',
  },
  inaccuracy: {
    top: '#FBD24D',
    bottom: '#C99616',
    rim: '#4A3304',
    glow: 'rgba(251, 210, 77, 0.32)',
  },
  mistake: {
    top: '#F39C3D',
    bottom: '#BA6512',
    rim: '#472204',
    glow: 'rgba(243, 156, 61, 0.34)',
  },
  blunder: {
    top: '#E54B46',
    bottom: '#A4201E',
    rim: '#420A0A',
    glow: 'rgba(229, 75, 70, 0.44)',
  },
};

export const ClassificationBadge: React.FC<ClassificationBadgeProps> = ({
  classification,
  size = 'sm',
  showTooltip = true,
  animate = false,
  animateKey,
}) => {
  const meta = CLASSIFICATION_META[classification];
  const dimClass = SIZE_CLASSES[size];
  const pal = PALETTE[classification];

  const renderGlyph = () => {
    switch (classification) {
      case 'brilliant':
        return (
          <svg viewBox="0 0 24 24" className="w-[70%] h-[70%]" fill="none" aria-hidden="true">
            <path
              d="M6.6 5.4h2.8l-.5 9.3H7.1l-.5-9.3zm6.4 0h2.8l-.5 9.3h-1.8l-.5-9.3z"
              fill="#FFFFFF"
            />
            <circle cx="8" cy="18.1" r="1.5" fill="#FFFFFF" />
            <circle cx="14.4" cy="18.1" r="1.5" fill="#FFFFFF" />
            <path
              d="M19 3.6l.55 1.35L20.9 5.5l-1.35.55L19 7.4l-.55-1.35L17.1 5.5l1.35-.55L19 3.6z"
              fill="#FFFFFF"
            />
          </svg>
        );
      case 'great':
        return (
          <svg viewBox="0 0 24 24" className="w-[68%] h-[68%]" fill="none" aria-hidden="true">
            <path d="M10.2 4.6h3.6l-.7 10.1h-2.2l-.7-10.1z" fill="#FFFFFF" />
            <circle cx="12" cy="18.2" r="1.75" fill="#FFFFFF" />
          </svg>
        );
      case 'best':
        return (
          <svg viewBox="0 0 24 24" className="w-[64%] h-[64%]" fill="none" aria-hidden="true">
            <path
              d="M12 3.3l2.4 5.1 5.65.76-4.15 3.94 1.02 5.6L12 15.96l-4.92 2.74 1.02-5.6L3.95 9.16l5.65-.76L12 3.3z"
              fill="#FFFFFF"
            />
          </svg>
        );
      case 'excellent':
        return (
          <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
            <path
              d="M5.6 12.6l4.1 4.2 8.7-9.2"
              stroke="#FFFFFF"
              strokeWidth="3.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
      case 'good':
        return (
          <svg viewBox="0 0 24 24" className="w-[58%] h-[58%]" fill="none" aria-hidden="true">
            <path
              d="M6.4 12.7l3.7 3.7 7.5-7.9"
              stroke="#FFFFFF"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
      case 'book':
        return (
          <svg viewBox="0 0 24 24" className="w-[60%] h-[60%]" fill="none" aria-hidden="true">
            <path
              d="M4.6 6.3c2.4-.7 4.9-.35 6.9 1.05v10.9c-2-1.15-4.5-1.4-6.9-.7V6.3zm14.8 0c-2.4-.7-4.9-.35-6.9 1.05v10.9c2-1.15 4.5-1.4 6.9-.7V6.3z"
              fill="#FFFFFF"
            />
          </svg>
        );
      case 'inaccuracy':
        return (
          <svg viewBox="0 0 24 24" className="w-[70%] h-[70%]" fill="none" aria-hidden="true">
            <path
              d="M6.2 8.5c0-1.95 1.6-3.25 3.6-3.25 2 0 3.4 1.15 3.4 2.8 0 1.3-.7 2.1-1.9 2.8-.85.5-1.15 1-1.15 1.95v.55H8.05v-.75c0-1.35.5-2.25 1.7-2.95.75-.5 1.15-.88 1.15-1.45 0-.7-.5-1.12-1.22-1.12-.78 0-1.3.48-1.4 1.45H6.2zm1.85 7.6h2.35v2.35H8.05V16.1zm7.2-10.7h2.65l-.55 8.9h-1.55l-.55-8.9zm.2 10.7h2.25v2.35h-2.25V16.1z"
              fill="#221704"
            />
          </svg>
        );
      case 'mistake':
        return (
          <svg viewBox="0 0 24 24" className="w-[68%] h-[68%]" fill="none" aria-hidden="true">
            <path
              d="M8.25 8.9c0-2.1 1.7-3.55 3.85-3.55 2.2 0 3.65 1.25 3.65 3.05 0 1.45-.75 2.3-2 3.05-.95.55-1.25 1.1-1.25 2.1v.65h-2.3v-.85c0-1.5.58-2.48 1.8-3.25.88-.55 1.25-.98 1.25-1.65 0-.78-.58-1.28-1.36-1.28-.88 0-1.4.58-1.5 1.6H8.25zm1.9 7.85h2.55v2.55h-2.55v-2.55z"
              fill="#FFFFFF"
            />
          </svg>
        );
      case 'blunder':
        return (
          <svg viewBox="0 0 24 24" className="w-[70%] h-[70%]" fill="none" aria-hidden="true">
            <path
              d="M4.7 8.8c0-1.9 1.5-3.25 3.35-3.25 1.9 0 3.15 1.12 3.15 2.78 0 1.32-.62 2.1-1.7 2.78-.78.48-1.08.92-1.08 1.8v.52H6.55v-.76c0-1.32.48-2.14 1.5-2.82.78-.48 1.12-.88 1.12-1.45 0-.68-.48-1.08-1.12-1.08-.68 0-1.16.48-1.26 1.4H4.7zm1.72 7.25h2.18v2.25H6.42v-2.25zm6.1-7.25c0-1.9 1.5-3.25 3.35-3.25 1.9 0 3.15 1.12 3.15 2.78 0 1.32-.62 2.1-1.7 2.78-.78.48-1.08.92-1.08 1.8v.52h-1.88v-.76c0-1.32.48-2.14 1.5-2.82.78-.48 1.12-.88 1.12-1.45 0-.68-.48-1.08-1.12-1.08-.68 0-1.16.48-1.26 1.4h-2.1zm1.7 7.25h2.18v2.25h-2.18v-2.25z"
              fill="#FFFFFF"
            />
          </svg>
        );
      case 'forced':
      default:
        return (
          <svg viewBox="0 0 24 24" className="w-[60%] h-[60%]" fill="none" aria-hidden="true">
            <path
              d="M5.5 12h11.5m0 0l-4.2-4.2M17 12l-4.2 4.2"
              stroke="#FFFFFF"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
    }
  };

  const animClass = !animate
    ? ''
    : classification === 'brilliant'
      ? 'animate-badge-brilliant'
      : classification === 'blunder' || classification === 'mistake' || classification === 'inaccuracy'
        ? 'animate-badge-shake'
        : 'animate-badge-pop';

  return (
    <span
      key={animateKey !== undefined ? `${classification}-${animateKey}` : undefined}
      className={`${dimClass} ${animClass} rounded-full relative inline-flex items-center justify-center shrink-0 select-none overflow-hidden`}
      style={{
        background: `radial-gradient(circle at 32% 28%, ${pal.top} 0%, ${pal.bottom} 88%)`,
        boxShadow: `0 2px 5px rgba(0,0,0,0.58), 0 0 8px ${pal.glow}, 0 0 0 1.5px #FFFFFF, 0 0 0 2.5px ${pal.rim}`,
      }}
      title={showTooltip ? `${meta.label} (${meta.short})` : undefined}
      aria-label={meta.label}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[42%] bg-gradient-to-b from-white/30 to-transparent"
      />
      <span className="relative z-10 w-full h-full flex items-center justify-center drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]">
        {renderGlyph()}
      </span>
    </span>
  );
};
