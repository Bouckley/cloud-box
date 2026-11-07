import type { Library } from '@cloudbox/core';
// Types only: no Expo native modules here, so this runs anywhere.
import type { PhoneAsset } from './assets';
import type { BackupIndex } from './index';
import { whyKept } from './removeFromPhone';

/** Photos from the last 30 days stay on the phone (spec, Free up space). */
export const KEEP_DAYS = 30;
const DAY_MS = 86_400_000;

export type FreeUpDeps = {
  library: Pick<Library, 'sync' | 'snapshot'>;
  index: Pick<BackupIndex, 'all'>;
  /** The phone's library as it is now: dates and Favourites come from here, never the index. */
  assets: () => AsyncIterable<PhoneAsset>;
  /** iOS's own prompt; false when the person declines. */
  deleteAssets: (assetIds: string[]) => Promise<boolean>;
  /** The answer to "Do you use an iCloud Shared Library?"; null = not asked. */
  sharedLibrary: boolean | null;
  /** The box's backup drive is there now (removeFromPhone's RemoveDeps). */
  backupPresent: () => Promise<boolean>;
};

export type FreeUpPlan = { assetIds: string[]; count: number };

/**
 * Which phone photos can go: those removeFromPhone's whyKept allows (all of
 * it on the backup copy, drive present now, not edited since, not shared),
 * that are also not a Favourite (on the phone or the box) and older than
 * 30 days. Syncs first.
 */
async function removable(now: Date, d: FreeUpDeps): Promise<string[]> {
  await d.library.sync();
  const items = d.library.snapshot().items;
  const backup = await d.backupPresent().catch(() => false);
  if (!backup) return [];
  const rows = new Map((await d.index.all()).map((r) => [r.assetId, r]));
  const cutoff = now.getTime() - KEEP_DAYS * DAY_MS;
  const ids: string[] = [];
  for await (const a of d.assets()) {
    const row = rows.get(a.id);
    if (!row?.itemId || row.favourite || a.isFavorite) continue;
    if (!(a.creationTime < cutoff)) continue;
    const item = items.get(row.itemId);
    if (item?.meta?.favourite) continue;
    if (whyKept(row, a, item, backup) === null) ids.push(a.id);
  }
  return ids;
}

export async function planFreeUp(now: Date, d: FreeUpDeps): Promise<FreeUpPlan> {
  const assetIds = await removable(now, d);
  return { assetIds, count: assetIds.length };
}

/**
 * Removes the plan's photos that still pass every rule after a fresh sync
 * (a photo whose backup copy went away since the plan was shown stays), and
 * never one the plan didn't show. Nothing is removed until the owner has
 * said they don't use a Shared Library, or if iOS's prompt is declined.
 */
export async function freeUp(
  plan: FreeUpPlan,
  now: Date,
  d: FreeUpDeps,
): Promise<{ removed: number; kept: number }> {
  const shown = new Set(plan.assetIds);
  if (d.sharedLibrary !== false || shown.size === 0) return { removed: 0, kept: shown.size };
  const still = (await removable(now, d)).filter((id) => shown.has(id));
  if (still.length === 0 || !(await d.deleteAssets(still))) {
    return { removed: 0, kept: shown.size };
  }
  return { removed: still.length, kept: shown.size - still.length };
}
