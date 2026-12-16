import type { PublishAdapter, RemoteIdentity } from '../core/adapter';
import type { ConnectedAccount, Platform } from '../core/types';
import type { Repositories } from '../data/repositories';
import { encodeInstagramCredential } from '../platforms/instagram/instagramAdapter';
import type { AccountsService, InstagramConnectSession } from './appServices.types';
import { isInstagramConfigured, isYouTubeConfigured } from './config';
import type { authorizeYouTube, revokeGoogleToken } from './googleAuth';
import type {
  authorizeMeta,
  checkPastedMetaToken,
  listLinkedInstagramAccounts,
  LinkedInstagramAccount,
} from './metaAuth';
import { CredentialError, type StoredCredential, type TokenVault } from './tokenVault';

interface Dependencies {
  repo: Repositories;
  uuid: () => string;
  vault: Pick<TokenVault, 'save' | 'load' | 'remove' | 'getAccessToken'>;
  live: Record<Platform, Pick<PublishAdapter, 'verifyIdentity'>>;
  authorizeYouTube: typeof authorizeYouTube;
  revokeGoogleToken: typeof revokeGoogleToken;
  authorizeMeta: typeof authorizeMeta;
  listLinkedInstagramAccounts: typeof listLinkedInstagramAccounts;
  checkPastedMetaToken: typeof checkPastedMetaToken;
}

