import {useCallback, useEffect, useRef, useState} from 'react';
import {useRegisterSW} from 'virtual:pwa-register/react';

export type ReconnectCheckState = 'idle' | 'checking' | 'up-to-date';

export function usePWAUpdate() {
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const wasOfflineRef = useRef<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [isChecking, setIsChecking] = useState(false);
  const [checkMessage, setCheckMessage] = useState<string | null>(null);
  const [reconnectState, setReconnectState] = useState<ReconnectCheckState>('idle');

  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      registrationRef.current = registration;
      if (registration.waiting) {
        setNeedRefresh(true);
      }
    },
  });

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
          setNeedRefresh(true);
          setReconnectState('idle');
          if (!fromReconnect) {
            setCheckMessage('New update ready to install.');
          }
          return true;
        }

        await reg.update();

        // Wait briefly if a new worker just started installing so we can report accurately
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

        if (reg.waiting) {
          setNeedRefresh(true);
          setReconnectState('idle');
          if (!fromReconnect) {
            setCheckMessage('New update downloaded and ready for offline play.');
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
    [resolveRegistration, setNeedRefresh]
  );

  const checkForUpdates = useCallback(() => runUpdateCheck(false), [runUpdateCheck]);

  // Clear temporary "up-to-date" reconnect banner after a short pause
  useEffect(() => {
    if (reconnectState !== 'up-to-date') return;
    const timer = window.setTimeout(() => {
      setReconnectState('idle');
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [reconnectState]);

  // Automatically check for updates when returning online, waking/focusing the app, or periodically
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
      // Brief delay lets Android DNS/TLS settle after reconnecting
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
    await updateServiceWorker(true);
  }, [updateServiceWorker]);

  const dismissUpdate = useCallback(() => {
    setNeedRefresh(false);
  }, [setNeedRefresh]);

  const dismissOfflineReady = useCallback(() => {
    setOfflineReady(false);
  }, [setOfflineReady]);

  const dismissReconnectState = useCallback(() => {
    setReconnectState('idle');
  }, []);

  return {
    offlineReady,
    needRefresh,
    isChecking,
    checkMessage,
    reconnectState,
    checkForUpdates,
    applyUpdate,
    dismissUpdate,
    dismissOfflineReady,
    dismissReconnectState,
  };
}
