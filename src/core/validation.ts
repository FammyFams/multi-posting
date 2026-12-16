import type { ValidationIssue } from './adapter';
import type { LocalVideo } from './types';
export interface VideoLimits {
  minDurationMs?: number;
  maxDurationMs?: number;
  maxBytes?: number;
  allowedMimeTypes?: readonly string[];
  aspectRatioWarnRange?: readonly [number, number];
}
export function validateVideoCommon(v: LocalVideo, limits: VideoLimits = {}): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  function report(code: string, message: string, severity: ValidationIssue['severity'] = 'error') {
    issues.push({ code, message, severity });
  }
  if (!/^video\/[^\s/]+$/i.test(v.mimeType) || limits.allowedMimeTypes?.includes(v.mimeType) === false)
    report('mime', 'Unsupported video format');
  if (!Number.isFinite(v.sizeBytes) || v.sizeBytes <= 0 || v.sizeBytes > (limits.maxBytes ?? Infinity))
    report('size', 'Invalid video size');
  if (
    !Number.isFinite(v.durationMs) ||
    v.durationMs <= 0 ||
    v.durationMs < (limits.minDurationMs ?? 0) ||
    v.durationMs > (limits.maxDurationMs ?? Infinity)
  )
    report('duration', 'Invalid video duration');
  const range = limits.aspectRatioWarnRange;
  const ratio = v.width / v.height;
  if (range && !(ratio >= range[0] && ratio <= range[1]))
    report('aspect_ratio', 'Video may be cropped', 'warning');
  return issues;
}
