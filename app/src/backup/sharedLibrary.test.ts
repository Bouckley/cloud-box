import { sharedLibrary, setSharedLibrary } from './sharedLibrary';

jest.mock('expo-secure-store', () => {
  const m = new Map<string, string>();
  return {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 7,
    getItemAsync: jest.fn(async (k: string) => m.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void m.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void m.delete(k)),
  };
});

describe('sharedLibrary', () => {
  it('unknown until answered, then remembered', async () => {
    expect(await sharedLibrary()).toBeNull();
    await setSharedLibrary(false);
    expect(await sharedLibrary()).toBe(false);
    await setSharedLibrary(true);
    expect(await sharedLibrary()).toBe(true);
  });
});
