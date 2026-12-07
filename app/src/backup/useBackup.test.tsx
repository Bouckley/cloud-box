import { act, renderHook } from '@testing-library/react-native';
import type { BackupState } from './runner';
import { useBackup } from './useBackup';

const mockSession: { backup: unknown } = { backup: null };
jest.mock('../session', () => ({ useSession: () => mockSession }));

function fakeRunner() {
  let s: BackupState = { total: 3, done: 1, counted: true, waiting: null, running: true };
  const fns = new Set<() => void>();
  return {
    state: () => s,
    subscribe: (fn: () => void) => {
      fns.add(fn);
      return () => fns.delete(fn);
    },
    run: jest.fn(),
    set(next: Partial<BackupState>) {
      s = { ...s, ...next };
      fns.forEach((f) => f());
    },
    listeners: fns,
  };
}

describe('useBackup', () => {
  it('not ready yet: nothing to show', async () => {
    mockSession.backup = null;
    const { result } = await renderHook(() => useBackup());
    expect(result.current).toBeNull();
  });

  it("follows the runner's progress, and lets go on unmount", async () => {
    const r = fakeRunner();
    mockSession.backup = r;
    const { result, unmount } = await renderHook(() => useBackup());
    expect(result.current).toEqual({
      total: 3,
      done: 1,
      counted: true,
      waiting: null,
      running: true,
    });
    await act(async () => r.set({ done: 2 }));
    expect(result.current?.done).toBe(2);
    await unmount();
    expect(r.listeners.size).toBe(0);
  });
});
