import React from 'react';
import type { MoveClassification } from '../types/chess';
import { CLASSIFICATION_META } from '../utils/chessHelpers';

interface ClassificationBadgeProps {
  classification: MoveClassification;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showTooltip?: boolean;
  animate?: boolean;
  animateKey?: string | number;
}

const SIZE_CLASSES = {
  xs: 'w-4 h-4',
  sm: 'w-[22px] h-[22px]',
  md: 'w-6 h-6',
  lg: 'w-7 h-7',
};

const PALETTE: Record<
  MoveClassification,
  { top: string; bottom: string; rim: string; glow: string; shape: 'squircle' | 'diamond-cut' }
> = {
  brilliant: {
    top: '#3BE3C3',
    bottom: '#148F7B',
    rim: '#093D36',
    glow: 'rgba(59, 227, 195, 0.42)',
    shape: 'diamond-cut',
  },
  great: {
    top: '#6BA7D6',
    bottom: '#376C99',
    rim: '#18334D',
    glow: 'rgba(107, 167, 214, 0.34)',
    shape: 'squircle',
  },
  best: {
    top: '#95CC5E',
    bottom: '#5E912F',
    rim: '#243C11',
    glow: 'rgba(149, 204, 94, 0.34)',
    shape: 'squircle',
  },
  excellent: {
    top: '#A4CB5A',
    bottom: '#6D932A',
    rim: '#2B3B0E',
    glow: 'rgba(164, 203, 90, 0.24)',
    shape: 'squircle',
  },
  good: {
    top: '#9AB27D',
    bottom: '#6B8051',
    rim: '#28311D',
    glow: 'rgba(154, 178, 125, 0.18)',
    shape: 'squircle',
  },
  book: {
    top: '#C79F74',
    bottom: '#8B653E',
    rim: '#382614',
    glow: 'rgba(199, 159, 116, 0.22)',
    shape: 'squircle',
  },
  forced: {
    top: '#A9B6C6',
    bottom: '#6D7B8C',
    rim: '#2B333E',
    glow: 'rgba(169, 182, 198, 0.2)',
    shape: 'squircle',
  },
  inaccuracy: {
    top: '#FBD24D',
    bottom: '#C99616',
    rim: '#4A3304',
    glow: 'rgba(251, 210, 77, 0.3)',
    shape: 'diamond-cut',
  },
  mistake: {
    top: '#F39C3D',
    bottom: '#BA6512',
    rim: '#472204',
    glow: 'rgba(243, 156, 61, 0.32)',
    shape: 'diamond-cut',
  },
  blunder: {
    top: '#E44945',
    bottom: '#A4211F',
    rim: '#420A0A',
    glow: 'rgba(228, 73, 69, 0.42)',
    shape: 'diamond-cut',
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
          <svg viewBox="0 0 24 24" className="w-[74%] h-[74%]" fill="none" aria-hidden="true">
            <path
              d="M18.6 3.5l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6.6-1.5z"
              fill="#FFFFFF"
              opacity="0.95"
            />
            <path
              d="M6.4 5.2h2.9l-.55 9.6H6.95L6.4 5.2zm6.4 0h2.9l-.55 9.6h-1.8l-.55-9.6z"
              fill="#FFFFFF"
            />
            <circle cx="7.85" cy="18.1" r="1.55" fill="#FFFFFF" />
            <circle cx="14.25" cy="18.1" r="1.55" fill="#FFFFFF" />
          </svg>
        );
      case 'great':
        return (
          <svg viewBox="0 0 24 24" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
            <path d="M10.15 4.4h3.7l-.75 10.3h-2.2l-.75-10.3z" fill="#FFFFFF" />
            <circle cx="12" cy="18.3" r="1.8" fill="#FFFFFF" />
          </svg>
        );
      case 'best':
        return (
          <svg viewBox="0 0 24 24" className="w-[70%] h-[70%]" fill="none" aria-hidden="true">
            <path
              d="M12 3.1l2.45 5.25 5.8.78-4.25 4.04 1.04 5.75L12 16.12l-5.04 2.8 1.04-5.75-4.25-4.04 5.8-.78L12 3.1z"
              fill="#FFFFFF"
              stroke="#243C11"
              strokeOpacity="0.28"
              strokeWidth="0.6"
              strokeLinejoin="round"
            />
          </svg>
        );
      case 'excellent':
        return (
          <svg viewBox="0 0 24 24" className="w-[68%] h-[68%]" fill="none" aria-hidden="true">
            <path
              d="M5.4 12.6l4.2 4.3 9-9.4"
              stroke="#FFFFFF"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
      case 'good':
        return (
          <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
            <path
              d="M6.4 12.7l3.7 3.7 7.5-7.9"
              stroke="#FFFFFF"
              strokeWidth="2.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
      case 'book':
        return (
          <svg viewBox="0 0 24 24" className="w-[68%] h-[68%]" fill="none" aria-hidden="true">
            <path
              d="M4.3 6.1c2.5-.75 5.15-.4 7.2 1.05v11.3c-2.05-1.2-4.7-1.45-7.2-.75V6.1zm15.4 0c-2.5-.75-5.15-.4-7.2 1.05v11.3c2.05-1.2 4.7-1.45 7.2-.75V6.1z"
              fill="#FFFFFF"
            />
          </svg>
        );
      case 'inaccuracy':
        return (
          <svg viewBox="0 0 24 24" className="w-[74%] h-[74%]" fill="none" aria-hidden="true">
            <path
              d="M6.2 8.4c0-2 1.65-3.3 3.7-3.3 2.05 0 3.5 1.15 3.5 2.85 0 1.35-.7 2.15-1.95 2.85-.9.55-1.2 1.05-1.2 2.05v.55H8.05v-.8c0-1.4.55-2.3 1.75-3.05.8-.5 1.2-.9 1.2-1.5 0-.7-.5-1.15-1.25-1.15-.8 0-1.35.5-1.45 1.5H6.2zm1.8 7.75h2.45v2.45H8v-2.45zm7.4-11h2.7l-.55 9.1h-1.6l-.55-9.1zm.2 11h2.3v2.45h-2.3v-2.45z"
              fill="#1E1403"
            />
          </svg>
        );
      case 'mistake':
        return (
          <svg viewBox="0 0 24 24" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
            <path
              d="M8.15 8.8c0-2.15 1.75-3.65 3.95-3.65 2.25 0 3.75 1.3 3.75 3.15 0 1.45-.75 2.35-2.05 3.1-1 .6-1.3 1.15-1.3 2.15v.7h-2.35v-.9c0-1.55.6-2.55 1.85-3.35.9-.55 1.3-1 1.3-1.7 0-.8-.6-1.3-1.4-1.3-.9 0-1.45.6-1.55 1.65H8.15zm1.95 8.1h2.65v2.65h-2.65V16.9z"
              fill="#FFFFFF"
            />
          </svg>
        );
      case 'blunder':
        return (
          <svg viewBox="0 0 24 24" className="w-[74%] h-[74%]" fill="none" aria-hidden="true">
            <path
              d="M4.6 8.7c0-1.95 1.55-3.35 3.45-3.35 1.95 0 3.25 1.15 3.25 2.85 0 1.35-.65 2.15-1.75 2.85-.8.5-1.1.95-1.1 1.85v.55H6.5v-.8c0-1.35.5-2.2 1.55-2.9.8-.5 1.15-.9 1.15-1.5 0-.7-.5-1.1-1.15-1.1-.7 0-1.2.5-1.3 1.45H4.6zm1.75 7.45h2.25v2.35H6.35v-2.35zm6.2-7.45c0-1.95 1.55-3.35 3.45-3.35 1.95 0 3.25 1.15 3.25 2.85 0 1.35-.65 2.15-1.75 2.85-.8.5-1.1.95-1.1 1.85v.55h-1.95v-.8c0-1.35.5-2.2 1.55-2.9.8-.5 1.15-.9 1.15-1.5 0-.7-.5-1.1-1.15-1.1-.7 0-1.2.5-1.3 1.45h-2.15zm1.75 7.45h2.25v2.35H14.3v-2.35z"
              fill="#FFFFFF"
            />
          </svg>
        );
      case 'forced':
      default:
        return (
          <svg viewBox="0 0 24 24" className="w-[66%] h-[66%]" fill="none" aria-hidden="true">
            <path
              d="M5 12h12m0 0l-4.5-4.5M17 12l-4.5 4.5"
              stroke="#FFFFFF"
              strokeWidth="2.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
    }
  };

  const radiusClass =
    pal.shape === 'diamond-cut' ? 'rounded-[26%]' : 'rounded-[34%]';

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
      className={`${dimClass} ${radiusClass} ${animClass} relative inline-flex items-center justify-center shrink-0 select-none overflow-hidden`}
      style={{
        background: `linear-gradient(155deg, ${pal.top} 0%, ${pal.bottom} 100%)`,
        boxShadow: `0 2px 6px rgba(0,0,0,0.52), 0 0 10px ${pal.glow}, 0 0 0 1px ${pal.rim}, inset 0 1px 0 rgba(255,255,255,0.45)`,
      }}
      title={showTooltip ? `${meta.label} (${meta.short})` : undefined}
      aria-label={meta.label}
    >
      {/* Specular top bevel sheen */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[44%] bg-gradient-to-b from-white/25 to-transparent"
      />
      <span className="relative z-10 w-full h-full flex items-center justify-center drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]">
        {renderGlyph()}
      </span>
    </span>
  );
};
