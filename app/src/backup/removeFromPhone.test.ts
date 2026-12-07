import type { ItemView, LibrarySnapshot } from '@cloudbox/core';
import { photo, snap } from '../../test/photos';
import type { PhoneAsset } from './assets';
import { BackupIndex, type Row } from './index';
import { moveToTrash, removability, removeFromPhone } from './removeFromPhone';
import { BackupRunner } from './runner';

jest.mock('expo-sqlite', () => jest.requireActual('../../test/mocks/expoSqlite'));
const { mockResetDatabases } = jest.requireMock('expo-sqlite');
beforeEach(() => mockResetDatabases());

function fakeLibrary(items: ItemView[]) {
  let s: LibrarySnapshot = snap(items);
  const calls: string[] = [];
  return {
    calls,
    set(next: ItemView[]) {
      s = snap(next);
    },
    snapshot: () => s,
    async sync() {
      calls.push('sync');
    },
    async trash(ids: string[]) {
      calls.push(`trash ${ids.join(',')}`);
      s = snap(
        [...s.items.values()].map((i) =>
          ids.includes(i.id) ? { ...i, trashedAt: new Date() } : i,
        ),
      );
    },
  };
}

const row = (assetId: string, itemId: string): Row => ({
  assetId,
  modifiedAt: 1,
  dedupeHash: null,
  itemId,
  state: 'uploaded',
  favourite: false,
  shared: null,
  lastError: null,
});

async function setup(items: ItemView[], rows: Row[]) {
  const index = await BackupIndex.open();
  for (const r of rows) await index.put(r);
  const library = fakeLibrary(items);
  const deleted: string[][] = [];
  let answer = true;
  const deleteAssets = jest.fn(async (ids: string[]) => {
    if (answer) deleted.push(ids);
    return answer;
  });
  // The phone's photos as they are now: each row's asset, unedited.
  const phone = new Map(rows.map((r) => [r.assetId, { modificationTime: r.modifiedAt }]));
  const state = { backup: true };
  return {
    index,
    library,
    deleted,
    deleteAssets,
    phone,
    unplugBackup: () => (state.backup = false),
    decline: () => (answer = false),
    d: {
      library,
      index,
      deleteAssets,
      sharedLibrary: false as boolean | null,
      backupPresent: async () => state.backup,
      phoneAsset: async (id: string) => phone.get(id) ?? null,
    },
  };
}

const replicated = (id: string) => photo(id, '2026-11-01T10:00:00Z', { state: 'replicated' });
const verified = (id: string) => photo(id, '2026-11-01T10:00:00Z', { state: 'verified' });

describe('removability', () => {
  it('names why a photo cannot come off the iPhone', async () => {
    const t = await setup(
      [replicated('i1'), verified('i2'), replicated('i3')],
      [row('A1', 'i1'), row('A2', 'i2')],
    );
    expect(await removability(['i1'], t.d)).toEqual({ removable: ['i1'], reason: null });
    expect(await removability(['i2'], t.d)).toEqual({ removable: [], reason: 'not_replicated' });
    expect(await removability(['i3'], t.d)).toEqual({ removable: [], reason: 'not_on_phone' });
    expect(await removability(['i1'], { ...t.d, sharedLibrary: true })).toEqual({
      removable: [],
      reason: 'shared',
    });
    // Not asked yet: removable once answered, so the sheet asks first.
    expect(await removability(['i1'], { ...t.d, sharedLibrary: null })).toEqual({
      removable: ['i1'],
      reason: 'ask_shared',
    });
  });
});

describe('removeFromPhone', () => {
  it('remove from iPhone is refused for a verified item', async () => {
    const t = await setup([verified('i2')], [row('A2', 'i2')]);
    expect(await removeFromPhone(['i2'], t.d)).toEqual({
      removed: 0,
      kept: 1,
      reason: 'not_replicated',
    });
    expect(t.deleteAssets).not.toHaveBeenCalled();
  });

  it('removes a replicated photo, checked against a fresh sync first', async () => {
    const t = await setup([replicated('i1')], [row('A1', 'i1')]);
    expect(await removeFromPhone(['i1'], t.d)).toEqual({ removed: 1, kept: 0, reason: null });
    expect(t.library.calls[0]).toBe('sync');
    expect(t.deleted).toEqual([['A1']]);
  });

  it('a photo that stopped being replicated since the sheet opened is kept', async () => {
    const t = await setup([replicated('i1')], [row('A1', 'i1')]);
    t.library.sync = async () => {
      t.library.set([verified('i1')]);
    };
    expect(await removeFromPhone(['i1'], t.d)).toMatchObject({
      removed: 0,
      reason: 'not_replicated',
    });
    expect(t.deleteAssets).not.toHaveBeenCalled();
  });

  it('shared library photos are never removed', async () => {
    const t = await setup([replicated('i1')], [row('A1', 'i1')]);
    for (const sharedLibrary of [true, null]) {
      expect(await removeFromPhone(['i1'], { ...t.d, sharedLibrary })).toMatchObject({
        removed: 0,
        kept: 1,
      });
    }
    await t.index.put({ ...row('A1', 'i1'), shared: true });
    expect(await removeFromPhone(['i1'], t.d)).toEqual({ removed: 0, kept: 1, reason: 'shared' });
    expect(t.deleteAssets).not.toHaveBeenCalled();
  });

  it('declining the iOS prompt changes nothing', async () => {
    const t = await setup([replicated('i1')], [row('A1', 'i1')]);
    t.decline();
    // Declined: the person chose; no reason to show.
    expect(await removeFromPhone(['i1'], t.d)).toEqual({ removed: 0, kept: 1, reason: null });
    expect(await t.index.get('A1')).toEqual(row('A1', 'i1'));
    expect(t.library.calls).not.toContain(expect.stringMatching(/^trash/));
  });
});

