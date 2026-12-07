import { numberText } from '@cloudbox/core';
import type { SaveResult } from '../export/saveToPhone';
import { Choice, Choices, Sheet } from './Sheet';

const photos = (n: number) => (n === 1 ? '1 photo' : `${numberText(n)} photos`);

// ADR 0013 (Task 12b); proposed at the design review.
export const COPY = {
  button: 'Download',
  title: (n: number) => (n === 1 ? 'Download this photo' : `Download ${numberText(n)} photos`),
  phone: 'Save to this iPhone',
  phoneDetail: (n: number) =>
    n === 1 ? "Adds it to this iPhone's Photos." : "Adds them to this iPhone's Photos.",
  drive: (drive: string) => `Copy to ${drive}`,
  driveDetail: 'The drive plugged into your box. Copied encrypted, as on your box.',
  cancel: 'Cancel',
  saving: (i: number, n: number) => `Saving ${numberText(i)} of ${numberText(n)}…`,
  copying: (drive: string) => `Copying to ${drive}…`,
  driveGone: "The drive isn't plugged into your box any more. Plug it in and try again.",
};

/** What saving to this iPhone did, in one status line. */
export function saveText(r: SaveResult): string {
  const parts: string[] = [];
  if (r.saved > 0) parts.push(`Saved ${photos(r.saved)} to this iPhone.`);
  if (r.failed > 0) parts.push(`Couldn't save ${photos(r.failed)}. Try those again.`);
  if (r.tooBig > 0) {
    parts.push(
      `${photos(r.tooBig)} ${r.tooBig === 1 ? 'is' : 'are'} too big to save to this iPhone. Copy ${r.tooBig === 1 ? 'it' : 'them'} to the drive instead.`,
    );
  }
  return parts.join(' ');
}

/** What copying to the box's drive did, in one status line. */
export function copyText(r: { copied: number; skipped: number }, drive: string): string {
  const parts: string[] = [];
  if (r.copied > 0) parts.push(`Copied ${photos(r.copied)} to ${drive}.`);
  if (r.skipped > 0) parts.push(`Couldn't copy ${photos(r.skipped)}.`);
  return parts.join(' ');
}

/**
 * Save to this iPhone, or copy to the drive plugged into the box (ADR
 * 0013). Shown only while the box sees a drive.
 */
export function SaveSheet({
  count,
  drive,
  onChoose,
  onClose,
}: {
  count: number;
  /** The drive's name, as the box reports it. */
  drive: string;
  onChoose: (where: 'phone' | 'drive') => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={COPY.title(count)} cancel={COPY.cancel} onClose={onClose}>
      <Choices>
        <Choice
          key="phone"
          title={COPY.phone}
          detail={COPY.phoneDetail(count)}
          onPress={() => onChoose('phone')}
        />
        <Choice
          key="drive"
          title={COPY.drive(drive)}
          detail={COPY.driveDetail}
          onPress={() => onChoose('drive')}
        />
      </Choices>
    </Sheet>
  );
}
