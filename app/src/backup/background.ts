import { ClientError, type Unlocked } from '@cloudbox/core';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import type { BackupHandle, PhoneBox, SessionDeps } from '../session';
import type { BackupRunner } from './runner';

/** The background task's name (iOS: a BGTaskScheduler task). */
export const TASK = 'cloudbox-backup';

// iOS gives an app-refresh task about 30 s; stop between files before then.
const BUDGET_MS = 25_000;

// The runner of the session that is open, if any: a background pass while
// the app is alive uses it, rather than a second session on the same box.
let shared: BackupHandle | null = null;

export function setSharedRunner(r: BackupHandle | null) {
  shared = r;
}

async function onWifi(): Promise<boolean> {
  const Network = await import('expo-network');
  const s = await Network.getNetworkStateAsync();
  return s.type === Network.NetworkStateType.WIFI && s.isConnected === true;
}

/**
 * The phone's backup runner for an unlocked session: the Photos library,
 * the local index and the box's Photos. Loaded lazily, as SQLite and the
 * Photos library are only needed once the phone is paired.
 */
export async function makeRunner(
  u: Unlocked,
  box: PhoneBox,
  forget: () => Promise<void>,
): Promise<BackupRunner> {
  const [{ BackupIndex }, { listAssets, openAsset }, { phoneMedia }, { BackupRunner }] =
    await Promise.all([
      import('./index'),
      import('./assets'),
      import('./phoneMedia'),
      import('./runner'),
    ]);
  const runner = new BackupRunner({
    library: u.library,
    index: await BackupIndex.open(),
    assets: listAssets,
    open: openAsset,
    media: phoneMedia,
    onWifi,
    boxAnswers: async () => {
      try {
        await box.info();
        return true;
      } catch {
        return false;
      }
    },
    forget,
  });
  shared = runner;
  return runner;
}

const isRevoked = (e: unknown) => e instanceof ClientError && e.code === 'revoked';

/**
 * One overnight pass: resume with the Keychain's keys (no password), back
 * up until iOS's time is nearly up, and stop between files when it is.
 * Success unless the box revoked the phone.
 */
export async function backgroundPass(o: {
  deps: SessionDeps;
  now: () => number;
  onExpire: (fn: () => void) => { remove(): void };
}): Promise<BackgroundTask.BackgroundTaskResult> {
  const { deps } = o;
  const { Success, Failed } = BackgroundTask.BackgroundTaskResult;
  const forgetBox = async () => {
    shared = null;
    await deps.deleteBox().catch(() => {});
  };
  try {
    let handle = shared;
    if (!handle) {
      const record = await deps.readBox();
      if (!record || !deps.backup) return Success;
      if (!(await deps.autoBackup?.())) return Success;
      const box = deps.connect(record);
      const u = await box.resume();
      if (!u) return Success;
      handle = await deps.backup(u, box, () => box.forget());
    } else if (!(await deps.autoBackup?.())) {
      return Success;
    }
    const ac = new AbortController();
    const sub = o.onExpire(() => ac.abort());
    try {
      await handle.run({ deadline: o.now() + BUDGET_MS, signal: ac.signal });
    } finally {
      sub.remove();
    }
    return Success;
  } catch (e) {
    if (isRevoked(e)) {
      await forgetBox();
      return Failed;
    }
    // The box away or the Keychain busy: try again next time.
    return Success;
  }
}

/**
 * Defines and registers the task. Called at module scope of the root
 * layout: iOS may start the app in the background just to run it.
 */
export function registerBackupTask(deps: () => SessionDeps) {
  if (!TaskManager.isTaskDefined(TASK)) {
    TaskManager.defineTask(TASK, () =>
      backgroundPass({
        deps: deps(),
        now: Date.now,
        onExpire: (fn) => BackgroundTask.addExpirationListener(fn),
      }),
    );
  }
  void BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 }).catch(() => {});
}
