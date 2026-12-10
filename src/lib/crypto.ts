/**
 * Client-side field encryption (XChaCha20-Poly1305, 256-bit key, 192-bit
 * random nonce). Pure functions — the key is passed in; keyStore.ts owns where
 * it lives. Payload format:  "v1." + base64url(nonce ‖ ciphertext ‖ tag)
 *
 * Why XChaCha: fast in pure JS on Hermes, no WebCrypto needed, and the 24-byte
 * nonce makes random nonces safe without a counter.
 */
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { base32crockford, base64urlnopad } from '@scure/base';

export const KEY_BYTES = 32;
const NONCE_BYTES = 24;
const PREFIX = 'v1.';

export type RandomBytes = (n: number) => Uint8Array;

// --- UTF-8 (no TextEncoder/TextDecoder dependency: not guaranteed on every RN runtime) ---
export function utf8Encode(str: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let cp = str.charCodeAt(i);
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < str.length) {
      const lo = str.charCodeAt(i + 1);
      if (lo >= 0xdc00 && lo <= 0xdfff) {
        cp = 0x10000 + ((cp - 0xd800) << 10) + (lo - 0xdc00);
        i++;
      }
    }
    if (cp >= 0xd800 && cp <= 0xdfff) cp = 0xfffd; // lone surrogate
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
  }
  return Uint8Array.from(out);
}

export function utf8Decode(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i++];
    let cp: number;
    if (b < 0x80) cp = b;
    else if (b >= 0xc0 && b < 0xe0) cp = ((b & 31) << 6) | (bytes[i++] & 63);
    else if (b >= 0xe0 && b < 0xf0) cp = ((b & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
    else if (b >= 0xf0) cp = ((b & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
    else cp = 0xfffd;
    if (cp > 0xffff) {
      cp -= 0x10000;
      s += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023));
    } else {
      s += String.fromCharCode(cp);
    }
  }
  return s;
}

export function isEncrypted(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(PREFIX);
}

export function encryptWithKey(key: Uint8Array, plaintext: string, randomBytes: RandomBytes): string {
  if (key.length !== KEY_BYTES) throw new Error('Invalid key length');
  const nonce = randomBytes(NONCE_BYTES);
  const sealed = xchacha20poly1305(key, nonce).encrypt(utf8Encode(plaintext));
  const out = new Uint8Array(nonce.length + sealed.length);
  out.set(nonce, 0);
  out.set(sealed, nonce.length);
  return PREFIX + base64urlnopad.encode(out);
}

/** Throws if the payload was tampered with or the key is wrong. */
export function decryptWithKey(key: Uint8Array, payload: string): string {
  if (!isEncrypted(payload)) throw new Error('Not an encrypted payload');
  const raw = base64urlnopad.decode(payload.slice(PREFIX.length));
  if (raw.length < NONCE_BYTES + 16) throw new Error('Payload too short');
  const nonce = raw.subarray(0, NONCE_BYTES);
  const sealed = raw.subarray(NONCE_BYTES);
  return utf8Decode(xchacha20poly1305(key, nonce).decrypt(sealed));
}

// --- Recovery key: human-transcribable form of the data key ---------------------------
// 32 bytes → Crockford base32 (52 chars, no ambiguous letters, case-insensitive)
// + 2-char checksum, shown in groups of 6.

function checksum(key: Uint8Array): string {
  let a = 1;
  let b = 0;
  for (const byte of key) {
    a = (a + byte) % 65521;
    b = (b + a) % 65521;
  }
  return base32crockford.encode(Uint8Array.from([b & 0xff, a & 0xff])).slice(0, 2);
}

export function keyToRecoveryCode(key: Uint8Array): string {
  if (key.length !== KEY_BYTES) throw new Error('Invalid key length');
  const body = base32crockford.encode(key) + checksum(key);
  return body.match(/.{1,6}/g)!.join('-');
}

export function recoveryCodeToKey(code: string): Uint8Array {
  const clean = code
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/[IL]/g, '1')
    .replace(/O/g, '0');
  if (clean.length !== 54) throw new Error('Recovery key should be 54 characters');
  let key: Uint8Array;
  try {
    key = base32crockford.decode(clean.slice(0, 52));
  } catch {
    throw new Error('Recovery key is not valid — check for typos');
  }
  if (key.length !== KEY_BYTES || checksum(key) !== clean.slice(52)) {
    throw new Error('Recovery key is not valid — check for typos');
  }
  return key;
}
