import React, {useEffect, useState} from 'react';
import {Award, Flame, Globe, Trophy, X} from 'lucide-react';
import type {PlayerProfileRecord} from '../types/game';
import {getRankTier, subscribeLeaderboard} from '../utils/playerDatabase';

interface LeaderboardModalProps {
  open: boolean;
  currentPlayerId: string;
  currentUsername: string;
  isOnline: boolean;
  localWins: number;
  localStreak: number;
  localBestStreak: number;
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  open,
  currentPlayerId,
  currentUsername,
  isOnline,
  localWins,
  localStreak,
  localBestStreak,
  onClose,
}) => {
  const [players, setPlayers] = useState<PlayerProfileRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !isOnline) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    const unsubscribe = subscribeLeaderboard(
      (list) => {
        setPlayers(list);
        setLoading(false);
      },
      () => {
        setErrorMsg('Unable to load live rankings right now.');
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [open, isOnline]);

  if (!open) return null;

  const myIndex = players.findIndex((p) => p.playerId === currentPlayerId);
  const myRecord = myIndex >= 0 ? players[myIndex] : null;
  const myRank = myIndex >= 0 ? myIndex + 1 : null;
  const displayScore = myRecord?.rankScore ?? 1000;
  const tier = getRankTier(displayScore);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leaderboard-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-xl max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Trophy className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 id="leaderboard-modal-title" className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Global Rankings &amp; Streaks
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Live rating across Online ID &amp; Solo AI matches
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close leaderboard"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Your Standing Card */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                    {myRecord?.username || currentUsername}
                  </span>
                  <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                    {currentPlayerId}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-1 text-xs">
                  <span className={`font-semibold flex items-center gap-1 ${tier.colorClass}`}>
                    <Award className="w-3.5 h-3.5" />
                    {tier.name}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-600 dark:text-slate-300">
                    {myRank ? `Rank #${myRank}` : 'Unranked yet'}
                  </span>
                </div>
              </div>

              <div className="text-right shrink-0">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                  Rating
                </span>
                <span className="font-mono-tabular text-xl font-extrabold text-slate-900 dark:text-white">
                  {displayScore}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-700/80 text-center">
              <div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Wins</span>
                <span className="font-mono-tabular text-sm font-bold text-slate-900 dark:text-white">
                  {myRecord?.wins ?? localWins}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Current Streak</span>
                <span className="font-mono-tabular text-sm font-bold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5" />
                  {myRecord?.currentStreak ?? localStreak}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Best Streak</span>
                <span className="font-mono-tabular text-sm font-bold text-slate-900 dark:text-white">
                  {myRecord?.bestStreak ?? localBestStreak}
                </span>
              </div>
            </div>
          </div>

          {!isOnline ? (
            <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2.5">
              <Globe className="w-4 h-4 shrink-0" />
              <span>Reconnect to the internet to view live global rankings.</span>
            </div>
          ) : loading ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              Loading live rankings...
            </div>
          ) : errorMsg ? (
            <div className="py-6 text-center text-xs text-rose-600 dark:text-rose-400">
              {errorMsg}
            </div>
          ) : players.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No ranked matches recorded yet. Finish a Solo AI or Online match to claim #1.
            </div>
          ) : (
            <div className="space-y-1.5">
              {players.map((player, index) => {
                const isMe = player.playerId === currentPlayerId;
                const rowTier = getRankTier(player.rankScore);
                const winPct =
                  player.matchesPlayed > 0
                    ? Math.round((player.wins / player.matchesPlayed) * 100)
                    : 0;

                return (
                  <div
                    key={player.playerId}
                    className={`flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 border transition ${
                      isMe
                        ? 'bg-sky-50/80 dark:bg-sky-950/35 border-sky-300 dark:border-sky-700'
                        : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 text-center font-mono-tabular text-xs font-bold shrink-0 ${
                          index === 0
                            ? 'text-amber-600 dark:text-amber-400'
                            : index === 1
                              ? 'text-slate-600 dark:text-slate-300'
                              : index === 2
                                ? 'text-orange-600 dark:text-orange-400'
                                : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        #{index + 1}
                      </span>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {player.username}
                          </span>
                          <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                            {player.playerId}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className={rowTier.colorClass}>{rowTier.name}</span>
                          <span>·</span>
                          <span>{player.wins}W ({winPct}%)</span>
                          {player.bestStreak > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-amber-600 dark:text-amber-400 font-medium">
                                {player.currentStreak > 0
                                  ? `${player.currentStreak} streak (best ${player.bestStreak})`
                                  : `Best ${player.bestStreak}`}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <span className="font-mono-tabular text-sm font-bold text-slate-900 dark:text-white shrink-0">
                      {player.rankScore}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
