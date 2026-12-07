import type { ItemView, LibrarySnapshot } from '@cloudbox/core';
import { photo, snap } from '../../test/photos';
import type { PhoneAsset } from './assets';
import { freeUp, planFreeUp, type FreeUpDeps } from './freeUpSpace';
import { BackupIndex, type Row } from './index';

jest.mock('expo-sqlite', () => jest.requireActual('../../test/mocks/expoSqlite'));
const { mockResetDatabases } = jest.requireMock('expo-sqlite');
beforeEach(() => mockResetDatabases());

const NOW = new Date('2026-11-06T12:00:00Z');
const DAY = 86_400_000;
const daysAgo = (n: number) => NOW.getTime() - n * DAY;

const asset = (id: string, created: number, over: Partial<PhoneAsset> = {}): PhoneAsset => ({
  id,
  mediaType: 'photo',
  creationTime: created,
  modificationTime: 0,
  isFavorite: false,
  isLivePhoto: false,
  width: 640,
  height: 480,
  durationMs: null,
  ...over,
});

const row = (assetId: string, itemId: string | null, over: Partial<Row> = {}): Row => ({
  assetId,
  modifiedAt: 0,
  dedupeHash: null,
  itemId,
  state: 'uploaded',
  favourite: false,
  shared: null,
  lastError: null,
  ...over,
});

const item = (id: string, over: Partial<ItemView> = {}, meta = {}) =>
  photo(id, '2026-01-01T10:00:00Z', { state: 'replicated', ...over }, meta);

async function setup(phone: PhoneAsset[], rows: Row[], items: ItemView[]) {
  const index = await BackupIndex.open();
  for (const r of rows) await index.put(r);
  let s: LibrarySnapshot = snap(items);
  const library = {
    syncs: 0,
    snapshot: () => s,
    async sync() {
      library.syncs++;
    },
    set(next: ItemView[]) {
      s = snap(next);
    },
  };
  let answer = true;
  const state = { backup: true };
  const deleted: string[][] = [];
  const deleteAssets = jest.fn(async (ids: string[]) => {
    if (answer) deleted.push(ids);
    return answer;
  });
  const d: FreeUpDeps = {
    library,
    index,
    assets: async function* () {
      yield* phone;
    },
    deleteAssets,
    sharedLibrary: false,
    backupPresent: async () => state.backup,
  };
  return {
    d,
    library,
    deleted,
    deleteAssets,
    decline: () => (answer = false),
    unplugBackup: () => (state.backup = false),
  };
}

describe('planFreeUp', () => {
  it('keeps the last 30 days and favourites', async () => {
    const t = await setup(
      [
        asset('old', daysAgo(40)),
        asset('older', daysAgo(400)),
        asset('recent', daysAgo(29)),
        asset('fav', daysAgo(40), { isFavorite: true }),
        asset('favOnBox', daysAgo(40)),
      ],
      [
        row('old', 'i-old'),
        row('older', 'i-older'),
        row('recent', 'i-recent'),
        row('fav', 'i-fav', { favourite: true }),
        row('favOnBox', 'i-favOnBox'),
      ],
      [
        item('i-old'),
        item('i-older'),
        item('i-recent'),
        item('i-fav'),
        item('i-favOnBox', {}, { favourite: true }),
      ],
    );
    const plan = await planFreeUp(NOW, t.d);
    expect(plan.assetIds.sort()).toEqual(['old', 'older']);
    expect(plan.count).toBe(2);
  });

  it('offers only photos safe on the backup copy and nobody else’s', async () => {
    const old = daysAgo(60);
    const t = await setup(
      [
        asset('ok', old),
        asset('verified', old),
        asset('pending', old),
        asset('never', old),
        asset('shared', old),
        asset('noMotion', old),
        asset('trashedOnWeb', old),
        asset('goneFromBox', old),
      ],
      [
        row('ok', 'i-ok'),
        row('verified', 'i-verified'),
        row('pending', null, { state: 'pending' }),
        row('never', 'i-never', { state: 'never' }),
        row('shared', 'i-shared', { shared: true }),
        // Task 9: the box has the still but not the Live Photo's motion.
        row('noMotion', 'i-noMotion', { lastError: 'missing_live' }),
        row('trashedOnWeb', 'i-trashed'),
        row('goneFromBox', 'i-gone'),
      ],
      [
        item('i-ok'),
        item('i-verified', { state: 'verified' }),
        item('i-never'),
        item('i-shared'),
        item('i-noMotion'),
        item('i-trashed', { trashedAt: new Date() }),
      ],
    );
    expect((await planFreeUp(NOW, t.d)).assetIds).toEqual(['ok']);
  });

  it('a photo edited since its backup stays until the edit is backed up', async () => {
    const t = await setup(
      [asset('edited', daysAgo(60), { modificationTime: daysAgo(1) })],
      [row('edited', 'i-edited', { modifiedAt: daysAgo(60) })],
      [item('i-edited')],
    );
    expect((await planFreeUp(NOW, t.d)).count).toBe(0);
  });

  it('a photo deleted from the phone since its backup is not counted', async () => {
    const t = await setup([], [row('gone', 'i-gone')], [item('i-gone')]);
    expect(await planFreeUp(NOW, t.d)).toEqual({ assetIds: [], count: 0 });
  });

  it('syncs before planning', async () => {
    const t = await setup([], [], []);
    await planFreeUp(NOW, t.d);
    expect(t.library.syncs).toBe(1);
  });
});

