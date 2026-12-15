import React from 'react';
import {CheckCircle2, RefreshCw, Wifi, X} from 'lucide-react';
import type {ReconnectCheckState} from '../hooks/usePWAUpdate';

interface PWAUpdateBannerProps {
  needRefresh: boolean;
  offlineReady: boolean;
  reconnectState: ReconnectCheckState;
  onApplyUpdate: () => Promise<void>;
  onDismissUpdate: () => void;
  onDismissOfflineReady: () => void;
  onDismissReconnectState: () => void;
}

export const PWAUpdateBanner: React.FC<PWAUpdateBannerProps> = ({
  needRefresh,
  offlineReady,
  reconnectState,
  onApplyUpdate,
  onDismissUpdate,
  onDismissOfflineReady,
  onDismissReconnectState,
}) => {
  if (!needRefresh && !offlineReady && reconnectState === 'idle') return null;

  if (needRefresh) {
    return (
      <div
        role="status"
        className="bg-sky-600 text-white border-b border-sky-700 px-4 py-2.5"
      >
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 text-xs sm:text-sm font-medium">
            <RefreshCw className="w-4 h-4 shrink-0" />
            <span className="truncate">
              Update ready · Tap Update Now to save new features offline
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onApplyUpdate}
              className="min-h-[34px] px-3 py-1 rounded-lg bg-white text-sky-700 text-xs font-bold hover:bg-sky-50 transition whitespace-nowrap cursor-pointer"
            >
              Update Now
            </button>
            <button
              type="button"
              onClick={onDismissUpdate}
              aria-label="Dismiss update notice"
              className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg hover:bg-sky-700/60 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (reconnectState === 'checking') {
    return (
      <div
        role="status"
        className="bg-slate-800 text-white border-b border-slate-700 px-4 py-2"
      >
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 text-xs font-medium">
            <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />
            <span className="truncate">Back online · Checking for app updates...</span>
          </div>
          <button
            type="button"
            onClick={onDismissReconnectState}
            aria-label="Dismiss status"
            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:bg-slate-700 transition shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  if (reconnectState === 'up-to-date') {
    return (
      <div
        role="status"
        className="bg-emerald-600 text-white border-b border-emerald-700 px-4 py-2"
      >
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 text-xs font-medium">
            <Wifi className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Back online · You have the latest offline version</span>
          </div>
          <button
            type="button"
            onClick={onDismissReconnectState}
            aria-label="Dismiss status"
            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:bg-emerald-700/60 transition shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="bg-emerald-600 text-white border-b border-emerald-700 px-4 py-2"
    >
      <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="truncate">
            Gridlock XO is cached and ready for full offline play
          </span>
        </div>
        <button
          type="button"
          onClick={onDismissOfflineReady}
          aria-label="Dismiss offline ready notice"
          className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:bg-emerald-700/60 transition shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
