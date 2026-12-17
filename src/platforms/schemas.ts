import { z } from 'zod';
import { requireSuccess, type HttpResponse } from './http';

export function json(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
export function parse<T>(response: HttpResponse, schema: z.ZodType<T>): T {
  return schema.parse(json(requireSuccess(response).bodyText));
}
const id = z.string().regex(/^[a-zA-Z0-9_-]+$/);
const date = z.string().refine((value) => Number.isFinite(Date.parse(value)));
export const resource = z.object({ id });
export const location = z.url();
export const channelInfo = z.object({
  title: z.string(),
  customUrl: z.string().nullish(),
  thumbnails: z.object({ default: z.object({ url: z.string() }).optional() }).optional(),
});
export const channels = z.object({
  items: z.array(
    resource.extend({
      snippet: channelInfo.optional(),
      contentDetails: z.object({ relatedPlaylists: z.object({ uploads: id }) }).optional(),
    }),
  ),
});
export const playlist = z.object({
  items: z.array(
    z.object({
      snippet: z.object({ title: z.string(), publishedAt: date }),
      contentDetails: z.object({ videoId: id }),
    }),
  ),
});
export const videos = z.object({
  items: z
    .array(
      z
        .object({
          status: z
            .object({
              uploadStatus: z.enum(['uploaded', 'processed', 'failed', 'rejected', 'deleted', 'terminated']),
              privacyStatus: z.enum(['private', 'unlisted', 'public']).optional(),
              failureReason: z.string().optional(),
              rejectionReason: z.string().optional(),
            })
            .optional(),
          processingDetails: z
            .object({
              processingStatus: z.enum(['processing', 'succeeded', 'failed', 'terminated']),
              processingFailureReason: z.string().optional(),
            })
            .optional(),
        })
        .refine((item) => item.status || item.processingDetails),
    )
    .length(1),
});
export const youtubeError = z.object({
  error: z.object({ errors: z.array(z.object({ reason: z.string() })) }),
});

export const credential = z.object({
  token: z
    .string()
    .min(1)
    .regex(/^[^\r\n]+$/),
  igUserId: id,
});
export const instagramUser = resource.extend({
  username: z.string().min(1),
  name: z.string().nullish(),
  profile_picture_url: z.string().nullish(),
});
export const pages = z.object({
  data: z.array(resource.extend({ instagram_business_account: instagramUser.nullish() })),
  paging: z
    .object({ next: z.string().optional(), cursors: z.object({ after: z.string().optional() }).optional() })
    .optional(),
});
export const createdContainer = resource.extend({ uri: z.string().optional() });
export const uploaded = z.object({ success: z.literal(true) });
const count = z.number().int().nonnegative();
const phase = z.object({
  status: z.string().optional(),
  bytes_transferred: z.union([count, z.string().regex(/^\d+$/).transform(Number).pipe(count)]).optional(),
});
export const container = z.object({
  id: id.optional(),
  status_code: z.enum(['IN_PROGRESS', 'FINISHED', 'ERROR', 'EXPIRED', 'PUBLISHED']),
  status: z.string().optional(),
  video_status: z.object({ uploading_phase: phase.optional(), processing_phase: phase.optional() }).nullish(),
});
export const quota = z.object({
  data: z.array(z.object({ quota_usage: count, config: z.object({ quota_total: count }) })).length(1),
});
export const media = resource.extend({ permalink: z.url().optional() });
export const recentMedia = z.object({
  data: z.array(media.extend({ timestamp: date.optional(), caption: z.string().nullish() })),
});
export const graphError = z.object({
  error: z.object({
    code: z.number().int(),
    error_subcode: z.number().int().optional(),
    message: z.string().optional(),
    type: z.string().optional(),
  }),
});
