import { openDatabaseAsync } from 'expo-sqlite';
import { BackupIndex, type Row } from './index';

jest.mock('expo-sqlite', () => jest.requireActual('../../test/mocks/expoSqlite'));

const { mockResetDatabases } = jest.requireMock('expo-sqlite');

beforeEach(() => mockResetDatabases());

const row = (assetId: string, over: Partial<Row> = {}): Row => ({
  assetId,
  modifiedAt: 1_700_000_000_000,
  dedupeHash: null,
  itemId: null,
  state: 'pending',
  favourite: false,
  shared: null,
  lastError: null,
  ...over,
});

describe('BackupIndex', () => {
  it('index stores no plaintext: the schema has exactly the ADR columns', async () => {
    await BackupIndex.open();
    const db = await openDatabaseAsync('backup.db');
    const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(assets)');
    expect(cols.map((c) => c.name).sort()).toEqual(
      [
        'asset_id',
        'dedupe_hash',
        'favourite',
        'item_id',
        'last_error',
        'modified_at',
        'shared',
        'state',
      ].sort(),
    );
    const tables = await db.getAllAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table'",
    );
    expect(tables.map((t) => t.name)).toEqual(['assets']);
  });

  it('puts and gets a row, flags and all', async () => {
    const ix = await BackupIndex.open();
    const r = row('A1', {
      dedupeHash: 'ab'.repeat(32),
      itemId: 'item-1',
      state: 'uploaded',
      favourite: true,
      shared: false,
    });
    await ix.put(r);
    expect(await ix.get('A1')).toEqual(r);
    expect(await ix.get('nope')).toBeNull();
  });

  it('counts: never-upload photos are not counted', async () => {
    const ix = await BackupIndex.open();
    await ix.put(row('A1', { state: 'uploaded', itemId: 'i1' }));
    await ix.put(row('A2', { state: 'uploaded', itemId: 'i2' }));
    await ix.put(row('A3'));
    await ix.put(row('A4'));
    await ix.markNever('A4');
    expect(await ix.counts()).toEqual({ total: 3, uploaded: 2, pending: 1 });
  });

  it('markNever survives a put of the same asset', async () => {
    const ix = await BackupIndex.open();
    await ix.markNever('A1');
    await ix.put(row('A1', { modifiedAt: 5 }));
    expect(await ix.get('A1')).toMatchObject({ state: 'never', modifiedAt: 5 });
  });

  it('choosing a photo trashed from the phone lets it back up again', async () => {
    const ix = await BackupIndex.open();
    await ix.markNever('A1');
    await ix.put(row('A2', { state: 'uploaded', itemId: 'i2' }));
    await ix.unmarkNever('A1');
    await ix.unmarkNever('A2');
    expect(await ix.get('A1')).toMatchObject({ state: 'pending' });
    expect(await ix.get('A2')).toMatchObject({ state: 'uploaded' });
  });

  it('reopening keeps the rows', async () => {
    await (await BackupIndex.open()).put(row('A1'));
    expect(await (await BackupIndex.open()).all()).toEqual([row('A1')]);
  });

  it('finds the phone asset backed up as a box item', async () => {
    const ix = await BackupIndex.open();
    await ix.put(row('A1', { state: 'uploaded', itemId: 'i1' }));
    await ix.put(row('A2'));
    expect(await ix.byItem('i1')).toMatchObject({ assetId: 'A1' });
    expect(await ix.byItem('nope')).toBeNull();
  });
});
