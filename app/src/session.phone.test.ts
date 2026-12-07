import { BoxError } from '@cloudbox/core';
import type { NativeRequest } from '../modules/cloudbox-native';
import { phoneDeps, type BoxRecord } from './session';

// The real phone wiring (core Box, addressedFetch, the Keychain store) over
// an in-memory Keychain and a native layer that answers like a box that
// refuses the code.

jest.mock('expo-secure-store', () => {
  const m = new Map<string, string>();
  return {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 7,
    getItemAsync: jest.fn(async (k: string) => m.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void m.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void m.delete(k)),
  };
});

const mockCalls: NativeRequest[] = [];
jest.mock('../modules/cloudbox-native', () => ({
  request: jest.fn(async (r: NativeRequest) => {
    mockCalls.push(r);
    return {
      status: 401,
      headers: { 'content-type': 'application/json' },
      body: new TextEncoder().encode(
        JSON.stringify({ code: 'unauthorized', message: 'm', action: 'a' }),
      ),
    };
  }),
}));

const CODE = 'Q2xvdWRCb3gtcGFpcmluZy1jb2RlXzEyMzQ1Njc4OWE';
const HOME: BoxRecord = { addresses: ['192.168.1.2:8443'], certSha256: 'a'.repeat(64) };
const OTHER: BoxRecord = { addresses: ['203.0.113.9:443'], certSha256: 'b'.repeat(64) };

// Lets the fire-and-forget Keychain write (if any) land before reading.
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  mockCalls.length = 0;
});

describe('phoneDeps', () => {
  it('a refused pair leaves the stored box record unchanged', async () => {
    const d = phoneDeps();
    await d.writeBox(HOME);

    await expect(d.connect(OTHER).pair(CODE, 'iPhone')).rejects.toBeInstanceOf(BoxError);
    await settle();

    expect(mockCalls[0]!.url.startsWith('https://203.0.113.9:443/')).toBe(true);
    expect(await d.readBox()).toEqual(HOME);
  });

  it("an old connection doesn't write its box back over a newer pairing", async () => {
    const d = phoneDeps();
    await d.writeBox(OTHER);
    const old = d.connect(OTHER);
    await d.writeBox(HOME);

    await expect(old.pair(CODE, 'iPhone')).rejects.toBeInstanceOf(BoxError);
    await settle();

    expect(await d.readBox()).toEqual(HOME);
  });

  it('remembers which address answered, for the saved box', async () => {
    const d = phoneDeps();
    const two = { ...HOME, addresses: ['192.168.1.2:8443', 'cloudbox.local:8443'] };
    await d.writeBox(two);

    await expect(d.connect(two).pair(CODE, 'iPhone')).rejects.toBeInstanceOf(BoxError);
    await settle();

    expect(await d.readBox()).toEqual({ ...two, lastGood: '192.168.1.2:8443' });
  });
});
