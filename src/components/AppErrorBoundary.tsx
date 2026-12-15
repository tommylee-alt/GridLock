import React from 'react';
import {RefreshCw} from 'lucide-react';

interface State {
  hasError: boolean;
}

export class AppErrorBoundary extends React.Component<{children: React.ReactNode}, State> {
  state: State = {hasError: false};

  static getDerivedStateFromError(): State {
    return {hasError: true};
  }

  handleRecover = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg?.waiting) {
          reg.waiting.postMessage({type: 'SKIP_WAITING'});
        } else if (reg) {
          await reg.update();
        }
      }
    } catch {
      // Proceed to clean reload
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F4F5F7] dark:bg-[#090E1A] p-6">
        <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4 shadow-sm">
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Refresh Needed
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            A new update was loaded while the app was open. Reload to switch cleanly to the latest version—your saved scores and settings are safe.
          </p>
          <button
            type="button"
            onClick={this.handleRecover}
            className="w-full min-h-[44px] rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-90 transition cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Reload Latest Version</span>
          </button>
        </div>
      </div>
    );
  }
}
