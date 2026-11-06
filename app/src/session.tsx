import { Box, ClientError, type PairLink, type Unlocked } from '@cloudbox/core';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { addressedFetch, BoxAddress } from './net/boxAddress';
import { phonePlatform, secureStore } from './platform';

/** Where the paired box answers and the certificate it must show (ADR 0011). */
export type BoxRecord = { addresses: string[]; certSha256: string; lastGood?: string };

type PhoneBox = Pick<Box, 'pair' | 'unlock' | 'resume' | 'forget'>;

/** The outside world, swappable in tests. */
export type SessionDeps = {
  readBox(): Promise<BoxRecord | undefined>;
  writeBox(r: BoxRecord): Promise<void>;
  deleteBox(): Promise<void>;
  connect(r: BoxRecord): PhoneBox;
};

export type SessionState = 'loading' | 'unpaired' | 'revoked' | 'unreachable' | 'ready';

type SessionValue = {
  state: SessionState;
  unlocked: Unlocked | null;
  /** Pairs with the link's code (once), unlocks with the password, saves the box. */
  pair(link: PairLink, password: string): Promise<void>;
  /** After 'unreachable': asks the box again. */
  retry(): void;
};

/** The device name the box shows for a phone; renamable later (Task 14). */
const DEVICE_NAME = 'iPhone';
const BOX_KEY = 'box';
// Core replaces the origin with each of the box's addresses in turn.
const ORIGIN = 'https://cloudbox.box';

function isRecord(v: unknown): v is BoxRecord {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    Array.isArray(r.addresses) &&
    r.addresses.length > 0 &&
    r.addresses.every((a) => typeof a === 'string') &&
    typeof r.certSha256 === 'string' &&
    (r.lastGood === undefined || typeof r.lastGood === 'string')
  );
}

export function phoneDeps(): SessionDeps {
  const secrets = secureStore('secret');
  const deps: SessionDeps = {
    async readBox() {
      const v = await secrets.get(BOX_KEY);
      return isRecord(v) ? v : undefined;
    },
    writeBox: (r) => secrets.set(BOX_KEY, r),
    deleteBox: () => secrets.delete(BOX_KEY),
    connect(r) {
      const addr = new BoxAddress(r.addresses, r.lastGood, (good) => {
        // Remembered so the next launch tries the address that answered first.
        void secrets.set(BOX_KEY, { ...r, lastGood: good }).catch(() => {});
      });
      const fetchImpl = addressedFetch(addr, { certSha256: r.certSha256 });
      return Box.connect(ORIGIN, phonePlatform(fetchImpl));
    },
  };
  return deps;
}

const SessionContext = createContext<SessionValue | null>(null);

/**
 * The phone's one session: on launch it resumes with the keys in the
 * Keychain (no password), or says the phone needs pairing, was revoked, or
 * can't reach the box. Pairing joins with the QR's code and unlocks once
 * with the password, after which the app opens straight in.
 */
export function SessionProvider({ children, deps }: { children: ReactNode; deps?: SessionDeps }) {
  const d = useMemo(() => deps ?? phoneDeps(), [deps]);
  const [state, setState] = useState<SessionState>('loading');
  const [unlocked, setUnlocked] = useState<Unlocked | null>(null);
  const [attempt, setAttempt] = useState(0);
  // A pairing whose password has not been accepted yet: the code is single
  // use, so trying the password again must not send the code again.
  const pending = useRef<{ code: string; box: PhoneBox } | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      const record = await d.readBox();
      if (!record) {
        if (live) setState('unpaired');
        return;
      }
      try {
        const u = await d.connect(record).resume();
        if (!live) return;
        setUnlocked(u);
        setState(u ? 'ready' : 'unpaired');
      } catch (e) {
        if (e instanceof ClientError && e.code === 'revoked') {
          // Core has already wiped the keys; the box's address goes too.
          await d.deleteBox();
          if (live) setState('revoked');
        } else if (live) {
          setState('unreachable');
        }
      }
    })();
    return () => {
      live = false;
    };
  }, [d, attempt]);

  const pair = useCallback(
    async (link: PairLink, password: string) => {
      let p = pending.current;
      if (p?.code !== link.code) {
        const record: BoxRecord = { addresses: link.addresses, certSha256: link.certSha256 };
        const box = d.connect(record);
        await box.pair(link.code, DEVICE_NAME);
        await d.writeBox(record);
        p = { code: link.code, box };
        pending.current = p;
      }
      const u = await p.box.unlock(password);
      pending.current = null;
      setUnlocked(u);
      setState('ready');
    },
    [d],
  );

  const retry = useCallback(() => {
    setState('loading');
    setAttempt((n) => n + 1);
  }, []);

  const value = useMemo(() => ({ state, unlocked, pair, retry }), [state, unlocked, pair, retry]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const s = useContext(SessionContext);
  if (!s) throw new Error('SessionProvider is missing.');
  return s;
}
