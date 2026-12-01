import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Crown,
  Flame,
  RefreshCw,
  Search,
  Swords,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  fetchLeaderboard,
  makeFriendPairId,
  removeFriendship,
  respondToFriendRequest,
  searchPublicPlayers,
  sendFriendRequest,
} from '../services/cloudService';
import type { FriendshipRecord, PublicProfile, PvpMode } from '../types/chess';
import { FideTitleTag, PlanCrownBadge, PlayerAvatar, getCountryFlag } from './PlayerBadges';
import { PlayerLookupView } from './PlayerLookupView';

interface CommunityRankingViewProps {
  myProfile: PublicProfile | null;
  friendships: FriendshipRecord[];
  onOpenAuth: () => void;
  onChallengeFriend: (target: PublicProfile, mode: PvpMode) => void;
  onLoadPgn: (pgn: string, autoAnalyze?: boolean, flipBoard?: boolean) => void;
}

export const CommunityRankingView: React.FC<CommunityRankingViewProps> = ({
  myProfile,
  friendships,
  onOpenAuth,
  onChallengeFriend,
  onLoadPgn,
}) => {
  const [section, setSection] = useState<'ranking' | 'friends' | 'external'>('ranking');
  const [eloMode, setEloMode] = useState<PvpMode>('blitz');
  const [leaderboard, setLeaderboard] = useState<PublicProfile[]>([]);
  const [loadingRank, setLoadingRank] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PublicProfile[]>([]);
  const [searching, setSearching] = useState(false);

  const [inspectedPlayer, setInspectedPlayer] = useState<PublicProfile | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadRanking = useCallback(async () => {
    if (!myProfile) return;
    setLoadingRank(true);
    try {
      const list = await fetchLeaderboard(eloMode, 50);
      setLeaderboard(list);
    } catch {
      // ignore if offline
    } finally {
      setLoadingRank(false);
    }
  }, [eloMode, myProfile]);

  useEffect(() => {
    void loadRanking();
  }, [loadRanking]);

  const handleSearchPlayers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myProfile) {
      onOpenAuth();
      return;
    }
    setSearching(true);
    try {
      const res = await searchPublicPlayers(searchQuery);
      setSearchResults(res.filter((p) => p.uid !== myProfile.uid));
    } finally {
      setSearching(false);
    }
  };

  const getFriendshipWith = (otherUid: string): FriendshipRecord | undefined => {
    if (!myProfile) return undefined;
    const pairId = makeFriendPairId(myProfile.uid, otherUid);
    return friendships.find((f) => f.id === pairId);
  };

  const handleSendFriendRequest = async (target: PublicProfile) => {
    if (!myProfile) {
      onOpenAuth();
      return;
    }
    try {
      await sendFriendRequest(myProfile, target);
      setNotice(`Solicitud de amistad enviada a ${target.displayName}.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'No se pudo enviar la solicitud.');
    }
  };

  const pendingIncoming = friendships.filter(
    (f) => f.status === 'pending' && myProfile && f.recipientUid === myProfile.uid
  );
  const acceptedFriends = friendships.filter((f) => f.status === 'accepted');

  const getModeEloVal = (p: PublicProfile, m: PvpMode) =>
    m === 'bullet' ? p.eloBullet : m === 'blitz' ? p.eloBlitz : p.eloRapid;

  return (
    <div className="space-y-4">
      {/* Section Header Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#211F1C] border border-white/[0.08] p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSection('ranking')}
            className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
              section === 'ranking'
                ? 'bg-[#D9A441] text-[#171208]'
                : 'text-[#B4B0A8] hover:text-[#F3F1EC] hover:bg-white/[0.05]'
            }`}
          >
            <Trophy className="w-4 h-4" />
            Ranking Global
          </button>

          <button
            type="button"
            onClick={() => setSection('friends')}
            className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 relative ${
              section === 'friends'
                ? 'bg-[#81B64C] text-[#11150D]'
                : 'text-[#B4B0A8] hover:text-[#F3F1EC] hover:bg-white/[0.05]'
            }`}
          >
            <Users className="w-4 h-4" />
            Amigos & Solicitudes
            {pendingIncoming.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#CA3431] text-white text-[10px] font-bold">
                {pendingIncoming.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSection('external')}
            className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
              section === 'external'
                ? 'bg-[#2C2924] text-[#F3F1EC] border border-white/15'
                : 'text-[#B4B0A8] hover:text-[#F3F1EC] hover:bg-white/[0.05]'
            }`}
          >
            <Search className="w-4 h-4" />
            Chess.com / Lichess
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-[#81B64C]/15 border border-[#81B64C]/35 px-3.5 py-2.5 text-xs text-[#C6E89F] flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-[#9D988F]">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* EXTERNAL CHESS.COM / LICHESS LOOKUP */}
      {section === 'external' && (
        <PlayerLookupView
          onSelectGame={(pgn, _player, playedAsBlack) => onLoadPgn(pgn, false, playedAsBlack)}
        />
      )}

      {/* RANKING & FRIENDS REQUIRE SIGN-IN */}
      {section !== 'external' && !myProfile && (
        <div className="rounded-2xl bg-[#211F1C] border border-[#34302A] p-6 text-center space-y-3">
          <Trophy className="w-9 h-9 text-[#D9A441] mx-auto" />
          <h3 className="font-display font-bold text-lg text-[#F3F1EC]">
            Inicia sesión para entrar al Ranking y Comunidad
          </h3>
          <p className="text-xs text-[#B4B0A8] max-w-md mx-auto">
            Crea tu cuenta con Google o Correo, selecciona tu nivel (Principiante, Intermedio,
            Avanzado o Gran Maestro) y compite en Bala, Blitz y Rápidas.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="h-10 px-5 rounded-xl bg-[#81B64C] hover:bg-[#93C85E] text-[#11150D] font-bold text-sm"
          >
            Iniciar Sesión / Crear Cuenta
          </button>
        </div>
      )}

      {/* SECTION 1: GLOBAL LEADERBOARD */}
      {section === 'ranking' && myProfile && (
        <div className="rounded-2xl bg-[#211F1C] border border-white/[0.08] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 bg-[#161512] p-1 rounded-xl border border-white/[0.06]">
              {(['bullet', 'blitz', 'rapid'] as PvpMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setEloMode(m)}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    eloMode === m
                      ? 'bg-[#81B64C] text-[#11150D]'
                      : 'text-[#B4B0A8] hover:text-[#F3F1EC]'
                  }`}
                >
                  {m === 'bullet' ? '⚡ Bala' : m === 'blitz' ? '🔥 Blitz' : '⏱️ Rápidas'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void loadRanking()}
              disabled={loadingRank}
              className="h-8 px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-xs text-[#D2CEC6] inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRank ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          </div>

          <div className="space-y-1.5">
            {leaderboard.length === 0 ? (
              <p className="text-xs text-[#9D988F] text-center py-6">
                {loadingRank ? 'Cargando clasificación…' : 'Todavía no hay jugadores listados.'}
              </p>
            ) : (
              leaderboard.map((p, idx) => {
                const rank = idx + 1;
                const elo = getModeEloVal(p, eloMode);
                const isMe = p.uid === myProfile.uid;
                return (
                  <button
                    key={p.uid}
                    type="button"
                    onClick={() => setInspectedPlayer(p)}
                    className={`w-full text-left flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border transition-colors ${
                      isMe
                        ? 'bg-[#81B64C]/12 border-[#81B64C]/40'
                        : 'bg-[#161512] border-white/[0.05] hover:border-white/[0.15]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-6 text-center font-mono text-xs font-bold shrink-0 ${
                          rank === 1
                            ? 'text-[#F3D27A]'
                            : rank === 2
                              ? 'text-[#D6DCE5]'
                              : rank === 3
                                ? 'text-[#E39E63]'
                                : 'text-[#8F8A80]'
                        }`}
                      >
                        #{rank}
                      </span>
                      <PlayerAvatar avatar={p.avatar} name={p.displayName} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <FideTitleTag title={p.fideTitle} />
                          <span className="text-sm font-semibold text-[#F3F1EC] truncate">
                            {p.displayName}
                          </span>
                          <PlanCrownBadge plan={p.plan} planExpiresAt={p.planExpiresAt} />
                          <span className="text-xs">{getCountryFlag(p.country)}</span>
                        </div>
                        <p className="text-[11px] text-[#9D988F] truncate">
                          @{p.username} · {p.wins}G / {p.draws}E / {p.losses}P
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono font-bold text-sm text-[#D9A441] tabular-nums">
                        {elo}
                      </div>
                      <div className="text-[10px] text-[#7D7970]">Elo</div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SECTION 2: FRIENDS & SEARCH */}
      {section === 'friends' && myProfile && (
        <div className="space-y-4">
          {/* Search Players */}
          <form
            onSubmit={handleSearchPlayers}
            className="rounded-2xl bg-[#211F1C] border border-white/[0.08] p-4 space-y-3"
          >
            <p className="text-xs font-semibold text-[#F3F1EC]">
              Buscar jugadores para agregar o retar
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Escribe @usuario o nombre…"
                className="flex-1 h-10 px-3 rounded-xl bg-[#161512] border border-[#34302A] text-xs text-[#F3F1EC]"
              />
              <button
                type="submit"
                disabled={searching}
                className="h-10 px-4 rounded-xl bg-[#81B64C] text-[#11150D] font-bold text-xs"
              >
                {searching ? 'Buscando…' : 'Buscar'}
              </button>
            </div>

            {searchResults.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {searchResults.map((p) => {
                  const rel = getFriendshipWith(p.uid);
                  return (
                    <div
                      key={p.uid}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#161512] border border-white/[0.06]"
                    >
                      <button
                        type="button"
                        onClick={() => setInspectedPlayer(p)}
                        className="flex items-center gap-2.5 text-left min-w-0"
                      >
                        <PlayerAvatar avatar={p.avatar} name={p.displayName} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 flex-wrap">
                            <FideTitleTag title={p.fideTitle} />
                            <span className="text-xs font-semibold text-[#F3F1EC] truncate">
                              {p.displayName}
                            </span>
                            <PlanCrownBadge plan={p.plan} planExpiresAt={p.planExpiresAt} />
                          </div>
                          <p className="text-[10px] text-[#9D988F]">
                            @{p.username} · Blitz {p.eloBlitz}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!rel ? (
                          <button
                            type="button"
                            onClick={() => void handleSendFriendRequest(p)}
                            className="h-8 px-2.5 rounded-lg bg-[#81B64C]/20 text-[#95C662] text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            Agregar
                          </button>
                        ) : rel.status === 'accepted' ? (
                          <button
                            type="button"
                            onClick={() => onChallengeFriend(p, 'blitz')}
                            className="h-8 px-2.5 rounded-lg bg-[#D9A441] text-[#171208] text-xs font-bold inline-flex items-center gap-1"
                          >
                            <Swords className="w-3.5 h-3.5" />
                            Retar
                          </button>
                        ) : (
                          <span className="text-[10px] text-[#D9A441] px-2">Pendiente</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </form>

          {/* Pending Requests */}
          {pendingIncoming.length > 0 && (
            <div className="rounded-2xl bg-[#252119] border border-[#D9A441]/35 p-4 space-y-2">
              <p className="text-xs font-semibold text-[#E8BC66] flex items-center gap-1.5">
                <Flame className="w-4 h-4" />
                Solicitudes de amistad recibidas ({pendingIncoming.length})
              </p>
              {pendingIncoming.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#161512]"
                >
                  <span className="text-xs font-semibold text-[#F3F1EC]">{req.requesterName}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void respondToFriendRequest(req.id, 'accepted')}
                      className="h-7 px-2.5 rounded-lg bg-[#81B64C] text-[#11150D] text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Aceptar
                    </button>
                    <button
                      type="button"
                      onClick={() => void respondToFriendRequest(req.id, 'declined')}
                      className="h-7 px-2.5 rounded-lg bg-[#CA3431]/20 text-[#E88C88] text-xs font-semibold"
                    >
                      Rechazar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Accepted Friends List */}
          <div className="rounded-2xl bg-[#211F1C] border border-white/[0.08] p-4 space-y-2.5">
            <p className="text-xs font-semibold text-[#F3F1EC] flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-[#81B64C]" />
              Mis Amigos ({acceptedFriends.length})
            </p>
            {acceptedFriends.length === 0 ? (
              <p className="text-xs text-[#9D988F] py-3">
                Aún no tienes amigos agregados. Busca jugadores arriba o tócalos desde el Ranking.
              </p>
            ) : (
              acceptedFriends.map((f) => {
                const otherUid = f.users.find((u) => u !== myProfile.uid) || '';
                const otherName =
                  f.requesterUid === myProfile.uid ? f.recipientName : f.requesterName;
                return (
                  <div
                    key={f.id}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#161512] border border-white/[0.05]"
                  >
                    <span className="text-xs font-semibold text-[#F3F1EC]">{otherName}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const target =
                            leaderboard.find((p) => p.uid === otherUid) ||
                            ({
                              ...myProfile,
                              uid: otherUid,
                              displayName: otherName,
                            } as PublicProfile);
                          onChallengeFriend(target, 'blitz');
                        }}
                        className="h-8 px-2.5 rounded-lg bg-[#81B64C] text-[#11150D] text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Swords className="w-3.5 h-3.5" />
                        Retar Blitz
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeFriendship(f.id)}
                        className="h-8 px-2 rounded-lg bg-white/[0.05] text-[#9D988F] hover:text-[#E88C88] text-[11px]"
                      >
                        Quitar
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* PUBLIC PROFILE INSPECTOR MODAL */}
      {inspectedPlayer && (
        <div
          className="fixed inset-0 z-[65] bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-label="Perfil público"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#211F1C] border border-[#38342D] p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <PlayerAvatar
                  avatar={inspectedPlayer.avatar}
                  name={inspectedPlayer.displayName}
                  size="lg"
                />
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <FideTitleTag title={inspectedPlayer.fideTitle} />
                    <span className="font-display font-bold text-base text-[#F3F1EC]">
                      {inspectedPlayer.displayName}
                    </span>
                    <PlanCrownBadge
                      plan={inspectedPlayer.plan}
                      planExpiresAt={inspectedPlayer.planExpiresAt}
                    />
                    <span>{getCountryFlag(inspectedPlayer.country)}</span>
                  </div>
                  <p className="text-xs text-[#9D988F]">@{inspectedPlayer.username}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedPlayer(null)}
                className="w-8 h-8 rounded-lg bg-white/[0.05] flex items-center justify-center text-[#B4B0A8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {inspectedPlayer.bio && (
              <p className="text-xs text-[#D2CEC6] bg-[#161512] rounded-xl p-2.5 border border-white/[0.05]">
                {inspectedPlayer.bio}
              </p>
            )}

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[#161512] p-2.5">
                <div className="text-[10px] text-[#9D988F]">⚡ Bala</div>
                <div className="font-mono font-bold text-sm text-[#F3F1EC]">
                  {inspectedPlayer.eloBullet}
                </div>
              </div>
              <div className="rounded-xl bg-[#161512] p-2.5">
                <div className="text-[10px] text-[#9D988F]">🔥 Blitz</div>
                <div className="font-mono font-bold text-sm text-[#D9A441]">
                  {inspectedPlayer.eloBlitz}
                </div>
              </div>
              <div className="rounded-xl bg-[#161512] p-2.5">
                <div className="text-[10px] text-[#9D988F]">⏱️ Rápidas</div>
                <div className="font-mono font-bold text-sm text-[#81B64C]">
                  {inspectedPlayer.eloRapid}
                </div>
              </div>
            </div>

            <div className="text-[11px] text-[#B4B0A8] space-y-1">
              <p>
                Apertura favorita:{' '}
                <strong className="text-[#F3F1EC]">{inspectedPlayer.favoriteOpening}</strong>
              </p>
              <p>
                Registro: <strong className="text-[#95C662]">{inspectedPlayer.wins}G</strong> ·{' '}
                <strong>{inspectedPlayer.draws}E</strong> ·{' '}
                <strong className="text-[#E88C88]">{inspectedPlayer.losses}P</strong>
              </p>
            </div>

            {myProfile && inspectedPlayer.uid !== myProfile.uid && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                {!getFriendshipWith(inspectedPlayer.uid) ? (
                  <button
                    type="button"
                    onClick={() => void handleSendFriendRequest(inspectedPlayer)}
                    className="h-10 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-[#F3F1EC] inline-flex items-center justify-center gap-1.5"
                  >
                    <UserPlus className="w-4 h-4" />
                    Agregar Amigo
                  </button>
                ) : (
                  <div className="h-10 rounded-xl bg-white/[0.04] text-xs text-[#95C662] inline-flex items-center justify-center gap-1">
                    <Crown className="w-3.5 h-3.5" />
                    Ya conectados
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const target = inspectedPlayer;
                    setInspectedPlayer(null);
                    onChallengeFriend(target, 'blitz');
                  }}
                  className="h-10 rounded-xl bg-[#81B64C] hover:bg-[#93C85E] text-[#11150D] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Swords className="w-4 h-4" />
                  Retar Blitz
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
