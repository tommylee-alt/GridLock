import React, {useEffect, useState} from 'react';
import {
  Check,
  Database,
  Download,
  Loader2,
  LogOut,
  MessageSquare,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type {User} from 'firebase/auth';
import {auth, onAuthStateChanged, signInWithGoogleAccount, signOutAccount} from '../firebase';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {usePWAInstall} from '../hooks/usePWAInstall';
import type {MatchPreferences} from '../types/game';
import {renamePlayerUsername} from '../utils/playerDatabase';
import {ADMIN_EMAIL} from '../utils/remoteConfig';
import {THEME_PRESETS, type BoardThemeId, type ThemePreset} from '../utils/themePresets';
import {APP_VERSION} from '../utils/version';

interface SettingsModalProps {
  open: boolean;
  prefs: MatchPreferences;
  availableThemes: ThemePreset[];
  needRefresh: boolean;
  isCheckingUpdate: boolean;
  updateCheckMessage: string | null;
  remoteLastSyncedAt: number | null;
  feedbackEnabled?: boolean;
  onCheckForUpdates: () => Promise<boolean>;
  onSyncRemoteConfig: () => Promise<boolean>;
  onPublishDefaultConfig: () => Promise<void>;
  onBroadcastUpdateNotice: () => Promise<void>;
  onApplyUpdate: () => Promise<void>;
  onUpdatePrefs: (patch: Partial<MatchPreferences>) => void;
  onOpenFeedback: () => void;
  onOpenApkDownload: () => void;
  onOpenAdminData: () => void;
  onResetAllStats: () => void;
  onRestoreDefaults: () => void;
  onClose: () => void;
}

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({label, description, checked, onChange}) => {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{label}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
          checked
            ? 'bg-slate-900 border-slate-900 dark:bg-white dark:border-white'
            : 'bg-slate-200 border-slate-300 dark:bg-slate-800 dark:border-slate-700'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full transition-transform ${
            checked
              ? 'translate-x-6 bg-white dark:bg-slate-900'
              : 'translate-x-1 bg-white dark:bg-slate-400'
          }`}
        />
      </button>
    </div>
  );
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  prefs,
  availableThemes,
  needRefresh,
  isCheckingUpdate,
  updateCheckMessage,
  remoteLastSyncedAt,
  feedbackEnabled = true,
  onCheckForUpdates,
  onSyncRemoteConfig,
  onPublishDefaultConfig,
  onBroadcastUpdateNotice,
  onApplyUpdate,
  onUpdatePrefs,
  onOpenFeedback,
  onOpenApkDownload,
  onOpenAdminData,
  onResetAllStats,
  onRestoreDefaults,
  onClose,
}) => {
  const {isInstallable, isInstalled, isIOS, isDesktop, isMacSafari, install} = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [showReinstallHelp, setShowReinstallHelp] = useState(false);

  const [usernameDraft, setUsernameDraft] = useState(prefs.onlineName);
  const [renaming, setRenaming] = useState(false);
  const [renameMsg, setRenameMsg] = useState<{ok: boolean; text: string} | null>(null);
  const [authUser, setAuthUser] = useState<User | null>(() => auth.currentUser);
  const [authBusy, setAuthBusy] = useState(false);
  const [configActionMsg, setConfigActionMsg] = useState<string | null>(null);
  const [seedingConfig, setSeedingConfig] = useState(false);

  useEffect(() => {
    setUsernameDraft(prefs.onlineName);
    setRenameMsg(null);
  }, [prefs.onlineName, open]);

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => setAuthUser(u));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRenaming(true);
    setRenameMsg(null);
    try {
      const res = await renamePlayerUsername(prefs.playerId, usernameDraft);
      onUpdatePrefs({
        onlineName: res.username,
        profileCompleted: true,
        profileSynced: true,
      });
      setRenameMsg({ok: true, text: 'Username updated across leaderboard and online play.'});
    } catch (err) {
      setRenameMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to update username.',
      });
    } finally {
      setRenaming(false);
    }
  };

  const handleGoogleAuth = async () => {
    setAuthBusy(true);
    try {
      if (authUser) {
        await signOutAccount();
      } else {
        await signInWithGoogleAccount();
      }
    } catch {
      // Popup closed or blocked
    } finally {
      setAuthBusy(false);
    }
  };

  const isAdminAccount = Boolean(
    authUser && authUser.emailVerified && authUser.email === ADMIN_EMAIL
  );

  const handlePublishDefaults = async () => {
    setSeedingConfig(true);
    setConfigActionMsg(null);
    try {
      await onPublishDefaultConfig();
      setConfigActionMsg('Published default aiSettings, themes, and announcements to Firestore config.');
    } catch (err) {
      setConfigActionMsg(
        err instanceof Error ? err.message : 'Unable to publish Firestore config defaults.'
      );
    } finally {
      setSeedingConfig(false);
    }
  };

  const handleBroadcastUpdate = async () => {
    setSeedingConfig(true);
    setConfigActionMsg(null);
    try {
      await onBroadcastUpdateNotice();
      setConfigActionMsg(`Live v${APP_VERSION} update banner broadcast to connected users.`);
    } catch (err) {
      setConfigActionMsg(
        err instanceof Error ? err.message : 'Unable to broadcast update notice.'
      );
    } finally {
      setSeedingConfig(false);
    }
  };

  const handleCombinedUpdateCheck = async () => {
    setConfigActionMsg(null);
    await Promise.all([onCheckForUpdates(), onSyncRemoteConfig().catch(() => false)]);
  };

  const themeModes: ReadonlyArray<{
    id: MatchPreferences['theme'];
    label: string;
    icon: React.ReactNode;
  }> = [
    {id: 'system', label: 'System', icon: <Monitor className="w-3.5 h-3.5 shrink-0" />},
    {id: 'light', label: 'Light', icon: <Sun className="w-3.5 h-3.5 shrink-0" />},
    {id: 'dark', label: 'Dark', icon: <Moon className="w-3.5 h-3.5 shrink-0" />},
  ];

  const boardThemeList =
    availableThemes.length > 0 ? availableThemes : Object.values(THEME_PRESETS);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
          <div>
            <h2 id="settings-modal-title" className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Settings
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Themes, player profile, updates &amp; feedback
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Player Identity */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Player Profile &amp; Unique ID
              </h3>
              <span className="font-mono-tabular text-xs font-bold text-slate-900 dark:text-white">
                {prefs.playerId}
              </span>
            </div>

            <form onSubmit={handleRenameSubmit} className="flex gap-2">
              <input
                type="text"
                maxLength={16}
                value={usernameDraft}
                onChange={(e) => {
                  setUsernameDraft(e.target.value);
                  if (renameMsg) setRenameMsg(null);
                }}
                placeholder="Choose username"
                className="flex-1 min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <button
                type="submit"
                disabled={renaming || !isOnline || usernameDraft.trim() === prefs.onlineName}
                className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {renaming ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <span>Save</span>}
              </button>
            </form>

            {renameMsg && (
              <p className={`text-xs ${renameMsg.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                {renameMsg.text}
              </p>
            )}

            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5">
              <div className="min-w-0 text-xs">
                <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                  {authUser ? `Signed in: ${authUser.displayName || authUser.email}` : 'Google Account (Optional)'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {authUser ? 'Linked for saved feedback history' : 'Link Google to keep feedback & profile verified'}
                </p>
              </div>
              <button
                type="button"
                disabled={authBusy}
                onClick={handleGoogleAuth}
                className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {authUser ? <LogOut className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5 text-sky-500" />}
                <span>{authUser ? 'Sign Out' : 'Link'}</span>
              </button>
            </div>
          </section>

          {/* Appearance Mode */}
          <section className="space-y-2.5 border-t border-slate-200/80 dark:border-slate-800 pt-5">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Color Mode
            </h3>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
              {themeModes.map((mode) => {
                const active = prefs.theme === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onUpdatePrefs({theme: mode.id})}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {mode.icon}
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Board Theme Presets with Live SVG Swatch */}
          <section className="space-y-2.5 border-t border-slate-200/80 dark:border-slate-800 pt-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Board &amp; Surface Themes
              </h3>
              {remoteLastSyncedAt && (
                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                  Live synced
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {boardThemeList.map((preset) => {
                const selected = prefs.boardTheme === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onUpdatePrefs({boardTheme: preset.id as BoardThemeId})}
                    className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                      selected
                        ? 'border-slate-900 dark:border-white bg-slate-50 dark:bg-slate-800/75 ring-1 ring-slate-900/15 dark:ring-white/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <svg
                        viewBox="0 0 68 24"
                        className="w-[68px] h-6 shrink-0"
                        aria-hidden="true"
                      >
                        <rect width="68" height="24" rx="6" fill={preset.swatchBoardHex} />
                        <rect x="4" y="4" width="16" height="16" rx="3" fill={preset.swatchCellHex} />
                        <rect x="26" y="4" width="16" height="16" rx="3" fill={preset.swatchCellHex} />
                        <rect x="48" y="4" width="16" height="16" rx="3" fill={preset.swatchCellHex} />
                        <line x1="8" y1="8" x2="16" y2="16" stroke={preset.xStrokeHex} strokeWidth="2.4" strokeLinecap="round" />
                        <line x1="16" y1="8" x2="8" y2="16" stroke={preset.xStrokeHex} strokeWidth="2.4" strokeLinecap="round" />
                        <circle cx="34" cy="12" r="4.2" fill="none" stroke={preset.oStrokeHex} strokeWidth="2.3" />
                        <line x1="52" y1="8" x2="60" y2="16" stroke={preset.xStrokeHex} strokeWidth="2.4" strokeLinecap="round" />
                        <line x1="60" y1="8" x2="52" y2="16" stroke={preset.xStrokeHex} strokeWidth="2.4" strokeLinecap="round" />
                      </svg>
                      <div className="flex items-center gap-1.5">
                        {(preset.badge || preset.featured) && (
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                            {preset.badge || 'Featured'}
                          </span>
                        )}
                        {selected && <Check className="w-4 h-4 text-slate-900 dark:text-white shrink-0" />}
                      </div>
                    </div>
                    <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                      {preset.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Audio, Haptics & Visuals */}
          <section className="space-y-1 border-t border-slate-200/80 dark:border-slate-800 pt-5">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Sound &amp; Board Display
            </h3>
            <ToggleRow
              label="Sound Effects"
              description="Play synthesized chimes for moves, wins, and draws"
              checked={prefs.soundEnabled}
              onChange={(v) => onUpdatePrefs({soundEnabled: v})}
            />
            <ToggleRow
              label="Vibration Feedback"
              description="Subtle haptic pulse when placing marks on supported devices"
              checked={prefs.hapticsEnabled}
              onChange={(v) => onUpdatePrefs({hapticsEnabled: v})}
            />
            <ToggleRow
              label="Board Animations"
              description="Animate mark placement and winning strike line"
              checked={prefs.animationsEnabled}
              onChange={(v) => onUpdatePrefs({animationsEnabled: v})}
            />
            <ToggleRow
              label="Highlight Last Move"
              description="Show a subtle ring on the most recently played cell"
              checked={prefs.highlightLastMove}
              onChange={(v) => onUpdatePrefs({highlightLastMove: v})}
            />
            <ToggleRow
              label="Show Hover Preview"
              description="Preview your X or O mark faintly when hovering empty cells"
              checked={prefs.showMoveHints}
              onChange={(v) => onUpdatePrefs({showMoveHints: v})}
            />
          </section>

          {/* Match Behavior */}
          <section className="space-y-1 border-t border-slate-200/80 dark:border-slate-800 pt-5">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Match Rules &amp; Names
            </h3>
            <ToggleRow
              label="Alternate Starting Player"
              description="Swap who goes first each round in Solo AI and Pass & Play"
              checked={prefs.alternateStarter}
              onChange={(v) => onUpdatePrefs({alternateStarter: v})}
            />
            <ToggleRow
              label="Auto-Start Next Round"
              description="Automatically clear the board shortly after a round ends"
              checked={prefs.autoNextRound}
              onChange={(v) => onUpdatePrefs({autoNextRound: v})}
            />

            <div className="grid grid-cols-2 gap-3 pt-3">
              <label className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Pass &amp; Play X Name
                </span>
                <input
                  type="text"
                  maxLength={14}
                  value={prefs.playerXName}
                  onChange={(e) => onUpdatePrefs({playerXName: e.target.value})}
                  placeholder="Player X"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </label>

              <label className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Pass &amp; Play O Name
                </span>
                <input
                  type="text"
                  maxLength={14}
                  value={prefs.playerOName}
                  onChange={(e) => onUpdatePrefs({playerOName: e.target.value})}
                  placeholder="Player O"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </label>
            </div>
          </section>

          {/* App Updates & Offline Reinstall */}
          <section className="space-y-3 border-t border-slate-200/80 dark:border-slate-800 pt-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                App Updates &amp; Feedback
              </h3>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                v{APP_VERSION} · {isInstalled ? 'Installed' : 'Browser'} · {isOnline ? 'Online' : 'Offline'}
              </span>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                All game modes, AI, themes, and stats work offline. Check for updates whenever connected or send feedback linked to your Player ID.
              </p>

              <div className="flex flex-col sm:flex-row gap-2">
                {needRefresh ? (
                  <button
                    type="button"
                    onClick={onApplyUpdate}
                    className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold flex items-center justify-center gap-2 hover:bg-sky-700 transition cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                    <span>Update &amp; Reload Now</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isCheckingUpdate}
                    onClick={handleCombinedUpdateCheck}
                    className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 transition cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
                    <span>{isCheckingUpdate ? 'Checking...' : 'Check for Updates'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    if (isInstallable) {
                      await install();
                    } else {
                      setShowReinstallHelp((v) => !v);
                    }
                  }}
                  className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-90 transition cursor-pointer"
                >
                  {isInstallable ? (
                    <>
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span>{isInstalled ? 'Reinstall App' : 'Install App'}</span>
                    </>
                  ) : (
                    <>
                      {isDesktop ? <Monitor className="w-3.5 h-3.5 shrink-0" /> : <Smartphone className="w-3.5 h-3.5 shrink-0" />}
                      <span>Reinstall Guide</span>
                    </>
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenApkDownload();
                }}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-emerald-300/80 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs font-semibold text-emerald-900 dark:text-emerald-200 flex items-center justify-center gap-2 hover:opacity-90 transition cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5 shrink-0" />
                <span>Download Android APK (.apk) — Install Anytime</span>
              </button>

              {feedbackEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFeedback();
                  }}
                  className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0 text-sky-500" />
                  <span>Send App Feedback (ID: {prefs.playerId})</span>
                </button>
              )}

              {isAdminAccount && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAdminData();
                    }}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-sky-300/80 dark:border-sky-700/80 bg-sky-50/70 dark:bg-sky-950/30 text-xs font-semibold text-sky-900 dark:text-sky-200 flex items-center justify-center gap-1.5 hover:opacity-90 transition cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5 shrink-0" />
                    <span>Open Data Manager (Users &amp; Feedbacks)</span>
                  </button>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={seedingConfig || !isOnline}
                      onClick={handleBroadcastUpdate}
                      className="min-h-[38px] px-3 py-2 rounded-xl border border-indigo-300/80 dark:border-indigo-700/80 bg-indigo-50/70 dark:bg-indigo-950/30 text-xs font-semibold text-indigo-900 dark:text-indigo-200 flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
                    >
                      {seedingConfig ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 shrink-0" />}
                      <span>Notify Update (v{APP_VERSION})</span>
                    </button>
                    <button
                      type="button"
                      disabled={seedingConfig || !isOnline}
                      onClick={handlePublishDefaults}
                      className="min-h-[38px] px-3 py-2 rounded-xl border border-amber-300/80 dark:border-amber-700/80 bg-amber-50/70 dark:bg-amber-950/30 text-xs font-semibold text-amber-900 dark:text-amber-200 flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
                    >
                      {seedingConfig ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5 shrink-0" />}
                      <span>Sync Default Config</span>
                    </button>
                  </div>
                </div>
              )}

              {(updateCheckMessage || configActionMsg) && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {configActionMsg || updateCheckMessage}
                </p>
              )}

              {showReinstallHelp && (
                <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/80 text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
                  {isIOS ? (
                    <p>
                      To reinstall on iPhone/iPad: remove the old icon if needed, open the site in <strong>Safari</strong>, tap <strong>Share</strong>, and tap <strong>Add to Home Screen</strong>.
                    </p>
                  ) : isDesktop ? (
                    isMacSafari ? (
                      <p>
                        To install on macOS: open <strong>File → Add to Dock...</strong> in Safari. Updating via <strong>Check for Updates</strong> refreshes the app in-place while keeping your scores.
                      </p>
                    ) : (
                      <p>
                        To install on desktop: click the <strong>Install icon</strong> in the Chrome or Edge address bar (or menu → <strong>Install Gridlock XO</strong>). Updating via <strong>Check for Updates</strong> refreshes the app in-place while keeping your scores.
                      </p>
                    )
                  ) : (
                    <p>
                      To reinstall on Android: tap Chrome&apos;s <strong>three-dot menu</strong> → <strong>Install app</strong> (or <strong>Add to Home screen</strong>). Updating via <strong>Check for Updates</strong> refreshes the installed app in-place while keeping your scores.
                    </p>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Reset Actions */}
          <section className="border-t border-slate-200/80 dark:border-slate-800 pt-5 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={onResetAllStats}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>Clear Local Scores</span>
            </button>
            <button
              type="button"
              onClick={onRestoreDefaults}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>Restore Defaults</span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
