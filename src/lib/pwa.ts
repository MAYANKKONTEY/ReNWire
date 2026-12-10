/**
 * Installable web app (PWA) support. Web only; every export is a no-op elsewhere.
 *
 * - Registers /sw.js (generated at build time by scripts/build-web.mjs) in production.
 * - Captures the browser's install prompt so the app can offer its own "Install" button.
 * - Detects iOS Safari, which has no install prompt, so the UI can show "Add to Home Screen" steps.
 * - Notices a new version waiting, and applies it only when the user asks (never mid-SOS).
 * - Discreet mode: swaps the manifest/title so an install shows as "Daily".
 */
import { Platform } from 'react-native';
import { create } from 'zustand';

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

interface PwaState {
  /** The browser offered an install prompt we can trigger. */
  canInstall: boolean;
  /** Running as an installed app (standalone window). */
  standalone: boolean;
  /** iOS/iPadOS Safari: installation is manual via the Share sheet. */
  iosManual: boolean;
  /** A new version is downloaded and waiting. */
  updateReady: boolean;
  online: boolean;
}

export const usePwa = create<PwaState>()(() => ({
  canInstall: false,
  standalone: false,
  iosManual: false,
  updateReady: false,
  online: true,
}));

const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';
let deferredPrompt: InstallPromptEvent | null = null;
let waitingWorker: ServiceWorker | null = null;
let started = false;

function detectStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function detectIosSafari() {
  const ua = navigator.userAgent;
  const iOS = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
  // Other iOS browsers (CriOS, FxiOS…) can also add to home screen on recent iOS, but via different menus.
  return iOS && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

/** Call once, as early as possible (the install prompt can fire right after load). */
export function initPwa() {
  if (!isWeb || started) return;
  started = true;
  const standalone = detectStandalone();
  usePwa.setState({ standalone, iosManual: !standalone && detectIosSafari(), online: navigator.onLine !== false });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // show our own button instead of the mini-infobar
    deferredPrompt = e as InstallPromptEvent;
    usePwa.setState({ canInstall: true });
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    usePwa.setState({ canInstall: false });
  });
  window.matchMedia?.('(display-mode: standalone)').addEventListener?.('change', (e) => usePwa.setState({ standalone: e.matches }));
  window.addEventListener('online', () => usePwa.setState({ online: true }));
  window.addEventListener('offline', () => usePwa.setState({ online: false }));

  if (!__DEV__ && 'serviceWorker' in navigator) {
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // Only reload when the user pressed "Update" (applyUpdate). A first install also fires this.
      if (reloading || !updateRequested) return;
      reloading = true;
      window.location.reload();
    });
    const register = () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((reg) => {
          const track = (w: ServiceWorker | null) => {
            if (!w) return;
            w.addEventListener('statechange', () => {
              // "installed" with an existing controller = an update, not the first install.
              if (w.state === 'installed' && navigator.serviceWorker.controller) {
                waitingWorker = w;
                usePwa.setState({ updateReady: true });
              }
            });
          };
          if (reg.waiting && navigator.serviceWorker.controller) {
            waitingWorker = reg.waiting;
            usePwa.setState({ updateReady: true });
          }
          reg.addEventListener('updatefound', () => track(reg.installing));
          // Check for a new version when the app comes back to the foreground.
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') reg.update().catch(() => {});
          });
        })
        .catch(() => {
          // Unsupported or blocked (private mode, file://): the app works without it.
        });
    };
    // Route chunks load lazily, so this can run after `load` has already fired.
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }
}

let updateRequested = false;

/** Activates the waiting version and reloads. */
export function applyUpdate() {
  if (!waitingWorker) return;
  updateRequested = true;
  waitingWorker.postMessage('SKIP_WAITING');
}

/** Shows the browser's install dialog. Returns whether the user accepted. */
export async function promptInstall(): Promise<boolean> {
  if (!deferredPrompt) return false;
  const ev = deferredPrompt;
  deferredPrompt = null;
  usePwa.setState({ canInstall: false });
  await ev.prompt();
  const { outcome } = await ev.userChoice;
  return outcome === 'accepted';
}

/**
 * Keeps the tab title and install identity neutral in discreet mode. Browsers read the
 * manifest when installing, so this decides what name/icon a new install gets.
 */
export function applyWebDiscreet(discreet: boolean) {
  if (!isWeb) return;
  document.title = discreet ? 'Daily' : 'ReNWire';
  const set = (sel: string, attr: string, value: string) => document.querySelector(sel)?.setAttribute(attr, value);
  set('link[rel="manifest"]', 'href', discreet ? '/manifest-discreet.json' : '/manifest.json');
  set('link[rel="apple-touch-icon"]', 'href', discreet ? '/icons/apple-touch-icon-discreet.png' : '/icons/apple-touch-icon.png');
  set('meta[name="apple-mobile-web-app-title"]', 'content', discreet ? 'Daily' : 'ReNWire');
}
