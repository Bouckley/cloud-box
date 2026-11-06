// expo-sqlite's async API over Node's built-in SQLite, so index tests run
// real SQL. Only the calls the app uses; each open is a fresh in-memory
// database unless the same name is opened again in one test file.
type Params = (string | number | null)[];
type Statement = {
  run(...p: Params): { changes: number | bigint; lastInsertRowid: number | bigint };
  get(...p: Params): unknown;
  all(...p: Params): unknown[];
};
type DatabaseSync = { exec(sql: string): void; prepare(sql: string): Statement };

// Node's built-in SQLite (Jest runs on Node; the app has no Node types).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (path: string) => DatabaseSync;
};

const open = new Map<string, DatabaseSync>();

function args(params: unknown[]): Params {
  const flat = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
  return flat.map((v) => (typeof v === 'boolean' ? Number(v) : (v as string | number | null)));
}

class MockSQLiteDatabase {
  constructor(private db: DatabaseSync) {}
  async execAsync(sql: string) {
    this.db.exec(sql);
  }
  async runAsync(sql: string, ...params: unknown[]) {
    const r = this.db.prepare(sql).run(...args(params));
    return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
  }
  async getFirstAsync<T>(sql: string, ...params: unknown[]): Promise<T | null> {
    return (this.db.prepare(sql).get(...args(params)) as T | undefined) ?? null;
  }
  async getAllAsync<T>(sql: string, ...params: unknown[]): Promise<T[]> {
    return this.db.prepare(sql).all(...args(params)) as T[];
  }
  async closeAsync() {}
}

export async function openDatabaseAsync(name: string) {
  let db = open.get(name);
  if (!db) {
    db = new DatabaseSync(':memory:');
    open.set(name, db);
  }
  return new MockSQLiteDatabase(db);
}

/** Forgets every database (call in beforeEach). */
export function mockResetDatabases() {
  open.clear();
}
