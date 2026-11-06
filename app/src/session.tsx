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

export type SessionState = 'loading' | 'unpaired' | 'revoked' | 'unreachable' | 'problem' | 'ready';

type SessionValue = {
  state: SessionState;
  unlocked: Unlocked | null;
  /** Pairs with the link's code (once), unlocks with the password, saves the box. */
  pair(link: PairLink, password: string): Promise<void>;
  /** After 'unreachable' or 'problem': asks the box again. */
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

function sameBox(a: BoxRecord, b: BoxRecord): boolean {
  return (
    a.certSha256 === b.certSha256 &&
    a.addresses.length === b.addresses.length &&
    a.addresses.every((x, i) => x === b.addresses[i])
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
        // Remembered so the next launch tries the address that answered
        // first, but only while the saved box is still this one: a pairing
        // the box hasn't accepted yet (or refused), or a connection to a box
        // since replaced, must never change which box and certificate the
        // phone trusts.
        void (async () => {
          const saved = await deps.readBox();
          if (saved && sameBox(saved, r)) await secrets.set(BOX_KEY, { ...saved, lastGood: good });
        })().catch(() => {});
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
  // One pairing at a time: a second Connect while one is on its way shares it.
  const inFlight = useRef<Promise<void> | null>(null);
  const current = useRef<SessionState>(state);
  current.current = state;

  useEffect(() => {
    let live = true;
    const show = (s: SessionState) => {
      if (live) setState(s);
    };
    void (async () => {
      try {
        const record = await d.readBox();
        if (!record) return show('unpaired');
        const u = await d.connect(record).resume();
        if (!live) return;
        setUnlocked(u);
        show(u ? 'ready' : 'unpaired');
      } catch (e) {
        if (e instanceof ClientError && e.code === 'revoked') {
          // Core has already wiped the keys; the box's address goes too. If
          // the Keychain won't forget it, the next launch asks the box again
          // and hears "revoked" again.
          await d.deleteBox().catch(() => {});
          show('revoked');
        } else if (e instanceof ClientError && e.code === 'box_unreachable') {
          show('unreachable');
        } else {
          // The Keychain failed, or the box answered with an error: not a
          // Wi-Fi problem, and never a blank screen.
          show('problem');
        }
      }
    })();
    return () => {
      live = false;
    };
  }, [d, attempt]);

  const pairOnce = useCallback(
    async (link: PairLink, password: string) => {
      // A pair link never replaces a pairing that works: only an unpaired
      // or revoked phone pairs.
      if (current.current !== 'unpaired' && current.current !== 'revoked') {
        throw new Error('This phone is already paired.');
      }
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

  const pair = useCallback(
    (link: PairLink, password: string) => {
      if (!inFlight.current) {
        inFlight.current = pairOnce(link, password).finally(() => {
          inFlight.current = null;
        });
      }
      return inFlight.current;
    },
    [pairOnce],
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
