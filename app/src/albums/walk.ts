import {
  photoItems,
  scopeItems,
  type ItemView,
  type LibrarySnapshot,
  type Scope,
} from '@cloudbox/core';

/**
 * The photos the viewer walks: those in its scope when it opened. A photo
 * that leaves the scope while open (un-hearted in Favourites, moved out of
 * the album) stays until the viewer closes; one moved to Trash leaves.
 */
export function walkItems(
  snapshot: LibrarySnapshot,
  scope: Scope,
  opened: ReadonlySet<string> | null,
): { items: ItemView[]; ids: ReadonlySet<string> } {
  const ids = opened ?? new Set(scopeItems(snapshot, scope).map((i) => i.id));
  return { items: photoItems(snapshot).filter((i) => ids.has(i.id)), ids };
}
