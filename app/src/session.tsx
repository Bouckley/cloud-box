import {
  Box,
  ClientError,
  type BannerInput,
  type ExternalDrive,
  type PairLink,
  type Unlocked,
} from '@cloudbox/core';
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
import { AppState } from 'react-native';
import { autoBackup } from './backup/autoBackup';
import type { OpenedAsset } from './backup/assets';
import type { BackupRunner, PassResult, PickedProgress } from './backup/runner';
import { resetPlaceNames } from './places/placeName';
import { addressedFetch, BoxAddress } from './net/boxAddress';
import { phonePlatform, secureStore } from './platform';

/** Where the paired box answers and the certificate it must show (ADR 0011). */
export type BoxRecord = { addresses: string[]; certSha256: string; lastGood?: string };

export type PhoneBox = Pick<Box, 'pair' | 'unlock' | 'resume' | 'forget' | 'info'>;

/** The backup runner as the session and screens use it. */
export type BackupHandle = Pick<BackupRunner, 'run' | 'state' | 'subscribe'>;

/** The outside world, swappable in tests. */
export type SessionDeps = {
  readBox(): Promise<BoxRecord | undefined>;
  writeBox(r: BoxRecord): Promise<void>;
  deleteBox(): Promise<void>;
  connect(r: BoxRecord): PhoneBox;
  /** Makes the backup runner for an unlocked session (none in tests that don't ask). */
  backup?(u: Unlocked, box: PhoneBox, forget: () => Promise<void>): Promise<BackupHandle>;
  /** Whether this phone backs up by itself. */
  autoBackup?(): Promise<boolean>;
};

export type SessionState = 'loading' | 'unpaired' | 'revoked' | 'unreachable' | 'problem' | 'ready';

type SessionValue = {
  state: SessionState;
  unlocked: Unlocked | null;
  /** Pairs with the link's code (once), unlocks with the password, saves the box. */
  pair(link: PairLink, password: string): Promise<void>;
  /** After 'unreachable' or 'problem': asks the box again. */
  retry(): void;
  /** Backup progress and passes, once ready. */
  backup: BackupHandle | null;
  /** Starts a pass now (as when automatic backup is turned on). */
  backUpNow(): void;
  /**
   * Uploads the photos picked in the iOS photo picker, whether or not
   * automatic backup is on; after any pass already running.
   */
  uploadPicked(files: OpenedAsset[], onProgress?: (p: PickedProgress) => void): Promise<PassResult>;
  /** The safety banner's input: the box's status, asked every 30 s while open. */
  banner: BannerInput;
  /** Asks the box for its status now (pull to refresh). */
  refreshStatus(): Promise<void>;
  /**
   * A drive plugged into the box (not its own two), asked with the status;
   * null when there is none or the box is out of reach. Save shows only
   * while there is one (ADR 0013).
   */
  boxDrive: ExternalDrive | null;
  /** Where the box answers and its certificate, for the Add a device QR. */
  boxInfo(): Promise<{ addresses: string[]; certSha256: string }>;
  /** Revokes this phone on the box, forgets its keys and the box: pairing shows. */
  removeThisPhone(): Promise<void>;
};

