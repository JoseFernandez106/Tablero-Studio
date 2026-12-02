import React, { useEffect, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Crown,
  Edit3,
  ExternalLink,
  History,
  KeyRound,
  LogIn,
  LogOut,
  Mail,
  MessageCircle,
  Send,
  ShieldAlert,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { OPENING_CATALOG } from '../data/openings';
import {
  SKILL_STARTING_ELO,
  createInitialAccountDocs,
  fetchMyCloudGames,
  isAdminAccount,
  isPlanActive,
  isProActive,
  redeemActivationCode,
  sanitizeUsername,
  updateEditableProfile,
} from '../services/cloudService';
import {
  auth,
  createUserWithEmailAndPassword,
  googleProvider,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from '../services/firebase';
import type {
  CloudGameHistoryRecord,
  PublicProfile,
  SkillLevel,
  UserPrivate,
} from '../types/chess';
import {
  AVATAR_OPTIONS,
  COUNTRY_OPTIONS,
  FideTitleTag,
  PlanCrownBadge,
  PlayerAvatar,
  getCountryFlag,
} from './PlayerBadges';

export type AccountModalTab = 'profile' | 'plans' | 'auth';

interface AccountAndPlansModalProps {
  open: boolean;
  initialTab: AccountModalTab;
  firebaseUser: import('firebase/auth').User | null;
  profile: PublicProfile | null;
  priv: UserPrivate | null;
  onClose: () => void;
  onStartAppeal: () => void;
  onOpenPgnInAnalyzer: (pgn: string, playedAsBlack: boolean) => void;
  onOpenAdmin?: () => void;
}

const ACHIEVEMENT_META: Record<string, { label: string; desc: string }> = {
  first_account: { label: 'Debut Oficial', desc: 'Creaste tu cuenta en Ajedrez.' },
  first_pvp_win: { label: 'Primera Victoria Online', desc: 'Ganaste tu primer duelo PvP.' },
  champion_slayer: { label: 'Matagigantes', desc: 'Venciste a un Campeón Mundial.' },
  brilliant_tactician: { label: 'Genio Táctico', desc: 'Jugaste una brillante (!!).' },
  puzzle_streak_5: { label: 'Racha de 5', desc: 'Resolviste 5 puzles seguidos.' },
};

export const AccountAndPlansModal: React.FC<AccountAndPlansModalProps> = ({
  open,
  initialTab,
  firebaseUser,
  profile,
  priv,
  onClose,
  onStartAppeal,
  onOpenPgnInAnalyzer,
  onOpenAdmin,
}) => {
  const [tab, setTab] = useState<AccountModalTab>(initialTab);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Onboarding state (for newly signed-in users without profile doc)
  const [obUsername, setObUsername] = useState('');
  const [obDisplayName, setObDisplayName] = useState('');
  const [obCountry, setObCountry] = useState('CO');
  const [obAvatar, setObAvatar] = useState('king_gold');
  const [obLevel, setObLevel] = useState<SkillLevel>('intermedio');

  // Edit profile state
  const [editing, setEditing] = useState(false);
  const [editUsername, setEditUsername] = useState('');
  const [editDisplay, setEditDisplay] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editCountry, setEditCountry] = useState('CO');
  const [editAvatar, setEditAvatar] = useState('king_gold');
  const [editOpening, setEditOpening] = useState('');
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  // Cloud games
  const [cloudGames, setCloudGames] = useState<CloudGameHistoryRecord[]>([]);

  // Code redemption & Nequi copy
  const [codeInput, setCodeInput] = useState('');
  const [codeStatus, setCodeStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [redeemBusy, setRedeemBusy] = useState(false);
  const [copiedNequi, setCopiedNequi] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    if (firebaseUser && !profile) {
      const baseName = firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Jugador';
      setObDisplayName(baseName.slice(0, 40));
      setObUsername(sanitizeUsername(baseName));
      if (firebaseUser.photoURL) setObAvatar(firebaseUser.photoURL);
    }
  }, [firebaseUser, profile]);

  useEffect(() => {
    if (profile) {
      setEditUsername(profile.usuario || profile.username || '');
      setEditDisplay(profile.displayName);
      setEditBio(profile.biografia || profile.bio || '');
      setEditCountry(profile.pais || profile.country || 'CO');
      setEditAvatar(profile.avatar || 'king_gold');
      setEditOpening(profile.aperturaFavorita || profile.favoriteOpening || 'Apertura Española (Ruy López)');
      void fetchMyCloudGames(profile.uid).then(setCloudGames).catch(() => {});
    }
  }, [profile]);

  if (!open) return null;

  const needsOnboarding = Boolean(firebaseUser && firebaseUser.emailVerified && !profile);
  const needsEmailVerification = Boolean(firebaseUser && !firebaseUser.emailVerified);
  const userHasPro = isProActive(profile);
  const userHasBadge = isPlanActive(profile);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthInfo(null);
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthInfo(null);
    setAuthBusy(true);
    try {
      if (authMode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, emailInput.trim(), passwordInput);
        await updateProfile(cred.user, {
          displayName: emailInput.split('@')[0].slice(0, 32),
        });
        await sendEmailVerification(cred.user);
        setAuthInfo(
          '¡Cuenta creada! Te enviamos un correo de verificación. Ábrelo y luego pulsa "Ya verifiqué mi correo".'
        );
      } else {
        await signInWithEmailAndPassword(auth, emailInput.trim(), passwordInput);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error de autenticación.';
      if (msg.includes('operation-not-allowed')) {
        setAuthError(
          'Falta activar el método "Correo electrónico/contraseña" en Firebase Console -> Authentication -> Sign-in method. Mientras tanto puedes entrar con Google.'
        );
      } else if (msg.includes('invalid-credential') || msg.includes('wrong-password')) {
        setAuthError('Correo o contraseña incorrectos.');
      } else if (msg.includes('email-already-in-use')) {
        setAuthError('Ese correo ya está registrado. Cambia a "Iniciar sesión".');
      } else {
        setAuthError(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCompleteOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setAuthError(null);
    setAuthBusy(true);
    try {
      await createInitialAccountDocs({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        usuario: obUsername,
        displayName: obDisplayName,
        pais: obCountry,
        avatar: obAvatar,
        skillLevel: obLevel,
      });
      setTab('profile');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'No se pudo crear tu perfil.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setProfileNotice(null);
    try {
      await updateEditableProfile(profile.uid, {
        usuario: editUsername,
        displayName: editDisplay,
        biografia: editBio,
        pais: editCountry,
        avatar: editAvatar,
        aperturaFavorita: editOpening,
      });
      setEditing(false);
      setProfileNotice('Perfil actualizado correctamente.');
    } catch (err) {
      setProfileNotice(err instanceof Error ? err.message : 'No se pudo guardar el perfil.');
    }
  };

  const handleRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      setCodeStatus({ ok: false, msg: 'Inicia sesión y crea tu perfil antes de canjear un código.' });
      return;
    }
    setRedeemBusy(true);
    setCodeStatus(null);
    try {
      const res = await redeemActivationCode(profile.uid, codeInput);
      setCodeInput('');
      setCodeStatus({
        ok: true,
        msg: `¡Plan ${
          res.plan === 'pro_annual' ? 'PRO Anual' : res.plan === 'pro_monthly' ? 'PRO Mensual' : 'Insignia Aura'
        } activado exitosamente!`,
      });
    } catch (err) {
      setCodeStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'No se pudo validar el código.',
      });
    } finally {
      setRedeemBusy(false);
    }
  };

  const copyNequiNumber = () => {
    void navigator.clipboard?.writeText('3247989252');
    setCopiedNequi(true);
    window.setTimeout(() => setCopiedNequi(false), 1800);
  };

  // Elo mini sparkline points
  const eloPoints = profile?.eloHistory?.slice(-12) || [];
  const minElo = Math.min(...eloPoints.map((p) => p.elo), 400);
  const maxElo = Math.max(...eloPoints.map((p) => p.elo), minElo + 50);

  return (
    <div
      className="fixed inset-0 z-[65] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-label="Cuenta, Perfil y Planes PRO"
    >
      <div className="w-full max-w-2xl max-h-[92dvh] rounded-2xl bg-[#1D1B18] border border-[#35322C] shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2 bg-[#22201C]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab(firebaseUser && profile ? 'profile' : 'auth')}
              className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors ${
                tab !== 'plans'
                  ? 'bg-[#81B64C] text-[#11150D]'
                  : 'text-[#B4B0A8] hover:text-[#F3F1EC] hover:bg-white/[0.05]'
              }`}
            >
              {firebaseUser && profile ? 'Mi Cuenta' : 'Iniciar / Crear Cuenta'}
            </button>
            <button
              type="button"
              onClick={() => setTab('plans')}
              className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                tab === 'plans'
                  ? 'bg-[#D9A441] text-[#171208]'
                  : 'text-[#E8BC66] bg-[#D9A441]/10 hover:bg-[#D9A441]/20'
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              Planes PRO & Nequi
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] flex items-center justify-center text-[#B4B0A8]"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* ============================================================== */}
          {/* SUSPENDED ACCOUNT APPEAL BANNER */}
          {/* ============================================================== */}
          {profile?.banned && (
            <div className="rounded-xl bg-[#CA3431]/15 border border-[#CA3431]/45 p-4 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-5 h-5 text-[#E86E6A] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#FFD5D3]">
                    Cuenta suspendida por Fair Play (Anti-Trampas)
                  </p>
                  <p className="text-xs text-[#F2B5B3] leading-relaxed">
                    El sistema detectó una racha inusual con precisión sobrehumana. Si eres un
                    jugador legítimo, puedes apelar gratuitamente enfrentando a{' '}
                    <strong>Bobby Fischer</strong> mientras Amenadiel evalúa tu juego limpio.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartAppeal();
                  }}
                  className="h-9 px-3.5 rounded-lg bg-[#D9A441] hover:bg-[#E7B65A] text-[#171208] font-bold text-xs"
                >
                  Apelar venciendo a Bobby Fischer (Gratis)
                </button>
                {priv?.appealStatus === 'failed' && (
                  <span className="text-[11px] text-[#FFD5D3]">
                    Última apelación no superada · Intentos: {priv.appealAttempts}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 1: PLANS & NEQUI ACTIVATION */}
          {/* ============================================================== */}
          {tab === 'plans' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-gradient-to-br from-[#29241B] to-[#1D1B18] border border-[#D9A441]/35 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h3 className="font-display font-bold text-lg text-[#F3F1EC]">
                      Activa tu Plan sin Pasarelas (Pago Directo Nequi)
                    </h3>
                    <p className="text-xs text-[#B4B0A8]">
                      Transfiere por Nequi, envía tu comprobante por WhatsApp o Telegram y recibe
                      tu código de activación al instante.
                    </p>
                  </div>
                  {userHasBadge && (
                    <PlanCrownBadge plan={profile?.plan} planExpiresAt={profile?.planExpiresAt} />
                  )}
                </div>

                {/* Contact & Nequi Direct Action Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
                  <button
                    type="button"
                    onClick={copyNequiNumber}
                    className="h-10 px-3 rounded-xl bg-[#2B173D] hover:bg-[#381F50] border border-[#B06AE8]/40 text-[#F4E6FF] text-xs font-semibold flex items-center justify-between gap-2"
                  >
                    <span>Nequi: 3247989252</span>
                    {copiedNequi ? <Check className="w-4 h-4 text-[#81B64C]" /> : <Copy className="w-4 h-4" />}
                  </button>

                  <a
                    href="https://wa.me/573247989252?text=Hola%2C%20quiero%20activar%20mi%20plan%20en%20Ajedrez%20y%20env%C3%ADo%20comprobante%20Nequi."
                    target="_blank"
                    rel="noreferrer"
                    className="h-10 px-3 rounded-xl bg-[#1D3B28] hover:bg-[#244B32] border border-[#4CD97B]/35 text-[#D8FFE6] text-xs font-semibold flex items-center justify-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4" />
                    WhatsApp 3247989252
                    <ExternalLink className="w-3 h-3 opacity-70" />
                  </a>

                  <a
                    href="https://t.me/FernanyelisJo"
                    target="_blank"
                    rel="noreferrer"
                    className="h-10 px-3 rounded-xl bg-[#172D42] hover:bg-[#1E3B56] border border-[#54A9EB]/35 text-[#DDF0FF] text-xs font-semibold flex items-center justify-center gap-2"
                  >
                    <Send className="w-4 h-4" />
                    Telegram @FernanyelisJo
                    <ExternalLink className="w-3 h-3 opacity-70" />
                  </a>
                </div>
              </div>

              {/* 3 Pricing Tiers */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Insignia Aura */}
                <div className="rounded-xl bg-[#22201C] border border-[#5C8BB0]/40 p-3.5 flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5">
                    <span className="inline-block px-2 py-0.5 rounded bg-[#5C8BB0]/20 text-[#88BEE8] text-[10px] font-bold">
                      SOLO INSIGNIA AURA
                    </span>
                    <div className="font-display font-bold text-xl text-[#F3F1EC]">
                      $5.000 <span className="text-xs font-normal text-[#9D988F]">COP / mes</span>
                    </div>
                    <p className="text-[11px] text-[#B4B0A8]">
                      Ideal para destacar tu perfil y farmear aura en el Ranking Global.
                    </p>
                    <ul className="text-[11px] text-[#D2CEC6] space-y-1 pt-1">
                      <li>• Corona Aura azul en tu nombre</li>
                      <li>• Distintivo especial en Ranking y PvP</li>
                    </ul>
                  </div>
                </div>

                {/* PRO Mensual */}
                <div className="rounded-xl bg-[#252119] border border-[#D9A441]/55 p-3.5 flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5">
                    <span className="inline-block px-2 py-0.5 rounded bg-[#D9A441]/20 text-[#E8BC66] text-[10px] font-bold">
                      PRO MENSUAL
                    </span>
                    <div className="font-display font-bold text-xl text-[#F3F1EC]">
                      $25.000 <span className="text-xs font-normal text-[#9D988F]">COP / mes (~$5 USD)</span>
                    </div>
                    <p className="text-[11px] text-[#B4B0A8]">
                      Todo el poder táctico con Amenadiel IA y los Campeones Mundiales.
                    </p>
                    <ul className="text-[11px] text-[#D2CEC6] space-y-1 pt-1">
                      <li>• <strong>Amenadiel IA</strong> (chat ganador sin scroll)</li>
                      <li>• <strong>Todos los Campeones Mundiales</strong></li>
                      <li>• <strong>Practicar mis errores</strong> + <strong>Exportar PDF</strong></li>
                      <li>• Corona PRO dorada + Tablero Mármol</li>
                    </ul>
                  </div>
                </div>

                {/* PRO Anual */}
                <div className="rounded-xl bg-gradient-to-b from-[#2A2316] to-[#201D18] border border-[#2CE0C3]/55 p-3.5 flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5">
                    <span className="inline-block px-2 py-0.5 rounded bg-[#2CE0C3]/20 text-[#5BEBD4] text-[10px] font-bold">
                      PRO ANUAL · AHORRA 50%
                    </span>
                    <div className="font-display font-bold text-xl text-[#F3F1EC]">
                      $150.000 <span className="text-xs font-normal text-[#9D988F]">COP / año</span>
                    </div>
                    <p className="text-[11px] text-[#B4B0A8]">
                      El paquete completo de maestro durante 12 meses.
                    </p>
                    <ul className="text-[11px] text-[#D2CEC6] space-y-1 pt-1">
                      <li>• Todo lo del plan PRO Mensual</li>
                      <li>• <strong>Corona Imperial PRO+</strong> animada</li>
                      <li>• <strong>Planes de 3 jugadas</strong> con Amenadiel IA</li>
                      <li>• Diagnóstico estratégico de repertorio</li>
                    </ul>
                  </div>
                </div>
              </div>

              {/* Code Redemption Box */}
              <form
                onSubmit={handleRedeemCode}
                className="rounded-xl bg-[#161512] border border-[#34302A] p-3.5 space-y-2.5"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[#F3F1EC]">
                  <KeyRound className="w-4 h-4 text-[#D9A441]" />
                  ¿Ya recibiste tu código de activación? Canjéalo aquí
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                    placeholder="Ej. AJ-PRO-7K2M-9P4Q"
                    className="flex-1 h-10 px-3 rounded-xl bg-[#211F1C] border border-[#38342D] text-xs font-mono text-[#F3F1EC] uppercase placeholder-[#78746C] focus:outline-none focus:border-[#D9A441]"
                  />
                  <button
                    type="submit"
                    disabled={redeemBusy || !codeInput.trim()}
                    className="h-10 px-4 rounded-xl bg-[#81B64C] hover:bg-[#92C85D] disabled:opacity-50 text-[#11150D] font-bold text-xs shrink-0"
                  >
                    {redeemBusy ? 'Validando…' : 'Activar'}
                  </button>
                </div>
                {codeStatus && (
                  <p
                    className={`text-xs ${
                      codeStatus.ok ? 'text-[#95C662]' : 'text-[#E88C88]'
                    }`}
                  >
                    {codeStatus.msg}
                  </p>
                )}
              </form>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: AUTHENTICATION (NOT SIGNED IN OR VERIFYING EMAIL) */}
          {/* ============================================================== */}
          {tab !== 'plans' && (!firebaseUser || needsEmailVerification) && (
            <div className="space-y-4">
              {needsEmailVerification ? (
                <div className="rounded-xl bg-[#25221B] border border-[#D9A441]/40 p-4 space-y-3 text-center">
                  <Mail className="w-8 h-8 text-[#D9A441] mx-auto" />
                  <h3 className="font-display font-bold text-base text-[#F3F1EC]">
                    Verifica tu correo electrónico
                  </h3>
                  <p className="text-xs text-[#B4B0A8] leading-relaxed">
                    Enviamos un enlace de confirmación a <strong>{firebaseUser?.email}</strong>.
                    Ábrelo para proteger el ranking y evitar cuentas falsas.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await firebaseUser?.reload();
                        window.location.reload();
                      }}
                      className="h-9 px-4 rounded-xl bg-[#81B64C] text-[#11150D] font-semibold text-xs"
                    >
                      Ya verifiqué mi correo
                    </button>
                    <button
                      type="button"
                      onClick={() => firebaseUser && sendEmailVerification(firebaseUser)}
                      className="h-9 px-4 rounded-xl bg-white/[0.06] text-[#F3F1EC] text-xs"
                    >
                      Reenviar correo
                    </button>
                    <button
                      type="button"
                      onClick={() => signOut(auth)}
                      className="h-9 px-3 rounded-xl text-[#E88C88] text-xs"
                    >
                      Cerrar sesión
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="text-center space-y-1">
                    <h3 className="font-display font-bold text-lg text-[#F3F1EC]">
                      Únete al Ranking Oficial de Ajedrez
                    </h3>
                    <p className="text-xs text-[#B4B0A8]">
                      Guarda tu Elo en Bala, Blitz y Rápidas, agrega amigos y compite online.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={handleGoogleSignIn}
                    className="w-full h-11 rounded-xl bg-white hover:bg-[#F3F1EC] text-[#161512] font-semibold text-sm flex items-center justify-center gap-2 shadow-md transition-colors"
                  >
                    <LogIn className="w-4 h-4" />
                    Continuar con Google (Recomendado)
                  </button>

                  <div className="relative flex items-center py-1">
                    <div className="flex-grow border-t border-white/10" />
                    <span className="px-3 text-[11px] text-[#7D7970]">o con correo y contraseña</span>
                    <div className="flex-grow border-t border-white/10" />
                  </div>

                  <form onSubmit={handleEmailAuth} className="space-y-3">
                    <div className="flex gap-2 p-1 rounded-xl bg-[#161512] border border-[#2E2C27]">
                      <button
                        type="button"
                        onClick={() => setAuthMode('login')}
                        className={`flex-1 h-8 rounded-lg text-xs font-semibold ${
                          authMode === 'login' ? 'bg-[#2C2924] text-[#F3F1EC]' : 'text-[#9D988F]'
                        }`}
                      >
                        Iniciar sesión
                      </button>
                      <button
                        type="button"
                        onClick={() => setAuthMode('register')}
                        className={`flex-1 h-8 rounded-lg text-xs font-semibold ${
                          authMode === 'register' ? 'bg-[#2C2924] text-[#F3F1EC]' : 'text-[#9D988F]'
                        }`}
                      >
                        Crear cuenta nueva
                      </button>
                    </div>

                    <input
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="tu@correo.com"
                      className="w-full h-10 px-3 rounded-xl bg-[#161512] border border-[#34302A] text-sm text-[#F3F1EC]"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Contraseña (mínimo 6 caracteres)"
                      className="w-full h-10 px-3 rounded-xl bg-[#161512] border border-[#34302A] text-sm text-[#F3F1EC]"
                    />

                    {authError && (
                      <p className="text-xs text-[#E88C88] bg-[#CA3431]/15 border border-[#CA3431]/30 rounded-lg p-2.5">
                        {authError}
                      </p>
                    )}
                    {authInfo && (
                      <p className="text-xs text-[#95C662] bg-[#81B64C]/15 border border-[#81B64C]/30 rounded-lg p-2.5">
                        {authInfo}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={authBusy}
                      className="w-full h-10 rounded-xl bg-[#81B64C] hover:bg-[#93C85E] text-[#11150D] font-bold text-sm"
                    >
                      {authBusy
                        ? 'Procesando…'
                        : authMode === 'register'
                          ? 'Crear cuenta con correo'
                          : 'Entrar con correo'}
                    </button>
                  </form>
                </>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2B: ONBOARDING FIDE LEVEL SELECTION */}
          {/* ============================================================== */}
          {tab !== 'plans' && needsOnboarding && (
            <form onSubmit={handleCompleteOnboarding} className="space-y-4">
              <div className="space-y-1">
                <h3 className="font-display font-bold text-lg text-[#F3F1EC] flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-[#81B64C]" />
                  Configura tu Cuenta y Nivel de Ajedrez
                </h3>
                <p className="text-xs text-[#B4B0A8]">
                  Tu Elo inicial se asignará en Bala, Blitz y Rápidas y subirá o bajará por separado
                  en tus partidas online.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[#9D988F] mb-1">Nombre de usuario</label>
                  <input
                    type="text"
                    required
                    value={obUsername}
                    onChange={(e) => setObUsername(e.target.value)}
                    placeholder="ej. maestro_col"
                    className="w-full h-10 px-3 rounded-xl bg-[#161512] border border-[#34302A] text-sm text-[#F3F1EC]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#9D988F] mb-1">Nombre visible</label>
                  <input
                    type="text"
                    required
                    value={obDisplayName}
                    onChange={(e) => setObDisplayName(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#161512] border border-[#34302A] text-sm text-[#F3F1EC]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[#9D988F] mb-1">País</label>
                  <select
                    value={obCountry}
                    onChange={(e) => setObCountry(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#161512] border border-[#34302A] text-sm text-[#F3F1EC]"
                  >
                    {COUNTRY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#9D988F] mb-1">Avatar</label>
                  <div className="flex items-center gap-1.5">
                    {AVATAR_OPTIONS.map((av) => (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() => setObAvatar(av.id)}
                        className={`p-0.5 rounded-xl border-2 transition-all ${
                          obAvatar === av.id ? 'border-[#81B64C] scale-105' : 'border-transparent opacity-70'
                        }`}
                      >
                        <PlayerAvatar avatar={av.id} size="sm" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-[11px] text-[#9D988F]">
                  Elige tu nivel inicial (FIDE / Chess.com)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(Object.keys(SKILL_STARTING_ELO) as SkillLevel[]).map((lvl) => {
                    const meta = SKILL_STARTING_ELO[lvl];
                    const selected = obLevel === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setObLevel(lvl)}
                        className={`text-left p-3 rounded-xl border transition-all ${
                          selected
                            ? 'bg-[#81B64C]/18 border-[#81B64C] text-[#F3F1EC]'
                            : 'bg-[#161512] border-[#302D27] text-[#B4B0A8] hover:border-[#4A463E]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-sm">{meta.label}</span>
                          <span className="font-mono text-xs font-bold text-[#D9A441]">
                            {meta.elo} Elo
                          </span>
                        </div>
                        <p className="text-[11px] text-[#9D988F] mt-1">{meta.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {authError && <p className="text-xs text-[#E88C88]">{authError}</p>}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full h-11 rounded-xl bg-[#81B64C] hover:bg-[#93C85E] text-[#11150D] font-bold text-sm"
              >
                {authBusy ? 'Creando cuenta…' : 'Crear Perfil y Entrar al Ranking'}
              </button>
            </form>
          )}

          {/* ============================================================== */}
          {/* TAB 2C: FULL PROFILE + STATS + EDIT + CLOUD HISTORY */}
          {/* ============================================================== */}
          {tab !== 'plans' && firebaseUser && profile && (
            <div className="space-y-4">
              {/* Profile Header Card */}
              <div className="rounded-xl bg-[#24211D] border border-white/[0.08] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerAvatar avatar={profile.avatar} name={profile.displayName} size="lg" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <FideTitleTag title={(profile.titulo || profile.fideTitle) as any} />
                      <span className="font-display font-bold text-lg text-[#F3F1EC] truncate">
                        {profile.displayName}
                      </span>
                      <PlanCrownBadge plan={(profile.planActivo || profile.plan) as any} planExpiresAt={profile.vencimientoPlan || profile.planExpiresAt} />
                      <span>{getCountryFlag(profile.pais || profile.country)}</span>
                    </div>
                    <p className="text-xs text-[#9D988F]">
                      @{profile.usuario || profile.username || 'jugador'} · {SKILL_STARTING_ELO[profile.skillLevel || 'intermedio'].label}
                    </p>
                    {(profile.biografia || profile.bio) && (
                      <p className="text-xs text-[#D2CEC6] mt-1">{profile.biografia || profile.bio}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {isAdminAccount(firebaseUser?.email || profile.email) && onOpenAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAdmin();
                      }}
                      className="h-9 px-3 rounded-lg bg-[#D9A441] hover:bg-[#E8B85B] text-[#171208] text-xs font-bold inline-flex items-center gap-1.5 shadow-md"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      Panel Admin
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditing((v) => !v)}
                    className="h-9 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-[#F3F1EC] inline-flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    {editing ? 'Cancelar' : 'Editar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => signOut(auth)}
                    className="h-9 px-3 rounded-lg bg-[#CA3431]/15 hover:bg-[#CA3431]/25 text-xs font-semibold text-[#E88C88] inline-flex items-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Salir
                  </button>
                </div>
              </div>

              {profileNotice && (
                <p className="text-xs text-[#95C662] bg-[#81B64C]/15 border border-[#81B64C]/30 rounded-lg px-3 py-2">
                  {profileNotice}
                </p>
              )}

              {/* Edit Profile Form */}
              {editing ? (
                <form
                  onSubmit={handleSaveProfile}
                  className="rounded-xl bg-[#161512] border border-[#34302A] p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#9D988F] mb-1">Usuario (@)</label>
                      <input
                        type="text"
                        required
                        value={editUsername}
                        onChange={(e) => setEditUsername(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg bg-[#211F1C] border border-[#35322C] text-xs text-[#F3F1EC]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#9D988F] mb-1">Nombre visible</label>
                      <input
                        type="text"
                        required
                        value={editDisplay}
                        onChange={(e) => setEditDisplay(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg bg-[#211F1C] border border-[#35322C] text-xs text-[#F3F1EC]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#9D988F] mb-1">País</label>
                      <select
                        value={editCountry}
                        onChange={(e) => setEditCountry(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg bg-[#211F1C] border border-[#35322C] text-xs text-[#F3F1EC]"
                      >
                        {COUNTRY_OPTIONS.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.flag} {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#9D988F] mb-1">
                        Apertura favorita
                      </label>
                      <select
                        value={editOpening}
                        onChange={(e) => setEditOpening(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg bg-[#211F1C] border border-[#35322C] text-xs text-[#F3F1EC]"
                      >
                        {OPENING_CATALOG.slice(0, 40).map((op) => (
                          <option key={op.id} value={op.name}>
                            {op.eco} · {op.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#9D988F] mb-1">Avatar</label>
                    <div className="flex flex-wrap items-center gap-2">
                      {AVATAR_OPTIONS.map((av) => (
                        <button
                          key={av.id}
                          type="button"
                          onClick={() => setEditAvatar(av.id)}
                          className={`p-0.5 rounded-xl border-2 ${
                            editAvatar === av.id ? 'border-[#81B64C]' : 'border-transparent opacity-70'
                          }`}
                        >
                          <PlayerAvatar avatar={av.id} size="sm" />
                        </button>
                      ))}
                      {firebaseUser.photoURL && (
                        <button
                          type="button"
                          onClick={() => setEditAvatar(firebaseUser.photoURL || 'king_gold')}
                          className={`p-0.5 rounded-xl border-2 ${
                            editAvatar === firebaseUser.photoURL
                              ? 'border-[#81B64C]'
                              : 'border-transparent opacity-70'
                          }`}
                        >
                          <PlayerAvatar avatar={firebaseUser.photoURL} size="sm" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#9D988F] mb-1">
                      Sobre ti / Bio ({editBio.length}/180)
                    </label>
                    <textarea
                      maxLength={180}
                      rows={2}
                      value={editBio}
                      onChange={(e) => setEditBio(e.target.value)}
                      placeholder="Ej. Jugador táctico de Siciliana y fan de Mikhail Tal."
                      className="w-full p-2.5 rounded-lg bg-[#211F1C] border border-[#35322C] text-xs text-[#F3F1EC]"
                    />
                  </div>

                  <button
                    type="submit"
                    className="h-9 px-4 rounded-lg bg-[#81B64C] text-[#11150D] font-bold text-xs"
                  >
                    Guardar cambios
                  </button>
                </form>
              ) : (
                <>
                  {/* 3 Independent Ratings */}
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="rounded-xl bg-[#161512] border border-white/[0.06] p-3 text-center">
                      <p className="text-[11px] text-[#9D988F]">⚡ Bala</p>
                      <p className="font-mono font-bold text-lg text-[#F3F1EC] tabular-nums">
                        {profile.eloBullet}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#161512] border border-white/[0.06] p-3 text-center">
                      <p className="text-[11px] text-[#9D988F]">🔥 Blitz</p>
                      <p className="font-mono font-bold text-lg text-[#D9A441] tabular-nums">
                        {profile.eloBlitz}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#161512] border border-white/[0.06] p-3 text-center">
                      <p className="text-[11px] text-[#9D988F]">⏱️ Rápidas</p>
                      <p className="font-mono font-bold text-lg text-[#81B64C] tabular-nums">
                        {profile.eloRapid}
                      </p>
                    </div>
                  </div>

                  {/* Stats & Elo Sparkline */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl bg-[#161512] border border-white/[0.06] p-3 space-y-2">
                      <p className="text-xs font-semibold text-[#F3F1EC]">Estadísticas PvP</p>
                      <div className="grid grid-cols-3 gap-2 text-center text-xs">
                        <div className="rounded-lg bg-[#81B64C]/12 p-2">
                          <div className="font-mono font-bold text-[#95C662]">{profile.wins}</div>
                          <div className="text-[10px] text-[#9D988F]">Victorias</div>
                        </div>
                        <div className="rounded-lg bg-white/[0.04] p-2">
                          <div className="font-mono font-bold text-[#D2CEC6]">{profile.draws}</div>
                          <div className="text-[10px] text-[#9D988F]">Tablas</div>
                        </div>
                        <div className="rounded-lg bg-[#CA3431]/12 p-2">
                          <div className="font-mono font-bold text-[#E88C88]">{profile.losses}</div>
                          <div className="text-[10px] text-[#9D988F]">Derrotas</div>
                        </div>
                      </div>
                      <p className="text-[11px] text-[#9D988F]">
                        Victorias con Blancas: <strong className="text-[#F3F1EC]">{profile.whiteWins}</strong> ·
                        Con Negras: <strong className="text-[#F3F1EC]">{profile.blackWins}</strong>
                      </p>
                      <p className="text-[11px] text-[#9D988F] truncate">
                        Apertura favorita: <strong className="text-[#D9A441]">{profile.favoriteOpening}</strong>
                      </p>
                    </div>

                    <div className="rounded-xl bg-[#161512] border border-white/[0.06] p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-[#F3F1EC]">Evolución de Elo</p>
                        <span className="text-[10px] font-mono text-[#9D988F]">
                          Racha diaria: {profile.dailyStreak}d
                        </span>
                      </div>
                      {eloPoints.length >= 2 ? (
                        <svg viewBox="0 0 200 60" className="w-full h-14 overflow-visible">
                          <polyline
                            fill="none"
                            stroke="#81B64C"
                            strokeWidth="2.5"
                            strokeLinejoin="round"
                            strokeLinecap="round"
                            points={eloPoints
                              .map((p, i) => {
                                const x = (i / Math.max(1, eloPoints.length - 1)) * 192 + 4;
                                const y = 52 - ((p.elo - minElo) / (maxElo - minElo)) * 44;
                                return `${x},${y}`;
                              })
                              .join(' ')}
                          />
                        </svg>
                      ) : (
                        <p className="text-[11px] text-[#7D7970] py-4 text-center">
                          Juega partidas Online PvP para ver tu curva de Elo.
                        </p>
                      )}
                      {!userHasPro && (
                        <button
                          type="button"
                          onClick={() => setTab('plans')}
                          className="w-full h-8 rounded-lg bg-[#D9A441]/15 hover:bg-[#D9A441]/25 border border-[#D9A441]/35 text-[11px] font-semibold text-[#E8BC66] inline-flex items-center justify-center gap-1.5"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          Mejorar a PRO por Nequi
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Achievements */}
                  <div className="rounded-xl bg-[#161512] border border-white/[0.06] p-3 space-y-2">
                    <p className="text-xs font-semibold text-[#F3F1EC] flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-[#D9A441]" />
                      Logros desbloqueados ({profile.achievements?.length || 0})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(profile.achievements || ['first_account']).map((ach) => {
                        const info = ACHIEVEMENT_META[ach] || { label: ach, desc: '' };
                        return (
                          <span
                            key={ach}
                            title={info.desc}
                            className="px-2 py-1 rounded-lg bg-[#D9A441]/12 border border-[#D9A441]/30 text-[11px] text-[#F3D27A]"
                          >
                            {info.label}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  {/* Cloud Game History */}
                  {cloudGames.length > 0 && (
                    <div className="rounded-xl bg-[#161512] border border-white/[0.06] p-3 space-y-2">
                      <p className="text-xs font-semibold text-[#F3F1EC] flex items-center gap-1.5">
                        <History className="w-4 h-4 text-[#81B64C]" />
                        Partidas Online Guardadas
                      </p>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {cloudGames.map((g) => (
                          <div
                            key={g.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#211F1C] border border-white/[0.05]"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-[#F3F1EC] truncate">
                                {g.whiteName} vs {g.blackName} · {g.result}
                              </p>
                              <p className="text-[10px] text-[#9D988F]">
                                {g.mode} ({g.timeControl}) {g.openingName ? `· ${g.openingName}` : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenPgnInAnalyzer(g.pgn, g.blackUid === profile.uid);
                              }}
                              className="h-7 px-2.5 rounded-md bg-[#81B64C]/18 hover:bg-[#81B64C]/30 text-[#95C662] text-[11px] font-semibold shrink-0"
                            >
                              Revisar
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
