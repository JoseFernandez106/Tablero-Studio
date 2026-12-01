import React from 'react';
import { Crown, Sparkles } from 'lucide-react';
import type { FideTitle, SubscriptionPlan } from '../types/chess';

export const COUNTRY_OPTIONS = [
  { code: 'CO', label: 'Colombia', flag: '🇨🇴' },
  { code: 'MX', label: 'México', flag: '🇲🇽' },
  { code: 'AR', label: 'Argentina', flag: '🇦🇷' },
  { code: 'ES', label: 'España', flag: '🇪🇸' },
  { code: 'PE', label: 'Perú', flag: '🇵🇪' },
  { code: 'CL', label: 'Chile', flag: '🇨🇱' },
  { code: 'EC', label: 'Ecuador', flag: '🇪🇨' },
  { code: 'VE', label: 'Venezuela', flag: '🇻🇪' },
  { code: 'US', label: 'EE. UU.', flag: '🇺🇸' },
  { code: 'INT', label: 'Internacional', flag: '🌐' },
];

export const AVATAR_OPTIONS = [
  { id: 'king_gold', label: 'Rey Dorado', bg: 'from-[#D9A441] to-[#7D5817]', glyph: '♔' },
  { id: 'knight_emerald', label: 'Caballo Esmeralda', bg: 'from-[#81B64C] to-[#436820]', glyph: '♘' },
  { id: 'queen_crimson', label: 'Dama Carmesí', bg: 'from-[#CA3431] to-[#6E1715]', glyph: '♕' },
  { id: 'rook_slate', label: 'Torre Acero', bg: 'from-[#5C8BB0] to-[#27465E]', glyph: '♖' },
  { id: 'bishop_teal', label: 'Alfil Brillante', bg: 'from-[#26C2A3] to-[#116353]', glyph: '♗' },
  { id: 'pawn_obsidian', label: 'Peón Élite', bg: 'from-[#524E46] to-[#26231F]', glyph: '♙' },
];

export function getCountryFlag(code?: string): string {
  const found = COUNTRY_OPTIONS.find((c) => c.code === code);
  return found ? found.flag : '🌐';
}

export const PlayerAvatar: React.FC<{
  avatar?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}> = ({ avatar = 'king_gold', name = 'Jugador', size = 'md' }) => {
  const dim =
    size === 'xs'
      ? 'w-6 h-6 text-xs'
      : size === 'sm'
        ? 'w-8 h-8 text-sm'
        : size === 'lg'
          ? 'w-14 h-14 text-2xl'
          : 'w-10 h-10 text-lg';

  if (avatar && avatar.startsWith('http')) {
    return (
      <img
        src={avatar}
        alt={name}
        className={`${dim} rounded-xl object-cover border border-[#3B3832] shrink-0`}
        referrerPolicy="no-referrer"
      />
    );
  }

  const preset = AVATAR_OPTIONS.find((a) => a.id === avatar) || AVATAR_OPTIONS[0];
  return (
    <div
      className={`${dim} rounded-xl bg-gradient-to-br ${preset.bg} border border-white/15 flex items-center justify-center font-serif text-white shadow-inner shrink-0 select-none`}
      aria-label={name}
    >
      {preset.glyph}
    </div>
  );
};

export const FideTitleTag: React.FC<{ title?: FideTitle }> = ({ title }) => {
  if (!title || title === 'none') return null;
  return (
    <span
      className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-bold tracking-wide bg-[#8E1D1B] text-[#FFF4E6] border border-[#E65C56]/40 shrink-0"
      title={`Título FIDE verificado: ${title}`}
    >
      {title}
    </span>
  );
};

export const PlanCrownBadge: React.FC<{
  plan?: SubscriptionPlan;
  planExpiresAt?: string;
}> = ({ plan = 'free', planExpiresAt }) => {
  if (plan === 'free') return null;
  if (planExpiresAt) {
    const exp = Date.parse(planExpiresAt);
    if (!Number.isNaN(exp) && exp <= Date.now()) return null;
  }

  if (plan === 'pro_annual') {
    return (
      <span
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-gradient-to-r from-[#D9A441]/25 to-[#26C2A3]/20 text-[#F3D27A] border border-[#D9A441]/55 shrink-0 animate-pulse"
        title="PRO Anual · Corona Imperial"
      >
        <Sparkles className="w-2.5 h-2.5 text-[#2CE0C3]" />
        <Crown className="w-3 h-3 text-[#F3D27A]" />
        PRO+
      </span>
    );
  }

  if (plan === 'pro_monthly') {
    return (
      <span
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#D9A441]/18 text-[#E8BC66] border border-[#D9A441]/45 shrink-0"
        title="PRO Mensual"
      >
        <Crown className="w-3 h-3" />
        PRO
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#5C8BB0]/20 text-[#88BEE8] border border-[#5C8BB0]/45 shrink-0"
      title="Insignia Aura"
    >
      <Crown className="w-3 h-3" />
      Aura
    </span>
  );
};
