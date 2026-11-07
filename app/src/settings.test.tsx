import type { KeyValueStore } from '@cloudbox/core';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { ModeProvider, readMode, tabsFor, useMode, writeMode } from './settings';

function memory(): KeyValueStore & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    data,
    async get(k) {
      return data.get(k);
    },
    async set(k, v) {
      data.set(k, v);
    },
    async delete(k) {
      data.delete(k);
    },
  };
}

describe('mode', () => {
  it('is full until chosen, and remembers simple', async () => {
    const store = memory();
    expect(await readMode(store)).toBe('full');
    await writeMode('simple', store);
    expect(store.data.get('mode')).toBe('simple');
    expect(await readMode(store)).toBe('simple');
  });

  it('switching to simple mode hides Box', () => {
    expect(tabsFor('full')).toEqual(['photos', 'albums', 'box']);
    expect(tabsFor('simple')).toEqual(['photos', 'albums']);
  });

  it('useMode reads it once and changes it for every screen', async () => {
    const store = memory();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <ModeProvider store={store}>{children}</ModeProvider>
    );
    const { result } = await renderHook(() => useMode(), { wrapper });
    await waitFor(() => expect(result.current.mode).toBe('full'));
    await act(async () => result.current.setMode('simple'));
    expect(result.current.mode).toBe('simple');
    expect(store.data.get('mode')).toBe('simple');
  });
});
