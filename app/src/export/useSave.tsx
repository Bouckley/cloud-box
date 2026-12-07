import { BoxError, type ExternalDrive, type ItemView, type Library } from '@cloudbox/core';
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { useSession } from '../session';
import { COPY as DELETE } from '../ui/DeleteSheet';
import { copyText, COPY, SaveSheet, saveText } from '../ui/SaveSheet';
import { addToPhotos, clearSaveTemp } from './addToPhotos';
import { saveToPhone } from './saveToPhone';

export type SaveDeps = {
  library: Pick<Library, 'readBlob'> | undefined;
  /** The box copies the items, still encrypted, onto its drive. */
  copyToDrive(ids: string[]): Promise<{ copied: number; skipped: number }>;
  /** The drive plugged into the box; null saves straight to this iPhone. */
  drive: ExternalDrive | null;
};

/** How long the viewer's Download shows its check mark. */
export const SAVED_MS = 1500;

/**
 * Where a Download is: `saving`, `saved` (everything went; for SAVED_MS),
 * `problem` (some or all didn't: `said` says what), or null.
 */
export type SavePhase = 'saving' | 'saved' | 'problem' | null;

/**
 * Download, start to finish (ADR 0013): with a drive plugged into the box,
 * the sheet (this iPhone, or the drive); without one, straight to this
 * iPhone. Then the work, with a status line in `said`.
 */
export function useSave(d: SaveDeps): {
  start: (items: ItemView[]) => void;
  sheet: ReactElement | null;
  said: string;
  phase: SavePhase;
} {
  const [chosen, setChosen] = useState<ItemView[] | null>(null);
  const [said, setSaid] = useState('');
  const [phase, setPhase] = useState<SavePhase>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const finish = useCallback((ok: boolean) => {
    if (timer.current) clearTimeout(timer.current);
    setPhase(ok ? 'saved' : 'problem');
    if (ok) timer.current = setTimeout(() => setPhase(null), SAVED_MS);
  }, []);
  const { library, copyToDrive, drive } = d;

  // The drive pulled out while the sheet is open: nothing to choose.
  useEffect(() => {
    if (!drive) setChosen(null);
  }, [drive]);

  const run = useCallback(
    async (items: ItemView[], where: 'phone' | 'drive', name: string) => {
      setPhase('saving');
      try {
        if (where === 'phone') {
          if (!library) {
            setPhase(null);
            return;
          }
          clearSaveTemp();
          const r = await saveToPhone(items, { library, addToPhotos }, (i, n) =>
            setSaid(COPY.saving(Math.min(i + 1, n), n)),
          );
          setSaid(saveText(r));
          finish(r.failed === 0 && r.tooBig === 0 && r.saved > 0);
        } else {
          setSaid(COPY.copying(name));
          const r = await copyToDrive(items.map((i) => i.id));
          setSaid(copyText(r, name));
          finish(r.skipped === 0 && r.copied > 0);
        }
      } catch (e) {
        setSaid(
          e instanceof BoxError && e.code === 'drive_missing' ? COPY.driveGone : DELETE.failed,
        );
        finish(false);
      }
    },
    [library, copyToDrive, finish],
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
      setPhase(null);
      if (items.length === 0) return;
      if (drive) setChosen(items);
      else void run(items, 'phone', '');
    },
    sheet,
    said,
    phase,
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
