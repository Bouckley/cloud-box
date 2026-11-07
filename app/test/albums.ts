import type { CollectionView, ItemView, LibrarySnapshot } from '@cloudbox/core';

/** A snapshot whose maps a test can change. */
export type TestSnapshot = LibrarySnapshot & {
  items: Map<string, ItemView>;
  collections: Map<string, CollectionView>;
};
import { coll, photo } from './photos';

/** Photos root, Garden (2), Family (1 video), an empty album, a Trash item. */
export function library(extra: ItemView[] = []): TestSnapshot {
  const items = [
    photo('r1', '2026-10-01T10:00:00Z', { collectionId: 'root' }),
    photo('g1', '2026-10-02T10:00:00Z', { collectionId: 'garden' }),
    photo('g2', '2026-10-05T10:00:00Z', { collectionId: 'garden' }, { favourite: true }),
    photo('f1', '2026-09-01T10:00:00Z', { collectionId: 'family' }, { mime: 'video/mp4' }),
    photo('t1', '2026-09-02T10:00:00Z', {
      collectionId: 'garden',
      trashedAt: new Date('2026-10-10T00:00:00Z'),
    }),
    ...extra,
  ];
  return {
    collections: new Map([
      ['root', coll('root', 'album', { name: 'Photos', role: 'photos' })],
      ['garden', coll('garden', 'album', { name: 'Garden' })],
      ['family', coll('family', 'album', { name: 'Family' })],
      ['empty', coll('empty', 'album', { name: 'empty one' })],
      ['files', coll('files', 'folder', { name: 'Files', role: 'files' })],
    ]),
    items: new Map(items.map((i) => [i.id, i])),
    syncedAt: new Date(),
  };
}
