import { describe, expect, it } from 'vitest';
import { backupRow, codeGroups, storageParts, storageSegments, type Status } from '../src/index.ts';
import { coll, photo } from './photos.ts';

const status = (over: Partial<Status> = {}): Status =>
  ({
    safe: true,
    items: { total: 0, verified: 0, replicated: 0, notYetCopied: 0, trashed: 0 },
    devices: [],
    drives: [
      { role: 'main', present: true, sizeBytes: 1000, freeBytes: 400 },
      { role: 'backup', present: true, sizeBytes: 1000, freeBytes: 400 },
    ],
    lastCopyAt: null,
    warnings: [],
    ...over,
  }) as unknown as Status;

describe('storageParts', () => {
  it('adds up blob sizes by kind, folders as files, Trash included', () => {
    const items = [
      photo('p', null, {
        collectionId: 'root',
        blobs: { original: { id: 'a', size: 10 }, thumb: { id: 'b', size: 2 } },
      }),
      photo(
        'v',
        null,
        { collectionId: 'root', blobs: { original: { id: 'c', size: 30 } } },
        { mime: 'video/mp4' },
      ),
      photo('f', null, { collectionId: 'files', blobs: { original: { id: 'd', size: 5 } } }),
      photo('t', null, {
        collectionId: 'root',
        trashedAt: new Date(),
        blobs: { original: { id: 'e', size: 1 } },
      }),
    ];
    const s = {
      collections: new Map([
        ['root', coll('root', 'album', { role: 'photos' })],
        ['files', coll('files', 'folder', { role: 'files' })],
      ]),
      items: new Map(items.map((i) => [i.id, i])),
      syncedAt: new Date(),
    };
    expect(storageParts(s)).toEqual({ photos: 13, videos: 30, files: 5 });
  });
});

describe('storageSegments', () => {
  it('splits what is used, Other only past 1%, and says it all in one label', () => {
    const drive = { sizeBytes: 1_000_000, freeBytes: 400_000 };
    const r = storageSegments(drive, { photos: 300_000, videos: 200_000, files: 0 });
    expect(r.used).toBe(600_000);
    expect(r.segments.map((s) => [s.key, s.bytes])).toEqual([
      ['photos', 300_000],
      ['videos', 200_000],
      ['files', 0],
      ['other', 100_000],
    ]);
    expect(r.label).toMatch(/^Photos .+, videos .+, files .+, other .+, .+ free$/);
    const tidy = storageSegments(drive, { photos: 599_000, videos: 0, files: 0 });
    expect(tidy.segments.map((s) => s.key)).toEqual(['photos', 'videos', 'files']);
  });
});

describe('backupRow', () => {
  const now = new Date('2026-11-07T12:00:00Z');
  it('not connected, not copied yet, or when it last ran', () => {
    expect(backupRow(status({ warnings: [{ code: 'backup_missing' }] as never }), now)).toEqual({
      label: 'Backup copy',
      value: 'Not connected',
      tone: 'attention',
    });
    expect(backupRow(status(), now).value).toBe('Not copied yet');
    expect(backupRow(status({ lastCopyAt: '2026-11-07T11:00:00Z' }), now).value).toMatch(
      /^Updated /,
    );
  });
});

describe('codeGroups', () => {
  it('fours, to read out', () => {
    expect(codeGroups('ABCDEFGHIJ')).toEqual(['ABCD', 'EFGH', 'IJ']);
  });
});
