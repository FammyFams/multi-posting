import React from 'react';
import { View, type ColorValue, type StyleProp, type ViewStyle } from 'react-native';
import type { AuthStatus, DestinationStatus } from '@/core/types';
import { ThemedText } from '@/ui/components/ThemedText';
import { colors, palette, radius, softFill, spacing } from '@/ui/theme';

interface TagTone {
  backgroundColor: ColorValue;
  textColor: ColorValue;
}

export interface TagBadgeProps {
  label: string;
  tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'destructive' | 'demo';
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const TONES: Record<NonNullable<TagBadgeProps['tone']>, TagTone> = {
  neutral: { backgroundColor: softFill.neutral, textColor: colors.secondaryLabel },
  accent: { backgroundColor: softFill.accent, textColor: colors.accent },
  success: { backgroundColor: softFill.success, textColor: colors.success },
  warning: { backgroundColor: softFill.warning, textColor: colors.warning },
  destructive: { backgroundColor: softFill.destructive, textColor: colors.destructive },
  demo: { backgroundColor: softFill.warning, textColor: palette.orange },
};

export function TagBadge({ label, tone: toneName = 'neutral', testID, style }: TagBadgeProps) {
  const tone = TONES[toneName];
  return (
    <View
      testID={testID}
      style={[
        {
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xxs,
          borderRadius: radius.full,
          backgroundColor: tone.backgroundColor,
          alignSelf: 'center', // badges always sit inside rows; keep them level with the text
        },
        style,
      ]}
    >
      <ThemedText variant="caption1" color={tone.textColor} tabularNums style={{ fontWeight: '600' }}>
        {label}
      </ThemedText>
    </View>
  );
}

export function DemoBadge({ testID }: { testID?: string }) {
  return <TagBadge label="Demo" tone="demo" testID={testID} />;
}

export function ICloudBadge({ testID }: { testID?: string }) {
  return <TagBadge label="iCloud" tone="accent" testID={testID} />;
}

export function getAuthStatusMeta(status: AuthStatus): {
  label: string;
  tone: NonNullable<TagBadgeProps['tone']>;
} {
  switch (status) {
    case 'ok':
      return { label: 'Connected', tone: 'success' };
    case 'needs_reauth':
      return { label: 'Sign in again', tone: 'warning' };
    case 'revoked':
      return { label: 'Revoked', tone: 'destructive' };
    case 'unsupported':
      return { label: 'Unsupported', tone: 'neutral' };
  }
}

export function AuthStatusChip({ status }: { status: AuthStatus }) {
  const meta = getAuthStatusMeta(status);
  return <TagBadge label={meta.label} tone={meta.tone} />;
}

export function getDestinationStatusMeta(
  status: DestinationStatus,
  liveProgress?: number,
): { label: string; tone: NonNullable<TagBadgeProps['tone']> } {
  switch (status) {
    case 'draft':
      return { label: 'Draft', tone: 'neutral' };
    case 'queued':
      return { label: 'Queued', tone: 'neutral' };
    case 'uploading': {
      const pct =
        typeof liveProgress === 'number' && Number.isFinite(liveProgress)
          ? Math.max(0, Math.min(100, Math.round(liveProgress * 100)))
          : null;
      return {
        label: pct !== null ? `Uploading ${pct}%` : 'Uploading',
        tone: 'accent',
      };
    }
    case 'processing':
      return { label: 'Uploaded · Processing', tone: 'accent' };
    case 'publishing':
      return { label: 'Publishing', tone: 'accent' };
    case 'published':
      return { label: 'Published', tone: 'success' };
    case 'failed':
      return { label: 'Failed', tone: 'destructive' };
    case 'needs_authorization':
      return { label: 'Needs authorization', tone: 'warning' };
    case 'needs_verification':
      return { label: 'Needs verification', tone: 'warning' };
    case 'cancelled':
      return { label: 'Cancelled', tone: 'neutral' };
  }
}

export function DestinationStatusChip({
  status,
  liveProgress,
}: {
  status: DestinationStatus;
  liveProgress?: number;
}) {
  const meta = getDestinationStatusMeta(status, liveProgress);
  return <TagBadge label={meta.label} tone={meta.tone} />;
}
