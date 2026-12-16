import { openDatabaseAsync } from 'expo-sqlite';
import type { SqlDatabase } from './sql';
import { migrate } from './migrations';
export async function openDatabase(name = 'multi-posting.db'): Promise<SqlDatabase> {
  const native = await openDatabaseAsync(name);
  const db: SqlDatabase = {
    execAsync: (sql) => native.execAsync(sql),
    runAsync: (sql, params = []) => native.runAsync(sql, params),
    getFirstAsync: (sql, params = []) => native.getFirstAsync(sql, params),
    getAllAsync: (sql, params = []) => native.getAllAsync(sql, params),
    withTransactionAsync: (fn) => native.withTransactionAsync(fn),
  };
  await db.execAsync('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  await migrate(db);
  return db;
}
