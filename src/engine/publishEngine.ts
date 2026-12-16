import type { PublishAdapter, StepContext, StepResult, ReconcileResult } from '../core/adapter';
import type {
  AccountMode,
  ClassifiedError,
  LocalVideo,
  Platform,
  PublishDestination as Destination,
  RetryPolicy,
} from '../core/types';
import { decideAfterError, needsReconciliation } from '../core/retry';
import type { Repositories } from '../data/repositories';
import type { createLogger } from './logger';

type Repo = Pick<
  Repositories,
  'getDestination' | 'listRunnable' | 'updateDestination' | 'getJob' | 'retryBaseline' | 'resumePhase'
>;
export interface EngineDependencies {
  repo: Repo;
  adapters: (platform: Platform, mode: AccountMode) => PublishAdapter;
  tokens: { getAccessToken: (accountId: string) => Promise<string> };
  videos: { getVideo: (id: string) => Promise<LocalVideo | null> };
  clock: () => number;
  policy: RetryPolicy;
  logger: ReturnType<typeof createLogger>;
  rand?: () => number;
}
export type ActionResult =
  { ok: true } | { ok: false; reason: 'in_flight' | 'invalid_status' | 'missing' | 'busy' };
type Patch = Parameters<Repo['updateDestination']>[1];
let running = false;
const locks = new Set<string>();
export class PublishEngine {
  private readonly listeners = new Set<(id: string) => void>();
  constructor(private readonly deps: EngineDependencies) {}
  subscribe(listener: (id: string) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  private notify(id: string) {
    for (const fn of this.listeners) {
      try {
        fn(id);
      } catch {
        this.deps.logger.warn('Publish listener failed');
      }
    }
  }
  private async save(d: Destination, patch: Patch) {
    const updatedAt = this.deps.clock();
    await this.deps.repo.updateDestination(d.id, { ...patch, updatedAt }, d.status);
    Object.assign(d, patch, { updatedAt });
    this.notify(d.id);
  }
  async runOnce() {
    if (running) return;
    running = true;
    try {
      for (const row of await this.deps.repo.listRunnable(this.deps.clock())) {
        if (locks.has(row.id)) continue;
        locks.add(row.id);
        try {
          const d = await this.deps.repo.getDestination(row.id);
          if (d && d.status === row.status && (!d.nextAttemptAt || d.nextAttemptAt <= this.deps.clock()))
            await this.process(d);
        } catch {
          this.deps.logger.error('Destination processing failed');
        } finally {
          locks.delete(row.id);
        }
      }
    } finally {
      running = false;
    }
  }
  private async fail(d: Destination, error: ClassifiedError, unknown = false) {
    const { repo, policy, clock, rand } = this.deps;
    const attemptCount = d.attemptCount - (await repo.retryBaseline(d.id));
    const decision = decideAfterError({ attemptCount }, error, policy, clock(), unknown, rand);
    // A processing/publishing retry must stay in its phase to avoid a second upload.
    const stay = decision.status === 'queued' && d.status !== 'uploading';
    await this.save(d, {
      nextAttemptAt: decision.nextAttemptAt,
      ...(stay ? {} : { status: decision.status }),
      lastError: error,
      attemptCount: d.attemptCount + 1,
    });
  }
  private async process(d: Destination) {
    const { repo, adapters, videos, tokens, clock } = this.deps;
    const adapter = adapters(d.platform, d.snapshot.mode);
    if (
      adapter.mode !== d.snapshot.mode ||
      adapter.platform !== d.platform ||
      d.accountId !== d.snapshot.accountId ||
      d.snapshot.platform !== d.platform
    ) {
      return this.fail(d, {
        kind: 'permanent',
        code: 'adapter_mismatch',
        message: 'Account and adapter do not match',
      });
    }
    const job = await repo.getJob(d.jobId);
    const video = job && (await videos.getVideo(job.videoId));
    if (!video)
      return this.fail(d, { kind: 'validation', code: 'video_missing', message: 'Video unavailable' });
    const ctx: StepContext = {
      video,
      now: clock,
      getAccessToken: () => tokens.getAccessToken(d.accountId),
      onProgress: () => this.notify(d.id),
      saveProgress: (patch) => this.save(d, { progress: { ...d.progress, ...patch } }),
    };
    if (d.status === 'queued') {
      try {
        const identity = await adapter.verifyIdentity(await ctx.getAccessToken());
        if (identity.remoteId !== d.snapshot.remoteId)
          return this.fail(d, {
            kind: 'identity_mismatch',
            code: 'wrong_account',
            message: 'Connected account has changed',
          });
      } catch (error) {
        const classified = adapter.classifyError(error);
        return this.fail(
          d,
          needsReconciliation(classified) ? { ...classified, kind: 'network' } : classified,
        );
      }
      await this.save(d, { status: 'uploading', nextAttemptAt: null, lastError: null });
    }
    if (d.status === 'uploading' && d.attemptCount > 0) {
      const phase = await repo.resumePhase(d.id);
      if (phase) await this.save(d, { status: phase });
    }
    if (d.progress.pendingSideEffect) return this.reconcile(d, adapter, ctx);
    let result: StepResult;
    try {
      result = await adapter.step(d, ctx);
    } catch (error) {
      result = { type: 'error', error: adapter.classifyError(error) };
    }
    const progress = { ...d.progress, ...result.progress };
    if (result.type === 'error') {
      if (needsReconciliation(result.error)) {
        await this.save(d, { progress });
        return this.reconcile(d, adapter, ctx);
      }
      await this.save(d, { progress });
      return this.fail(d, result.error);
    }
    delete progress.pendingSideEffect;
    if (result.type === 'wait')
      return this.save(d, { progress, nextAttemptAt: clock() + result.delayMs, lastError: null });
    return this.advance(d, result.status, progress);
  }
  private async advance(d: Destination, status: Destination['status'], progress: Destination['progress']) {
    if (status === 'published' && d.status === 'uploading') await this.save(d, { status: 'processing' });
    await this.save(d, {
      status,
      progress,
      nextAttemptAt: null,
      lastError: null,
      completedAt: status === 'published' ? this.deps.clock() : null,
    });
  }
  private async reconcile(d: Destination, adapter: PublishAdapter, ctx: StepContext) {
    let result: ReconcileResult;
    try {
      result = await adapter.reconcile(d, ctx);
    } catch (error) {
      const classified = adapter.classifyError(error);
      return this.fail(d, needsReconciliation(classified) ? { ...classified, kind: 'network' } : classified);
    }
    if (result.type === 'unknown')
      return this.fail(d, { kind: 'unknown_outcome', code: 'unconfirmed', message: result.reason }, true);
    const progress = { ...d.progress };
    delete progress.pendingSideEffect;
    if (result.type === 'not_started')
      return this.save(d, { progress, nextAttemptAt: null, lastError: null });
    const status = result.type === 'confirmed_published' ? 'published' : result.status;
    if (status === d.status)
      return this.save(d, {
        progress: { ...progress, ...result.progress },
        nextAttemptAt: null,
        lastError: null,
      });
    return this.advance(d, status, { ...progress, ...result.progress });
  }
  private async action(
    id: string,
    action: 'cancel' | 'retry' | 'verify',
    permalink?: string,
  ): Promise<ActionResult> {
    const d = await this.deps.repo.getDestination(id);
    if (!d) return { ok: false, reason: 'missing' };
    if (['uploading', 'processing', 'publishing'].includes(d.status))
      return { ok: false, reason: 'in_flight' };
    if (locks.has(id)) return { ok: false, reason: 'busy' };
    locks.add(id);
    try {
      if (
        action === 'cancel' &&
        ['draft', 'queued', 'failed', 'needs_authorization', 'needs_verification'].includes(d.status)
      ) {
        await this.save(d, { status: 'cancelled', nextAttemptAt: null, completedAt: this.deps.clock() });
      } else if (action === 'retry' && ['failed', 'needs_authorization'].includes(d.status)) {
        await this.save(d, {
          status: 'queued',
          nextAttemptAt: null,
          lastError: null,
          progress: d.lastError?.kind === 'remote_processing' ? {} : d.progress,
        });
      } else if (action === 'verify' && d.status === 'needs_verification') {
        const progress = { ...d.progress };
        delete progress.pendingSideEffect;
        if (permalink) progress.permalink = permalink;
        await this.advance(d, 'published', progress);
      } else return { ok: false, reason: 'invalid_status' };
      return { ok: true };
    } finally {
      locks.delete(id);
    }
  }
  cancel(id: string) {
    return this.action(id, 'cancel');
  }
  retry(id: string) {
    return this.action(id, 'retry');
  }
  markVerified(id: string, permalink?: string) {
    return this.action(id, 'verify', permalink);
  }
}
