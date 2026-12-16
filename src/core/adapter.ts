import type {
  ClassifiedError,
  DestinationProgress,
  DestinationStatus,
  LocalVideo,
  Platform,
  PublishDestination,
} from './types';

export interface RemoteIdentity {
  remoteId: string;
  displayName: string;
  handle: string | null;
  avatarUrl: string | null;
}

export interface ValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export interface ProgressReporter {
  (bytesSent: number, totalBytes: number): void;
}

export interface StepContext {
  video: LocalVideo;
  /** Returns a valid access token for the destination's account, refreshing if needed. Throws ClassifiedError('auth'). */
  getAccessToken: () => Promise<string>;
  onProgress: ProgressReporter;
  /**
   * Persists a progress patch immediately. Adapters MUST call this with `pendingSideEffect`
   * set before starting any remote call that creates or publishes something.
   */
  saveProgress: (patch: Partial<DestinationProgress>) => Promise<void>;
  now: () => number;
}

/**
 * Result of advancing one destination by one step.
 * - `advance`: move to `status` (may be the same status, e.g. still processing) with progress patch.
 * - `wait`: remote work in progress (e.g. platform processing); check again after `delayMs`.
 * - `error`: classified failure; the engine decides retry vs terminal state.
 */
export type StepResult =
  | { type: 'advance'; status: DestinationStatus; progress?: Partial<DestinationProgress> }
  | { type: 'wait'; delayMs: number; progress?: Partial<DestinationProgress> }
  | { type: 'error'; error: ClassifiedError; progress?: Partial<DestinationProgress> };

/**
 * Result of reconciling a destination whose last side effect has an unknown outcome.
 * `confirmed_*` means the platform state was positively observed; `unknown` leads to needs_verification.
 */
export type ReconcileResult =
  | { type: 'not_started' } // safe to redo the pending side effect
  | { type: 'resume'; status: DestinationStatus; progress: Partial<DestinationProgress> }
  | { type: 'confirmed_published'; progress: Partial<DestinationProgress> }
  | { type: 'unknown'; reason: string };

export interface PublishAdapter {
  readonly platform: Platform;
  readonly mode: 'live' | 'demo';

  validateVideo(video: LocalVideo): ValidationIssue[];

  /** Fetches the identity bound to a token. Used after auth and before every upload. */
  verifyIdentity(accessToken: string): Promise<RemoteIdentity>;

  /** Advances the destination by exactly one step (at most one remote side effect). */
  step(destination: PublishDestination, ctx: StepContext): Promise<StepResult>;

  /** Called instead of `step` when `progress.pendingSideEffect` is set. Must not create anything. */
  reconcile(destination: PublishDestination, ctx: StepContext): Promise<ReconcileResult>;

  classifyError(error: unknown): ClassifiedError;
}
