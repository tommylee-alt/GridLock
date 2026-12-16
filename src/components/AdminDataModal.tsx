import React, {useEffect, useMemo, useState} from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  Database,
  History,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldCheck,
  Sliders,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  FeedbackEntryRecord,
  FeedbackStatus,
  PlayerProfileRecord,
  RemoteGameConfig,
  UserMatchRecord,
} from '../types/game';
import {
  deleteFeedbackAdmin,
  getRankTier,
  subscribeAdminFeedbacks,
  subscribeLeaderboard,
  subscribeUserMatchHistory,
  updateFeedbackTriageAdmin,
} from '../utils/playerDatabase';
import {APP_VERSION} from '../utils/version';

type AdminTab = 'users' | 'feedbacks' | 'config';

interface AdminDataModalProps {
  open: boolean;
  isOnline: boolean;
  isVerifiedAdmin: boolean;
  remoteConfig: RemoteGameConfig;
  onPublishDefaultConfig: () => Promise<void>;
  onBroadcastUpdateNotice: () => Promise<void>;
  onClearUpdateNotice: () => Promise<void>;
  onClose: () => void;
}

const STATUS_BADGE: Record<FeedbackStatus, string> = {
  open: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  reviewed: 'bg-sky-500/15 text-sky-800 dark:text-sky-300',
  resolved: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300',
};

