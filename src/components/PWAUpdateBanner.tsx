import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Megaphone,
  RefreshCw,
  Wifi,
  X,
} from 'lucide-react';
import type {ReconnectCheckState} from '../hooks/usePWAUpdate';
import type {RemoteAnnouncementConfig} from '../types/game';

interface PWAUpdateBannerProps {
  needRefresh: boolean;
  offlineReady: boolean;
  reconnectState: ReconnectCheckState;
  announcement?: RemoteAnnouncementConfig;
  announcementVisible?: boolean;
  onApplyUpdate: () => Promise<void>;
  onDismissUpdate: () => void;
  onDismissOfflineReady: () => void;
  onDismissReconnectState: () => void;
  onDismissAnnouncement?: () => void;
  onCheckForUpdates?: () => Promise<boolean>;
  onOpenFeedback?: () => void;
  onOpenApkDownload?: () => void;
}

export const PWAUpdateBanner: React.FC<PWAUpdateBannerProps> = ({
  needRefresh,
  offlineReady,
  reconnectState,
  announcement,
  announcementVisible = false,
  onApplyUpdate,
  onDismissUpdate,
  onDismissOfflineReady,
  onDismissReconnectState,
  onDismissAnnouncement,
  onCheckForUpdates,
  onOpenFeedback,
  onOpenApkDownload,
}) => {
  const showAnnouncement = Boolean(
    announcementVisible && announcement && announcement.active && (announcement.message || announcement.title)
  );

  if (!needRefresh && !offlineReady && reconnectState === 'idle' && !showAnnouncement) {
    return null;
  }

  const renderStatusBanner = () => {
    if (needRefresh) {
      return (
        <div
          role="status"
          className="bg-sky-600 text-white border-b border-sky-700 px-4 py-2.5"
        >
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 text-xs sm:text-sm font-medium">
              <RefreshCw className="w-4 h-4 shrink-0" />
              <span className="truncate">
                App update ready · Install now or tap Later (reminded next open)
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onApplyUpdate}
                className="min-h-[36px] px-3 py-1 rounded-lg bg-white text-sky-700 text-xs font-bold hover:bg-sky-50 transition whitespace-nowrap cursor-pointer"
              >
                Update Now
              </button>
              {onOpenApkDownload && (
                <button
                  type="button"
                  onClick={onOpenApkDownload}
                  className="hidden sm:inline-flex min-h-[36px] px-2.5 py-1 rounded-lg bg-sky-700/60 text-white text-xs font-semibold hover:bg-sky-700 transition whitespace-nowrap cursor-pointer"
                >
                  Get APK
                </button>
              )}
              <button
                type="button"
                onClick={onDismissUpdate}
                className="min-h-[36px] px-2.5 py-1 rounded-lg bg-sky-700/70 text-white text-xs font-semibold hover:bg-sky-700 transition whitespace-nowrap cursor-pointer"
              >
                Later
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
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 text-xs font-medium">
              <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />
              <span className="truncate">Back online · Checking for live &amp; app updates...</span>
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
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 text-xs font-medium">
              <Wifi className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Back online · Live config &amp; offline cache are up to date</span>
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

    if (offlineReady) {
      return (
        <div
          role="status"
          className="bg-emerald-600 text-white border-b border-emerald-700 px-4 py-2"
        >
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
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
    }

    return null;
  };

  const renderAnnouncementBanner = () => {
    if (!showAnnouncement || !announcement) return null;

    const toneClasses =
      announcement.tone === 'warning'
        ? 'bg-amber-500 text-slate-950 border-b border-amber-600'
        : announcement.tone === 'update'
          ? 'bg-indigo-600 text-white border-b border-indigo-700'
          : 'bg-slate-900 text-white border-b border-slate-800';

    const secondaryBtnClasses =
      announcement.tone === 'warning'
        ? 'bg-amber-600/30 text-slate-950 hover:bg-amber-600/45'
        : 'bg-white/15 text-white hover:bg-white/25';

    const primaryBtnClasses =
      announcement.tone === 'warning'
        ? 'bg-slate-950 text-white hover:bg-slate-800'
        : 'bg-white text-slate-900 hover:bg-slate-100';

    const ctaUrl = announcement.ctaUrl.trim();
    const isActionUpdate = ctaUrl === 'update';
    const isActionFeedback = ctaUrl === '#feedback';
    const isSafeHttpUrl = /^https?:\/\//i.test(ctaUrl);

    return (
      <div role="region" aria-label="Announcement" className={`px-4 py-2.5 ${toneClasses}`}>
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1 text-xs sm:text-sm">
            {announcement.tone === 'warning' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : announcement.tone === 'update' ? (
              <RefreshCw className="w-4 h-4 shrink-0" />
            ) : (
              <Megaphone className="w-4 h-4 shrink-0" />
            )}
            <div className="min-w-0 leading-snug">
              {announcement.title && (
                <span className="font-bold mr-1.5">{announcement.title}</span>
              )}
              {announcement.versionNotice && (
                <span className="font-mono-tabular text-[11px] font-bold opacity-85 mr-1.5">
                  [{announcement.versionNotice}]
                </span>
              )}
              <span className="font-medium opacity-95">{announcement.message}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {announcement.ctaLabel && (isActionUpdate || isActionFeedback || isSafeHttpUrl) && (
              isSafeHttpUrl ? (
                <a
                  href={ctaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition whitespace-nowrap ${primaryBtnClasses}`}
                >
                  <span>{announcement.ctaLabel}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (isActionUpdate) {
                      if (needRefresh) {
                        void onApplyUpdate();
                      } else if (onCheckForUpdates) {
                        void onCheckForUpdates();
                      }
                    } else if (isActionFeedback) {
                      onOpenFeedback?.();
                    }
                  }}
                  className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${primaryBtnClasses}`}
                >
                  {announcement.ctaLabel}
                </button>
              )
            )}

            {onOpenApkDownload && announcement.tone === 'update' && (
              <button
                type="button"
                onClick={onOpenApkDownload}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition whitespace-nowrap cursor-pointer ${secondaryBtnClasses}`}
              >
                Android APK
              </button>
            )}

            {announcement.dismissible && onDismissAnnouncement && (
              <button
                type="button"
                onClick={onDismissAnnouncement}
                aria-label={announcement.remindOnReopen ? 'Remind later' : 'Dismiss notice'}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition whitespace-nowrap cursor-pointer ${secondaryBtnClasses}`}
              >
                {announcement.remindOnReopen ? 'Later' : 'Dismiss'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {renderStatusBanner()}
      {renderAnnouncementBanner()}
    </>
  );
};

