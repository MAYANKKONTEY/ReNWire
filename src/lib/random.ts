import * as Crypto from 'expo-crypto';

/** CSPRNG bytes (SecRandomCopyBytes / SecureRandom / crypto.getRandomValues). */
export const randomBytes = (n: number): Uint8Array => Crypto.getRandomBytes(n);
export const uuid = (): string => Crypto.randomUUID();
