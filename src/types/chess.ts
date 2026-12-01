export type PieceColor = 'w' | 'b';

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'forced';

export type GamePhase = 'opening' | 'middlegame' | 'endgame';

export type BoardTheme = 'emerald' | 'walnut' | 'graphite' | 'slate' | 'marble';

export type PieceStyle = 'classic' | 'wood' | 'modern';

export type TimeControlId =
  | 'none'
  | '1+0'
  | '1+1'
  | '2+1'
  | '3+0'
  | '3+2'
  | '5+0'
  | '10+0'
  | '15+10';

export type PvpMode = 'bullet' | 'blitz' | 'rapid';

export type SkillLevel = 'principiante' | 'intermedio' | 'avanzado' | 'gran_maestro';

export type SubscriptionPlan = 'free' | 'badge' | 'pro_monthly' | 'pro_annual';

export type FideTitle = 'none' | 'GM' | 'IM' | 'FM' | 'CM';

export type AppealStatus = 'none' | 'eligible' | 'passed' | 'failed';

export type BotMood =
  | 'calm'
  | 'happy'
  | 'impressed'
  | 'intense'
  | 'concerned'
  | 'confident';

export interface UserPreferences {
  boardTheme: BoardTheme;
  pieceStyle: PieceStyle;
  spanishNotation: boolean;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  analysisDepth: number;
}

export interface LegendMedalStats {
  wins: number;
  draws: number;
  losses: number;
}

export interface SavedGameRecord {
  id: string;
  title: string;
  white: string;
  black: string;
  result: string;
  pgn: string;
  dateIso: string;
  source: 'bot' | 'local2p' | 'analyzer' | 'pvp';
  eco?: string;
  openingName?: string;
  whiteAccuracy?: number;
  blackAccuracy?: number;
}

export interface EloSnapshot {
  mode: PvpMode;
  elo: number;
  at: string;
}

