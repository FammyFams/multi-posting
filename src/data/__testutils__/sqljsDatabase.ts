import initSqlJs from 'sql.js';
import type { Params, SqlDatabase } from '../sql';
const ready = initSqlJs();
export async function sqljsDatabase(): Promise<SqlDatabase> {
  const SQL = await ready;
  const db = new SQL.Database();
  db.run('PRAGMA foreign_keys = ON');
  function rows<T>(sql: string, params: Params = []) {
    const stmt = db.prepare(sql);
    try {
      stmt.bind(params);
      const result: T[] = [];
      while (stmt.step()) result.push(stmt.getAsObject() as T);
      return result;
    } finally {
      stmt.free();
    }
  }
  return {
    async execAsync(sql) {
      db.exec(sql);
    },
    async runAsync(sql, params = []) {
      db.run(sql, params);
      return {
        changes: db.getRowsModified(),
        lastInsertRowId: Number(db.exec('SELECT last_insert_rowid()')[0]?.values[0]?.[0]),
      };
    },
    async getFirstAsync<T>(sql: string, params?: Params) {
      return rows<T>(sql, params)[0] ?? null;
    },
    async getAllAsync<T>(sql: string, params?: Params) {
      return rows<T>(sql, params);
    },
    async withTransactionAsync(fn) {
      db.run('BEGIN');
      try {
        await fn();
        db.run('COMMIT');
      } catch (error) {
        db.run('ROLLBACK');
        throw error;
      }
    },
  };
}
