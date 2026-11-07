import type { ItemView } from '@cloudbox/core';
import { useEffect, useState } from 'react';
import type { Thumbs } from '../thumbs';

/** An item's decrypted thumbnail, from memory at once if it's there; null until it arrives. */
export function useThumb(item: ItemView | null, thumbs: Thumbs): string | null {
  const [got, setGot] = useState<{ id: string; uri: string } | null>(null);
  const id = item?.id ?? null;
  const peeked = id ? (thumbs.peek(id) ?? null) : null;
  useEffect(() => {
    if (!item || peeked) return;
    let live = true;
    void thumbs.get(item).then((uri) => {
      if (live && uri) setGot({ id: item.id, uri });
    });
    return () => {
      live = false;
    };
  }, [item, thumbs, peeked]);
  return peeked ?? (got && got.id === id ? got.uri : null);
}
