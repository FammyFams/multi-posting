import { expect, jest, test } from '@jest/globals';
import { sqljsDatabase } from '../../data/__testutils__/sqljsDatabase';
import { migrate } from '../../data/migrations';
import { createRepositories, DuplicateDestinationError } from '../../data/repositories';
import { createAccountsService } from '../accounts';
import { CredentialError, type TokenVault } from '../tokenVault';
import type { RemoteIdentity } from '../../core/adapter';
import { createSettingsService } from '../settings';
import { cleanupVideo, createPublishingService, EngineRunner, nextAttempt } from '../publishing';
import type { PublishRequest } from '../appServices.types';

async function setup() {
  const db = await sqljsDatabase();
  await migrate(db);
  let n = 0;
  const uuid = () => String(++n);
  const repo = createRepositories(db, uuid);
  const identity: RemoteIdentity = {
    remoteId: 'channel',
    displayName: 'First',
    handle: null,
    avatarUrl: null,
  };
  const verifyIdentity = jest.fn(async () => identity);
  const save = jest.fn<TokenVault['save']>().mockResolvedValue(undefined);
  const remove = jest.fn(async () => undefined);
  const accounts = createAccountsService({
    repo,
    uuid,
    vault: {
      save,
      remove,
      load: async () => null,
      getAccessToken: async () => {
        throw new CredentialError('missing', 'Reconnect');
      },
    },
    authorizeYouTube: async () => ({
      accessToken: 'fixture',
      refreshToken: 'renew',
      expiresAt: 1,
      grantedScopes: [],
    }),
    revokeGoogleToken: async () => true,
    authorizeMeta: async () => 'user',
    checkPastedMetaToken: async (token: string) => token,
    listLinkedInstagramAccounts: async () => ({
      accounts: [
        {
          pageId: 'page',
          pageName: 'Page',
          igUserId: 'ig',
          username: 'ig',
          name: null,
          avatarUrl: null,
          pageAccessToken: 'page-value',
        },
      ],
      pagesWithoutInstagram: [],
    }),
    live: {
      youtube: { verifyIdentity },
      instagram: { verifyIdentity: async () => ({ ...identity, remoteId: 'ig' }) },
    },
  });
  const account = await accounts.connectYouTube();
  const start = jest.fn();
  const runner = {
    start,
    resume: async () => undefined,
    pause: async () => undefined,
    unpause: () => undefined,
  };
  const action = async () => ({ ok: true as const });
  const deleted = jest.fn();
  const cleanup = (id: string) => cleanupVideo(db, id, deleted);
  const publishing = createPublishingService({
    db,
    repo,
    runner,
    uuid,
    cleanup,
    fileExists: () => true,
    subscribe: () => () => undefined,
    engine: { cancel: action, retry: action, markVerified: action },
  });
  const video = {
    id: 'v',
    assetId: null,
    fingerprint: 'fp',
    localUri: 'file:///v.mp4',
    sizeBytes: 12,
    durationMs: 4000,
    width: 1080,
    height: 1920,
    mimeType: 'video/mp4',
    createdAt: 0,
  };
  await repo.upsertByFingerprint(video);
  const request: PublishRequest = {
    video,
    caption: 'caption',
    groupIds: [],
    rightsConfirmedAt: 1,
    consentVersion: '1',
    destinations: [
      {
        accountId: account.id,
        metadata: {
          platform: 'youtube',
          privacy: 'private',
          title: 'title',
          description: '',
          categoryId: '22',
          tags: [],
          madeForKids: false,
        },
      },
    ],
  };
  const settings = createSettingsService(db, repo, accounts.disconnect, deleted, runner);
  return {
    repo,
    accounts,
    verifyIdentity,
    save,
    remove,
    account,
    request,
    publishing,
    start,
    cleanup,
    deleted,
    settings,
  };
}

test('wrong channel names both titles and leaves existing credential and row alone', async () => {
  const { accounts, verifyIdentity, save, account } = await setup();
  verifyIdentity.mockResolvedValueOnce({ ...account, displayName: 'Second', remoteId: 'other' });
  await expect(accounts.reauthorize(account.id)).rejects.toThrow(/Second.*First/);
  expect(save).toHaveBeenCalledTimes(1);
  expect(await accounts.list()).toEqual([account]);
});

test('Instagram session exposes no tokens and saves only the verified Page credential once', async () => {
  const { accounts, save } = await setup();
  const session = await accounts.beginInstagramConnect();
  expect(session.candidates[0]).not.toHaveProperty('pageAccessToken');
  const [ig] = await session.connect(['ig']);
  if (!ig) throw new Error('Missing Instagram account');
  expect(save).toHaveBeenLastCalledWith(ig.id, {
    v: 1,
    platform: 'instagram',
    remoteId: 'ig',
    accessToken: 'page-value',
    pageId: 'page',
  });
  await expect(session.connect(['ig'])).rejects.toThrow();
});

