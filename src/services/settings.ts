import { z } from 'zod';
import { DEFAULT_RETRY_POLICY } from '../core/types';
import { migrate } from '../data/migrations';
import type { Repositories } from '../data/repositories';
import { serialize, type SqlDatabase } from '../data/sql';
import type { AppSettings, SettingsService } from './appServices.types';
import type { EngineRunner } from './publishing';

const schema = z.object({
  defaultGroupId: z.string().nullable().default(null),
  rememberLastGroup: z.boolean().default(true),
  lastGroupIds: z.array(z.string()).default([]),
  wifiOnly: z.boolean().default(false),
  autoRetry: z.boolean().default(true),
  maxAttempts: z.number().int().positive().default(DEFAULT_RETRY_POLICY.maxAttempts),
  notifications: z.boolean().default(false),
  deleteLocalCopiesAfterPublish: z.boolean().default(true),
  templates: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string(),
        title: z.string(),
        description: z.string(),
        hashtags: z.array(z.string()),
      }),
    )
    .default([]),
});

export function createSettingsService(
  db: SqlDatabase,
  repo: Repositories,
  disconnect: (id: string) => Promise<void>,
  deleteVideos: () => void,
  runner: Pick<EngineRunner, 'pause' | 'unpause'>,
): SettingsService {
  const get = async () => (await repo.getSetting('app', schema)) ?? schema.parse({});
  let pending = Promise.resolve();
  function enqueue<T>(work: () => Promise<T>) {
    const task = pending.then(work);
    pending = task.then(
      () => undefined,
      () => undefined,
    );
    return task;
  }
  return {
    get,
    update(patch: Partial<AppSettings>) {
      return enqueue(async () => {
        const value = schema.parse({ ...(await get()), ...patch });
        await repo.setSetting('app', value);
        return value;
      });
    },
    diagnostics: () =>
      serialize(db, async () => {
        const counts = await db.getFirstAsync<{
          accounts: number;
          videos: number;
          jobs: number;
          destinations: number;
        }>(`
        SELECT (SELECT count(*) FROM accounts) accounts, (SELECT count(*) FROM videos) videos,
        (SELECT count(*) FROM jobs) jobs, (SELECT count(*) FROM destinations) destinations`);
        return counts ?? {};
      }),
    deleteAllData() {
      return enqueue(async () => {
        await runner.pause();
        try {
          const results = await Promise.allSettled((await repo.listAccounts()).map((a) => disconnect(a.id)));
          // Keep the IDs of failed Keychain removals so deletion can be retried.
          if (results.some((r) => r.status === 'rejected'))
            throw new Error('Could not remove all credentials. Retry deletion.');
          deleteVideos();
          await serialize(db, () =>
            db.withTransactionAsync(() =>
              db.execAsync(`
            DROP TABLE destination_events;
            DROP TABLE destinations;
            DROP TABLE jobs;
            DROP TABLE videos;
            DROP TABLE group_members;
            DROP TABLE groups;
            DROP TABLE accounts;
            DROP TABLE settings;
            PRAGMA user_version=0;`),
            ),
          );
          await migrate(db);
        } finally {
          runner.unpause();
        }
      });
    },
  };
}
