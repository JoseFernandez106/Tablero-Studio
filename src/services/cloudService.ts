import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  ActivationCodeRecord,
  AppealStatus,
  CloudGameHistoryRecord,
  FriendshipRecord,
  PublicProfile,
  PvpMatchRecord,
  PvpMode,
  SkillLevel,
  UserPrivate,
} from '../types/chess';
import { DEFAULT_FEN } from '../utils/chessHelpers';
import { ADMIN_EMAIL, OperationType, auth, db, handleFirestoreError } from './firebase';
import { getApiBaseUrl } from './integrityGuard';

export const SKILL_STARTING_ELO: Record<SkillLevel, { label: string; elo: number; desc: string }> = {
  principiante: { label: 'Principiante', elo: 500, desc: 'Aprendiendo reglas, mates básicos y desarrollo.' },
  intermedio: { label: 'Intermedio', elo: 1100, desc: 'Táctica cotidiana, principios de apertura y finales.' },
  avanzado: { label: 'Avanzado', elo: 1550, desc: 'Planes estratégicos, cálculo sólido y repertorio.' },
  gran_maestro: { label: 'Gran Maestro', elo: 2700, desc: 'Nivel élite FIDE, precisión y teoría profunda.' },
};

export function isPlanActive(profile: PublicProfile | null): boolean {
  if (!profile || !profile.planActivo || profile.planActivo === 'gratis') return false;
  if (!profile.vencimientoPlan) return true;
  const exp = Date.parse(profile.vencimientoPlan);
  if (Number.isNaN(exp)) return true;
  return exp > Date.now();
}

export function isProActive(profile: PublicProfile | null): boolean {
  if (!profile) return false;
  const plan = profile.planActivo || profile.plan;
  if (plan !== 'pro_monthly' && plan !== 'pro_annual') return false;
  return isPlanActive(profile);
}

export function isAnnualActive(profile: PublicProfile | null): boolean {
  if (!profile) return false;
  const plan = profile.planActivo || profile.plan;
  if (plan !== 'pro_annual') return false;
  return isPlanActive(profile);
}

export function isAdminAccount(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
}

export function sanitizeUsername(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '_')
    .replace(/_{2,}/g, '_')
    .slice(0, 24);
  return cleaned.length >= 2 ? cleaned : `jugador_${Math.floor(100 + Math.random() * 899)}`;
}

export async function fetchMyAccountDocs(uid: string): Promise<{
  profile: PublicProfile | null;
  priv: UserPrivate | null;
}> {
  const pubPath = `usuarios/${uid}`;
  const privPath = `userPrivate/${uid}`;
  try {
    const [pubSnap, privSnap] = await Promise.all([
      getDoc(doc(db, 'usuarios', uid)),
      getDoc(doc(db, 'userPrivate', uid)),
    ]);
    return {
      profile: pubSnap.exists() ? (pubSnap.data() as PublicProfile) : null,
      priv: privSnap.exists() ? (privSnap.data() as UserPrivate) : null,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `${pubPath}|${privPath}`);
  }
}

