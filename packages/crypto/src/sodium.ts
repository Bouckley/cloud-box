// The web and Node binding. On the phone, Metro is pointed at
// sodium.native.ts instead (ADR 0011); both export the same names.
import sodium from 'libsodium-wrappers-sumo';
import { CryptoError } from './errors.ts';

export { isZero, requireAd, requireKey, requireLength } from './sodium-checks.ts';
export { SODIUM_FUNCTIONS } from './sodium-names.ts';

let isReady = false;

/** Loads libsodium. Await once before calling any other function. */
export async function ready(): Promise<void> {
  await sodium.ready;
  isReady = true;
}

/** The loaded libsodium instance; throws not_ready before ready() resolves. */
export function lib(): typeof sodium {
  if (!isReady) throw new CryptoError('not_ready');
  return sodium;
}
