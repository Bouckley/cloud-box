import { useCallback, useState } from 'react';
import type { OpenedAsset } from '../backup/assets';
import type { BackupState, PassResult, PickedProgress } from '../backup/runner';
import { useLibrary } from '../library';
import { useSession } from '../session';
import { PickerMissing, pickPhotos } from './pick';

// Phone wording (owner request, 2026-11-07; ADR 0015).
export const COPY = {
  button: 'Upload',
  row: 'Upload photos',
  /** `at` is the file going up now, from 1. */
  uploading: (at: number, n: number) =>
    n === 1 ? 'Uploading 1 photo…' : `Uploading ${at.toLocaleString()} of ${n.toLocaleString()}…`,
  noPicker: "Couldn't open your photos. Try again.",
  needsUpdate:
    'This version of Cloud Box can’t upload photos. Install the latest version, then try again.',
};

function photos(n: number) {
  return n === 1 ? '1 photo' : `${n.toLocaleString()} photos`;
}

/** What happened to the picked photos, in one or two sentences. */
export function uploadText(
  r: PassResult | null,
  picked: number,
  unreadable: number,
  waiting: BackupState['waiting'],
): string {
  if (!r)
    return picked === 1 ? "Couldn't upload it. Try again." : "Couldn't upload them. Try again.";
  const parts: string[] = [];
  if (r.uploaded > 0) {
    parts.push(`Uploaded ${photos(r.uploaded)} to your box.`);
    if (r.skipped > 0)
      parts.push(
        `${r.skipped.toLocaleString()} ${r.skipped === 1 ? 'was' : 'were'} already there.`,
      );
  } else if (r.skipped > 0 && r.failed === 0 && !r.stoppedEarly) {
    parts.push(r.skipped === 1 ? "It's already on your box." : "They're already on your box.");
  }
  if (r.failed > 0) parts.push(`Couldn't upload ${photos(r.failed)}. Try again.`);
  if (unreadable > 0) parts.push(`Couldn't read ${photos(unreadable)} from this iPhone.`);
  if (r.stoppedEarly) {
    parts.push(
      waiting === 'wifi'
        ? 'Connect to your home Wi-Fi, then try again.'
        : waiting === 'box'
          ? "Can't reach your box. Try again."
          : 'Stopped before finishing. Try again.',
    );
  }
  return parts.join(' ');
}

export type UploadDeps = {
  pick: () => Promise<{ files: OpenedAsset[]; unreadable: number } | null>;
  upload: (files: OpenedAsset[], onProgress: (p: PickedProgress) => void) => Promise<PassResult>;
  /** Why the runner was waiting when a pass stopped early. */
  waiting: () => BackupState['waiting'];
};

/**
 * Upload, start to finish: the iOS photo picker, then the upload, with a
 * status line in `said` and, while it runs, `progress` from 0 to 1.
 */
export function useUpload(d: UploadDeps): {
  start: () => void;
  said: string;
  busy: boolean;
  progress: number | null;
} {
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const { pick, upload, waiting } = d;

  const start = useCallback(async () => {
    setSaid('');
    let picked: Awaited<ReturnType<UploadDeps['pick']>>;
    try {
      picked = await pick();
    } catch (e) {
      setSaid(e instanceof PickerMissing ? COPY.needsUpdate : COPY.noPicker);
      return;
    }
    if (!picked || picked.files.length + picked.unreadable === 0) return;
    const n = picked.files.length + picked.unreadable;
    const files = picked.files.length;
    setBusy(true);
    setProgress(0);
    setSaid(COPY.uploading(1, files || n));
    let r: PassResult | null = null;
    try {
      r = files
        ? await upload(picked.files, (p) => {
            setProgress(p.fraction);
            // The words change per file, not per byte, so VoiceOver isn't flooded.
            setSaid(COPY.uploading(Math.min(p.done + 1, p.total), p.total));
          })
        : { uploaded: 0, skipped: 0, failed: 0, stoppedEarly: false };
    } catch {
      r = null;
    }
    setSaid(uploadText(r, n, picked.unreadable, waiting()));
    setProgress(null);
    setBusy(false);
  }, [pick, upload, waiting]);

  return { start: () => void start(), said, busy, progress };
}

/** `useUpload` over the session: the iOS picker and this phone's backup runner. */
export function useSessionUpload() {
  const { uploadPicked, backup } = useSession();
  const lib = useLibrary();
  const waiting = useCallback(() => backup?.state().waiting ?? null, [backup]);
  const upload = useCallback(
    async (files: OpenedAsset[], onProgress: (p: PickedProgress) => void) => {
      const r = await uploadPicked(files, onProgress);
      // A picked photo restored from Trash shows once the library syncs.
      await lib?.library.sync().catch(() => {});
      return r;
    },
    [uploadPicked, lib?.library],
  );
  return useUpload({ pick: pickPhotos, upload, waiting });
}
