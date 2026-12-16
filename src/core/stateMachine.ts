import type { DestinationStatus as Status } from './types';
export const transitions: Readonly<Record<Status, readonly Status[]>> = {
  draft: ['queued', 'cancelled'],
  queued: ['uploading', 'cancelled', 'needs_authorization', 'failed'],
  uploading: [
    'uploading',
    'processing',
    'publishing',
    'failed',
    'needs_authorization',
    'needs_verification',
    'queued',
  ],
  processing: [
    'processing',
    'publishing',
    'published',
    'failed',
    'needs_verification',
    'needs_authorization',
  ],
  publishing: ['published', 'failed', 'needs_verification', 'needs_authorization'],
  failed: ['queued', 'cancelled'],
  needs_authorization: ['queued', 'cancelled'],
  needs_verification: ['published', 'queued', 'cancelled'],
  published: [],
  cancelled: [],
};
export function assertTransition(from: Status, to: Status) {
  if (!transitions[from].includes(to))
    throw new Error('Invalid destination transition ' + from + ' -> ' + to);
}
