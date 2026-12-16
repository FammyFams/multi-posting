import type { PublishAdapter } from '../core/adapter';
import { buildSnapshot } from '../core/destinations';
import type { PublishJob } from '../core/types';
import { DuplicateDestinationError, type Repositories } from '../data/repositories';
import { serialize, type SqlDatabase } from '../data/sql';
import type { PublishEngine } from '../engine/publishEngine';
import type { PublishingService } from './appServices.types';

export class EngineRunner {
  private timer?: ReturnType<typeof setTimeout>;
  private active?: Promise<void>;
  private requested = false;
  private paused = false;

  constructor(
    private engine: Pick<PublishEngine, 'runOnce'>,
    private nextAttempt: () => Promise<number | null>,
    private onError: () => void,
  ) {}

  start = () => {
    void this.resume().catch(this.onError);
  };

  resume = (): Promise<void> => {
    if (this.paused) return Promise.resolve();
    clearTimeout(this.timer);
    this.requested = true;
    this.active ??= this.run();
    return this.active;
  };

  private async run() {
    try {
      while (this.requested && !this.paused) {
        this.requested = false;
        await this.engine.runOnce();
        const next = await this.nextAttempt();
        if (!this.paused && !this.requested && next !== null)
          this.timer = setTimeout(this.start, Math.min(300_000, Math.max(1000, next - Date.now())));
      }
    } finally {
      this.active = undefined;
    }
  }

  async pause() {
    this.paused = true;
    clearTimeout(this.timer);
    await this.active?.catch(this.onError);
  }

  unpause() {
    this.paused = false;
  }
}

export async function nextAttempt(repo: Repositories) {
  const rows = await repo.listRunnable(Number.MAX_SAFE_INTEGER);
  if (!rows.length) return null;
  return rows.reduce((earliest, d) => Math.min(earliest, d.nextAttemptAt ?? 0), Infinity);
}

type Listener = Parameters<PublishingService['subscribe']>[0];

