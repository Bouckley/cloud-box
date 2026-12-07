import { secureStore } from '../platform';

const settings = secureStore('settings');
const KEY = 'autoBackup';

/**
 * Whether this phone backs up by itself (on open, on return and overnight).
 * Off until chosen (the Auto backup screen asks after pairing).
 */
export async function autoBackup(): Promise<boolean> {
  const v = await settings.get(KEY);
  return v === true;
}

export async function setAutoBackup(on: boolean): Promise<void> {
  await settings.set(KEY, on);
}
