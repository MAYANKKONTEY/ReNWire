import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupportedStorage } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { decryptWithKey, encryptWithKey, KEY_BYTES } from './crypto';
import { randomBytes } from './random';
import { secureDelete, secureGet, secureSet } from './secureKV';
import { base64urlnopad } from '@scure/base';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(url && anonKey);

/**
 * Session storage for native. SecureStore values are size-limited and a session
 * JSON can exceed that, so: a random 256-bit key lives in SecureStore and the
 * encrypted session lives in AsyncStorage. Stealing AsyncStorage alone is useless.
 */
const LargeSecureStore: SupportedStorage = {
  async getItem(key) {
    const [blob, k] = await Promise.all([AsyncStorage.getItem(key), secureGet(sanitize(key) + '.k')]);
    if (!blob || !k) return null;
    try {
      return decryptWithKey(base64urlnopad.decode(k), blob);
    } catch {
      return null; // corrupted or key rotated → force re-login
    }
  },
  async setItem(key, value) {
    const k = randomBytes(KEY_BYTES);
    await secureSet(sanitize(key) + '.k', base64urlnopad.encode(k));
    await AsyncStorage.setItem(key, encryptWithKey(k, value, randomBytes));
  },
  async removeItem(key) {
    await Promise.all([AsyncStorage.removeItem(key), secureDelete(sanitize(key) + '.k')]);
  },
};

/** SecureStore keys allow only [A-Za-z0-9._-]. */
function sanitize(key: string) {
  return key.replace(/[^A-Za-z0-9._-]/g, '_');
}

export const supabase = createClient(url ?? 'http://localhost:54321', anonKey ?? 'missing-anon-key', {
  auth: {
    storage: Platform.OS === 'web' ? AsyncStorage : LargeSecureStore,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
  },
});

// Only refresh tokens while the app is in the foreground (Supabase RN guidance).
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

export class ApiError extends Error {
  constructor(
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

/** Unwraps a supabase-js result, turning PostgREST errors into friendly messages. */
type ErrLike = { message: string; code?: string };
export function must<T>(res: { data: T; error: null } | { data: unknown; error: ErrLike }): T {
  if (res.error) throw new ApiError(friendly(res.error.message, res.error.code), res.error.code);
  return res.data as T;
}

function friendly(message: string, code?: string) {
  if (code === '54000' && /rate/.test(message)) return 'You just sent a few of these. Try again in a few minutes.';
  if (code === '54000') return message.charAt(0).toUpperCase() + message.slice(1) + '.';
  if (code === '22023') return 'This invite link is invalid or has expired.';
  if (/Failed to fetch|Network request failed/i.test(message)) return 'You seem to be offline.';
  return message;
}

export function isNetworkError(e: unknown) {
  return e instanceof Error && /Failed to fetch|Network request failed|offline|timeout/i.test(e.message);
}
