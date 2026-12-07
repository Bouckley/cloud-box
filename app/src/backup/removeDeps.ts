import type { Library, Unlocked } from '@cloudbox/core';
import { backupPresentNow } from '../library';
import { deletePhoneAssets, phoneAssetNow } from './assets';
import { BackupIndex } from './index';
import type { RemoveDeps } from './removeFromPhone';
import { sharedLibrary } from './sharedLibrary';

/** The real phone, index and box behind removing photos (viewer, select bar). */
export async function phoneRemoveDeps(
  library: Library,
  unlocked: Unlocked | null,
): Promise<RemoveDeps> {
  return {
    library,
    index: await BackupIndex.open(),
    deleteAssets: deletePhoneAssets,
    sharedLibrary: await sharedLibrary(),
    backupPresent: async () => (unlocked ? backupPresentNow(unlocked) : false),
    phoneAsset: phoneAssetNow,
  };
}
