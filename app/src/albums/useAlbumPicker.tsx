import { albumAdder, pickerChoices, type ItemView, type Library } from '@cloudbox/core';
import { useState, type ReactElement } from 'react';
import type { Thumbs } from '../thumbs';
import { AlbumPicker } from '../ui/AlbumPicker';

type Open = {
  ids: string[];
  from?: string;
  choices: ReturnType<typeof pickerChoices>;
  /** One per picker, so a retry reuses an album it already made. */
  add: ReturnType<typeof albumAdder>;
};

/**
 * Add to album / Move to album, start to finish: the picker for some
 * photos, then "Added to Garden" (or "Moved to…" inside an album) in `said`.
 */
export function useAlbumPicker(
  library: Library | undefined,
  thumbs: Thumbs,
): {
  start: (items: ItemView[], from?: string) => void;
  sheet: ReactElement | null;
  said: string;
} {
  const [open, setOpen] = useState<Open | null>(null);
  const [said, setSaid] = useState('');

  const sheet =
    open && library ? (
      <AlbumPicker
        albums={open.choices.albums}
        count={open.ids.length}
        homes={open.choices.homes}
        onlyInPhotos={open.choices.onlyInPhotos}
        unmovable={open.choices.unmovable}
        {...(open.from === undefined ? {} : { from: open.from })}
        thumbs={thumbs}
        onAdd={async (target) => {
          const album = await open.add(open.ids, target);
          setSaid(`${open.from === undefined ? 'Added' : 'Moved'} to ${album.name}`);
        }}
        onClose={() => setOpen(null)}
      />
    ) : null;

  return {
    start: (items, from) => {
      if (!library || items.length === 0) return;
      setSaid('');
      const ids = items.map((i) => i.id);
      // Read once when it opens: the list should not shift under a finger.
      setOpen({
        ids,
        ...(from === undefined ? {} : { from }),
        choices: pickerChoices(library.snapshot(), ids, from),
        add: albumAdder(library),
      });
    },
    sheet,
    said,
  };
}