describe('removeFromPhone: only what the box fully holds', () => {
  it('remove from iPhone is refused while the backup drive is missing', async () => {
    // The box still calls the item replicated: its copy was made before the
    // drive went (review C1). Only the box's status knows the drive is gone.
    const t = await setup([replicated('i1')], [row('A1', 'i1')]);
    t.unplugBackup();
    expect(await removability(['i1'], t.d)).toEqual({ removable: [], reason: 'not_replicated' });
    expect(await removeFromPhone(['i1'], t.d)).toEqual({
      removed: 0,
      kept: 1,
      reason: 'not_replicated',
    });
    expect(t.deleteAssets).not.toHaveBeenCalled();
  });

  it("remove from iPhone keeps a Live Photo whose motion isn't on the box", async () => {
    const t = await setup([replicated('i1')], [{ ...row('A1', 'i1'), lastError: 'missing_live' }]);
    expect(await removeFromPhone(['i1'], t.d)).toMatchObject({
      removed: 0,
      reason: 'not_replicated',
    });
    expect(t.deleteAssets).not.toHaveBeenCalled();
  });

  it('remove from iPhone keeps a photo edited since its backup', async () => {
    const t = await setup([replicated('i1')], [row('A1', 'i1')]);
    t.phone.set('A1', { modificationTime: 99 });
    expect(await removeFromPhone(['i1'], t.d)).toMatchObject({
      removed: 0,
      reason: 'not_replicated',
    });
    expect(t.deleteAssets).not.toHaveBeenCalled();
  });

  it('remove from iPhone keeps an item trashed on the box since the sheet opened', async () => {
    const t = await setup([replicated('i1')], [row('A1', 'i1')]);
    t.library.sync = async () => {
      t.library.set([{ ...replicated('i1'), trashedAt: new Date() }]);
    };
    expect(await removeFromPhone(['i1'], t.d)).toMatchObject({ removed: 0 });
    expect(t.deleteAssets).not.toHaveBeenCalled();
  });

  it('a photo deleted in the Photos app is not on this iPhone', async () => {
    const t = await setup([replicated('i1')], [row('A1', 'i1')]);
    t.phone.delete('A1');
    expect(await removability(['i1'], t.d)).toEqual({ removable: [], reason: 'not_on_phone' });
  });

  it('removes every phone copy of a deduplicated item', async () => {
    const t = await setup([replicated('i1')], [row('A1', 'i1'), row('A1b', 'i1')]);
    expect(await removeFromPhone(['i1'], t.d)).toMatchObject({ removed: 1 });
    expect(t.deleted.map((d) => [...d].sort())).toEqual([['A1', 'A1b']]);
  });
});

describe('moveToTrash', () => {
  it('trashes on the box, removes the phone copy, and marks it never', async () => {
    const t = await setup([replicated('i1')], [row('A1', 'i1')]);
    await moveToTrash(['i1'], t.d);
    expect(t.library.calls).toContain('trash i1');
    expect(t.deleted).toEqual([['A1']]);
    expect(await t.index.get('A1')).toMatchObject({ state: 'never' });
  });

  it("move to trash marks never even when the photo isn't on the phone any more", async () => {
    const t = await setup([replicated('i1')], [row('A1', 'i1')]);
    t.decline(); // or iOS refuses: the photo stays on the phone
    await moveToTrash(['i1'], t.d);
    expect(t.library.calls).toContain('trash i1');
    expect(await t.index.get('A1')).toMatchObject({ state: 'never' });
  });

  it('move to trash marks never for every phone copy of a deduped item', async () => {
    const t = await setup([replicated('i1')], [row('A1', 'i1'), row('A1b', 'i1')]);
    await moveToTrash(['i1'], t.d);
    expect(await t.index.get('A1')).toMatchObject({ state: 'never' });
    expect(await t.index.get('A1b')).toMatchObject({ state: 'never' });
    expect(t.deleted.map((d) => [...d].sort())).toEqual([['A1', 'A1b']]);
  });

  it('a photo only on the box (from the web) just goes to Trash', async () => {
    const t = await setup([replicated('web')], []);
    await moveToTrash(['web'], t.d);
    expect(t.library.calls).toContain('trash web');
    expect(t.deleteAssets).not.toHaveBeenCalled();
  });

  it('a trashed photo is not uploaded again', async () => {
    const t = await setup([replicated('i1')], [row('A1', 'i1')]);
    t.decline();
    await moveToTrash(['i1'], t.d);
    const upload = jest.fn();
    const asset: PhoneAsset = {
      id: 'A1',
      mediaType: 'photo',
      creationTime: 1,
      modificationTime: 1,
      isFavorite: false,
      isLivePhoto: false,
      width: 1,
      height: 1,
      durationMs: null,
    };
    const runner = new BackupRunner({
      library: {
        upload,
        setFavourite: jest.fn(),
        restore: jest.fn(),
        roots: () => ({ photos: 'p', files: 'f' }),
      },
      index: t.index,
      assets: async function* () {
        yield asset;
      },
      open: jest.fn(),
      media: { describe: jest.fn() },
      onWifi: async () => true,
      boxAnswers: async () => true,
      forget: async () => {},
    });
    expect(await runner.run({})).toMatchObject({ uploaded: 0, skipped: 1 });
    expect(upload).not.toHaveBeenCalled();
  });
});
