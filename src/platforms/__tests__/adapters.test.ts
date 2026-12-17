import { expect, jest, test } from '@jest/globals';
import type { PublishAdapter, StepContext } from '../../core/adapter';
import type { Platform, PublishDestination } from '../../core/types';
import {
  fetchHttpClient,
  HttpError,
  NetworkError,
  type HttpClient,
  type FileUploader,
  type HttpResponse,
} from '../http';
import { createYouTubeAdapter } from '../youtube/youtubeAdapter';
import {
  createInstagramAdapter,
  encodeInstagramCredential,
  decodeInstagramCredential,
  listInstagramAccounts,
} from '../instagram/instagramAdapter';

const token = 'fixture-credential';
const session = 'https://www.googleapis.com/upload/session?upload_id=fixture';
const now = Date.UTC(2026, 11, 16);
function reply(data: unknown = {}, status = 200, headers: Record<string, string> = {}): HttpResponse {
  return { status, headers, bodyText: JSON.stringify(data) };
}
function setup(platform: Platform, ...responses: HttpResponse[]) {
  const calls: (Parameters<HttpClient['request']>[0] | Parameters<FileUploader['upload']>[0])[] = [];
  const events: string[] = [];
  async function send(request: (typeof calls)[number]) {
    calls.push(request);
    events.push(request.method);
    const next = responses.shift();
    if (!next) throw new Error('Unexpected request');
    return next;
  }
  const transport = { http: { request: send }, uploader: { upload: send } };
  const adapter: PublishAdapter =
    platform === 'youtube' ? createYouTubeAdapter(transport) : createInstagramAdapter(transport);
  const destination: PublishDestination = {
    id: 'd',
    jobId: 'j',
    accountId: 'a',
    platform,
    snapshot: { accountId: 'a', mode: 'live', platform, remoteId: '123', displayName: 'Test', handle: null },
    metadata:
      platform === 'youtube'
        ? {
            platform,
            title: 'Title',
            description: 'Desc',
            privacy: 'private',
            madeForKids: true,
            categoryId: '22',
            tags: ['example'],
          }
        : { platform, caption: 'Caption', shareToFeed: false },
    status: 'queued',
    progress: {},
    isRepost: false,
    attemptCount: 0,
    nextAttemptAt: null,
    lastError: null,
    createdAt: now,
    updatedAt: now,
    completedAt: null,
  };
  const ctx: StepContext = {
    video: {
      id: 'v',
      assetId: null,
      fingerprint: 'test',
      localUri: 'file:///video.mp4',
      sizeBytes: 500,
      durationMs: 3000,
      width: 1080,
      height: 1920,
      mimeType: 'video/mp4',
      createdAt: now,
    },
    getAccessToken: async () =>
      platform === 'youtube' ? token : encodeInstagramCredential({ token, igUserId: '123' }),
    saveProgress: async (patch) => {
      events.push(patch.pendingSideEffect ?? 'save');
      Object.assign(destination.progress, patch);
    },
    onProgress: jest.fn(),
    now: () => now,
  };
  async function advance(status: PublishDestination['status']) {
    const result = await adapter.step(destination, ctx);
    expect(result).toMatchObject({ type: 'advance', status });
    if (result.type === 'advance') {
      destination.status = result.status;
      Object.assign(destination.progress, result.progress);
      expect(destination.progress.pendingSideEffect).toBeUndefined();
    }
  }
  return {
    adapter,
    destination,
    ctx,
    calls,
    events,
    advance,
    http: transport.http,
    step: () => adapter.step(destination, ctx),
    reconcile: () => adapter.reconcile(destination, ctx),
  };
}
const channel = {
  id: '123',
  snippet: { title: 'Test' },
  contentDetails: { relatedPlaylists: { uploads: 'list' } },
};
const container = (status_code: string) => reply({ id: '456', status_code });
const limit = (quota_usage: number) => reply({ data: [{ quota_usage, config: { quota_total: 42 } }] });
const media = { id: '789', permalink: 'https://www.instagram.com/reel/test/' };

