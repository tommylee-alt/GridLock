import React, {useState} from 'react';
import {CheckCircle2, Globe, Loader2, ShieldCheck, UserPlus} from 'lucide-react';
import {registerUniquePlayerProfile, validateUsernameInput} from '../utils/playerDatabase';
import {generatePlayerId} from '../utils/storageMigration';

interface UsernameSetupModalProps {
  open: boolean;
  currentPlayerId: string;
  initialUsername: string;
  isOnline: boolean;
  requireCompletion?: boolean;
  onComplete: (result: {playerId: string; username: string; synced: boolean}) => void;
  onDismissOffline?: () => void;
}

export const UsernameSetupModal: React.FC<UsernameSetupModalProps> = ({
  open,
  currentPlayerId,
  initialUsername,
  isOnline,
  requireCompletion = true,
  onComplete,
  onDismissOffline,
}) => {
  const [username, setUsername] = useState(
    initialUsername && initialUsername !== 'Player' ? initialUsername : ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateUsernameInput(username);
    if (validationError) {
      setError(validationError);
      return;
    }

    const cleanName = username.trim().slice(0, 16);
    setError(null);
    setSubmitting(true);

    try {
      if (isOnline) {
        const record = await registerUniquePlayerProfile(cleanName, currentPlayerId || undefined);
        onComplete({
          playerId: record.playerId,
          username: record.username,
          synced: true,
        });
      } else {
        const localId = /^XO-[A-Z0-9]{4}$/.test(currentPlayerId)
          ? currentPlayerId
          : generatePlayerId();
        onComplete({
          playerId: localId,
          username: cleanName,
          synced: false,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to register username right now.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="username-setup-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-5">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <h2 id="username-setup-title" className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Create Your Player Profile
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              Choose a unique username for this install. We&apos;ll lock it to a personal <span className="font-mono-tabular font-semibold">XO-XXXX</span> Player ID so you can play online, track streaks, and climb rankings.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Username (Required)
            </span>
            <input
              type="text"
              autoFocus
              maxLength={16}
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. AceStrategist"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
              2–16 characters. Letters, numbers, spaces, hyphens, or underscores.
            </span>
          </label>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 p-3 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>Assigned Player ID</span>
            </div>
            <span className="font-mono-tabular font-bold tracking-wider text-slate-900 dark:text-white">
              {currentPlayerId || 'Generated on save'}
            </span>
          </div>

          {!isOnline && (
            <p className="text-xs text-amber-700 dark:text-amber-300 leading-relaxed">
              You&apos;re offline — your username and ID will save locally now and sync to the global leaderboard once connected.
            </p>
          )}

          {error && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400 leading-relaxed">
              {error}
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <button
              type="submit"
              disabled={submitting || !username.trim()}
              className="flex-1 min-h-[46px] px-5 py-2.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-sm font-bold flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Claiming ID...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Claim ID &amp; Continue</span>
                </>
              )}
            </button>

            {!requireCompletion && onDismissOffline && (
              <button
                type="button"
                onClick={onDismissOffline}
                className="min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Later (Offline Only)
              </button>
            )}
          </div>
        </form>

        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/80 dark:border-slate-800">
          <Globe className="w-3.5 h-3.5 shrink-0" />
          <span>Required for Online Player ID challenges and live rankings.</span>
        </div>
      </div>
    </div>
  );
};
