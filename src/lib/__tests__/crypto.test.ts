import { randomBytes } from 'node:crypto';
import {
  decryptWithKey,
  encryptWithKey,
  isEncrypted,
  keyToRecoveryCode,
  recoveryCodeToKey,
  utf8Decode,
  utf8Encode,
} from '../crypto';

const rb = (n: number) => new Uint8Array(randomBytes(n));

describe('crypto', () => {
  const key = rb(32);

  it('utf8 round-trips emoji, accents, CJK and matches TextEncoder', () => {
    const s = 'Why I quit: for my kids 👧🏽 — café 中文 🚭';
    expect(Array.from(utf8Encode(s))).toEqual(Array.from(new TextEncoder().encode(s)));
    expect(utf8Decode(utf8Encode(s))).toBe(s);
  });

  it('encrypts and decrypts', () => {
    const c = encryptWithKey(key, 'If I am bored at 10pm, then I walk.', rb);
    expect(isEncrypted(c)).toBe(true);
    expect(c).not.toContain('bored');
    expect(decryptWithKey(key, c)).toBe('If I am bored at 10pm, then I walk.');
  });

  it('uses a fresh nonce each time', () => {
    expect(encryptWithKey(key, 'x', rb)).not.toBe(encryptWithKey(key, 'x', rb));
  });

  it('rejects tampering and wrong keys', () => {
    const c = encryptWithKey(key, 'secret', rb);
    const flipped = c.slice(0, -2) + (c.endsWith('A') ? 'B' : 'A') + c.slice(-1);
    expect(() => decryptWithKey(key, flipped)).toThrow();
    expect(() => decryptWithKey(rb(32), c)).toThrow();
    expect(() => decryptWithKey(key, 'plain')).toThrow();
    expect(() => encryptWithKey(rb(16), 'x', rb)).toThrow();
  });

  it('recovery code round-trips and detects typos', () => {
    const code = keyToRecoveryCode(key);
    expect(code).toMatch(/^([0-9A-HJKMNP-TV-Z]{6}-){8}[0-9A-HJKMNP-TV-Z]{6}$/);
    expect(Array.from(recoveryCodeToKey(code))).toEqual(Array.from(key));
    expect(Array.from(recoveryCodeToKey(` ${code.replace(/-/g, ' ').toLowerCase()} `))).toEqual(Array.from(key));
    const typo = code.slice(0, 3) + (code[3] === 'A' ? 'B' : 'A') + code.slice(4);
    expect(() => recoveryCodeToKey(typo)).toThrow(/typos|valid/);
    expect(() => recoveryCodeToKey('short')).toThrow();
  });
});
