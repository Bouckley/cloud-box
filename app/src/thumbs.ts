import type { ItemView, Library } from '@cloudbox/core';

/** Where thumbnails come from: core's Library (decrypts on the phone). */
export type ThumbSource = Pick<Library, 'readBlob'>;

export type Thumbs = {
  /** The thumbnail as a data URI, or null when there is none or it failed. */
  get(item: ItemView): Promise<string | null>;
  /** Already loaded, without loading. */
  peek(id: string): string | undefined;
  size(): number;
};

const MAX = 300;
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function base64(b: Uint8Array): string {
  let out = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i]! << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    out += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]!;
    out += i + 1 < b.length ? B64[(n >> 6) & 63]! : '=';
    out += i + 2 < b.length ? B64[n & 63]! : '=';
  }
  return out;
}

/**
 * Decrypted thumbnails (or the viewer's previews), in memory only (never
 * written to disk, S4): the last 300 used, as data URIs an Image can show. A thumbnail asked for
 * twice at once is fetched once.
 */
export function createThumbs(
  source: ThumbSource,
  max = MAX,
  role: 'thumb' | 'preview' = 'thumb',
): Thumbs {
  // A Map keeps insertion order: re-inserting on use makes it an LRU.
  const cache = new Map<string, string>();
  const loading = new Map<string, Promise<string | null>>();

  const remember = (id: string, uri: string) => {
    cache.delete(id);
    cache.set(id, uri);
    while (cache.size > max) cache.delete(cache.keys().next().value!);
  };

  return {
    peek(id) {
      return cache.get(id);
    },
    size() {
      return cache.size;
    },
    get(item) {
      const hit = cache.get(item.id);
      if (hit) {
        remember(item.id, hit);
        return Promise.resolve(hit);
      }
      const mime = role === 'thumb' ? item.meta?.thumbMime : item.meta?.previewMime;
      if (!item.blobs[role] || !mime) return Promise.resolve(null);
      let p = loading.get(item.id);
      if (!p) {
        p = source
          .readBlob(item, role)
          .then((bytes) => {
            const uri = `data:${mime};base64,${base64(bytes)}`;
            remember(item.id, uri);
            return uri;
          })
          .catch(() => null)
          .finally(() => loading.delete(item.id));
        loading.set(item.id, p);
      }
      return p;
    },
  };
}
