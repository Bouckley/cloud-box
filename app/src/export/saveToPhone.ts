import type { ItemView, Library } from '@cloudbox/core';

/**
 * Above this, a photo or video isn't saved from the phone: the pinned
 * connection holds a whole blob in memory (ADR 0013).
 */
export const MAX_ON_PHONE = 2 ** 30;

export type SaveResult = {
  saved: number;
  /** Unreadable, or a read or a save to Photos that failed. */
  failed: number;
  tooBig: number;
};

export type SaveToPhoneDeps = {
  library: Pick<Library, 'readBlob'>;
  /** Adds a decrypted file to the iPhone's Photos (see `addToPhotos`). */
  addToPhotos(name: string, bytes: Uint8Array): Promise<void>;
};

/**
 * Decrypts each photo's original on the phone and adds it to the iPhone's
 * Photos under its own name. A Live Photo saves its still: Photos can't
 * be handed the pair from here, and the motion stays on the box. One
 * photo failing doesn't stop the rest.
 */
export async function saveToPhone(
  items: ItemView[],
  d: SaveToPhoneDeps,
  onProgress?: (done: number, total: number) => void,
): Promise<SaveResult> {
  const r: SaveResult = { saved: 0, failed: 0, tooBig: 0 };
  onProgress?.(0, items.length);
  for (const [i, item] of items.entries()) {
    if (!item.meta || !item.blobs.original) {
      r.failed++;
    } else if (item.blobs.original.size > MAX_ON_PHONE) {
      r.tooBig++;
    } else {
      try {
        await d.addToPhotos(item.meta.name, await d.library.readBlob(item, 'original'));
        r.saved++;
      } catch {
        r.failed++;
      }
    }
    onProgress?.(i + 1, items.length);
  }
  return r;
}
