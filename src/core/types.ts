// Core domain contract. Pure TypeScript: no React Native imports, so it runs under plain Jest.

export type Platform = 'youtube' | 'instagram';

/** 'live' accounts talk to real platform APIs; 'demo' accounts only ever use mock adapters. */
export type AccountMode = 'live' | 'demo';

export type AuthStatus = 'ok' | 'needs_reauth' | 'revoked' | 'unsupported';

export interface ConnectedAccount {
  id: string; // local UUID
  platform: Platform;
  mode: AccountMode;
  /** Verified remote identity: YouTube channel id or Instagram professional user id. */
  remoteId: string;
  displayName: string; // channel title or IG name
  handle: string | null; // @handle / IG username
  avatarUrl: string | null;
  authStatus: AuthStatus;
  connectedAt: number; // epoch ms
  lastVerifiedAt: number | null;
}

export type YouTubePrivacy = 'private' | 'unlisted' | 'public';

export interface YouTubeDefaults {
  titleTemplate: string; // e.g. "{caption_first_line}"
  descriptionTemplate: string; // e.g. "{caption}\n\n{hashtags}"
  privacy: YouTubePrivacy;
  madeForKids: boolean;
  categoryId: string; // YouTube category id, e.g. "22"
  tags: string[];
}

export interface InstagramDefaults {
  captionTemplate: string; // e.g. "{caption}\n\n{hashtags}"
  shareToFeed: boolean;
}

export interface GroupDefaults {
  hashtags: string[]; // without leading '#', normalised lowercase-insensitive unique
  youtube: YouTubeDefaults;
  instagram: InstagramDefaults;
}

export interface AccountGroup {
  id: string;
  name: string;
  defaults: GroupDefaults;
  memberAccountIds: string[];
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

export interface LocalVideo {
  id: string;
  /** Photos asset id when known (null for picker copies without one). */
  assetId: string | null;
  /**
   * Stable identity used for duplicate prevention:
   * `${assetId ?? 'noasset'}:${sizeBytes}:${durationMs}` unless a content hash is available,
   * in which case `sha256:<hex>`.
   */
  fingerprint: string;
  /** Persistent copy inside the app sandbox; never a temporary picker URI. */
  localUri: string;
  sizeBytes: number;
  durationMs: number;
  width: number;
  height: number;
  mimeType: string;
  createdAt: number;
}

export type DestinationStatus =
  | 'draft'
  | 'queued'
  | 'uploading'
  | 'processing'
  | 'publishing'
  | 'published'
  | 'failed'
  | 'needs_authorization'
  | 'needs_verification'
  | 'cancelled';

export const TERMINAL_STATUSES: readonly DestinationStatus[] = ['published', 'cancelled'];

/** Frozen copy of what the user approved for this destination. Never re-derived after publish is pressed. */
export interface AccountSnapshot {
  accountId: string;
  platform: Platform;
  mode: AccountMode;
  remoteId: string;
  displayName: string;
  handle: string | null;
}

export interface YouTubeMetadata {
  platform: 'youtube';
  title: string;
  description: string;
  privacy: YouTubePrivacy;
  madeForKids: boolean;
  categoryId: string;
  tags: string[];
}

export interface InstagramMetadata {
  platform: 'instagram';
  caption: string;
  shareToFeed: boolean;
}

export type DestinationMetadata = YouTubeMetadata | InstagramMetadata;

/**
 * Platform progress markers persisted between steps. Written BEFORE a remote side effect is attempted
 * (`pendingSideEffect`) so a crash or timeout is detected as an unknown outcome on restart.
 */
export interface DestinationProgress {
  /** YouTube resumable session URI (sensitive-ish; not a token, but never logged in full). */
  uploadSessionUrl?: string;
  /** Instagram media container id. */
  containerId?: string;
  bytesUploaded?: number;
  remoteMediaId?: string;
  permalink?: string;
  /**
   * Something the platform changed that the user should know about, even though publishing
   * succeeded (e.g. YouTube applied a different privacy than requested). Plain text, no secrets.
   */
  remoteNotice?: string;
  /** Name of the remote call that was started but whose outcome is not yet recorded. */
  pendingSideEffect?: 'yt_init_session' | 'yt_upload' | 'ig_create_container' | 'ig_upload' | 'ig_publish';
}

export type ErrorKind =
  | 'network' // transient connectivity problem; retry with backoff
  | 'rate_limited' // retry after retryAfterMs
  | 'quota_exceeded' // daily quota; retry next quota window
  | 'auth' // token expired/revoked; needs reauthorization
  | 'identity_mismatch' // token does not belong to the snapshot's remote id: never retry automatically
  | 'validation' // video/metadata rejected; user must change something
  | 'remote_processing' // platform failed to process the media
  | 'unknown_outcome' // side effect may have happened; reconcile before retrying
  | 'permanent'; // anything else not worth retrying

export interface ClassifiedError {
  kind: ErrorKind;
  code: string; // short machine code, e.g. "http_429", "ig_9007"
  message: string; // sanitised, user-presentable; must never contain tokens
  retryAfterMs?: number;
}

export interface PublishDestination {
  id: string;
  jobId: string;
  accountId: string;
  platform: Platform;
  snapshot: AccountSnapshot;
  metadata: DestinationMetadata;
  status: DestinationStatus;
  /** true only when created by the explicit "Post again" action; bypasses duplicate prevention. */
  isRepost: boolean;
  progress: DestinationProgress;
  attemptCount: number;
  nextAttemptAt: number | null;
  lastError: ClassifiedError | null;
  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
}

export interface PublishJob {
  id: string;
  videoId: string;
  /** Caption the user approved (shared text before per-platform formatting). */
  caption: string;
  groupIds: string[];
  /** Timestamp + wording version of the user's rights/consent confirmation. */
  rightsConfirmedAt: number;
  consentVersion: string;
  createdAt: number;
}

export interface RetryPolicy {
  maxAttempts: number; // per destination, automatic retries only
  baseDelayMs: number;
  maxDelayMs: number;
}

export const DEFAULT_RETRY_POLICY: RetryPolicy = {
  maxAttempts: 5,
  baseDelayMs: 30_000,
  maxDelayMs: 30 * 60_000,
};
