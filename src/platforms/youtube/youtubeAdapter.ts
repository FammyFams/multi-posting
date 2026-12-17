import type { PublishAdapter, ValidationIssue } from '../../core/adapter';
import type { LocalVideo } from '../../core/types';
import { HttpError, requireSuccess, type HttpClient, type FileUploader } from '../http';
import * as schemas from '../schemas';
import { assertLive, badResponse, commonError, failure, invalidState, safeDetail } from '../shared';

function validateVideo(v: LocalVideo) {
  const issues: ValidationIssue[] = [];
  if (!/^video\/.+$/i.test(v.mimeType) && v.mimeType !== 'application/octet-stream')
    issues.push({ severity: 'error', code: 'yt_mime', message: 'Select a video file.' });
  if (!(v.sizeBytes > 0 && v.sizeBytes <= 256_000_000_000))
    issues.push({ severity: 'error', code: 'yt_size', message: 'Select a nonempty video up to 256 GB.' });
  if (!(v.durationMs > 0 && Number.isFinite(v.durationMs)))
    issues.push({ severity: 'error', code: 'yt_duration', message: 'Video duration must be positive.' });
  if (v.durationMs > 900000)
    issues.push({
      severity: 'warning',
      code: 'yt_long',
      message: 'Videos longer than 15 minutes require a verified channel.',
    });
  if (v.durationMs > 180000 || v.width > v.height)
    issues.push({
      severity: 'warning',
      code: 'not_short',
      message: 'Shorts must be square or vertical and at most three minutes long.',
    });
  return issues;
}
function classifyError(error: unknown) {
  if (error instanceof HttpError) {
    const { status, bodyText, headers } = error.response;
    if (status === 403) {
      const reasons = schemas.youtubeError
        .safeParse(schemas.json(bodyText))
        .data?.error.errors.map((e) => e.reason);
      if (reasons?.includes('uploadLimitExceeded'))
        return failure('quota_exceeded', 'yt_upload_limit', 'The channel upload limit has been reached.');
      if (reasons?.includes('quotaExceeded'))
        return failure('quota_exceeded', 'yt_quota', 'YouTube API quota exhausted.');
    }
    if (status === 429) {
      const seconds = Number(headers['retry-after']);
      return failure(
        'rate_limited',
        'http_429',
        'YouTube is limiting requests.',
        Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : undefined,
      );
    }
  }
  return commonError(error);
}
function uploaded(remoteMediaId: string) {
  return {
    remoteMediaId,
    permalink: 'https://www.youtube.com/watch?v=' + remoteMediaId,
    pendingSideEffect: undefined,
  };
}
const uncertain = { type: 'unknown', reason: 'Could not identify a unique YouTube upload.' } as const;
export function createYouTubeAdapter({
  http,
  uploader,
  apiBase = 'https://youtube.googleapis.com',
  uploadBase = 'https://youtube.googleapis.com',
}: {
  http: HttpClient;
  uploader: FileUploader;
  apiBase?: string;
  uploadBase?: string;
}): PublishAdapter {
  const get = (path: string, token: string) =>
    http.request({
      method: 'GET',
      url: apiBase + '/youtube/v3/' + path,
      headers: { Authorization: 'Bearer ' + token },
    });
  async function mine(token: string) {
    return schemas.parse(
      await get('channels?part=id,snippet,contentDetails&mine=true', token),
      schemas.channels,
    ).items;
  }
  function sessionUrl(value: unknown) {
    const url = schemas.location.parse(value);
    const parsed = new URL(url);
    if (
      parsed.origin !== new URL(uploadBase).origin &&
      !['https://youtube.googleapis.com', 'https://www.googleapis.com'].includes(parsed.origin)
    )
      throw badResponse;
    if (parsed.username || parsed.password) throw badResponse;
    return url;
  }
  return {
    platform: 'youtube',
    mode: 'live',
    validateVideo,
    classifyError,
    async verifyIdentity(token) {
      let items;
      try {
        items = await mine(token);
      } catch (error) {
        throw classifyError(error);
      }
      const [channel] = items;
      if (!channel || items.length !== 1)
        throw failure(
          'identity_mismatch',
          'yt_channel_count',
          channel
            ? 'Multiple YouTube channels returned. Connect exactly one channel.'
            : 'No YouTube channel found. Connect an account with a channel.',
        );
      if (!channel.snippet) throw badResponse;
      const { title, customUrl, thumbnails } = channel.snippet;
      return {
        remoteId: channel.id,
        displayName: title,
        handle: customUrl ?? null,
        avatarUrl: thumbnails?.default?.url ?? null,
      };
    },
    async step(d, ctx) {
      try {
        assertLive(d, 'youtube');
        const { status, progress, metadata } = d;
        if (metadata.platform !== 'youtube' || progress.pendingSideEffect) throw invalidState;
        const token = await ctx.getAccessToken();
        const Authorization = 'Bearer ' + token;
        const { sizeBytes, mimeType, localUri } = ctx.video;
        if ((status === 'queued' || status === 'uploading') && !progress.uploadSessionUrl) {
          const { title, description, tags, categoryId, privacy, madeForKids } = metadata;
          await ctx.saveProgress({ pendingSideEffect: 'yt_init_session' });
          const response = requireSuccess(
            await http.request({
              method: 'POST',
              url: uploadBase + '/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
              headers: {
                Authorization,
                'Content-Type': 'application/json; charset=UTF-8',
                'X-Upload-Content-Length': String(sizeBytes),
                'X-Upload-Content-Type': mimeType,
              },
              body: JSON.stringify({
                snippet: { title, description, tags, categoryId },
                status: { privacyStatus: privacy, selfDeclaredMadeForKids: madeForKids },
              }),
            }),
          );
          if (response.status !== 200) throw badResponse;
          return {
            type: 'advance',
            status: 'uploading',
            progress: {
              uploadSessionUrl: sessionUrl(response.headers.location),
              pendingSideEffect: undefined,
            },
          };
        }
        if (status === 'uploading' && progress.uploadSessionUrl) {
          const url = sessionUrl(progress.uploadSessionUrl);
          await ctx.saveProgress({ pendingSideEffect: 'yt_upload' });
          const response = await uploader.upload({
            method: 'PUT',
            url,
            fileUri: localUri,
            headers: { Authorization, 'Content-Type': mimeType },
            onProgress: ctx.onProgress,
          });
          if (response.status === 308)
            return {
              type: 'error',
              error: failure(
                'unknown_outcome',
                'yt_partial',
                'YouTube received a partial upload. Check the session before retrying.',
              ),
            };
          requireSuccess(response);
          if (![200, 201].includes(response.status)) throw badResponse;
          return {
            type: 'advance',
            status: 'processing',
            progress: uploaded(schemas.parse(response, schemas.resource).id),
          };
        }
        if (status === 'processing' && progress.remoteMediaId) {
          const [item] = schemas.parse(
            await get(
              'videos?part=status,processingDetails&id=' + encodeURIComponent(progress.remoteMediaId),
              token,
            ),
            schemas.videos,
          ).items;
          if (!item) throw badResponse;
          const state = item.status,
            details = item.processingDetails;
          const upload = state?.uploadStatus,
            processing = details?.processingStatus;
          if (
            ['failed', 'rejected', 'deleted', 'terminated'].includes(upload ?? '') ||
            processing === 'failed' ||
            processing === 'terminated'
          ) {
            const reason = state?.rejectionReason ?? state?.failureReason ?? details?.processingFailureReason;
            return {
              type: 'error',
              error: failure(
                'remote_processing',
                state?.rejectionReason === 'duplicate' ? 'yt_duplicate' : 'yt_processing',
                'YouTube could not process the video. ' +
                  (safeDetail(reason, token) || 'Check YouTube Studio.'),
              ),
            };
          }
          if (upload === 'processed' || processing === 'succeeded') {
            // YouTube can override the requested privacy (e.g. unaudited API projects, policy holds).
            // The upload still succeeded, so publish but tell the user what YouTube actually applied.
            const applied = state?.privacyStatus;
            if (applied && applied !== metadata.privacy)
              return {
                type: 'advance',
                status: 'published',
                progress: {
                  remoteNotice: `YouTube set this video to ${applied} instead of ${metadata.privacy}. Change it in YouTube Studio.`,
                },
              };
            return { type: 'advance', status: 'published' };
          }
          // Back off with time spent waiting (each poll costs quota); attemptCount does not grow while waiting.
          return {
            type: 'wait',
            delayMs: Math.min(120_000, Math.max(15_000, Math.round((ctx.now() - d.createdAt) / 8))),
          };
        }
        throw invalidState;
      } catch (error) {
        return { type: 'error', error: classifyError(error) };
      }
    },
    async reconcile(d, ctx) {
      try {
        assertLive(d, 'youtube');
        const { progress, metadata } = d;
        if (progress.pendingSideEffect === 'yt_init_session') return { type: 'not_started' };
        if (
          progress.pendingSideEffect !== 'yt_upload' ||
          !progress.uploadSessionUrl ||
          metadata.platform !== 'youtube'
        )
          return uncertain;
        const token = await ctx.getAccessToken();
        const response = await http.request({
          method: 'PUT',
          url: sessionUrl(progress.uploadSessionUrl),
          headers: {
            Authorization: 'Bearer ' + token,
            'Content-Length': '0',
            'Content-Range': 'bytes */' + ctx.video.sizeBytes,
          },
        });
        if (response.status === 200 || response.status === 201)
          return {
            type: 'resume',
            status: 'processing',
            progress: uploaded(schemas.parse(response, schemas.resource).id),
          };
        if (response.status === 308) {
          const range = response.headers.range;
          if (range) {
            const match = /^bytes=0-(\d+)$/i.exec(range);
            const bytesUploaded = Number(match?.[1]) + 1;
            if (!Number.isSafeInteger(bytesUploaded) || bytesUploaded > ctx.video.sizeBytes) return uncertain;
            await ctx.saveProgress({ bytesUploaded });
          }
          return { type: 'not_started' };
        }
        if (response.status !== 404 && response.status !== 410) {
          requireSuccess(response);
          return uncertain;
        }
        const channels = await mine(token);
        const channel = channels[0];
        if (channels.length !== 1 || channel?.id !== d.snapshot.remoteId) return uncertain;
        const playlist = channel.contentDetails?.relatedPlaylists.uploads;
        if (!playlist) return uncertain;
        const result = await get(
          'playlistItems?part=snippet,contentDetails&maxResults=25&playlistId=' +
            encodeURIComponent(playlist),
          token,
        );
        const matches = schemas
          .parse(result, schemas.playlist)
          .items.filter(
            ({ snippet }) =>
              snippet.title === metadata.title && Date.parse(snippet.publishedAt) >= d.createdAt - 300000,
          );
        const [match] = matches;
        if (matches.length !== 1 || !match) return uncertain;
        return { type: 'resume', status: 'processing', progress: uploaded(match.contentDetails.videoId) };
      } catch (error) {
        throw classifyError(error);
      }
    },
  };
}
