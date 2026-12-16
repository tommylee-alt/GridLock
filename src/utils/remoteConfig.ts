import {doc, getDocFromServer, onSnapshot, serverTimestamp, setDoc} from 'firebase/firestore';
import {auth, db} from '../firebase';
import type {
  RemoteAISettingsConfig,
  RemoteAnnouncementConfig,
  RemoteGameConfig,
  RemoteThemeEntry,
  RemoteThemesConfig,
} from '../types/game';
import {APP_VERSION} from './version';

export const REMOTE_CONFIG_CACHE_KEY = 'gridlock_xo_remote_config_v1';
export const ADMIN_EMAIL = 'bruce2005510@gmail.com';

export const DEFAULT_AI_SETTINGS_CONFIG: RemoteAISettingsConfig = {
  casualWinChance: 0.5,
  cleverHeuristicChance: 0.38,
  boltDepthClever: 3,
  boltDepthTactician: 5,
  boltDepthGrandmaster: 7,
  offenseWeight: 1.0,
  defenseWeight: 1.0,
  reactionDelays: {
    instantMs: 120,
    naturalMs: 400,
    deliberateMs: 780,
  },
  presetNames: {
    casual: 'Casual',
    clever: 'Clever',
    tactician: 'Tactician',
    grandmaster: 'Grandmaster',
  },
};

export const DEFAULT_THEMES_CONFIG: RemoteThemesConfig = {
  defaultThemeId: 'classic',
  themes: [],
};

export const DEFAULT_ANNOUNCEMENT_CONFIG: RemoteAnnouncementConfig = {
  active: false,
  id: 'default-notice',
  title: '',
  message: '',
  versionNotice: '',
  tone: 'info',
  ctaLabel: '',
  ctaUrl: '',
  apkUrl: '',
  dismissible: true,
  remindOnReopen: false,
  featureFlags: {
    leaderboard: true,
    feedback: true,
    online: true,
    bluetooth: true,
    p2p: true,
  },
};

export const DEFAULT_REMOTE_CONFIG: RemoteGameConfig = {
  aiSettings: DEFAULT_AI_SETTINGS_CONFIG,
  themes: DEFAULT_THEMES_CONFIG,
  announcements: DEFAULT_ANNOUNCEMENT_CONFIG,
  lastSyncedAt: null,
};

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function safeStr(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

function safeColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)) {
    return trimmed;
  }
  if (/^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*(0|1|0?\.\d+))?\s*\)$/.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

