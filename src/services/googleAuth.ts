import { AuthRequest, exchangeCodeAsync, refreshAsync, revokeAsync } from 'expo-auth-session';

import { appConfig, googleRedirectUri, isYouTubeConfigured } from './config';
import type { RefreshedToken, StoredCredential } from './tokenVault';
import { CredentialError } from './tokenVault';

const discovery = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
  revocationEndpoint: 'https://oauth2.googleapis.com/revoke',
};

export const YOUTUBE_SCOPES = [
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.readonly',
];

export interface GoogleTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  grantedScopes: string[];
}

/**
 * Interactive Google authorization (system browser, PKCE S256, state checked by AuthRequest).
 * `prompt=consent select_account` makes Google return a refresh token every time and lets the user pick
 * the Google account; YouTube may then show its channel chooser for Brand Accounts.
 */
export async function authorizeYouTube(now: () => number = Date.now): Promise<GoogleTokens> {
  if (!isYouTubeConfigured())
    throw new CredentialError('not_configured', 'YouTube sign-in is not configured yet.');
  const redirectUri = googleRedirectUri();
  const request = new AuthRequest({
    clientId: appConfig.googleIosClientId,
    scopes: YOUTUBE_SCOPES,
    redirectUri,
    usePKCE: true,
    extraParams: {
      access_type: 'offline',
      prompt: 'consent select_account',
      include_granted_scopes: 'false',
    },
  });
  const result = await request.promptAsync(discovery);
  if (result.type !== 'success') {
    throw new CredentialError(
      'auth_cancelled',
      result.type === 'error' ? 'Google sign-in failed.' : 'Sign-in cancelled.',
    );
  }
  const code = result.params.code;
  if (!code || !request.codeVerifier)
    throw new CredentialError('auth_failed', 'Google sign-in returned no code.');

  const tokens = await exchangeCodeAsync(
    {
      clientId: appConfig.googleIosClientId,
      code,
      redirectUri,
      extraParams: { code_verifier: request.codeVerifier },
    },
    discovery,
  );
  if (!tokens.refreshToken)
    throw new CredentialError('no_refresh_token', 'Google did not grant offline access.');
  const grantedScopes = (tokens.scope ?? '').split(' ').filter(Boolean);
  const missing = YOUTUBE_SCOPES.filter((s) => !grantedScopes.includes(s));
  if (missing.length > 0) {
    throw new CredentialError('scopes_missing', 'Allow both YouTube permissions to publish to this channel.');
  }
  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresAt: now() + (tokens.expiresIn ?? 3600) * 1000,
    grantedScopes,
  };
}

export async function refreshGoogleToken(
  credential: StoredCredential,
  now: () => number = Date.now,
): Promise<RefreshedToken> {
  if (!credential.refreshToken)
    throw new CredentialError('token_expired', 'Sign-in expired. Reauthorize this account.');
  try {
    const tokens = await refreshAsync(
      { clientId: appConfig.googleIosClientId, refreshToken: credential.refreshToken },
      discovery,
    );
    return {
      accessToken: tokens.accessToken,
      expiresAt: now() + (tokens.expiresIn ?? 3600) * 1000,
      refreshToken: tokens.refreshToken,
    };
  } catch {
    // invalid_grant: revoked, expired (Testing mode: 7 days) or password change.
    throw new CredentialError(
      'refresh_failed',
      'YouTube access was revoked or expired. Reauthorize this channel.',
    );
  }
}

/** Revokes the grant at Google. Note: Google may revoke the whole grant for this client, not one channel. */
export async function revokeGoogleToken(token: string): Promise<boolean> {
  try {
    return await revokeAsync({ clientId: appConfig.googleIosClientId, token }, discovery);
  } catch {
    return false;
  }
}
