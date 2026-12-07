import type { ItemView, Library } from '@cloudbox/core';
import { Directory, File, Paths } from 'expo-file-system';

/**
 * Where a Live Photo's motion waits while it plays: iOS's player only plays
 * a file. Decrypted bytes touch the phone's disk only while you hold the
 * photo (ADR 0016; scope ruling S4's temp exception, as for saving).
 */
export const LIVE_TEMP = `${Paths.cache.uri.replace(/\/+$/, '')}/cloudbox-live/`;

export type LiveClip = { uri: string; release(): void };

// The last few clips' bytes, in memory, so holding again doesn't download
// again. Like previews, they never reach the disk except while playing, and
// they belong to the unlocked library: locked or forgotten, they go with it.
const KEEP = 3;
const kept = new WeakMap<object, Map<string, Uint8Array>>();

let n = 0;

function remember(recent: Map<string, Uint8Array>, id: string, bytes: Uint8Array) {
  recent.delete(id);
  recent.set(id, bytes);
  while (recent.size > KEEP) recent.delete(recent.keys().next().value!);
}

/**
 * The Live Photo's motion as a file to play. `release` deletes the file;
 * call it when the hold ends or the viewer goes.
 */
export async function openLiveClip(
  item: ItemView,
  library: Pick<Library, 'readBlob'>,
): Promise<LiveClip> {
  let recent = kept.get(library);
  if (!recent) kept.set(library, (recent = new Map()));
  let bytes = recent.get(item.id);
  if (!bytes) {
    bytes = await library.readBlob(item, 'live');
    remember(recent, item.id, bytes);
  }
  const file = new File(LIVE_TEMP, `${Date.now()}-${n++}.mov`);
  try {
    file.create({ intermediates: true });
    await file.write(bytes);
  } catch (e) {
    remove(file);
    throw e;
  }
  return { uri: file.uri, release: () => remove(file) };
}

function remove(f: File) {
  try {
    if (f.exists) f.delete();
  } catch {
    // Gone already, or iOS clears Caches in time.
  }
}

/** Deletes every clip: when the viewer opens and closes, in case one was left. */
export function clearLiveTemp(): void {
  try {
    const dir = new Directory(LIVE_TEMP);
    if (dir.exists) dir.delete();
  } catch {
    // nothing to delete
  }
}
