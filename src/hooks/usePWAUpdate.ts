import {useCallback, useEffect, useRef, useState} from 'react';
import {useRegisterSW} from 'virtual:pwa-register/react';
import {APP_VERSION} from '../utils/version';

export type ReconnectCheckState = 'idle' | 'checking' | 'up-to-date';

const PENDING_UPDATE_KEY = 'gridlock_xo_pending_update';

function readPendingFlag(): boolean {
  try {
    return localStorage.getItem(PENDING_UPDATE_KEY) === '1';
  } catch {
    return false;
  }
}

function writePendingFlag(pending: boolean) {
  try {
    if (pending) {
      localStorage.setItem(PENDING_UPDATE_KEY, '1');
    } else {
      localStorage.removeItem(PENDING_UPDATE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

async function hasNewerServerVersion(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, {cache: 'no-store'});
    if (!res.ok) return false;
    const data = (await res.json()) as {version?: unknown};
    if (typeof data.version !== 'string') return false;
    const remoteVer = data.version.trim();
    return Boolean(remoteVer && remoteVer !== APP_VERSION);
  } catch {
    return false;
  }
}

export function usePWAUpdate() {
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const wasOfflineRef = useRef<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [isChecking, setIsChecking] = useState(false);
  const [checkMessage, setCheckMessage] = useState<string | null>(null);
  const [reconnectState, setReconnectState] = useState<ReconnectCheckState>('idle');
  const [snoozedThisOpen, setSnoozedThisOpen] = useState(false);
  const [waitingFound, setWaitingFound] = useState(readPendingFlag);

  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [swNeedRefresh, setSwNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onNeedRefresh() {
      writePendingFlag(true);
      setWaitingFound(true);
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      registrationRef.current = registration;
      if (registration.waiting) {
        writePendingFlag(true);
        setWaitingFound(true);
        setSwNeedRefresh(true);
      } else {
        writePendingFlag(false);
        setWaitingFound(false);
      }
    },
  });

  const updateAvailable = swNeedRefresh || waitingFound;
  const showUpdateReminder = updateAvailable && !snoozedThisOpen;

  const resolveRegistration = useCallback(async (): Promise<ServiceWorkerRegistration | null> => {
    if (registrationRef.current) return registrationRef.current;
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        registrationRef.current = reg;
        return reg;
      }
    }
    return null;
  }, []);

  // Inspect existing waiting worker on every app open & clear pending flag once controller updates
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

    let cancelled = false;

    const inspectWaitingWorker = async () => {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (cancelled) return;
        if (!reg) {
          writePendingFlag(false);
          setWaitingFound(false);
          return;
        }
        registrationRef.current = reg;
        if (reg.waiting) {
          writePendingFlag(true);
          setWaitingFound(true);
          setSwNeedRefresh(true);
        } else {
          writePendingFlag(false);
          setWaitingFound(false);
        }
        if (navigator.onLine) {
          await reg.update().catch(() => {});
          const newerVersion = await hasNewerServerVersion();
          if (!cancelled && (reg.waiting || newerVersion)) {
            writePendingFlag(true);
            setWaitingFound(true);
            setSwNeedRefresh(true);
          }
        }
      } catch {
        // Ignore service worker inspection errors
      }
    };

    const handleControllerChange = () => {
      writePendingFlag(false);
      setWaitingFound(false);
      setSwNeedRefresh(false);
      setSnoozedThisOpen(false);
    };

    void inspectWaitingWorker();
    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
    };
  }, [setSwNeedRefresh]);

  const runUpdateCheck = useCallback(
    async (fromReconnect = false): Promise<boolean> => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (!fromReconnect) {
          setCheckMessage('You are offline. Connect to the internet to check for updates.');
        }
        return false;
      }

      if (fromReconnect) {
        setReconnectState('checking');
      } else {
        setIsChecking(true);
        setCheckMessage(null);
      }

      try {
        const reg = await resolveRegistration();
        if (!reg) {
          if (!fromReconnect) {
            setCheckMessage('App cache is initializing. Try again in a moment.');
          }
          setReconnectState('idle');
          return false;
        }

        if (reg.waiting) {
          writePendingFlag(true);
          setWaitingFound(true);
          setSwNeedRefresh(true);
          setSnoozedThisOpen(false);
          setReconnectState('idle');
          if (!fromReconnect) {
            setCheckMessage('New update ready to install.');
          }
          return true;
        }

        await reg.update();

        const incoming = reg.installing;
        if (incoming) {
          await new Promise<void>((resolve) => {
            const timeout = window.setTimeout(resolve, 4000);
            const onState = () => {
              if (incoming.state === 'installed' || incoming.state === 'redundant') {
                window.clearTimeout(timeout);
                incoming.removeEventListener('statechange', onState);
                resolve();
              }
            };
            incoming.addEventListener('statechange', onState);
          });
        }

        const newerVersion = await hasNewerServerVersion();
        if (reg.waiting || newerVersion) {
          writePendingFlag(true);
          setWaitingFound(true);
          setSwNeedRefresh(true);
          setSnoozedThisOpen(false);
          setReconnectState('idle');
          if (!fromReconnect) {
            setCheckMessage('New update downloaded and ready to install.');
          }
          return true;
        }

        if (fromReconnect) {
          setReconnectState('up-to-date');
        } else {
          setCheckMessage('You are on the latest version.');
        }
        return false;
      } catch {
        if (fromReconnect) {
          setReconnectState('idle');
        } else {
          setCheckMessage('Unable to check for updates right now.');
        }
        return false;
      } finally {
        if (!fromReconnect) {
          setIsChecking(false);
        }
      }
    },
    [resolveRegistration, setSwNeedRefresh]
  );

  const checkForUpdates = useCallback(() => runUpdateCheck(false), [runUpdateCheck]);

  useEffect(() => {
    if (reconnectState !== 'up-to-date') return;
    const timer = window.setTimeout(() => {
      setReconnectState('idle');
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [reconnectState]);

  useEffect(() => {
    let reconnectTimer: number | null = null;

    const handleOffline = () => {
      wasOfflineRef.current = true;
      setReconnectState('idle');
    };

    const handleOnline = () => {
      const cameBackOnline = wasOfflineRef.current;
      wasOfflineRef.current = false;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      reconnectTimer = window.setTimeout(() => {
        runUpdateCheck(cameBackOnline).catch(() => {});
      }, 750);
    };

    const handleResume = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        runUpdateCheck(false).catch(() => {});
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', handleResume);
    document.addEventListener('visibilitychange', handleResume);

    const interval = window.setInterval(() => {
      if (navigator.onLine) {
        runUpdateCheck(false).catch(() => {});
      }
    }, 30 * 60 * 1000);

    return () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', handleResume);
      document.removeEventListener('visibilitychange', handleResume);
      window.clearInterval(interval);
    };
  }, [runUpdateCheck]);

  const applyUpdate = useCallback(async () => {
    writePendingFlag(false);
    setWaitingFound(false);
    const reg = await resolveRegistration();
    if (reg?.waiting) {
      await updateServiceWorker(true);
      return;
    }
    if (reg) {
      await reg.update().catch(() => {});
    }
    await updateServiceWorker(true);
    window.location.reload();
  }, [resolveRegistration, updateServiceWorker]);

  // Snooze reminder only for the current app open; next time user opens the app it reminds again
  const dismissUpdateForNow = useCallback(() => {
    setSnoozedThisOpen(true);
  }, []);

  const triggerOpenReminder = useCallback(() => {
    setSnoozedThisOpen(false);
  }, []);

  const dismissOfflineReady = useCallback(() => {
    setOfflineReady(false);
  }, [setOfflineReady]);

  const dismissReconnectState = useCallback(() => {
    setReconnectState('idle');
  }, []);

  return {
    offlineReady,
    needRefresh: updateAvailable,
    showUpdateReminder,
    isChecking,
    checkMessage,
    reconnectState,
    checkForUpdates,
    applyUpdate,
    dismissUpdate: dismissUpdateForNow,
    triggerOpenReminder,
    dismissOfflineReady,
    dismissReconnectState,
  };
}
