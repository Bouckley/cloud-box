// Runs every crypto vector through sodium.native.ts, the binding the phone
// uses, with react-native-libsodium replaced by a fake over
// libsodium-wrappers that keeps the real package's quirks (string-only AEAD
// associated data, ArrayBuffer arguments) and with the patched JSI calls
// (ADR 0011) faked the way the C++ patch implements them. The C++ itself is
// proved on device (the app's E2E crypto screen).
import { expect, it, vi } from 'vitest';
import { installFakeJsi } from './testing/fake-jsi.ts';
import { vectorSuite } from './vectors.suite.ts';

vi.mock('react-native-libsodium', async () => await import('./testing/fake-rn-libsodium.ts'));
vi.mock('./sodium.ts', async () => {
  await installFakeJsi();
  return await import('./sodium.native.ts');
});

vectorSuite('crypto-vectors.json through sodium.native.ts');

it('the modules above really ran on sodium.native.ts', async () => {
  const [used, native] = await Promise.all([import('./sodium.ts'), import('./sodium.native.ts')]);
  expect(used.lib).toBe(native.lib);
  expect(used.SODIUM_FUNCTIONS.every((n) => n in (native.lib() as object))).toBe(true);
});

it('refuses associated data react-native-libsodium would re-encode', async () => {
  const { aeadEncrypt } = await import('./aead.ts');
  const key = new Uint8Array(32).fill(7);
  expect(() => aeadEncrypt(key, new Uint8Array(1), new Uint8Array([0xc3, 0xa9]))).toThrow(
    'wrong length or type',
  );
});
