export type Player = 'X' | 'O';
export type CellValue = Player | null;

export type GameMode = 'ai' | 'local' | 'online' | 'bluetooth' | 'p2p';
export type RuleVariant = 'classic' | 'bolt';
export type AIDifficulty = 'casual' | 'clever' | 'tactician' | 'grandmaster';
export type AIStyle = 'balanced' | 'aggressive' | 'defensive';
export type AIPace = 'instant' | 'natural' | 'deliberate';
export type AIOpeningVariety = 'varied' | 'strict';
export type BuiltInThemeId = 'classic' | 'forest' | 'sunset' | 'ocean' | 'midnight' | 'monochrome';
export type BoardThemeId = string;

export type GamePhase = 'PLAYING' | 'ROUND_END';

export interface WinInfo {
  winner: Player;
  line: [number, number, number];
}

export interface MoveRecord {
  index: number;
  player: Player;
}

export interface ModeStats {
  xWins: number;
  oWins: number;
  draws: number;
  streak: number;
  bestStreak: number;
}

export type StatsByMode = Record<GameMode, ModeStats>;

export interface MatchPreferences {
  mode: GameMode;
  variant: RuleVariant;
  aiDifficulty: AIDifficulty;
  aiStyle: AIStyle;
  aiPace: AIPace;
  aiOpeningVariety: AIOpeningVariety;
  humanSymbol: Player;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  theme: 'system' | 'light' | 'dark';
  boardTheme: BoardThemeId;
  alternateStarter: boolean;
  autoNextRound: boolean;
  highlightLastMove: boolean;
  showMoveHints: boolean;
  animationsEnabled: boolean;
  playerXName: string;
  playerOName: string;
  playerId: string;
  onlineName: string;
  profileCompleted: boolean;
  profileSynced: boolean;
}

export interface ConnectionStatus {
  state: 'disconnected' | 'connecting' | 'connected' | 'error';
  deviceName?: string;
  transportLabel?: string;
  errorMessage?: string;
  localSymbol: Player;
  lastPingMs?: number;
}

export type MatchRequestStatus = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired';

export interface IncomingOnlineChallenge {
  requestId?: string;
  fromId: string;
  fromName: string;
  variant: RuleVariant;
  expiresAtMs?: number;
}

export interface FirestoreMatchRequest {
  requestId: string;
  fromId: string;
  fromName: string;
  toId: string;
  variant: RuleVariant;
  status: MatchRequestStatus;
  expiresAtMs: number;
  createdAtMs?: number;
}

export interface OnlineRoomSnapshot {
  roomId: string;
  variant: RuleVariant;
  board: CellValue[];
  history: MoveRecord[];
  currentTurn: Player;
  starter: Player;
  phase: GamePhase;
  winInfo: WinInfo | null;
  isDraw: boolean;
  players: {
    X: {id: string; name: string};
    O: {id: string; name: string};
  };
}

export interface PlayerProfileRecord {
  playerId: string;
  username: string;
  usernameSlug: string;
  wins: number;
  losses: number;
  draws: number;
  matchesPlayed: number;
  currentStreak: number;
  bestStreak: number;
  rankScore: number;
  lastMode?: GameMode;
  appVersion?: string;
  ownerUid?: string;
}

export interface UserMatchRecord {
  id: string;
  playerId: string;
  mode: 'ai' | 'online' | 'bluetooth' | 'p2p';
  variant: RuleVariant;
  outcome: 'win' | 'loss' | 'draw';
  aiDifficulty?: AIDifficulty;
  rankDelta: number;
  rankAfter: number;
  createdAtMs?: number;
}

export type FeedbackCategory = 'gameplay' | 'bug' | 'feature' | 'theme' | 'bluetooth' | 'general';
export type FeedbackSource = 'site' | 'app';
export type FeedbackPlatform = 'desktop' | 'mobile' | 'android-apk';
export type FeedbackStatus = 'open' | 'reviewed' | 'resolved';

export interface FeedbackEntryRecord {
  id: string;
  playerId: string;
  username: string;
  category: FeedbackCategory;
  rating: number;
  message: string;
  source: FeedbackSource;
  platform: FeedbackPlatform;
  appVersion?: string;
  status: FeedbackStatus;
  adminNote?: string;
  createdAtMs?: number;
}

export interface RemoteAISettingsConfig {
  casualWinChance: number;
  cleverHeuristicChance: number;
  boltDepthClever: number;
  boltDepthTactician: number;
  boltDepthGrandmaster: number;
  offenseWeight: number;
  defenseWeight: number;
  reactionDelays: {
    instantMs: number;
    naturalMs: number;
    deliberateMs: number;
  };
  presetNames: {
    casual: string;
    clever: string;
    tactician: string;
    grandmaster: string;
  };
}

export interface RemoteThemeColors {
  pageBg?: string;
  surfaceBg?: string;
  boardBg?: string;
  cellBg?: string;
  xColor?: string;
  oColor?: string;
  accentBg?: string;
  accentText?: string;
}

export interface RemoteThemeEntry {
  id: string;
  label?: string;
  description?: string;
  active?: boolean;
  featured?: boolean;
  badge?: string;
  baseThemeId?: string;
  gradient?: string;
  colors?: RemoteThemeColors;
}

export interface RemoteThemesConfig {
  defaultThemeId: string;
  themes: RemoteThemeEntry[];
}

export interface RemoteFeatureFlags {
  leaderboard: boolean;
  feedback: boolean;
  online: boolean;
  bluetooth: boolean;
  p2p: boolean;
}

export interface RemoteAnnouncementConfig {
  active: boolean;
  id: string;
  title: string;
  message: string;
  versionNotice: string;
  tone: 'info' | 'warning' | 'update';
  ctaLabel: string;
  ctaUrl: string;
  apkUrl: string;
  dismissible: boolean;
  remindOnReopen: boolean;
  featureFlags: RemoteFeatureFlags;
}

export interface RemoteGameConfig {
  aiSettings: RemoteAISettingsConfig;
  themes: RemoteThemesConfig;
  announcements: RemoteAnnouncementConfig;
  lastSyncedAt: number | null;
}
