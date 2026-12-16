import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { z } from 'zod';

import { appConfig, isInstagramConfigured } from './config';
import { CredentialError } from './tokenVault';

/** Facebook Login for Business permissions for publishing to Page-linked IG professional accounts. */
export const META_SCOPES = [
  'instagram_basic',
  'instagram_content_publish',
  'pages_show_list',
  'pages_read_engagement',
];

const APP_CALLBACK = `${appConfig.appScheme}://meta-callback`;

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256Base64Url(input: string): Promise<string> {
  const b64 = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input, {
    encoding: Crypto.CryptoEncoding.BASE64,
  });
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const exchangeResponse = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().nullable().optional(),
});

/**
 * Runs Facebook Login for Business in the system auth session and returns a long-lived *user* token.
 * The caller uses it once to list Page-linked IG accounts, stores only per-account Page tokens, then drops it.
 */
export async function authorizeMeta(): Promise<string> {
  if (!isInstagramConfigured())
    throw new CredentialError('not_configured', 'Instagram sign-in is not configured yet.');

  const verifier = base64Url(Crypto.getRandomBytes(32));
  const nonce = base64Url(Crypto.getRandomBytes(24));
  const state = `${nonce}.${await sha256Base64Url(verifier)}`;
  const redirectUri = `${appConfig.metaBrokerUrl}/meta/callback`;

  const authUrl =
    `https://www.facebook.com/${appConfig.metaGraphVersion}/dialog/oauth?` +
    new URLSearchParams({
      client_id: appConfig.metaAppId,
      redirect_uri: redirectUri,
      state,
      response_type: 'code',
      scope: META_SCOPES.join(','),
    }).toString();

  const result = await WebBrowser.openAuthSessionAsync(authUrl, APP_CALLBACK);
  if (result.type !== 'success') throw new CredentialError('auth_cancelled', 'Sign-in cancelled.');

  const params = new URL(result.url).searchParams;
  if (params.get('state') !== state)
    throw new CredentialError('state_mismatch', 'Sign-in response did not match. Try again.');
  const code = params.get('code');
  if (!code) {
    const reason = params.get('error_reason') ?? params.get('error') ?? 'unknown';
    throw new CredentialError(
      'auth_failed',
      reason === 'user_denied' ? 'Permission was declined.' : 'Facebook sign-in failed.',
    );
  }

  const res = await fetch(`${appConfig.metaBrokerUrl}/meta/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, verifier, state }),
  });
  if (!res.ok) throw new CredentialError('exchange_failed', 'Could not finish Facebook sign-in. Try again.');
  const parsed = exchangeResponse.safeParse(await res.json());
  if (!parsed.success) throw new CredentialError('exchange_failed', 'Unexpected sign-in response.');
  return parsed.data.access_token;
}

const pagesResponse = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      access_token: z.string().optional(),
      instagram_business_account: z
        .object({
          id: z.string(),
          username: z.string().optional(),
          name: z.string().optional(),
          profile_picture_url: z.string().optional(),
        })
        .optional(),
    }),
  ),
});

export interface LinkedInstagramAccount {
  pageId: string;
  pageName: string;
  igUserId: string;
  username: string | null;
  name: string | null;
  avatarUrl: string | null;
  /** Page token derived from a long-lived user token (no fixed expiry). Store only in the token vault. */
  pageAccessToken: string;
}

export interface PagesWithoutInstagram {
  pageId: string;
  pageName: string;
}

/** Lists the Pages the user granted and their linked IG professional accounts. */
export async function listLinkedInstagramAccounts(
  userToken: string,
): Promise<{ accounts: LinkedInstagramAccount[]; pagesWithoutInstagram: PagesWithoutInstagram[] }> {
  const fields = 'id,name,access_token,instagram_business_account{id,username,name,profile_picture_url}';
  const res = await fetch(
    `https://graph.facebook.com/${appConfig.metaGraphVersion}/me/accounts?fields=${encodeURIComponent(fields)}&limit=100`,
    { headers: { Authorization: `Bearer ${userToken}` } },
  );
  if (!res.ok) throw new CredentialError('pages_failed', 'Could not read your Facebook Pages.');
  const parsed = pagesResponse.safeParse(await res.json());
  if (!parsed.success)
    throw new CredentialError('pages_failed', 'Unexpected response listing Facebook Pages.');

  const accounts: LinkedInstagramAccount[] = [];
  const pagesWithoutInstagram: PagesWithoutInstagram[] = [];
  for (const page of parsed.data.data) {
    const ig = page.instagram_business_account;
    if (!ig || !page.access_token) {
      pagesWithoutInstagram.push({ pageId: page.id, pageName: page.name });
      continue;
    }
    accounts.push({
      pageId: page.id,
      pageName: page.name,
      igUserId: ig.id,
      username: ig.username ?? null,
      name: ig.name ?? null,
      avatarUrl: ig.profile_picture_url ?? null,
      pageAccessToken: page.access_token,
    });
  }
  return { accounts, pagesWithoutInstagram };
}

/** Lets the in-app browser finish the auth session when the app is reopened from the callback. */
export function completePendingAuthSession(): void {
  WebBrowser.maybeCompleteAuthSession();
}
