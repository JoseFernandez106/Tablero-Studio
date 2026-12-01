import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import {
  adminCreateActivationCode,
  adminDeleteCode,
  adminFetchAllAccounts,
  adminFetchCodes,
  adminUpdateUser,
} from '../services/cloudService';
import type {
  ActivationCodeRecord,
  FideTitle,
  PublicProfile,
  SubscriptionPlan,
  UserPrivate,
} from '../types/chess';
import { FideTitleTag, PlanCrownBadge, PlayerAvatar } from './PlayerBadges';

interface AdminPanelViewProps {
  adminUid: string;
}

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({ adminUid }) => {
  const [subTab, setSubTab] = useState<'users' | 'codes' | 'fairplay'>('users');
  const [accounts, setAccounts] = useState<Array<{ profile: PublicProfile; priv: UserPrivate | null }>>([]);
  const [codes, setCodes] = useState<ActivationCodeRecord[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // New Code Form
  const [newCodePlan, setNewCodePlan] = useState<'insignia' | 'pro_monthly' | 'pro_annual'>('pro_monthly');
  const [newCodeDays, setNewCodeDays] = useState<number>(30);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [accList, codeList] = await Promise.all([
        adminFetchAllAccounts(),
        adminFetchCodes(),
      ]);
      setAccounts(accList);
      setCodes(codeList);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Error cargando datos del panel admin.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleGenerateCode = async () => {
    setNotice(null);
    try {
      const created = await adminCreateActivationCode({
        adminUid,
        plan: newCodePlan,
        diasDuracion: newCodeDays,
      });
      setCodes((prev) => [created, ...prev]);
      setNotice(`Código ${created.code} generado listo para enviar por WhatsApp/Telegram.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Error generando código.');
    }
  };

  const handlePlanChange = async (uid: string, planActivo: 'gratis' | 'insignia' | 'pro_monthly' | 'pro_annual') => {
    const days = planActivo === 'pro_annual' ? 365 : 30;
    await adminUpdateUser({ uid, planActivo, durationDays: days });
    setNotice(`Plan actualizado a ${planActivo} para ${uid}.`);
    void loadData();
  };

  const handleTitleChange = async (uid: string, titulo: string) => {
    await adminUpdateUser({ uid, titulo });
    setNotice(`Título actualizado a ${titulo || 'ninguno'}.`);
    void loadData();
  };

  const handleResetFairPlay = async (uid: string) => {
    await adminUpdateUser({ uid, resetFairPlay: true });
    setNotice('Cuenta restaurada y seguimiento Fair Play reiniciado.');
    void loadData();
  };

  const filteredAccounts = accounts.filter(({ profile, priv }) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const usr = profile.usuario || profile.username || '';
    return (
      usr.toLowerCase().includes(q) ||
      profile.displayName.toLowerCase().includes(q) ||
      (priv?.email || '').toLowerCase().includes(q)
    );
  });

  const flaggedAccounts = accounts.filter(
    ({ profile, priv }) => profile.banned || priv?.watchlistFlag || (priv?.suspiciousWinStreak || 0) >= 10
  );

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#211F1C] border border-[#D9A441]/40 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-lg text-[#F3F1EC] flex items-center gap-2">
            <Crown className="w-5 h-5 text-[#D9A441]" />
            Panel Web Administrador · Ajedrez
          </h2>
          <p className="text-xs text-[#B4B0A8]">
            Controla usuarios, activa cuentas PRO pagadas por Nequi, asigna insignias GM/FIDE y revisa
            cuentas en seguimiento anti-trampas.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="h-9 px-3.5 rounded-xl bg-[#2C2924] hover:bg-[#38342D] text-xs font-semibold text-[#F3F1EC] inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {/* Subtabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubTab('users')}
          className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
            subTab === 'users'
              ? 'bg-[#81B64C] text-[#11150D]'
              : 'bg-[#211F1C] text-[#B4B0A8] border border-white/[0.08]'
          }`}
        >
          <Users className="w-4 h-4" />
          Usuarios ({accounts.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('codes')}
          className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
            subTab === 'codes'
              ? 'bg-[#D9A441] text-[#171208]'
              : 'bg-[#211F1C] text-[#B4B0A8] border border-white/[0.08]'
          }`}
        >
          <KeyRound className="w-4 h-4" />
          Códigos Nequi ({codes.filter((c) => !c.usado && !c.used).length} activos)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('fairplay')}
          className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
            subTab === 'fairplay'
              ? 'bg-[#CA3431] text-white'
              : 'bg-[#211F1C] text-[#B4B0A8] border border-white/[0.08]'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          Seguimiento & Apelaciones ({flaggedAccounts.length})
        </button>
      </div>

      {notice && (
        <div className="rounded-xl bg-[#81B64C]/15 border border-[#81B64C]/35 px-3.5 py-2.5 text-xs text-[#C6E89F]">
          {notice}
        </div>
      )}

      {/* TAB 1: USERS */}
      {subTab === 'users' && (
        <div className="rounded-2xl bg-[#211F1C] border border-white/[0.08] p-4 space-y-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por @usuario, nombre o correo…"
            className="w-full h-10 px-3 rounded-xl bg-[#161512] border border-[#34302A] text-xs text-[#F3F1EC]"
          />

          <div className="space-y-2 max-h-[58vh] overflow-y-auto">
            {filteredAccounts.map(({ profile, priv }) => {
              const currentPlan = profile.planActivo || profile.plan || 'gratis';
              const currentTitle = profile.titulo || profile.fideTitle || '';
              const usernameDisplay = profile.usuario || profile.username || '';
              return (
                <div
                  key={profile.uid}
                  className="rounded-xl bg-[#161512] border border-white/[0.06] p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PlayerAvatar avatar={profile.avatar} name={profile.displayName} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <FideTitleTag title={currentTitle as any} />
                        <span className="text-sm font-semibold text-[#F3F1EC] truncate">
                          {profile.displayName}
                        </span>
                        <PlanCrownBadge plan={currentPlan as any} planExpiresAt={profile.vencimientoPlan || profile.planExpiresAt} />
                        {profile.banned && (
                          <span className="px-1.5 py-0.5 rounded bg-[#CA3431]/25 text-[#FF9B99] text-[10px] font-bold">
                            SUSPENDIDO
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#9D988F] truncate">
                        @{usernameDisplay} · {priv?.email || profile.email || 'sin correo'} · Blitz {profile.eloBlitz || profile.elo}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={currentPlan}
                      onChange={(e) => void handlePlanChange(profile.uid, e.target.value as any)}
                      className="h-8 px-2 rounded-lg bg-[#24211D] border border-[#38342D] text-xs text-[#F3F1EC]"
                    >
                      <option value="gratis">Gratis</option>
                      <option value="insignia">Insignia Aura ($5k)</option>
                      <option value="pro_monthly">PRO Mensual ($25k)</option>
                      <option value="pro_annual">PRO Anual ($150k)</option>
                    </select>

                    <select
                      value={currentTitle}
                      onChange={(e) => void handleTitleChange(profile.uid, e.target.value)}
                      className="h-8 px-2 rounded-lg bg-[#24211D] border border-[#38342D] text-xs text-[#F3F1EC]"
                    >
                      <option value="">Sin título FIDE</option>
                      <option value="GM">GM</option>
                      <option value="IM">IM</option>
                      <option value="FM">FM</option>
                      <option value="CM">CM</option>
                    </select>

                    {profile.banned && (
                      <button
                        type="button"
                        onClick={() => void handleResetFairPlay(profile.uid)}
                        className="h-8 px-2.5 rounded-lg bg-[#81B64C]/20 text-[#95C662] text-xs font-semibold"
                      >
                        Desbanear
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: NEQUI ACTIVATION CODES */}
      {subTab === 'codes' && (
        <div className="rounded-2xl bg-[#211F1C] border border-white/[0.08] p-4 space-y-4">
          <div className="flex flex-wrap items-end gap-2.5 bg-[#161512] border border-[#34302A] p-3 rounded-xl">
            <div>
              <label className="block text-[11px] text-[#9D988F] mb-1">Tipo de Plan</label>
              <select
                value={newCodePlan}
                onChange={(e) => {
                  const val = e.target.value as 'insignia' | 'pro_monthly' | 'pro_annual';
                  setNewCodePlan(val);
                  setNewCodeDays(val === 'pro_annual' ? 365 : 30);
                }}
                className="h-9 px-3 rounded-lg bg-[#24211D] border border-[#38342D] text-xs text-[#F3F1EC]"
              >
                <option value="insignia">Insignia Aura ($5.000/mes)</option>
                <option value="pro_monthly">PRO Mensual ($25.000/mes)</option>
                <option value="pro_annual">PRO Anual ($150.000/año)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-[#9D988F] mb-1">Duración (días)</label>
              <input
                type="number"
                min={1}
                max={3650}
                value={newCodeDays}
                onChange={(e) => setNewCodeDays(Number(e.target.value) || 30)}
                className="w-24 h-9 px-3 rounded-lg bg-[#24211D] border border-[#38342D] text-xs text-[#F3F1EC]"
              />
            </div>

            <button
              type="button"
              onClick={() => void handleGenerateCode()}
              className="h-9 px-4 rounded-lg bg-[#D9A441] hover:bg-[#E8B85B] text-[#171208] font-bold text-xs"
            >
              Generar Código Único
            </button>
          </div>

          <div className="space-y-2 max-h-[50vh] overflow-y-auto">
            {codes.map((c) => {
              const isUsed = c.usado || c.used;
              const daysVal = c.diasDuracion || 30;
              const usedByVal = c.usadoPor || c.usedBy || '';
              const dateVal = String(c.fechaCreacion || c.usedAt || '').slice(0, 10);
              return (
                <div
                  key={c.code}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#161512] border border-white/[0.06]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-xs text-[#F3F1EC]">{c.code}</span>
                      <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-[10px] text-[#D9A441]">
                        {c.plan} · {daysVal}d
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          isUsed
                            ? 'bg-[#CA3431]/20 text-[#E88C88]'
                            : 'bg-[#81B64C]/20 text-[#95C662]'
                        }`}
                      >
                        {isUsed ? 'Canjeado' : 'Disponible'}
                      </span>
                    </div>
                    {isUsed && (
                      <p className="text-[10px] text-[#9D988F] mt-0.5">
                        Usado por: {usedByVal} {dateVal ? `(${dateVal})` : ''}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isUsed && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(c.code);
                          setCopiedCode(c.code);
                          window.setTimeout(() => setCopiedCode(null), 1500);
                        }}
                        className="h-8 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs text-[#F3F1EC] inline-flex items-center gap-1"
                      >
                        {copiedCode === c.code ? <Check className="w-3.5 h-3.5 text-[#81B64C]" /> : <Copy className="w-3.5 h-3.5" />}
                        Copiar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await adminDeleteCode(c.code);
                        setCodes((prev) => prev.filter((x) => x.code !== c.code));
                      }}
                      className="h-8 w-8 rounded-lg bg-[#CA3431]/15 hover:bg-[#CA3431]/30 text-[#E88C88] inline-flex items-center justify-center"
                      aria-label="Eliminar código"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: FAIR PLAY WATCHLIST & APPEALS */}
      {subTab === 'fairplay' && (
        <div className="rounded-2xl bg-[#211F1C] border border-white/[0.08] p-4 space-y-3">
          {flaggedAccounts.length === 0 ? (
            <div className="text-center py-8 space-y-2">
              <ShieldCheck className="w-8 h-8 text-[#81B64C] mx-auto" />
              <p className="text-xs text-[#B4B0A8]">
                No hay cuentas en vigilancia silenciosa (10+) ni suspendidas (16+) en este momento.
              </p>
            </div>
          ) : (
            flaggedAccounts.map(({ profile, priv }) => {
              const usr = profile.usuario || profile.username || '';
              return (
                <div
                  key={profile.uid}
                  className="rounded-xl bg-[#161512] border border-[#CA3431]/30 p-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#F3F1EC]">
                      {profile.displayName} (@{usr})
                    </p>
                    <p className="text-xs text-[#B4B0A8]">
                      Racha sospechosa: <strong className="text-[#E58F2A]">{priv?.suspiciousWinStreak || 0}/16</strong> ·
                      Estado: <strong>{profile.banned ? 'SUSPENDIDO' : 'EN SEGUIMIENTO SILENCIOSO'}</strong> ·
                      Apelación Fischer: <strong>{priv?.appealStatus || 'none'}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleResetFairPlay(profile.uid)}
                    className="h-9 px-3 rounded-lg bg-[#81B64C] text-[#11150D] font-bold text-xs"
                  >
                    Restaurar / Limpiar
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
