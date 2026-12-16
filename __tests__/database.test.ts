import { test, expect } from '@jest/globals';
import { sqljsDatabase } from '../src/data/__testutils__/sqljsDatabase';
import { migrate } from '../src/data/migrations';
test('empty database upgrades once', async () => {
  const db = await sqljsDatabase();
  await migrate(db);
  await migrate(db);
  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 1 });
});
