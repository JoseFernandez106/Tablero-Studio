import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Compass,
  Crown,
  Download,
  LayoutGrid,
  LogIn,
  Puzzle,
  ShieldAlert,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { AccountAndPlansModal, type AccountModalTab } from './components/AccountAndPlansModal';
import { AdminPanelView } from './components/AdminPanelView';
import { BotArenaView } from './components/BotArenaView';
import { CommunityRankingView } from './components/CommunityRankingView';
import { OnlinePvPView } from './components/OnlinePvPView';
import { OpeningExplorerView } from './components/OpeningExplorerView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { PgnAnalyzerView } from './components/PgnAnalyzerView';
import { PlanCrownBadge, PlayerAvatar } from './components/PlayerBadges';
import { PuzzlesView } from './components/PuzzlesView';
import { SplashScreen } from './components/SplashScreen';
import { SAMPLE_GAMES } from './data/openings';
import {
  createInitialAccountDocs,
  isAdminAccount,
  isProActive,
  sanitizeUsername,
  subscribeFriendships,
  subscribeMyPrivate,
  subscribeMyProfile,
  subscribeWaitingInvites,
} from './services/cloudService';
import { auth, onAuthStateChanged } from './services/firebase';
import { checkRuntimeIntegrity } from './services/integrityGuard';
import { loadLocalProgress, updatePreferences } from './services/localProgress';
import { stockfishEngine } from './services/stockfishEngine';
import type {
  AnalyzedMove,
  FriendshipRecord,
  GameAnalysisSummary,
  ParsedGame,
  PublicProfile,
  PvpMatchRecord,
  PvpMode,
  UserPreferences,
  UserPrivate,
} from './types/chess';
import {
  buildGameSummary,
  detectOpeningFromMoves,
  parsePgnGame,
  playChessSound,
} from './utils/chessHelpers';
import { exportGameAnalysisToPdf } from './utils/pdfExporter';

type WorkspaceView = 'pvp' | 'bots' | 'analyzer' | 'puzzles' | 'community' | 'explorer' | 'admin';

