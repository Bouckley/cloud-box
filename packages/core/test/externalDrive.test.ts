import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ready } from '@cloudbox/crypto';
import { startBoxd, type RunningBox } from '@cloudbox/testbox';
import { createItem, meta, setUpOwner } from './helpers.ts';

let box: RunningBox;
beforeAll(async () => {
  await ready();
});
beforeEach(async () => {
  box = await startBoxd();
});
afterEach(async () => {
  await box.stop();
});

describe('external drive (ADR 0013)', () => {
  it('none plugged in: null; plugged in: its model and space', async () => {
    const { me } = await setUpOwner(box);
    expect(await me.externalDrive()).toBeNull();
    await box.setExternalPresent(true);
    const d = await me.externalDrive();
    expect(d?.model).toBeTruthy();
    expect(d?.sizeBytes).toBeGreaterThan(0);
    await box.setExternalPresent(false);
    expect(await me.externalDrive()).toBeNull();
  });

  it('copies items onto it, and says how many', async () => {
    const { me } = await setUpOwner(box);
    const photos = me.library.roots().photos;
    const a = await createItem(me, photos, meta('a.jpg'));
    const b = await createItem(me, photos, meta('b.jpg'));
    await box.setExternalPresent(true);
    expect(await me.copyToExternalDrive([a, b])).toEqual({ copied: 2, skipped: 0 });
  });

  it('unplugged mid-way: a drive_missing error, not a silent zero', async () => {
    const { me } = await setUpOwner(box);
    const a = await createItem(me, me.library.roots().photos, meta('a.jpg'));
    await expect(me.copyToExternalDrive([a])).rejects.toMatchObject({ code: 'drive_missing' });
  });
});
