import { useEffect, useRef, useState, useCallback } from 'react';
import { registerSW } from 'virtual:pwa-register';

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
 * Safely registers the Service Worker without silent mid-trade force reloads.
 */
export function usePwaLifecycle(onResumeOrRecover?: (reason: 'visibility' | 'focus' | 'online' | 'pageshow') => void): PwaLifecycleState {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [swStatus, setSwStatus] = useState<SwLifecycleStatus>('IDLE');
  const [needRefresh, setNeedRefresh] = useState<boolean>(false);
  const [offlineReady, setOfflineReady] = useState<boolean>(false);
  const [lastResumeAt, setLastResumeAt] = useState<number>(Date.now());
  const updateSwFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const resumeCallbackRef = useRef(onResumeOrRecover);
  const lastRecoverTriggerRef = useRef<number>(0);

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
            if (registration) {
              // Periodic silent SW update check every 30 minutes
              const intervalId = setInterval(() => {
                if (navigator.onLine) {
                  registration.update().catch(() => {});
                }
              }, 30 * 60 * 1000);
              return () => clearInterval(intervalId);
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
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const triggerRecover = (reason: 'visibility' | 'focus' | 'online' | 'pageshow') => {
      const now = Date.now();
      // Debounce rapid burst transitions (e.g. Android focus + visibilitychange together)
      if (now - lastRecoverTriggerRef.current < 1200) return;
      lastRecoverTriggerRef.current = now;
      setLastResumeAt(now);
      resumeCallbackRef.current?.(reason);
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
