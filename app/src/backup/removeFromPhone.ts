import type { Library } from '@cloudbox/core';
import type { BackupIndex } from './index';

export type RemoveDeps = {
  library: Pick<Library, 'sync' | 'snapshot' | 'trash'>;
  index: Pick<BackupIndex, 'byItem' | 'markNever'>;
  /**
   * Deletes phone assets through iOS's own prompt (into Recently Deleted).
   * False when the person declines.
   */
  deleteAssets: (assetIds: string[]) => Promise<boolean>;
  /**
   * The owner's answer to "Do you use an iCloud Shared Library?" (iOS can't
   * tell apps which photos are shared): true, false, or null if not asked.
   */
  sharedLibrary: boolean | null;
};

/** Why "Remove from iPhone and iCloud" can't be offered (M3 Copy table). */
export type NotRemovable = 'not_replicated' | 'not_on_phone' | 'shared';

/**
 * Which of these items can come off the iPhone: on the backup copy
 * (`replicated`), on this phone, and not in a Shared Library. `ask_shared`
 * means removable once the owner says they don't use a Shared Library.
 */
export async function removability(
  itemIds: string[],
  d: Pick<RemoveDeps, 'library' | 'index' | 'sharedLibrary'>,
): Promise<{ removable: string[]; reason: NotRemovable | 'ask_shared' | null }> {
  const snapshot = d.library.snapshot();
  const removable: string[] = [];
  let reason: NotRemovable | null = null;
  for (const id of itemIds) {
    const row = await d.index.byItem(id);
    if (!row) reason ??= 'not_on_phone';
    else if (snapshot.items.get(id)?.state !== 'replicated') reason ??= 'not_replicated';
    else if (row.shared === true || d.sharedLibrary === true) reason ??= 'shared';
    else removable.push(id);
  }
  if (removable.length === 0) return { removable, reason: reason ?? 'not_on_phone' };
  return { removable, reason: d.sharedLibrary === null ? 'ask_shared' : null };
}

/**
 * Removes photos from the iPhone (and iCloud) that are safe on the box:
 * checked against a fresh sync just before iOS's own prompt. Nothing
 * changes if the prompt is declined, or if the Shared Library question
 * hasn't been answered "no".
 */
export async function removeFromPhone(
  itemIds: string[],
  d: RemoveDeps,
): Promise<{ removed: number; kept: number }> {
  await d.library.sync();
  const { removable, reason } = await removability(itemIds, d);
  if (reason === 'ask_shared' || removable.length === 0) {
    return { removed: 0, kept: itemIds.length };
  }
  const assets: string[] = [];
  for (const id of removable) {
    const row = await d.index.byItem(id);
    if (row) assets.push(row.assetId);
  }
  if (!(await d.deleteAssets(assets))) return { removed: 0, kept: itemIds.length };
  return { removed: removable.length, kept: itemIds.length - removable.length };
}

/**
 * Moves items to Trash on the box, then deletes their phone copies (iOS
 * asks), and marks every one `never` so backup doesn't bring it back, even
 * if the phone copy stays.
 */
export async function moveToTrash(itemIds: string[], d: RemoveDeps): Promise<void> {
  await d.library.trash(itemIds);
  const assets: string[] = [];
  for (const id of itemIds) {
    const row = await d.index.byItem(id);
    if (!row) continue;
    await d.index.markNever(row.assetId);
    assets.push(row.assetId);
  }
  if (assets.length > 0) await d.deleteAssets(assets).catch(() => false);
}
