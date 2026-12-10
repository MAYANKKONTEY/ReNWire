/**
 * PIN + biometric app lock. The PIN hash (PBKDF2-SHA256, random salt) lives in
 * SecureStore. A 4-6 digit PIN is a privacy screen against people around you,
 * not cryptographic protection — the OS keychain is what protects the secrets.
 */
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { base64urlnopad } from '@scure/base';
import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

import { utf8Encode } from './crypto';
import { randomBytes } from './random';
import { secureDelete, secureGet, secureSet } from './secureKV';

const PIN_KEY = 'renwire.pin';
const ITERATIONS = 25_000;

interface StoredPin {
  v: 1;
  salt: string;
  hash: string;
  iter: number;
}

export function isValidPin(pin: string) {
  return /^\d{4,6}$/.test(pin);
}

async function derive(pin: string, salt: Uint8Array, iter: number) {
  return pbkdf2Async(sha256, utf8Encode(pin), salt, { c: iter, dkLen: 32 });
}

export async function setPin(pin: string) {
  if (!isValidPin(pin)) throw new Error('PIN must be 4–6 digits');
  const salt = randomBytes(16);
  const hash = await derive(pin, salt, ITERATIONS);
  const stored: StoredPin = { v: 1, salt: base64urlnopad.encode(salt), hash: base64urlnopad.encode(hash), iter: ITERATIONS };
  await secureSet(PIN_KEY, JSON.stringify(stored));
}

export async function hasPin() {
  return (await secureGet(PIN_KEY)) !== null;
}

export async function verifyPin(pin: string): Promise<boolean> {
  const raw = await secureGet(PIN_KEY);
  if (!raw) return false;
  const stored = JSON.parse(raw) as StoredPin;
  const actual = await derive(pin, base64urlnopad.decode(stored.salt), stored.iter);
  const expected = base64urlnopad.decode(stored.hash);
  // constant-time compare
  let diff = actual.length ^ expected.length;
  for (let i = 0; i < Math.min(actual.length, expected.length); i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
}

export async function clearPin() {
  await secureDelete(PIN_KEY);
}

export async function biometricsAvailable(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const [hw, enrolled] = await Promise.all([LocalAuthentication.hasHardwareAsync(), LocalAuthentication.isEnrolledAsync()]);
  return hw && enrolled;
}

export async function authenticateBiometric(): Promise<boolean> {
  if (!(await biometricsAvailable())) return false;
  const res = await LocalAuthentication.authenticateAsync({
    promptMessage: 'Unlock',
    cancelLabel: 'Use PIN',
    disableDeviceFallback: true,
  });
  return res.success;
}

/** Lockout after repeated failures: 5 free tries, then 30s doubling, max 1h. */
export function lockoutMs(failedAttempts: number): number {
  if (failedAttempts < 5) return 0;
  return Math.min(60 * 60_000, 30_000 * 2 ** (failedAttempts - 5));
}
