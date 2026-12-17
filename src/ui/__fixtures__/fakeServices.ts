import type {
  AccountGroup,
  ConnectedAccount,
  GroupDefaults,
  LocalVideo,
  PublishDestination,
  PublishJob,
} from '@/core/types';
import { buildSnapshot } from '@/core/destinations';
import type {
  AppServices,
  AppSettings,
  JobWithDestinations,
  MediaAccess,
  PublishRequest,
  VideoCandidate,
} from '@/services/appServices.types';

export interface FakeServicesOptions {
  mediaAccess?: MediaAccess;
  latestVideo?: VideoCandidate | null;
  accounts?: ConnectedAccount[];
  groups?: AccountGroup[];
  history?: JobWithDestinations[];
  settings?: Partial<AppSettings>;
  youtubeConfigured?: boolean;
  instagramConfigured?: boolean;
}

export function createDefaultGroupDefaults(): GroupDefaults {
  return {
    hashtags: [],
    youtube: {
      titleTemplate: '{caption_first_line}',
      descriptionTemplate: '{caption}\n\n{hashtags}',
      privacy: 'private',
      madeForKids: false,
      categoryId: '22',
      tags: [],
    },
    instagram: {
      captionTemplate: '{caption}\n\n{hashtags}',
      shareToFeed: true,
    },
  };
}

