import type {
  DestinationMetadata,
  GroupDefaults,
  InstagramMetadata,
  Platform,
  YouTubeMetadata,
} from './types';
import type { ValidationIssue } from './adapter';
function tags(text: string) {
  return text.match(/#[\p{L}\p{M}\p{N}_]+/gu) ?? [];
}
export function normalizeHashtags(values: readonly string[], caption = '') {
  const seen = new Set(tags(caption).map((tag) => tag.slice(1).toLowerCase()));
  return values
    .map((v) => v.trim().replace(/^#+/, '').trim())
    .filter((tag) => {
      const key = tag.toLowerCase();
      if (!tag || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
export function renderTemplate(
  template: string,
  caption: string,
  hashtags: readonly string[],
  date = new Date().toISOString().slice(0, 10),
) {
  const fields: Record<string, string> = {
    caption,
    caption_first_line: caption.split(/[\r\n]/)[0] ?? '',
    hashtags: normalizeHashtags(hashtags, caption)
      .map((t) => '#' + t)
      .join(' '),
    date,
  };
  return template
    .replace(/\{(caption|caption_first_line|hashtags|date)\}/g, (_, key: string) => fields[key] ?? '')
    .trim();
}
export function youtubeTitle(text: string) {
  return (
    Array.from(text.replace(/[<>]/g, '').trim().replace(/\s+/g, ' ')).slice(0, 100).join('').trim() ||
    'Untitled'
  );
}
export function youtubeDescription(text: string) {
  let bytes = 0,
    result = '';
  for (const char of text.replace(/[<>]/g, '')) {
    const n = char.codePointAt(0) ?? 0;
    bytes += n < 128 ? 1 : n < 2048 ? 2 : n < 65536 ? 3 : 4;
    if (bytes > 5000) break;
    result += char;
  }
  return result;
}
export function validateInstagramCaption(text: string) {
  const issues: ValidationIssue[] = [];
  if (Array.from(text).length > 2200)
    issues.push({ severity: 'error', code: 'caption_length', message: 'Use at most 2200 characters' });
  if (tags(text).length > 30)
    issues.push({ severity: 'error', code: 'hashtag_count', message: 'Use at most 30 hashtags' });
  return issues;
}
type Overrides = Partial<Omit<YouTubeMetadata, 'platform'> & Omit<InstagramMetadata, 'platform'>> & {
  date?: string;
};
export function buildMetadata(
  platform: Platform,
  defaults: GroupDefaults,
  caption: string,
  o: Overrides = {},
): DestinationMetadata {
  const render = (t: string) => renderTemplate(t, caption, defaults.hashtags, o.date);
  const y = defaults.youtube,
    i = defaults.instagram;
  if (platform === 'instagram')
    return {
      platform,
      caption: o.caption ?? render(i.captionTemplate),
      shareToFeed: o.shareToFeed ?? i.shareToFeed,
    };
  return {
    platform,
    title: youtubeTitle(o.title ?? render(y.titleTemplate)),
    description: youtubeDescription(o.description ?? render(y.descriptionTemplate)),
    privacy: o.privacy ?? y.privacy,
    madeForKids: o.madeForKids ?? y.madeForKids,
    categoryId: o.categoryId ?? y.categoryId,
    tags: [...(o.tags ?? y.tags)],
  };
}