function safeGradient(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 240) return undefined;
  if (/^(linear|radial)-gradient\([^;{}<>]+\)$/i.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

export function normalizeRemoteAiSettings(raw: unknown): RemoteAISettingsConfig {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const delays = (data.reactionDelays && typeof data.reactionDelays === 'object'
    ? data.reactionDelays
    : {}) as Record<string, unknown>;
  const names = (data.presetNames && typeof data.presetNames === 'object'
    ? data.presetNames
    : {}) as Record<string, unknown>;

  return {
    casualWinChance: clampNumber(data.casualWinChance, 0, 1, DEFAULT_AI_SETTINGS_CONFIG.casualWinChance),
    cleverHeuristicChance: clampNumber(
      data.cleverHeuristicChance,
      0,
      1,
      DEFAULT_AI_SETTINGS_CONFIG.cleverHeuristicChance
    ),
    boltDepthClever: clampInt(data.boltDepthClever, 1, 9, DEFAULT_AI_SETTINGS_CONFIG.boltDepthClever),
    boltDepthTactician: clampInt(
      data.boltDepthTactician,
      1,
      9,
      DEFAULT_AI_SETTINGS_CONFIG.boltDepthTactician
    ),
    boltDepthGrandmaster: clampInt(
      data.boltDepthGrandmaster,
      1,
      9,
      DEFAULT_AI_SETTINGS_CONFIG.boltDepthGrandmaster
    ),
    offenseWeight: clampNumber(data.offenseWeight, 0.2, 3.0, DEFAULT_AI_SETTINGS_CONFIG.offenseWeight),
    defenseWeight: clampNumber(data.defenseWeight, 0.2, 3.0, DEFAULT_AI_SETTINGS_CONFIG.defenseWeight),
    reactionDelays: {
      instantMs: clampInt(delays.instantMs, 0, 3000, DEFAULT_AI_SETTINGS_CONFIG.reactionDelays.instantMs),
      naturalMs: clampInt(delays.naturalMs, 50, 4000, DEFAULT_AI_SETTINGS_CONFIG.reactionDelays.naturalMs),
      deliberateMs: clampInt(
        delays.deliberateMs,
        150,
        6000,
        DEFAULT_AI_SETTINGS_CONFIG.reactionDelays.deliberateMs
      ),
    },
    presetNames: {
      casual: safeStr(names.casual, 24, DEFAULT_AI_SETTINGS_CONFIG.presetNames.casual),
      clever: safeStr(names.clever, 24, DEFAULT_AI_SETTINGS_CONFIG.presetNames.clever),
      tactician: safeStr(names.tactician, 24, DEFAULT_AI_SETTINGS_CONFIG.presetNames.tactician),
      grandmaster: safeStr(names.grandmaster, 24, DEFAULT_AI_SETTINGS_CONFIG.presetNames.grandmaster),
    },
  };
}

export function normalizeRemoteThemes(raw: unknown): RemoteThemesConfig {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawList = Array.isArray(data.themes) ? data.themes : [];

  const normalized: RemoteThemeEntry[] = [];
  for (const item of rawList.slice(0, 24)) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    const id = safeStr(entry.id, 40);
    if (!id || !/^[a-z0-9_-]+$/i.test(id)) continue;

    const rawColors = (entry.colors && typeof entry.colors === 'object'
      ? entry.colors
      : {}) as Record<string, unknown>;

    const colors = {
      pageBg: safeColor(rawColors.pageBg),
      surfaceBg: safeColor(rawColors.surfaceBg),
      boardBg: safeColor(rawColors.boardBg),
      cellBg: safeColor(rawColors.cellBg),
      xColor: safeColor(rawColors.xColor),
      oColor: safeColor(rawColors.oColor),
      accentBg: safeColor(rawColors.accentBg),
      accentText: safeColor(rawColors.accentText),
    };

    const hasAnyColor = Object.values(colors).some(Boolean);

    normalized.push({
      id,
      label: safeStr(entry.label, 48) || undefined,
      description: safeStr(entry.description, 140) || undefined,
      active: typeof entry.active === 'boolean' ? entry.active : true,
      featured: typeof entry.featured === 'boolean' ? entry.featured : false,
      badge: safeStr(entry.badge, 24) || undefined,
      baseThemeId: safeStr(entry.baseThemeId, 40) || undefined,
      gradient: safeGradient(entry.gradient),
      colors: hasAnyColor ? colors : undefined,
    });
  }

  return {
    defaultThemeId: safeStr(data.defaultThemeId, 40, 'classic'),
    themes: normalized,
  };
}

export function normalizeRemoteAnnouncement(raw: unknown): RemoteAnnouncementConfig {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawFlags = (data.featureFlags && typeof data.featureFlags === 'object'
    ? data.featureFlags
    : {}) as Record<string, unknown>;

  const toneRaw = data.tone;
  const tone: RemoteAnnouncementConfig['tone'] =
    toneRaw === 'warning' || toneRaw === 'update' ? toneRaw : 'info';

  return {
    active: typeof data.active === 'boolean' ? data.active : false,
    id: safeStr(data.id, 64, 'default-notice'),
    title: safeStr(data.title, 100),
    message: safeStr(data.message, 500),
    versionNotice: safeStr(data.versionNotice, 40),
    tone,
    ctaLabel: safeStr(data.ctaLabel, 40),
    ctaUrl: safeStr(data.ctaUrl, 256),
    apkUrl: safeStr(data.apkUrl, 512),
    dismissible: typeof data.dismissible === 'boolean' ? data.dismissible : true,
    remindOnReopen: typeof data.remindOnReopen === 'boolean' ? data.remindOnReopen : false,
    featureFlags: {
      leaderboard: typeof rawFlags.leaderboard === 'boolean' ? rawFlags.leaderboard : true,
      feedback: typeof rawFlags.feedback === 'boolean' ? rawFlags.feedback : true,
      online: typeof rawFlags.online === 'boolean' ? rawFlags.online : true,
      bluetooth: typeof rawFlags.bluetooth === 'boolean' ? rawFlags.bluetooth : true,
      p2p: typeof rawFlags.p2p === 'boolean' ? rawFlags.p2p : true,
    },
  };
}

