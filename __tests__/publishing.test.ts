import {
  createRepositories,
  DuplicateDestinationError,
  DestinationConflictError,
} from '../src/data/repositories';
import { sqljsDatabase } from '../src/data/__testutils__/sqljsDatabase';
import { migrate } from '../src/data/migrations';
import type { ConnectedAccount, GroupDefaults, Platform } from '../src/core/types';
import { buildSnapshot } from '../src/core/destinations';
import { buildMetadata, validateInstagramCaption } from '../src/core/captions';
import { test, expect, jest } from '@jest/globals';
import { z } from 'zod';
import { PublishEngine } from '../src/engine/publishEngine';
import { createLogger } from '../src/engine/logger';
import { createMockAdapter, type MockOptions, type MockScenario } from '../src/platforms/mock/mockAdapter';
import type { PublishAdapter } from '../src/core/adapter';
import { validateVideoCommon } from '../src/core/validation';
export const defaults: GroupDefaults = {
  hashtags: ['a', '#A', 'B'],
  youtube: {
    titleTemplate: '{caption_first_line}',
    descriptionTemplate: '{caption}\n{hashtags}',
    privacy: 'private',
    madeForKids: false,
    categoryId: '22',
    tags: [],
  },
  instagram: { captionTemplate: '{caption}\n{hashtags}', shareToFeed: true },
};
export const video = {
  id: 'v',
  assetId: null,
  fingerprint: 'fp',
  localUri: 'file:///test',
  sizeBytes: 10,
  durationMs: 100,
  width: 10,
  height: 10,
  mimeType: 'video/mp4',
  createdAt: 0,
};
export const job = {
  id: 'j',
  videoId: 'v',
  caption: 'hello',
  groupIds: ['g'],
  rightsConfirmedAt: 1,
  consentVersion: '1',
  createdAt: 2,
};
export function account(platform: Platform): ConnectedAccount {
  return {
    id: platform,
    platform,
    mode: 'demo',
    remoteId: 'demo-' + platform,
    displayName: 'Same',
    handle: null,
    avatarUrl: null,
    authStatus: 'ok',
    connectedAt: 1,
    lastVerifiedAt: 1,
  };
}
export function item(platform: Platform) {
  return {
    id: platform,
    snapshot: buildSnapshot(account(platform)),
    metadata: buildMetadata(platform, defaults, 'hello'),
  };
}
export async function setup() {
  const db = await sqljsDatabase();
  await migrate(db);
  let id = 0;
  const repo = createRepositories(db, () => String(++id));
  await repo.upsertByFingerprint(video);
  for (const platform of ['instagram', 'youtube'] as const) await repo.upsertAccount(account(platform));
  return { db, repo };
}
const yt = item('youtube');
test('double publish across concurrent callers rejects the second transaction', async () => {
  const { repo } = await setup();
  const publish = () => repo.createJobWithDestinations(job, [yt]);
  const [one, two] = await Promise.allSettled([publish(), publish()]);
  expect(one.status).toBe('fulfilled');
  expect(two).toMatchObject({ status: 'rejected', reason: { accountIds: ['youtube'] } });
  expect(await repo.getJob('j')).toEqual(job);
});
test('unique index rolls back a mixed job even for duplicate input within it', async () => {
  const { repo } = await setup();
  await expect(
    repo.createJobWithDestinations(job, [item('instagram'), yt, { ...yt, id: 'new' }]),
  ).rejects.toThrow(DuplicateDestinationError);
  expect(await repo.getJob('j')).toBeNull();
  expect(await repo.listRunnable(10)).toHaveLength(0);
});
test('explicit repost bypasses active duplicate and cancellation frees original', async () => {
  const { repo } = await setup();
  await repo.createJobWithDestinations(job, [yt]);
  const repost = await repo.createRepost('youtube');
  expect(await repo.getDestination(repost)).toMatchObject({
    isRepost: true,
    metadata: yt.metadata,
    snapshot: yt.snapshot,
  });
  expect(await repo.findExistingDestinations('v', ['youtube'])).toHaveLength(1);
  await repo.updateDestination('youtube', { status: 'cancelled' }, 'queued');
  await expect(repo.updateDestination('youtube', { status: 'uploading' }, 'queued')).rejects.toThrow(
    DestinationConflictError,
  );
  await repo.createJobWithDestinations({ ...job, id: 'new' }, [{ ...yt, id: 'new' }]);
  expect(await repo.listRunnable(10 ** 13)).toHaveLength(2);
});
test('upsert preserves ids and history survives disconnect', async () => {
  const { repo } = await setup();
  expect(await repo.upsertAccount({ ...account('youtube'), id: 'other' })).toMatchObject({ id: 'youtube' });
  expect(await repo.upsertByFingerprint({ ...video, id: 'new' })).toMatchObject({ id: 'v' });
  await repo.createGroup({
    name: 'First',
    id: 'g',
    memberAccountIds: ['youtube'],
    createdAt: 1,
    updatedAt: 1,
    sortOrder: 0,
    defaults,
  });
  await repo.renameGroup('g', 'Next');
  await repo.setMembers('g', ['instagram', 'youtube']);
  await repo.updateDefaults('g', { ...defaults, hashtags: [] });
  await repo.createJobWithDestinations(job, [yt]);
  await repo.deleteAccount('youtube');
  expect(await repo.listGroups()).toMatchObject([
    { name: 'Next', defaults: { hashtags: [] }, memberAccountIds: ['instagram'] },
  ]);
  expect(await repo.getDestination('youtube')).toMatchObject({ snapshot: yt.snapshot });
  await repo.deleteGroup('g');
  expect(await repo.listGroups()).toEqual([]);
});
test('settings and destination JSON reject malformed data', async () => {
  const { db, repo } = await setup();
  await repo.setSetting('count', 1);
  expect(await repo.getSetting('count', z.number())).toBe(1);
  await expect(repo.getSetting('count', z.string())).rejects.toThrow('value_json');
  await expect(repo.setSetting('accessToken', 'secret')).rejects.toThrow('Credentials');
  await repo.createJobWithDestinations(job, [yt]);
  await db.execAsync("UPDATE destinations SET progress_json='[]'");
  await expect(repo.listRunnable(3)).rejects.toThrow('progress_json');
});
async function engineSetup(
  scenario: MockScenario | MockOptions,
  platform: Platform = 'youtube',
  both = false,
) {
  const { repo, db } = await setup();
  await repo.createJobWithDestinations(job, both ? [yt, item('instagram')] : [item(platform)]);
  const adapter = createMockAdapter(platform, scenario);
  const other = createMockAdapter('instagram');
  let now = Date.parse('2026-07-01T00:00Z');
  const deps = {
    repo,
    adapters: (p: Platform): PublishAdapter => (p === platform ? adapter : other),
    tokens: { getAccessToken: async () => 'demo' },
    videos: repo,
    clock: () => now,
    policy: { maxAttempts: 2, baseDelayMs: 100, maxDelayMs: 200 },
    logger: createLogger(() => {}),
    rand: () => 0.5,
  };
  const engine = new PublishEngine(deps);
  async function run(n = 1) {
    for (let i = 0; i < n; i++) await engine.runOnce();
  }
  return {
    repo,
    db,
    deps,
    adapter,
    engine,
    run,
    read: () => repo.getDestination(platform),
    tick: (ms: number) => {
      now += ms;
    },
  };
}
test('partial failure retries only the failed channel', async () => {
  const { run, read, repo, engine } = await engineSetup('processing_error', 'youtube', true);
  await run(3);
  expect(await read()).toMatchObject({ status: 'failed', lastError: { kind: 'remote_processing' } });
  const ig = await repo.getDestination('instagram');
  expect(ig?.status).toBe('published');
  expect(await engine.retry('instagram')).toEqual({ ok: false, reason: 'invalid_status' });
  await engine.retry('youtube');
  await run(2);
  expect((await read())?.status).toBe('published');
  expect(await repo.getDestination('instagram')).toEqual(ig);
});
test('reauthorization permits a manual retry', async () => {
  const { run, read, engine } = await engineSetup('auth_expiry');
  await run();
  expect((await read())?.status).toBe('needs_authorization');
  await engine.retry('youtube');
  await run(2);
  expect(await read()).toMatchObject({ status: 'published', attemptCount: 1 });
});
test('backoff stops at attempt limit and manual budget survives restart', async () => {
  const { run, read, engine, tick, deps } = await engineSetup({ scenario: 'network', times: 3 });
  await run(2);
  expect(await read()).toMatchObject({ status: 'queued', attemptCount: 1, nextAttemptAt: deps.clock() + 50 });
  tick(50);
  await run();
  expect(await read()).toMatchObject({ status: 'failed', attemptCount: 2 });
  await engine.retry('youtube');
  await new PublishEngine(deps).runOnce();
  expect(await read()).toMatchObject({ status: 'queued', attemptCount: 3, nextAttemptAt: deps.clock() + 50 });
  tick(50);
  await run(2);
  expect((await read())?.status).toBe('published');
});
test('rate limit delays work', async () => {
  const { run, read, deps } = await engineSetup({ scenario: 'rate_limit', retryAfterMs: 15000 });
  await run();
  expect((await read())?.nextAttemptAt).toBe(deps.clock() + 15000);
});
test('quota reset queues until local midnight', async () => {
  const { run, read } = await engineSetup('quota_exceeded');
  await run();
  expect((await read())?.nextAttemptAt).toBe(Date.parse('2026-07-01T07:00Z'));
});
test('identity mismatch never calls step', async () => {
  const { run, read, adapter } = await engineSetup('identity_mismatch');
  const step = jest.spyOn(adapter, 'step');
  await run();
  expect(step).not.toHaveBeenCalled();
  expect(await read()).toMatchObject({ status: 'failed', lastError: { kind: 'identity_mismatch' } });
});
test.each(['demo', 'live'] as const)('rejects wrong adapter for %s before token lookup', async (mode) => {
  const { run, read, db, deps, adapter } = await engineSetup('success');
  await db.runAsync('UPDATE destinations SET snapshot_json=?', [JSON.stringify({ ...yt.snapshot, mode })]);
  deps.adapters = () => ({ ...adapter, mode: mode === 'live' ? 'demo' : 'live' });
  const token = jest.spyOn(deps.tokens, 'getAccessToken');
  await run();
  expect(token).not.toHaveBeenCalled();
  expect(await read()).toMatchObject({ status: 'failed', lastError: { kind: 'permanent' } });
});
test('unknown upload resumes with reconciled bytes', async () => {
  const { run, read } = await engineSetup({
    scenario: 'unknown_upload',
    reconcile: { type: 'resume', status: 'uploading', progress: { bytesUploaded: 2 } },
  });
  await run();
  expect((await read())?.progress).toEqual({ bytesUploaded: 2 });
  await run(2);
  expect((await read())?.status).toBe('published');
});
test('unknown publish confirmed by reconciliation', async () => {
  const { run, read } = await engineSetup(
    {
      scenario: 'unknown_publish',
      reconcile: { type: 'confirmed_published', progress: { remoteMediaId: 'done' } },
    },
    'instagram',
  );
  await run(3);
  expect(await read()).toMatchObject({ status: 'published', progress: { remoteMediaId: 'done' } });
});
test('unresolved publish stays blocked until explicit verification', async () => {
  const { run, read, engine } = await engineSetup('unknown_publish', 'instagram');
  await run(5);
  expect((await read())?.status).toBe('needs_verification');
  expect((await engine.retry('instagram')).ok).toBe(false);
  await engine.markVerified('instagram', 'https://example.org/post');
  expect(await read()).toMatchObject({
    status: 'published',
    progress: { permalink: 'https://example.org/post' },
  });
});
test('restart reconciles durable marker before permitting another step', async () => {
  const { deps, repo, read, adapter } = await engineSetup({
    scenario: 'success',
    reconcile: { type: 'not_started' },
  });
  await repo.updateDestination(
    'youtube',
    { status: 'uploading', progress: { pendingSideEffect: 'yt_upload' } },
    'queued',
  );
  const step = jest.spyOn(adapter, 'step');
  const reconcile = jest.spyOn(adapter, 'reconcile');
  await new PublishEngine(deps).runOnce();
  expect(reconcile).toHaveBeenCalledTimes(1);
  expect(step).not.toHaveBeenCalled();
  expect((await read())?.progress).toEqual({});
});
test('concurrent engines take one step and in-flight cancellation is refused', async () => {
  const { engine, deps, adapter } = await engineSetup('success');
  const change = jest.fn();
  const stop = engine.subscribe(change);
  const step = jest.spyOn(adapter, 'step');
  await Promise.all([engine.runOnce(), new PublishEngine(deps).runOnce()]);
  expect(step).toHaveBeenCalledTimes(1);
  expect(change).toHaveBeenCalled();
  stop();
  expect(await engine.cancel('youtube')).toEqual({ ok: false, reason: 'in_flight' });
});
test('cancel queued destination', async () => {
  const { engine, read, run } = await engineSetup('success');
  expect(await engine.cancel('youtube')).toEqual({ ok: true });
  await run();
  expect((await read())?.status).toBe('cancelled');
});
test('platform limits supplement common validation', () => {
  expect(validateVideoCommon(video)).toEqual([]);
  expect(
    validateVideoCommon({ ...video, mimeType: 'text/plain', durationMs: 0, sizeBytes: -1 }),
  ).toHaveLength(3);
  expect(
    validateVideoCommon(video, {
      maxBytes: 9,
      minDurationMs: 101,
      allowedMimeTypes: ['video/webm'],
      aspectRatioWarnRange: [2, 3],
    }).map((i) => i.severity),
  ).toEqual(['error', 'error', 'error', 'warning']);
});
test('metadata uses approved overrides and flags excessive IG tags without trimming them', () => {
  expect(buildMetadata('youtube', defaults, '<Hello>  there\nnext', { privacy: 'public' })).toMatchObject({
    title: 'Hello there',
    description: 'Hello  there\nnext\n#a #B',
    privacy: 'public',
  });
  const caption = '#a '.repeat(31);
  const meta = buildMetadata('instagram', defaults, '', { caption });
  expect(meta).toMatchObject({ caption });
  expect(validateInstagramCaption(caption)).toHaveLength(1);
});
test('auth expiry during publishing resumes publishing after restart without uploading twice', async () => {
  const { run, read, adapter, engine, deps } = await engineSetup('success', 'instagram');
  await run(2);
  const step = jest.spyOn(adapter, 'step');
  step.mockResolvedValueOnce({ type: 'error', error: { kind: 'auth', code: 'expired', message: 'Expired' } });
  await run();
  expect((await read())?.status).toBe('needs_authorization');
  await engine.retry('instagram');
  await new PublishEngine(deps).runOnce();
  expect((await read())?.status).toBe('published');
});
test('redacted adapter failure is persisted without secrets even in the event log', async () => {
  const { adapter, run, read, db } = await engineSetup('success');
  adapter.step = async () => ({
    type: 'error',
    error: { kind: 'validation', code: 'invalid', message: 'Bearer hidden' },
  });
  await run();
  expect(await read()).toMatchObject({ status: 'failed' });
  expect(JSON.stringify(await read())).not.toContain('hidden');
  expect(JSON.stringify(await db.getAllAsync('SELECT * FROM destination_events'))).not.toContain('hidden');
});
test('processing waits and network retries do not repeat the upload', async () => {
  const { adapter, run, read, tick } = await engineSetup('success');
  await run();
  const step = jest.spyOn(adapter, 'step');
  step
    .mockResolvedValueOnce({ type: 'wait', delayMs: 20 })
    .mockResolvedValueOnce({
      type: 'error',
      error: { kind: 'network', code: 'timeout', message: 'Offline' },
    });
  await run(2);
  expect(step).toHaveBeenCalledTimes(1);
  tick(20);
  await run(2);
  expect(step).toHaveBeenCalledTimes(2);
  tick(50);
  await run();
  expect((await read())?.status).toBe('published');
});
