// The Box screen's sums and words, shared by the web app and the phone.
import type { Status } from './account.ts';
import { bytesText, sinceText } from './format.ts';
import type { LibrarySnapshot } from './library.ts';

export type StorageParts = { photos: number; videos: number; files: number };

/**
 * What the library takes, by kind, from the encrypted blob sizes the index
 * already holds: worked out on the device, so the box never learns which of
 * its blobs are photos, videos or papers. Trash counts too (it still takes
 * space until it is purged).
 */
export function storageParts(snapshot: LibrarySnapshot): StorageParts {
  const parts: StorageParts = { photos: 0, videos: 0, files: 0 };
  for (const item of snapshot.items.values()) {
    const size = Object.values(item.blobs).reduce((n, b) => n + (b?.size ?? 0), 0);
    if (snapshot.collections.get(item.collectionId)?.kind === 'folder') parts.files += size;
    else if (item.meta?.mime.startsWith('video/')) parts.videos += size;
    else parts.photos += size;
  }
  return parts;
}

export type StorageSegment = {
  key: 'photos' | 'videos' | 'files' | 'other';
  label: string;
  bytes: number;
};

/**
 * The main drive's bar: what is used, split by kind. Space the library
 * doesn't account for (the box's own files, blobs not yet in the index) is
 * `Other` once it passes 1% of what is used, so the bar adds up. `label`
 * says it all for a screen reader.
 */
export function storageSegments(
  drive: { sizeBytes: number; freeBytes: number },
  parts: StorageParts,
): { used: number; segments: StorageSegment[]; label: string } {
  const used = Math.max(0, drive.sizeBytes - drive.freeBytes);
  const known = parts.photos + parts.videos + parts.files;
  const other = Math.max(0, used - known);
  const segments: StorageSegment[] = [
    { key: 'photos', label: 'Photos', bytes: parts.photos },
    { key: 'videos', label: 'Videos', bytes: parts.videos },
    { key: 'files', label: 'Files', bytes: parts.files },
    ...(other > used * 0.01 ? [{ key: 'other' as const, label: 'Other', bytes: other }] : []),
  ];
  const label = [
    ...segments.map((s, i) => `${i === 0 ? s.label : s.label.toLowerCase()} ${bytesText(s.bytes)}`),
    `${bytesText(drive.freeBytes)} free`,
  ].join(', ');
  return { used, segments, label };
}

export type CopyRow = { label: string; value: string; tone: 'ok' | 'quiet' | 'attention' };

/**
 * The backup copy's row: when it last ran, or what is wrong. (The main
 * drive is only ever `Connected`: the box can't yet tell a healthy drive
 * from a failing one, M4.)
 */
export function backupRow(status: Status, now: Date): CopyRow {
  const missing =
    status.warnings.some((w) => w.code === 'backup_missing') ||
    !status.drives.some((d) => d.role === 'backup');
  if (missing) return { label: 'Backup copy', value: 'Not connected', tone: 'attention' };
  if (!status.lastCopyAt) return { label: 'Backup copy', value: 'Not copied yet', tone: 'quiet' };
  return {
    label: 'Backup copy',
    value: `Updated ${sinceText(new Date(status.lastCopyAt), now)}`,
    tone: 'ok',
  };
}

/** "ABCD EFGH IJKL …": a pairing code easier to read out and type. */
export const codeGroups = (code: string) => code.match(/.{1,4}/g) ?? [code];
