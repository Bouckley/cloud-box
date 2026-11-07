import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

/**
 * One photo or video's backup record (ADR 0011). Ids, a keyed hash and flags
 * only: never a name, date, place or anything decrypted. `lastError` holds
 * an error code, not a message.
 */
export type Row = {
  assetId: string;
  /** The library's modification time, to notice an edit. */
  modifiedAt: number;
  dedupeHash: string | null;
  itemId: string | null;
  /** `never`: moved to Trash from the phone, so never uploaded again. */
  state: 'pending' | 'uploaded' | 'never';
  favourite: boolean;
  /** In an iCloud Shared Library; null = unknown (iOS doesn't say). */
  shared: boolean | null;
  lastError: string | null;
};

type Stored = {
  asset_id: string;
  modified_at: number;
  dedupe_hash: string | null;
  item_id: string | null;
  state: Row['state'];
  favourite: number;
  shared: number | null;
  last_error: string | null;
};

const SCHEMA = `
CREATE TABLE IF NOT EXISTS assets (
  asset_id    TEXT PRIMARY KEY,
  modified_at INTEGER NOT NULL,
  dedupe_hash TEXT,
  item_id     TEXT,
  state       TEXT NOT NULL CHECK (state IN ('pending', 'uploaded', 'never')),
  favourite   INTEGER NOT NULL DEFAULT 0,
  shared      INTEGER,
  last_error  TEXT
);`;

const fromStored = (s: Stored): Row => ({
  assetId: s.asset_id,
  modifiedAt: s.modified_at,
  dedupeHash: s.dedupe_hash,
  itemId: s.item_id,
  state: s.state,
  favourite: s.favourite === 1,
  shared: s.shared === null ? null : s.shared === 1,
  lastError: s.last_error,
});

/** The phone's local backup index, in SQLite. */
export class BackupIndex {
  private constructor(private db: SQLiteDatabase) {}

  static async open(): Promise<BackupIndex> {
    const db = await openDatabaseAsync('backup.db');
    await db.execAsync(SCHEMA);
    return new BackupIndex(db);
  }

  async get(assetId: string): Promise<Row | null> {
    const s = await this.db.getFirstAsync<Stored>(
      'SELECT * FROM assets WHERE asset_id = ?',
      assetId,
    );
    return s ? fromStored(s) : null;
  }

  /** The phone asset backed up as this box item, if any. */
  async byItem(itemId: string): Promise<Row | null> {
    const s = await this.db.getFirstAsync<Stored>(
      'SELECT * FROM assets WHERE item_id = ? LIMIT 1',
      itemId,
    );
    return s ? fromStored(s) : null;
  }

  /** Every phone asset backed up as this box item (dedupe can map several to one). */
  async allByItem(itemId: string): Promise<Row[]> {
    const rows = await this.db.getAllAsync<Stored>(
      'SELECT * FROM assets WHERE item_id = ? ORDER BY asset_id',
      itemId,
    );
    return rows.map(fromStored);
  }

  /** Saves a row. A photo marked `never` stays `never`. */
  async put(r: Row): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO assets
         (asset_id, modified_at, dedupe_hash, item_id, state, favourite, shared, last_error)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (asset_id) DO UPDATE SET
         modified_at = excluded.modified_at,
         dedupe_hash = excluded.dedupe_hash,
         item_id     = excluded.item_id,
         state       = CASE WHEN assets.state = 'never' THEN 'never' ELSE excluded.state END,
         favourite   = excluded.favourite,
         shared      = excluded.shared,
         last_error  = excluded.last_error`,
      r.assetId,
      r.modifiedAt,
      r.dedupeHash,
      r.itemId,
      r.state,
      r.favourite ? 1 : 0,
      r.shared === null ? null : r.shared ? 1 : 0,
      r.lastError,
    );
  }

  async markNever(assetId: string): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO assets (asset_id, modified_at, state) VALUES (?, 0, 'never')
       ON CONFLICT (asset_id) DO UPDATE SET state = 'never'`,
      assetId,
    );
  }

  /** The person chose a photo they had trashed from the phone: back it up again. */
  async unmarkNever(assetId: string): Promise<void> {
    await this.db.runAsync(
      `UPDATE assets SET state = 'pending' WHERE asset_id = ? AND state = 'never'`,
      assetId,
    );
  }

  /** Photos to back up (all but `never`), and how many are uploaded or waiting. */
  async counts(): Promise<{ total: number; uploaded: number; pending: number }> {
    const c = await this.db.getFirstAsync<{ uploaded: number | null; pending: number | null }>(
      `SELECT SUM(state = 'uploaded') AS uploaded, SUM(state = 'pending') AS pending FROM assets`,
    );
    const uploaded = c?.uploaded ?? 0;
    const pending = c?.pending ?? 0;
    return { total: uploaded + pending, uploaded, pending };
  }

  async all(): Promise<Row[]> {
    const rows = await this.db.getAllAsync<Stored>('SELECT * FROM assets ORDER BY asset_id');
    return rows.map(fromStored);
  }
}