export default function App() {
  const initialParsed = useMemo(() => parsePgnGame(SAMPLE_GAMES[0].pgn), []);
  const integrity = useMemo(() => checkRuntimeIntegrity(), []);

  const [showSplash, setShowSplash] = useState<boolean>(true);
  const [activeView, setActiveView] = useState<WorkspaceView>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('reto')) return 'pvp';
    }
    return 'bots';
  });
  const [immersiveMatch, setImmersiveMatch] = useState<boolean>(false);

  const [preferences, setPreferences] = useState<UserPreferences>(
    () => loadLocalProgress().preferences
  );

  // Firebase Auth & Cloud State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [priv, setPriv] = useState<UserPrivate | null>(null);
  const [friendships, setFriendships] = useState<FriendshipRecord[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<PvpMatchRecord[]>([]);

  // Modal & Appeal Routing
  const [accountModalOpen, setAccountModalOpen] = useState<boolean>(false);
  const [accountModalTab, setAccountModalTab] = useState<AccountModalTab>('profile');
  const [appealMode, setAppealMode] = useState<boolean>(false);
  const [pendingFriendChallenge, setPendingFriendChallenge] = useState<{
    target: PublicProfile;
    mode: PvpMode;
  } | null>(null);

  // Analyzer Shared Game State
  const [parsedGame, setParsedGame] = useState<ParsedGame>(initialParsed);
  const [analyzedMoves, setAnalyzedMoves] = useState<AnalyzedMove[]>([]);
  const [summary, setSummary] = useState<GameAnalysisSummary | null>(null);
  const [flipped, setFlipped] = useState<boolean>(false);

  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const [quickPdfLoading, setQuickPdfLoading] = useState<boolean>(false);

  const prevAlertCountRef = useRef<number>(0);

  // Subscribe Firebase Auth
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user: User | null) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setPriv(null);
        setFriendships([]);
        setIncomingInvites([]);
      }
    });
    return () => unsub();
  }, []);

  // Subscribe User Firestore Documents
  useEffect(() => {
    if (!firebaseUser) return;
    const unsubProfile = subscribeMyProfile(firebaseUser.uid, (p) => {
      setProfile(p);
      if (!p) {
        // Auto-create initial account doc in "usuarios" collection
        const baseName = firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Jugador';
        void createInitialAccountDocs({
          uid: firebaseUser.uid,
          email: firebaseUser.email || '',
          usuario: sanitizeUsername(baseName),
          displayName: baseName.slice(0, 40),
          pais: 'CO',
          avatar: firebaseUser.photoURL || 'king_gold',
          skillLevel: 'intermedio',
        }).catch(() => {});
      }
    });
    const unsubPriv = subscribeMyPrivate(firebaseUser.uid, setPriv);
    const unsubFriends = subscribeFriendships(firebaseUser.uid, setFriendships);
    const unsubInvites = subscribeWaitingInvites(firebaseUser.uid, setIncomingInvites);

    return () => {
      unsubProfile();
      unsubPriv();
      unsubFriends();
      unsubInvites();
    };
  }, [firebaseUser]);

  const pendingFriendRequestsCount = useMemo(() => {
    if (!firebaseUser) return 0;
    return friendships.filter(
      (f) => f.status === 'pending' && f.recipientUid === firebaseUser.uid
    ).length;
  }, [friendships, firebaseUser]);

  const totalAlertsCount = pendingFriendRequestsCount + incomingInvites.length;

  useEffect(() => {
    if (totalAlertsCount > prevAlertCountRef.current) {
      playChessSound('check', preferences.soundEnabled);
    }
    prevAlertCountRef.current = totalAlertsCount;
  }, [totalAlertsCount, preferences.soundEnabled]);

  const userIsPro = isProActive(profile);
  const userIsAdmin = isAdminAccount(firebaseUser?.email || profile?.email);

  const navItems = useMemo(() => {
    const base: Array<{
      id: WorkspaceView;
      desktopLabel: string;
      mobileLabel: string;
      icon: typeof LayoutGrid;
      badge?: number;
    }> = [
      {
        id: 'pvp',
        desktopLabel: 'Online PvP',
        mobileLabel: 'PvP',
        icon: Swords,
        badge: incomingInvites.length,
      },
      {
        id: 'bots',
        desktopLabel: 'Bots & Amenadiel',
        mobileLabel: 'Bots',
        icon: Trophy,
      },
      {
        id: 'analyzer',
        desktopLabel: 'Analizador',
        mobileLabel: 'Analizador',
        icon: LayoutGrid,
      },
      {
        id: 'puzzles',
        desktopLabel: 'Puzles',
        mobileLabel: 'Puzles',
        icon: Puzzle,
      },
      {
        id: 'community',
        desktopLabel: 'Comunidad',
        mobileLabel: 'Comunidad',
        icon: Users,
        badge: pendingFriendRequestsCount,
      },
      {
        id: 'explorer',
        desktopLabel: 'Explorador',
        mobileLabel: 'Explorador',
        icon: Compass,
      },
    ];
    if (userIsAdmin) {
      base.push({
        id: 'admin',
        desktopLabel: 'Admin',
        mobileLabel: 'Admin',
        icon: ShieldAlert,
      });
    }
    return base;
  }, [userIsAdmin, incomingInvites.length, pendingFriendRequestsCount]);

  const handleUpdatePreferences = (partial: Partial<UserPreferences>) => {
    setPreferences(updatePreferences(partial));
  };

  const openAccountModal = (tab: AccountModalTab) => {
    setAccountModalTab(tab);
    setAccountModalOpen(true);
  };

  const handleLoadPgn = (pgn: string, _autoAnalyze = false, flipBoard = false) => {
    try {
      const next = parsePgnGame(pgn);
      setParsedGame(next);
      setAnalyzedMoves([]);
      setSummary(null);
      setFlipped(flipBoard);
      setPdfNotice(null);
      setActiveView('analyzer');
    } catch (err) {
      setPdfNotice((err as Error).message || 'No se pudo cargar la partida PGN.');
    }
  };

  const handleExportPdf = () => {
    if (!userIsPro) {
      openAccountModal('plans');
      return;
    }
    if (summary && analyzedMoves.length > 0) {
      setPdfNotice(null);
      exportGameAnalysisToPdf(parsedGame.headers, analyzedMoves, summary);
      return;
    }

    setActiveView('analyzer');
    setPdfNotice(
      'Para incluir precisión, errores y diagramas tácticos en el PDF, analiza primero la partida.'
    );
  };

  const handleQuickAnalyzeAndExport = async () => {
    if (!userIsPro) {
      openAccountModal('plans');
      return;
    }
    if (quickPdfLoading) return;
    setQuickPdfLoading(true);
    setPdfNotice('Generando análisis rápido para tu informe PDF…');

    try {
      const openingInfo = detectOpeningFromMoves(parsedGame.moves);
      const results = await stockfishEngine.analyzeFullGame(
        parsedGame.moves,
        13,
        () => {}
      );
      const finalSummary = buildGameSummary(results, parsedGame.headers, openingInfo);
      setAnalyzedMoves(results);
      setSummary(finalSummary);
      setPdfNotice(null);
      exportGameAnalysisToPdf(parsedGame.headers, results, finalSummary);
    } catch (err) {
      setPdfNotice((err as Error).message || 'Error al generar el informe PDF.');
    } finally {
      setQuickPdfLoading(false);
    }
  };

  const handleStartAppeal = () => {
    setAccountModalOpen(false);
    setAppealMode(true);
    setActiveView('bots');
  };

  // Runtime anti-tamper security gate
  if (!integrity.ok) {
    return (
      <div className="min-h-screen bg-[#161512] text-[#F3F1EC] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-[#211F1C] border border-[#CA3431]/50 p-6 text-center space-y-4 shadow-2xl">
          <ShieldAlert className="w-12 h-12 text-[#E88C88] mx-auto" />
          <h1 className="font-display font-bold text-xl">Verificación de Seguridad</h1>
          <p className="text-xs text-[#C8C3BA] leading-relaxed">
            {integrity.reason || 'Esta compilación de Ajedrez no es oficial o fue modificada externamente.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#161512] text-[#F3F1EC]">
      {showSplash && <SplashScreen onDismiss={() => setShowSplash(false)} />}

      {/* Top Navigation Bar (hidden during immersive bot/appeal match) */}
      {!immersiveMatch && (
        <header className="md:sticky md:top-0 z-40 bg-[#1B1A17]/95 backdrop-blur-md border-b border-white/[0.08]">
          <div className="max-w-[1380px] mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-4">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                setActiveView('bots');
              }}
              className="font-display font-bold text-lg tracking-tight text-[#F3F1EC] whitespace-nowrap shrink-0 flex items-center gap-2"
            >
              <span>Ajedrez</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-[#95C662]">
                v1.0
              </span>
            </a>

            <nav
              aria-label="Navegación principal"
              className="hidden md:flex items-center gap-1 overflow-x-auto no-scrollbar"
            >
              {navItems.map((item) => {
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveView(item.id)}
                    className={`relative px-3 py-2 text-xs lg:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer rounded-md inline-flex items-center gap-1.5 ${
                      active
                        ? 'text-[#F3F1EC] bg-white/[0.06]'
                        : 'text-[#B4B0A8] hover:text-[#F3F1EC] hover:bg-white/[0.03]'
                    }`}
                  >
                    <span>{item.desktopLabel}</span>
                    {item.badge && item.badge > 0 ? (
                      <span className="px-1.5 py-0.2 rounded-full bg-[#CA3431] text-white text-[10px] font-bold">
                        {item.badge}
                      </span>
                    ) : null}
                    {active && (
                      <span className="absolute inset-x-3 -bottom-[11px] h-0.5 bg-[#81B64C] rounded-full" />
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              {userIsAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveView('admin')}
                  className={`min-h-[36px] items-center gap-1.5 px-3 rounded-lg text-xs font-semibold inline-flex transition-colors cursor-pointer ${
                    activeView === 'admin'
                      ? 'bg-[#D9A441] text-[#171208]'
                      : 'bg-[#D9A441]/18 hover:bg-[#D9A441]/28 border border-[#D9A441]/40 text-[#F3D27A]'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Admin</span>
                </button>
              )}

              {!userIsPro && (
                <button
                  type="button"
                  onClick={() => openAccountModal('plans')}
                  className="hidden sm:inline-flex min-h-[36px] items-center gap-1.5 px-3 rounded-lg bg-[#D9A441]/18 hover:bg-[#D9A441]/28 border border-[#D9A441]/40 text-[#E8BC66] text-xs font-semibold cursor-pointer"
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>Planes</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleExportPdf}
                className="hidden lg:inline-flex min-h-[36px] items-center gap-1.5 px-3 rounded-lg bg-[#262421] hover:bg-[#312E2B] border border-white/10 text-[#F3F1EC] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#95C662]" />
                <span>PDF</span>
              </button>

              <button
                type="button"
                onClick={() => openAccountModal(firebaseUser ? 'profile' : 'auth')}
                className="min-h-[38px] px-2.5 sm:px-3 rounded-lg bg-[#81B64C] hover:bg-[#93C75D] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                {profile ? (
                  <>
                    <PlayerAvatar avatar={profile.avatar} size="xs" />
                    <span className="max-w-[90px] truncate">{profile.displayName}</span>
                    <PlanCrownBadge plan={profile.plan} planExpiresAt={profile.planExpiresAt} />
                  </>
                ) : (
                  <>
                    <LogIn className="w-3.5 h-3.5" />
                    <span>{firebaseUser ? 'Completar Perfil' : 'Cuenta'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Pending Direct PvP Challenge Alert Bar */}
      {!immersiveMatch && incomingInvites.length > 0 && activeView !== 'pvp' && (
        <div className="bg-[#81B64C]/18 border-b border-[#81B64C]/40">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs">
            <span className="text-[#E6F2D9] font-medium">
              Tienes {incomingInvites.length} reto{incomingInvites.length > 1 ? 's' : ''} directo
              {incomingInvites.length > 1 ? 's' : ''} en Online PvP (de {incomingInvites[0].whiteName}).
            </span>
            <button
              type="button"
              onClick={() => setActiveView('pvp')}
              className="px-3 py-1 rounded-md bg-[#81B64C] text-white font-semibold cursor-pointer shrink-0"
            >
              Ir al Duelo
            </button>
          </div>
        </div>
      )}

      {/* PDF Notice Banner */}
      {!immersiveMatch && pdfNotice && (
        <div className="bg-[#211F1C] border-b border-[#81B64C]/35">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-[#F3F1EC]">{pdfNotice}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={quickPdfLoading}
                onClick={handleQuickAnalyzeAndExport}
                className="min-h-[38px] px-3.5 py-1.5 rounded-md bg-[#81B64C] hover:bg-[#93C75D] disabled:opacity-50 text-white font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {quickPdfLoading ? 'Analizando…' : 'Analizar y descargar PDF'}
              </button>
              <button
                type="button"
                onClick={() => setPdfNotice(null)}
                className="min-h-[38px] px-2.5 py-1.5 rounded-md text-[#B4B0A8] hover:text-[#F3F1EC] cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Workspace */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-24 md:pb-6">
        {activeView === 'pvp' && (
          <OnlinePvPView
            profile={profile}
            priv={priv}
            preferences={preferences}
            incomingInvites={incomingInvites}
            pendingFriendChallenge={pendingFriendChallenge}
            onClearFriendChallenge={() => setPendingFriendChallenge(null)}
            onOpenAuth={() => openAccountModal('auth')}
            onStartAppeal={handleStartAppeal}
            onSendGameToAnalyzer={(pgn, playedAsBlack) => {
              handleLoadPgn(pgn, false, playedAsBlack);
            }}
          />
        )}

        {activeView === 'bots' && (
          <BotArenaView
            preferences={preferences}
            profile={profile}
            priv={priv}
            appealMode={appealMode}
            onExitAppeal={() => setAppealMode(false)}
            onAppealResolved={() => {
              setAppealMode(false);
            }}
            onOpenPlans={() => openAccountModal('plans')}
            onUpdatePreferences={handleUpdatePreferences}
            onSendGameToAnalyzer={(pgn, playedAsBlack) => {
              handleLoadPgn(pgn, false, playedAsBlack);
            }}
            onImmersiveChange={setImmersiveMatch}
          />
        )}

        {activeView === 'analyzer' && (
          <PgnAnalyzerView
            parsedGame={parsedGame}
            analyzedMoves={analyzedMoves}
            summary={summary}
            flipped={flipped}
            preferences={preferences}
            isPro={userIsPro}
            isSignedIn={Boolean(firebaseUser)}
            onOpenPlans={() => openAccountModal('plans')}
            onUpdatePreferences={handleUpdatePreferences}
            onFlipChange={setFlipped}
            onLoadPgn={(pgn, auto) => handleLoadPgn(pgn, auto, false)}
            onAnalysisComplete={(moves, sum) => {
              setAnalyzedMoves(moves);
              setSummary(sum);
              setPdfNotice(null);
            }}
          />
        )}

        {activeView === 'puzzles' && (
          <PuzzlesView
            boardTheme={preferences.boardTheme}
            pieceStyle={preferences.pieceStyle}
            spanishNotation={preferences.spanishNotation}
            soundEnabled={preferences.soundEnabled}
            hapticsEnabled={preferences.hapticsEnabled}
            profile={profile}
          />
        )}

        {activeView === 'community' && (
          <CommunityRankingView
            myProfile={profile}
            friendships={friendships}
            onOpenAuth={() => openAccountModal('auth')}
            onChallengeFriend={(target, mode) => {
              setPendingFriendChallenge({ target, mode });
              setActiveView('pvp');
            }}
            onLoadPgn={(pgn, auto, flip) => handleLoadPgn(pgn, auto, flip)}
          />
        )}

        {activeView === 'explorer' && (
          <OpeningExplorerView
            boardTheme={preferences.boardTheme}
            pieceStyle={preferences.pieceStyle}
          />
        )}

        {activeView === 'admin' && userIsAdmin && firebaseUser && (
          <AdminPanelView adminUid={firebaseUser.uid} />
        )}
      </main>

      {/* Desktop Footer */}
      {!immersiveMatch && (
        <footer className="hidden md:block border-t border-white/[0.08] py-4 mt-6">
          <div className="max-w-[1380px] mx-auto px-6 flex items-center justify-between gap-4 text-xs text-[#7D7970]">
            <span>Ajedrez v1.0 · PvP Online, Campeones del Mundo y Amenadiel IA</span>
            <div className="flex items-center gap-4">
              <PWAInstallButton />
              <span>Compatible con Web y compilación APK Android</span>
            </div>
          </div>
        </footer>
      )}

      {!immersiveMatch && (
        <div className="md:hidden fixed bottom-18 right-3 z-30">
          <PWAInstallButton />
        </div>
      )}

      <OfflineIndicator />

      {/* Mobile Fixed Bottom Navigation Bar (< md) */}
      {!immersiveMatch && (
        <nav
          aria-label="Navegación móvil"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#1B1A17]/95 backdrop-blur-md border-t border-white/10 pb-safe"
        >
          <div
            className={`grid h-15 ${navItems.length >= 7 ? 'grid-cols-7' : 'grid-cols-6'}`}
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveView(item.id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] transition-colors cursor-pointer ${
                    active ? 'text-[#95C662]' : 'text-[#B4B0A8] active:text-[#F3F1EC]'
                  }`}
                >
                  <div className="relative">
                    <Icon className="w-5 h-5" />
                    {item.badge && item.badge > 0 ? (
                      <span className="absolute -top-1 -right-2 min-w-[14px] h-3.5 px-1 rounded-full bg-[#CA3431] text-white text-[9px] font-bold flex items-center justify-center">
                        {item.badge}
                      </span>
                    ) : null}
                  </div>
                  <span className="text-[10px] font-medium tracking-tight leading-none truncate max-w-[54px]">
                    {item.mobileLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Account, FIDE Onboarding, Profile Editor & Nequi PRO Plans Modal */}
      <AccountAndPlansModal
        open={accountModalOpen}
        initialTab={accountModalTab}
        firebaseUser={firebaseUser}
        profile={profile}
        priv={priv}
        onClose={() => setAccountModalOpen(false)}
        onStartAppeal={handleStartAppeal}
        onOpenPgnInAnalyzer={(pgn, playedAsBlack) => {
          setAccountModalOpen(false);
          handleLoadPgn(pgn, false, playedAsBlack);
        }}
        onOpenAdmin={() => setActiveView('admin')}
      />
    </div>
  );
}