export function loadCachedRemoteConfig(): RemoteGameConfig {
  try {
    const raw = localStorage.getItem(REMOTE_CONFIG_CACHE_KEY);
    if (!raw) return DEFAULT_REMOTE_CONFIG;
    const parsed = JSON.parse(raw) as Partial<RemoteGameConfig>;
    return {
      aiSettings: normalizeRemoteAiSettings(parsed.aiSettings),
      themes: normalizeRemoteThemes(parsed.themes),
      announcements: normalizeRemoteAnnouncement(parsed.announcements),
      lastSyncedAt: typeof parsed.lastSyncedAt === 'number' ? parsed.lastSyncedAt : null,
    };
  } catch {
    return DEFAULT_REMOTE_CONFIG;
  }
}

export function saveCachedRemoteConfig(config: RemoteGameConfig): void {
  try {
    localStorage.setItem(REMOTE_CONFIG_CACHE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function subscribeToRemoteConfig(
  onUpdate: (patch: Partial<RemoteGameConfig>) => void
): () => void {
  const aiUnsub = onSnapshot(
    doc(db, 'config', 'aiSettings'),
    (snap) => {
      if (snap.exists()) {
        onUpdate({
          aiSettings: normalizeRemoteAiSettings(snap.data()),
          lastSyncedAt: Date.now(),
        });
      }
    },
    () => {
      // Fall back silently to cached/local defaults when offline
    }
  );

  const themesUnsub = onSnapshot(
    doc(db, 'config', 'themes'),
    (snap) => {
      if (snap.exists()) {
        onUpdate({
          themes: normalizeRemoteThemes(snap.data()),
          lastSyncedAt: Date.now(),
        });
      }
    },
    () => {
      // Fall back silently to cached/local defaults when offline
    }
  );

  const announcementsUnsub = onSnapshot(
    doc(db, 'config', 'announcements'),
    (snap) => {
      if (snap.exists()) {
        onUpdate({
          announcements: normalizeRemoteAnnouncement(snap.data()),
          lastSyncedAt: Date.now(),
        });
      }
    },
    () => {
      // Fall back silently to cached/local defaults when offline
    }
  );

  return () => {
    aiUnsub();
    themesUnsub();
    announcementsUnsub();
  };
}

export async function fetchRemoteConfigOnce(): Promise<Partial<RemoteGameConfig>> {
  const patch: Partial<RemoteGameConfig> = {};
  const [aiSnap, themeSnap, annSnap] = await Promise.all([
    getDocFromServer(doc(db, 'config', 'aiSettings')).catch(() => null),
    getDocFromServer(doc(db, 'config', 'themes')).catch(() => null),
    getDocFromServer(doc(db, 'config', 'announcements')).catch(() => null),
  ]);

  if (aiSnap?.exists()) {
    patch.aiSettings = normalizeRemoteAiSettings(aiSnap.data());
  }
  if (themeSnap?.exists()) {
    patch.themes = normalizeRemoteThemes(themeSnap.data());
  }
  if (annSnap?.exists()) {
    patch.announcements = normalizeRemoteAnnouncement(annSnap.data());
  }
  if (patch.aiSettings || patch.themes || patch.announcements) {
    patch.lastSyncedAt = Date.now();
  }
  return patch;
}

export function isVerifiedAdminUser(): boolean {
  const u = auth.currentUser;
  return Boolean(u && u.emailVerified && u.email === ADMIN_EMAIL);
}

export async function publishDefaultConfigToFirestore(): Promise<void> {
  if (!isVerifiedAdminUser()) {
    throw new Error('Sign in with the verified admin Google account to publish config defaults.');
  }

  await Promise.all([
    setDoc(
      doc(db, 'config', 'aiSettings'),
      {
        ...DEFAULT_AI_SETTINGS_CONFIG,
        updatedAt: serverTimestamp(),
      },
      {merge: true}
    ),
    setDoc(
      doc(db, 'config', 'themes'),
      {
        defaultThemeId: 'classic',
        themes: [
          {
            id: 'classic',
            label: 'Tabletop Slate',
            description: 'Vermilion X & Cobalt O on gallery stone',
            active: true,
            featured: true,
          },
          {
            id: 'forest',
            label: 'Emerald Club',
            description: 'Burnished Gold X & Jade O on billiard felt',
            active: true,
            featured: false,
          },
          {
            id: 'sunset',
            label: 'Terracotta & Indigo',
            description: 'Warm Coral X & Deep Indigo O on sandstone',
            active: true,
            featured: false,
          },
          {
            id: 'ocean',
            label: 'Oceanic Glass',
            description: 'Crisp Cyan X & Royal Violet O on sea mist',
            active: true,
            featured: false,
          },
          {
            id: 'midnight',
            label: 'Obsidian Gold',
            description: 'Champagne Gold X & Teal O on deep obsidian',
            active: true,
            featured: true,
            badge: 'Popular',
          },
          {
            id: 'monochrome',
            label: 'Editorial Ink',
            description: 'High-contrast graphite & crisp newsprint',
            active: true,
            featured: false,
          },
        ],
        updatedAt: serverTimestamp(),
      },
      {merge: true}
    ),
    setDoc(
      doc(db, 'config', 'announcements'),
      {
        ...DEFAULT_ANNOUNCEMENT_CONFIG,
        updatedAt: serverTimestamp(),
      },
      {merge: true}
    ),
  ]);
}

export async function publishUpdateAnnouncementToFirestore(): Promise<void> {
  if (!isVerifiedAdminUser()) {
    throw new Error('Sign in with the verified admin Google account to notify users.');
  }

  await setDoc(
    doc(db, 'config', 'announcements'),
    {
      active: true,
      id: `app-update-${APP_VERSION}`,
      title: 'New Gridlock XO Update Ready',
      message: 'Live themes, customizable AI, and latest fixes are available now.',
      versionNotice: `v${APP_VERSION}`,
      tone: 'update',
      ctaLabel: 'Update Now',
      ctaUrl: 'update',
      dismissible: true,
      remindOnReopen: true,
      featureFlags: DEFAULT_ANNOUNCEMENT_CONFIG.featureFlags,
      updatedAt: serverTimestamp(),
    },
    {merge: true}
  );
}

export async function clearUpdateAnnouncementInFirestore(): Promise<void> {
  if (!isVerifiedAdminUser()) {
    throw new Error('Sign in with the verified admin Google account to clear notices.');
  }

  await setDoc(
    doc(db, 'config', 'announcements'),
    {
      active: false,
      updatedAt: serverTimestamp(),
    },
    {merge: true}
  );
}

export async function saveApkUrlToFirestore(apkUrl: string): Promise<void> {
  if (!isVerifiedAdminUser()) {
    throw new Error('Sign in with the verified admin Google account to publish an APK link.');
  }

  await setDoc(
    doc(db, 'config', 'announcements'),
    {
      apkUrl: apkUrl.trim().slice(0, 512),
      updatedAt: serverTimestamp(),
    },
    {merge: true}
  );
}