const IDENTITY_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export function createAccountsService(deps: Dependencies): AccountsService & {
  getAccessToken(id: string): Promise<string>;
  refreshStaleIdentities(now?: number): Promise<void>;
} {
  const { repo, uuid, vault, live } = deps;
  async function lookup(id: string) {
    const account = await repo.getAccount(id);
    if (!account) throw new CredentialError('missing_account', 'Account is no longer connected.');
    return account;
  }

  async function save(identity: RemoteIdentity, credential: StoredCredential, expected?: ConnectedAccount) {
    if (expected && (expected.remoteId !== identity.remoteId || expected.platform !== credential.platform))
      throw new Error(
        'Signed in as "' + identity.displayName + '". Choose "' + expected.displayName + '" to reconnect.',
      );
    if (identity.remoteId !== credential.remoteId) throw new Error('Instagram returned a different account.');
    const now = Date.now();
    const account = await repo.upsertAccount({
      ...identity,
      platform: credential.platform,
      id: expected?.id ?? uuid(),
      mode: 'live',
      connectedAt: now,
      lastVerifiedAt: now,
      authStatus: 'needs_reauth',
    });
    if (!account) throw new Error('Could not save account.');
    // Leave the row blocked if Keychain fails.
    await vault.save(account.id, credential);
    await repo.setAuthStatus(account.id, 'ok');
    return { ...account, authStatus: 'ok' as const };
  }

  async function youtube(expected?: ConnectedAccount) {
    const { accessToken, refreshToken, expiresAt } = await deps.authorizeYouTube();
    const identity = await live.youtube.verifyIdentity(accessToken);
    return save(
      identity,
      { v: 1, platform: 'youtube', remoteId: identity.remoteId, accessToken, refreshToken, expiresAt },
      expected,
    );
  }

  async function instagram(page: LinkedInstagramAccount, expected?: ConnectedAccount) {
    const { pageId, igUserId, pageAccessToken } = page;
    const identity = await live.instagram.verifyIdentity(
      encodeInstagramCredential({ token: pageAccessToken, igUserId }),
    );
    return save(
      identity,
      { v: 1, platform: 'instagram', remoteId: igUserId, accessToken: pageAccessToken, pageId },
      expected,
    );
  }

  const discover = async () => deps.listLinkedInstagramAccounts(await deps.authorizeMeta());

  async function beginInstagramConnect(
    found?: Awaited<ReturnType<typeof discover>>,
  ): Promise<InstagramConnectSession> {
    const { accounts, pagesWithoutInstagram } = found ?? (await discover());
    const connected = new Set(
      (await repo.listAccounts())
        .filter((a) => a.platform === 'instagram' && a.mode === 'live')
        .map((a) => a.remoteId),
    );
    const pages = new Map(accounts.map((page) => [page.igUserId, page]));
    const candidates = accounts.map(({ pageId, pageName, igUserId, username, name, avatarUrl }) => ({
      pageId,
      pageName,
      igUserId,
      username,
      name,
      avatarUrl,
      alreadyConnected: connected.has(igUserId),
    }));
    return {
      candidates,
      pagesWithoutInstagram,
      cancel: () => pages.clear(),
      async connect(ids) {
        try {
          const selected = [...new Set(ids)].map((id) => {
            const page = pages.get(id);
            if (!page) throw new Error('Select a linked Instagram account in a new session.');
            return page;
          });
          pages.clear();
          const saved: ConnectedAccount[] = [];
          for (const page of selected) saved.push(await instagram(page));
          return saved;
        } finally {
          pages.clear();
        }
      },
    };
  }

  return {
    list: repo.listAccounts,
    isInstagramConfigured,
    isYouTubeConfigured,
    connectYouTube: () => youtube(),
    beginInstagramConnect: () => beginInstagramConnect(),
    async beginInstagramConnectWithToken(userToken) {
      const token = await deps.checkPastedMetaToken(userToken);
      return beginInstagramConnect(await deps.listLinkedInstagramAccounts(token));
    },
    async reauthorize(id) {
      const account = await lookup(id);
      if (account.mode !== 'live') throw new Error('Demo accounts cannot sign in.');
      if (account.platform === 'youtube') return youtube(account);
      const { accounts } = await discover();
      const page = accounts.find((a) => a.igUserId === account.remoteId);
      if (!page) throw new Error('Select the Facebook Page linked to ' + account.displayName + '.');
      return instagram(page, account);
    },
    async getAccessToken(id) {
      const { platform, remoteId, mode, authStatus } = await lookup(id);
      if (authStatus !== 'ok') throw new CredentialError('needs_reauth', 'Reconnect this account.');
      if (mode === 'demo') return remoteId;
      try {
        const token = await vault.getAccessToken(id, platform, remoteId);
        return platform === 'instagram' ? encodeInstagramCredential({ token, igUserId: remoteId }) : token;
      } catch (error) {
        if (error instanceof CredentialError) await repo.setAuthStatus(id, 'needs_reauth');
        throw error;
      }
    },
    async disconnect(id) {
      const account = await lookup(id);
      // Instagram has no per-account revoke. Full revocation is in Facebook Business Integrations.
      if (account.mode === 'live' && account.platform === 'youtube') {
        try {
          const stored = await vault.load(id);
          if (stored?.platform === 'youtube' && stored.remoteId === account.remoteId)
            await deps.revokeGoogleToken(stored.refreshToken ?? stored.accessToken);
        } catch {
          // Offline or corrupt credentials must not prevent local removal.
        }
      }
      await vault.remove(id);
      await repo.deleteAccount(id);
    },
    /**
     * YouTube API policy: cached API data (channel title, avatar) must be refreshed or deleted within 30 days.
     * Re-verifies stale live accounts; a changed identity or revoked grant blocks the account instead of
     * silently rebinding it. If refresh is impossible for other reasons the cached avatar is dropped.
     */
    async refreshStaleIdentities(now = Date.now()) {
      for (const account of await repo.listAccounts()) {
        if (account.mode !== 'live' || account.authStatus !== 'ok') continue;
        if (account.lastVerifiedAt !== null && now - account.lastVerifiedAt < IDENTITY_MAX_AGE_MS) continue;
        try {
          const token = await vault.getAccessToken(account.id, account.platform, account.remoteId);
          const credential =
            account.platform === 'instagram'
              ? encodeInstagramCredential({ token, igUserId: account.remoteId })
              : token;
          const identity = await live[account.platform].verifyIdentity(credential);
          if (identity.remoteId !== account.remoteId) {
            await repo.setAuthStatus(account.id, 'needs_reauth');
            continue;
          }
          await repo.upsertAccount({ ...account, ...identity, lastVerifiedAt: now });
        } catch (error) {
          if (error instanceof CredentialError || isAuthError(error)) {
            await repo.setAuthStatus(account.id, 'needs_reauth');
          } else if (account.avatarUrl !== null) {
            await repo.upsertAccount({ ...account, avatarUrl: null });
          }
        }
      }
    },
    async addDemoAccounts() {
      if (!__DEV__) throw new Error('Demo accounts require a development build.');
      const results: ConnectedAccount[] = [];
      for (const platform of ['youtube', 'instagram'] as const) {
        for (const n of [1, 2]) {
          const yt = platform === 'youtube';
          const account = await repo.upsertAccount({
            id: uuid(),
            platform,
            mode: 'demo',
            remoteId: (yt ? 'demo-yt-' : 'demo-ig-') + n,
            displayName: (yt ? 'Demo Channel ' : 'Demo Instagram ') + n,
            handle: null,
            avatarUrl: null,
            authStatus: 'ok',
            connectedAt: Date.now(),
            lastVerifiedAt: null,
          });
          if (!account) throw new Error('Could not create demo account.');
          results.push(account);
        }
      }
      return results;
    },
  };
}

function isAuthError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'kind' in error && error.kind === 'auth';
}