test('YouTube session, bytes, poll and complete', async () => {
  const f = setup(
    'youtube',
    reply({}, 200, { location: session }),
    reply({ id: 'video' }, 201),
    reply({ items: [{ status: { uploadStatus: 'uploaded' } }] }),
    reply({ items: [{ processingDetails: { processingStatus: 'succeeded' } }] }),
  );
  await f.advance('uploading');
  await f.advance('processing');
  expect(await f.step()).toEqual({ type: 'wait', delayMs: 15000 });
  await f.advance('published');
  expect(f.events).toEqual(['yt_init_session', 'POST', 'yt_upload', 'PUT', 'GET', 'GET']);
  expect(f.calls[0]).toMatchObject({
    url: 'https://youtube.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    headers: { 'X-Upload-Content-Length': '500', 'X-Upload-Content-Type': 'video/mp4' },
  });
  const request = f.calls[0];
  expect(JSON.parse(request && 'body' in request ? (request.body ?? '') : '')).toEqual({
    snippet: { title: 'Title', description: 'Desc', tags: ['example'], categoryId: '22' },
    status: { privacyStatus: 'private', selfDeclaredMadeForKids: true },
  });
  expect(f.calls[1]).toMatchObject({
    url: session,
    fileUri: f.ctx.video.localUri,
    onProgress: f.ctx.onProgress,
  });
  expect(f.destination.progress).toMatchObject({
    remoteMediaId: 'video',
    permalink: 'https://www.youtube.com/watch?v=video',
  });
  for (const call of f.calls) {
    expect(call.url).not.toContain(token);
    expect(call.headers.Authorization).toBe('Bearer ' + token);
  }
});
test('Instagram create, transfer, poll, publish and retrieve link', async () => {
  const f = setup(
    'instagram',
    reply({ id: '456' }),
    reply({ success: true }),
    container('IN_PROGRESS'),
    container('FINISHED'),
    limit(41),
    reply({ id: '789' }),
    reply(media),
  );
  await f.advance('uploading');
  await f.advance('processing');
  expect(await f.step()).toEqual({ type: 'wait', delayMs: 60000 });
  await f.advance('publishing');
  await f.advance('published');
  expect(f.events).toEqual([
    'ig_create_container',
    'POST',
    'ig_upload',
    'POST',
    'GET',
    'GET',
    'GET',
    'ig_publish',
    'POST',
    'GET',
  ]);
  expect(f.calls[0]).toMatchObject({
    url: 'https://graph.facebook.com/v27.0/123/media',
    body: JSON.stringify({
      media_type: 'REELS',
      upload_type: 'resumable',
      caption: 'Caption',
      share_to_feed: false,
    }),
  });
  expect(f.calls[1]).toMatchObject({
    url: 'https://rupload.facebook.com/ig-api-upload/v27.0/456',
    headers: { offset: '0', file_size: '500' },
    onProgress: f.ctx.onProgress,
  });
  expect(f.calls[5]).toMatchObject({ body: JSON.stringify({ creation_id: '456' }) });
  expect(f.destination.progress).toMatchObject({
    remoteMediaId: '789',
    permalink: media.permalink,
    bytesUploaded: 500,
  });
  for (const call of f.calls) {
    expect(call.url).not.toContain(token);
    expect(call.headers.Authorization).toBe(('fileUri' in call ? 'OAuth ' : 'Bearer ') + token);
  }
});
test.each([0, 1, 2])('verify %i channels', async (count) => {
  const f = setup('youtube', reply({ items: Array.from({ length: count }, () => channel) }));
  const result = f.adapter.verifyIdentity(token);
  if (count === 1)
    await expect(result).resolves.toEqual({
      remoteId: '123',
      displayName: 'Test',
      handle: null,
      avatarUrl: null,
    });
  else await expect(result).rejects.toMatchObject({ kind: 'identity_mismatch' });
});
test('page discovery, credential and IG identity', async () => {
  const account = { id: '123', username: 'test' };
  const f = setup(
    'instagram',
    reply({ data: [{ id: 'page', instagram_business_account: account }, { id: 'other' }] }),
    reply(account),
    reply({ ...account, id: '999' }),
  );
  expect(await listInstagramAccounts(f.http, token)).toMatchObject([{ pageId: 'page', remoteId: '123' }]);
  const credential = await f.ctx.getAccessToken();
  expect(decodeInstagramCredential(credential)).toEqual({ token, igUserId: '123' });
  await expect(f.adapter.verifyIdentity(credential)).resolves.toMatchObject({
    remoteId: '123',
    handle: 'test',
  });
  await expect(f.adapter.verifyIdentity(credential)).rejects.toMatchObject({ kind: 'identity_mismatch' });
  for (const call of f.calls) expect(call.url).not.toContain(token);
});
function interrupted(...responses: HttpResponse[]) {
  const f = setup('youtube', ...responses);
  f.destination.status = 'uploading';
  f.destination.progress = { pendingSideEffect: 'yt_upload', uploadSessionUrl: session };
  return f;
}
test('probe recovers completed upload', async () => {
  const f = interrupted(reply({ id: 'video' }, 201));
  expect(await f.reconcile()).toMatchObject({
    type: 'resume',
    status: 'processing',
    progress: { remoteMediaId: 'video' },
  });
  expect(f.calls[0]).toMatchObject({
    method: 'PUT',
    url: session,
    headers: { 'Content-Length': '0', 'Content-Range': 'bytes */500' },
  });
});
test('partial upload requires probe before restart', async () => {
  const f = interrupted(reply({}, 308), reply({}, 308, { range: 'bytes=0-49' }));
  delete f.destination.progress.pendingSideEffect;
  expect(await f.step()).toMatchObject({ type: 'error', error: { kind: 'unknown_outcome' } });
  expect(await f.reconcile()).toEqual({ type: 'not_started' });
  expect(f.destination.progress.bytesUploaded).toBe(50);
});
test.each([0, 1, 2])('expired session with %i matches', async (count) => {
  const item = {
    snippet: { title: 'Title', publishedAt: new Date(now).toISOString() },
    contentDetails: { videoId: 'video' },
  };
  const f = interrupted(
    reply({}, 404),
    reply({ items: [channel] }),
    reply({
      items: [
        ...Array.from({ length: count }, () => item),
        { ...item, snippet: { title: 'Title', publishedAt: new Date(now - 300001).toISOString() } },
      ],
    }),
  );
  expect(await f.reconcile()).toMatchObject(
    count === 1
      ? { type: 'resume', status: 'processing', progress: { remoteMediaId: 'video' } }
      : { type: 'unknown' },
  );
});
function publishing(...responses: HttpResponse[]) {
  const f = setup('instagram', ...responses);
  f.destination.status = 'publishing';
  f.destination.progress = { containerId: '456' };
  return f;
}
test.each(['PUBLISHED', 'FINISHED', 'ERROR', 'EXPIRED'])('recover publish %s', async (status) => {
  const f = publishing(container(status), reply({ data: [{ ...media, caption: 'Caption' }] }));
  f.destination.progress.pendingSideEffect = 'ig_publish';
  expect(await f.reconcile()).toMatchObject(
    status === 'PUBLISHED'
      ? { type: 'confirmed_published', progress: { remoteMediaId: '789', permalink: media.permalink } }
      : status === 'FINISHED'
        ? { type: 'resume', status: 'publishing' }
        : { type: 'unknown' },
  );
  expect(f.calls.every((c) => c.method === 'GET')).toBe(true);
});
test('dynamic quota blocks POST', async () => {
  const f = publishing(limit(42));
  expect(await f.step()).toMatchObject({
    type: 'error',
    error: { kind: 'rate_limited', code: 'ig_daily_limit', retryAfterMs: 3600000 },
  });
  expect(f.events).toEqual(['GET']);
});
test('link lookup failure preserves success', async () => {
  const f = publishing(limit(0), reply({ id: '789' }), reply({}, 500));
  await f.advance('published');
  expect(f.destination.progress.remoteMediaId).toBe('789');
});
test.each(['instagram', 'youtube'] as const)(
  '%s rejects malformed responses and demo accounts',
  async (platform) => {
    const f = setup(platform, reply({ unexpected: token }));
    expect(await f.step()).toMatchObject({
      type: 'error',
      error: { kind: 'permanent', code: 'bad_response' },
    });
    f.destination.snapshot.mode = 'demo';
    expect(await f.step()).toMatchObject({ type: 'error', error: { kind: 'identity_mismatch' } });
    expect(f.calls).toHaveLength(1);
    for (const maybeSent of [true, false])
      expect(f.adapter.classifyError(new NetworkError('timeout', maybeSent)).kind).toBe(
        maybeSent ? 'unknown_outcome' : 'network',
      );
  },
);
test.each([
  [401, '', 'auth'],
  [403, 'quotaExceeded', 'quota_exceeded'],
  [403, 'uploadLimitExceeded', 'quota_exceeded'],
  [403, 'forbidden', 'permanent'],
  [429, '', 'rate_limited'],
  [503, '', 'network'],
] as const)('YouTube %i %s', (status, reason, kind) => {
  const error = setup('youtube').adapter.classifyError(
    new HttpError(
      reply({ error: { errors: [{ reason }], message: token } }, status, { 'retry-after': '42' }),
    ),
  );
  expect(error.kind).toBe(kind);
  expect(error.message).not.toContain(token);
  if (status === 429) expect(error.retryAfterMs).toBe(42000);
  if (reason === 'uploadLimitExceeded') expect(error.code).toBe('yt_upload_limit');
});
test.each([
  [190, 463, 'auth', 'ig_190'],
  [4, 0, 'rate_limited', 'ig_rate_limit'],
  [17, 0, 'rate_limited', 'ig_rate_limit'],
  [32, 0, 'rate_limited', 'ig_rate_limit'],
  [613, 0, 'rate_limited', 'ig_rate_limit'],
  [9, 2207042, 'rate_limited', 'ig_daily_limit'],
  [4, 2207051, 'permanent', 'ig_spam_restricted'],
  [25, 2207050, 'permanent', 'ig_account_restricted'],
  [352, 2207026, 'validation', 'ig_format'],
  [9007, 2207027, 'network', 'ig_not_ready'],
  [24, 2207008, 'network', 'ig_builder'],
  [36004, 2207010, 'validation', 'ig_caption'],
  [100, 2207040, 'validation', 'ig_caption'],
] as const)('Graph %i/%i', (code, error_subcode, kind, expectedCode) => {
  const error = setup('instagram').adapter.classifyError(
    new HttpError(reply({ error: { code, error_subcode, message: token } }, 400)),
  );
  expect(error.kind).toBe(kind);
  if (expectedCode) expect(error.code).toBe(expectedCode);
  expect(error.message).not.toContain(token);
});
test('fetch normalizes headers and distinguishes uncertain writes from failed reads', async () => {
  const fetchMock = jest.spyOn(globalThis, 'fetch');
  try {
    const request = { method: 'GET' as const, url: session, headers: {} };
    fetchMock.mockResolvedValueOnce(new Response('ok', { status: 201, headers: { Location: session } }));
    await expect(fetchHttpClient().request(request)).resolves.toMatchObject({
      status: 201,
      headers: { location: session },
      bodyText: 'ok',
    });
    fetchMock.mockRejectedValue(new Error(session));
    await expect(fetchHttpClient().request(request)).rejects.toMatchObject({
      maybeSent: false,
      message: 'Connection failed.',
    });
    await expect(fetchHttpClient().request({ ...request, method: 'POST' })).rejects.toMatchObject({
      maybeSent: true,
    });
  } finally {
    fetchMock.mockRestore();
  }
});
test('YouTube reports when it applied a different privacy than requested', async () => {
  const f = setup(
    'youtube',
    reply({ items: [{ status: { uploadStatus: 'processed', privacyStatus: 'private' } }] }),
  );
  if (f.destination.metadata.platform === 'youtube') f.destination.metadata.privacy = 'public';
  f.destination.status = 'processing';
  f.destination.progress.remoteMediaId = 'video';
  expect(await f.step()).toEqual({
    type: 'advance',
    status: 'published',
    progress: {
      remoteNotice: 'YouTube set this video to private instead of public. Change it in YouTube Studio.',
    },
  });
});
test('YouTube backoff is capped and duplicate rejection wins over processing', async () => {
  const f = setup(
    'youtube',
    reply({ items: [{ processingDetails: { processingStatus: 'processing' } }] }),
    reply({
      items: [
        {
          status: { uploadStatus: 'rejected', rejectionReason: 'duplicate' },
          processingDetails: { processingStatus: 'processing' },
        },
      ],
    }),
  );
  f.destination.status = 'processing';
  f.destination.progress.remoteMediaId = 'video';
  f.destination.createdAt = f.ctx.now() - 60 * 60_000; // processing for an hour
  expect(await f.step()).toEqual({ type: 'wait', delayMs: 120000 });
  expect(await f.step()).toMatchObject({
    type: 'error',
    error: { kind: 'remote_processing', code: 'yt_duplicate' },
  });
});
test('YouTube refuses to send credentials to an unrelated session host', async () => {
  const f = interrupted();
  delete f.destination.progress.pendingSideEffect;
  f.destination.progress.uploadSessionUrl = 'https://example.com/upload';
  expect(await f.step()).toMatchObject({ type: 'error', error: { code: 'bad_response' } });
  expect(f.calls).toHaveLength(0);
});
test('recover partial and complete Instagram uploads', async () => {
  const status = (bytes: number) =>
    reply({
      status_code: 'IN_PROGRESS',
      video_status: { uploading_phase: { bytes_transferred: String(bytes) } },
    });
  const f = publishing(status(101), status(500), container('FINISHED'));
  f.destination.progress.pendingSideEffect = 'ig_upload';
  expect(await f.reconcile()).toMatchObject({
    type: 'resume',
    status: 'uploading',
    progress: { bytesUploaded: 101 },
  });
  for (let i = 0; i < 2; i++)
    expect(await f.reconcile()).toMatchObject({
      type: 'resume',
      status: 'processing',
      progress: { bytesUploaded: 500 },
    });
});
test('already published container triggers read-only reconciliation even without a match', async () => {
  const f = publishing(container('PUBLISHED'), container('PUBLISHED'), reply({ data: [] }));
  f.destination.status = 'processing';
  expect(await f.step()).toMatchObject({
    type: 'advance',
    status: 'publishing',
    progress: { pendingSideEffect: 'ig_publish' },
  });
  f.destination.progress.pendingSideEffect = 'ig_publish';
  expect(await f.reconcile()).toEqual({ type: 'confirmed_published', progress: {} });
  expect(f.calls.every((c) => c.method === 'GET')).toBe(true);
});
test('Instagram processing slows down and never echoes a credential or session URL', async () => {
  const f = publishing(
    container('IN_PROGRESS'),
    reply({ status_code: 'ERROR', status: token + ' ' + session }),
    container('EXPIRED'),
  );
  f.destination.status = 'processing';
  f.destination.createdAt = f.ctx.now() - 20 * 60_000; // processing for 20 minutes
  expect(await f.step()).toEqual({ type: 'wait', delayMs: 300000 });
  const result = await f.step();
  expect(result).toMatchObject({ type: 'error', error: { kind: 'remote_processing' } });
  expect(JSON.stringify(result)).not.toContain(token);
  expect(JSON.stringify(result)).not.toContain(session);
  expect(await f.step()).toMatchObject({ type: 'error', error: { code: 'ig_expired' } });
});
test('video limits and warnings', () => {
  const { ctx, adapter: yt } = setup('youtube');
  const ig = setup('instagram').adapter;
  expect(
    ig.validateVideo({ ...ctx.video, sizeBytes: 300000000, durationMs: 900000, mimeType: 'video/quicktime' }),
  ).toEqual([]);
  for (const patch of [
    { sizeBytes: 300000001 },
    { durationMs: 2999 },
    { durationMs: 900001 },
    { mimeType: 'video/avi' },
  ])
    expect(ig.validateVideo({ ...ctx.video, ...patch })).toContainEqual(
      expect.objectContaining({ severity: 'error' }),
    );
  expect(ig.validateVideo({ ...ctx.video, width: 1920 })).toContainEqual(
    expect.objectContaining({ severity: 'warning' }),
  );
  expect(
    yt.validateVideo({
      ...ctx.video,
      sizeBytes: 256000000000,
      durationMs: 180000,
      mimeType: 'application/octet-stream',
    }),
  ).toEqual([]);
  expect(yt.validateVideo({ ...ctx.video, durationMs: 900001 }).map((i) => i.severity)).toEqual([
    'warning',
    'warning',
  ]);
  expect(
    yt
      .validateVideo({ ...ctx.video, sizeBytes: 256000000001, durationMs: 0, mimeType: 'image/png' })
      .filter((i) => i.severity === 'error'),
  ).toHaveLength(3);
});