export function createFakeAppServices(options: FakeServicesOptions = {}): {
  services: AppServices;
  publishCalls: PublishRequest[];
  emitProgress: (progress: Record<string, number>) => void;
} {
  let mediaAccess: MediaAccess = options.mediaAccess ?? 'all';
  let currentVideo: VideoCandidate | null = options.latestVideo === undefined ? null : options.latestVideo;
  let accounts: ConnectedAccount[] = [...(options.accounts ?? [])];
  let groups: AccountGroup[] = [...(options.groups ?? [])];
  let history: JobWithDestinations[] = [...(options.history ?? [])];
  let settings: AppSettings = {
    defaultGroupId: null,
    rememberLastGroup: false,
    lastGroupIds: [],
    wifiOnly: false,
    autoRetry: true,
    maxAttempts: 5,
    notifications: false,
    deleteLocalCopiesAfterPublish: false,
    templates: [],
    ...options.settings,
  };

  let idCounter = 1;
  const nextId = (prefix: string) => `${prefix}-${idCounter++}`;
  const publishCalls: PublishRequest[] = [];
  const listeners = new Set<(progress: Record<string, number>) => void>();

  const services: AppServices = {
    media: {
      async getAccess() {
        return mediaAccess;
      },
      async requestAccess() {
        mediaAccess = 'all';
        return mediaAccess;
      },
      async presentLimitedPicker() {
        return;
      },
      async latestVideo() {
        return currentVideo;
      },
      async pickVideo() {
        return currentVideo;
      },
      async persist(candidate): Promise<LocalVideo> {
        return {
          id: candidate.assetId ? `vid-${candidate.assetId}` : nextId('vid'),
          assetId: candidate.assetId,
          fingerprint: `${candidate.assetId ?? 'noasset'}:${candidate.sizeBytes ?? 0}:${candidate.durationMs}`,
          localUri: candidate.previewUri,
          sizeBytes: candidate.sizeBytes ?? 1_000_000,
          durationMs: candidate.durationMs,
          width: candidate.width,
          height: candidate.height,
          mimeType: candidate.mimeType ?? 'video/mp4',
          createdAt: candidate.createdAt ?? Date.now(),
        };
      },
    },
    accounts: {
      async list() {
        return [...accounts];
      },
      isYouTubeConfigured() {
        return options.youtubeConfigured ?? true;
      },
      isInstagramConfigured() {
        return options.instagramConfigured ?? true;
      },
      async connectYouTube() {
        const account: ConnectedAccount = {
          id: nextId('acc-yt'),
          platform: 'youtube',
          mode: 'live',
          remoteId: nextId('UC'),
          displayName: 'New YouTube Channel',
          handle: '@newchannel',
          avatarUrl: null,
          authStatus: 'ok',
          connectedAt: Date.now(),
          lastVerifiedAt: Date.now(),
        };
        accounts = [...accounts, account];
        return account;
      },
      beginInstagramConnectWithToken() {
        return this.beginInstagramConnect();
      },
      async beginInstagramConnect() {
        return {
          candidates: [
            {
              pageId: 'page-1',
              pageName: 'Studio Page',
              igUserId: 'ig-100',
              username: 'studio_reels',
              name: 'Studio Reels',
              avatarUrl: null,
              alreadyConnected: false,
            },
          ],
          pagesWithoutInstagram: [{ pageId: 'page-2', pageName: 'Unlinked Page' }],
          async connect(igUserIds) {
            const added: ConnectedAccount[] = igUserIds.map((igUserId) => ({
              id: nextId('acc-ig'),
              platform: 'instagram',
              mode: 'live',
              remoteId: igUserId,
              displayName: 'Studio Reels',
              handle: 'studio_reels',
              avatarUrl: null,
              authStatus: 'ok',
              connectedAt: Date.now(),
              lastVerifiedAt: Date.now(),
            }));
            accounts = [...accounts, ...added];
            return added;
          },
          cancel() {
            return;
          },
        };
      },
      async reauthorize(accountId) {
        const target = accounts.find((a) => a.id === accountId);
        if (!target) throw new Error('Account not found');
        const updated: ConnectedAccount = {
          ...target,
          authStatus: 'ok',
          lastVerifiedAt: Date.now(),
        };
        accounts = accounts.map((a) => (a.id === accountId ? updated : a));
        return updated;
      },
      async disconnect(accountId) {
        accounts = accounts.filter((a) => a.id !== accountId);
        groups = groups.map((g) => ({
          ...g,
          memberAccountIds: g.memberAccountIds.filter((id) => id !== accountId),
        }));
      },
      async addDemoAccounts() {
        const now = Date.now();
        const demo: ConnectedAccount[] = [
          {
            id: nextId('demo-yt'),
            platform: 'youtube',
            mode: 'demo',
            remoteId: nextId('demo-ch'),
            displayName: 'Demo YouTube',
            handle: '@demoyt',
            avatarUrl: null,
            authStatus: 'ok',
            connectedAt: now,
            lastVerifiedAt: now,
          },
          {
            id: nextId('demo-ig'),
            platform: 'instagram',
            mode: 'demo',
            remoteId: nextId('demo-ig'),
            displayName: 'Demo Instagram',
            handle: 'demoig',
            avatarUrl: null,
            authStatus: 'ok',
            connectedAt: now,
            lastVerifiedAt: now,
          },
        ];
        accounts = [...accounts, ...demo];
        return demo;
      },
    },
    groups: {
      async list() {
        return [...groups];
      },
      async create(name, partialDefaults) {
        const base = createDefaultGroupDefaults();
        const now = Date.now();
        const group: AccountGroup = {
          id: nextId('grp'),
          name,
          defaults: {
            hashtags: partialDefaults?.hashtags ?? base.hashtags,
            youtube: { ...base.youtube, ...partialDefaults?.youtube },
            instagram: { ...base.instagram, ...partialDefaults?.instagram },
          },
          memberAccountIds: [],
          sortOrder: groups.length,
          createdAt: now,
          updatedAt: now,
        };
        groups = [...groups, group];
        return group;
      },
      async rename(groupId, name) {
        groups = groups.map((g) => (g.id === groupId ? { ...g, name, updatedAt: Date.now() } : g));
      },
      async remove(groupId) {
        groups = groups.filter((g) => g.id !== groupId);
      },
      async setMembers(groupId, accountIds) {
        groups = groups.map((g) =>
          g.id === groupId ? { ...g, memberAccountIds: [...accountIds], updatedAt: Date.now() } : g,
        );
      },
      async updateDefaults(groupId, defaults) {
        groups = groups.map((g) => (g.id === groupId ? { ...g, defaults, updatedAt: Date.now() } : g));
      },
      defaultGroupDefaults: createDefaultGroupDefaults,
    },
    publishing: {
      async findExisting(videoId, accountIds) {
        const wanted = new Set(accountIds);
        const matches: PublishDestination[] = [];
        for (const entry of history) {
          if (entry.job.videoId !== videoId) continue;
          for (const dest of entry.destinations) {
            if (wanted.has(dest.accountId) && !dest.isRepost && dest.status !== 'cancelled') {
              matches.push(dest);
            }
          }
        }
        return matches;
      },
      async publish(request) {
        publishCalls.push(request);
        const now = Date.now();
        const job: PublishJob = {
          id: nextId('job'),
          videoId: request.video.id,
          caption: request.caption,
          groupIds: [...request.groupIds],
          rightsConfirmedAt: request.rightsConfirmedAt,
          consentVersion: request.consentVersion,
          createdAt: now,
        };
        const destinations: PublishDestination[] = request.destinations.map((item) => {
          const account = accounts.find((a) => a.id === item.accountId);
          if (!account) {
            throw new Error(`Unknown account ${item.accountId}`);
          }
          return {
            id: nextId('dest'),
            jobId: job.id,
            accountId: account.id,
            platform: account.platform,
            snapshot: buildSnapshot(account),
            metadata: item.metadata,
            status: 'queued',
            isRepost: false,
            progress: {},
            attemptCount: 0,
            nextAttemptAt: null,
            lastError: null,
            createdAt: now,
            updatedAt: now,
            completedAt: null,
          };
        });
        history = [{ job, video: request.video, destinations }, ...history];
        return job;
      },
      async history(limit) {
        return typeof limit === 'number' ? history.slice(0, limit) : [...history];
      },
      async retry(destinationId) {
        history = history.map((entry) => ({
          ...entry,
          destinations: entry.destinations.map((d) =>
            d.id === destinationId ? { ...d, status: 'queued', lastError: null, updatedAt: Date.now() } : d,
          ),
        }));
      },
      async cancel(destinationId) {
        let cancelled = false;
        history = history.map((entry) => ({
          ...entry,
          destinations: entry.destinations.map((d) => {
            if (d.id !== destinationId) return d;
            cancelled = true;
            return { ...d, status: 'cancelled', completedAt: Date.now(), updatedAt: Date.now() };
          }),
        }));
        return { cancelled };
      },
      async markVerified(destinationId, permalink) {
        history = history.map((entry) => ({
          ...entry,
          destinations: entry.destinations.map((d) =>
            d.id === destinationId
              ? {
                  ...d,
                  status: 'published',
                  progress: permalink ? { ...d.progress, permalink } : d.progress,
                  completedAt: Date.now(),
                  updatedAt: Date.now(),
                }
              : d,
          ),
        }));
      },
      async repost(destinationId) {
        const now = Date.now();
        history = history.map((entry) => {
          const source = entry.destinations.find((d) => d.id === destinationId);
          if (!source) return entry;
          const copy: PublishDestination = {
            ...source,
            id: nextId('repost'),
            status: 'queued',
            isRepost: true,
            progress: {},
            attemptCount: 0,
            nextAttemptAt: null,
            lastError: null,
            createdAt: now,
            updatedAt: now,
            completedAt: null,
          };
          return { ...entry, destinations: [...entry.destinations, copy] };
        });
      },
      subscribe(listener) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      async resume() {
        return;
      },
    },
    settings: {
      async get() {
        return { ...settings };
      },
      async update(patch) {
        settings = { ...settings, ...patch };
        return { ...settings };
      },
      async diagnostics() {
        return {
          accounts: accounts.length,
          groups: groups.length,
          jobs: history.length,
          schemaVersion: 1,
        };
      },
      async deleteAllData() {
        accounts = [];
        groups = [];
        history = [];
        currentVideo = null;
      },
    },
  };

  return {
    services,
    publishCalls,
    emitProgress(progress) {
      for (const listener of listeners) {
        listener(progress);
      }
    },
  };
}
