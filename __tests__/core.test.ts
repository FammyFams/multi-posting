import { test, expect } from '@jest/globals';
import { resolveDestinations } from '../src/core/destinations';
import {
  renderTemplate,
  youtubeDescription,
  youtubeTitle,
  validateInstagramCaption,
} from '../src/core/captions';
import { uuid } from '../src/core/ids';
import { assertTransition, transitions } from '../src/core/stateMachine';
import { nextLaMidnight, nextDelayMs, decideAfterError } from '../src/core/retry';
import { DEFAULT_RETRY_POLICY, type DestinationStatus } from '../src/core/types';
import { createLogger } from '../src/engine/logger';
test('group order and local IDs govern overlap even for identical names', () => {
  const accounts = ['a', 'b', 'c', 'd'].map(
    (id) =>
      ({
        id,
        remoteId: id,
        displayName: 'Same',
        platform: 'youtube',
        mode: 'demo',
        handle: null,
        avatarUrl: null,
        connectedAt: 0,
        lastVerifiedAt: null,
        authStatus: id === 'c' ? 'revoked' : 'ok',
      }) as const,
  );
  const result = resolveDestinations(
    [
      { id: '1', memberAccountIds: ['b', 'a', 'c'] },
      { id: '2', memberAccountIds: ['a', 'd', 'c'] },
    ],
    accounts,
    ['2', '1'],
    ['d'],
  );
  expect(result.destinations.map((a) => a.id)).toEqual(['b', 'a']);
  expect(result.blocked).toEqual([{ account: accounts[2], reason: 'revoked' }]);
});
test('injected generator supplies IDs', () => expect(uuid(() => 'local')).toBe('local'));
test('caption substitution is single-pass, case insensitive for tags with first spelling kept', () => {
  expect(
    renderTemplate(
      '{caption_first_line} | {caption} | {hashtags} | {date}',
      'Hi {date}\n#bird',
      ['#Bird', 'BIRDS', 'birds', '\u732b'],
      '2026-07-01',
    ),
  ).toBe('Hi {date} | Hi {date}\n#bird | #BIRDS #\u732b | 2026-07-01');
});
test('titles and descriptions respect Unicode boundaries', () => {
  expect(youtubeTitle(' <> ')).toBe('Untitled');
  expect(youtubeTitle('  one \n  two<>')).toBe('one two');
  expect(youtubeTitle('\u{1F600}'.repeat(101))).toBe('\u{1F600}'.repeat(100));
  expect(youtubeDescription('<' + '\u00e9'.repeat(2499) + '\u{1F600}>')).toBe('\u00e9'.repeat(2499));
  expect(youtubeDescription('\u{1F600}'.repeat(1251))).toBe('\u{1F600}'.repeat(1250));
  expect(validateInstagramCaption('a'.repeat(2200))).toEqual([]);
  expect(validateInstagramCaption('a'.repeat(2201))).toHaveLength(1);
  expect(validateInstagramCaption('#x '.repeat(30))).toEqual([]);
});
test('all status pairs obey the transition table', () => {
  const allowed: Record<DestinationStatus, string> = {
    draft: 'queued cancelled',
    queued: 'uploading cancelled needs_authorization failed',
    uploading: 'uploading processing publishing failed needs_authorization needs_verification queued',
    processing: 'processing publishing published failed needs_verification needs_authorization',
    publishing: 'published failed needs_verification needs_authorization',
    failed: 'queued cancelled',
    needs_authorization: 'queued cancelled',
    needs_verification: 'published queued cancelled',
    published: '',
    cancelled: '',
  };
  const states = Object.keys(allowed) as DestinationStatus[];
  expect(Object.keys(transitions).sort()).toEqual([...states].sort());
  for (const from of states)
    for (const to of states) {
      const check = () => assertTransition(from, to);
      if (allowed[from].split(' ').includes(to)) expect(check).not.toThrow();
      else expect(check).toThrow();
    }
});
test.each([
  ['2026-03-08T07:59Z', '2026-03-08T08:00Z'],
  ['2026-03-08T08:00Z', '2026-03-09T07:00Z'],
  ['2026-11-01T06:59Z', '2026-11-01T07:00Z'],
  ['2026-11-01T07:00Z', '2026-11-02T08:00Z'],
  ['2027-01-01T03:00Z', '2027-01-01T08:00Z'],
])('LA midnight after %s', (now, next) => expect(nextLaMidnight(Date.parse(now))).toBe(Date.parse(next)));
test('full jitter caps and reconciliation is required', () => {
  const p = DEFAULT_RETRY_POLICY;
  expect(nextDelayMs(2, p, () => 0.5)).toBe(p.baseDelayMs);
  expect(nextDelayMs(12, p, () => 0.5)).toBe(p.maxDelayMs / 2);
  expect(
    decideAfterError({ attemptCount: 0 }, { kind: 'permanent', code: 'http_503', message: '' }, p, 0).status,
  ).toBe('queued');
  expect(() =>
    decideAfterError({ attemptCount: 0 }, { kind: 'unknown_outcome', code: 'timeout', message: '' }, p, 0),
  ).toThrow('Reconcile');
});
test.each([
  'Authorization: Basic secret',
  '{"Authorization":"Bearer secret"}',
  'Bearer secret',
  'OAuth secret',
  '?code=secret&foo=x',
  'refresh_token=secret',
  '{"client_secret":"secret"}',
  '{"access_token":"secret"}',
  'token ' + 'secret'.repeat(7),
  'https://upload.example/secret',
])('redacts %s', (input) => {
  const output: string[] = [];
  const logger = createLogger((v) => output.push(v));
  for (const fn of Object.values(logger)) fn(input);
  expect(output).toHaveLength(4);
  expect(output.join('')).not.toContain(input.includes('client_secret') ? '"secret"' : 'secret');
});
