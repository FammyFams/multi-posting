// Contract between the UI (src/app, src/ui) and the service layer. UI code depends only on this file
// and on src/core types; the implementation (appServices.ts) wires SQLite, SecureStore, OAuth, media,
// uploader and the publish engine.

import type {
  AccountGroup,
  ConnectedAccount,
  DestinationMetadata,
  GroupDefaults,
  LocalVideo,
  PublishDestination,
  PublishJob,
} from '@/core/types';

export interface VideoCandidate {
  /** Photos asset id, or null for picker results without one. */
  assetId: string | null;
  /** URI usable for preview (may be a ph:// or content:// URI). */
  previewUri: string;
  durationMs: number;
  width: number;
  height: number;
  sizeBytes: number | null;
  mimeType: string | null;
  createdAt: number | null;
  isInCloud: boolean;
}

export type MediaAccess = 'all' | 'limited' | 'none' | 'undetermined';

export interface MediaService {
  getAccess(): Promise<MediaAccess>;
  requestAccess(): Promise<MediaAccess>;
  /** iOS limited access: re-open the system picker to add more items. */
  presentLimitedPicker(): Promise<void>;
  /** Newest video the app can see, or null. Never guesses beyond what the permission allows. */
  latestVideo(): Promise<VideoCandidate | null>;
  /** Native picker (works with limited/no library access). Null if cancelled. */
  pickVideo(): Promise<VideoCandidate | null>;
  /** Copies the exact previewed asset into the app sandbox and returns the persisted record. */
  persist(candidate: VideoCandidate): Promise<LocalVideo>;
}

export interface InstagramCandidate {
  pageId: string;
  pageName: string;
  igUserId: string;
  username: string | null;
  name: string | null;
  avatarUrl: string | null;
  alreadyConnected: boolean;
}

export interface InstagramConnectSession {
  candidates: InstagramCandidate[];
  pagesWithoutInstagram: { pageId: string; pageName: string }[];
  /** Connects the chosen IG accounts (verifies each identity before saving). Drops the user token afterwards. */
  connect(igUserIds: string[]): Promise<ConnectedAccount[]>;
  cancel(): void;
}

export interface AccountsService {
  list(): Promise<ConnectedAccount[]>;
  isYouTubeConfigured(): boolean;
  isInstagramConfigured(): boolean;
  /** Interactive Google sign-in for one channel; verifies the channel and returns the saved account. */
  connectYouTube(): Promise<ConnectedAccount>;
  /** Interactive Facebook Login; returns candidates to choose from. */
  beginInstagramConnect(): Promise<InstagramConnectSession>;
  /** Personal setup: a pasted long-lived Meta user token instead of Facebook Login. Works without a broker. */
  beginInstagramConnectWithToken(userToken: string): Promise<InstagramConnectSession>;
  /** Reauthorizes an existing account; fails if the user signs in to a different channel/account. */
  reauthorize(accountId: string): Promise<ConnectedAccount>;
  /** Revokes where supported, deletes the credential and removes the account from groups. */
  disconnect(accountId: string): Promise<void>;
  /** __DEV__ only: creates clearly labelled demo accounts (mode 'demo'). */
  addDemoAccounts(): Promise<ConnectedAccount[]>;
}

export interface GroupsService {
  list(): Promise<AccountGroup[]>;
  create(name: string, defaults?: Partial<GroupDefaults>): Promise<AccountGroup>;
  rename(groupId: string, name: string): Promise<void>;
  remove(groupId: string): Promise<void>;
  setMembers(groupId: string, accountIds: string[]): Promise<void>;
  updateDefaults(groupId: string, defaults: GroupDefaults): Promise<void>;
  defaultGroupDefaults(): GroupDefaults;
}

export interface PublishRequest {
  video: LocalVideo;
  caption: string;
  groupIds: string[];
  /** Exactly the destinations the user confirmed, with their final metadata. */
  destinations: { accountId: string; metadata: DestinationMetadata }[];
  rightsConfirmedAt: number;
  consentVersion: string;
}

export interface JobWithDestinations {
  job: PublishJob;
  video: LocalVideo | null;
  destinations: PublishDestination[];
}

export interface PublishingService {
  /** Accounts that already received this video (non-repost, not cancelled). */
  findExisting(videoId: string, accountIds: string[]): Promise<PublishDestination[]>;
  /** Creates the job atomically and starts the engine. Throws DuplicateDestinationError on duplicates. */
  publish(request: PublishRequest): Promise<PublishJob>;
  history(limit?: number): Promise<JobWithDestinations[]>;
  retry(destinationId: string): Promise<void>;
  cancel(destinationId: string): Promise<{ cancelled: boolean; reason?: string }>;
  markVerified(destinationId: string, permalink?: string): Promise<void>;
  repost(destinationId: string): Promise<void>;
  /** Live upload progress (0..1) by destination id, for in-flight uploads only. */
  subscribe(listener: (progress: Record<string, number>) => void): () => void;
  /** Re-run recovery + runnable work (called on app foreground). */
  resume(): Promise<void>;
}

/** A saved title, description and hashtags the owner can apply on Publish with one tap. */
export interface CaptionTemplate {
  id: string;
  name: string;
  title: string;
  description: string;
  /** Without the leading '#'. */
  hashtags: string[];
}

export interface AppSettings {
  defaultGroupId: string | null;
  rememberLastGroup: boolean;
  lastGroupIds: string[];
  wifiOnly: boolean;
  autoRetry: boolean;
  maxAttempts: number;
  notifications: boolean;
  deleteLocalCopiesAfterPublish: boolean;
  templates: CaptionTemplate[];
}

export interface SettingsService {
  get(): Promise<AppSettings>;
  update(patch: Partial<AppSettings>): Promise<AppSettings>;
  diagnostics(): Promise<Record<string, string | number>>;
  /** Revokes and deletes every credential, the database and copied videos. */
  deleteAllData(): Promise<void>;
}

export interface AppServices {
  media: MediaService;
  accounts: AccountsService;
  groups: GroupsService;
  publishing: PublishingService;
  settings: SettingsService;
}
