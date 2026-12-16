import type { z } from 'zod';
import type { PublishAdapter, RemoteIdentity, ValidationIssue, ReconcileResult } from '../../core/adapter';
import type { LocalVideo } from '../../core/types';
import { HttpError, type HttpClient, type FileUploader } from '../http';
import * as schemas from '../schemas';
import { assertLive, badResponse, commonError, failure, invalidState, mismatch, safeDetail } from '../shared';

const graph = 'https://graph.facebook.com';
const version = 'v27.0';
type Credential = z.infer<typeof schemas.credential>;
// The vault passes one JSON string per IG account, {"token":"...","igUserId":"..."}.
export function encodeInstagramCredential(value: Credential) {
  return JSON.stringify(schemas.credential.parse(value));
}
export function decodeInstagramCredential(value: string): Credential {
  const result = schemas.credential.safeParse(schemas.json(value));
  if (!result.success) throw failure('auth', 'credential', 'Reconnect this Instagram account.');
  return result.data;
}
function identity(user: z.infer<typeof schemas.instagramUser>): RemoteIdentity {
  return {
    remoteId: user.id,
    displayName: user.name || user.username,
    handle: user.username,
    avatarUrl: user.profile_picture_url ?? null,
  };
}
function graphClient(http: HttpClient, base: string, token: string) {
  return (path: string, body?: Record<string, string | boolean>) =>
    http.request({
      method: body ? 'POST' : 'GET',
      url: base + '/' + path,
      headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
}
export async function listInstagramAccounts(http: HttpClient, userToken: string) {
  const request = graphClient(http, graph + '/' + version, userToken);
  const accounts: (RemoteIdentity & { pageId: string })[] = [];
  const seen = new Set<string>();
  let cursor = '';
  try {
    do {
      const path =
        'me/accounts?fields=id,name,instagram_business_account{id,username,name,profile_picture_url}';
      const { data, paging } = schemas.parse(
        await request(path + (cursor ? '&after=' + encodeURIComponent(cursor) : '')),
        schemas.pages,
      );
      for (const page of data) {
        if (page.instagram_business_account)
          accounts.push({ ...identity(page.instagram_business_account), pageId: page.id });
      }
      // Graph's next URL may contain credentials. Rebuild the URL with only the cursor.
      if (!paging?.next) break;
      cursor = paging.cursors?.after ?? '';
      if (!cursor || seen.has(cursor)) throw badResponse;
      seen.add(cursor);
    } while (cursor);
    return accounts;
  } catch (error) {
    throw classifyError(error);
  }
}
function validateVideo(v: LocalVideo) {
  const issues: ValidationIssue[] = [];
  if (!['video/mp4', 'video/quicktime'].includes(v.mimeType))
    issues.push({ severity: 'error', code: 'ig_mime', message: 'Choose an MP4 or MOV file.' });
  if (!(v.sizeBytes > 0 && v.sizeBytes <= 300_000_000))
    issues.push({ severity: 'error', code: 'ig_size', message: 'Choose a nonempty video up to 300 MB.' });
  if (!(v.durationMs >= 3000 && v.durationMs <= 900000))
    issues.push({
      severity: 'error',
      code: 'ig_duration',
      message: 'Reels must last 3 seconds to 15 minutes.',
    });
  if (!(Math.abs(v.width / v.height - 9 / 16) <= 0.02))
    issues.push({
      severity: 'warning',
      code: 'ig_aspect',
      message: 'Instagram recommends a 9:16 aspect ratio for Reels.',
    });
  return issues;
}
function dailyLimit() {
  return failure(
    'rate_limited',
    'ig_daily_limit',
    'Instagram’s rolling publishing limit has been reached.',
    3600000,
  );
}
function classifyError(error: unknown) {
  if (!(error instanceof HttpError)) return commonError(error);
  const { status, bodyText } = error.response;
  const { code, error_subcode: sub } = schemas.graphError.safeParse(schemas.json(bodyText)).data?.error ?? {};
  if (code === 190) return failure('auth', 'ig_190', 'Reconnect this Instagram account.');
  if (code === 9 && sub === 2207042) return dailyLimit();
  if (code === 4 && sub === 2207051)
    return failure(
      'permanent',
      'ig_spam_restricted',
      'Instagram has restricted publishing for suspected spam.',
    );
  if (code === 25 && sub === 2207050)
    return failure(
      'permanent',
      'ig_account_restricted',
      'Open Instagram to resolve the account restriction.',
    );
  if (code === 352 && sub === 2207026)
    return failure(
      'validation',
      'ig_format',
      'Instagram rejected the video format. Try an H.264 MP4 with AAC audio.',
    );
  if (code === 9007 && sub === 2207027)
    return failure('network', 'ig_not_ready', 'Instagram is still preparing the Reel.');
  if (code === 24 && sub === 2207008)
    return failure('network', 'ig_builder', 'Instagram could not prepare the Reel. Try again later.');
  if ((code === 36004 && sub === 2207010) || (code === 100 && sub === 2207040))
    return failure('validation', 'ig_caption', 'Check the caption length, hashtags and mentions.');
  if (status === 429 || [4, 17, 32, 613].includes(code ?? 0))
    return failure('rate_limited', 'ig_rate_limit', 'Instagram is limiting requests.', 900000);
  return commonError(error);
}
const uncertain = {
  type: 'unknown',
  reason: 'Instagram could not confirm the outcome. Check the account before posting again.',
} as const;
const cleared = { pendingSideEffect: undefined };
type Request = ReturnType<typeof graphClient>;
async function readContainer(request: Request, id: string) {
  const result = schemas.parse(
    await request(encodeURIComponent(id) + '?fields=id,status,status_code,video_status'),
    schemas.container,
  );
  if (result.id && result.id !== id) throw badResponse;
  return result;
}
async function confirmed(
  request: Request,
  user: string,
  caption: string,
  updatedAt: number,
): Promise<ReconcileResult> {
  try {
    const { data } = schemas.parse(
      await request(user + '/media?fields=id,permalink,timestamp,caption&limit=10'),
      schemas.recentMedia,
    );
    const matches = data.filter((item) =>
      caption ? item.caption === caption : item.timestamp && Date.parse(item.timestamp) >= updatedAt - 600000,
    );
    const [match] = matches;
    if (match && matches.length === 1)
      return {
        type: 'confirmed_published',
        progress: { ...cleared, remoteMediaId: match.id, permalink: match.permalink },
      };
  } catch {
    // PUBLISHED is authoritative even when media lookup fails.
  }
  return { type: 'confirmed_published', progress: { ...cleared } };
}

export function createInstagramAdapter({
  http,
  uploader,
  graphBase = graph,
  ruploadBase = 'https://rupload.facebook.com',
  apiVersion = version,
}: {
  http: HttpClient;
  uploader: FileUploader;
  graphBase?: string;
  ruploadBase?: string;
  apiVersion?: string;
}): PublishAdapter {
  const client = (token: string) => graphClient(http, graphBase + '/' + apiVersion, token);
  function account(value: string, remoteId: string) {
    const { token, igUserId } = decodeInstagramCredential(value);
    if (igUserId !== remoteId) throw mismatch;
    return { request: client(token), token, user: igUserId };
  }
  return {
    platform: 'instagram',
    mode: 'live',
    validateVideo,
    classifyError,
    async verifyIdentity(value) {
      const { token, igUserId } = decodeInstagramCredential(value);
      try {
        const user = schemas.parse(
          await client(token)(igUserId + '?fields=id,username,name,profile_picture_url'),
          schemas.instagramUser,
        );
        if (user.id !== igUserId) throw mismatch;
        return identity(user);
      } catch (error) {
        throw classifyError(error);
      }
    },
    async step(d, ctx) {
      try {
        assertLive(d, 'instagram');
        const { metadata, status, progress } = d;
        if (metadata.platform !== 'instagram' || progress.pendingSideEffect) throw invalidState;
        const { request, token, user } = account(await ctx.getAccessToken(), d.snapshot.remoteId);
        const { containerId } = progress;
        const { sizeBytes, localUri } = ctx.video;
        if ((status === 'queued' || status === 'uploading') && !containerId) {
          await ctx.saveProgress({ pendingSideEffect: 'ig_create_container' });
          const result = await request(user + '/media', {
            media_type: 'REELS',
            upload_type: 'resumable',
            caption: metadata.caption,
            share_to_feed: metadata.shareToFeed,
          });
          return {
            type: 'advance',
            status: 'uploading',
            progress: { containerId: schemas.parse(result, schemas.createdContainer).id, ...cleared },
          };
        }
        if (!containerId) throw invalidState;
        if (status === 'uploading') {
          if (progress.bytesUploaded === sizeBytes) return { type: 'advance', status: 'processing' };
          await ctx.saveProgress({ pendingSideEffect: 'ig_upload' });
          // This uploader always sends the entire file. A nonzero offset requires a sliced body.
          const result = await uploader.upload({
            url: ruploadBase + '/ig-api-upload/' + apiVersion + '/' + encodeURIComponent(containerId),
            method: 'POST',
            headers: { Authorization: 'OAuth ' + token, offset: '0', file_size: String(sizeBytes) },
            fileUri: localUri,
            onProgress: ctx.onProgress,
          });
          schemas.parse(result, schemas.uploaded);
          return {
            type: 'advance',
            status: 'processing',
            progress: { bytesUploaded: sizeBytes, ...cleared },
          };
        }
        if (status === 'processing') {
          const state = await readContainer(request, containerId);
          switch (state.status_code) {
            case 'FINISHED':
              return { type: 'advance', status: 'publishing' };
            case 'PUBLISHED':
              return { type: 'advance', status: 'publishing', progress: { pendingSideEffect: 'ig_publish' } };
            case 'IN_PROGRESS':
              // Meta: poll about once a minute; slow down after ~15 minutes of processing.
              return { type: 'wait', delayMs: ctx.now() - d.createdAt > 15 * 60_000 ? 300_000 : 60_000 };
            case 'EXPIRED':
              return {
                type: 'error',
                error: failure('remote_processing', 'ig_expired', 'The Instagram container expired.'),
              };
            case 'ERROR':
              return {
                type: 'error',
                error: failure(
                  'remote_processing',
                  'ig_processing',
                  safeDetail(state.status, token) || 'Instagram could not process the Reel.',
                ),
              };
          }
        }
        if (status === 'publishing') {
          const [limit] = schemas.parse(
            await request(user + '/content_publishing_limit?fields=config,quota_usage'),
            schemas.quota,
          ).data;
          if (!limit) throw badResponse;
          if (limit.quota_usage >= limit.config.quota_total) return { type: 'error', error: dailyLimit() };
          await ctx.saveProgress({ pendingSideEffect: 'ig_publish' });
          const { id } = schemas.parse(
            await request(user + '/media_publish', { creation_id: containerId }),
            schemas.resource,
          );
          let permalink: string | undefined;
          try {
            const result = schemas.parse(await request(id + '?fields=id,permalink'), schemas.media);
            if (result.id === id) permalink = result.permalink;
          } catch {
            // The publish response already established success.
          }
          return {
            type: 'advance',
            status: 'published',
            progress: { remoteMediaId: id, permalink, ...cleared },
          };
        }
        throw invalidState;
      } catch (error) {
        return { type: 'error', error: classifyError(error) };
      }
    },
    async reconcile(d, ctx) {
      try {
        assertLive(d, 'instagram');
        const { pendingSideEffect, containerId } = d.progress;
        if (pendingSideEffect === 'ig_create_container') return { type: 'not_started' };
        if (
          !containerId ||
          d.metadata.platform !== 'instagram' ||
          (pendingSideEffect !== 'ig_upload' && pendingSideEffect !== 'ig_publish')
        )
          return uncertain;
        const { request, user } = account(await ctx.getAccessToken(), d.snapshot.remoteId);
        const { status_code: status, video_status: video } = await readContainer(request, containerId);
        if (status === 'PUBLISHED') return confirmed(request, user, d.metadata.caption, d.updatedAt);
        if (pendingSideEffect === 'ig_publish') {
          if (status === 'FINISHED')
            return { type: 'resume', status: 'publishing', progress: { ...cleared } };
          return uncertain;
        }
        if (status === 'ERROR' || status === 'EXPIRED') return uncertain;
        const phase = video?.uploading_phase;
        const bytes = phase?.bytes_transferred;
        const size = ctx.video.sizeBytes;
        if (
          status === 'FINISHED' ||
          phase?.status === 'complete' ||
          bytes === size ||
          ['in_progress', 'complete', 'processing'].includes(video?.processing_phase?.status ?? '')
        ) {
          return { type: 'resume', status: 'processing', progress: { bytesUploaded: size, ...cleared } };
        }
        if (bytes !== undefined && bytes < size)
          return { type: 'resume', status: 'uploading', progress: { bytesUploaded: bytes, ...cleared } };
        return { type: 'not_started' };
      } catch (error) {
        throw classifyError(error);
      }
    },
  };
}
