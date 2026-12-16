/**
 * Meta OAuth token broker.
 *
 * Meta has no PKCE for these flows, and the code-for-token exchange requires the app secret, which must
 * never ship in the app. The app therefore binds each login to a device-generated verifier:
 *   state = "<nonce>.<base64url(sha256(verifier))>"
 * /meta/callback only forwards code+state to the app. /meta/exchange redeems a code only when the caller
 * proves knowledge of the verifier, so an intercepted callback URL cannot be redeemed by anyone else.
 * Tokens are returned to the device and never stored or logged here.
 */

export interface Env {
  META_APP_ID: string;
  META_APP_SECRET: string;
  GRAPH_VERSION: string;
  REDIRECT_URI: string;
  APP_CALLBACK: string;
}

const STATE_RE = /^[A-Za-z0-9_-]{16,128}\.[A-Za-z0-9_-]{43}$/;
const VERIFIER_RE = /^[A-Za-z0-9._~-]{43,128}$/;
const CODE_RE = /^[A-Za-z0-9_#\-.]{10,2048}$/;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (request.method === 'GET' && url.pathname === '/meta/callback') return callback(url, env);
      if (request.method === 'POST' && url.pathname === '/meta/exchange') return await exchange(request, env);
      return json({ error: 'not_found' }, 404);
    } catch {
      return json({ error: 'broker_error' }, 500);
    }
  },
};

function callback(url: URL, env: Env): Response {
  const target = new URL(env.APP_CALLBACK);
  const state = url.searchParams.get('state') ?? '';
  if (!STATE_RE.test(state)) return json({ error: 'invalid_state' }, 400);
  target.searchParams.set('state', state);
  const code = url.searchParams.get('code');
  if (code && CODE_RE.test(code)) {
    target.searchParams.set('code', code);
  } else {
    target.searchParams.set('error', url.searchParams.get('error') ?? 'missing_code');
    const reason = url.searchParams.get('error_reason');
    if (reason) target.searchParams.set('error_reason', reason.slice(0, 64));
  }
  return new Response(null, { status: 302, headers: { Location: target.toString(), 'Cache-Control': 'no-store' } });
}

async function exchange(request: Request, env: Env): Promise<Response> {
  if (!request.headers.get('content-type')?.includes('application/json')) return json({ error: 'bad_request' }, 400);
  const body: unknown = await request.json().catch(() => null);
  if (!isExchangeBody(body)) return json({ error: 'bad_request' }, 400);

  const challenge = body.state.split('.')[1] ?? '';
  if (!timingSafeEqual(await sha256Base64Url(body.verifier), challenge)) {
    return json({ error: 'verifier_mismatch' }, 400);
  }

  const graph = `https://graph.facebook.com/${env.GRAPH_VERSION}/oauth/access_token`;
  const shortLived = await graphToken(
    `${graph}?${new URLSearchParams({
      client_id: env.META_APP_ID,
      client_secret: env.META_APP_SECRET,
      redirect_uri: env.REDIRECT_URI,
      code: body.code.replace(/#_$/, ''),
    })}`,
  );
  if (!shortLived) return json({ error: 'code_exchange_failed' }, 400);

  const longLived = await graphToken(
    `${graph}?${new URLSearchParams({
      grant_type: 'fb_exchange_token',
      client_id: env.META_APP_ID,
      client_secret: env.META_APP_SECRET,
      fb_exchange_token: shortLived.access_token,
    })}`,
  );
  if (!longLived) return json({ error: 'long_lived_exchange_failed' }, 400);

  return json({ access_token: longLived.access_token, expires_in: longLived.expires_in ?? null }, 200);
}

interface ExchangeBody {
  code: string;
  verifier: string;
  state: string;
}

function isExchangeBody(value: unknown): value is ExchangeBody {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.code === 'string' &&
    CODE_RE.test(v.code) &&
    typeof v.verifier === 'string' &&
    VERIFIER_RE.test(v.verifier) &&
    typeof v.state === 'string' &&
    STATE_RE.test(v.state)
  );
}

async function graphToken(url: string): Promise<{ access_token: string; expires_in?: number } | null> {
  const res = await fetch(url, { method: 'GET' });
  if (!res.ok) return null;
  const data: unknown = await res.json().catch(() => null);
  if (typeof data !== 'object' || data === null) return null;
  const d = data as Record<string, unknown>;
  if (typeof d.access_token !== 'string') return null;
  return { access_token: d.access_token, expires_in: typeof d.expires_in === 'number' ? d.expires_in : undefined };
}

async function sha256Base64Url(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  let binary = '';
  for (const byte of new Uint8Array(digest)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
