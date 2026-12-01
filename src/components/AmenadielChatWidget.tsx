import React, { useState } from 'react';
import { Crown, Loader2, Send, Sparkles } from 'lucide-react';
import { askAmenadielAI } from '../services/cloudService';
import type { PieceColor } from '../types/chess';

interface AmenadielChatWidgetProps {
  isPro: boolean;
  isSignedIn: boolean;
  fen: string;
  pgnMoves?: string;
  evalLabel?: string;
  bestMoveSan?: string;
  playerColor?: PieceColor;
  context: 'match' | 'analyzer' | 'appeal' | 'repertoire';
  onOpenPlans?: () => void;
  compact?: boolean;
}

const QUICK_PROMPTS = [
  '¿Cómo gano esta posición?',
  '¿Cuál es mi plan de ataque?',
  '¿Qué debilidad tiene mi rival?',
];

export const AmenadielChatWidget: React.FC<AmenadielChatWidgetProps> = ({
  isPro,
  isSignedIn,
  fen,
  pgnMoves,
  evalLabel,
  bestMoveSan,
  playerColor = 'w',
  context,
  onOpenPlans,
  compact = false,
}) => {
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([
    {
      role: 'assistant',
      text: isPro
        ? 'Soy Amenadiel IA. Pregúntame cómo romper la posición, atacar al rey o ganar este medio juego.'
        : 'En el plan gratuito te doy guía clásica automática. Activa PRO para conversar en vivo con Amenadiel IA y armar planes ganadores.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sendQuestion = async (rawQ: string) => {
    const q = rawQ.trim();
    if (!q || loading) return;
    if (!isSignedIn || !isPro) {
      onOpenPlans?.();
      return;
    }

    setErrorMsg(null);
    const nextHistory = [...messages, { role: 'user' as const, text: q }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const reply = await askAmenadielAI({
        question: q,
        fen,
        pgnMoves,
        evalLabel,
        bestMoveSan,
        playerColor,
        context,
        history: messages.slice(-4),
      });
      setMessages((prev) => [...prev, { role: 'assistant', text: reply }]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo consultar a Amenadiel IA.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-xl bg-[#1A1815] border border-[#34302A] flex flex-col overflow-hidden">
      <div className="px-3 py-2 border-b border-white/[0.06] flex items-center justify-between gap-2 bg-[#211E1A]">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-[#D9A441] shrink-0" />
          <span className="text-xs font-semibold text-[#F3F1EC] truncate">
            Amenadiel IA · Mentalidad Ganadora
          </span>
        </div>
        {!isPro && (
          <button
            type="button"
            onClick={onOpenPlans}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#D9A441]/18 hover:bg-[#D9A441]/30 text-[#E8BC66] border border-[#D9A441]/40 text-[10px] font-semibold shrink-0"
          >
            <Crown className="w-3 h-3" />
            Activar PRO
          </button>
        )}
      </div>

      {/* Scroll-contained inner dialogue */}
      <div
        className={`p-2.5 space-y-2 overflow-y-auto ${compact ? 'max-h-32' : 'max-h-44'}`}
      >
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`text-[11px] leading-relaxed rounded-lg px-2.5 py-1.5 ${
              m.role === 'user'
                ? 'bg-[#81B64C]/18 text-[#E4F0D6] ml-6 border border-[#81B64C]/25'
                : 'bg-[#26231F] text-[#D9D5CD] mr-3 border border-white/[0.06]'
            }`}
          >
            {m.text}
          </div>
        ))}
        {loading && (
          <div className="inline-flex items-center gap-1.5 text-[11px] text-[#D9A441] px-2 py-1">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Amenadiel está calculando un plan ganador…
          </div>
        )}
        {errorMsg && (
          <div className="text-[11px] text-[#E88C88] bg-[#CA3431]/15 border border-[#CA3431]/30 rounded-lg px-2.5 py-1.5">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Quick tactic prompt chips */}
      <div className="px-2.5 pb-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {QUICK_PROMPTS.map((qp) => (
          <button
            key={qp}
            type="button"
            disabled={loading}
            onClick={() => sendQuestion(qp)}
            className="shrink-0 px-2 py-1 rounded-md bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[10px] text-[#C8C3BA] transition-colors"
          >
            {qp}
          </button>
        ))}
      </div>

      {/* Input form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendQuestion(input);
        }}
        className="p-2 border-t border-white/[0.06] flex items-center gap-1.5 bg-[#1E1C18]"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            isPro
              ? 'Pregunta cómo atacar o ganar aquí…'
              : 'Activa PRO para chatear con Amenadiel IA…'
          }
          className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[#141310] border border-[#33302B] text-xs text-[#F3F1EC] placeholder-[#78746C] focus:outline-none focus:border-[#D9A441]/60"
        />
        <button
          type="submit"
          disabled={loading}
          className="h-8 px-2.5 rounded-lg bg-[#81B64C] hover:bg-[#92C85D] disabled:opacity-50 text-[#11150D] font-semibold text-xs inline-flex items-center justify-center shrink-0"
          aria-label="Enviar pregunta a Amenadiel IA"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};
