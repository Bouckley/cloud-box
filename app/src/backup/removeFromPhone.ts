import type { ItemView, Library } from '@cloudbox/core';
import type { BackupIndex, Row } from './index';

/** A phone photo as it is now: enough to notice an edit since its backup. */
export type PhoneNow = { modificationTime: number };

export type RemoveDeps = {
  library: Pick<Library, 'sync' | 'snapshot' | 'trash'>;
  index: Pick<BackupIndex, 'allByItem' | 'markNever'>;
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
  /**
   * Whether the box's backup drive is there now, asked fresh (its status).
   * An item stays `replicated` when the drive is unplugged: its copy
   * exists, but not where the box can reach it.
   */
  backupPresent: () => Promise<boolean>;
  /** The phone asset now, or null if it's gone from the phone. */
  phoneAsset: (assetId: string) => Promise<PhoneNow | null>;
};

/** Why "Remove from iPhone and iCloud" can't be offered (M3 Copy table). */
export type NotRemovable = 'not_replicated' | 'not_on_phone' | 'shared';

/**
 * The one rule for taking a photo off the phone (Remove from iPhone and
 * Free up space): the box holds all of it on the backup copy. Backed up
 * from this phone with nothing missing (a Live Photo's motion), not edited
 * since, its item `replicated` and not in Trash, the backup drive present
 * now, and not in a Shared Library. Null when it may go.
 */
export function whyKept(
  row: Row,
  phone: PhoneNow | null,
  item: ItemView | undefined,
  backupPresent: boolean,
): NotRemovable | null {
  if (!phone) return 'not_on_phone';
  if (row.shared === true) return 'shared';
  if (row.state !== 'uploaded' || row.lastError !== null) return 'not_replicated';
  if (row.modifiedAt !== phone.modificationTime) return 'not_replicated';
  if (!item || item.trashedAt || item.state !== 'replicated') return 'not_replicated';
  if (!backupPresent) return 'not_replicated';
  return null;
}

type Removable = {
  /** Items with at least one phone copy that may go. */
  removable: string[];
  /** Those phone copies. */
  assetIds: string[];
  reason: NotRemovable | 'ask_shared' | null;
};

async function check(
  itemIds: string[],
  d: Pick<RemoveDeps, 'library' | 'index' | 'sharedLibrary' | 'backupPresent' | 'phoneAsset'>,
): Promise<Removable> {
  const items = d.library.snapshot().items;
  const backup = await d.backupPresent().catch(() => false);
  const removable: string[] = [];
  const assetIds: string[] = [];
  let reason: NotRemovable | null = null;
  for (const id of itemIds) {
    const rows = await d.index.allByItem(id);
    let any = false;
    let why: NotRemovable | null = rows.length === 0 ? 'not_on_phone' : null;
    for (const row of rows) {
      const w =
        d.sharedLibrary === true
          ? 'shared'
          : whyKept(row, await d.phoneAsset(row.assetId), items.get(id), backup);
      if (w === null) {
        assetIds.push(row.assetId);
        any = true;
      } else if (why === null || why === 'not_on_phone') {
        why = w;
      }
    }
    if (any) removable.push(id);
    else reason ??= why ?? 'not_on_phone';
  }
  if (removable.length === 0) return { removable, assetIds, reason: reason ?? 'not_on_phone' };
  return { removable, assetIds, reason: d.sharedLibrary === null ? 'ask_shared' : null };
}

/**
 * Which of these items can come off the iPhone now (see whyKept).
 * `ask_shared` means removable once the owner says they don't use a Shared
 * Library.
 */
export async function removability(
  itemIds: string[],
  d: Pick<RemoveDeps, 'library' | 'index' | 'sharedLibrary' | 'backupPresent' | 'phoneAsset'>,
): Promise<{ removable: string[]; reason: NotRemovable | 'ask_shared' | null }> {
  const { removable, reason } = await check(itemIds, d);
  return { removable, reason };
}

/**
 * Removes photos from the iPhone (and iCloud) that are safe on the box:
 * checked against a fresh sync and the box's status just before iOS's own
 * prompt. Nothing changes if the prompt is declined (reason null: the
 * person chose), or if the recheck refuses (reason says why), or until the
 * Shared Library question is answered "no".
 */
export async function removeFromPhone(
  itemIds: string[],
  d: RemoveDeps,
): Promise<{ removed: number; kept: number; reason: NotRemovable | null }> {
  await d.library.sync();
  const { removable, assetIds, reason } = await check(itemIds, d);
  if (reason === 'ask_shared') return { removed: 0, kept: itemIds.length, reason: 'shared' };
  if (removable.length === 0) return { removed: 0, kept: itemIds.length, reason };
  if (!(await d.deleteAssets(assetIds))) return { removed: 0, kept: itemIds.length, reason: null };
  return { removed: removable.length, kept: itemIds.length - removable.length, reason };
}

/**
 * Moves items to Trash on the box, then deletes their phone copies (iOS
 * asks), and marks every one `never` so backup doesn't bring it back, even
 * if the phone copy stays. Trashing twice is harmless on the box, so a
 * retry after a failure here finishes the job.
 */
export async function moveToTrash(itemIds: string[], d: RemoveDeps): Promise<void> {
  await d.library.trash(itemIds);
  const assets: string[] = [];
  for (const id of itemIds) {
    for (const row of await d.index.allByItem(id)) {
      await d.index.markNever(row.assetId);
      assets.push(row.assetId);
    }
  }
  if (assets.length > 0) await d.deleteAssets(assets).catch(() => false);
}
