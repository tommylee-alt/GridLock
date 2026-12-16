import React, {useState} from 'react';
import {Check, ClipboardPaste, Copy, Link2, QrCode, Share2, Unlink} from 'lucide-react';
import type {ConnectionStatus} from '../types/game';
import {extractInviteCode} from '../utils/webrtcTransport';
import {QrCodeBox} from './QrCodeBox';

interface P2PPanelProps {
  connection: ConnectionStatus;
  offerCode: string;
  answerCode: string;
  onStartHost: () => Promise<void>;
  onCompleteHost: (remoteAnswerCode: string) => Promise<void>;
  onJoinHost: (remoteOfferCode: string) => Promise<void>;
  onDisconnect: () => void;
}

export const P2PPanel: React.FC<P2PPanelProps> = ({
  connection,
  offerCode,
  answerCode,
  onStartHost,
  onCompleteHost,
  onJoinHost,
  onDisconnect,
}) => {
  const [role, setRole] = useState<'host' | 'join'>('host');
  const [inputCode, setInputCode] = useState('');
  const [copied, setCopied] = useState<'offer' | 'answer' | null>(null);
  const [showQr, setShowQr] = useState(true);
  const [busy, setBusy] = useState(false);

  const effectiveRole: 'host' | 'join' = answerCode ? 'join' : role;

  const buildJoinUrl = (code: string) => {
    if (typeof window === 'undefined') return code;
    return `${window.location.origin}/?join=${encodeURIComponent(code)}`;
  };

  const handleCopy = async (kind: 'offer' | 'answer', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleShare = async (value: string, label: string, asLink: boolean) => {
    const payload = asLink ? buildJoinUrl(value) : value;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Gridlock XO ${label}`,
          text: asLink ? 'Tap to join my Gridlock XO game:' : value,
          url: asLink ? payload : undefined,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopy(effectiveRole === 'host' ? 'offer' : 'answer', payload);
  };

  const handlePasteAndAction = async (mode: 'join' | 'complete') => {
    try {
      const clip = await navigator.clipboard.readText();
      const cleaned = extractInviteCode(clip);
      if (!cleaned) return;
      setInputCode(cleaned);
      setBusy(true);
      try {
        if (mode === 'join') {
          await onJoinHost(cleaned);
        } else {
          await onCompleteHost(cleaned);
        }
      } finally {
        setBusy(false);
      }
    } catch {
      // Clipboard read permission denied; user can paste manually
    }
  };

  if (connection.state === 'connected') {
    return (
      <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Direct Link Active
              </p>
              <p className="text-xs text-emerald-700 dark:text-emerald-300">
                Playing as {connection.localSymbol} · Synced peer-to-peer
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDisconnect}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Unlink className="w-3.5 h-3.5" />
            <span>Leave</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Two-Device Direct Link
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
            Share a QR code, 1-tap join link, or short code between desktop and mobile over Wi-Fi, hotspot, or tethering.
          </p>
        </div>
        {(offerCode || answerCode) && (
          <button
            type="button"
            onClick={() => setShowQr((v) => !v)}
            aria-label={showQr ? 'Hide QR code' : 'Show QR code'}
            className="min-w-[36px] min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <QrCode className="w-4 h-4" />
            <span>{showQr ? 'Hide QR' : 'QR'}</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
        <button
          type="button"
          onClick={() => {
            setRole('host');
            setInputCode('');
          }}
          className={`min-h-[38px] rounded-lg text-xs font-semibold transition cursor-pointer ${
            effectiveRole === 'host'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          1. Host Game (X)
        </button>
        <button
          type="button"
          onClick={() => {
            setRole('join');
            setInputCode('');
          }}
          className={`min-h-[38px] rounded-lg text-xs font-semibold transition cursor-pointer ${
            effectiveRole === 'join'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          2. Join Friend (O)
        </button>
      </div>

      {effectiveRole === 'host' ? (
        <div className="space-y-3">
          {!offerCode ? (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onStartHost();
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full min-h-[44px] rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 transition cursor-pointer"
            >
              <Link2 className="w-4 h-4" />
              <span>{busy ? 'Creating Invite...' : 'Create Short Invite'}</span>
            </button>
          ) : (
            <div className="space-y-3">
              {showQr && <QrCodeBox value={buildJoinUrl(offerCode)} label="Scan QR or share link above" />}

              <div className="rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Step 1 · Share Invite ({offerCode.length} chars)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopy('offer', offerCode)}
                      className="min-h-[32px] px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                    >
                      {copied === 'offer' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied === 'offer' ? 'Copied' : 'Code'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShare(offerCode, 'Invite Link', true)}
                      className="min-h-[32px] px-2.5 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Link</span>
                    </button>
                  </div>
                </div>
                <p className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300 break-all select-all">
                  {offerCode}
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Step 2 · Friend&apos;s Reply Code
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handlePasteAndAction('complete')}
                    className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    <span>Paste &amp; Connect</span>
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={inputCode}
                    onChange={(e) => setInputCode(e.target.value)}
                    aria-label="Friend's Reply Code"
                    placeholder="Paste GA-... reply code"
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-tabular text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  <button
                    type="button"
                    disabled={!inputCode.trim() || busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await onCompleteHost(inputCode.trim());
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    Connect
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {!answerCode ? (
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => handlePasteAndAction('join')}
                className="w-full min-h-[44px] rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 transition cursor-pointer"
              >
                <ClipboardPaste className="w-4 h-4" />
                <span>{busy ? 'Joining...' : 'Paste Invite & Join'}</span>
              </button>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={inputCode}
                  onChange={(e) => setInputCode(e.target.value)}
                  aria-label="Invite code or link"
                  placeholder="Or paste GX-... code / link"
                  className="flex-1 min-h-[44px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono-tabular text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <button
                  type="button"
                  disabled={!inputCode.trim() || busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onJoinHost(inputCode.trim());
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-semibold disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  Join
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {showQr && <QrCodeBox value={answerCode} label="Reply QR code for host" />}

              <div className="rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Send Reply Code ({answerCode.length} chars)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopy('answer', answerCode)}
                      className="min-h-[32px] px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                    >
                      {copied === 'answer' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied === 'answer' ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShare(answerCode, 'Reply Code', false)}
                      className="min-h-[32px] px-2.5 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share</span>
                    </button>
                  </div>
                </div>
                <p className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300 break-all select-all">
                  {answerCode}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {connection.state === 'error' && connection.errorMessage && (
        <p className="text-xs text-rose-600 dark:text-rose-400 leading-relaxed">
          {connection.errorMessage}
        </p>
      )}
    </div>
  );
};
