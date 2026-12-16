import type {MatchPreferences, ModeStats, StatsByMode} from '../types/game';

export const PREFS_KEY = 'gridlock_xo_prefs_v1';
export const STATS_KEY = 'gridlock_xo_stats_v1';
const SCHEMA_KEY = 'gridlock_xo_schema_version';
const CURRENT_SCHEMA_VERSION = 4;

const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generatePlayerId(): string {
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += ID_ALPHABET[Math.floor(Math.random() * ID_ALPHABET.length)];
  }
  return `XO-${suffix}`;
}

export function normalizePlayerId(raw: string): string {
  const clean = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!clean) return '';
  if (clean.startsWith('XO') && clean.length === 6) {
    return `XO-${clean.slice(2)}`;
  }
  if (clean.length === 4) {
    return `XO-${clean}`;
  }
  return raw.trim().toUpperCase();
}

export const DEFAULT_PREFS: MatchPreferences = {
  mode: 'ai',
  variant: 'classic',
  aiDifficulty: 'clever',
  aiStyle: 'balanced',
  aiPace: 'natural',
  aiOpeningVariety: 'varied',
  humanSymbol: 'X',
  soundEnabled: true,
  hapticsEnabled: true,
  theme: 'system',
  boardTheme: 'classic',
  alternateStarter: true,
  autoNextRound: false,
  highlightLastMove: true,
  showMoveHints: true,
  animationsEnabled: true,
  playerXName: 'Player X',
  playerOName: 'Player O',
  playerId: '',
  onlineName: 'Player',
  profileCompleted: false,
  profileSynced: false,
};

export const DEFAULT_STATS: StatsByMode = {
  ai: {xWins: 0, oWins: 0, draws: 0, streak: 0, bestStreak: 0},
  local: {xWins: 0, oWins: 0, draws: 0, streak: 0, bestStreak: 0},
  online: {xWins: 0, oWins: 0, draws: 0, streak: 0, bestStreak: 0},
  bluetooth: {xWins: 0, oWins: 0, draws: 0, streak: 0, bestStreak: 0},
  p2p: {xWins: 0, oWins: 0, draws: 0, streak: 0, bestStreak: 0},
};

function safeModeStats(raw: unknown): ModeStats {
  if (!raw || typeof raw !== 'object') {
    return {xWins: 0, oWins: 0, draws: 0, streak: 0, bestStreak: 0};
  }
  const obj = raw as Record<string, unknown>;
  const streak = typeof obj.streak === 'number' && Number.isFinite(obj.streak) ? obj.streak : 0;
  const bestStreak =
    typeof obj.bestStreak === 'number' && Number.isFinite(obj.bestStreak)
      ? Math.max(streak, obj.bestStreak)
      : streak;
  return {
    xWins: typeof obj.xWins === 'number' && Number.isFinite(obj.xWins) ? obj.xWins : 0,
    oWins: typeof obj.oWins === 'number' && Number.isFinite(obj.oWins) ? obj.oWins : 0,
    draws: typeof obj.draws === 'number' && Number.isFinite(obj.draws) ? obj.draws : 0,
    streak,
    bestStreak,
  };
}

export function migrateStorageIfNeeded() {
  try {
    const rawVer = Number(localStorage.getItem(SCHEMA_KEY) || '1');
    if (rawVer >= CURRENT_SCHEMA_VERSION) return;

    const prefs = loadSafePrefs();
    const stats = loadSafeStats();
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    localStorage.setItem(SCHEMA_KEY, String(CURRENT_SCHEMA_VERSION));
  } catch {
    // Ignore storage access errors in restricted modes
  }
}

export function loadSafePrefs(): MatchPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<MatchPreferences>) : {};
    const validId =
      typeof parsed.playerId === 'string' && /^XO-[A-Z0-9]{4}$/.test(parsed.playerId)
        ? parsed.playerId
        : generatePlayerId();

    const rawName =
      typeof parsed.onlineName === 'string' && parsed.onlineName.trim()
        ? parsed.onlineName.trim().slice(0, 16)
        : DEFAULT_PREFS.onlineName;

    const profileCompleted =
      typeof parsed.profileCompleted === 'boolean'
        ? parsed.profileCompleted
        : Boolean(raw && rawName !== 'Player' && rawName.length >= 2);

    return {
      ...DEFAULT_PREFS,
      ...parsed,
      playerId: validId,
      onlineName: rawName,
      profileCompleted,
      profileSynced: Boolean(parsed.profileSynced),
      aiDifficulty:
        parsed.aiDifficulty === 'casual' ||
        parsed.aiDifficulty === 'clever' ||
        parsed.aiDifficulty === 'tactician' ||
        parsed.aiDifficulty === 'grandmaster'
          ? parsed.aiDifficulty
          : DEFAULT_PREFS.aiDifficulty,
      aiStyle:
        parsed.aiStyle === 'balanced' ||
        parsed.aiStyle === 'aggressive' ||
        parsed.aiStyle === 'defensive'
          ? parsed.aiStyle
          : DEFAULT_PREFS.aiStyle,
      aiPace:
        parsed.aiPace === 'instant' ||
        parsed.aiPace === 'natural' ||
        parsed.aiPace === 'deliberate'
          ? parsed.aiPace
          : DEFAULT_PREFS.aiPace,
      aiOpeningVariety:
        parsed.aiOpeningVariety === 'varied' || parsed.aiOpeningVariety === 'strict'
          ? parsed.aiOpeningVariety
          : DEFAULT_PREFS.aiOpeningVariety,
      theme:
        parsed.theme === 'system' || parsed.theme === 'light' || parsed.theme === 'dark'
          ? parsed.theme
          : DEFAULT_PREFS.theme,
      boardTheme:
        parsed.boardTheme === 'classic' ||
        parsed.boardTheme === 'forest' ||
        parsed.boardTheme === 'sunset' ||
        parsed.boardTheme === 'ocean' ||
        parsed.boardTheme === 'midnight' ||
        parsed.boardTheme === 'monochrome'
          ? parsed.boardTheme
          : DEFAULT_PREFS.boardTheme,
      playerXName:
        typeof parsed.playerXName === 'string' ? parsed.playerXName : DEFAULT_PREFS.playerXName,
      playerOName:
        typeof parsed.playerOName === 'string' ? parsed.playerOName : DEFAULT_PREFS.playerOName,
    };
  } catch {
    return {
      ...DEFAULT_PREFS,
      playerId: generatePlayerId(),
    };
  }
}

export function loadSafeStats(): StatsByMode {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return DEFAULT_STATS;
    const parsed = JSON.parse(raw) as Partial<Record<keyof StatsByMode, unknown>>;
    return {
      ai: safeModeStats(parsed.ai),
      local: safeModeStats(parsed.local),
      online: safeModeStats(parsed.online),
      bluetooth: safeModeStats(parsed.bluetooth),
      p2p: safeModeStats(parsed.p2p),
    };
  } catch {
    return DEFAULT_STATS;
  }
}