export interface PublicProfile {
  uid: string;
  email: string;
  usuario: string;
  displayName: string;
  avatar: string;
  pais: string;
  biografia: string;
  aperturaFavorita: string;
  elo: number;
  eloBullet: number;
  eloBlitz: number;
  eloRapid: number;
  eloHistory: EloSnapshot[];
  wins: number;
  draws: number;
  losses: number;
  whiteWins: number;
  blackWins: number;
  planActivo: 'gratis' | 'insignia' | 'pro_monthly' | 'pro_annual';
  vencimientoPlan: string;
  titulo: string;
  estadoCuenta: 'activa' | 'vigilada' | 'suspendida';
  // Legacy / helper aliases for compatibility across app components
  plan?: 'free' | 'badge' | 'pro_monthly' | 'pro_annual';
  planExpiresAt?: string;
  fideTitle?: 'none' | 'GM' | 'IM' | 'FM' | 'CM';
  username?: string;
  bio?: string;
  country?: string;
  favoriteOpening?: string;
  skillLevel?: SkillLevel;
  achievements: string[];
  dailyStreak: number;
  lastDailyDate: string;
  puzzleRating: number;
  puzzleBestRush: number;
  coordBestScore: number;
  banned: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivate {
  uid: string;
  email: string;
  suspiciousWinStreak: number;
  watchlistFlag: boolean;
  banned: boolean;
  appealStatus: AppealStatus;
  appealAttempts: number;
  lastAppealAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ActivationCodeRecord {
  code: string;
  plan: 'insignia' | 'pro_monthly' | 'pro_annual';
  diasDuracion: number;
  usado: boolean;
  usadoPor: string;
  fechaCreacion?: string | unknown;
  // Legacy aliases
  used?: boolean;
  usedBy?: string;
  usedAt?: string;
  createdBy?: string;
  createdAt?: unknown;
}

export interface FriendshipRecord {
  id: string;
  users: string[];
  requesterUid: string;
  recipientUid: string;
  requesterName: string;
  recipientName: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PvpMatchRecord {
  id: string;
  code: string;
  mode: PvpMode;
  timeControl: string;
  rated: boolean;
  status: 'waiting' | 'active' | 'finished' | 'abandoned';
  invitedUid: string;
  whiteUid: string;
  whiteName: string;
  whiteElo: number;
  blackUid: string;
  blackName: string;
  blackElo: number;
  fen: string;
  pgn: string;
  moves: string[];
  turn: PieceColor;
  whiteTimeMs: number;
  blackTimeMs: number;
  lastMoveAtMs: number;
  drawOfferBy: string;
  quickReaction: string;
  winner: 'none' | 'w' | 'b' | 'draw';
  resultReason: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CloudGameHistoryRecord {
  id: string;
  ownerUid: string;
  whiteUid: string;
  blackUid: string;
  whiteName: string;
  blackName: string;
  mode: string;
  timeControl: string;
  result: string;
  winner: string;
  pgn: string;
  eco: string;
  openingName: string;
  accuracyWhite: number;
  accuracyBlack: number;
  createdAt?: unknown;
}

export interface EngineLine {
  multipv: number;
  depth: number;
  scoreCp: number | null;
  mate: number | null;
  pvUci: string[];
  pvSan: string[];
  nodes?: number;
  nps?: number;
}

export interface ParsedMove {
  ply: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: string;
  fenBefore: string;
  fenAfter: string;
  captured?: string;
  flags: string;
  clock?: string;
}

export interface AnalyzedMove extends ParsedMove {
  evalBeforeCp: number;
  evalAfterCp: number;
  mateBefore: number | null;
  mateAfter: number | null;
  bestMoveUci: string;
  bestMoveSan: string;
  cpLoss: number;
  winPercentBefore: number;
  winPercentAfter: number;
  classification: MoveClassification;
  phase: GamePhase;
  topLines: EngineLine[];
  refutationSan?: string[];
  refutationUci?: string[];
  coachNote: string;
}

export interface ClassificationCounts {
  brilliant: number;
  great: number;
  best: number;
  excellent: number;
  good: number;
  book: number;
  inaccuracy: number;
  mistake: number;
  blunder: number;
}

export interface PhaseStats {
  opening: { whiteAcc: number | null; blackAcc: number | null; moves: number };
  middlegame: { whiteAcc: number | null; blackAcc: number | null; moves: number };
  endgame: { whiteAcc: number | null; blackAcc: number | null; moves: number };
}

export interface GameAnalysisSummary {
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteAcpl: number;
  blackAcpl: number;
  whiteEstElo: number;
  blackEstElo: number;
  whiteCounts: ClassificationCounts;
  blackCounts: ClassificationCounts;
  phases: PhaseStats;
  criticalMoments: AnalyzedMove[];
  openingName: string;
  eco: string;
}

export interface GameHeaders {
  White: string;
  Black: string;
  WhiteElo?: string;
  BlackElo?: string;
  Event?: string;
  Site?: string;
  Date?: string;
  Result?: string;
  ECO?: string;
  Opening?: string;
  TimeControl?: string;
  Termination?: string;
}

export interface ParsedGame {
  headers: GameHeaders;
  moves: ParsedMove[];
  initialFen: string;
  pgn: string;
}

export type PlatformType = 'chesscom' | 'lichess';

export interface RemotePlayerProfile {
  platform: PlatformType;
  username: string;
  name?: string;
  title?: string;
  avatar?: string;
  country?: string;
  url: string;
  ratings: {
    rapid?: number;
    blitz?: number;
    bullet?: number;
    daily?: number;
  };
  archives?: string[];
}

export interface RemoteGameItem {
  id: string;
  platform: PlatformType;
  url: string;
  white: { username: string; rating?: number; result?: string };
  black: { username: string; rating?: number; result?: string };
  timeClass: string;
  timeControl: string;
  endTime: number;
  opening?: string;
  eco?: string;
  pgn: string;
  resultLabel: string;
  playerWon: boolean | null; // null for draw
}

export interface ExplorerMoveStat {
  uci: string;
  san: string;
  white: number;
  draws: number;
  black: number;
  averageRating?: number;
}

export interface ExplorerResponse {
  white: number;
  draws: number;
  black: number;
  moves: ExplorerMoveStat[];
  opening?: { eco: string; name: string } | null;
}
