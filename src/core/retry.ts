import type { ClassifiedError, DestinationStatus, PublishDestination, RetryPolicy } from './types';
export function nextDelayMs(attempt: number, p: RetryPolicy, rand = Math.random) {
  return Math.floor(rand() * Math.min(p.maxDelayMs, p.baseDelayMs * 2 ** Math.max(0, attempt - 1)));
}
// US rules since 2007. The clock changes at 02:00, after midnight on each transition Sunday.
export function nextLaMidnight(now: number) {
  const year = new Date(now).getUTCFullYear();
  function sunday(month: number) {
    return 1 + ((7 - new Date(Date.UTC(year, month, 1)).getUTCDay()) % 7);
  }
  const start = Date.UTC(year, 2, sunday(2) + 7, 10);
  const end = Date.UTC(year, 10, sunday(10), 9);
  const offset = (t: number) => (t >= start && t < end ? 7 : 8) * 3600000;
  const day = 86400000;
  const midnight = (Math.floor((now - offset(now)) / day) + 1) * day;
  return midnight + offset(midnight + 8 * 3600000);
}
export function needsReconciliation(error: ClassifiedError) {
  return error.kind === 'unknown_outcome';
}
export function decideAfterError(
  dest: Pick<PublishDestination, 'attemptCount'>,
  error: ClassifiedError,
  p: RetryPolicy,
  now: number,
  reconciledUnknown = false,
  rand = Math.random,
) {
  function decision(status: DestinationStatus, nextAttemptAt: number | null = null) {
    return { status, nextAttemptAt };
  }
  switch (error.kind) {
    case 'auth':
      return decision('needs_authorization');
    case 'unknown_outcome':
      if (!reconciledUnknown) throw new Error('Reconcile before deciding an unknown outcome');
      return decision('needs_verification');
    case 'quota_exceeded':
      return decision('queued', nextLaMidnight(now));
    case 'permanent':
      if (!/^http_5\d\d$/i.test(error.code)) return decision('failed');
      break;
    case 'network':
    case 'rate_limited':
      break;
    default:
      return decision('failed');
  }
  const attempt = dest.attemptCount + 1;
  if (attempt >= p.maxAttempts) return decision('failed');
  return decision('queued', now + Math.max(error.retryAfterMs ?? 0, nextDelayMs(attempt, p, rand)));
}
