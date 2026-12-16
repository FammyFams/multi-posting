import { z } from 'zod';

import type { ClassifiedError, Platform } from '@/core/types';

/** Minimal key/value interface over secure storage (Keychain via expo-secure-store in the app). */
export interface SecureKeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
}

const credentialSchema = z.object({
  v: z.literal(1),
  platform: z.enum(['youtube', 'instagram']),
  /** Remote identity the token was issued for; checked on every read. */
  remoteId: z.string().min(1),
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1).optional(),
  /** Epoch ms; absent for tokens without a fixed lifetime (e.g. Page tokens). */
  expiresAt: z.number().optional(),
  /** Instagram via Facebook Login: the Page that owns the IG professional account. */
  pageId: z.string().optional(),
});

export type StoredCredential = z.infer<typeof credentialSchema>;

export interface RefreshedToken {
  accessToken: string;
  expiresAt?: number;
  refreshToken?: string;
}

export type TokenRefresher = (credential: StoredCredential) => Promise<RefreshedToken>;

const REFRESH_MARGIN_MS = 2 * 60_000;

export class CredentialError extends Error implements ClassifiedError {
  readonly kind = 'auth' as const;
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'CredentialError';
  }
}

/** SecureStore keys allow only [A-Za-z0-9._-]. */
export function credentialKey(accountId: string): string {
  if (!/^[A-Za-z0-9-]+$/.test(accountId)) throw new Error('Invalid account id for credential key');
  return `mp.cred.${accountId}`;
}

export interface TokenVaultDeps {
  store: SecureKeyValueStore;
  refreshers: Partial<Record<Platform, TokenRefresher>>;
  now?: () => number;
}

export class TokenVault {
  private readonly inflight = new Map<string, Promise<string>>();
  private readonly now: () => number;

  constructor(private readonly deps: TokenVaultDeps) {
    this.now = deps.now ?? Date.now;
  }

  async save(accountId: string, credential: StoredCredential): Promise<void> {
    credentialSchema.parse(credential);
    await this.deps.store.setItem(credentialKey(accountId), JSON.stringify(credential));
  }

  async load(accountId: string): Promise<StoredCredential | null> {
    const raw = await this.deps.store.getItem(credentialKey(accountId));
    if (raw === null) return null;
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      throw new CredentialError(
        'credential_corrupt',
        'Stored credential is unreadable. Reconnect this account.',
      );
    }
    const parsed = credentialSchema.safeParse(json);
    if (!parsed.success) {
      throw new CredentialError(
        'credential_corrupt',
        'Stored credential is unreadable. Reconnect this account.',
      );
    }
    return parsed.data;
  }

  async remove(accountId: string): Promise<void> {
    await this.deps.store.deleteItem(credentialKey(accountId));
  }

  /**
   * Returns a usable access token for the account, refreshing when close to expiry.
   * `expectedRemoteId` binds the token to the account's verified identity so a mixed-up
   * Keychain entry can never be used for another channel or IG account.
   */
  getAccessToken(accountId: string, platform: Platform, expectedRemoteId: string): Promise<string> {
    const pending = this.inflight.get(accountId);
    if (pending) return pending;
    const task = this.resolveToken(accountId, platform, expectedRemoteId).finally(() => {
      this.inflight.delete(accountId);
    });
    this.inflight.set(accountId, task);
    return task;
  }

  private async resolveToken(
    accountId: string,
    platform: Platform,
    expectedRemoteId: string,
  ): Promise<string> {
    const credential = await this.load(accountId);
    if (!credential)
      throw new CredentialError('credential_missing', 'This account needs to be connected again.');
    if (credential.platform !== platform || credential.remoteId !== expectedRemoteId) {
      throw new CredentialError(
        'credential_identity_mismatch',
        'Stored sign-in does not match this account.',
      );
    }
    const fresh = credential.expiresAt === undefined || credential.expiresAt - REFRESH_MARGIN_MS > this.now();
    if (fresh) return credential.accessToken;

    const refresher = this.deps.refreshers[platform];
    if (!credential.refreshToken || !refresher) {
      throw new CredentialError('token_expired', 'Sign-in expired. Reauthorize this account.');
    }
    const refreshed = await refresher(credential);
    await this.save(accountId, {
      ...credential,
      accessToken: refreshed.accessToken,
      expiresAt: refreshed.expiresAt,
      refreshToken: refreshed.refreshToken ?? credential.refreshToken,
    });
    return refreshed.accessToken;
  }
}
