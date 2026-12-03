import { useEffect, useRef, useState, useCallback } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { pwaRecoveryCoordinator, RecoveryReason } from './recoveryCoordinator';

export type SwLifecycleStatus = 'IDLE' | 'REGISTERED' | 'UPDATE_AVAILABLE' | 'OFFLINE_READY' | 'UNSUPPORTED' | 'ERROR';

export interface PwaLifecycleState {
  isOnline: boolean;
  swStatus: SwLifecycleStatus;
  needRefresh: boolean;
  offlineReady: boolean;
  pwaVersion: string;
  lastResumeAt: number;
  applyUpdate: () => Promise<void>;
  dismissUpdate: () => void;
}

export const PWA_APP_VERSION = '3.1.0-QUANTUM';

/**
 * Institutional PWA Lifecycle & Android Foreground/Network Recovery Hook
 * Safely registers the Service Worker without timer leaks or mid-trade force reloads,
 * and routes foreground/network wakeups through the centralized RecoveryCoordinator.
 */
export function usePwaLifecycle(onResumeOrRecover?: (reason: RecoveryReason) => void): PwaLifecycleState {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [swStatus, setSwStatus] = useState<SwLifecycleStatus>('IDLE');
  const [needRefresh, setNeedRefresh] = useState<boolean>(false);
  const [offlineReady, setOfflineReady] = useState<boolean>(false);
  const [lastResumeAt, setLastResumeAt] = useState<number>(Date.now());
  const updateSwFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const swUpdateIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const resumeCallbackRef = useRef(onResumeOrRecover);

  useEffect(() => {
    resumeCallbackRef.current = onResumeOrRecover;
  }, [onResumeOrRecover]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('serviceWorker' in navigator) {
      try {
        const updateSW = registerSW({
          immediate: true,
          onNeedRefresh() {
            setNeedRefresh(true);
            setSwStatus('UPDATE_AVAILABLE');
          },
          onOfflineReady() {
            setOfflineReady(true);
            setSwStatus('OFFLINE_READY');
          },
          onRegisteredSW(_swUrl, registration) {
            setSwStatus(prev => (prev === 'IDLE' ? 'REGISTERED' : prev));
            if (swUpdateIntervalRef.current) {
              clearInterval(swUpdateIntervalRef.current);
              swUpdateIntervalRef.current = null;
            }
            if (registration) {
              swUpdateIntervalRef.current = setInterval(() => {
                if (navigator.onLine) {
                  registration.update().catch(() => {});
                }
              }, 30 * 60 * 1000);
            }
          },
          onRegisterError() {
            setSwStatus('ERROR');
          },
        });
        updateSwFnRef.current = updateSW;
      } catch {
        setSwStatus('UNSUPPORTED');
      }
    } else {
      setSwStatus('UNSUPPORTED');
    }

    return () => {
      if (swUpdateIntervalRef.current) {
        clearInterval(swUpdateIntervalRef.current);
        swUpdateIntervalRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const triggerRecover = (reason: RecoveryReason) => {
      setLastResumeAt(Date.now());
      if (resumeCallbackRef.current) {
        resumeCallbackRef.current(reason);
      } else {
        pwaRecoveryCoordinator.trigger(reason).catch(() => {});
      }
    };

    const handleOnline = () => {
      setIsOnline(true);
      triggerRecover('online');
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerRecover('visibility');
      }
    };
    const handleFocus = () => {
      triggerRecover('focus');
    };
    const handlePageShow = (ev: PageTransitionEvent) => {
      if (ev.persisted || document.visibilityState === 'visible') {
        triggerRecover('pageshow');
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('pageshow', handlePageShow);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('pageshow', handlePageShow);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const applyUpdate = useCallback(async () => {
    if (updateSwFnRef.current) {
      await updateSwFnRef.current(true);
    } else if (typeof window !== 'undefined') {
      window.location.reload();
    }
  }, []);

  const dismissUpdate = useCallback(() => {
    setNeedRefresh(false);
  }, []);

  return {
    isOnline,
    swStatus,
    needRefresh,
    offlineReady,
    pwaVersion: PWA_APP_VERSION,
    lastResumeAt,
    applyUpdate,
    dismissUpdate,
  };
}
