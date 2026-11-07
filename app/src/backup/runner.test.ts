import { ClientError, noMedia, type SourceFile, type UploadResult } from '@cloudbox/core';
import type { OpenedAsset, PhoneAsset, PhoneSourceFile } from './assets';
import { BackupIndex } from './index';
import { BackupRunner, type RunnerDeps } from './runner';

jest.mock('expo-sqlite', () => jest.requireActual('../../test/mocks/expoSqlite'));
const { mockResetDatabases } = jest.requireMock('expo-sqlite');

const PHOTOS = 'col-photos';

function asset(id: string, over: Partial<PhoneAsset> = {}): PhoneAsset {
  return {
    id,
    mediaType: 'photo',
    creationTime: 1_700_000_000_000,
    modificationTime: 1_700_000_100_000,
    isFavorite: false,
    isLivePhoto: false,
    width: 4,
    height: 3,
    durationMs: null,
    ...over,
  };
}

function src(name: string): PhoneSourceFile {
  return {
    name,
    type: 'image/jpeg',
    size: 3,
    lastModified: 0,
    slice: async () => new Uint8Array(3),
    uri: `file:///lib/${name}`,
    mediaType: 'photo',
    takenAt: null,
    width: 4,
    height: 3,
    durationMs: null,
  };
}

type Upload = { name: string; collectionId: string; live?: string; favourite?: boolean };

/** A Library whose upload records calls; results can be scripted per file. */
function fakeLibrary() {
  const uploads: Upload[] = [];
  const favourites: [string, boolean][] = [];
  const restored: string[] = [];
  const results = new Map<string, () => Promise<UploadResult>>();
  let n = 0;
  return {
    uploads,
    favourites,
    restored,
    results,
    roots: () => ({ photos: PHOTOS, files: 'col-files' }),
    async upload(
      f: SourceFile,
      collectionId: string,
      _m: unknown,
      o?: { live?: SourceFile; favourite?: boolean },
    ): Promise<UploadResult> {
      uploads.push({
        name: f.name,
        collectionId,
        ...(o?.live ? { live: o.live.name } : {}),
        ...(o?.favourite !== undefined ? { favourite: o.favourite } : {}),
      });
      const scripted = results.get(f.name);
      if (scripted) return scripted();
      return { kind: 'uploaded', itemId: `item-${++n}` };
    },
    async setFavourite(id: string, on: boolean) {
      favourites.push([id, on]);
    },
    async restore(ids: string[]) {
      restored.push(...ids);
    },
  };
}

async function setup(list: PhoneAsset[], over: Partial<RunnerDeps> = {}) {
  const library = fakeLibrary();
  const index = await BackupIndex.open();
  const cleaned: string[] = [];
  const forget = jest.fn(async () => {});
  const open = jest.fn(async (a: PhoneAsset): Promise<OpenedAsset> => ({
    file: src(`${a.id}.jpg`),
    ...(a.isLivePhoto ? { live: src(`${a.id}.mov`) } : {}),
    cleanup: async () => void cleaned.push(a.id),
  }));
  const d: RunnerDeps = {
    library,
    index,
    assets: async function* () {
      yield* list;
    },
    open,
    media: noMedia,
    onWifi: async () => true,
    boxAnswers: async () => true,
    forget,
    ...over,
  };
  return { runner: new BackupRunner(d), library, index, open, cleaned, forget };
}

beforeEach(() => mockResetDatabases());

