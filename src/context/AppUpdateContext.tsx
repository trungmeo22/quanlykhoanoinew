import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

interface VersionManifest {
  buildId?: string;
  builtAt?: string;
}

interface AppUpdateContextValue {
  currentBuildId: string;
  builtAt: string;
  updateAvailable: boolean;
  checking: boolean;
  checkNow: () => Promise<'updated' | 'latest' | 'error'>;
  applyUpdate: () => Promise<void>;
}

const SESSION_RELOAD_KEY = 'ward_reloaded_build_id';

const AppUpdateContext = createContext<AppUpdateContextValue | undefined>(undefined);

const isUserActivelyEditing = (): boolean => {
  if (typeof document === 'undefined') return false;
  const active = document.activeElement;
  if (!active) return false;
  const tag = active.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
};

const clearBrowserCaches = async () => {
  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    }
  } catch {
    // ignore cache deletion errors
  }
};

const hardNavigateToLatest = (targetBuildId?: string) => {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('_v', targetBuildId || String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
};

export function AppUpdateProvider({ children }: { children: React.ReactNode }) {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [checking, setChecking] = useState(false);

  const swRegRef = useRef<ServiceWorkerRegistration | undefined>(undefined);
  const updateSwFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const latestBuildRef = useRef<string>(__APP_BUILD_ID__);
  const isReloadingRef = useRef(false);

  const applyUpdate = useCallback(async () => {
    if (isReloadingRef.current) return;
    isReloadingRef.current = true;
    const targetId = latestBuildRef.current || String(Date.now());
    try {
      sessionStorage.setItem(SESSION_RELOAD_KEY, targetId);
    } catch {
      // ignore storage failure
    }
    await clearBrowserCaches();
    try {
      if (swRegRef.current?.waiting) {
        swRegRef.current.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
      if (updateSwFnRef.current) {
        await updateSwFnRef.current(false);
      }
    } catch {
      // fallback to cache-busted navigation below
    }
    hardNavigateToLatest(targetId);
  }, []);

  const checkForNewVersion = useCallback(
    async (options?: { forceReloadIfNew?: boolean }): Promise<'updated' | 'latest' | 'error'> => {
      try {
        try {
          await swRegRef.current?.update();
        } catch {
          // ignore SW update check error when offline
        }

        const res = await fetch(`/version.json?t=${Date.now()}`, {
          cache: 'no-store',
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            Pragma: 'no-cache',
          },
        });
        if (!res.ok) return 'error';
        const data = (await res.json()) as VersionManifest;
        const remoteBuildId = data?.buildId;
        if (!remoteBuildId || remoteBuildId === __APP_BUILD_ID__) {
          return 'latest';
        }

        latestBuildRef.current = remoteBuildId;
        setUpdateAvailable(true);

        let alreadyAttempted = false;
        try {
          alreadyAttempted = sessionStorage.getItem(SESSION_RELOAD_KEY) === remoteBuildId;
        } catch {
          alreadyAttempted = false;
        }

        const shouldAutoReload =
          options?.forceReloadIfNew || (!alreadyAttempted && !isUserActivelyEditing());

        if (shouldAutoReload) {
          await applyUpdate();
          return 'updated';
        }
        return 'updated';
      } catch {
        return 'error';
      }
    },
    [applyUpdate]
  );

  const checkNow = useCallback(async () => {
    setChecking(true);
    try {
      return await checkForNewVersion({ forceReloadIfNew: true });
    } finally {
      setChecking(false);
    }
  }, [checkForNewVersion]);

  // Clean up temporary cache-busting query param after boot
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('_v')) {
        url.searchParams.delete('_v');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    } catch {
      // ignore URL cleanup error
    }
  }, []);

  // Register PWA Service Worker with autoUpdate + controllerchange handling
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const updateSW = registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        swRegRef.current = registration;
        registration?.update().catch(() => {});
      },
      onNeedRefresh() {
        setUpdateAvailable(true);
        if (!isUserActivelyEditing()) {
          applyUpdate();
        }
      },
      onRegisterError(err) {
        console.warn('PWA service worker registration warning:', err);
      },
    });
    updateSwFnRef.current = updateSW;

    let hadController = Boolean(navigator.serviceWorker?.controller);
    const handleControllerChange = () => {
      if (!hadController) {
        hadController = true;
        return;
      }
      if (!isReloadingRef.current && !isUserActivelyEditing()) {
        isReloadingRef.current = true;
        hardNavigateToLatest(latestBuildRef.current);
      } else {
        setUpdateAvailable(true);
      }
    };

    navigator.serviceWorker?.addEventListener('controllerchange', handleControllerChange);

    return () => {
      navigator.serviceWorker?.removeEventListener('controllerchange', handleControllerChange);
    };
  }, [applyUpdate]);

  // Poll /version.json on mount, foreground resume, online, and every 60s
  useEffect(() => {
    checkForNewVersion();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkForNewVersion();
      }
    };
    const handleResume = () => {
      checkForNewVersion();
    };
    const handlePreloadError = () => {
      applyUpdate();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleResume);
    window.addEventListener('pageshow', handleResume);
    window.addEventListener('online', handleResume);
    window.addEventListener('vite:preloadError', handlePreloadError);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        checkForNewVersion();
      }
    }, 60_000);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('pageshow', handleResume);
      window.removeEventListener('online', handleResume);
      window.removeEventListener('vite:preloadError', handlePreloadError);
      window.clearInterval(intervalId);
    };
  }, [applyUpdate, checkForNewVersion]);

  return (
    <AppUpdateContext.Provider
      value={{
        currentBuildId: __APP_BUILD_ID__,
        builtAt: __APP_BUILT_AT__,
        updateAvailable,
        checking,
        checkNow,
        applyUpdate,
      }}
    >
      {children}
    </AppUpdateContext.Provider>
  );
}

export function useAppUpdate() {
  const ctx = useContext(AppUpdateContext);
  if (!ctx) {
    throw new Error('useAppUpdate must be used within AppUpdateProvider');
  }
  return ctx;
}
