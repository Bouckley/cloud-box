import { describe, expect, it } from 'vitest';
import { bannerText, type BannerInput } from '../src/banner.ts';
import type { Status } from '../src/index.ts';

const NOW = new Date('2026-11-03T15:00:00Z');

function status(over: Partial<Status> = {}, items: Partial<Status['items']> = {}): Status {
  return {
    safe: true,
    items: { total: 12, verified: 12, replicated: 12, notYetCopied: 0, trashed: 0, ...items },
    devices: [],
    drives: [
      { role: 'main', sizeBytes: 1e12, freeBytes: 6e11 },
      { role: 'backup', sizeBytes: 1e12, freeBytes: 6e11 },
    ],
    lastCopyAt: new Date(NOW.getTime() - 5 * 60_000).toISOString(),
    warnings: [],
    ...over,
  };
}

const warning = (code: string) => ({ code, message: 'x', action: 'y' });
const text = (input: BannerInput, photoCount?: number) =>
  bannerText(input, { now: NOW, photoCount });

describe('bannerText', () => {
  it('safe: says so, with when the backup copy last ran, politely', () => {
    expect(text({ kind: 'status', status: status() })).toEqual({
      tone: 'safe',
      role: 'status',
      icon: 'safe',
      title: 'Everything is safe',
      detail: 'Backup copy updated 5 min ago',
    });
  });

  it('safe on Photos: counts the photos', () => {
    expect(text({ kind: 'status', status: status() }, 12480).title).toBe(
      'All 12,480 photos are safe',
    );
  });

  it('copying: names how many are waiting', () => {
    const t = text({
      kind: 'status',
      status: status({ safe: false }, { notYetCopied: 3, replicated: 9 }),
    });
    expect(t).toMatchObject({
      tone: 'copying',
      role: 'status',
      title: '3 waiting for the backup copy',
      detail: "They're on your box. The backup copy runs every hour.",
    });
    expect(`${t.title} ${t.detail}`).not.toMatch(/safe/i);
  });

  it('backup drive missing: an alert, and never "safe"', () => {
    const t = text({
      kind: 'status',
      status: status({ safe: false, warnings: [warning('backup_missing')] }),
    });
    expect(t).toMatchObject({
      tone: 'attention',
      role: 'alert',
      title: 'Backup copy paused',
      detail: "The backup drive isn't connected. Your photos are on the main drive only.",
    });
  });

  it('backup missing wins even if the box still says safe', () => {
    expect(
      text({
        kind: 'status',
        status: status({ safe: true, warnings: [warning('backup_missing')] }),
      }).title,
    ).toBe('Backup copy paused');
  });

  it('storage low: an alert', () => {
    expect(
      text({ kind: 'status', status: status({ warnings: [warning('storage_low')] }) }),
    ).toMatchObject({
      role: 'alert',
      title: 'Your box is almost full',
      detail: 'Free up space or add a drive soon.',
    });
  });

  it('unreachable: an alert with what to check, worded for the device', () => {
    expect(text({ kind: 'unreachable' })).toMatchObject({
      tone: 'attention',
      role: 'alert',
      title: "Can't reach your box",
      detail:
        'Check the light on the front of the box is on, and that this computer is on your home network.',
    });
    expect(bannerText({ kind: 'unreachable' }, { now: NOW, device: 'iPhone' }).detail).toBe(
      'Check the light on the front of the box is on, and that this iPhone is on your home Wi-Fi.',
    );
  });

  it('before the first status: checking, never safe', () => {
    expect(text({ kind: 'checking' })).toMatchObject({
      tone: 'quiet',
      title: 'Checking your box…',
      detail: null,
    });
  });
});