describe('freeUp', () => {
  const old = daysAgo(60);
  const three = () =>
    setup(
      [asset('a', old), asset('b', old), asset('c', old)],
      [row('a', 'i-a'), row('b', 'i-b'), row('c', 'i-c')],
      [item('i-a'), item('i-b'), item('i-c')],
    );

  it('removes what the plan showed, after iOS asks', async () => {
    const t = await three();
    const plan = await planFreeUp(NOW, t.d);
    expect(await freeUp(plan, NOW, t.d)).toEqual({ removed: 3, kept: 0 });
    expect(t.deleted).toEqual([['a', 'b', 'c']]);
  });

  it('free up space rechecks replicated right before deleting', async () => {
    const t = await three();
    const plan = await planFreeUp(NOW, t.d);
    // The backup drive went away between showing the plan and confirming.
    t.library.set([item('i-a'), item('i-b', { state: 'verified' }), item('i-c')]);
    const before = t.library.syncs;
    expect(await freeUp(plan, NOW, t.d)).toEqual({ removed: 2, kept: 1 });
    expect(t.library.syncs).toBe(before + 1);
    expect(t.deleted).toEqual([['a', 'c']]);
  });

  it('never removes more than the plan showed', async () => {
    const t = await setup([asset('a', old)], [row('a', 'i-a')], [item('i-a')]);
    const plan = await planFreeUp(NOW, t.d);
    expect(await freeUp({ ...plan, assetIds: [] }, NOW, t.d)).toEqual({ removed: 0, kept: 0 });
    expect(t.deleteAssets).not.toHaveBeenCalled();
  });

  it('free up space removes nothing while the backup drive is missing', async () => {
    const t = await three();
    const plan = await planFreeUp(NOW, t.d);
    expect(plan.count).toBe(3);
    // Unplugged after the plan was shown: items still read replicated (C1).
    t.unplugBackup();
    expect(await freeUp(plan, NOW, t.d)).toEqual({ removed: 0, kept: 3 });
    expect(t.deleteAssets).not.toHaveBeenCalled();
    expect((await planFreeUp(NOW, t.d)).count).toBe(0);
  });

  it('declining the iOS prompt removes nothing', async () => {
    const t = await three();
    const plan = await planFreeUp(NOW, t.d);
    t.decline();
    expect(await freeUp(plan, NOW, t.d)).toEqual({ removed: 0, kept: 3 });
  });

  it('removes nothing until the owner says they use no Shared Library', async () => {
    for (const answer of [null, true]) {
      const t = await three();
      const plan = await planFreeUp(NOW, t.d);
      expect(await freeUp(plan, NOW, { ...t.d, sharedLibrary: answer as boolean | null })).toEqual({
        removed: 0,
        kept: 3,
      });
      expect(t.deleteAssets).not.toHaveBeenCalled();
    }
  });
});
