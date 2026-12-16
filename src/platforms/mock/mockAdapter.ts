import type { PublishAdapter, ReconcileResult } from '../../core/adapter';
import type { ClassifiedError, Platform } from '../../core/types';
import { validateVideoCommon } from '../../core/validation';
export type MockScenario =
  | 'success'
  | 'identity_mismatch'
  | 'auth_expiry'
  | 'processing_error'
  | 'unknown_upload'
  | 'unknown_publish'
  | 'rate_limit'
  | 'network'
  | 'quota_exceeded';
export interface MockOptions {
  scenario: MockScenario;
  times?: number;
  remoteId?: string;
  retryAfterMs?: number;
  reconcile?: ReconcileResult;
}
export function createMockAdapter(
  platform: Platform,
  scenario: MockScenario | MockOptions = 'success',
): PublishAdapter {
  const options = typeof scenario === 'string' ? { scenario } : scenario;
  let remaining = options.times ?? 1;
  function trigger(name: MockScenario) {
    if (options.scenario !== name || remaining <= 0) return false;
    remaining--;
    return true;
  }
  function failure(kind: ClassifiedError['kind']): ClassifiedError {
    return {
      kind,
      code: kind,
      message: 'Demo ' + kind,
      ...(kind === 'rate_limited' ? { retryAfterMs: options.retryAfterMs ?? 60000 } : {}),
    };
  }
  const ig = platform === 'instagram';
  return {
    platform,
    mode: 'demo',
    validateVideo: validateVideoCommon,
    async verifyIdentity() {
      if (trigger('auth_expiry')) throw failure('auth');
      return {
        remoteId: trigger('identity_mismatch') ? 'different' : (options.remoteId ?? 'demo-' + platform),
        displayName: 'Demo',
        handle: null,
        avatarUrl: null,
      };
    },
    async step(d, ctx) {
      if (trigger('network')) return { type: 'error', error: failure('network') };
      if (trigger('rate_limit')) return { type: 'error', error: failure('rate_limited') };
      if (trigger('quota_exceeded')) return { type: 'error', error: failure('quota_exceeded') };
      if (d.status === 'uploading') {
        await ctx.saveProgress({ pendingSideEffect: ig ? 'ig_upload' : 'yt_upload' });
        if (trigger('unknown_upload')) return { type: 'error', error: failure('unknown_outcome') };
        ctx.onProgress(ctx.video.sizeBytes, ctx.video.sizeBytes);
        return {
          type: 'advance',
          status: 'processing',
          progress: { bytesUploaded: ctx.video.sizeBytes, ...(ig ? { containerId: 'demo-container' } : {}) },
        };
      }
      if (d.status === 'processing') {
        if (trigger('processing_error')) return { type: 'error', error: failure('remote_processing') };
        if (ig) return { type: 'advance', status: 'publishing' };
      }
      if (ig) await ctx.saveProgress({ pendingSideEffect: 'ig_publish' });
      if (trigger('unknown_publish')) return { type: 'error', error: failure('unknown_outcome') };
      return { type: 'advance', status: 'published', progress: { remoteMediaId: 'demo-' + d.id } };
    },
    async reconcile() {
      return options.reconcile ?? { type: 'unknown', reason: 'Check the demo post' };
    },
    classifyError(error) {
      if (typeof error === 'object' && error !== null && 'kind' in error && error.kind === 'auth')
        return failure('auth');
      return failure('permanent');
    },
  };
}
