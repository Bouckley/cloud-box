import type { KeyValueStore } from '@cloudbox/core';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Mode } from '@/theme/tokens';
import { secureStore } from './platform';

const KEY = 'mode';
let settings: KeyValueStore | null = null;
// Made on first use, so tests that never touch it never load the Keychain.
const defaultStore = () => (settings ??= secureStore('settings'));

/** Full or simple mode, per phone. Full until a helper turns simple mode on. */
export async function readMode(store: KeyValueStore = defaultStore()): Promise<Mode> {
  return (await store.get(KEY)) === 'simple' ? 'simple' : 'full';
}

export async function writeMode(mode: Mode, store: KeyValueStore = defaultStore()): Promise<void> {
  await store.set(KEY, mode);
}

export type Tab = 'photos' | 'albums' | 'box';

/** Simple mode is Photos and Albums only (doc 12); Box needs full mode. */
export function tabsFor(mode: Mode): Tab[] {
  return mode === 'simple' ? ['photos', 'albums'] : ['photos', 'albums', 'box'];
}

type ModeValue = { mode: Mode; setMode: (m: Mode) => Promise<void> };

const ModeContext = createContext<ModeValue>({ mode: 'full', setMode: async () => {} });

/** Reads the mode once, and lets helper settings or Box change it for every screen. */
export function ModeProvider({ store, children }: { store?: KeyValueStore; children: ReactNode }) {
  const [mode, setState] = useState<Mode>('full');
  useEffect(() => {
    let live = true;
    void readMode(store)
      .then((m) => live && setState(m))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [store]);
  const setMode = useCallback(
    async (m: Mode) => {
      await writeMode(m, store);
      setState(m);
    },
    [store],
  );
  const value = useMemo(() => ({ mode, setMode }), [mode, setMode]);
  return <ModeContext.Provider value={value}>{children}</ModeContext.Provider>;
}

export function useMode(): ModeValue {
  return useContext(ModeContext);
}
