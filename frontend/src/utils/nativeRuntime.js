import { useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Network } from '@capacitor/network';
import { Preferences } from '@capacitor/preferences';
import { SplashScreen } from '@capacitor/splash-screen';
import { isNativePlatform } from './nativeFiles.js';

const AUTH_KEYS = [
  'acadflow_token',
  'token',
  'acadflow_user',
  'acadflow_permissions',
  'acadflow_active_role',
];

/**
 * Mirror auth keys to Capacitor Preferences on native so sessions survive OS restarts.
 */
export async function persistAuthSession(entries) {
  if (!isNativePlatform()) return;
  try {
    await Promise.all(
      Object.entries(entries).map(([key, value]) =>
        value == null
          ? Preferences.remove({ key })
          : Preferences.set({ key, value: typeof value === 'string' ? value : JSON.stringify(value) })
      )
    );
  } catch {
    // ignore native preference errors
  }
}

export async function clearPersistedAuthSession() {
  if (!isNativePlatform()) return;
  try {
    await Promise.all(AUTH_KEYS.map((key) => Preferences.remove({ key })));
  } catch {
    // ignore
  }
}

export async function restorePersistedAuthSession() {
  if (!isNativePlatform()) return null;
  try {
    const out = {};
    for (const key of AUTH_KEYS) {
      const { value } = await Preferences.get({ key });
      if (value != null) {
        localStorage.setItem(key, value);
        out[key] = value;
      }
    }
    return out;
  } catch {
    return null;
  }
}

export function useNetworkStatus() {
  const [online, setOnline] = useState(() =>
    typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    let netListener = null;
    if (isNativePlatform()) {
      Network.getStatus()
        .then((s) => setOnline(Boolean(s.connected)))
        .catch(() => {});
      Network.addListener('networkStatusChange', (s) => {
        setOnline(Boolean(s.connected));
      }).then((handle) => {
        netListener = handle;
      }).catch(() => {});
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (netListener && typeof netListener.remove === 'function') {
        netListener.remove();
      }
    };
  }, []);

  return online;
}

const HOME_PATHS = new Set([
  '/',
  '/login',
  '/student/home',
  '/faculty/home',
  '/coordinator/summary',
  '/dean/trends',
  '/admin',
]);

/**
 * Wire Capacitor SplashScreen hide + Android hardware back button handling:
 * 1. Close any open mobile bottom sheet or modal dialog first.
 * 2. Navigate back in router history if not on a home screen.
 * 3. Confirm before exiting on a home screen.
 */
export function useCapacitorAppLifecycle(navigate, pathname) {
  useEffect(() => {
    if (!isNativePlatform()) return undefined;
    SplashScreen.hide().catch(() => {});

    let handle = null;
    CapApp.addListener('backButton', ({ canGoBack }) => {
      // 1. Close open mobile bottom sheet or dialog first
      const openBackdrop = document.querySelector('.mob-sheet-backdrop');
      if (openBackdrop) {
        openBackdrop.click();
        return;
      }
      const openDialog = document.querySelector('[role="dialog"][aria-modal="true"], [role="dialog"]');
      if (openDialog) {
        const closeBtn = openDialog.querySelector('[aria-label="Close"], [aria-label="Close dialog"], [aria-label="Close day details"]');
        if (closeBtn) {
          closeBtn.click();
          return;
        }
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        return;
      }

      // 2. Navigate back if not on a home screen
      if (!HOME_PATHS.has(pathname) && (canGoBack || window.history.length > 1)) {
        navigate(-1);
        return;
      }

      // 3. Confirm before exiting on home screen
      if (window.confirm('Exit AcadFlow?')) {
        CapApp.exitApp();
      }
    }).then((h) => {
      handle = h;
    }).catch(() => {});

    return () => {
      if (handle && typeof handle.remove === 'function') {
        handle.remove();
      }
    };
  }, [navigate, pathname]);
}
