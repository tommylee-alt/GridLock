import React, {useEffect, useState} from 'react';
import {CheckCircle2, Download, Monitor, Smartphone, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  alwaysShow?: boolean;
  label?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  alwaysShow = false,
  label = 'Install',
}) => {
  const {isInstallable, isInstalled, isIOS, isAndroid, isDesktop, isMacSafari, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowGuide(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuide]);

  if (isInstalled && !alwaysShow) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  if (!alwaysShow && !isInstallable && !isIOS && !isAndroid && !isDesktop) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm font-semibold tracking-tight hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 transition whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{isInstalled && alwaysShow ? 'Installed App' : label}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-900 dark:text-white shrink-0">
                  {isInstalled ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  ) : isDesktop ? (
                    <Monitor className="w-5 h-5" />
                  ) : (
                    <Smartphone className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 id="install-guide-title" className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {isInstalled
                      ? 'App Already Installed'
                      : isIOS
                        ? 'Install on iPhone or iPad'
                        : isAndroid
                          ? 'Install on Android'
                          : 'Install on Desktop'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isInstalled
                      ? 'Launch from your device home screen or app dock'
                      : 'Works offline in its own app window'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isInstalled ? (
              <div className="mt-5 space-y-2.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                <p>
                  Gridlock XO is already installed as an app on this browser/device. Look for the <strong>Gridlock XO</strong> icon on your Home Screen, Dock, or Apps menu, or use <strong>Open App</strong> on this page anytime.
                </p>
              </div>
            ) : isIOS ? (
              <ol className="mt-5 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <li>1. Tap the <strong>Share</strong> icon in the Safari toolbar.</li>
                <li>2. Scroll down and select <strong>Add to Home Screen</strong>.</li>
                <li>3. Tap <strong>Add</strong> to launch Gridlock XO as an offline app.</li>
              </ol>
            ) : isAndroid ? (
              <ol className="mt-5 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <li>1. Open this page directly in <strong>Google Chrome</strong> on Android (not an in-app browser).</li>
                <li>2. Tap the <strong>three-dot menu</strong> in the top-right corner.</li>
                <li>3. Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
              </ol>
            ) : isMacSafari ? (
              <ol className="mt-5 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <li>1. In macOS <strong>Safari</strong>, open the <strong>File</strong> menu in the top menu bar.</li>
                <li>2. Click <strong>Add to Dock...</strong></li>
                <li>3. Confirm <strong>Add</strong> to open Gridlock XO like a native Mac app.</li>
              </ol>
            ) : (
              <ol className="mt-5 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <li>1. Open this page in <strong>Google Chrome</strong> or <strong>Microsoft Edge</strong> on Windows, macOS, or Linux.</li>
                <li>2. Click the <strong>Install icon</strong> on the right side of the address bar.</li>
                <li>3. Or open the browser menu and select <strong>Install Gridlock XO</strong>.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full min-h-[44px] rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-sm font-semibold hover:opacity-90 transition cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
