export type Player = 'X' | 'O';
export type CellValue = Player | null;

export type GameMode = 'ai' | 'local' | 'online' | 'bluetooth' | 'p2p';
export type RuleVariant = 'classic' | 'bolt';
export type AIDifficulty = 'casual' | 'clever' | 'grandmaster';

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
}

export type StatsByMode = Record<GameMode, ModeStats>;

export interface MatchPreferences {
  mode: GameMode;
  variant: RuleVariant;
  aiDifficulty: AIDifficulty;
  humanSymbol: Player;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  theme: 'system' | 'light' | 'dark';
  boardTheme: 'classic' | 'forest' | 'sunset' | 'monochrome';
  alternateStarter: boolean;
  autoNextRound: boolean;
  highlightLastMove: boolean;
  showMoveHints: boolean;
  animationsEnabled: boolean;
  playerXName: string;
  playerOName: string;
  playerId: string;
  onlineName: string;
}

export interface ConnectionStatus {
  state: 'disconnected' | 'connecting' | 'connected' | 'error';
  deviceName?: string;
  transportLabel?: string;
  errorMessage?: string;
  localSymbol: Player;
}

export interface IncomingOnlineChallenge {
  fromId: string;
  fromName: string;
  variant: RuleVariant;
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
