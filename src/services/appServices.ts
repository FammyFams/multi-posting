import { randomUUID } from 'expo-crypto';
import { File } from 'expo-file-system';
import { DEFAULT_RETRY_POLICY } from '../core/types';
import { openDatabase } from '../data/openDatabase';
import { createRepositories } from '../data/repositories';
import { createLogger } from '../engine/logger';
import { PublishEngine } from '../engine/publishEngine';
import { fetchHttpClient, type FileUploader } from '../platforms/http';
import { createInstagramAdapter } from '../platforms/instagram/instagramAdapter';
import { createMockAdapter } from '../platforms/mock/mockAdapter';
import { failure } from '../platforms/shared';
import { createYouTubeAdapter } from '../platforms/youtube/youtubeAdapter';
import { createAccountsService } from './accounts';
import type { AppServices } from './appServices.types';
import { authorizeYouTube, refreshGoogleToken, revokeGoogleToken } from './googleAuth';
import { createGroupsService } from './groups';
import { createMediaService, deleteVideoCopy, videosDirectory } from './media';
import { authorizeMeta, checkPastedMetaToken, listLinkedInstagramAccounts } from './metaAuth';
import {
  cleanupVideo,
  createProgress,
  createPublishingService,
  EngineRunner,
  nextAttempt,
} from './publishing';
import { secureKeyValueStore } from './secureStore';
import { createSettingsService } from './settings';
import { TokenVault } from './tokenVault';
import { createUploader, WaitingForWifi } from './uploader';

async function build(): Promise<AppServices> {
  const db = await openDatabase(); // Includes migrations.
  const repo = createRepositories(db, randomUUID);
  const logger = createLogger((message) => {
    if (__DEV__) console.info(message);
  });
  const vault = new TokenVault({ store: secureKeyValueStore, refreshers: { youtube: refreshGoogleToken } });
  const http = fetchHttpClient();
  const transport = createUploader(async () => (await settings.get()).wifiOnly);
  const uploader: FileUploader = {
    async upload(request) {
      try {
        return await transport.upload(request);
      } catch (error) {
        // The adapters otherwise collapse every preflight NetworkError to "connection".
        if (error instanceof WaitingForWifi) throw failure('network', error.code, error.message, 30_000);
        throw error;
      }
    },
  };
  const live = {
    youtube: createYouTubeAdapter({ http, uploader }),
    instagram: createInstagramAdapter({ http, uploader }),
  };
  const { getAccessToken, ...accounts } = createAccountsService({
    repo,
    uuid: randomUUID,
    vault,
    live,
    authorizeYouTube,
    revokeGoogleToken,
    authorizeMeta,
    listLinkedInstagramAccounts,
    checkPastedMetaToken,
  });
  const progress = createProgress(() => logger.warn('Upload listener failed'));
  const policy = { ...DEFAULT_RETRY_POLICY };
  async function cleanup(id: string) {
    try {
      if ((await settings.get()).deleteLocalCopiesAfterPublish) await cleanupVideo(db, id, deleteVideoCopy);
    } catch {
      logger.warn('Could not clean up local video');
    }
  }
  const engine = new PublishEngine({
    repo: {
      ...repo,
      async listRunnable(at) {
        const rows = await repo.listRunnable(at);
        if (!rows.length) return rows;
        // Recovery can start mid-upload, beyond the engine's queued identity check.
        // Check the local binding before selecting an adapter or reading a token.
        const byId = new Map((await repo.listAccounts()).map((a) => [a.id, a]));
        const ready = [];
        for (const d of rows) {
          const account = byId.get(d.accountId);
          if (
            account &&
            account.mode === d.snapshot.mode &&
            account.platform === d.platform &&
            account.remoteId === d.snapshot.remoteId
          ) {
            ready.push(d);
          } else {
            await repo.updateDestination(
              d.id,
              {
                status: 'failed',
                nextAttemptAt: null,
                lastError: {
                  kind: 'identity_mismatch',
                  code: 'account_changed',
                  message: 'The original account is no longer connected.',
                },
              },
              d.status,
            );
          }
        }
        return ready;
      },
      async updateDestination(id, patch, expected) {
        await repo.updateDestination(id, patch, expected);
        if (patch.status === 'published' && expected !== 'needs_verification') await cleanup(id);
        // A platform 401 (revoked or expired grant) must surface on the Accounts screen too.
        if (patch.status === 'needs_authorization') {
          const destination = await repo.getDestination(id);
          if (destination) await repo.setAuthStatus(destination.accountId, 'needs_reauth');
        }
      },
    },
    adapters(platform, mode) {
      if (mode === 'live') return progress.track(live[platform]);
      const mock = createMockAdapter(platform, 'success');
      // Demo tokens are local remote IDs. The stock mock uses one identity per platform.
      return progress.track({
        ...mock,
        async verifyIdentity(remoteId) {
          return { ...(await mock.verifyIdentity(remoteId)), remoteId };
        },
      });
    },
    tokens: { getAccessToken },
    videos: repo,
    clock: Date.now,
    policy,
    logger,
  });
  // Progress ticks only cover byte uploads; status transitions must reach the UI as well.
  engine.subscribe(() => progress.changed());
  const runner: EngineRunner = new EngineRunner(
    {
      async runOnce() {
        const prefs = await settings.get();
        policy.maxAttempts = prefs.autoRetry ? prefs.maxAttempts : 1;
        await engine.runOnce();
      },
    },
    () => nextAttempt(repo),
    () => logger.error('Publish runner failed'),
  );
  const settings = createSettingsService(
    db,
    repo,
    accounts.disconnect,
    () => {
      const directory = videosDirectory();
      if (directory.exists) directory.delete();
    },
    runner,
  );
  // Best effort, in the background: keeps cached channel/account details within the 30-day limit.
  void accounts.refreshStaleIdentities().catch(() => logger.warn('Identity refresh failed'));
  return {
    accounts,
    settings,
    media: createMediaService(db, repo, randomUUID),
    groups: createGroupsService(repo, randomUUID),
    publishing: createPublishingService({
      db,
      repo,
      engine,
      runner,
      subscribe: progress.subscribe,
      uuid: randomUUID,
      cleanup,
      fileExists: (uri) => new File(uri).exists,
    }),
  };
}

let instance: Promise<AppServices> | undefined;
export function createAppServices(): Promise<AppServices> {
  return (instance ??= build().catch((error) => {
    instance = undefined;
    throw error;
  }));
}
