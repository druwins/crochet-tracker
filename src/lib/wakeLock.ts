import { useEffect, useRef, useState } from 'react';

const WAKE_LOCK_STORAGE_KEY = 'loopline-wake-lock';

export interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
  addEventListener: (type: 'release', listener: () => void) => void;
  removeEventListener?: (type: 'release', listener: () => void) => void;
}

export interface WakeLockNavigatorLike {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

export interface WakeLockDocumentLike {
  visibilityState?: string;
  addEventListener: (type: 'visibilitychange', listener: () => void) => void;
  removeEventListener: (type: 'visibilitychange', listener: () => void) => void;
}

export interface WakeLockResult {
  supported: boolean;
  active: boolean;
  error?: string;
}

export interface WakeLockController {
  isSupported: () => boolean;
  isActive: () => boolean;
  isDesired: () => boolean;
  setDesired: (desired: boolean) => Promise<WakeLockResult>;
  subscribe: (listener: (active: boolean) => void) => () => void;
  dispose: () => void;
}

export function createWakeLockController(deps?: {
  navigator?: WakeLockNavigatorLike;
  document?: WakeLockDocumentLike;
}): WakeLockController {
  const nav: WakeLockNavigatorLike | undefined =
    deps?.navigator ?? (typeof navigator !== 'undefined' ? (navigator as WakeLockNavigatorLike) : undefined);
  const doc: WakeLockDocumentLike | undefined =
    deps?.document ?? (typeof document !== 'undefined' ? document : undefined);

  let desired = false;
  let sentinel: WakeLockSentinelLike | null = null;
  let inFlight: Promise<WakeLockResult> | null = null;
  let disposed = false;
  const listeners = new Set<(active: boolean) => void>();

  const isSupported = () => Boolean(nav?.wakeLock && typeof nav.wakeLock.request === 'function');
  const isActive = () => sentinel !== null && !sentinel.released;

  const notify = () => {
    const active = isActive();
    for (const listener of listeners) {
      listener(active);
    }
  };

  const handleRelease = () => {
    sentinel = null;
    notify();
  };

  const releaseCurrent = async () => {
    const current = sentinel;
    sentinel = null;
    if (current) {
      current.removeEventListener?.('release', handleRelease);
      try {
        await current.release();
      } catch {
        // Ignore release errors if the browser already released it
      }
    }
    notify();
  };

  const acquire = async (): Promise<WakeLockResult> => {
    if (!isSupported()) {
      return { supported: false, active: false };
    }
    if (isActive()) {
      return { supported: true, active: true };
    }
    if (inFlight) {
      return inFlight;
    }

    inFlight = (async (): Promise<WakeLockResult> => {
      try {
        const acquired = await nav!.wakeLock!.request('screen');
        if (disposed || !desired) {
          try {
            await acquired.release();
          } catch {
            // ignore
          }
          return { supported: true, active: false };
        }
        sentinel = acquired;
        acquired.addEventListener('release', handleRelease);
        notify();
        return { supported: true, active: true };
      } catch (err) {
        sentinel = null;
        notify();
        return {
          supported: true,
          active: false,
          error: err instanceof Error ? err.message : 'Could not acquire screen wake lock',
        };
      } finally {
        inFlight = null;
      }
    })();

    return inFlight;
  };

  const handleVisibilityChange = () => {
    if (disposed) return;
    if (desired && doc?.visibilityState === 'visible' && !isActive()) {
      void acquire();
    }
  };

  doc?.addEventListener('visibilitychange', handleVisibilityChange);

  return {
    isSupported,
    isActive,
    isDesired: () => desired,
    setDesired: async (nextDesired: boolean): Promise<WakeLockResult> => {
      if (disposed) {
        return { supported: isSupported(), active: false };
      }
      desired = nextDesired;
      if (!nextDesired) {
        await releaseCurrent();
        return { supported: isSupported(), active: false };
      }
      if (!isSupported()) {
        return { supported: false, active: false };
      }
      if (doc?.visibilityState && doc.visibilityState !== 'visible') {
        return { supported: true, active: false };
      }
      return acquire();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose: () => {
      disposed = true;
      desired = false;
      doc?.removeEventListener('visibilitychange', handleVisibilityChange);
      void releaseCurrent();
      listeners.clear();
    },
  };
}

export function getSavedWakeLockPreference(): boolean {
  try {
    return localStorage.getItem(WAKE_LOCK_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveWakeLockPreference(enabled: boolean): void {
  try {
    localStorage.setItem(WAKE_LOCK_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
}

export function useWakeLock(
  desired: boolean,
  onError?: (message: string) => void
): { supported: boolean; active: boolean } {
  const controllerRef = useRef<WakeLockController | null>(null);
  const [active, setActive] = useState(false);
  const [supported] = useState(
    () => typeof navigator !== 'undefined' && 'wakeLock' in navigator
  );
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const desiredRef = useRef(desired);
  desiredRef.current = desired;

  useEffect(() => {
    const controller = createWakeLockController();
    controllerRef.current = controller;
    const unsubscribe = controller.subscribe(setActive);

    if (desiredRef.current) {
      void controller.setDesired(true).then((res) => {
        if (!desiredRef.current) return;
        if (!res.supported) {
          onErrorRef.current?.('Screen Wake Lock is not supported in this browser.');
        } else if (res.error) {
          onErrorRef.current?.('Could not keep screen awake.');
        }
      });
    }

    return () => {
      unsubscribe();
      controller.dispose();
      controllerRef.current = null;
      setActive(false);
    };
  }, []);

  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    let cancelled = false;

    void controller.setDesired(desired).then((res) => {
      if (cancelled || !desired) return;
      if (!res.supported) {
        onErrorRef.current?.('Screen Wake Lock is not supported in this browser.');
      } else if (res.error) {
        onErrorRef.current?.('Could not keep screen awake.');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [desired]);

  return { supported, active };
}
