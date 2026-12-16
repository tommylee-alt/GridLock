import React, {useEffect, useState} from 'react';
import {BellRing, Check, X} from 'lucide-react';
import type {IncomingOnlineChallenge} from '../types/game';

interface MatchRequestBannerProps {
  challenge: IncomingOnlineChallenge | null;
  onAccept: (fromId: string) => void;
  onDecline: (fromId: string) => void;
}

export const MatchRequestBanner: React.FC<MatchRequestBannerProps> = ({
  challenge,
  onAccept,
  onDecline,
}) => {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!challenge?.expiresAtMs) {
      setSecondsLeft(null);
      return;
    }
    const update = () => {
      const rem = Math.max(0, Math.ceil((challenge.expiresAtMs! - Date.now()) / 1000));
      setSecondsLeft(rem);
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [challenge]);

  if (!challenge) return null;

  const variantLabel = challenge.variant === 'bolt' ? 'Bolt 3-Piece' : 'Classic 3×3';

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="bg-slate-900 dark:bg-sky-950 text-white border-b border-sky-500/40 px-4 py-3 shadow-md"
    >
      <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-sky-500/20 text-sky-300 flex items-center justify-center shrink-0">
            <BellRing className="w-4.5 h-4.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
              Online Match Request
              {secondsLeft !== null && (
                <span className="font-mono-tabular font-normal text-sky-200/80 ml-2">
                  · {secondsLeft}s
                </span>
              )}
            </p>
            <p className="text-sm font-semibold text-white truncate">
              {challenge.fromName}{' '}
              <span className="font-mono-tabular text-xs font-normal text-slate-300">
                ({challenge.fromId})
              </span>{' '}
              challenged you to {variantLabel}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 sm:pl-4">
          <button
            type="button"
            onClick={() => onAccept(challenge.fromId)}
            className="flex-1 sm:flex-initial min-h-[40px] px-4 py-2 rounded-xl bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-sky-400 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white transition whitespace-nowrap cursor-pointer"
          >
            <Check className="w-4 h-4 shrink-0" />
            <span>Accept &amp; Play</span>
          </button>
          <button
            type="button"
            onClick={() => onDecline(challenge.fromId)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white transition whitespace-nowrap cursor-pointer"
          >
            <X className="w-4 h-4 shrink-0" />
            <span>Decline</span>
          </button>
        </div>
      </div>
    </div>
  );
};