export function createProgress(onError: () => void) {
  const listeners = new Set<Listener>();
  const values = new Map<string, number>();
  let last = -Infinity;
  function notify() {
    last = Date.now();
    broadcast();
  }
  // Status changes bypass the progress throttle and must not delay the next progress tick.
  function broadcast() {
    for (const listener of listeners) {
      try {
        listener(Object.fromEntries(values));
      } catch {
        onError();
      }
    }
  }
  return {
    /** Status changed (engine saved a destination): listeners refetch history. */
    changed: broadcast,
    subscribe(listener: Listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    track(adapter: PublishAdapter): PublishAdapter {
      return {
        ...adapter,
        async step(d, ctx) {
          try {
            return await adapter.step(d, {
              ...ctx,
              onProgress(sent, total) {
                if (total <= 0) return;
                values.set(d.id, Math.max(0, Math.min(1, sent / total)));
                if (Date.now() - last >= 250) notify();
              },
            });
          } finally {
            if (values.delete(d.id)) notify();
          }
        },
      };
    },
  };
}

// Check all jobs (including reposts) and synchronously remove the copy while
// serialized with destination inserts. Keep the video row for duplicate checks.
export function cleanupVideo(db: SqlDatabase, destinationId: string, remove: (uri: string) => void) {
  return serialize(db, async () => {
    const row = await db.getFirstAsync<{ uri: string }>(
      `
      SELECT local_uri uri FROM videos
      WHERE id=(SELECT video_id FROM destinations WHERE id=?)
      AND NOT EXISTS (SELECT 1 FROM destinations d WHERE d.video_id=videos.id
                      AND d.status NOT IN ('published','cancelled'))`,
      [destinationId],
    );
    if (row) remove(row.uri);
  });
}

interface Dependencies {
  db: SqlDatabase;
  repo: Repositories;
  engine: Pick<PublishEngine, 'retry' | 'cancel' | 'markVerified'>;
  runner: Pick<EngineRunner, 'start' | 'resume'>;
  subscribe: PublishingService['subscribe'];
  uuid: () => string;
  cleanup: (id: string) => Promise<void>;
  fileExists: (uri: string) => boolean;
}

export function createPublishingService({
  db,
  repo,
  engine,
  runner,
  subscribe,
  uuid,
  cleanup,
  fileExists,
}: Dependencies): PublishingService {
  async function requireVideo(id: string) {
    const video = await repo.getVideo(id);
    if (!video || !fileExists(video.localUri))
      throw new Error('Select the video again to restore its local copy.');
  }
  return {
    findExisting: repo.findExistingDestinations,
    subscribe,
    resume: runner.resume,
    async publish(request) {
      if (!request.destinations.length) throw new Error('Select at least one destination.');
      const accounts = new Map((await repo.listAccounts()).map((a) => [a.id, a]));
      const seen = new Set<string>();
      const destinations = request.destinations.map(({ accountId, metadata }) => {
        if (seen.has(accountId)) throw new DuplicateDestinationError([accountId]);
        seen.add(accountId);
        const account = accounts.get(accountId);
        if (!account || account.authStatus !== 'ok')
          throw new Error('Reconnect the selected account before publishing.');
        return { snapshot: buildSnapshot(account), metadata };
      });
      const { video, caption, groupIds, rightsConfirmedAt, consentVersion } = request;
      await requireVideo(video.id);
      const job: PublishJob = {
        id: uuid(),
        videoId: video.id,
        caption,
        groupIds,
        rightsConfirmedAt,
        consentVersion,
        createdAt: Date.now(),
      };
      await repo.createJobWithDestinations(job, destinations);
      runner.start();
      return job;
    },
    async history(limit = 50) {
      const rows = await serialize(db, () =>
        db.getAllAsync<{ id: string; destinationId: string | null }>(
          `
        SELECT j.id, d.id destinationId FROM
        (SELECT id, created_at, rowid seq FROM jobs ORDER BY created_at DESC,rowid DESC LIMIT ?) j
        LEFT JOIN destinations d ON d.job_id=j.id ORDER BY j.created_at DESC,j.seq DESC,d.rowid`,
          [limit],
        ),
      );
      const ids = new Map<string, string[]>();
      for (const { id, destinationId } of rows) {
        if (!ids.has(id)) ids.set(id, []);
        if (destinationId) ids.get(id)?.push(destinationId);
      }
      const result = [];
      for (const [id, items] of ids) {
        const job = await repo.getJob(id);
        if (!job) continue;
        const video = await repo.getVideo(job.videoId);
        const destinations = (await Promise.all(items.map(repo.getDestination))).filter((d) => d !== null);
        result.push({ job, video, destinations });
      }
      return result;
    },
    async retry(id) {
      const result = await engine.retry(id);
      if (!result.ok) throw new Error('Cannot retry destination: ' + result.reason);
      runner.start();
    },
    async cancel(id) {
      const result = await engine.cancel(id);
      if (!result.ok) return { cancelled: false, reason: result.reason };
      await cleanup(id);
      return { cancelled: true };
    },
    async markVerified(id, link) {
      const result = await engine.markVerified(id, link);
      if (!result.ok) throw new Error('Cannot verify destination: ' + result.reason);
      await cleanup(id);
    },
    async repost(id) {
      const d = await repo.getDestination(id);
      if (!d || d.status !== 'published') throw new Error('Only published posts can be posted again.');
      const account = await repo.getAccount(d.accountId);
      if (
        !account ||
        account.authStatus !== 'ok' ||
        account.remoteId !== d.snapshot.remoteId ||
        account.mode !== d.snapshot.mode ||
        account.platform !== d.platform
      )
        throw new Error('Reconnect this account first.');
      const job = await repo.getJob(d.jobId);
      if (!job) throw new Error('Job missing.');
      await requireVideo(job.videoId);
      await repo.createRepost(id);
      runner.start();
    },
  };
}
