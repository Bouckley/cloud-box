import { autoBackup, setAutoBackup } from './autoBackup';

jest.mock('expo-secure-store', () => {
  const m = new Map<string, string>();
  return {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 7,
    getItemAsync: jest.fn(async (k: string) => m.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void m.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void m.delete(k)),
    mockClear: () => m.clear(),
  };
});
const store = jest.requireMock('expo-secure-store');

beforeEach(() => store.mockClear());

describe('autoBackup', () => {
  it('is off until chosen', async () => {
    expect(await autoBackup()).toBe(false);
  });

  it('the phone remembers the choice', async () => {
    await setAutoBackup(true);
    expect(await autoBackup()).toBe(true);
    await setAutoBackup(false);
    expect(await autoBackup()).toBe(false);
    expect(store.setItemAsync).toHaveBeenLastCalledWith(
      'cloudbox.settings.autoBackup',
      'false',
      expect.anything(),
    );
  });
});
