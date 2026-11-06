import type { Mode } from '@/theme/tokens';
import { secureStore } from '../platform';

const settings = secureStore('settings');
const KEY = 'autoBackup';

/**
 * Whether this phone backs up by itself (on open, on return and overnight).
 * Until chosen: on in simple mode, off in full mode.
 */
export async function autoBackup(mode: Mode): Promise<boolean> {
  const v = await settings.get(KEY);
  return typeof v === 'boolean' ? v : mode === 'simple';
}

export async function setAutoBackup(on: boolean): Promise<void> {
  await settings.set(KEY, on);
}
