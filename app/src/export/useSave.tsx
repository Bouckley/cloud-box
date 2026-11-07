import { BoxError, type ExternalDrive, type ItemView, type Library } from '@cloudbox/core';
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { useSession } from '../session';
import { COPY as DELETE } from '../ui/DeleteSheet';
import { copyText, COPY, SaveSheet, saveText } from '../ui/SaveSheet';
import { addToPhotos, clearSaveTemp } from './addToPhotos';
import { saveToPhone } from './saveToPhone';

export type SaveDeps = {
  library: Pick<Library, 'readBlob'> | undefined;
  /** The box copies the items, still encrypted, onto its drive. */
  copyToDrive(ids: string[]): Promise<{ copied: number; skipped: number }>;
  /** The drive plugged into the box; null hides Save altogether. */
  drive: ExternalDrive | null;
};

/**
 * Save, start to finish (ADR 0013): the sheet (this iPhone, or the drive
 * plugged into the box), then the work, with a status line in `said`.
 */
export function useSave(d: SaveDeps): {
  start: (items: ItemView[]) => void;
  sheet: ReactElement | null;
  said: string;
} {
  const [chosen, setChosen] = useState<ItemView[] | null>(null);
  const [said, setSaid] = useState('');
  const { library, copyToDrive, drive } = d;

  // The drive pulled out while the sheet is open: nothing to choose.
  useEffect(() => {
    if (!drive) setChosen(null);
  }, [drive]);

  const run = useCallback(
    async (items: ItemView[], where: 'phone' | 'drive', name: string) => {
      try {
        if (where === 'phone') {
          if (!library) return;
          clearSaveTemp();
          const r = await saveToPhone(items, { library, addToPhotos }, (i, n) =>
            setSaid(COPY.saving(Math.min(i + 1, n), n)),
          );
          setSaid(saveText(r));
        } else {
          setSaid(COPY.copying(name));
          setSaid(copyText(await copyToDrive(items.map((i) => i.id)), name));
        }
      } catch (e) {
        setSaid(
          e instanceof BoxError && e.code === 'drive_missing' ? COPY.driveGone : DELETE.failed,
        );
      }
    },
    [library, copyToDrive],
  );

  const sheet =
    chosen && drive ? (
      <SaveSheet
        count={chosen.length}
        drive={drive.model}
        onChoose={(where) => {
          const items = chosen;
          setChosen(null);
          void run(items, where, drive.model);
        }}
        onClose={() => setChosen(null)}
      />
    ) : null;

  return {
    start: (items) => {
      setSaid('');
      if (items.length > 0 && drive) setChosen(items);
    },
    sheet,
    said,
  };
}

/** `useSave` over the session: its unlocked account and the box's drive. */
export function useSessionSave(library: Pick<Library, 'readBlob'> | undefined) {
  const { unlocked, boxDrive } = useSession();
  const copyToDrive = useCallback(
    async (ids: string[]) => {
      if (!unlocked) throw new Error('locked');
      return unlocked.copyToExternalDrive(ids);
    },
    [unlocked],
  );
  return useSave({ library, copyToDrive, drive: boxDrive });
}
