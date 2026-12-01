import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Copy,
  Flag,
  FlipVertical2,
  Handshake,
  Loader2,
  MessageCircle,
  Send,
  ShieldAlert,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  PVP_TIME_CONTROLS,
  cancelWaitingMatch,
  createPvpMatch,
  findAndJoinWaitingMatch,
  getModeElo,
  joinPvpMatchByCode,
  joinPvpMatchById,
  recordPvpOutcomeAndFairPlay,
  saveCloudGame,
  subscribePvpMatch,
  updatePvpMatchState,
} from '../services/cloudService';
import { evaluatePvpFairPlay } from '../services/fairPlay';
import type {
  PieceColor,
  PublicProfile,
  PvpMatchRecord,
  PvpMode,
  UserPreferences,
  UserPrivate,
} from '../types/chess';
import {
  DEFAULT_FEN,
  detectOpeningFromMoves,
  getBoardMaterial,
  getCapturedPieces,
  playChessSound,
  triggerHaptic,
} from '../utils/chessHelpers';
import { CapturedPiecesStrip } from './CapturedPiecesStrip';
import { ChessBoard, type QueuedPremove } from './ChessBoard';

interface OnlinePvPViewProps {
  profile: PublicProfile | null;
  priv: UserPrivate | null;
  preferences: UserPreferences;
  incomingInvites: PvpMatchRecord[];
  pendingFriendChallenge?: { target: PublicProfile; mode: PvpMode } | null;
  onClearFriendChallenge: () => void;
  onOpenAuth: () => void;
  onStartAppeal: () => void;
  onSendGameToAnalyzer: (pgn: string, playedAsBlack: boolean) => void;
}

const QUICK_REACTIONS = ['¡Buena jugada!', '¡Buena partida!', '¡Gracias!', '¡Suerte!'];

