import React, {useState} from 'react';
import {
  Check,
  ClipboardPaste,
  Copy,
  Globe,
  LogOut,
  Send,
  Share2,
  Trophy,
  UserCheck,
  UserPlus,
  WifiOff,
  X,
} from 'lucide-react';
import type {IncomingOnlineChallenge, OnlineRoomSnapshot, RuleVariant} from '../types/game';
import type {OnlineSocketStatus} from '../hooks/useOnlineMultiplayer';
import {normalizePlayerId} from '../utils/storageMigration';

interface OnlinePanelProps {
  isOnline: boolean;
  wsStatus: OnlineSocketStatus;
  onlineCount: number;
  playerId: string;
  playerName: string;
  profileCompleted: boolean;
  variant: RuleVariant;
  room: OnlineRoomSnapshot | null;
  incomingChallenge: IncomingOnlineChallenge | null;
  outgoingInvite: {targetId: string; targetName: string} | null;
  error: string | null;
  onOpenProfileSetup: () => void;
  onOpenLeaderboard: () => void;
  onSendInvite: (targetId: string, variant: RuleVariant) => void;
  onCancelInvite: () => void;
  onRespondChallenge: (fromId: string, accept: boolean) => void;
  onLeaveMatch: () => void;
  onClearError: () => void;
}

export const OnlinePanel: React.FC<OnlinePanelProps> = ({
  isOnline,
  wsStatus,
  onlineCount,
  playerId,
  playerName,
  profileCompleted,
  variant,
  room,
  incomingChallenge,
  outgoingInvite,
  error,
  onOpenProfileSetup,
  onOpenLeaderboard,
  onSendInvite,
  onCancelInvite,
  onRespondChallenge,
  onLeaveMatch,
  onClearError,
}) => {
  const [friendIdInput, setFriendIdInput] = useState('');
  const [copiedId, setCopiedId] = useState(false);

  const buildChallengeUrl = () => {
    if (typeof window === 'undefined') return playerId;
    return `${window.location.origin}/?challenge=${encodeURIComponent(playerId)}`;
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(playerId);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleShareId = async () => {
    const url = buildChallengeUrl();
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Play Gridlock XO Online',
          text: `Challenge me on Gridlock XO! My Player ID is ${playerId}`,
          url,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyId();
  };

  const handlePasteAndInvite = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      const match = clip.match(/[?&]challenge=([A-Za-z0-9-]+)/);
      const normalized = normalizePlayerId(match?.[1] || clip);
      if (!normalized) return;
      setFriendIdInput(normalized);
      onSendInvite(normalized, variant);
    } catch {
      // Clipboard permission denied; user can type/paste manually
    }
  };

  if (!profileCompleted) {
    return (
      <div className="space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Online by Player ID
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
            A unique username and Player ID are required before joining online matches.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenProfileSetup}
          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-90 transition cursor-pointer"
        >
          <UserPlus className="w-4 h-4 shrink-0" />
          <span>Create Username &amp; Unique ID</span>
        </button>
      </div>
    );
  }

  const mySymbol = room ? (room.players.X.id === playerId ? 'X' : 'O') : null;
  const opponent = room && mySymbol ? (mySymbol === 'X' ? room.players.O : room.players.X) : null;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Online by Player ID
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
            Share your unique ID or enter a friend&apos;s ID to play ranked live matches.
          </p>
        </div>
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
          {wsStatus === 'ready'
            ? `${onlineCount} online`
            : wsStatus === 'connecting'
              ? 'Connecting...'
              : 'Offline'}
        </span>
      </div>

      {/* Your Player ID Card */}
      <div className="rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block truncate">
              {playerName}
            </span>
            <span className="font-mono-tabular text-lg font-bold tracking-wider text-slate-900 dark:text-white">
              {playerId}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyId}
              className="min-h-[38px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 cursor-pointer"
            >
              {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedId ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={handleShareId}
              className="min-h-[38px] px-3 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-medium flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-200/80 dark:border-slate-700/80 text-xs">
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="font-semibold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1.5 cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>View Rankings &amp; Streaks</span>
          </button>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Unique ID locked
          </span>
        </div>
      </div>

      {!isOnline ? (
        <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            You are currently offline. Connect to Wi-Fi or mobile data to challenge a Player ID online, or use Solo AI and Pass &amp; Play offline.
          </p>
        </div>
      ) : room && opponent && mySymbol ? (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  vs {opponent.name} ({opponent.id})
                </p>
                <p className="text-xs text-emerald-700 dark:text-emerald-300">
                  Playing online as {mySymbol}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onLeaveMatch}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Leave</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {incomingChallenge && (
            <div className="rounded-xl border border-sky-300 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/40 p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-900 dark:text-sky-200">
                <UserCheck className="w-4 h-4 shrink-0" />
                <span>
                  {incomingChallenge.fromName} ({incomingChallenge.fromId}) invited you ({incomingChallenge.variant === 'bolt' ? 'Bolt 3-Piece' : 'Classic 3×3'})
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onRespondChallenge(incomingChallenge.fromId, true)}
                  className="flex-1 min-h-[38px] rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 transition cursor-pointer"
                >
                  Accept Match
                </button>
                <button
                  type="button"
                  onClick={() => onRespondChallenge(incomingChallenge.fromId, false)}
                  className="min-h-[38px] px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Decline
                </button>
              </div>
            </div>
          )}

          {outgoingInvite ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 min-w-0">
                <Globe className="w-4 h-4 shrink-0 text-sky-600 dark:text-sky-400" />
                <span className="truncate">
                  Waiting for {outgoingInvite.targetName} ({outgoingInvite.targetId})...
                </span>
              </div>
              <button
                type="button"
                onClick={onCancelInvite}
                className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSendInvite(friendIdInput, variant);
              }}
              className="space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Friend&apos;s Player ID
                </label>
                <button
                  type="button"
                  onClick={handlePasteAndInvite}
                  className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Paste &amp; Invite</span>
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  id="online-friend-id-input"
                  type="text"
                  maxLength={12}
                  value={friendIdInput}
                  onChange={(e) => {
                    setFriendIdInput(e.target.value.toUpperCase());
                    if (error) onClearError();
                  }}
                  aria-label="Friend's Player ID"
                  placeholder="XO-4K7M"
                  className="flex-1 min-h-[44px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-mono-tabular uppercase tracking-wider text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <button
                  type="submit"
                  disabled={!friendIdInput.trim() || wsStatus !== 'ready'}
                  className="min-h-[42px] px-4 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Invite</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between gap-2 text-xs text-rose-600 dark:text-rose-400">
          <span>{error}</span>
          <button
            type="button"
            onClick={onClearError}
            aria-label="Dismiss error"
            className="p-1 hover:opacity-75 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