const STATUS_EVERY_MS = 30_000;
const CHECKING: BannerInput = { kind: 'checking' };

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
    async backup(u, box, forget) {
      // Loaded on first use: the backup modules pull in SQLite and Photos.
      const { makeRunner } = await import('./backup/background');
      return makeRunner(u, box, forget);
    },
    autoBackup: () => autoBackup(),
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
  // Place names come from decrypted data: with the keys gone, they go too.
  useEffect(() => {
    if (!unlocked) resetPlaceNames();
  }, [unlocked]);
  const [attempt, setAttempt] = useState(0);
  // A pairing whose password has not been accepted yet: the code is single
  // use, so trying the password again must not send the code again.
  const pending = useRef<{ code: string; box: PhoneBox } | null>(null);
  // One pairing at a time: a second Connect while one is on its way shares it.
  const inFlight = useRef<Promise<void> | null>(null);
  const current = useRef<SessionState>(state);
  current.current = state;
  // The box this session talks to, its backup runner, and the running pass.
  const boxRef = useRef<PhoneBox | null>(null);
  const [backup, setBackup] = useState<BackupHandle | null>(null);
  const handle = useRef<BackupHandle | null>(null);
  const pass = useRef<AbortController | null>(null);

  useEffect(() => {
    let live = true;
    const show = (s: SessionState) => {
      if (live) setState(s);
    };
    void (async () => {
      try {
        const record = await d.readBox();
        if (!record) return show('unpaired');
        const box = d.connect(record);
        const u = await box.resume();
        if (!live) return;
        boxRef.current = box;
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
      boxRef.current = p.box;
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

  // The box revoked this phone while backing up: the runner has forgotten
  // the keys; the box's address goes too, and pairing shows.
  const revoked = useCallback(async () => {
    pass.current?.abort();
    await d.deleteBox().catch(() => {});
    handle.current = null;
    setBackup(null);
    setUnlocked(null);
    setState('revoked');
  }, [d]);

  const runPass = useCallback(
    (h: BackupHandle) => {
      // A pass already running is shared, and keeps its own stop signal.
      if (!pass.current || pass.current.signal.aborted) pass.current = new AbortController();
      h.run({ signal: pass.current.signal }).catch((e: unknown) => {
        if (e instanceof ClientError && e.code === 'revoked') void revoked();
      });
    },
    [revoked],
  );

  useEffect(() => {
    const box = boxRef.current;
    if (state !== 'ready' || !unlocked || !box || !d.backup) return;
    let live = true;
    const auto = () => d.autoBackup?.() ?? Promise.resolve(false);
    void (async () => {
      const h = await d.backup!(unlocked, box, () => box.forget());
      if (!live) return;
      handle.current = h;
      setBackup(h);
      if ((await auto()) && live) runPass(h);
    })().catch(() => {});
    // Back up on every return to the foreground; stop between files when
    // the app goes to the background (the overnight task carries on).
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') {
        pass.current?.abort();
      } else if (s === 'active') {
        void auto().then((on) => {
          if (on && live && handle.current) runPass(handle.current);
        });
      }
    });
    return () => {
      live = false;
      sub.remove();
      pass.current?.abort();
    };
  }, [state, unlocked, d, runPass]);

  // The box's status for the banner: on open, every 30 s while the app is
  // in front, and at once on return (doc 12: the app polls, no live events).
  const [banner, setBanner] = useState<BannerInput>(CHECKING);
  const [boxDrive, setBoxDrive] = useState<ExternalDrive | null>(null);
  const poll = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    setBanner(CHECKING);
    setBoxDrive(null);
    if (state !== 'ready' || !unlocked) return;
    let live = true;
    let timer: ReturnType<typeof setInterval> | null = null;
    const pollDrive = async () => {
      try {
        const drive = await unlocked.externalDrive();
        if (live) setBoxDrive(drive);
      } catch {
        if (live) setBoxDrive(null);
      }
    };
    poll.current = async () => {
      void pollDrive();
      try {
        const status = await unlocked.status();
        if (live) setBanner({ kind: 'status', status });
      } catch (e) {
        if (!live) return;
        if (e instanceof ClientError && e.code === 'revoked') void revoked();
        else setBanner({ kind: 'unreachable' });
      }
    };
    const startPolling = () => {
      void poll.current();
      timer ??= setInterval(() => void poll.current(), STATUS_EVERY_MS);
    };
    const stopPolling = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    startPolling();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') startPolling();
      else if (s === 'background') stopPolling();
    });
    return () => {
      live = false;
      stopPolling();
      sub.remove();
      poll.current = async () => {};
    };
  }, [state, unlocked, revoked]);

  const refreshStatus = useCallback(() => poll.current(), []);

  const boxInfo = useCallback(async () => {
    if (!boxRef.current) throw new ClientError('not_paired');
    return boxRef.current.info();
  }, []);

  const removeThisPhone = useCallback(async () => {
    if (!unlocked || !boxRef.current) return;
    await unlocked.revokeDevice(unlocked.deviceId);
    await boxRef.current.forget().catch(() => {});
    await revoked();
  }, [unlocked, revoked]);

  const backUpNow = useCallback(() => {
    if (handle.current) runPass(handle.current);
  }, [runPass]);

  const uploadPicked = useCallback(
    async (files: OpenedAsset[], onProgress?: (p: PickedProgress) => void) => {
      const h = handle.current;
      if (!h) {
        for (const f of files) await f.cleanup().catch(() => {});
        throw new ClientError('not_paired');
      }
      // Stops between files when the app goes to the background, as a pass does.
      if (!pass.current || pass.current.signal.aborted) pass.current = new AbortController();
      try {
        return await h.run({
          files,
          signal: pass.current.signal,
          ...(onProgress ? { onProgress } : {}),
        });
      } catch (e) {
        if (e instanceof ClientError && e.code === 'revoked') void revoked();
        throw e;
      }
    },
    [revoked],
  );

  const retry = useCallback(() => {
    setState('loading');
    setAttempt((n) => n + 1);
  }, []);

  const value = useMemo(
    () => ({
      state,
      unlocked,
      pair,
      retry,
      backup,
      backUpNow,
      uploadPicked,
      banner,
      refreshStatus,
      boxDrive,
      boxInfo,
      removeThisPhone,
    }),
    [
      state,
      unlocked,
      pair,
      retry,
      backup,
      backUpNow,
      uploadPicked,
      banner,
      refreshStatus,
      boxDrive,
      boxInfo,
      removeThisPhone,
    ],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const s = useContext(SessionContext);
  if (!s) throw new Error('SessionProvider is missing.');
  return s;
}
