import { CryptoError } from './errors.ts';

/** True when every byte is zero (libsodium's is_zero, in constant time over the length). */
export function isZero(bytes: Uint8Array): boolean {
  let acc = 0;
  for (let i = 0; i < bytes.length; i++) acc |= bytes[i]!;
  return acc === 0;
}

export function requireLength(bytes: Uint8Array, length: number): void {
  if (!(bytes instanceof Uint8Array) || bytes.length !== length) {
    throw new CryptoError('invalid_input');
  }
}

/** Associated data names what a ciphertext belongs to (ADR 0002); it must not be empty. */
export function requireAd(ad: Uint8Array): void {
  if (!(ad instanceof Uint8Array) || ad.length === 0) {
    throw new CryptoError('invalid_input');
  }
}

/**
 * A key that encrypts must not be all zeros: a wiped key (zero-filled on
 * lock) would otherwise produce ciphertext anyone can open.
 */
export function requireKey(key: Uint8Array, length: number): void {
  requireLength(key, length);
  if (isZero(key)) throw new CryptoError('invalid_input');
}
