import { ZodError } from 'zod';
import type { ClassifiedError, Platform, PublishDestination } from '../core/types';
import { HttpError, NetworkError } from './http';

const classified = new WeakSet<ClassifiedError>();
export function failure(
  kind: ClassifiedError['kind'],
  code: string,
  message: string,
  retryAfterMs?: number,
): ClassifiedError {
  const error = { kind, code, message, ...(retryAfterMs === undefined ? {} : { retryAfterMs }) };
  classified.add(error);
  return error;
}
export const badResponse = failure(
  'permanent',
  'bad_response',
  'The platform returned an unexpected response.',
);
export const mismatch = failure(
  'identity_mismatch',
  'wrong_account',
  'The connected account does not match this destination.',
);
export const invalidState = failure(
  'permanent',
  'invalid_state',
  'This publish step is missing required progress or metadata.',
);
export function assertLive(d: PublishDestination, platform: Platform) {
  if (
    d.snapshot.mode !== 'live' ||
    d.snapshot.accountId !== d.accountId ||
    d.snapshot.platform !== platform ||
    d.platform !== platform ||
    d.metadata.platform !== platform
  )
    throw mismatch;
}
export function commonError(error: unknown): ClassifiedError {
  if (error instanceof NetworkError)
    return error.maybeSent
      ? failure(
          'unknown_outcome',
          'maybe_sent',
          'The request may have reached the platform. Check its status before retrying.',
        )
      : failure('network', 'connection', 'Could not connect to the platform.');
  if (error instanceof ZodError) return badResponse;
  if (isClassified(error)) return error;
  if (error instanceof HttpError) {
    const { status } = error.response;
    if (status === 401) return failure('auth', 'http_401', 'Reconnect this account.');
    if (status >= 500)
      return failure('network', 'http_' + status, 'The platform is temporarily unavailable.');
    return failure('permanent', 'http_' + status, 'The platform declined the request.');
  }
  if (typeof error === 'object' && error !== null && 'kind' in error) {
    if (error.kind === 'auth') return failure('auth', 'credential', 'Reconnect this account.');
    if (error.kind === 'identity_mismatch') return mismatch;
  }
  return failure('permanent', 'unexpected', 'Could not complete this publish step.');
}
function isClassified(error: unknown): error is ClassifiedError {
  return typeof error === 'object' && error !== null && classified.has(error as ClassifiedError);
}
// Never pass a server error body, credential or session URI through to logs or UI.
export function safeDetail(text: string | undefined, token: string) {
  if (!text || text.includes(token) || /https?:|bearer|oauth|access_token|www\.|[\r\n]/i.test(text))
    return '';
  return text.slice(0, 200);
}
