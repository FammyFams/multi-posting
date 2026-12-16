export type Params = (string | number | null | Uint8Array)[];
export interface SqlDatabase {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params?: Params): Promise<{ changes: number; lastInsertRowId: number }>;
  getFirstAsync<T>(sql: string, params?: Params): Promise<T | null>;
  getAllAsync<T>(sql: string, params?: Params): Promise<T[]>;
  withTransactionAsync(fn: () => Promise<void>): Promise<void>;
}
// Expo transactions include unrelated statements issued on the same connection.
const tails = new WeakMap<SqlDatabase, Promise<void>>();
export function serialize<T>(db: SqlDatabase, work: () => Promise<T>) {
  const next = (tails.get(db) ?? Promise.resolve()).then(work);
  tails.set(
    db,
    next.then(
      () => undefined,
      () => undefined,
    ),
  );
  return next;
}