function formatMsClock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export const OnlinePvPView: React.FC<OnlinePvPViewProps> = ({
  profile,
  priv,
  preferences,
  incomingInvites,
  pendingFriendChallenge,
  onClearFriendChallenge,
  onOpenAuth,
  onStartAppeal,
  onSendGameToAnalyzer,
}) => {
  const [selectedMode, setSelectedMode] = useState<PvpMode>('blitz');
  const [selectedTc, setSelectedTc] = useState<string>('3+2');
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [match, setMatch] = useState<PvpMatchRecord | null>(null);
  const [queuedPremove, setQueuedPremove] = useState<QueuedPremove | null>(null);
  const [confirmResign, setConfirmResign] = useState<boolean>(false);
  const [muteReactions, setMuteReactions] = useState<boolean>(false);
  const [manualFlip, setManualFlip] = useState<boolean>(false);

  // Live ticking display clocks
  const [displayWhiteMs, setDisplayWhiteMs] = useState<number>(180_000);
  const [displayBlackMs, setDisplayBlackMs] = useState<number>(180_000);

  // Fair play telemetry for this match
  const tabSwitchesRef = useRef<number>(0);
  const moveDurationsRef = useRef<number[]>([]);
  const turnStartMsRef = useRef<number>(Date.now());
  const processedOutcomeRef = useRef<string | null>(null);

  const [postMatchEloInfo, setPostMatchEloInfo] = useState<{
    newElo: number;
    delta: number;
    autoBanned: boolean;
    fairSummary: string;
  } | null>(null);

  // Pick default time control when mode changes
  useEffect(() => {
    const first = PVP_TIME_CONTROLS[selectedMode][0];
    if (first) setSelectedTc(first.id);
  }, [selectedMode]);

  // Check URL ?reto=CODE parameter once
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const reto = params.get('reto');
    if (reto) {
      setJoinCodeInput(reto.toUpperCase());
    }
  }, []);

  // Handle direct challenge triggered from Friends / Ranking
  useEffect(() => {
    if (!pendingFriendChallenge || !profile || profile.banned) return;
    const { target, mode } = pendingFriendChallenge;
    onClearFriendChallenge();
    const tc = PVP_TIME_CONTROLS[mode][0];
    setBusy(true);
    void createPvpMatch({
      profile,
      mode,
      timeControl: tc.id,
      baseMs: tc.baseMs,
      invitedUid: target.uid,
    })
      .then((created) => {
        setActiveMatchId(created.id);
        setPostMatchEloInfo(null);
        processedOutcomeRef.current = null;
      })
      .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'Error creando reto.'))
      .finally(() => setBusy(false));
  }, [pendingFriendChallenge, profile, onClearFriendChallenge]);

  // Subscribe to live match document
  useEffect(() => {
    if (!activeMatchId) {
      setMatch(null);
      return;
    }
    const unsub = subscribePvpMatch(activeMatchId, (next) => {
      setMatch(next);
    });
    return () => unsub();
  }, [activeMatchId]);

  const myColor: PieceColor =
    match && profile && match.blackUid === profile.uid ? 'b' : 'w';

  // Track visibility switches during my active turn (anti-cheat)
  useEffect(() => {
    if (!match || match.status !== 'active') return;
    const handleVisibility = () => {
      if (document.hidden && match.turn === myColor) {
        tabSwitchesRef.current += 1;
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [match, myColor]);

  // Mark start of player's thinking time when turn flips to them
  useEffect(() => {
    if (match?.status === 'active' && match.turn === myColor) {
      turnStartMsRef.current = Date.now();
    }
  }, [match?.status, match?.turn, match?.moves?.length, myColor]);

  // Live clock countdown + timeout handling
  useEffect(() => {
    if (!match) return;
    setDisplayWhiteMs(match.whiteTimeMs);
    setDisplayBlackMs(match.blackTimeMs);

    if (match.status !== 'active') return;

    const timer = window.setInterval(() => {
      const elapsed = Math.max(0, Date.now() - match.lastMoveAtMs);
      const liveW = match.turn === 'w' ? Math.max(0, match.whiteTimeMs - elapsed) : match.whiteTimeMs;
      const liveB = match.turn === 'b' ? Math.max(0, match.blackTimeMs - elapsed) : match.blackTimeMs;
      setDisplayWhiteMs(liveW);
      setDisplayBlackMs(liveB);

      if ((liveW <= 0 || liveB <= 0) && profile) {
        const winner: 'w' | 'b' = liveW <= 0 ? 'b' : 'w';
        // Only the participant who claims or owns turn finalizes cleanly
        if ((liveW <= 0 && myColor === 'b') || (liveB <= 0 && myColor === 'w')) {
          void updatePvpMatchState(match.id, {
            whiteTimeMs: liveW,
            blackTimeMs: liveB,
            status: 'finished',
            winner,
            resultReason: 'Tiempo agotado',
          });
        }
      }
    }, 250);

    return () => window.clearInterval(timer);
  }, [match, myColor, profile]);

  // Process finished match once: Elo update + Fair Play evaluation + Cloud History save
  useEffect(() => {
    if (!match || !profile || match.status !== 'finished' || match.winner === 'none') return;
    if (processedOutcomeRef.current === match.id) return;
    processedOutcomeRef.current = match.id;

    const outcome: 'win' | 'draw' | 'loss' =
      match.winner === 'draw' ? 'draw' : match.winner === myColor ? 'win' : 'loss';
    const oppElo = myColor === 'w' ? match.blackElo : match.whiteElo;

    playChessSound(outcome === 'draw' ? 'draw' : 'end', preferences.soundEnabled);

    void (async () => {
      const fair = await evaluatePvpFairPlay({
        pgn: match.pgn,
        playerColor: myColor,
        telemetry: {
          tabSwitches: tabSwitchesRef.current,
          moveDurationsMs: moveDurationsRef.current,
        },
      });

      const res = await recordPvpOutcomeAndFairPlay({
        profile,
        priv,
        mode: match.mode,
        myColor,
        opponentElo: oppElo || 1100,
        outcome,
        suspiciousWin: outcome === 'win' && fair.suspicious,
      });

      const opening = detectOpeningFromMoves(
        match.moves.map((san, idx) => ({
          ply: idx + 1,
          moveNumber: Math.floor(idx / 2) + 1,
          color: idx % 2 === 0 ? 'w' : 'b',
          san,
          uci: '',
          from: '',
          to: '',
          fenBefore: '',
          fenAfter: '',
          flags: '',
        }))
      );

      await saveCloudGame({
        ownerUid: profile.uid,
        whiteUid: match.whiteUid,
        blackUid: match.blackUid,
        whiteName: match.whiteName,
        blackName: match.blackName,
        mode: match.mode,
        timeControl: match.timeControl,
        result: match.winner === 'w' ? '1-0' : match.winner === 'b' ? '0-1' : '1/2-1/2',
        winner: match.winner,
        pgn: match.pgn,
        eco: opening?.eco || '',
        openingName: opening?.name || '',
        accuracyWhite: myColor === 'w' ? fair.accuracy : 75,
        accuracyBlack: myColor === 'b' ? fair.accuracy : 75,
      });

      setPostMatchEloInfo({
        newElo: res.newElo,
        delta: res.delta,
        autoBanned: res.autoBanned,
        fairSummary: fair.summary,
      });
    })();
  }, [match, profile, priv, myColor, preferences.soundEnabled]);

  const resetMatchTelemetry = () => {
    tabSwitchesRef.current = 0;
    moveDurationsRef.current = [];
    processedOutcomeRef.current = null;
    setPostMatchEloInfo(null);
    setConfirmResign(false);
    setQueuedPremove(null);
  };

  const handleQuickSearch = async () => {
    if (!profile) {
      onOpenAuth();
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    resetMatchTelemetry();
    try {
      const joined = await findAndJoinWaitingMatch({
        profile,
        mode: selectedMode,
        timeControl: selectedTc,
      });
      if (joined) {
        setActiveMatchId(joined.id);
        playChessSound('start', preferences.soundEnabled);
        return;
      }
      const tcCfg =
        PVP_TIME_CONTROLS[selectedMode].find((t) => t.id === selectedTc) ||
        PVP_TIME_CONTROLS[selectedMode][0];
      const created = await createPvpMatch({
        profile,
        mode: selectedMode,
        timeControl: tcCfg.id,
        baseMs: tcCfg.baseMs,
      });
      setActiveMatchId(created.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo iniciar búsqueda.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreatePrivateRoom = async () => {
    if (!profile) {
      onOpenAuth();
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    resetMatchTelemetry();
    try {
      const tcCfg =
        PVP_TIME_CONTROLS[selectedMode].find((t) => t.id === selectedTc) ||
        PVP_TIME_CONTROLS[selectedMode][0];
      const created = await createPvpMatch({
        profile,
        mode: selectedMode,
        timeControl: tcCfg.id,
        baseMs: tcCfg.baseMs,
      });
      setActiveMatchId(created.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo crear la sala.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      onOpenAuth();
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    resetMatchTelemetry();
    try {
      const joined = await joinPvpMatchByCode(joinCodeInput, profile);
      setActiveMatchId(joined.id);
      playChessSound('start', preferences.soundEnabled);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo unir con ese código.');
    } finally {
      setBusy(false);
    }
  };

  const handlePlayerMove = useCallback(
    (from: string, to: string, promotion?: string): boolean => {
      if (!match || !profile || match.status !== 'active' || match.turn !== myColor) return false;
      const chess = new Chess(match.fen);
      const played = chess.move({ from, to, promotion: promotion || 'q' });
      if (!played) {
        playChessSound('illegal', preferences.soundEnabled);
        return false;
      }

      const now = Date.now();
      const thinkMs = Math.max(80, now - turnStartMsRef.current);
      moveDurationsRef.current.push(thinkMs);

      const tcList = PVP_TIME_CONTROLS[match.mode];
      const incMs = tcList.find((t) => t.id === match.timeControl)?.incMs || 0;
      const elapsed = Math.max(0, now - match.lastMoveAtMs);

      const nextWhiteMs =
        myColor === 'w' ? Math.max(0, match.whiteTimeMs - elapsed + incMs) : match.whiteTimeMs;
      const nextBlackMs =
        myColor === 'b' ? Math.max(0, match.blackTimeMs - elapsed + incMs) : match.blackTimeMs;

      if (chess.isCheck()) {
        playChessSound('check', preferences.soundEnabled);
        triggerHaptic('check', preferences.hapticsEnabled);
      } else if (played.captured) {
        playChessSound('capture', preferences.soundEnabled);
        triggerHaptic('capture', preferences.hapticsEnabled);
      } else {
        playChessSound('move', preferences.soundEnabled);
        triggerHaptic('move', preferences.hapticsEnabled);
      }

      const nextMoves = [...(match.moves || []), played.san];
      const nextTurn = chess.turn();
      let status: PvpMatchRecord['status'] = 'active';
      let winner: PvpMatchRecord['winner'] = 'none';
      let resultReason = '';

      if (chess.isCheckmate()) {
        status = 'finished';
        winner = myColor;
        resultReason = 'Jaque mate';
      } else if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition()) {
        status = 'finished';
        winner = 'draw';
        resultReason = chess.isStalemate() ? 'Ahogado' : 'Tablas';
      }

      // Build clean PGN string
      const rebuilt = new Chess();
      for (const san of nextMoves) rebuilt.move(san);

      void updatePvpMatchState(match.id, {
        fen: chess.fen(),
        pgn: rebuilt.pgn(),
        moves: nextMoves,
        turn: nextTurn,
        whiteTimeMs: nextWhiteMs,
        blackTimeMs: nextBlackMs,
        lastMoveAtMs: now,
        drawOfferBy: '',
        status,
        winner,
        resultReason,
      });

      return true;
    },
    [match, profile, myColor, preferences.soundEnabled, preferences.hapticsEnabled]
  );

  // Execute queued premove if turn became ours
  useEffect(() => {
    if (
      match &&
      match.status === 'active' &&
      match.turn === myColor &&
      queuedPremove
    ) {
      const pm = queuedPremove;
      setQueuedPremove(null);
      window.setTimeout(() => {
        handlePlayerMove(pm.from, pm.to, pm.promotion);
      }, 60);
    }
  }, [match, myColor, queuedPremove, handlePlayerMove]);

  const materialDiff = useMemo(() => {
    if (!match) return 0;
    const mat = getBoardMaterial(match.fen);
    return mat.white - mat.black;
  }, [match]);

  const capturedMap = useMemo(
    () => getCapturedPieces(match?.fen || DEFAULT_FEN),
    [match?.fen]
  );

  // 1. Not signed in
  if (!profile) {
    return (
      <div className="rounded-2xl bg-[#211F1C] border border-[#34302A] p-6 text-center space-y-3">
        <Swords className="w-10 h-10 text-[#81B64C] mx-auto" />
        <h2 className="font-display font-bold text-xl text-[#F3F1EC]">
          Duelos Online PvP (Bala · Blitz · Rápidas)
        </h2>
        <p className="text-xs text-[#B4B0A8] max-w-md mx-auto">
          Inicia sesión o crea tu cuenta con Google o Correo para jugar partidas online puntuadas,
          subir tu Elo en el Ranking Global y retar a tus amigos.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="h-11 px-5 rounded-xl bg-[#81B64C] hover:bg-[#93C85E] text-[#11150D] font-bold text-sm"
        >
          Iniciar Sesión / Crear Cuenta
        </button>
      </div>
    );
  }

  // 2. Account banned by Fair Play
  if (profile.banned) {
    return (
      <div className="rounded-2xl bg-[#271817] border border-[#CA3431]/50 p-6 text-center space-y-4">
        <ShieldAlert className="w-11 h-11 text-[#E86E6A] mx-auto" />
        <div className="space-y-1.5 max-w-lg mx-auto">
          <h2 className="font-display font-bold text-xl text-[#FFD5D3]">
            Acceso PvP Suspendido por Fair Play
          </h2>
          <p className="text-xs text-[#F2B5B3] leading-relaxed">
            Nuestro sistema anti-trampas detectó 16 victorias seguidas con precisión sobrehumana.
            Si eres un jugador fuerte legítimo, demuestra tu nivel gratuitamente enfrentando a{' '}
            <strong>Bobby Fischer</strong> bajo la supervisión de Amenadiel.
          </p>
        </div>
        <button
          type="button"
          onClick={onStartAppeal}
          className="h-11 px-6 rounded-xl bg-[#D9A441] hover:bg-[#E8B85B] text-[#171208] font-bold text-sm"
        >
          Apelar enfrentando a Bobby Fischer (Gratis)
        </button>
      </div>
    );
  }

  // 3. Waiting Room / Active PvP Match (Zero-Scroll 100dvh)
  if (match) {
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?reto=${match.code}`
        : `Código ${match.code}`;
    const whatsappInviteUrl = `https://wa.me/?text=${encodeURIComponent(
      `¡Te reto a una partida ${match.mode} (${match.timeControl}) en Ajedrez! Entra con el código ${match.code} aquí: ${shareUrl}`
    )}`;
    const telegramInviteUrl = `https://t.me/share/url?url=${encodeURIComponent(
      shareUrl
    )}&text=${encodeURIComponent(`¡Te reto en Ajedrez! Código de sala: ${match.code}`)}`;

    if (match.status === 'waiting') {
      return (
        <div className="rounded-2xl bg-[#211F1C] border border-[#38342D] p-5 max-w-lg mx-auto text-center space-y-4">
          <Loader2 className="w-9 h-9 text-[#81B64C] animate-spin mx-auto" />
          <div className="space-y-1">
            <h3 className="font-display font-bold text-lg text-[#F3F1EC]">
              Esperando rival · {match.mode.toUpperCase()} ({match.timeControl})
            </h3>
            <p className="text-xs text-[#B4B0A8]">
              Comparte este código o enlace con un amigo por WhatsApp o Telegram:
            </p>
          </div>

          <div className="flex items-center justify-center gap-2">
            <span className="px-4 py-2 rounded-xl bg-[#161512] border border-[#D9A441]/40 font-mono font-bold text-xl tracking-widest text-[#F3D27A]">
              {match.code}
            </span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(match.code);
                setCopiedCode(true);
                window.setTimeout(() => setCopiedCode(false), 1500);
              }}
              className="h-11 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-[#F3F1EC] inline-flex items-center gap-1"
            >
              <Copy className="w-4 h-4" />
              {copiedCode ? 'Copiado' : 'Copiar'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <a
              href={whatsappInviteUrl}
              target="_blank"
              rel="noreferrer"
              className="h-10 px-3 rounded-xl bg-[#1D3B28] hover:bg-[#244B32] border border-[#4CD97B]/35 text-[#D8FFE6] text-xs font-semibold inline-flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-4 h-4" />
              Retar por WhatsApp
            </a>
            <a
              href={telegramInviteUrl}
              target="_blank"
              rel="noreferrer"
              className="h-10 px-3 rounded-xl bg-[#172D42] hover:bg-[#1E3B56] border border-[#54A9EB]/35 text-[#DDF0FF] text-xs font-semibold inline-flex items-center justify-center gap-2"
            >
              <Send className="w-4 h-4" />
              Retar por Telegram
            </a>
          </div>

          <button
            type="button"
            onClick={async () => {
              await cancelWaitingMatch(match.id);
              setActiveMatchId(null);
            }}
            className="h-9 px-4 rounded-xl bg-[#CA3431]/15 text-[#E88C88] text-xs font-semibold"
          >
            Cancelar Sala
          </button>
        </div>
      );
    }

    const oppName = myColor === 'w' ? match.blackName : match.whiteName;
    const oppElo = myColor === 'w' ? match.blackElo : match.whiteElo;
    const myName = myColor === 'w' ? match.whiteName : match.blackName;
    const myElo = myColor === 'w' ? match.whiteElo : match.blackElo;
    const boardFlipped = manualFlip ? myColor === 'w' : myColor === 'b';
    const topColor: PieceColor = boardFlipped ? 'w' : 'b';
    const bottomColor: PieceColor = boardFlipped ? 'b' : 'w';
    const topName = topColor === myColor ? myName : oppName;
    const topElo = topColor === myColor ? myElo : oppElo;
    const bottomName = bottomColor === myColor ? myName : oppName;
    const bottomElo = bottomColor === myColor ? myElo : oppElo;

    const topClock = topColor === 'w' ? displayWhiteMs : displayBlackMs;
    const bottomClock = bottomColor === 'w' ? displayWhiteMs : displayBlackMs;
    const pendingDrawFromOpp = Boolean(match.drawOfferBy && match.drawOfferBy !== profile.uid);

    return (
      <div className="flex flex-col items-center justify-between gap-2 min-h-[calc(100dvh-135px)] max-w-3xl mx-auto">
        {/* Top Player Bar + Clock */}
        <div className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#211F1C] border border-white/[0.08]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#F3F1EC] truncate">{topName}</span>
              <span className="text-[11px] font-mono text-[#D9A441]">{topElo}</span>
            </div>
            <CapturedPiecesStrip
              capturedPieces={
                topColor === 'w' ? capturedMap.capturedByWhite : capturedMap.capturedByBlack
              }
              capturedPieceColor={topColor === 'w' ? 'b' : 'w'}
              materialAdvantage={
                topColor === 'w' && materialDiff > 0
                  ? materialDiff
                  : topColor === 'b' && materialDiff < 0
                    ? -materialDiff
                    : 0
              }
            />
          </div>
          <div
            className={`px-3 py-1 rounded-lg font-mono font-bold text-sm tabular-nums ${
              match.status === 'active' && match.turn === topColor
                ? 'bg-[#F3F1EC] text-[#161512]'
                : 'bg-[#161512] text-[#9D988F]'
            }`}
          >
            {formatMsClock(topClock)}
          </div>
        </div>

        {/* Reaction Pill */}
        {!muteReactions && match.quickReaction && (
          <div className="px-3 py-1 rounded-full bg-[#2B2822] border border-[#D9A441]/30 text-[11px] text-[#F3D27A]">
            {match.quickReaction}
          </div>
        )}

        {/* Incoming Draw Offer Banner */}
        {pendingDrawFromOpp && match.status === 'active' && (
          <div className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#292318] border border-[#D9A441]/45 text-xs">
            <span className="text-[#F3D27A]">Tu rival ofrece tablas.</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  void updatePvpMatchState(match.id, {
                    status: 'finished',
                    winner: 'draw',
                    resultReason: 'Tablas acordadas',
                    drawOfferBy: '',
                  })
                }
                className="h-7 px-2.5 rounded-lg bg-[#81B64C] text-[#11150D] font-bold"
              >
                Aceptar
              </button>
              <button
                type="button"
                onClick={() => void updatePvpMatchState(match.id, { drawOfferBy: '' })}
                className="h-7 px-2.5 rounded-lg bg-white/[0.08] text-[#F3F1EC]"
              >
                Rechazar
              </button>
            </div>
          </div>
        )}

        {/* Board */}
        <div className="w-full max-w-[440px]">
          <ChessBoard
            fen={match.fen}
            flipped={boardFlipped}
            theme={preferences.boardTheme}
            pieceStyle={preferences.pieceStyle}
            interactive={match.status === 'active' && match.turn === myColor}
            onMove={handlePlayerMove}
            premoveColor={match.status === 'active' ? myColor : null}
            queuedPremove={queuedPremove}
            onPremoveChange={setQueuedPremove}
          />
        </div>

        {/* Bottom Player Bar + Clock */}
        <div className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#211F1C] border border-white/[0.08]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#F3F1EC] truncate">{bottomName}</span>
              <span className="text-[11px] font-mono text-[#81B64C]">{bottomElo}</span>
            </div>
            <CapturedPiecesStrip
              capturedPieces={
                bottomColor === 'w' ? capturedMap.capturedByWhite : capturedMap.capturedByBlack
              }
              capturedPieceColor={bottomColor === 'w' ? 'b' : 'w'}
              materialAdvantage={
                bottomColor === 'w' && materialDiff > 0
                  ? materialDiff
                  : bottomColor === 'b' && materialDiff < 0
                    ? -materialDiff
                    : 0
              }
            />
          </div>
          <div
            className={`px-3 py-1 rounded-lg font-mono font-bold text-sm tabular-nums ${
              match.status === 'active' && match.turn === bottomColor
                ? 'bg-[#81B64C] text-[#11150D]'
                : 'bg-[#161512] text-[#9D988F]'
            }`}
          >
            {formatMsClock(bottomClock)}
          </div>
        </div>

        {/* Controls & Reactions Dock */}
        <div className="w-full flex flex-wrap items-center justify-between gap-2 px-2 py-2 rounded-xl bg-[#1A1815] border border-white/[0.06]">
          <div className="flex items-center gap-1.5">
            {match.status === 'active' ? (
              <>
                <button
                  type="button"
                  onClick={() => void updatePvpMatchState(match.id, { drawOfferBy: profile.uid })}
                  className="h-8 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-xs text-[#D2CEC6] inline-flex items-center gap-1"
                >
                  <Handshake className="w-3.5 h-3.5" />
                  Tablas
                </button>
                {!confirmResign ? (
                  <button
                    type="button"
                    onClick={() => setConfirmResign(true)}
                    className="h-8 px-2.5 rounded-lg bg-[#CA3431]/15 text-xs text-[#E88C88] inline-flex items-center gap-1"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Rendirse
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      void updatePvpMatchState(match.id, {
                        status: 'finished',
                        winner: myColor === 'w' ? 'b' : 'w',
                        resultReason: 'Rendición',
                      })
                    }
                    className="h-8 px-2.5 rounded-lg bg-[#CA3431] text-white text-xs font-bold"
                  >
                    Confirmar
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => setActiveMatchId(null)}
                className="h-8 px-3 rounded-lg bg-[#81B64C] text-[#11150D] text-xs font-bold"
              >
                Volver al Lobby PvP
              </button>
            )}
            <button
              type="button"
              onClick={() => setManualFlip((v) => !v)}
              className="h-8 w-8 rounded-lg bg-white/[0.05] text-[#B4B0A8] inline-flex items-center justify-center"
              aria-label="Voltear tablero"
            >
              <FlipVertical2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto">
            {QUICK_REACTIONS.map((txt) => (
              <button
                key={txt}
                type="button"
                disabled={match.status !== 'active'}
                onClick={() =>
                  void updatePvpMatchState(match.id, {
                    quickReaction: `${profile.displayName}: ${txt}`,
                  })
                }
                className="h-7 px-2 rounded-md bg-white/[0.04] hover:bg-white/[0.1] text-[10px] text-[#C8C3BA] shrink-0"
              >
                {txt}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setMuteReactions((v) => !v)}
              className="h-7 w-7 rounded-md bg-white/[0.04] text-[#9D988F] inline-flex items-center justify-center shrink-0"
              title="Silenciar mensajes rápidos"
            >
              {muteReactions ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Post-Game Result Modal */}
        {match.status === 'finished' && (
          <div className="fixed inset-0 z-[60] bg-black/75 flex items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[#211F1C] border border-[#38342D] p-5 text-center space-y-4 shadow-2xl">
              <Sparkles className="w-8 h-8 text-[#D9A441] mx-auto" />
              <div className="space-y-1">
                <h3 className="font-display font-bold text-xl text-[#F3F1EC]">
                  {match.winner === 'draw'
                    ? '¡Tablas!'
                    : match.winner === myColor
                      ? '¡Victoria Online!'
                      : 'Derrota'}
                </h3>
                <p className="text-xs text-[#B4B0A8]">{match.resultReason}</p>
              </div>

              {postMatchEloInfo && (
                <div className="rounded-xl bg-[#161512] border border-white/[0.08] p-3 space-y-1">
                  <p className="text-xs text-[#9D988F]">
                    Nuevo Elo ({match.mode.toUpperCase()})
                  </p>
                  <p className="font-mono font-bold text-2xl text-[#F3F1EC]">
                    {postMatchEloInfo.newElo}{' '}
                    <span
                      className={`text-sm ${
                        postMatchEloInfo.delta >= 0 ? 'text-[#95C662]' : 'text-[#E88C88]'
                      }`}
                    >
                      ({postMatchEloInfo.delta >= 0 ? `+${postMatchEloInfo.delta}` : postMatchEloInfo.delta})
                    </span>
                  </p>
                  <p className="text-[10px] text-[#8D887F]">{postMatchEloInfo.fairSummary}</p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const pgn = match.pgn || '1. e4';
                    setActiveMatchId(null);
                    onSendGameToAnalyzer(pgn, myColor === 'b');
                  }}
                  className="h-10 rounded-xl bg-[#81B64C] text-[#11150D] font-bold text-xs"
                >
                  Revisar con Amenadiel
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMatchId(null)}
                  className="h-10 rounded-xl bg-white/[0.08] text-[#F3F1EC] font-semibold text-xs"
                >
                  Volver al Lobby
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 4. Online PvP Lobby
  return (
    <div className="space-y-4">
      {/* Direct Incoming Challenges */}
      {incomingInvites.length > 0 && (
        <div className="rounded-2xl bg-[#272219] border border-[#D9A441]/50 p-4 space-y-2">
          <p className="text-xs font-bold text-[#F3D27A] flex items-center gap-1.5">
            <Swords className="w-4 h-4" />
            ¡Tienes retos directos de amigos! ({incomingInvites.length})
          </p>
          {incomingInvites.map((inv) => (
            <div
              key={inv.id}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#161512]"
            >
              <span className="text-xs text-[#F3F1EC]">
                <strong>{inv.whiteName}</strong> ({inv.whiteElo}) te reta en{' '}
                <strong>{inv.mode}</strong> ({inv.timeControl})
              </span>
              <button
                type="button"
                onClick={async () => {
                  resetMatchTelemetry();
                  await joinPvpMatchById(inv.id, profile);
                  setActiveMatchId(inv.id);
                }}
                className="h-8 px-3 rounded-lg bg-[#81B64C] text-[#11150D] text-xs font-bold shrink-0"
              >
                Aceptar Duelo
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Main Matchmaking Card */}
      <div className="rounded-2xl bg-[#211F1C] border border-white/[0.08] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg text-[#F3F1EC] flex items-center gap-2">
              <Swords className="w-5 h-5 text-[#81B64C]" />
              Duelo Online PvP (Puntuado por Elo)
            </h2>
            <p className="text-xs text-[#B4B0A8]">
              Tu Elo de Bala ({profile.eloBullet}), Blitz ({profile.eloBlitz}) y Rápidas (
              {profile.eloRapid}) sube o baja por separado al ganar o perder aquí.
            </p>
          </div>
        </div>

        {/* Mode Tabs: Bullet / Blitz / Rapid */}
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'bullet', label: '⚡ Bala', elo: profile.eloBullet },
              { id: 'blitz', label: '🔥 Blitz', elo: profile.eloBlitz },
              { id: 'rapid', label: '⏱️ Rápidas', elo: profile.eloRapid },
            ] as Array<{ id: PvpMode; label: string; elo: number }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedMode(m.id)}
              className={`p-3 rounded-xl border text-left transition-all ${
                selectedMode === m.id
                  ? 'bg-[#81B64C]/18 border-[#81B64C] text-[#F3F1EC]'
                  : 'bg-[#161512] border-white/[0.06] text-[#B4B0A8]'
              }`}
            >
              <div className="font-semibold text-sm">{m.label}</div>
              <div className="font-mono text-xs text-[#D9A441] mt-0.5">{m.elo} Elo</div>
            </button>
          ))}
        </div>

        {/* Time Control Options */}
        <div className="flex flex-wrap gap-2">
          {PVP_TIME_CONTROLS[selectedMode].map((tc) => (
            <button
              key={tc.id}
              type="button"
              onClick={() => setSelectedTc(tc.id)}
              className={`h-9 px-3.5 rounded-xl text-xs font-mono font-semibold border transition-colors ${
                selectedTc === tc.id
                  ? 'bg-[#D9A441] border-[#D9A441] text-[#171208]'
                  : 'bg-[#161512] border-white/[0.08] text-[#D2CEC6]'
              }`}
            >
              {tc.label}
            </button>
          ))}
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-[#CA3431]/15 border border-[#CA3431]/35 p-3 text-xs text-[#E88C88] flex items-center justify-between">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Primary Play Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleQuickSearch()}
            className="h-12 rounded-xl bg-[#81B64C] hover:bg-[#93C85E] disabled:opacity-50 text-[#11150D] font-bold text-sm flex items-center justify-center gap-2 shadow-lg"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Swords className="w-4 h-4" />}
            Buscar Rival Online
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleCreatePrivateRoom()}
            className="h-12 rounded-xl bg-[#2A2620] hover:bg-[#342F28] border border-white/[0.1] text-[#F3F1EC] font-semibold text-sm flex items-center justify-center gap-2"
          >
            Crear Sala para WhatsApp / Telegram
          </button>
        </div>

        {/* Join by Code */}
        <form onSubmit={handleJoinByCode} className="flex gap-2 pt-1">
          <input
            type="text"
            value={joinCodeInput}
            onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
            placeholder="¿Te pasaron un código de sala? Ej. K7M4P2"
            className="flex-1 h-10 px-3 rounded-xl bg-[#161512] border border-[#34302A] text-xs font-mono text-[#F3F1EC] uppercase"
          />
          <button
            type="submit"
            disabled={busy || !joinCodeInput.trim()}
            className="h-10 px-4 rounded-xl bg-[#D9A441] disabled:opacity-50 text-[#171208] font-bold text-xs"
          >
            Entrar
          </button>
        </form>
      </div>
    </div>
  );
};
