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
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  ActivationCodeRecord,
  AppealStatus,
  CloudGameHistoryRecord,
  FideTitle,
  FriendshipRecord,
  PublicProfile,
  PvpMatchRecord,
  PvpMode,
  SkillLevel,
  SubscriptionPlan,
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
  if (!profile || profile.plan === 'free') return false;
  if (!profile.planExpiresAt) return true;
  const exp = Date.parse(profile.planExpiresAt);
  return Number.isNaN(exp) || exp > Date.now();
}

export function isProActive(profile: PublicProfile | null): boolean {
  if (!profile) return false;
  if (profile.plan !== 'pro_monthly' && profile.plan !== 'pro_annual') return false;
  return isPlanActive(profile);
}

export function isAnnualActive(profile: PublicProfile | null): boolean {
  if (!profile || profile.plan !== 'pro_annual') return false;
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
  const pubPath = `publicProfiles/${uid}`;
  const privPath = `userPrivate/${uid}`;
  try {
    const [pubSnap, privSnap] = await Promise.all([
      getDoc(doc(db, 'publicProfiles', uid)),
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
  const path = `publicProfiles/${uid}`;
  return onSnapshot(
    doc(db, 'publicProfiles', uid),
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
  username: string;
  displayName: string;
  country: string;
  avatar: string;
  skillLevel: SkillLevel;
}): Promise<void> {
  const startElo = SKILL_STARTING_ELO[params.skillLevel].elo;
  const safeUsername = sanitizeUsername(params.username);
  const safeDisplay = params.displayName.trim().slice(0, 40) || safeUsername;
  const nowIso = new Date().toISOString();

  const publicData: PublicProfile = {
    uid: params.uid,
    username: safeUsername,
    displayName: safeDisplay,
    avatar: params.avatar.slice(0, 64) || 'king_gold',
    country: (params.country || 'CO').slice(0, 8),
    bio: '',
    favoriteOpening: 'Apertura Española (Ruy López)',
    skillLevel: params.skillLevel,
    eloBullet: startElo,
    eloBlitz: startElo,
    eloRapid: startElo,
    eloHistory: [{ mode: 'blitz', elo: startElo, at: nowIso }],
    wins: 0,
    draws: 0,
    losses: 0,
    whiteWins: 0,
    blackWins: 0,
    plan: 'free',
    planExpiresAt: '',
    redeemedCodeId: '',
    fideTitle: 'none',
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

  const batch = writeBatch(db);
  batch.set(doc(db, 'publicProfiles', params.uid), publicData);
  batch.set(doc(db, 'userPrivate', params.uid), privateData);

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `publicProfiles/${params.uid}`);
  }
}

export async function updateEditableProfile(
  uid: string,
  updates: {
    username: string;
    displayName: string;
    avatar: string;
    country: string;
    bio: string;
    favoriteOpening: string;
  }
): Promise<void> {
  const path = `publicProfiles/${uid}`;
  try {
    await updateDoc(doc(db, 'publicProfiles', uid), {
      username: sanitizeUsername(updates.username),
      displayName: updates.displayName.trim().slice(0, 40) || 'Jugador',
      avatar: updates.avatar.slice(0, 64),
      country: updates.country.slice(0, 8),
      bio: updates.bio.trim().slice(0, 180),
      favoriteOpening: updates.favoriteOpening.trim().slice(0, 80),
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
  const path = `publicProfiles/${uid}`;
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
    await updateDoc(doc(db, 'publicProfiles', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function redeemActivationCode(
  uid: string,
  rawCode: string
): Promise<{ plan: Exclude<SubscriptionPlan, 'free'>; expiresAt: string }> {
  const codeId = rawCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (codeId.length < 6) {
    throw new Error('Código inválido. Verifica los caracteres e inténtalo de nuevo.');
  }

  const codePath = `activationCodes/${codeId}`;
  let codeSnap;
  try {
    codeSnap = await getDoc(doc(db, 'activationCodes', codeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, codePath);
  }

  if (!codeSnap.exists()) {
    throw new Error('Ese código no existe o no fue emitido.');
  }
  const codeData = codeSnap.data() as ActivationCodeRecord;
  if (codeData.used) {
    throw new Error('Este código ya fue canjeado anteriormente.');
  }

  const expiresDate = new Date(Date.now() + codeData.durationDays * 86_400_000).toISOString();
  const batch = writeBatch(db);
  batch.update(doc(db, 'activationCodes', codeId), {
    used: true,
    usedBy: uid,
    usedAt: new Date().toISOString(),
  });
  batch.update(doc(db, 'publicProfiles', uid), {
    plan: codeData.plan,
    planExpiresAt: expiresDate,
    redeemedCodeId: codeId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${codePath}|publicProfiles/${uid}`);
  }

  return { plan: codeData.plan, expiresAt: expiresDate };
}

export async function fetchLeaderboard(mode: PvpMode, maxRows = 50): Promise<PublicProfile[]> {
  const eloField = mode === 'bullet' ? 'eloBullet' : mode === 'blitz' ? 'eloBlitz' : 'eloRapid';
  const path = 'publicProfiles';
  try {
    const q = query(
      collection(db, 'publicProfiles'),
      where('banned', '==', false),
      orderBy(eloField, 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PublicProfile);
  } catch (err) {
    // Fallback if composite index hasn't built yet: list non-banned and sort client-side
    try {
      const qFallback = query(
        collection(db, 'publicProfiles'),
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
  const path = 'publicProfiles';
  const qLower = searchText.trim().toLowerCase().replace(/^@/, '');
  try {
    const q = query(
      collection(db, 'publicProfiles'),
      where('banned', '==', false),
      limit(100)
    );
    const snap = await getDocs(q);
    const all = snap.docs.map((d) => d.data() as PublicProfile);
    if (!qLower) return all.slice(0, 20);
    return all
      .filter(
        (p) =>
          p.username.toLowerCase().includes(qLower) ||
          p.displayName.toLowerCase().includes(qLower)
      )
      .slice(0, 25);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function getPublicProfileById(uid: string): Promise<PublicProfile | null> {
  const path = `publicProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', uid));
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
  batch.update(doc(db, 'publicProfiles', profile.uid), {
    [eloField]: newElo,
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
    batch.update(doc(db, 'publicProfiles', profile.uid), {
      banned: true,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `publicProfiles/${profile.uid}`);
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
    cleanBatch.update(doc(db, 'publicProfiles', uid), {
      banned: false,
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
// ADMIN PANEL OPERATIONS
// ============================================================================
export async function adminFetchAllAccounts(): Promise<
  Array<{ profile: PublicProfile; priv: UserPrivate | null }>
> {
  try {
    const [pubSnap, privSnap] = await Promise.all([
      getDocs(query(collection(db, 'publicProfiles'), limit(200))),
      getDocs(query(collection(db, 'userPrivate'), limit(200))),
    ]);
    const privMap = new Map<string, UserPrivate>();
    for (const d of privSnap.docs) {
      const data = d.data() as UserPrivate;
      privMap.set(data.uid, data);
    }
    return pubSnap.docs.map((d) => {
      const p = d.data() as PublicProfile;
      return { profile: p, priv: privMap.get(p.uid) || null };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'publicProfiles|userPrivate');
  }
}

export async function adminUpdateUser(params: {
  uid: string;
  plan?: SubscriptionPlan;
  durationDays?: number;
  fideTitle?: FideTitle;
  banned?: boolean;
  eloBlitz?: number;
  resetFairPlay?: boolean;
}): Promise<void> {
  const { uid, plan, durationDays = 30, fideTitle, banned, eloBlitz, resetFairPlay } = params;
  const pubUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  const privUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };

  if (plan !== undefined) {
    pubUpdates.plan = plan;
    pubUpdates.planExpiresAt =
      plan === 'free' ? '' : new Date(Date.now() + durationDays * 86_400_000).toISOString();
  }
  if (fideTitle !== undefined) pubUpdates.fideTitle = fideTitle;
  if (typeof eloBlitz === 'number') {
    pubUpdates.eloBlitz = Math.max(100, Math.min(3600, Math.round(eloBlitz)));
  }
  if (typeof banned === 'boolean') {
    pubUpdates.banned = banned;
    privUpdates.banned = banned;
    if (!banned) privUpdates.appealStatus = 'passed';
  }
  if (resetFairPlay) {
    privUpdates.suspiciousWinStreak = 0;
    privUpdates.watchlistFlag = false;
    privUpdates.banned = false;
    privUpdates.appealStatus = 'none';
    pubUpdates.banned = false;
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'publicProfiles', uid), pubUpdates);
  if (Object.keys(privUpdates).length > 1) {
    batch.update(doc(db, 'userPrivate', uid), privUpdates);
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admin:${uid}`);
  }
}

export async function adminCreateActivationCode(params: {
  adminUid: string;
  plan: Exclude<SubscriptionPlan, 'free'>;
  durationDays: number;
}): Promise<ActivationCodeRecord> {
  const suffix = () => Math.random().toString(36).slice(2, 6).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
  const prefix = params.plan === 'badge' ? 'AURA' : params.plan === 'pro_annual' ? 'ANUAL' : 'PRO';
  const code = `AJ-${prefix}-${suffix()}-${suffix()}`;
  const path = `activationCodes/${code}`;

  const docData: ActivationCodeRecord = {
    code,
    plan: params.plan,
    durationDays: params.durationDays,
    used: false,
    usedBy: '',
    usedAt: '',
    createdBy: params.adminUid,
    createdAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'activationCodes', code), docData);
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  return docData;
}

export async function adminFetchCodes(): Promise<ActivationCodeRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'activationCodes'), limit(120)));
    return snap.docs.map((d) => d.data() as ActivationCodeRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'activationCodes');
  }
}

export async function adminDeleteCode(code: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'activationCodes', code));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `activationCodes/${code}`);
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
