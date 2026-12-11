import { useCallback, useEffect, useState } from 'react';
import { buildCacheBustedReloadUrl } from '../utils/platformDetect';

export const DIRHAM_APP_VERSION = 'V1.7';
export const DIRHAM_APK_URL = 'https://github.com/Ahmed313paper/project/releases/download/v1.7/dirham.apk';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function detectRuntimeInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const standaloneQuery = window.matchMedia?.('(display-mode: standalone)')?.matches ?? false;
    const fullscreenQuery = window.matchMedia?.('(display-mode: fullscreen)')?.matches ?? false;
    const iosStandalone =
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    const androidTwa =
      typeof document !== 'undefined' &&
      typeof document.referrer === 'string' &&
      document.referrer.startsWith('android-app://');

    return standaloneQuery || fullscreenQuery || iosStandalone || androidTwa;
  } catch {
    return false;
  }
}

export function useInstallDetector() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalledApp, setIsInstalledApp] = useState<boolean>(() => detectRuntimeInstalled());
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);

  useEffect(() => {
    const syncInstalledState = () => {
      setIsInstalledApp(detectRuntimeInstalled());
    };

    syncInstalledState();

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));
    setIsAndroid(/android/.test(ua));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      syncInstalledState();
    };

    const standaloneMq = window.matchMedia?.('(display-mode: standalone)');
    const fullscreenMq = window.matchMedia?.('(display-mode: fullscreen)');

    standaloneMq?.addEventListener?.('change', syncInstalledState);
    fullscreenMq?.addEventListener?.('change', syncInstalledState);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      standaloneMq?.removeEventListener?.('change', syncInstalledState);
      fullscreenMq?.removeEventListener?.('change', syncInstalledState);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
      setIsInstalledApp(detectRuntimeInstalled());
      return true;
    }
    return false;
  }, [deferredPrompt]);

  /**
   * Unregisters all service workers, clears Cache Storage entries ONLY
   * (never touching IndexedDB), and reloads with a fresh cache-busting timestamp.
   */
  const checkForAppUpdate = useCallback(async (): Promise<'updated' | 'up_to_date'> => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((reg) => reg.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
    } catch {
      // Ignore cache/SW errors on restricted origins
    }
    const nextUrl = buildCacheBustedReloadUrl(window.location.href, Date.now());
    window.location.replace(nextUrl);
    return 'updated';
  }, []);

  return {
    version: DIRHAM_APP_VERSION,
    apkUrl: DIRHAM_APK_URL,
    isInstalledApp,
    isInstalled: isInstalledApp,
    canPromptPwaInstall: Boolean(deferredPrompt),
    isInstallable: Boolean(deferredPrompt),
    isIOS,
    isAndroid,
    install,
    checkForAppUpdate,
  };
}
