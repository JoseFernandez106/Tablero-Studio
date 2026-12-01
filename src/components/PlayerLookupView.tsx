import React, { useMemo, useState } from 'react';
import { ArrowRight, Clock, ExternalLink, Search, Trophy, User } from 'lucide-react';
import {
  fetchChessComArchiveGames,
  fetchChessComProfile,
  fetchLichessGames,
  fetchLichessProfile,
} from '../services/platformApi';
import type { PlatformType, RemoteGameItem, RemotePlayerProfile } from '../types/chess';

interface PlayerLookupViewProps {
  onSelectGame: (pgn: string, playerUsername: string, playedAsBlack: boolean) => void;
}

const PRESETS: Record<PlatformType, string[]> = {
  chesscom: ['Hikaru', 'MagnusCarlsen', 'GothamChess', 'ReyEnigma'],
  lichess: ['DrNykterstein', 'EricRosen', 'alireza2003', 'nihalsarin'],
};

function formatArchiveLabel(url: string): string {
  const parts = url.split('/');
  const month = parts.pop();
  const year = parts.pop();
  if (!year || !month) return url;
  return `${year}-${month}`;
}

export const PlayerLookupView: React.FC<PlayerLookupViewProps> = ({ onSelectGame }) => {
  const [platform, setPlatform] = useState<PlatformType>('chesscom');
  const [username, setUsername] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [loadingGames, setLoadingGames] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [profile, setProfile] = useState<RemotePlayerProfile | null>(null);
  const [selectedArchive, setSelectedArchive] = useState<string>('');
  const [lichessPerf, setLichessPerf] = useState<string>('all');
  const [games, setGames] = useState<RemoteGameItem[]>([]);

  const [searchFilter, setSearchFilter] = useState<string>('');
  const [resultFilter, setResultFilter] = useState<'all' | 'win' | 'loss' | 'draw'>('all');

  const handleSearch = async (targetUser?: string, targetPlatform?: PlatformType) => {
    const u = (targetUser ?? username).trim();
    const p = targetPlatform ?? platform;
    if (!u) {
      setError('Escribe un nombre de usuario para buscar.');
      return;
    }

    setLoading(true);
    setError(null);
    setGames([]);
    setProfile(null);

    try {
      if (p === 'chesscom') {
        const prof = await fetchChessComProfile(u);
        setProfile(prof);
        if (prof.archives && prof.archives.length > 0) {
          const latestArchive = prof.archives[0];
          setSelectedArchive(latestArchive);
          setLoadingGames(true);
          const archiveGames = await fetchChessComArchiveGames(latestArchive, prof.username);
          setGames(archiveGames);
        }
      } else {
        const prof = await fetchLichessProfile(u);
        setProfile(prof);
        setLoadingGames(true);
        const recent = await fetchLichessGames(prof.username, lichessPerf, 30);
        setGames(recent);
      }
    } catch (err) {
      setError((err as Error).message || 'No se pudo cargar el perfil del jugador.');
    } finally {
      setLoading(false);
      setLoadingGames(false);
    }
  };

  const handleArchiveChange = async (archiveUrl: string) => {
    if (!profile) return;
    setSelectedArchive(archiveUrl);
    setLoadingGames(true);
    setError(null);
    try {
      const archiveGames = await fetchChessComArchiveGames(archiveUrl, profile.username);
      setGames(archiveGames);
    } catch (err) {
      setError((err as Error).message || 'Error al cargar el archivo mensual.');
    } finally {
      setLoadingGames(false);
    }
  };

  const handleLichessPerfChange = async (perf: string) => {
    setLichessPerf(perf);
    if (!profile || profile.platform !== 'lichess') return;
    setLoadingGames(true);
    setError(null);
    try {
      const recent = await fetchLichessGames(profile.username, perf, 30);
      setGames(recent);
    } catch (err) {
      setError((err as Error).message || 'Error al filtrar partidas de Lichess.');
    } finally {
      setLoadingGames(false);
    }
  };

  const filteredGames = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return games.filter((g) => {
      if (resultFilter === 'win' && g.playerWon !== true) return false;
      if (resultFilter === 'loss' && g.playerWon !== false) return false;
      if (resultFilter === 'draw' && g.playerWon !== null) return false;

      if (!q) return true;
      return (
        g.white.username.toLowerCase().includes(q) ||
        g.black.username.toLowerCase().includes(q) ||
        (g.opening || '').toLowerCase().includes(q) ||
        (g.eco || '').toLowerCase().includes(q)
      );
    });
  }, [games, searchFilter, resultFilter]);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Search Header Card */}
      <div className="rounded-xl bg-[#121720] border border-white/[0.09] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display font-bold text-lg sm:text-xl text-slate-100">
              Historial de Jugadores · Chess.com y Lichess
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
              Busca cualquier cuenta pública y carga sus partidas directamente en Stockfish 19.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:inline-flex items-center p-1 rounded-lg bg-[#0B0E14] border border-white/10 shrink-0">
            <button
              type="button"
              onClick={() => setPlatform('chesscom')}
              className={`min-h-[40px] sm:min-h-[34px] px-4 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                platform === 'chesscom'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Chess.com
            </button>
            <button
              type="button"
              onClick={() => setPlatform('lichess')}
              className={`min-h-[40px] sm:min-h-[34px] px-4 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                platform === 'lichess'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Lichess.org
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSearch();
          }}
          className="flex flex-col sm:flex-row gap-2.5 sm:gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={
                platform === 'chesscom'
                  ? 'Usuario de Chess.com (ej. Hikaru)'
                  : 'Usuario de Lichess (ej. DrNykterstein)'
              }
              className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-lg bg-[#0B0E14] border border-white/15 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] px-6 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {loading ? 'Buscando…' : 'Buscar Partidas'}
          </button>
        </form>

        <div className="flex items-center gap-3 flex-wrap text-xs text-slate-400">
          <span>Ejemplos rápidos:</span>
          {PRESETS[platform].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setUsername(preset);
                handleSearch(preset, platform);
              }}
              className="py-1 text-slate-300 hover:text-emerald-400 underline underline-offset-4 transition-colors cursor-pointer"
            >
              {preset}
            </button>
          ))}
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
            {error}
          </div>
        )}
      </div>

      {/* Player Profile & Ratings Strip */}
      {profile && (
        <div className="rounded-xl bg-[#121720] border border-white/[0.09] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {profile.avatar ? (
              <img
                src={profile.avatar}
                alt={`Avatar de ${profile.username}`}
                referrerPolicy="no-referrer"
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-lg object-cover border border-white/10 bg-[#0B0E14]"
              />
            ) : (
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-lg bg-[#0B0E14] border border-white/10 flex items-center justify-center text-slate-400">
                <User className="w-6 h-6" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {profile.title && (
                  <span className="font-mono text-xs font-bold text-amber-400">
                    {profile.title}
                  </span>
                )}
                <h2 className="font-display font-bold text-base sm:text-lg text-slate-100 truncate">
                  {profile.username}
                </h2>
                <a
                  href={profile.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-slate-400 hover:text-emerald-400 transition-colors p-1"
                  aria-label="Abrir perfil externo"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
              <p className="text-xs text-slate-400 mt-0.5 truncate">
                {[
                  profile.platform === 'chesscom' ? 'Chess.com' : 'Lichess.org',
                  profile.name,
                  profile.country,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            {[
              { label: 'Rápidas', value: profile.ratings.rapid },
              { label: 'Blitz', value: profile.ratings.blitz },
              { label: 'Bullet', value: profile.ratings.bullet },
              { label: 'Diarias', value: profile.ratings.daily },
            ].map((stat) => (
              <div
                key={stat.label}
                className="px-3.5 py-2.5 rounded-lg bg-[#0B0E14] border border-white/[0.08] min-w-[92px]"
              >
                <div className="text-[11px] text-slate-400">{stat.label}</div>
                <div className="font-mono tabular-nums text-base font-bold text-slate-100 mt-0.5">
                  {stat.value ?? '—'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Games List Section */}
      {profile && (
        <div className="rounded-xl bg-[#121720] border border-white/[0.09] overflow-hidden">
          <div className="p-3.5 sm:p-4 border-b border-white/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#0E131B]">
            <div className="flex items-center gap-2.5 flex-wrap">
              {profile.platform === 'chesscom' && profile.archives && profile.archives.length > 0 && (
                <div className="flex items-center gap-2">
                  <label htmlFor="archive-select" className="text-xs text-slate-400">
                    Mes:
                  </label>
                  <select
                    id="archive-select"
                    value={selectedArchive}
                    onChange={(e) => handleArchiveChange(e.target.value)}
                    className="min-h-[38px] bg-[#0B0E14] text-xs font-mono text-slate-200 border border-white/10 rounded-md px-2.5 focus:outline-none focus:border-emerald-500"
                  >
                    {profile.archives.slice(0, 24).map((url) => (
                      <option key={url} value={url}>
                        {formatArchiveLabel(url)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {profile.platform === 'lichess' && (
                <div className="flex items-center gap-2">
                  <label htmlFor="lichess-perf" className="text-xs text-slate-400">
                    Ritmo:
                  </label>
                  <select
                    id="lichess-perf"
                    value={lichessPerf}
                    onChange={(e) => handleLichessPerfChange(e.target.value)}
                    className="min-h-[38px] bg-[#0B0E14] text-xs text-slate-200 border border-white/10 rounded-md px-2.5 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="all">Todos los ritmos</option>
                    <option value="rapid">Rápidas</option>
                    <option value="blitz">Blitz</option>
                    <option value="bullet">Bullet</option>
                    <option value="classical">Clásicas</option>
                  </select>
                </div>
              )}

              <div className="flex items-center gap-1 p-1 rounded-md bg-[#0B0E14] border border-white/10 overflow-x-auto">
                {(
                  [
                    { id: 'all', label: 'Todas' },
                    { id: 'win', label: 'Victorias' },
                    { id: 'loss', label: 'Derrotas' },
                    { id: 'draw', label: 'Tablas' },
                  ] as const
                ).map((rf) => (
                  <button
                    key={rf.id}
                    type="button"
                    onClick={() => setResultFilter(rf.id)}
                    className={`min-h-[32px] px-2.5 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      resultFilter === rf.id
                        ? 'bg-[#181F2B] text-emerald-400'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {rf.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative w-full md:w-64">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Filtrar rival o apertura…"
                className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-md bg-[#0B0E14] border border-white/10 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {loadingGames ? (
            <div className="p-8 text-center text-xs text-slate-400">
              Cargando partidas del jugador…
            </div>
          ) : filteredGames.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No se encontraron partidas estándar con los filtros actuales.
            </div>
          ) : (
            <>
              {/* Mobile/Android Touch Cards (< md) */}
              <div className="md:hidden divide-y divide-white/[0.06]">
                {filteredGames.map((g) => {
                  const playedAsBlack =
                    g.black.username.toLowerCase() === profile.username.toLowerCase();
                  const dateStr = g.endTime
                    ? new Date(g.endTime).toLocaleDateString('es-ES', {
                        day: '2-digit',
                        month: 'short',
                      })
                    : '—';

                  return (
                    <div key={g.id} className="p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 text-xs">
                          <span
                            className={`font-semibold ${
                              g.playerWon === true
                                ? 'text-emerald-400'
                                : g.playerWon === false
                                  ? 'text-red-400'
                                  : 'text-slate-300'
                            }`}
                          >
                            {g.resultLabel}
                          </span>
                          <span className="text-slate-500">·</span>
                          <span className="capitalize text-slate-300">{g.timeClass}</span>
                          <span className="text-slate-500">·</span>
                          <span className="font-mono tabular-nums text-slate-400">{dateStr}</span>
                        </div>
                        <div className="text-xs text-slate-100 font-medium truncate">
                          {g.white.username} ({g.white.rating ?? '—'}) vs {g.black.username} (
                          {g.black.rating ?? '—'})
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {g.eco ? `${g.eco} · ` : ''}
                          {g.opening || 'Partida estándar'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectGame(g.pgn, profile.username, playedAsBlack)}
                        className="min-h-[44px] px-3.5 rounded-lg bg-emerald-500/15 active:bg-emerald-500 text-emerald-300 active:text-slate-950 border border-emerald-500/35 text-xs font-semibold shrink-0 flex items-center gap-1"
                      >
                        <span>Analizar</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Data Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-slate-400 bg-[#0E131B]/60">
                      <th className="py-2.5 px-4 font-semibold">Jugadores</th>
                      <th className="py-2.5 px-3 font-semibold">Resultado</th>
                      <th className="py-2.5 px-3 font-semibold">Ritmo</th>
                      <th className="py-2.5 px-3 font-semibold">Apertura</th>
                      <th className="py-2.5 px-3 font-semibold">Fecha</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {filteredGames.map((g) => {
                      const playedAsBlack =
                        g.black.username.toLowerCase() === profile.username.toLowerCase();
                      const dateStr = g.endTime
                        ? new Date(g.endTime).toLocaleDateString('es-ES', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })
                        : '—';

                      return (
                        <tr key={g.id} className="hover:bg-white/[0.025] transition-colors">
                          <td className="py-2.5 px-4">
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-xs bg-[#F4EFE3] inline-block shrink-0" />
                                <span className="font-medium text-slate-200">{g.white.username}</span>
                                {g.white.rating && (
                                  <span className="font-mono tabular-nums text-slate-500">
                                    ({g.white.rating})
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-xs bg-[#262B35] border border-slate-500 inline-block shrink-0" />
                                <span className="font-medium text-slate-200">{g.black.username}</span>
                                {g.black.rating && (
                                  <span className="font-mono tabular-nums text-slate-500">
                                    ({g.black.rating})
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-2.5 px-3">
                            <span
                              className={`font-semibold ${
                                g.playerWon === true
                                  ? 'text-emerald-400'
                                  : g.playerWon === false
                                    ? 'text-red-400'
                                    : 'text-slate-300'
                              }`}
                            >
                              {g.resultLabel}
                            </span>
                          </td>

                          <td className="py-2.5 px-3 text-slate-300">
                            <div className="flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-slate-500" />
                              <span className="capitalize">{g.timeClass}</span>
                            </div>
                          </td>

                          <td className="py-2.5 px-3 text-slate-300 max-w-[240px] truncate">
                            {g.eco ? `${g.eco} · ` : ''}
                            {g.opening || 'Partida estándar'}
                          </td>

                          <td className="py-2.5 px-3 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                            {dateStr}
                          </td>

                          <td className="py-2.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => onSelectGame(g.pgn, profile.username, playedAsBlack)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/30 font-semibold transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <span>Analizar</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {!profile && !loading && !error && (
        <div className="rounded-xl bg-[#121720] border border-white/[0.09] p-8 sm:p-10 text-center space-y-2">
          <Trophy className="w-8 h-8 text-emerald-400 mx-auto opacity-85" />
          <h3 className="font-display font-semibold text-base text-slate-200">
            Revisa cualquier cuenta pública de Chess.com o Lichess
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Sin necesidad de iniciar sesión. Escribe un nombre de usuario arriba o selecciona uno de los ejemplos rápidos para analizar sus partidas con Stockfish 19.
          </p>
        </div>
      )}
    </div>
  );
};
