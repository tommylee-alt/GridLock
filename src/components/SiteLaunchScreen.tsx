import React from 'react';
import {
  ArrowRight,
  Bluetooth,
  Download,
  Globe,
  MessageSquare,
  Settings,
  Smartphone,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import {APP_VERSION} from '../utils/version';
import {FeedbackForm} from './FeedbackModal';
import {PWAInstallButton} from './PWAInstallButton';

interface SiteLaunchScreenProps {
  hasPendingInvite: boolean;
  incomingChallengeCount?: number;
  updateAvailable: boolean;
  feedbackEnabled?: boolean;
  playerId: string;
  username: string;
  onOpenApp: () => void;
  onOpenSettings: () => void;
  onOpenApkDownload: () => void;
}

export const SiteLaunchScreen: React.FC<SiteLaunchScreenProps> = ({
  hasPendingInvite,
  incomingChallengeCount = 0,
  updateAvailable,
  feedbackEnabled = true,
  playerId,
  username,
  onOpenApp,
  onOpenSettings,
  onOpenApkDownload,
}) => {
  return (
    <div className="min-h-dvh flex flex-col bg-[#F4F5F7] dark:bg-[#090E1A] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Bar Contract: Brand wordmark + 4 clean links + 1 primary action */}
      <header className="sticky top-0 z-30 h-14 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 lg:gap-8">
          <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            Gridlock XO
          </span>

          <nav
            aria-label="Site sections"
            className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-600 dark:text-slate-300"
          >
            <a
              href="#modes"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Game Modes
            </a>
            <a
              href="#rules"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Classic &amp; Bolt
            </a>
            <a
              href="#multiplayer"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Rankings &amp; IDs
            </a>
            {feedbackEnabled && (
              <a
                href="#feedback"
                className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Feedback
              </a>
            )}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label={updateAvailable ? 'Open settings (update available)' : 'Open settings'}
              className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 transition cursor-pointer ${
                updateAvailable ? 'ring-2 ring-sky-500/70 bg-sky-500/10 text-sky-700 dark:text-sky-300' : ''
              }`}
            >
              <Settings className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onOpenApp}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5 hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open App</span>
              {incomingChallengeCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-md bg-sky-500 text-white text-[10px] font-bold font-mono-tabular">
                  {incomingChallengeCount}
                </span>
              )}
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 lg:py-16 space-y-16">
        {/* Hero Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Desktop &amp; Android · Works Offline · Classic 3×3 &amp; Bolt 3-Piece · v{APP_VERSION}
            </p>

            <h1 className="font-display text-[clamp(2.15rem,4.2vw,3.5rem)] text-balance font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.08]">
              Tic-Tac-Toe built for offline play, device Bluetooth, and ranked Player ID matches.
            </h1>

            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              {hasPendingInvite
                ? 'You received a match invite link. Tap Open App below to launch Gridlock XO and connect straight into the game.'
                : 'Play four tiers of customizable AI, lock your unique Player ID on first install, climb live rankings and win streaks, or pair nearby Android devices over device Bluetooth.'}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onOpenApp}
                className="min-h-[48px] px-7 py-3 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-sm font-bold flex items-center gap-2 shadow-sm hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 transition whitespace-nowrap cursor-pointer"
              >
                <span>Open App</span>
                {incomingChallengeCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-md bg-sky-500 text-white text-xs font-bold font-mono-tabular">
                    {incomingChallengeCount}
                  </span>
                )}
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              <button
                type="button"
                onClick={onOpenApkDownload}
                className="min-h-[48px] px-5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm font-semibold flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 transition whitespace-nowrap cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0 text-sky-600 dark:text-sky-400" />
                <span>Download APK</span>
              </button>

              <PWAInstallButton alwaysShow label="Install" />
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
              <span>
                Your ID: <strong className="font-mono-tabular text-slate-900 dark:text-white">{playerId}</strong>
              </span>
              <span>Install the Android APK at your own pace — browser play always stays ready.</span>
            </div>

            {updateAvailable && (
              <p className="text-xs text-sky-700 dark:text-sky-300 font-medium">
                An app update is downloaded and ready. Open Settings or open the app to install it whenever you like.
              </p>
            )}
          </div>

          {/* Right Visual: Clean inline SVG 3x3 Board Preview */}
          <div className="lg:col-span-5 flex items-center justify-center">
            <div className="w-full max-w-[360px] lg:h-full lg:max-w-none flex items-center justify-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xs">
              <svg
                viewBox="0 0 300 300"
                className="w-full max-w-[280px] aspect-square"
                role="img"
                aria-label="Preview of Gridlock XO 3x3 Tic-Tac-Toe board"
              >
                <line x1="100" y1="16" x2="100" y2="284" stroke="currentColor" strokeWidth="3" className="text-slate-200 dark:text-slate-700" strokeLinecap="round" />
                <line x1="200" y1="16" x2="200" y2="284" stroke="currentColor" strokeWidth="3" className="text-slate-200 dark:text-slate-700" strokeLinecap="round" />
                <line x1="16" y1="100" x2="284" y2="100" stroke="currentColor" strokeWidth="3" className="text-slate-200 dark:text-slate-700" strokeLinecap="round" />
                <line x1="16" y1="200" x2="284" y2="200" stroke="currentColor" strokeWidth="3" className="text-slate-200 dark:text-slate-700" strokeLinecap="round" />

                {[
                  {cx: 50, cy: 50},
                  {cx: 150, cy: 150},
                  {cx: 250, cy: 250},
                ].map((pt, idx) => (
                  <g key={idx} stroke="#0284C7" strokeWidth="10" strokeLinecap="round">
                    <line x1={pt.cx - 22} y1={pt.cy - 22} x2={pt.cx + 22} y2={pt.cy + 22} />
                    <line x1={pt.cx + 22} y1={pt.cy - 22} x2={pt.cx - 22} y2={pt.cy + 22} />
                  </g>
                ))}

                {[
                  {cx: 250, cy: 50},
                  {cx: 50, cy: 250},
                ].map((pt, idx) => (
                  <circle
                    key={idx}
                    cx={pt.cx}
                    cy={pt.cy}
                    r="23"
                    fill="none"
                    stroke="#F43F5E"
                    strokeWidth="10"
                  />
                ))}

                <line x1="24" y1="24" x2="276" y2="276" stroke="#0284C7" strokeWidth="8" strokeLinecap="round" opacity="0.85" />
              </svg>
            </div>
          </div>
        </section>

        {/* Capabilities Grid */}
        <section
          id="modes"
          className="border-t border-slate-200/80 dark:border-slate-800 pt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6"
        >
          <div id="rules" className="space-y-2">
            <div className="flex items-center gap-2 text-slate-900 dark:text-white font-display font-bold text-base">
              <Zap className="w-4 h-4 text-amber-500 shrink-0" />
              <span>01. Classic &amp; Bolt 3-Piece</span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Play traditional 3×3 or switch to Bolt 3-Piece where your oldest mark clears on move four—zero draws.
            </p>
          </div>

          <div id="multiplayer" className="space-y-2">
            <div className="flex items-center gap-2 text-slate-900 dark:text-white font-display font-bold text-base">
              <Globe className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
              <span>02. Unique IDs &amp; Live Ranks</span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Claim your username on first install to lock your <span className="font-mono-tabular">XO-XXXX</span> ID, challenge friends live, and build win streaks.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-slate-900 dark:text-white font-display font-bold text-base">
              <Bluetooth className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>03. Device Bluetooth &amp; Direct Link</span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Pair nearby phones directly via Android device Bluetooth in the APK, or connect any browser via QR, Direct Link, or Online ID.
            </p>
          </div>

          <div id="offline" className="space-y-2">
            <div className="flex items-center gap-2 text-slate-900 dark:text-white font-display font-bold text-base">
              <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>04. Six Themes &amp; Pro AI</span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Customize six curated board themes, pick AI strategy styles and pacing, and install for offline play anywhere.
            </p>
          </div>
        </section>

        {/* Online Site Feedback Section */}
        {feedbackEnabled && (
          <section
            id="feedback"
            className="border-t border-slate-200/80 dark:border-slate-800 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
          >
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-600 dark:text-sky-400">
                <MessageSquare className="w-4 h-4" />
                <span>Player Feedback</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Share feedback straight from the site.
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Report bugs, suggest AI tweaks or board themes, or rate Bluetooth and online play. Submissions are saved directly with your Player ID.
              </p>
              <div className="pt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Open the app to view live rankings, streaks, and your match history.</span>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs">
              <FeedbackForm
                playerId={playerId}
                username={username}
                source="site"
                allowUsernameEdit
              />
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-slate-200/80 dark:border-slate-800 py-5 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>Gridlock XO · Solo AI, Local Pass &amp; Play, Online ID, Bluetooth &amp; Direct Link</span>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onOpenApkDownload}
              className="hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
            >
              Android APK
            </button>
            {feedbackEnabled && (
              <a href="#feedback" className="hover:text-slate-900 dark:hover:text-white transition">
                Send Feedback
              </a>
            )}
            <button
              type="button"
              onClick={onOpenApp}
              className="font-semibold text-slate-900 dark:text-white hover:underline cursor-pointer"
            >
              Open App
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