describe('BackupRunner', () => {
  it('uploads new assets once', async () => {
    const t = await setup([asset('A1'), asset('A2')]);
    expect(await t.runner.run({})).toEqual({
      uploaded: 2,
      skipped: 0,
      failed: 0,
      stoppedEarly: false,
    });
    expect(await t.runner.run({})).toMatchObject({ uploaded: 0, skipped: 2 });
    expect(t.library.uploads.map((u) => [u.name, u.collectionId])).toEqual([
      ['A1.jpg', PHOTOS],
      ['A2.jpg', PHOTOS],
    ]);
    expect(await t.index.get('A1')).toMatchObject({ state: 'uploaded', itemId: 'item-1' });
    expect(t.cleaned).toEqual(['A1', 'A2']);
    expect(t.runner.state()).toEqual({ total: 2, done: 2, waiting: null, running: false });
  });

  it('skips never and unchanged uploaded', async () => {
    const t = await setup([asset('A1'), asset('A2'), asset('A3', { modificationTime: 9 })]);
    await t.index.markNever('A1');
    await t.index.put({
      assetId: 'A2',
      modifiedAt: 1_700_000_100_000,
      dedupeHash: null,
      itemId: 'old-2',
      state: 'uploaded',
      favourite: false,
      shared: null,
      lastError: null,
    });
    await t.index.put({
      assetId: 'A3',
      modifiedAt: 1,
      dedupeHash: null,
      itemId: 'old-3',
      state: 'uploaded',
      favourite: false,
      shared: null,
      lastError: null,
    });
    const r = await t.runner.run({});
    // A3 was edited since its upload: it goes up again.
    expect(t.library.uploads.map((u) => u.name)).toEqual(['A3.jpg']);
    expect(r).toMatchObject({ uploaded: 1, skipped: 2 });
    expect(t.runner.state()).toMatchObject({ total: 2, done: 2 });
  });

  it('a duplicate result records the item id', async () => {
    const t = await setup([asset('A1')]);
    t.library.results.set('A1.jpg', async () => ({
      kind: 'duplicate',
      itemId: 'web-1',
      trashed: false,
    }));
    await t.runner.run({});
    expect(await t.index.get('A1')).toMatchObject({
      state: 'uploaded',
      itemId: 'web-1',
      lastError: null,
    });
  });

  it('a Live Photo the box has without its motion is marked missing_live', async () => {
    const t = await setup([asset('A1', { isLivePhoto: true })]);
    t.library.results.set('A1.jpg', async () => ({
      kind: 'duplicate',
      itemId: 'web-1',
      trashed: false,
      missingLive: true,
    }));
    await t.runner.run({});
    expect(await t.index.get('A1')).toMatchObject({ itemId: 'web-1', lastError: 'missing_live' });
  });

  it('an iCloud download failure is retried and not counted as backed up', async () => {
    let offline = true;
    const t = await setup([asset('A1'), asset('A2')]);
    const real = t.open.getMockImplementation()!;
    t.open.mockImplementation(async (a) => {
      if (a.id === 'A1' && offline) throw new Error('The operation couldn’t be completed.');
      return real(a);
    });
    expect(await t.runner.run({})).toMatchObject({ uploaded: 1, failed: 1 });
    // A code, never the message (which could name the photo).
    expect(await t.index.get('A1')).toMatchObject({ state: 'pending', lastError: 'read_failed' });
    expect(t.runner.state()).toMatchObject({ total: 2, done: 1 });

    offline = false;
    expect(await t.runner.run({})).toMatchObject({ uploaded: 1, failed: 0 });
    expect(await t.index.get('A1')).toMatchObject({ state: 'uploaded', lastError: null });
  });

  it('no box, no failures recorded', async () => {
    const t = await setup([asset('A1')], { boxAnswers: async () => false });
    expect(await t.runner.run({})).toMatchObject({ uploaded: 0, failed: 0, stoppedEarly: true });
    expect(t.runner.state()).toMatchObject({ waiting: 'box', running: false });
    expect(await t.index.all()).toEqual([]);
    expect(t.library.uploads).toEqual([]);
  });

  it('the box going away mid-pass waits for it, without failures', async () => {
    const t = await setup([asset('A1'), asset('A2')]);
    t.library.results.set('A1.jpg', async () => {
      throw new ClientError('box_unreachable');
    });
    expect(await t.runner.run({})).toMatchObject({ failed: 0, stoppedEarly: true });
    expect(t.library.uploads).toHaveLength(1);
    expect(await t.index.get('A1')).toMatchObject({ state: 'pending', lastError: null });
    expect(t.runner.state().waiting).toBe('box');
  });

  it('not on Wi-Fi waits', async () => {
    const boxAnswers = jest.fn(async () => true);
    const t = await setup([asset('A1')], { onWifi: async () => false, boxAnswers });
    expect(await t.runner.run({})).toMatchObject({ uploaded: 0, stoppedEarly: true });
    expect(t.runner.state()).toMatchObject({ waiting: 'wifi', running: false });
    expect(boxAnswers).not.toHaveBeenCalled();
    expect(t.library.uploads).toEqual([]);
  });

  it('stops at the deadline between files', async () => {
    let clock = 0;
    const t = await setup([asset('A1'), asset('A2'), asset('A3')], { now: () => clock });
    t.library.results.set('A1.jpg', async () => {
      clock = 100; // the first upload takes until the deadline
      return { kind: 'uploaded', itemId: 'i1' };
    });
    expect(await t.runner.run({ deadline: 100 })).toMatchObject({
      uploaded: 1,
      stoppedEarly: true,
    });
    expect(t.library.uploads.map((u) => u.name)).toEqual(['A1.jpg']);
  });

  it('an abort stops the pass without failures', async () => {
    const ac = new AbortController();
    const t = await setup([asset('A1'), asset('A2')]);
    t.library.results.set('A1.jpg', async () => {
      ac.abort();
      throw new DOMException('Aborted', 'AbortError');
    });
    expect(await t.runner.run({ signal: ac.signal })).toMatchObject({
      failed: 0,
      stoppedEarly: true,
    });
    expect(await t.index.get('A1')).toMatchObject({ state: 'pending', lastError: null });
    expect(t.cleaned).toEqual(['A1']);
  });

  it('a revoked phone stops the background pass', async () => {
    const t = await setup([asset('A1'), asset('A2')]);
    t.library.results.set('A1.jpg', async () => {
      throw new ClientError('revoked');
    });
    await expect(t.runner.run({})).rejects.toEqual(new ClientError('revoked'));
    expect(t.forget).toHaveBeenCalledTimes(1);
    expect(t.library.uploads).toHaveLength(1);
    expect(t.runner.state().running).toBe(false);
  });

  it('favourite changes are mirrored', async () => {
    const list = [asset('A1', { isFavorite: true }), asset('A2')];
    const t = await setup(list);
    await t.runner.run({});
    expect(t.library.uploads.map((u) => u.favourite)).toEqual([true, false]);

    list[0] = asset('A1', { isFavorite: false });
    list[1] = asset('A2', { isFavorite: true });
    await t.runner.run({});
    expect(t.library.favourites).toEqual([
      ['item-1', false],
      ['item-2', true],
    ]);
    expect(await t.index.get('A2')).toMatchObject({ favourite: true });
    await t.runner.run({});
    expect(t.library.favourites).toHaveLength(2);
  });

  it('live video passed to upload', async () => {
    const t = await setup([asset('A1', { isLivePhoto: true })]);
    await t.runner.run({});
    expect(t.library.uploads[0]).toMatchObject({ name: 'A1.jpg', live: 'A1.mov' });
  });

  it('one pass at a time: a second run joins the first', async () => {
    const t = await setup([asset('A1')]);
    const [a, b] = await Promise.all([t.runner.run({}), t.runner.run({})]);
    expect(a).toBe(b);
    expect(t.library.uploads).toHaveLength(1);
  });

  it('subscribers hear progress', async () => {
    const t = await setup([asset('A1'), asset('A2')]);
    const seen: number[] = [];
    const stop = t.runner.subscribe(() => seen.push(t.runner.state().done));
    await t.runner.run({});
    stop();
    expect(seen).toContain(1);
    expect(seen.at(-1)).toBe(2);
  });

  describe('chosen photos', () => {
    it('uploads only the chosen ones', async () => {
      const t = await setup([asset('A1'), asset('A2'), asset('A3')]);
      const r = await t.runner.run({ only: ['A3', 'A1'] });
      expect(t.library.uploads.map((u) => u.name)).toEqual(['A1.jpg', 'A3.jpg']);
      expect(r).toMatchObject({ uploaded: 2, failed: 0 });
      expect(await t.index.get('A2')).toBeNull();
    });

    it('one already on the box is not sent twice', async () => {
      const t = await setup([asset('A1')]);
      await t.runner.run({});
      const r = await t.runner.run({ only: ['A1'] });
      expect(t.library.uploads).toHaveLength(1);
      expect(r).toMatchObject({ uploaded: 0, skipped: 1 });
    });

    it('one moved to Trash from this iPhone goes up again when chosen', async () => {
      const t = await setup([asset('A1'), asset('A2')]);
      await t.index.markNever('A1');
      await t.index.markNever('A2');
      await t.runner.run({ only: ['A1'] });
      expect(t.library.uploads.map((u) => u.name)).toEqual(['A1.jpg']);
      expect(await t.index.get('A1')).toMatchObject({ state: 'uploaded' });
      expect(await t.index.get('A2')).toMatchObject({ state: 'never' });
    });

    it("one in the box's Trash is restored, so it shows in Photos", async () => {
      const t = await setup([asset('A1')]);
      t.library.results.set('A1.jpg', async () => ({
        kind: 'duplicate',
        itemId: 'old-1',
        trashed: true,
      }));
      await t.runner.run({ only: ['A1'] });
      expect(t.library.restored).toEqual(['old-1']);
    });

    it('a full pass already running: the chosen ones go after it', async () => {
      const t = await setup([asset('A1'), asset('A2')]);
      await t.index.markNever('A2');
      const full = t.runner.run({});
      const chosen = t.runner.run({ only: ['A2'] });
      expect(chosen).not.toBe(full);
      await Promise.all([full, chosen]);
      expect(t.library.uploads.map((u) => u.name)).toEqual(['A1.jpg', 'A2.jpg']);
    });

    it('a full pass asked for during a chosen one runs after it', async () => {
      const t = await setup([asset('A1'), asset('A2')]);
      const chosen = t.runner.run({ only: ['A2'] });
      const full = t.runner.run({});
      expect((await chosen).uploaded).toBe(1);
      expect((await full).uploaded).toBe(1);
      expect(t.library.uploads.map((u) => u.name)).toEqual(['A2.jpg', 'A1.jpg']);
    });
  });
});