export function subscribeMyProfile(
  uid: string,
  onChange: (profile: PublicProfile | null) => void
): Unsubscribe {
  const path = `usuarios/${uid}`;
  return onSnapshot(
    doc(db, 'usuarios', uid),
    (snap) => {
      onChange(snap.exists() ? (snap.data() as PublicProfile) : null);
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export function subscribeMyPrivate(
  uid: string,
  onChange: (priv: UserPrivate | null) => void
): Unsubscribe {
  const path = `userPrivate/${uid}`;
  return onSnapshot(
    doc(db, 'userPrivate', uid),
    (snap) => {
      onChange(snap.exists() ? (snap.data() as UserPrivate) : null);
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export async function createInitialAccountDocs(params: {
  uid: string;
  email: string;
  usuario: string;
  displayName: string;
  pais: string;
  avatar: string;
  skillLevel: SkillLevel;
}): Promise<void> {
  const startElo = SKILL_STARTING_ELO[params.skillLevel].elo;
  const safeUsername = sanitizeUsername(params.usuario || params.email.split('@')[0]);
  const safeDisplay = params.displayName.trim().slice(0, 40) || safeUsername;
  const nowIso = new Date().toISOString();
  const futureIso = new Date(Date.now() + 3650 * 86_400_000).toISOString();

  const usuarioData: PublicProfile = {
    uid: params.uid,
    email: params.email.slice(0, 120),
    usuario: safeUsername,
    displayName: safeDisplay,
    avatar: params.avatar.slice(0, 64) || 'king_gold',
    pais: (params.pais || 'CO').slice(0, 8),
    biografia: '',
    aperturaFavorita: 'Apertura Española (Ruy López)',
    elo: startElo,
    eloBullet: startElo,
    eloBlitz: startElo,
    eloRapid: startElo,
    eloHistory: [{ mode: 'blitz', elo: startElo, at: nowIso }],
    wins: 0,
    draws: 0,
    losses: 0,
    whiteWins: 0,
    blackWins: 0,
    planActivo: 'gratis',
    vencimientoPlan: futureIso,
    titulo: '',
    estadoCuenta: 'activa',
    plan: 'free',
    planExpiresAt: '',
    fideTitle: 'none',
    username: safeUsername,
    bio: '',
    country: params.pais || 'CO',
    favoriteOpening: 'Apertura Española (Ruy López)',
    skillLevel: params.skillLevel,
    achievements: ['first_account'],
    dailyStreak: 0,
    lastDailyDate: '',
    puzzleRating: 1200,
    puzzleBestRush: 0,
    coordBestScore: 0,
    banned: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const privateData: UserPrivate = {
    uid: params.uid,
    email: params.email.slice(0, 120),
    suspiciousWinStreak: 0,
    watchlistFlag: false,
    banned: false,
    appealStatus: 'none',
    appealAttempts: 0,
    lastAppealAt: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'usuarios', params.uid), usuarioData, { merge: true });
    try {
      await setDoc(doc(db, 'userPrivate', params.uid), privateData, { merge: true });
    } catch {
      // non-critical auxiliary doc
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `usuarios/${params.uid}`);
  }
}

export async function updateEditableProfile(
  uid: string,
  updates: {
    usuario: string;
    displayName: string;
    avatar: string;
    pais: string;
    biografia: string;
    aperturaFavorita: string;
  }
): Promise<void> {
  const path = `usuarios/${uid}`;
  try {
    const cleanUser = sanitizeUsername(updates.usuario);
    await updateDoc(doc(db, 'usuarios', uid), {
      usuario: cleanUser,
      username: cleanUser,
      displayName: updates.displayName.trim().slice(0, 40) || 'Jugador',
      avatar: updates.avatar.slice(0, 64),
      pais: updates.pais.slice(0, 8),
      country: updates.pais.slice(0, 8),
      biografia: updates.biografia.trim().slice(0, 180),
      bio: updates.biografia.trim().slice(0, 180),
      aperturaFavorita: updates.aperturaFavorita.trim().slice(0, 80),
      favoriteOpening: updates.aperturaFavorita.trim().slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function syncTrainingProgressToProfile(
  uid: string,
  updates: Partial<
    Pick<
      PublicProfile,
      'achievements' | 'dailyStreak' | 'lastDailyDate' | 'puzzleRating' | 'puzzleBestRush' | 'coordBestScore'
    >
  >
): Promise<void> {
  const path = `usuarios/${uid}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.achievements) payload.achievements = updates.achievements.slice(0, 25);
  if (typeof updates.dailyStreak === 'number') payload.dailyStreak = updates.dailyStreak;
  if (typeof updates.lastDailyDate === 'string') payload.lastDailyDate = updates.lastDailyDate.slice(0, 20);
  if (typeof updates.puzzleRating === 'number') {
    payload.puzzleRating = Math.max(400, Math.min(3500, updates.puzzleRating));
  }
  if (typeof updates.puzzleBestRush === 'number') {
    payload.puzzleBestRush = Math.max(0, Math.min(500, updates.puzzleBestRush));
  }
  if (typeof updates.coordBestScore === 'number') {
    payload.coordBestScore = Math.max(0, Math.min(500, updates.coordBestScore));
  }

  try {
    await updateDoc(doc(db, 'usuarios', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function redeemActivationCode(
  uid: string,
  rawCode: string
): Promise<{ plan: 'insignia' | 'pro_monthly' | 'pro_annual'; expiresAt: string }> {
  const codeId = rawCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (codeId.length < 3) {
    throw new Error('Código inválido. Verifica los caracteres e inténtalo de nuevo.');
  }

  const codeRef = doc(db, 'codigos_promo', codeId);
  const userRef = doc(db, 'usuarios', uid);

  let planResult: 'insignia' | 'pro_monthly' | 'pro_annual' = 'pro_monthly';
  let expiresDate = new Date(Date.now() + 30 * 86_400_000).toISOString();

  try {
    await runTransaction(db, async (transaction) => {
      const codeSnap = await transaction.get(codeRef);
      if (!codeSnap.exists()) {
        throw new Error('Ese código no existe en la base de datos.');
      }
      const codeData = codeSnap.data() as ActivationCodeRecord;
      if (codeData.usado || codeData.used) {
        throw new Error('Este código ya fue canjeado anteriormente.');
      }

      const days = codeData.diasDuracion || 30;
      planResult = codeData.plan || 'pro_monthly';
      const expMs = Date.now() + days * 86_400_000;
      expiresDate = new Date(expMs).toISOString();

      transaction.update(codeRef, {
        usado: true,
        used: true,
        usadoPor: uid,
        usedBy: uid,
        fechaCreacion: codeData.fechaCreacion || new Date().toISOString(),
      });

      transaction.update(userRef, {
        planActivo: planResult,
        plan: planResult,
        vencimientoPlan: expiresDate,
        planExpiresAt: expiresDate,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error) throw err;
    handleFirestoreError(err, OperationType.WRITE, `codigos_promo/${codeId}`);
  }

  return { plan: planResult, expiresAt: expiresDate };
}

export async function fetchLeaderboard(mode: PvpMode, maxRows = 50): Promise<PublicProfile[]> {
  const eloField = mode === 'bullet' ? 'eloBullet' : mode === 'blitz' ? 'eloBlitz' : 'eloRapid';
  const path = 'usuarios';
  try {
    const q = query(
      collection(db, 'usuarios'),
      where('banned', '==', false),
      orderBy(eloField, 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PublicProfile);
  } catch (err) {
    try {
      const qFallback = query(
        collection(db, 'usuarios'),
        where('banned', '==', false),
        limit(120)
      );
      const snap = await getDocs(qFallback);
      const list = snap.docs.map((d) => d.data() as PublicProfile);
      return list.sort((a, b) => b[eloField] - a[eloField]).slice(0, maxRows);
    } catch (innerErr) {
      handleFirestoreError(innerErr || err, OperationType.LIST, path);
    }
  }
}

export async function searchPublicPlayers(searchText: string): Promise<PublicProfile[]> {
  const path = 'usuarios';
  const qLower = searchText.trim().toLowerCase().replace(/^@/, '');
  try {
    const q = query(
      collection(db, 'usuarios'),
      where('banned', '==', false),
      limit(100)
    );
    const snap = await getDocs(q);
    const all = snap.docs.map((d) => d.data() as PublicProfile);
    if (!qLower) return all.slice(0, 20);
    return all
      .filter(
        (p) =>
          (p.usuario || p.username || '').toLowerCase().includes(qLower) ||
          p.displayName.toLowerCase().includes(qLower)
      )
      .slice(0, 25);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function getPublicProfileById(uid: string): Promise<PublicProfile | null> {
  const path = `usuarios/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'usuarios', uid));
    return snap.exists() ? (snap.data() as PublicProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

// ============================================================================
// FRIENDSHIPS
// ============================================================================
export function makeFriendPairId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export function subscribeFriendships(
  uid: string,
  onChange: (items: FriendshipRecord[]) => void
): Unsubscribe {
  const path = 'friendships';
  const q = query(collection(db, 'friendships'), where('users', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      onChange(snap.docs.map((d) => d.data() as FriendshipRecord));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function sendFriendRequest(
  me: PublicProfile,
  target: PublicProfile
): Promise<void> {
  if (me.uid === target.uid) throw new Error('No puedes enviarte solicitud a ti mismo.');
  const pairId = makeFriendPairId(me.uid, target.uid);
  const path = `friendships/${pairId}`;
  const batch = writeBatch(db);
  const record: FriendshipRecord = {
    id: pairId,
    users: [me.uid, target.uid].sort(),
    requesterUid: me.uid,
    recipientUid: target.uid,
    requesterName: me.displayName.slice(0, 40),
    recipientName: target.displayName.slice(0, 40),
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  batch.set(doc(db, 'friendships', pairId), record);
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function respondToFriendRequest(
  pairId: string,
  status: 'accepted' | 'declined'
): Promise<void> {
  const path = `friendships/${pairId}`;
  try {
    await updateDoc(doc(db, 'friendships', pairId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeFriendship(pairId: string): Promise<void> {
  const path = `friendships/${pairId}`;
  try {
    await deleteDoc(doc(db, 'friendships', pairId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ============================================================================
// ONLINE PVP MATCHES & ELO
// ============================================================================
export const PVP_TIME_CONTROLS: Record<
  PvpMode,
  Array<{ id: string; label: string; baseMs: number; incMs: number }>
> = {
  bullet: [
    { id: '1+0', label: '1+0 Bala', baseMs: 60_000, incMs: 0 },
    { id: '1+1', label: '1+1 Bala', baseMs: 60_000, incMs: 1_000 },
    { id: '2+1', label: '2+1 Bala', baseMs: 120_000, incMs: 1_000 },
  ],
  blitz: [
    { id: '3+0', label: '3+0 Blitz', baseMs: 180_000, incMs: 0 },
    { id: '3+2', label: '3+2 Blitz', baseMs: 180_000, incMs: 2_000 },
    { id: '5+0', label: '5+0 Blitz', baseMs: 300_000, incMs: 0 },
  ],
  rapid: [
    { id: '10+0', label: '10+0 Rápida', baseMs: 600_000, incMs: 0 },
    { id: '15+10', label: '15+10 Rápida', baseMs: 900_000, incMs: 10_000 },
  ],
};

export function getModeElo(profile: PublicProfile, mode: PvpMode): number {
  return mode === 'bullet' ? profile.eloBullet : mode === 'blitz' ? profile.eloBlitz : profile.eloRapid;
}

export function calculateEloDelta(myElo: number, oppElo: number, score: 1 | 0.5 | 0): number {
  const expected = 1 / (1 + Math.pow(10, (oppElo - myElo) / 400));
  const K = 32;
  return Math.round(K * (score - expected));
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function createPvpMatch(params: {
  profile: PublicProfile;
  mode: PvpMode;
  timeControl: string;
  baseMs: number;
  invitedUid?: string;
}): Promise<PvpMatchRecord> {
  const code = generateRoomCode();
  const id = `match_${Date.now()}_${code}`;
  const path = `pvpMatches/${id}`;
  const myElo = getModeElo(params.profile, params.mode);

  const match: PvpMatchRecord = {
    id,
    code,
    mode: params.mode,
    timeControl: params.timeControl,
    rated: true,
    status: 'waiting',
    invitedUid: params.invitedUid || '',
    whiteUid: params.profile.uid,
    whiteName: params.profile.displayName.slice(0, 40),
    whiteElo: myElo,
    blackUid: '',
    blackName: '',
    blackElo: 0,
    fen: DEFAULT_FEN,
    pgn: '',
    moves: [],
    turn: 'w',
    whiteTimeMs: params.baseMs,
    blackTimeMs: params.baseMs,
    lastMoveAtMs: Date.now(),
    drawOfferBy: '',
    quickReaction: '',
    winner: 'none',
    resultReason: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'pvpMatches', id), match);
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  return match;
}

export async function findAndJoinWaitingMatch(params: {
  profile: PublicProfile;
  mode: PvpMode;
  timeControl: string;
}): Promise<PvpMatchRecord | null> {
  const path = 'pvpMatches';
  try {
    const q = query(collection(db, 'pvpMatches'), where('status', '==', 'waiting'), limit(30));
    const snap = await getDocs(q);
    const candidates = snap.docs
      .map((d) => d.data() as PvpMatchRecord)
      .filter(
        (m) =>
          m.whiteUid !== params.profile.uid &&
          m.invitedUid === '' &&
          m.mode === params.mode &&
          m.timeControl === params.timeControl
      );

    if (candidates.length === 0) return null;
    const target = candidates[0];
    await joinPvpMatchById(target.id, params.profile);
    return {
      ...target,
      blackUid: params.profile.uid,
      blackName: params.profile.displayName.slice(0, 40),
      blackElo: getModeElo(params.profile, params.mode),
      status: 'active',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function joinPvpMatchByCode(
  codeRaw: string,
  profile: PublicProfile
): Promise<PvpMatchRecord> {
  const cleanCode = codeRaw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!cleanCode) throw new Error('Ingresa un código de sala válido.');

  const path = 'pvpMatches';
  try {
    const q = query(collection(db, 'pvpMatches'), where('status', '==', 'waiting'), limit(40));
    const snap = await getDocs(q);
    const match = snap.docs
      .map((d) => d.data() as PvpMatchRecord)
      .find((m) => m.code === cleanCode);

    if (!match) {
      throw new Error('No se encontró una sala activa con ese código.');
    }
    if (match.whiteUid === profile.uid) {
      return match;
    }
    if (match.invitedUid && match.invitedUid !== profile.uid) {
      throw new Error('Esta sala privada es una invitación directa para otro jugador.');
    }

    await joinPvpMatchById(match.id, profile);
    return {
      ...match,
      blackUid: profile.uid,
      blackName: profile.displayName.slice(0, 40),
      blackElo: getModeElo(profile, match.mode),
      status: 'active',
    };
  } catch (err) {
    if (err instanceof Error && err.message.includes('sala')) throw err;
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function joinPvpMatchById(matchId: string, profile: PublicProfile): Promise<void> {
  const path = `pvpMatches/${matchId}`;
  const snap = await getDoc(doc(db, 'pvpMatches', matchId));
  if (!snap.exists()) throw new Error('La sala ya no existe.');
  const match = snap.data() as PvpMatchRecord;
  if (match.status !== 'waiting' || match.blackUid) {
    throw new Error('La partida ya comenzó con otro jugador.');
  }
  const myElo = getModeElo(profile, match.mode);
  try {
    await updateDoc(doc(db, 'pvpMatches', matchId), {
      blackUid: profile.uid,
      blackName: profile.displayName.slice(0, 40),
      blackElo: myElo,
      status: 'active',
      lastMoveAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function cancelWaitingMatch(matchId: string): Promise<void> {
  const path = `pvpMatches/${matchId}`;
  try {
    await updateDoc(doc(db, 'pvpMatches', matchId), {
      status: 'abandoned',
      resultReason: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeWaitingInvites(
  uid: string,
  onChange: (matches: PvpMatchRecord[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'pvpMatches'),
    where('invitedUid', '==', uid),
    where('status', '==', 'waiting')
  );
  return onSnapshot(
    q,
    (snap) => {
      onChange(snap.docs.map((d) => d.data() as PvpMatchRecord));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'pvpMatches');
    }
  );
}

export function subscribePvpMatch(
  matchId: string,
  onChange: (match: PvpMatchRecord | null) => void
): Unsubscribe {
  const path = `pvpMatches/${matchId}`;
  return onSnapshot(
    doc(db, 'pvpMatches', matchId),
    (snap) => {
      onChange(snap.exists() ? (snap.data() as PvpMatchRecord) : null);
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export async function updatePvpMatchState(
  matchId: string,
  payload: Partial<
    Pick<
      PvpMatchRecord,
      | 'fen'
      | 'pgn'
      | 'moves'
      | 'turn'
      | 'whiteTimeMs'
      | 'blackTimeMs'
      | 'lastMoveAtMs'
      | 'drawOfferBy'
      | 'quickReaction'
      | 'status'
      | 'winner'
      | 'resultReason'
    >
  >
): Promise<void> {
  const path = `pvpMatches/${matchId}`;
  try {
    await updateDoc(doc(db, 'pvpMatches', matchId), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function recordPvpOutcomeAndFairPlay(params: {
  profile: PublicProfile;
  priv: UserPrivate | null;
  mode: PvpMode;
  myColor: 'w' | 'b';
  opponentElo: number;
  outcome: 'win' | 'draw' | 'loss';
  suspiciousWin: boolean;
}): Promise<{ newElo: number; delta: number; autoBanned: boolean }> {
  const { profile, priv, mode, myColor, opponentElo, outcome, suspiciousWin } = params;
  const currentElo = getModeElo(profile, mode);
  const score: 1 | 0.5 | 0 = outcome === 'win' ? 1 : outcome === 'draw' ? 0.5 : 0;
  const delta = calculateEloDelta(currentElo, opponentElo, score);
  const newElo = Math.max(100, Math.min(3600, currentElo + delta));

  const eloField = mode === 'bullet' ? 'eloBullet' : mode === 'blitz' ? 'eloBlitz' : 'eloRapid';
  const nextHistory = [
    ...(profile.eloHistory || []),
    { mode, elo: newElo, at: new Date().toISOString() },
  ].slice(-30);

  const prevStreak = priv?.suspiciousWinStreak || 0;
  const nextStreak = outcome === 'win' && suspiciousWin ? prevStreak + 1 : outcome === 'loss' ? 0 : suspiciousWin ? prevStreak : 0;
  const nextWatchlist = (priv?.watchlistFlag || false) || nextStreak >= 10;
  const autoBanned = nextStreak >= 16;

  const batch = writeBatch(db);
  batch.update(doc(db, 'usuarios', profile.uid), {
    [eloField]: newElo,
    elo: mode === 'blitz' ? newElo : profile.elo,
    eloHistory: nextHistory,
    wins: profile.wins + (outcome === 'win' ? 1 : 0),
    draws: profile.draws + (outcome === 'draw' ? 1 : 0),
    losses: profile.losses + (outcome === 'loss' ? 1 : 0),
    whiteWins: profile.whiteWins + (outcome === 'win' && myColor === 'w' ? 1 : 0),
    blackWins: profile.blackWins + (outcome === 'win' && myColor === 'b' ? 1 : 0),
    updatedAt: serverTimestamp(),
  });

  if (priv) {
    batch.update(doc(db, 'userPrivate', profile.uid), {
      suspiciousWinStreak: nextStreak,
      watchlistFlag: nextWatchlist,
      banned: autoBanned ? true : priv.banned,
      appealStatus: autoBanned ? 'eligible' : priv.appealStatus,
      updatedAt: serverTimestamp(),
    });
  }

  if (autoBanned) {
    batch.update(doc(db, 'usuarios', profile.uid), {
      banned: true,
      estadoCuenta: 'suspendida',
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `usuarios/${profile.uid}`);
  }

  return { newElo, delta, autoBanned };
}

export async function recordFischerAppealOutcome(params: {
  uid: string;
  prevAttempts: number;
  passed: boolean;
}): Promise<void> {
  const { uid, prevAttempts, passed } = params;
  const nextAppealStatus: AppealStatus = passed ? 'passed' : 'failed';

  const privPayload: Record<string, unknown> = {
    banned: !passed,
    appealStatus: nextAppealStatus,
    appealAttempts: prevAttempts + 1,
    lastAppealAt: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  };
  if (passed) {
    privPayload.suspiciousWinStreak = 0;
    privPayload.watchlistFlag = false;
  }

  const cleanBatch = writeBatch(db);
  cleanBatch.update(doc(db, 'userPrivate', uid), privPayload);
  if (passed) {
    cleanBatch.update(doc(db, 'usuarios', uid), {
      banned: false,
      estadoCuenta: 'activa',
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await cleanBatch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `userPrivate/${uid}`);
  }
}

// ============================================================================
// CLOUD GAME HISTORY
// ============================================================================
export async function saveCloudGame(record: Omit<CloudGameHistoryRecord, 'id' | 'createdAt'>): Promise<void> {
  const id = `g_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `gameHistory/${id}`;
  const docData: CloudGameHistoryRecord = {
    ...record,
    id,
    pgn: record.pgn.slice(0, 14000),
    openingName: record.openingName.slice(0, 120),
    eco: record.eco.slice(0, 10),
    createdAt: serverTimestamp(),
  };
  const batch = writeBatch(db);
  batch.set(doc(db, 'gameHistory', id), docData);
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchMyCloudGames(uid: string): Promise<CloudGameHistoryRecord[]> {
  const path = 'gameHistory';
  try {
    const q = query(
      collection(db, 'gameHistory'),
      where('ownerUid', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CloudGameHistoryRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// ============================================================================
// ADMIN PANEL OPERATIONS (USUARIOS & CODIGOS_PROMO)
// ============================================================================
export async function adminFetchAllAccounts(): Promise<
  Array<{ profile: PublicProfile; priv: UserPrivate | null }>
> {
  try {
    const [usrSnap, privSnap] = await Promise.all([
      getDocs(query(collection(db, 'usuarios'), limit(200))),
      getDocs(query(collection(db, 'userPrivate'), limit(200))),
    ]);
    const privMap = new Map<string, UserPrivate>();
    for (const d of privSnap.docs) {
      const data = d.data() as UserPrivate;
      privMap.set(data.uid, data);
    }
    return usrSnap.docs.map((d) => {
      const p = d.data() as PublicProfile;
      return { profile: p, priv: privMap.get(p.uid) || null };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'usuarios|userPrivate');
  }
}

export async function adminUpdateUser(params: {
  uid: string;
  planActivo?: 'gratis' | 'insignia' | 'pro_monthly' | 'pro_annual';
  durationDays?: number;
  titulo?: string;
  estadoCuenta?: 'activa' | 'vigilada' | 'suspendida';
  banned?: boolean;
  eloBlitz?: number;
  resetFairPlay?: boolean;
}): Promise<void> {
  const { uid, planActivo, durationDays = 30, titulo, estadoCuenta, banned, eloBlitz, resetFairPlay } = params;
  const userUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  const privUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };

  if (planActivo !== undefined) {
    userUpdates.planActivo = planActivo;
    userUpdates.plan = planActivo;
    userUpdates.vencimientoPlan =
      planActivo === 'gratis' ? '' : new Date(Date.now() + durationDays * 86_400_000).toISOString();
    userUpdates.planExpiresAt = userUpdates.vencimientoPlan;
  }
  if (titulo !== undefined) {
    userUpdates.titulo = titulo;
    userUpdates.fideTitle = titulo === 'GM' || titulo === 'IM' || titulo === 'FM' || titulo === 'CM' ? titulo : 'none';
  }
  if (estadoCuenta !== undefined) {
    userUpdates.estadoCuenta = estadoCuenta;
    if (estadoCuenta === 'suspendida') {
      userUpdates.banned = true;
      privUpdates.banned = true;
    } else if (estadoCuenta === 'activa') {
      userUpdates.banned = false;
      privUpdates.banned = false;
    }
  }
  if (typeof eloBlitz === 'number') {
    userUpdates.eloBlitz = Math.max(100, Math.min(3600, Math.round(eloBlitz)));
  }
  if (typeof banned === 'boolean') {
    userUpdates.banned = banned;
    userUpdates.estadoCuenta = banned ? 'suspendida' : 'activa';
    privUpdates.banned = banned;
    if (!banned) privUpdates.appealStatus = 'passed';
  }
  if (resetFairPlay) {
    privUpdates.suspiciousWinStreak = 0;
    privUpdates.watchlistFlag = false;
    privUpdates.banned = false;
    privUpdates.appealStatus = 'none';
    userUpdates.banned = false;
    userUpdates.estadoCuenta = 'activa';
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'usuarios', uid), userUpdates);
  if (Object.keys(privUpdates).length > 1) {
    batch.update(doc(db, 'userPrivate', uid), privUpdates);
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admin:usuarios/${uid}`);
  }
}

export async function adminCreateActivationCode(params: {
  adminUid: string;
  plan: 'insignia' | 'pro_monthly' | 'pro_annual';
  diasDuracion: number;
}): Promise<ActivationCodeRecord> {
  const suffix = () => Math.random().toString(36).slice(2, 6).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
  const prefix = params.plan === 'insignia' ? 'INS' : params.plan === 'pro_annual' ? 'ANU' : 'PRO';
  const code = `${prefix}-${suffix()}-${suffix()}`;
  const path = `codigos_promo/${code}`;

  const docData: ActivationCodeRecord = {
    code,
    plan: params.plan,
    diasDuracion: params.diasDuracion,
    usado: false,
    used: false,
    usadoPor: '',
    usedBy: '',
    fechaCreacion: new Date().toISOString(),
    createdBy: params.adminUid,
    createdAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'codigos_promo', code), docData);
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  return docData;
}

export async function adminFetchCodes(): Promise<ActivationCodeRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'codigos_promo'), limit(150)));
    return snap.docs.map((d) => d.data() as ActivationCodeRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'codigos_promo');
  }
}

export async function adminDeleteCode(code: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'codigos_promo', code));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `codigos_promo/${code}`);
  }
}

// ============================================================================
// SERVER-SIDE AMENADIEL IA CHAT (PRO ONLY)
// ============================================================================
export async function askAmenadielAI(params: {
  question: string;
  fen: string;
  pgnMoves?: string;
  evalLabel?: string;
  bestMoveSan?: string;
  playerColor?: 'w' | 'b';
  context: 'match' | 'analyzer' | 'appeal' | 'repertoire';
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Inicia sesión para consultar a Amenadiel IA.');
  const token = await user.getIdToken();
  const baseUrl = getApiBaseUrl();

  const res = await fetch(`${baseUrl}/api/amenadiel-chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });

  const data = (await res.json()) as { reply?: string; error?: string };
  if (!res.ok || !data.reply) {
    throw new Error(data.error || 'No se pudo obtener respuesta de Amenadiel IA.');
  }
  return data.reply;
}
