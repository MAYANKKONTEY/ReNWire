import { router } from 'expo-router';
import { Platform } from 'react-native';

/**
 * Back, or home when there is nothing to go back to: a screen opened from a
 * home-screen shortcut (/sos, /log-urge), a notification or a web reload.
 */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/**
 * Web: the path the page was opened at (home-screen shortcut, bookmark, reload).
 * Protected routes redirect while the session is loading, so the root layout
 * re-opens it once booting is done. Only these paths, and never their query string.
 */
const RESTORABLE = new Set(['/sos', '/log-urge', '/insights', '/plan', '/progress', '/settings']);
let initialPath: string | null = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.pathname : null;

export function takeInitialWebPath(): string | null {
  const p = initialPath;
  initialPath = null;
  return p && RESTORABLE.has(p) ? p : null;
}
