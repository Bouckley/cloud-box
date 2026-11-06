import vectors from '../../testdata/crypto-vectors.json';
import * as SecureStore from 'expo-secure-store';
import { phonePlatform } from './platform';

jest.mock('expo-secure-store', () => {
  const m = new Map<string, string>();
  return {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 7,
    getItemAsync: jest.fn(async (k: string) => m.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void m.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void m.delete(k)),
  };
});

const hex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));

describe('phonePlatform', () => {
  const p = phonePlatform(fetch);

  it('signs in with libsodium keys and has a secrets store', () => {
    expect(p.deviceKeys).toBe('sodium');
    expect(p.secrets).toBeDefined();
  });

  it('secrets round-trip as JSON through the Keychain, this device only', async () => {
    await p.secrets!.set('master', 'AAAA');
    await p.secrets!.set('device', { kind: 'sodium', deviceId: 'x', n: 1 });
    expect(await p.secrets!.get('master')).toBe('AAAA');
    expect(await p.secrets!.get('device')).toEqual({ kind: 'sodium', deviceId: 'x', n: 1 });
    expect(await p.secrets!.get('missing')).toBeUndefined();
    for (const call of (SecureStore.setItemAsync as jest.Mock).mock.calls) {
      expect(call[2]).toEqual({
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
      expect(call[0]).toMatch(/^[A-Za-z0-9._-]+$/);
    }
    await p.secrets!.delete('master');
    expect(await p.secrets!.get('master')).toBeUndefined();
  });

  it('keeps the store and the secrets apart', async () => {
    await p.store.set('k', 1);
    await p.secrets!.set('k', 2);
    expect(await p.store.get('k')).toBe(1);
    expect(await p.secrets!.get('k')).toBe(2);
  });

  it('deriveKek equals the kdf vector', async () => {
    const v = vectors.kdf[0]!;
    const key = await p.deriveKek(v.password, hex(v.salt), {
      opsLimit: v.opsLimit,
      memLimitBytes: v.memLimitBytes,
    });
    expect(key).toEqual(hex(v.key));
  });
});
