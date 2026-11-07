import type { Library, LibrarySnapshot } from '@cloudbox/core';
import { useEffect, useSyncExternalStore } from 'react';
import { useSession } from './session';
import { createThumbs, type Thumbs } from './thumbs';

type Caches = { thumbs: Thumbs; previews: Thumbs };

// One set of in-memory caches per unlocked library; dropped with it.
const caches = new WeakMap<Library, Caches>();

function cachesFor(library: Library): Caches {
  let c = caches.get(library);
  if (!c) {
    // Previews are big (2048 px): only a few, for swiping either way.
    c = { thumbs: createThumbs(library), previews: createThumbs(library, 5, 'preview') };
    caches.set(library, c);
  }
  return c;
}

const none = () => () => {};
const nothing = () => null;

/**
 * The unlocked library, its snapshot (null until the first sync) and the
 * memory-only thumbnail caches. Syncs once when first used.
 */
export function useLibrary():
  ({ library: Library; snapshot: LibrarySnapshot | null } & Caches) | null {
  const { unlocked } = useSession();
  const library = unlocked?.library ?? null;
  const snapshot = useSyncExternalStore(
    library ? (fn) => library.subscribe(fn) : none,
    library ? () => library.snapshot() : nothing,
  );
  useEffect(() => {
    if (library && !library.snapshot().syncedAt) void library.sync().catch(() => {});
  }, [library]);
  if (!library) return null;
  return { library, snapshot: snapshot?.syncedAt ? snapshot : null, ...cachesFor(library) };
}

/** Whether the box's backup copy is working (for the viewer's Safe line). */
/**
 * Whether the box's backup drive is there right now, asked fresh (the
 * banner can be 30 s old). Removal needs this as well as `replicated`: an
 * item stays replicated while its drive is unplugged. False when the box
 * can't be asked.
 */
export async function backupPresentNow(u: {
  status: () => Promise<import('@cloudbox/core').Status>;
}): Promise<boolean> {
  try {
    const s = await u.status();
    return (
      s.drives.some((d) => d.role === 'backup') &&
      !s.warnings.some((w) => w.code === 'backup_missing')
    );
  } catch {
    return false;
  }
}

export function backupOk(banner: import('@cloudbox/core').BannerInput): boolean {
  return (
    banner.kind === 'status' && !banner.status.warnings.some((w) => w.code === 'backup_missing')
  );
}
