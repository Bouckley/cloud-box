import type { Place, SourceFile } from '@cloudbox/core';
import { File, Paths } from 'expo-file-system';
import {
  Asset,
  AssetField,
  AssetUriVersion,
  MediaSubtype,
  MediaType,
  Query,
} from 'expo-media-library';

/** A photo or video in the phone's library, as listed (no file read yet). */
export type PhoneAsset = {
  id: string;
  mediaType: 'photo' | 'video';
  creationTime: number;
  modificationTime: number;
  isFavorite: boolean;
  isLivePhoto: boolean;
  width: number | null;
  height: number | null;
  durationMs: number | null;
};

/** A SourceFile over a file on the phone, with what phoneMedia needs. */
export type PhoneSourceFile = SourceFile & {
  uri: string;
  mediaType: 'photo' | 'video';
  /** Epoch ms, or null when the library has no date. */
  takenAt: number | null;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  /** Where it was taken, when Photos knows (ItemMeta.place). */
  place?: Place | null;
};

export type OpenedAsset = {
  file: PhoneSourceFile;
  /** A Live Photo's paired video (ADR 0012). */
  live?: PhoneSourceFile;
  /** Deletes the temporary copies made to read it. */
  cleanup(): Promise<void>;
};

const PAGE = 200;

/** Every photo and video, newest first, read 200 at a time. */
export async function* listAssets(): AsyncIterable<PhoneAsset> {
  for (let offset = 0; ; offset += PAGE) {
    const page = await new Query()
      .within(AssetField.MEDIA_TYPE, [MediaType.IMAGE, MediaType.VIDEO])
      .orderBy({ key: AssetField.CREATION_TIME, ascending: false })
      .limit(PAGE)
      .offset(offset)
      .exeForMetadata();
    for (const m of page) {
      const modified = m.modificationTime ?? m.creationTime ?? 0;
      yield {
        id: m.id,
        mediaType: m.mediaType === MediaType.VIDEO ? 'video' : 'photo',
        creationTime: m.creationTime ?? modified,
        modificationTime: modified,
        isFavorite: m.isFavorite,
        isLivePhoto: m.mediaSubtypes?.includes(MediaSubtype.LIVE_PHOTO) ?? false,
        width: m.width,
        height: m.height,
        durationMs: m.duration === null ? null : Math.round(m.duration * 1000),
      };
    }
    if (page.length < PAGE) return;
  }
}

/**
 * One phone asset as it is now (when it last changed, as listAssets reports
 * it), or null when it's no longer on the phone.
 */
export async function phoneAssetNow(id: string): Promise<{ modificationTime: number } | null> {
  try {
    const a = new Asset(id);
    const created = await a.getCreationTime();
    const modified = await a.getModificationTime();
    return { modificationTime: modified ?? created ?? 0 };
  } catch {
    return null;
  }
}

const MIME: Record<string, string> = {
  heic: 'image/heic',
  heif: 'image/heif',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  dng: 'image/x-adobe-dng',
  mov: 'video/quicktime',
  mp4: 'video/mp4',
  m4v: 'video/x-m4v',
};

export const extension = (uri: string) => {
  const name = uri.slice(uri.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot + 1);
};

/** The photo's own name with the extension of the file actually read. */
function nameFor(filename: string, uri: string): string {
  const ext = extension(uri);
  const dot = filename.lastIndexOf('.');
  const stem = dot < 0 ? filename : filename.slice(0, dot);
  return ext ? `${stem}.${ext}` : filename;
}

// The app's own container (Library/Caches → its root): temp copies made for
// us live here. A file anywhere else, such as one in the Photos library,
// is never deleted.
export function ownTemp(uri: string): boolean {
  const root = Paths.cache.uri.replace(/Library\/Caches\/?$/, '');
  return uri.startsWith(`${root}tmp/`) || uri.startsWith(Paths.cache.uri);
}

/** A file on the phone to upload, read in slices as core asks. */
export function fileAt(
  uri: string,
  o: Omit<PhoneSourceFile, 'uri' | 'size' | 'type' | 'slice'> & { type?: string | null },
): PhoneSourceFile {
  const f = new File(uri);
  const size = f.size;
  return {
    ...o,
    type: MIME[extension(uri).toLowerCase()] ?? o.type ?? 'application/octet-stream',
    size,
    uri,
    async slice(start, end) {
      const h = f.open();
      try {
        h.offset = start;
        return await h.readBytes(Math.max(0, Math.min(end, size) - start));
      } finally {
        h.close();
      }
    },
  };
}

function sourceFile(
  uri: string,
  name: string,
  a: PhoneAsset,
  mediaType: 'photo' | 'video',
  place: Place | null,
): PhoneSourceFile {
  return fileAt(uri, {
    name,
    place,
    lastModified: a.modificationTime,
    mediaType,
    takenAt: a.creationTime > 0 ? a.creationTime : null,
    width: mediaType === a.mediaType ? a.width : null,
    height: mediaType === a.mediaType ? a.height : null,
    durationMs: mediaType === a.mediaType ? a.durationMs : null,
  });
}

/** Where Photos says it was taken; null when unknown or not allowed. */
async function placeOf(asset: Asset): Promise<Place | null> {
  try {
    const l = await asset.getLocation();
    return l ? { lat: l.latitude, lon: l.longitude } : null;
  } catch {
    return null;
  }
}

/**
 * Opens a library item to read. Photos fetches the original from iCloud if
 * it isn't on the phone, and gives the photo as it looks now (edits
 * applied); a Live Photo's video comes as a second file.
 */
export async function openAsset(a: PhoneAsset): Promise<OpenedAsset> {
  const asset = new Asset(a.id);
  const temps: string[] = [];
  const cleanup = async () => {
    for (const uri of temps.splice(0)) {
      try {
        const f = new File(uri);
        if (f.exists) f.delete();
      } catch {
        // Best effort: the OS clears tmp/ in time.
      }
    }
  };
  try {
    const uri = await asset.getUri({ version: AssetUriVersion.CURRENT });
    if (ownTemp(uri)) temps.push(uri);
    const filename = await asset.getFilename();
    const place = await placeOf(asset);
    const file = sourceFile(uri, nameFor(filename, uri), a, a.mediaType, place);
    let live: PhoneSourceFile | undefined;
    if (a.isLivePhoto) {
      const v = await asset.getLivePhotoVideoUri();
      if (v) {
        if (ownTemp(v)) temps.push(v);
        live = sourceFile(v, nameFor(filename, v), a, 'video', place);
      }
    }
    return { file, ...(live ? { live } : {}), cleanup };
  } catch (e) {
    await cleanup();
    throw e;
  }
}

/**
 * Deletes phone assets through iOS's own prompt (they go to Recently
 * Deleted). False when the person declines or iOS refuses.
 */
export async function deletePhoneAssets(ids: string[]): Promise<boolean> {
  try {
    await Asset.delete(ids.map((id) => new Asset(id)));
    return true;
  } catch {
    return false;
  }
}
