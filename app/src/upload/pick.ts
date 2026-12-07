import { isPlace, type Place } from '@cloudbox/core';
import { requireOptionalNativeModule } from 'expo';
import { Directory, File, Paths } from 'expo-file-system';
// Types only: the picker loads when Upload is tapped, and only once we know
// this app build has its native module (see `PickerMissing`).
import type { ImagePickerAsset } from 'expo-image-picker';
import { Asset } from 'expo-media-library';
import { fileAt, ownTemp, type OpenedAsset } from '../backup/assets';

/**
 * This app build was made before the picker was added, so it can't open
 * one: a newer build is needed. Loading the picker anyway would throw and,
 * in development, show a red error, so we check first.
 */
export class PickerMissing extends Error {
  constructor() {
    super('This app build has no photo picker');
    this.name = 'PickerMissing';
  }
}

const EXIF_DATE = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/;
const OFFSET = /^([+-])(\d{2}):(\d{2})$/;

/**
 * When the camera took the photo, from its EXIF: `DateTimeOriginal` is
 * the camera's local time, `OffsetTimeOriginal` (when there) its offset.
 */
export function exifDate(exif: Record<string, unknown> | null | undefined): number | null {
  const m = typeof exif?.DateTimeOriginal === 'string' && EXIF_DATE.exec(exif.DateTimeOriginal);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const off = typeof exif?.OffsetTimeOriginal === 'string' && OFFSET.exec(exif.OffsetTimeOriginal);
  if (off) {
    const mins = (Number(off[2]) * 60 + Number(off[3])) * (off[1] === '-' ? -1 : 1);
    return Date.UTC(y, mo - 1, d, h, mi, s) - mins * 60_000;
  }
  const t = new Date(y, mo - 1, d, h, mi, s).getTime();
  return Number.isNaN(t) ? null : t;
}

/**
 * Where the camera says it was taken, from its EXIF GPS (the picker
 * flattens `{GPS}` into `GPSLatitude`, `GPSLatitudeRef` and so on).
 */
export function exifPlace(exif: Record<string, unknown> | null | undefined): Place | null {
  const lat = exif?.GPSLatitude;
  const lon = exif?.GPSLongitude;
  if (typeof lat !== 'number' || typeof lon !== 'number') return null;
  const p = {
    lat: exif?.GPSLatitudeRef === 'S' ? -Math.abs(lat) : lat,
    lon: exif?.GPSLongitudeRef === 'W' ? -Math.abs(lon) : lon,
  };
  return isPlace(p) ? p : null;
}

/** Photos' own place for the asset, when this app may read it. */
async function libraryPlace(assetId: string | null | undefined): Promise<Place | null> {
  if (!assetId) return null;
  try {
    const l = await new Asset(assetId).getLocation();
    return l ? { lat: l.latitude, lon: l.longitude } : null;
  } catch {
    return null;
  }
}

/** Photos' own date for the asset, when this app may read it. */
async function libraryDate(assetId: string | null | undefined): Promise<number | null> {
  if (!assetId) return null;
  try {
    const t = await new Asset(assetId).getCreationTime();
    return t && t > 0 ? t : null;
  } catch {
    // Limited access, or not in the library: fall back to EXIF.
    return null;
  }
}

const base = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1);

// Picked copies still waiting to upload (or be cleaned up).
const inUse = new Set<string>();

/**
 * Deletes the picker's copies left by an upload the app didn't finish (it
 * was closed mid-way), except ones another upload still needs.
 */
function clearLeftovers() {
  try {
    const dir = new Directory(Paths.cache, 'ImagePicker');
    if (!dir.exists) return;
    for (const f of dir.list()) {
      if (f instanceof File && !inUse.has(f.uri)) f.delete();
    }
  } catch {
    // Best effort: iOS clears Caches in time.
  }
}

function remove(uri: string) {
  inUse.delete(uri);
  // Only the picker's copies in our container; never a file elsewhere.
  if (!ownTemp(uri)) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // Best effort: iOS clears Caches in time.
  }
}

async function opened(a: ImagePickerAsset): Promise<OpenedAsset> {
  const video = a.type === 'video';
  const takenAt = (await libraryDate(a.assetId)) ?? exifDate(a.exif);
  const place = (await libraryPlace(a.assetId)) ?? exifPlace(a.exif);
  const file = fileAt(a.uri, {
    place,
    name: a.fileName ?? base(a.uri),
    type: a.mimeType ?? null,
    lastModified: takenAt ?? 0,
    mediaType: video ? 'video' : 'photo',
    takenAt,
    width: a.width || null,
    height: a.height || null,
    durationMs: video && a.duration ? Math.round(a.duration) : null,
  });
  const paired = a.pairedVideoAsset;
  const live = paired
    ? fileAt(paired.uri, {
        name: paired.fileName ?? base(paired.uri),
        type: paired.mimeType ?? null,
        lastModified: takenAt ?? 0,
        mediaType: 'video',
        takenAt,
        place,
        width: null,
        height: null,
        durationMs: null,
      })
    : undefined;
  inUse.add(a.uri);
  if (paired) inUse.add(paired.uri);
  return {
    file,
    ...(live ? { live } : {}),
    async cleanup() {
      remove(a.uri);
      if (paired) remove(paired.uri);
    },
  };
}

/**
 * The iOS photo picker (Photos, Albums, search; no full library access
 * needed): many photos, videos and Live Photos at once, as they are in
 * Photos (edits applied, original format). Null when cancelled;
 * `unreadable` counts picked ones that couldn't be read.
 */
export async function pickPhotos(): Promise<{ files: OpenedAsset[]; unreadable: number } | null> {
  if (!requireOptionalNativeModule('ExponentImagePicker')) throw new PickerMissing();
  clearLeftovers();
  const { launchImageLibraryAsync, UIImagePickerPreferredAssetRepresentationMode } =
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy: see the import above
    require('expo-image-picker') as typeof import('expo-image-picker');
  const r = await launchImageLibraryAsync({
    mediaTypes: ['images', 'videos', 'livePhotos'],
    allowsMultipleSelection: true,
    selectionLimit: 0,
    orderedSelection: true,
    quality: 1,
    exif: true,
    // Originals kept only in iCloud are downloaded, as the backup does.
    shouldDownloadFromNetwork: true,
    preferredAssetRepresentationMode: UIImagePickerPreferredAssetRepresentationMode.Current,
  });
  if (r.canceled || !r.assets) return null;
  const files: OpenedAsset[] = [];
  let unreadable = 0;
  for (const a of r.assets) {
    try {
      files.push(await opened(a));
    } catch {
      unreadable++;
      remove(a.uri);
      if (a.pairedVideoAsset) remove(a.pairedVideoAsset.uri);
    }
  }
  return { files, unreadable };
}
