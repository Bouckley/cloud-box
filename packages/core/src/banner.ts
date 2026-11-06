import type { Status } from './account.ts';
import { numberText, sinceText } from './format.ts';

/** What the banner knows: nothing yet, a status from the box, or no answer. */
export type BannerInput =
  { kind: 'checking' } | { kind: 'status'; status: Status } | { kind: 'unreachable' };

export type BannerText = {
  tone: 'safe' | 'quiet' | 'copying' | 'attention';
  /** Alerts are announced at once; statuses politely. */
  role: 'status' | 'alert';
  /** Which picture goes with the words (never colour alone). */
  icon: 'checking' | 'unreachable' | 'warning' | 'copying' | 'safe';
  title: string;
  detail: string | null;
};

/**
 * The words for each state (M2 Copy table), shared by the web and the
 * phone. "Safe" appears only when the box says `safe: true` and no warning
 * stands; anything else names what is wrong.
 */
export function bannerText(
  input: BannerInput,
  o: { now: Date; photoCount?: number | null | undefined; device?: 'computer' | 'iPhone' },
): BannerText {
  if (input.kind === 'checking') {
    return {
      tone: 'quiet',
      role: 'status',
      icon: 'checking',
      title: 'Checking your box…',
      detail: null,
    };
  }
  if (input.kind === 'unreachable') {
    return {
      tone: 'attention',
      role: 'alert',
      icon: 'unreachable',
      title: "Can't reach your box",
      detail:
        o.device === 'iPhone'
          ? 'Check the light on the front of the box is on, and that this iPhone is on your home Wi-Fi.'
          : 'Check the light on the front of the box is on, and that this computer is on your home network.',
    };
  }
  const { status } = input;
  const codes = new Set(status.warnings.map((w) => w.code));
  if (codes.has('backup_missing')) {
    return {
      tone: 'attention',
      role: 'alert',
      icon: 'warning',
      title: 'Backup copy paused',
      detail: "The backup drive isn't connected. Your photos are on the main drive only.",
    };
  }
  if (codes.has('storage_low')) {
    return {
      tone: 'attention',
      role: 'alert',
      icon: 'warning',
      title: 'Your box is almost full',
      detail: 'Free up space or add a drive soon.',
    };
  }
  if (!status.safe) {
    const waiting = Math.max(
      status.items.notYetCopied,
      status.items.total - status.items.replicated,
      0,
    );
    return {
      tone: 'copying',
      role: 'status',
      icon: 'copying',
      title: `${numberText(waiting)} waiting for the backup copy`,
      detail: "They're on your box. The backup copy runs every hour.",
    };
  }
  const n = o.photoCount;
  const title =
    n !== undefined && n !== null && n > 0
      ? `All ${numberText(n)} photos are safe`
      : 'Everything is safe';
  const detail = status.lastCopyAt
    ? `Backup copy updated ${sinceText(new Date(status.lastCopyAt), o.now)}`
    : null;
  return { tone: 'safe', role: 'status', icon: 'safe', title, detail };
}
