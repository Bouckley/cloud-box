import { Directory, File, Paths } from 'expo-file-system';
import { Asset } from 'expo-media-library';

/**
 * Where a photo being saved to the iPhone waits for Photos to take it: the
 * one place besides uploads where decrypted bytes touch the phone's disk,
 * and only for that moment (ADR 0013; scope ruling S4's temp exception).
 */
export const SAVE_TEMP = `${Paths.cache.uri.replace(/\/+$/, '')}/cloudbox-save/`;

let n = 0;

/** The last part of a name, never a path; a plain fallback when it's empty. */
const safeName = (name: string) => name.split(/[/\\]/).pop()?.replace(/^\.+/, '') || 'photo';

/**
 * Adds a decrypted photo or video to the iPhone's Photos: writes it to a
 * temporary file under its own name (Photos keeps the name and reads the
 * type from it), hands that to Photos, then deletes it, whatever Photos said.
 */
export async function addToPhotos(name: string, bytes: Uint8Array): Promise<void> {
  const file = new File(SAVE_TEMP, `${Date.now()}-${n++}`, safeName(name));
  try {
    file.create({ intermediates: true });
    await file.write(bytes);
    await Asset.create(file.uri);
  } finally {
    clearSaveTemp();
  }
}

/**
 * Deletes everything waiting in the save folder: after each save, and
 * before a run, in case a save was cut short (the app closed mid-way).
 */
export function clearSaveTemp(): void {
  try {
    const dir = new Directory(SAVE_TEMP);
    if (dir.exists) dir.delete();
  } catch {
    // nothing to delete
  }
}
