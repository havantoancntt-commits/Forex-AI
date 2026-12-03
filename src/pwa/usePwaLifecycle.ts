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
  effectiveConnectionType: string | null;
  applyUpdate: () => Promise<void>;
  dismissUpdate: () => void;
}

export const PWA_APP_VERSION = '3.1.0-QUANTUM';

interface NetworkInformationLike extends EventTarget {
  effectiveType?: string;
  downlink?: number;
  addEventListener: (type: string, listener: EventListenerOrEventListenerObject) => void;
  removeEventListener: (type: string, listener: EventListenerOrEventListenerObject) => void;
}

function getNetworkConnection(): NetworkInformationLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as unknown as {
    connection?: NetworkInformationLike;
    mozConnection?: NetworkInformationLike;
    webkitConnection?: NetworkInformationLike;
  };
  return nav.connection || nav.mozConnection || nav.webkitConnection || null;
}

/**
 * Institutional PWA Lifecycle & Android Foreground/Network Recovery Hook
 * - Safely registers the Service Worker without timer leaks or mid-trade force reloads
 * - Proactively checks for SW updates on foreground resume / network recovery (throttled)
 * - Detects Android Wi-Fi <-> 4G/5G handoffs via Network Information API (`navigator.connection`)
 * - Routes foreground/network wakeups through the centralized RecoveryCoordinator
 */
export function usePwaLifecycle(onResumeOrRecover?: (reason: RecoveryReason) => void): PwaLifecycleState {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [swStatus, setSwStatus] = useState<SwLifecycleStatus>('IDLE');
  const [needRefresh, setNeedRefresh] = useState<boolean>(false);
  const [offlineReady, setOfflineReady] = useState<boolean>(false);
  const [lastResumeAt, setLastResumeAt] = useState<number>(Date.now());
  const [effectiveConnectionType, setEffectiveConnectionType] = useState<string | null>(() => {
    const conn = getNetworkConnection();
    return conn?.effectiveType || null;
  });

  const updateSwFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const swRegistrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const swUpdateIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastSwCheckAtRef = useRef<number>(0);
  const resumeCallbackRef = useRef(onResumeOrRecover);

  useEffect(() => {
    resumeCallbackRef.current = onResumeOrRecover;
  }, [onResumeOrRecover]);

  const checkForSwUpdate = useCallback(() => {
    const reg = swRegistrationRef.current;
    if (!reg || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    const now = Date.now();
    if (now - lastSwCheckAtRef.current < 60_000) return;
    lastSwCheckAtRef.current = now;
    reg.update().catch(() => {});
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (import.meta.env.DEV) {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker
          .getRegistrations()
          .then(regs => {
            regs.forEach(reg => {
              reg.unregister().catch(() => {});
            });
          })
          .catch(() => {});
      }
      setSwStatus('IDLE');
      return;
    }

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
            swRegistrationRef.current = registration || null;
            setSwStatus(prev => (prev === 'IDLE' ? 'REGISTERED' : prev));
            if (swUpdateIntervalRef.current) {
              clearInterval(swUpdateIntervalRef.current);
              swUpdateIntervalRef.current = null;
            }
            if (registration) {
              lastSwCheckAtRef.current = Date.now();
              swUpdateIntervalRef.current = setInterval(() => {
                if (navigator.onLine) {
                  lastSwCheckAtRef.current = Date.now();
                  registration.update().catch(() => {});
                }
              }, 10 * 60 * 1000);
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
      checkForSwUpdate();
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

    const conn = getNetworkConnection();
    const handleConnectionChange = () => {
      const nextType = conn?.effectiveType || null;
      setEffectiveConnectionType(nextType);
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        triggerRecover('network_change');
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('pageshow', handlePageShow);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    conn?.addEventListener('change', handleConnectionChange);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('pageshow', handlePageShow);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      conn?.removeEventListener('change', handleConnectionChange);
    };
  }, [checkForSwUpdate]);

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
    effectiveConnectionType,
    applyUpdate,
    dismissUpdate,
  };
}
