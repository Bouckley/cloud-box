import { useCallback, useSyncExternalStore } from 'react';
import { useSession } from '../session';
import type { BackupState } from './runner';

const none = () => () => {};
const nothing = () => null;

/** Backup progress for screens (Backup page, banner); null until the phone is ready. */
export function useBackup(): BackupState | null {
  const { backup } = useSession();
  const subscribe = useCallback(
    (fn: () => void) => (backup ? backup.subscribe(fn) : none()),
    [backup],
  );
  const read = useCallback(() => (backup ? backup.state() : null), [backup]);
  return useSyncExternalStore(subscribe, backup ? read : nothing);
}