test('vault error blocks publishing until reauthorized', async () => {
  const { accounts, account, publishing, request, start } = await setup();
  await expect(accounts.getAccessToken(account.id)).rejects.toBeInstanceOf(CredentialError);
  expect(await accounts.list()).toMatchObject([{ authStatus: 'needs_reauth' }]);
  await expect(publishing.publish(request)).rejects.toThrow(/Reconnect/);
  expect(start).not.toHaveBeenCalled();
  expect(await publishing.history()).toEqual([]);
});

test('duplicate targets in a request or a previous job cannot start another job', async () => {
  const { publishing, request, start, repo } = await setup();
  await expect(
    publishing.publish({ ...request, destinations: request.destinations.concat(request.destinations) }),
  ).rejects.toBeInstanceOf(DuplicateDestinationError);
  await publishing.publish(request);
  await expect(publishing.publish(request)).rejects.toBeInstanceOf(DuplicateDestinationError);
  expect(start).toHaveBeenCalledTimes(1);
  expect(await nextAttempt(repo)).toBe(0);
  expect(await publishing.history()).toMatchObject([
    { destinations: [{ snapshot: { remoteId: 'channel' } }] },
  ]);
});

test('copy survives another job including failed targets, then is removed after cancellation', async () => {
  const { accounts, publishing, request, repo, cleanup, deleted } = await setup();
  await publishing.publish(request);
  const [second] = await (await accounts.beginInstagramConnect()).connect(['ig']);
  if (!second) throw new Error('No account');
  await publishing.publish({
    ...request,
    destinations: [
      { accountId: second.id, metadata: { platform: 'instagram', caption: 'caption', shareToFeed: true } },
    ],
  });
  const [a, b] = await repo.listRunnable(Date.now());
  if (!a || !b) throw new Error('Missing destinations');
  await repo.updateDestination(a.id, { status: 'uploading' }, 'queued');
  await repo.updateDestination(a.id, { status: 'processing' }, 'uploading');
  await repo.updateDestination(a.id, { status: 'published' }, 'processing');
  await repo.updateDestination(b.id, { status: 'failed' }, 'queued');
  await cleanup(a.id);
  expect(deleted).not.toHaveBeenCalled();
  await repo.updateDestination(b.id, { status: 'cancelled' }, 'failed');
  await cleanup(b.id);
  expect(deleted).toHaveBeenCalledWith(request.video.localUri);
  expect(await nextAttempt(repo)).toBeNull();
});

test('reset clears credentials, copies, history and preferences and leaves a usable database', async () => {
  const { settings, publishing, request, accounts, remove, deleted } = await setup();
  await settings.update({ wifiOnly: true });
  await publishing.publish(request);
  await settings.deleteAllData();
  expect(remove).toHaveBeenCalledTimes(1);
  expect(deleted).toHaveBeenCalledTimes(1);
  expect(await settings.get()).toMatchObject({ wifiOnly: false });
  expect(await publishing.history()).toEqual([]);
  expect(await accounts.list()).toEqual([]);
  await accounts.connectYouTube();
  expect(await accounts.list()).toHaveLength(1);
});

test('runner clamps waits, stops when empty and restarts on demand', async () => {
  jest.useFakeTimers();
  try {
    const runOnce = jest.fn(async () => undefined);
    const delays = [1, 8000, 600000];
    const runner = new EngineRunner(
      { runOnce },
      async () => {
        const delay = delays.shift();
        return delay === undefined ? null : Date.now() + delay;
      },
      jest.fn(),
    );
    await runner.resume();
    for (const [index, ms] of [1000, 8000, 300000].entries()) {
      await jest.advanceTimersByTimeAsync(ms - 1);
      expect(runOnce).toHaveBeenCalledTimes(index + 1);
      await jest.advanceTimersByTimeAsync(1);
    }
    expect(runOnce).toHaveBeenCalledTimes(4);
    expect(jest.getTimerCount()).toBe(0);
    await runner.resume();
    expect(runOnce).toHaveBeenCalledTimes(5);
  } finally {
    jest.useRealTimers();
  }
});

test('stale identities are re-verified after 30 days; a revoked grant blocks the account', async () => {
  const { repo, accounts } = await setup();
  const [account] = await repo.listAccounts();
  if (!account) throw new Error('fixture account missing');
  const day = 24 * 60 * 60 * 1000;

  await accounts.refreshStaleIdentities(Date.now() + 29 * day);
  expect((await repo.getAccount(account.id))?.authStatus).toBe('ok');

  // The fixture vault throws CredentialError, as it does when a grant was revoked or lost.
  await accounts.refreshStaleIdentities(Date.now() + 31 * day);
  expect((await repo.getAccount(account.id))?.authStatus).toBe('needs_reauth');
});

test('a pasted Meta token is checked first, then connects through the same verified Page flow', async () => {
  const { repo, accounts } = await setup();
  const session = await accounts.beginInstagramConnectWithToken('pasted-long-lived-token');
  expect(session.candidates.map((c) => c.igUserId)).toEqual(['ig']);
  expect(JSON.stringify(session)).not.toContain('pasted-long-lived-token');
  const [connected] = await session.connect(['ig']);
  expect(connected).toMatchObject({ platform: 'instagram', remoteId: 'ig', authStatus: 'ok' });
  expect((await repo.listAccounts()).filter((a) => a.platform === 'instagram')).toHaveLength(1);
});