function formatTime(ms?: number): string {
  if (!ms) return 'Just now';
  try {
    return new Date(ms).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export const AdminDataModal: React.FC<AdminDataModalProps> = ({
  open,
  isOnline,
  isVerifiedAdmin,
  remoteConfig,
  onPublishDefaultConfig,
  onBroadcastUpdateNotice,
  onClearUpdateNotice,
  onClose,
}) => {
  const [tab, setTab] = useState<AdminTab>('users');
  const [users, setUsers] = useState<PlayerProfileRecord[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [selectedUser, setSelectedUser] = useState<PlayerProfileRecord | null>(null);
  const [matches, setMatches] = useState<UserMatchRecord[]>([]);
  const [matchesLoading, setMatchesLoading] = useState(false);

  const [feedbacks, setFeedbacks] = useState<FeedbackEntryRecord[]>([]);
  const [feedbacksLoading, setFeedbacksLoading] = useState(true);
  const [feedbacksError, setFeedbacksError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | FeedbackStatus>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'app' | 'site'>('all');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [busyFeedbackId, setBusyFeedbackId] = useState<string | null>(null);

  const [configBusy, setConfigBusy] = useState(false);
  const [configMsg, setConfigMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !isOnline || !isVerifiedAdmin) {
      setUsersLoading(false);
      setFeedbacksLoading(false);
      return;
    }

    setUsersLoading(true);
    setUsersError(null);
    const unsubUsers = subscribeLeaderboard(
      (list) => {
        setUsers(list);
        setUsersLoading(false);
      },
      () => {
        setUsersError('Unable to load users segment.');
        setUsersLoading(false);
      }
    );

    setFeedbacksLoading(true);
    setFeedbacksError(null);
    const unsubFeedbacks = subscribeAdminFeedbacks(
      (list) => {
        setFeedbacks(list);
        setFeedbacksLoading(false);
      },
      () => {
        setFeedbacksError('Unable to load feedbacks segment.');
        setFeedbacksLoading(false);
      }
    );

    return () => {
      unsubUsers();
      unsubFeedbacks();
    };
  }, [open, isOnline, isVerifiedAdmin]);

  useEffect(() => {
    if (!open || !isOnline || !selectedUser) {
      setMatches([]);
      setMatchesLoading(false);
      return;
    }
    setMatchesLoading(true);
    const unsub = subscribeUserMatchHistory(
      selectedUser.playerId,
      (list) => {
        setMatches(list);
        setMatchesLoading(false);
      },
      () => {
        setMatches([]);
        setMatchesLoading(false);
      }
    );
    return () => unsub();
  }, [open, isOnline, selectedUser]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) => u.username.toLowerCase().includes(q) || u.playerId.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const filteredFeedbacks = useMemo(() => {
    return feedbacks.filter((fb) => {
      if (statusFilter !== 'all' && fb.status !== statusFilter) return false;
      if (sourceFilter !== 'all' && fb.source !== sourceFilter) return false;
      return true;
    });
  }, [feedbacks, statusFilter, sourceFilter]);

  if (!open || !isVerifiedAdmin) return null;

  const handleUpdateFeedbackStatus = async (fb: FeedbackEntryRecord, nextStatus: FeedbackStatus) => {
    setBusyFeedbackId(fb.id);
    try {
      const note = noteDrafts[fb.id] ?? fb.adminNote ?? '';
      await updateFeedbackTriageAdmin(fb.id, nextStatus, note);
    } finally {
      setBusyFeedbackId(null);
    }
  };

  const handleDeleteFeedback = async (id: string) => {
    setBusyFeedbackId(id);
    try {
      await deleteFeedbackAdmin(id);
    } finally {
      setBusyFeedbackId(null);
    }
  };

  const runConfigAction = async (fn: () => Promise<void>, successText: string) => {
    setConfigBusy(true);
    setConfigMsg(null);
    try {
      await fn();
      setConfigMsg(successText);
    } catch (err) {
      setConfigMsg(err instanceof Error ? err.message : 'Unable to update config.');
    } finally {
      setConfigBusy(false);
    }
  };

  const openFeedbackCount = feedbacks.filter((f) => f.status === 'open').length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-data-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-2xl max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <Database className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2
                id="admin-data-modal-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-white truncate"
              >
                Firestore Data Manager
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Separated segments: users, matches, feedbacks &amp; config
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close data manager"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segment Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setTab('users')}
              className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                tab === 'users'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>Users ({users.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('feedbacks')}
              className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                tab === 'feedbacks'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span>Feedbacks ({openFeedbackCount > 0 ? `${openFeedbackCount} open` : feedbacks.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('config')}
              className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                tab === 'config'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 shrink-0" />
              <span>Config</span>
            </button>
          </div>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {!isOnline && (
            <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200">
              Reconnect to the internet to inspect or update Firestore segments.
            </div>
          )}

          {tab === 'users' && !selectedUser && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Filter users by handle or XO-XXXX ID..."
                  className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              {usersLoading ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading users segment...</span>
                </div>
              ) : usersError ? (
                <p className="text-xs text-rose-600 dark:text-rose-400">{usersError}</p>
              ) : filteredUsers.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No matching user records found in Firestore.
                </p>
              ) : (
                <div className="space-y-2">
                  {filteredUsers.map((u) => {
                    const tier = getRankTier(u.rankScore);
                    return (
                      <button
                        key={u.playerId}
                        type="button"
                        onClick={() => setSelectedUser(u)}
                        className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700 px-3.5 py-3 flex items-center justify-between gap-3 transition cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {u.username}
                            </span>
                            <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                              {u.playerId}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            <span className={tier.colorClass}>{tier.name}</span>
                            <span>·</span>
                            <span>
                              {u.wins}W / {u.losses}L / {u.draws}D
                            </span>
                            <span>·</span>
                            <span>Streak {u.currentStreak} (Best {u.bestStreak})</span>
                            {u.lastMode && (
                              <>
                                <span>·</span>
                                <span className="uppercase">{u.lastMode}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="font-mono-tabular text-sm font-bold text-slate-900 dark:text-white block">
                            {u.rankScore}
                          </span>
                          <span className="text-[11px] text-sky-600 dark:text-sky-400 font-medium">
                            Matches →
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'users' && selectedUser && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back to Users</span>
              </button>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {selectedUser.username}
                    </span>
                    <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                      {selectedUser.playerId}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    users/{selectedUser.playerId}/matches · {selectedUser.matchesPlayed} total games
                  </p>
                </div>
                <span className="font-mono-tabular text-lg font-extrabold text-slate-900 dark:text-white">
                  {selectedUser.rankScore}
                </span>
              </div>

              {matchesLoading ? (
                <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading match history...</span>
                </div>
              ) : matches.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No nested match records logged under this user yet.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {matches.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <History className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                            <span className="uppercase">{m.outcome}</span>
                            <span className="text-slate-400">·</span>
                            <span className="uppercase">{m.mode}</span>
                            <span className="text-slate-400">·</span>
                            <span className="capitalize">{m.variant}</span>
                            {m.aiDifficulty && (
                              <>
                                <span className="text-slate-400">·</span>
                                <span className="capitalize text-slate-500 dark:text-slate-400">
                                  {m.aiDifficulty}
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {formatTime(m.createdAtMs)}
                          </p>
                        </div>
                      </div>
                      <div className="text-right font-mono-tabular shrink-0">
                        <span
                          className={`font-bold block ${
                            m.rankDelta >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {m.rankDelta >= 0 ? `+${m.rankDelta}` : m.rankDelta}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          → {m.rankAfter}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'feedbacks' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                  {(['all', 'open', 'reviewed', 'resolved'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStatusFilter(s)}
                      className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold capitalize transition cursor-pointer ${
                        statusFilter === s
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                  {(['all', 'app', 'site'] as const).map((src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => setSourceFilter(src)}
                      className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold uppercase transition cursor-pointer ${
                        sourceFilter === src
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {src}
                    </button>
                  ))}
                </div>
              </div>

              {feedbacksLoading ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading feedbacks segment...</span>
                </div>
              ) : feedbacksError ? (
                <p className="text-xs text-rose-600 dark:text-rose-400">{feedbacksError}</p>
              ) : filteredFeedbacks.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No feedback entries match the current filter.
                </p>
              ) : (
                <div className="space-y-3">
                  {filteredFeedbacks.map((fb) => {
                    const isBusy = busyFeedbackId === fb.id;
                    const draft = noteDrafts[fb.id] ?? fb.adminNote ?? '';
                    return (
                      <div
                        key={fb.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {fb.username}
                              </span>
                              <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                                {fb.playerId}
                              </span>
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${STATUS_BADGE[fb.status]}`}>
                                {fb.status}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {fb.rating}/5 · {fb.category} · {fb.source.toUpperCase()} ({fb.platform}) · {formatTime(fb.createdAtMs)}
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteFeedback(fb.id)}
                            aria-label="Delete feedback"
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                          {fb.message}
                        </p>

                        <div className="flex flex-col sm:flex-row gap-2 pt-1">
                          <input
                            type="text"
                            maxLength={500}
                            value={draft}
                            onChange={(e) =>
                              setNoteDrafts((prev) => ({...prev, [fb.id]: e.target.value}))
                            }
                            placeholder="Optional admin note..."
                            className="flex-1 min-h-[36px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                          />
                          <div className="flex items-center gap-1">
                            {(['open', 'reviewed', 'resolved'] as FeedbackStatus[]).map((st) => (
                              <button
                                key={st}
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleUpdateFeedbackStatus(fb, st)}
                                className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-semibold capitalize border transition cursor-pointer ${
                                  fb.status === st
                                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'config' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    config/aiSettings
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {Object.values(remoteConfig.aiSettings.presetNames).join(' · ')}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Delays: {remoteConfig.aiSettings.reactionDelays.instantMs} / {remoteConfig.aiSettings.reactionDelays.naturalMs} / {remoteConfig.aiSettings.reactionDelays.deliberateMs}ms
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    config/themes
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {remoteConfig.themes.themes.length} synced presets
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Default: {remoteConfig.themes.defaultThemeId}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    config/announcements
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {remoteConfig.announcements.active ? 'Active Banner' : 'Inactive'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {remoteConfig.announcements.versionNotice || `v${APP_VERSION}`}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Live Config Actions
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={configBusy || !isOnline}
                    onClick={() =>
                      runConfigAction(
                        onBroadcastUpdateNotice,
                        `Live v${APP_VERSION} update banner activated.`
                      )
                    }
                    className="min-h-[42px] px-3 rounded-xl bg-indigo-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                    <span>Notify Update</span>
                  </button>
                  <button
                    type="button"
                    disabled={configBusy || !isOnline}
                    onClick={() =>
                      runConfigAction(onClearUpdateNotice, 'Announcement banner cleared.')
                    }
                    className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Clear Notice</span>
                  </button>
                  <button
                    type="button"
                    disabled={configBusy || !isOnline}
                    onClick={() =>
                      runConfigAction(
                        onPublishDefaultConfig,
                        'Default config synced to Firestore.'
                      )
                    }
                    className="min-h-[42px] px-3 rounded-xl border border-amber-300/80 dark:border-amber-700/80 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>Sync Defaults</span>
                  </button>
                </div>
                {configMsg && (
                  <p className="text-xs text-slate-600 dark:text-slate-300">{configMsg}</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
