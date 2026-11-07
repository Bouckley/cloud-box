import { numberText, type ItemView } from '@cloudbox/core';
import { useState, type ReactElement } from 'react';
import { DeleteSheet } from '../ui/DeleteSheet';
import {
  moveToTrash,
  removability,
  removeFromPhone,
  type NotRemovable,
  type RemoveDeps,
} from './removeFromPhone';
import { setSharedLibrary } from './sharedLibrary';

const photos = (n: number) => (n === 1 ? '1 photo' : `${numberText(n)} photos`);

type Open = { ids: string[]; kept: number; reason: NotRemovable | 'ask_shared' | null };

/**
 * Delete for chosen photos (the select bar): the phone's delete sheet for
 * all of them, then "Removed 3 photos from this iPhone." or "Moved 3
 * photos to Trash." in `said`. Of several, those that can come off the
 * iPhone do; the sheet says how many stay.
 */
export function useDelete(deps: () => Promise<RemoveDeps>): {
  start: (items: ItemView[]) => Promise<void>;
  sheet: ReactElement | null;
  said: string;
} {
  const [open, setOpen] = useState<Open | null>(null);
  const [said, setSaid] = useState('');

  const sheet = open ? (
    <DeleteSheet
      count={open.ids.length}
      kept={open.kept}
      reason={open.reason}
      onRemove={async () => {
        const r = await removeFromPhone(open.ids, await deps());
        if (r.removed === 0) return r.reason;
        setSaid(`Removed ${photos(r.removed)} from this iPhone.`);
        return null;
      }}
      onTrash={async () => {
        await moveToTrash(open.ids, await deps());
        setSaid(`Moved ${photos(open.ids.length)} to Trash.`);
      }}
      onAnswerShared={setSharedLibrary}
      onClose={() => setOpen(null)}
    />
  ) : null;

  return {
    start: async (items) => {
      if (items.length === 0) return;
      setSaid('');
      const ids = items.map((i) => i.id);
      try {
        const { removable, reason } = await removability(ids, await deps());
        const some = removable.length > 0;
        setOpen({
          ids,
          kept: some ? ids.length - removable.length : 0,
          reason: some && reason !== 'ask_shared' ? null : reason,
        });
      } catch {
        setOpen({ ids, kept: 0, reason: 'not_on_phone' });
      }
    },
    sheet,
    said,
  };
}
