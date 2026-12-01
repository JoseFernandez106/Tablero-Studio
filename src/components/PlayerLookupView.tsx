import React, { useMemo, useState } from 'react';
import { ExternalLink, Search, User, Trophy, Clock, ArrowRight } from 'lucide-react';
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

  // Client-side filter on fetched games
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
    <div className="space-y-5">
      {/* Search Header Card */}
      <div className="rounded-xl bg-[#161B22] border border-white/10 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display font-bold text-xl text-slate-100">
              Explorador de Partidas en Chess.com y Lichess
            </h1>
            <p className="text-sm text-slate-400 mt-0.5">
              Consulta el historial público de cualquier jugador y carga sus partidas en el motor Stockfish 19.
            </p>
          </div>

          {/* Platform Segmented Switch */}
          <div className="inline-flex items-center p-1 rounded-lg bg-[#0E1116] border border-white/10 shrink-0 self-start md:self-auto">
            <button
              type="button"
              onClick={() => setPlatform('chesscom')}
              className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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
              className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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
          className="flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={
                platform === 'chesscom'
                  ? 'Nombre de usuario en Chess.com (ej. Hikaru)'
                  : 'Nombre de usuario en Lichess (ej. DrNykterstein)'
              }
              className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#0E1116] border border-white/15 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {loading ? 'Buscando…' : 'Buscar Partidas'}
          </button>
        </form>

        {/* Quick Player Examples */}
        <div className="flex items-center gap-2 flex-wrap text-xs text-slate-400">
          <span>Ejemplos rápidos:</span>
          {PRESETS[platform].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setUsername(preset);
                handleSearch(preset, platform);
              }}
              className="text-slate-300 hover:text-emerald-400 underline underline-offset-4 transition-colors cursor-pointer"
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
        <div className="rounded-xl bg-[#161B22] border border-white/10 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            {profile.avatar ? (
              <img
                src={profile.avatar}
                alt={`Avatar de ${profile.username}`}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-lg object-cover border border-white/10 bg-[#0E1116]"
              />
            ) : (
              <div className="w-14 h-14 rounded-lg bg-[#0E1116] border border-white/10 flex items-center justify-center text-slate-400">
                <User className="w-6 h-6" />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                {profile.title && (
                  <span className="font-mono text-xs font-bold text-amber-400">
                    {profile.title}
                  </span>
                )}
                <h2 className="font-display font-bold text-lg text-slate-100">
                  {profile.username}
                </h2>
                <a
                  href={profile.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-slate-400 hover:text-emerald-400 transition-colors"
                  aria-label="Abrir perfil externo"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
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

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Rápidas', value: profile.ratings.rapid },
              { label: 'Blitz', value: profile.ratings.blitz },
              { label: 'Bullet', value: profile.ratings.bullet },
              { label: 'Diarias', value: profile.ratings.daily },
            ].map((stat) => (
              <div
                key={stat.label}
                className="px-4 py-2.5 rounded-lg bg-[#0E1116] border border-white/10 min-w-[100px]"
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

      {/* Games Table Section */}
      {profile && (
        <div className="rounded-xl bg-[#161B22] border border-white/10 overflow-hidden">
          {/* Filters Toolbar */}
          <div className="p-4 border-b border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#12161E]">
            <div className="flex items-center gap-3 flex-wrap">
              {profile.platform === 'chesscom' && profile.archives && profile.archives.length > 0 && (
                <div className="flex items-center gap-2">
                  <label htmlFor="archive-select" className="text-xs text-slate-400">
                    Mes:
                  </label>
                  <select
                    id="archive-select"
                    value={selectedArchive}
                    onChange={(e) => handleArchiveChange(e.target.value)}
                    className="bg-[#0E1116] text-xs font-mono text-slate-200 border border-white/10 rounded-md px-2.5 py-1.5 focus:outline-none focus:border-emerald-500"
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
                    className="bg-[#0E1116] text-xs text-slate-200 border border-white/10 rounded-md px-2.5 py-1.5 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="all">Todos los ritmos</option>
                    <option value="rapid">Rápidas</option>
                    <option value="blitz">Blitz</option>
                    <option value="bullet">Bullet</option>
                    <option value="classical">Clásicas</option>
                  </select>
                </div>
              )}

              <div className="flex items-center gap-1 p-1 rounded-md bg-[#0E1116] border border-white/10">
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
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                      resultFilter === rf.id
                        ? 'bg-[#1E242E] text-emerald-400'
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
                className="w-full pl-8 pr-3 py-1.5 rounded-md bg-[#0E1116] border border-white/10 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Table */}
          {loadingGames ? (
            <div className="p-8 text-center text-xs text-slate-400">
              Cargando partidas del jugador…
            </div>
          ) : filteredGames.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No se encontraron partidas estándar con los filtros actuales.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400 bg-[#12161E]/60">
                    <th className="py-2.5 px-4 font-semibold">Jugadores</th>
                    <th className="py-2.5 px-3 font-semibold">Resultado</th>
                    <th className="py-2.5 px-3 font-semibold">Ritmo</th>
                    <th className="py-2.5 px-3 font-semibold">Apertura</th>
                    <th className="py-2.5 px-3 font-semibold">Fecha</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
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
                              <span className="w-2.5 h-2.5 rounded-xs bg-slate-100 inline-block shrink-0" />
                              <span className="font-medium text-slate-200">{g.white.username}</span>
                              {g.white.rating && (
                                <span className="font-mono tabular-nums text-slate-500">
                                  ({g.white.rating})
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 rounded-xs bg-slate-700 border border-slate-500 inline-block shrink-0" />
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

                        <td className="py-2.5 px-3 text-slate-300 max-w-[220px] truncate">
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
          )}
        </div>
      )}

      {/* Initial Empty State */}
      {!profile && !loading && !error && (
        <div className="rounded-xl bg-[#161B22] border border-white/10 p-10 text-center space-y-2">
          <Trophy className="w-8 h-8 text-emerald-400 mx-auto opacity-85" />
          <h3 className="font-display font-semibold text-base text-slate-200">
            Revisa cualquier cuenta pública de Chess.com o Lichess
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            No necesitas iniciar sesión ni usar claves API. Escribe un nombre de usuario arriba o haz clic en uno de los ejemplos rápidos para ver sus partidas y analizarlas con Stockfish 19.
          </p>
        </div>
      )}
    </div>
  );
};
