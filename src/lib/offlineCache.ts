import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Last-known server rows, so the app (and SOS) still opens offline.
 *
 * Stores **raw rows as the server returns them**: free-text fields stay encrypted
 * (`*_enc`), exactly as at rest on the server, and are decrypted in memory with the
 * device key like any fresh read. Scoped per user and wiped on sign-out.
 */
const PREFIX = 'renwire.cache.';
let owner: string | null = null;
let servedStale = false;

export function setCacheOwner(userId: string | null) {
  owner = userId;
}

/** Whether any read since the last reset came from the cache instead of the network. */
export function takeStaleFlag(): boolean {
  const v = servedStale;
  servedStale = false;
  return v;
}

export async function cacheWrite(name: string, value: unknown): Promise<void> {
  if (!owner) return;
  try {
    await AsyncStorage.setItem(`${PREFIX}${owner}.${name}`, JSON.stringify(value));
  } catch {
    // Storage full or unavailable: the cache is best-effort.
  }
}

/** Whether a saved copy exists (does not mark the session as stale). */
export async function cacheHas(name: string): Promise<boolean> {
  if (!owner) return false;
  try {
    return (await AsyncStorage.getItem(`${PREFIX}${owner}.${name}`)) != null;
  } catch {
    return false;
  }
}

export async function cacheRead<T>(name: string): Promise<T | null> {
  if (!owner) return null;
  try {
    const raw = await AsyncStorage.getItem(`${PREFIX}${owner}.${name}`);
    if (raw == null) return null;
    servedStale = true;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function clearCache(userId: string): Promise<void> {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(`${PREFIX}${userId}.`));
  if (keys.length) await AsyncStorage.multiRemove(keys);
}
