// Albums live in core, shared with the phone; the routes here are the web's.
import type { Scope } from '@cloudbox/core';

export {
  albumAdder,
  albumList,
  albumName,
  photoCountText as countText,
  parseScope,
  pickerChoices,
  scopeItems,
  scopeParam,
  videoCountText,
  type AlbumEntry,
  type AlbumHome,
  type AlbumTarget,
  type Scope,
} from '@cloudbox/core';

/** Where the viewer goes back to. */
export function scopeHome(scope: Scope): string {
  switch (scope.kind) {
    case 'all':
      return '/photos';
    case 'album':
      return `/albums/${scope.id}`;
    default:
      return `/albums/${scope.kind}`;
  }
}
