import type { Status } from '@cloudbox/core';
import { backupPresentNow } from './library';

jest.mock('./session', () => ({ useSession: jest.fn() }));

const status = (over: Partial<Status> = {}): Status => ({
  safe: true,
  items: { total: 1, verified: 1, replicated: 1, notYetCopied: 0, trashed: 0 },
  devices: [],
  drives: [
    { role: 'main', sizeBytes: 1, freeBytes: 1 },
    { role: 'backup', sizeBytes: 1, freeBytes: 1 },
  ],
  lastCopyAt: null,
  warnings: [],
  ...over,
});

describe('backupPresentNow', () => {
  it('asks the box now: the backup drive plugged in', async () => {
    const u = { status: jest.fn(async () => status()) };
    expect(await backupPresentNow(u)).toBe(true);
    expect(u.status).toHaveBeenCalledTimes(1);
  });

  it('unplugged: false, even with every item still replicated', async () => {
    const out = status({
      safe: false,
      drives: [{ role: 'main', sizeBytes: 1, freeBytes: 1 }],
      warnings: [{ code: 'backup_missing', message: 'm', action: 'a' }],
    });
    expect(await backupPresentNow({ status: async () => out })).toBe(false);
  });

  it("the box can't be asked: false", async () => {
    expect(
      await backupPresentNow({
        status: async () => {
          throw new Error('unreachable');
        },
      }),
    ).toBe(false);
  });
});
