/**
 * Discreet mode: neutral in-app name ("Daily"), neutral notification title and,
 * on native dev/production builds, a neutral home-screen icon. The home-screen
 * *name* can't be changed at runtime on iOS/Android — see README.
 */
import { Platform } from 'react-native';

export const DISCREET_ICON = 'Discreet';

export async function applyDiscreetIcon(enabled: boolean): Promise<'ok' | 'unsupported'> {
  if (Platform.OS === 'web') return 'unsupported';
  try {
    // Lazy require: the native module is absent in Expo Go.
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- intentional lazy native import
    const mod = require('expo-alternate-app-icons') as typeof import('expo-alternate-app-icons');
    if (!mod.supportsAlternateIcons) return 'unsupported';
    const current = mod.getAppIconName();
    const target = enabled ? DISCREET_ICON : null;
    if (current !== target) await mod.setAlternateAppIcon(target);
    return 'ok';
  } catch {
    return 'unsupported';
  }
}
