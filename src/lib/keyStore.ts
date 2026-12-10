/**
 * Per-user data key for end-to-end encrypted text fields.
 *
 *  - Generated on the first device, kept in SecureStore (never sent to the server).
 *  - profiles.key_check_enc = encrypt(KEY_CHECK) proves a key exists for the
 *    account and lets another device verify a typed recovery key.
 *  - If the key is lost, encrypted fields are unrecoverable by design; the user
 *    can reset them (see resetEncryption in services/api).
 */
import { base64urlnopad } from '@scure/base';

import { decryptWithKey, encryptWithKey, isEncrypted, KEY_BYTES, keyToRecoveryCode, recoveryCodeToKey } from './crypto';
import { randomBytes } from './random';
import { secureDelete, secureGet, secureSet } from './secureKV';

export const KEY_CHECK = 'renwire-key-check-v1';
export const LOCKED_TEXT = '🔒 Encrypted — add your recovery key in Settings › Privacy';

let current: { userId: string; key: Uint8Array } | null = null;

const storageKey = (userId: string) => `renwire.datakey.${userId}`;

export async function loadDataKey(userId: string): Promise<boolean> {
  const raw = await secureGet(storageKey(userId));
  if (!raw) {
    current = null;
    return false;
  }
  const key = base64urlnopad.decode(raw);
  if (key.length !== KEY_BYTES) {
    current = null;
    return false;
  }
  current = { userId, key };
  return true;
}

/** Creates and stores a new key. Returns the key-check ciphertext to save on the profile. */
export async function createDataKey(userId: string): Promise<string> {
  const key = randomBytes(KEY_BYTES);
  await secureSet(storageKey(userId), base64urlnopad.encode(key));
  current = { userId, key };
  return encryptWithKey(key, KEY_CHECK, randomBytes);
}

/** Verifies a typed recovery code against the server's key check, then stores it. */
export async function importRecoveryCode(userId: string, code: string, keyCheckEnc: string): Promise<void> {
  const key = recoveryCodeToKey(code);
  let ok = false;
  try {
    ok = decryptWithKey(key, keyCheckEnc) === KEY_CHECK;
  } catch {
    ok = false;
  }
  if (!ok) throw new Error('That recovery key doesn’t belong to this account.');
  await secureSet(storageKey(userId), base64urlnopad.encode(key));
  current = { userId, key };
}

/** Key-check ciphertext for the key currently loaded (to (re)claim it on the profile). */
export function keyCheckForCurrent(): string | null {
  return current ? encryptWithKey(current.key, KEY_CHECK, randomBytes) : null;
}

/** Does the loaded key match the account's key check? */
export function currentKeyMatches(keyCheckEnc: string): boolean {
  if (!current) return false;
  try {
    return decryptWithKey(current.key, keyCheckEnc) === KEY_CHECK;
  } catch {
    return false;
  }
}

export function hasKey(): boolean {
  return current !== null;
}

export function recoveryCode(): string | null {
  return current ? keyToRecoveryCode(current.key) : null;
}

export async function forgetDataKey(userId: string, { wipeDevice }: { wipeDevice: boolean }) {
  if (wipeDevice) await secureDelete(storageKey(userId));
  current = null;
}

/** Encrypt user-written text. Throws if no key (callers must ensure key first). */
export function enc(text: string): string;
export function enc(text: string | null | undefined): string | null;
export function enc(text: string | null | undefined): string | null {
  if (text == null) return null;
  if (!current) throw new Error('Encryption key not available on this device');
  return encryptWithKey(current.key, text, randomBytes);
}

/** Decrypt; returns LOCKED_TEXT when this device can't read it. Plain legacy text passes through. */
export function dec(payload: string | null | undefined): string | null {
  if (payload == null) return null;
  if (!isEncrypted(payload)) return payload;
  if (!current) return LOCKED_TEXT;
  try {
    return decryptWithKey(current.key, payload);
  } catch {
    return LOCKED_TEXT;
  }
}

export function isLockedText(s: string | null | undefined) {
  return s === LOCKED_TEXT;
}
