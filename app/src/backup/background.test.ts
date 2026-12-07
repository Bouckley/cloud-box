import { ClientError, type Unlocked } from '@cloudbox/core';
import { BackgroundTaskResult } from 'expo-background-task';
import type { BackupHandle, BoxRecord, SessionDeps } from '../session';
import { backgroundPass, setSharedRunner } from './background';

jest.mock('expo-background-task', () => ({
  BackgroundTaskResult: { Success: 1, Failed: 2 },
  registerTaskAsync: jest.fn(),
  addExpirationListener: jest.fn(),
}));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn(), isTaskDefined: jest.fn() }));

const RECORD: BoxRecord = { addresses: ['192.168.1.2:8443'], certSha256: 'a'.repeat(64) };
const UNLOCKED = { userId: 'u' } as unknown as Unlocked;

type RunOpts = { deadline?: number; signal?: AbortSignal };

function setup(o: { saved?: boolean; auto?: boolean; run?: (r: RunOpts) => Promise<unknown> }) {
  let record: BoxRecord | undefined = o.saved === false ? undefined : RECORD;
  const box = {
    resume: jest.fn(async () => UNLOCKED),
    forget: jest.fn(async () => {}),
  };
  const handle = {
    run: jest.fn(o.run ?? (async () => ({}))),
    state: jest.fn(),
    subscribe: jest.fn(),
  } as unknown as BackupHandle & { run: jest.Mock };
  const deps = {
    readBox: jest.fn(async () => record),
    writeBox: jest.fn(),
    deleteBox: jest.fn(async () => {
      record = undefined;
    }),
    connect: jest.fn(() => box),
    backup: jest.fn(async () => handle),
    autoBackup: jest.fn(async () => o.auto ?? true),
  } as unknown as SessionDeps & { connect: jest.Mock; backup: jest.Mock; deleteBox: jest.Mock };
  let expire: () => void = () => {};
  const removed = jest.fn();
  const onExpire = (fn: () => void) => {
    expire = fn;
    return { remove: removed };
  };
  return { deps, box, handle, onExpire, expire: () => expire(), removed, saved: () => record };
}

afterEach(() => setSharedRunner(null));

describe('backgroundPass', () => {
  it('no box saved: nothing to do', async () => {
    const t = setup({ saved: false });
    expect(await backgroundPass({ deps: t.deps, now: () => 0, onExpire: t.onExpire })).toBe(
      BackgroundTaskResult.Success,
    );
    expect(t.deps.connect).not.toHaveBeenCalled();
  });

  it('automatic backup off: nothing to do', async () => {
    const t = setup({ auto: false });
    await backgroundPass({ deps: t.deps, now: () => 0, onExpire: t.onExpire });
    expect(t.deps.connect).not.toHaveBeenCalled();
  });

  it('runs one pass for 25 s, and stops between files when iOS says time is up', async () => {
    let seen: RunOpts = {};
    const t = setup({
      run: async (r) => {
        seen = r;
        t.expire();
        return {};
      },
    });
    expect(await backgroundPass({ deps: t.deps, now: () => 1000, onExpire: t.onExpire })).toBe(
      BackgroundTaskResult.Success,
    );
    expect(t.box.resume).toHaveBeenCalled();
    expect(seen.deadline).toBe(26_000);
    expect(seen.signal!.aborted).toBe(true);
    expect(t.removed).toHaveBeenCalled();
  });

  it('a revoked phone forgets the box and reports failure', async () => {
    const t = setup({
      run: async () => {
        throw new ClientError('revoked');
      },
    });
    expect(await backgroundPass({ deps: t.deps, now: () => 0, onExpire: t.onExpire })).toBe(
      BackgroundTaskResult.Failed,
    );
    expect(t.saved()).toBeUndefined();
  });

  it('revoked found while resuming: the same', async () => {
    const t = setup({});
    t.box.resume.mockRejectedValue(new ClientError('revoked'));
    expect(await backgroundPass({ deps: t.deps, now: () => 0, onExpire: t.onExpire })).toBe(
      BackgroundTaskResult.Failed,
    );
    expect(t.saved()).toBeUndefined();
  });

  it('the box away is not a failure', async () => {
    const t = setup({});
    t.box.resume.mockRejectedValue(new ClientError('box_unreachable'));
    expect(await backgroundPass({ deps: t.deps, now: () => 0, onExpire: t.onExpire })).toBe(
      BackgroundTaskResult.Success,
    );
  });

  it("uses the open app's runner rather than a second session", async () => {
    const t = setup({});
    const other = setup({});
    setSharedRunner(other.handle);
    await backgroundPass({ deps: t.deps, now: () => 0, onExpire: t.onExpire });
    expect(t.deps.connect).not.toHaveBeenCalled();
    expect(other.handle.run).toHaveBeenCalledTimes(1);
  });
});
