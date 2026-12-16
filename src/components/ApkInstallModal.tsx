import React, {useEffect, useState} from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  APK_FILENAME,
  checkLocalServerApk,
  isRunningNativeAndroidApk,
  resolveConfiguredApkUrl,
  sanitizeApkUrl,
} from '../utils/apkDownload';
import {APP_VERSION} from '../utils/version';

interface ApkInstallModalProps {
  open: boolean;
  remoteApkUrl?: string;
  isVerifiedAdmin?: boolean;
  onSaveAdminApkUrl?: (url: string) => Promise<void>;
  onDeferLater: () => void;
  onClose: () => void;
}

export const ApkInstallModal: React.FC<ApkInstallModalProps> = ({
  open,
  remoteApkUrl,
  isVerifiedAdmin = false,
  onSaveAdminApkUrl,
  onDeferLater,
  onClose,
}) => {
  const [localServerUrl, setLocalServerUrl] = useState<string | null>(null);
  const [checkingLocal, setCheckingLocal] = useState(false);
  const [adminUrlDraft, setAdminUrlDraft] = useState(remoteApkUrl || '');
  const [savingAdminUrl, setSavingAdminUrl] = useState(false);
  const [adminUrlStatus, setAdminUrlStatus] = useState<string | null>(null);

  const isNativeApk = isRunningNativeAndroidApk();

  useEffect(() => {
    setAdminUrlDraft(remoteApkUrl || '');
    setAdminUrlStatus(null);
  }, [remoteApkUrl, open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setCheckingLocal(true);
    void checkLocalServerApk()
      .then((url) => {
        if (!cancelled) setLocalServerUrl(url);
      })
      .finally(() => {
        if (!cancelled) setCheckingLocal(false);
      });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const configuredUrl = resolveConfiguredApkUrl(remoteApkUrl);
  const downloadUrl = configuredUrl || localServerUrl || '';
  const isDirectRelativeApk = downloadUrl.startsWith('/') || downloadUrl.toLowerCase().endsWith('.apk');

  const handleSaveAdminLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveAdminApkUrl) return;
    const clean = adminUrlDraft.trim() ? sanitizeApkUrl(adminUrlDraft) : '';
    if (adminUrlDraft.trim() && !clean) {
      setAdminUrlStatus('Enter a valid https:// or /... APK download link.');
      return;
    }
    setSavingAdminUrl(true);
    setAdminUrlStatus(null);
    try {
      await onSaveAdminApkUrl(clean);
      setAdminUrlStatus(clean ? 'Live APK download URL published to all users.' : 'APK download URL cleared.');
    } catch (err) {
      setAdminUrlStatus(err instanceof Error ? err.message : 'Unable to save APK link.');
    } finally {
      setSavingAdminUrl(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="apk-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Smartphone className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 id="apk-modal-title" className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Android APK &amp; Self-Paced Update
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Build v{APP_VERSION} · Full offline play &amp; device-native Bluetooth
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Android APK download"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {isNativeApk && (
            <div className="rounded-xl border border-emerald-300/70 dark:border-emerald-800 bg-emerald-50/75 dark:bg-emerald-950/30 p-3.5 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>You are currently running the installed Android APK (v{APP_VERSION}). You can download the latest `.apk` anytime below.</span>
            </div>
          )}

          {checkingLocal ? (
            <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Checking APK availability...</span>
            </div>
          ) : downloadUrl ? (
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Direct Android Package
                </span>
                <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                  {APK_FILENAME}
                </span>
              </div>

              <a
                href={downloadUrl}
                download={isDirectRelativeApk ? APK_FILENAME : undefined}
                target={isDirectRelativeApk ? undefined : '_blank'}
                rel={isDirectRelativeApk ? undefined : 'noopener noreferrer'}
                className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-sm font-bold flex items-center justify-center gap-2 hover:opacity-90 transition"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Download Gridlock-XO.apk</span>
                {!isDirectRelativeApk && <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-75" />}
              </a>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Download finishes in the background so you can install now or tap <strong>Later</strong> and install from your Android Downloads folder whenever ready.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <p className="font-semibold text-slate-900 dark:text-white">
                How to grab your `.apk` build
              </p>
              <p>
                This repo&apos;s GitHub Action compiles <code className="font-mono-tabular">Gridlock-XO.apk</code> automatically under <strong>Releases → Gridlock XO Android APK</strong>. Once published, set <code className="font-mono-tabular">VITE_APK_DOWNLOAD_URL</code> or add the APK URL in Admin Config to enable one-tap download here.
              </p>
            </div>
          )}

          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Self-Paced Android Install Steps
            </h3>
            <ol className="space-y-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              <li>1. Tap <strong>Download Gridlock-XO.apk</strong> to save the package to your phone.</li>
              <li>2. Whenever you&apos;re ready, open the `.apk` file from your browser notification or <strong>Files → Downloads</strong>.</li>
              <li>3. If Android asks, allow <strong>Install unknown apps</strong> for your browser or file manager, then tap <strong>Install</strong> or <strong>Update</strong>.</li>
              <li>4. Existing local scores, themes, and your <span className="font-mono-tabular">XO-XXXX</span> Player ID remain intact when updating.</li>
            </ol>
          </div>

          {isVerifiedAdmin && onSaveAdminApkUrl && (
            <form
              onSubmit={handleSaveAdminLink}
              className="rounded-xl border border-amber-300/80 dark:border-amber-800/80 bg-amber-50/60 dark:bg-amber-950/25 p-3.5 space-y-2.5"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Admin: Publish Live APK Download Link</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={adminUrlDraft}
                  onChange={(e) => setAdminUrlDraft(e.target.value)}
                  placeholder="https://github.com/.../releases/latest/download/Gridlock-XO.apk"
                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <button
                  type="submit"
                  disabled={savingAdminUrl}
                  className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {savingAdminUrl ? 'Saving...' : 'Save'}
                </button>
              </div>
              {adminUrlStatus && (
                <p className="text-[11px] text-slate-700 dark:text-slate-300">{adminUrlStatus}</p>
              )}
            </form>
          )}

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onDeferLater();
                onClose();
              }}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Install Later (Keep Playing)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
