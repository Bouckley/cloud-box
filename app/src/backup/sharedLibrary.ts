import { secureStore } from '../platform';

const settings = secureStore('settings');
const KEY = 'sharedLibrary';

/**
 * Whether this phone's owner uses an iCloud Shared Library (iOS can't tell
 * apps which photos are in one). Null until asked: nothing is removed from
 * the phone until the answer is no (owner ruling, M3 Task 11).
 */
export async function sharedLibrary(): Promise<boolean | null> {
  const v = await settings.get(KEY);
  return typeof v === 'boolean' ? v : null;
}

export async function setSharedLibrary(uses: boolean): Promise<void> {
  await settings.set(KEY, uses);
}
