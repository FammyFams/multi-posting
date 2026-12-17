import React from 'react';
import { View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Image } from 'expo-image';
import type { VideoCandidate } from '@/services/appServices.types';
import { AppIcon } from '@/ui/components/AppIcon';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { ThemedText } from '@/ui/components/ThemedText';
import { colors, radius, shadows, spacing } from '@/ui/theme';
import { formatDuration } from '@/ui/utils/format';

const HERO_WIDTH = 112;
const HERO_HEIGHT = Math.round((HERO_WIDTH * 16) / 9);

function LiveVideoThumbnail({ uri, durationMs }: { uri: string; durationMs: number }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.muted = true;
    instance.loop = false;
    instance.pause();
  });

  return (
    <View
      style={{
        width: HERO_WIDTH,
        height: HERO_HEIGHT,
        borderRadius: radius.xl,
        borderCurve: 'continuous',
        overflow: 'hidden',
        backgroundColor: colors.tertiarySystemFill,
        boxShadow: shadows.raised,
      }}
    >
      <VideoView
        player={player}
        nativeControls={false}
        contentFit="cover"
        style={{ width: HERO_WIDTH, height: HERO_HEIGHT }}
      />
      <View
        style={{
          position: 'absolute',
          left: spacing.sm,
          bottom: spacing.sm,
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xxs,
          borderRadius: radius.full,
          backgroundColor: 'rgba(0, 0, 0, 0.55)',
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.xs,
        }}
      >
        <AppIcon sf="play.fill" md="play_arrow" size={9} color={colors.onTint} />
        <ThemedText variant="caption1" color={colors.onTint} tabularNums style={{ fontWeight: '600' }}>
          {formatDuration(durationMs)}
        </ThemedText>
      </View>
    </View>
  );
}

export function StaticVideoThumbnail({
  uri,
  width = 56,
  height = 72,
}: {
  uri: string | null;
  width?: number;
  height?: number;
}) {
  if (!uri) {
    return (
      <View
        style={{
          width,
          height,
          borderRadius: radius.sm,
          borderCurve: 'continuous',
          backgroundColor: colors.tertiarySystemFill,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <AppIcon sf="video" md="videocam" size={20} color={colors.tertiaryLabel} />
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      contentFit="cover"
      accessibilityLabel="Video thumbnail"
      style={{
        width,
        height,
        borderRadius: radius.sm,
        borderCurve: 'continuous',
        backgroundColor: colors.tertiarySystemFill,
      }}
    />
  );
}

export interface VideoPreviewCardProps {
  video: VideoCandidate | null;
  loading: boolean;
  onChooseVideo: () => void;
  accessLimited?: boolean;
  onManageLimitedAccess?: () => void;
  accessDenied?: boolean;
  onRequestAccess?: () => void;
}

export function VideoPreviewCard({
  video,
  loading,
  onChooseVideo,
  accessLimited = false,
  onManageLimitedAccess,
  accessDenied = false,
  onRequestAccess,
}: VideoPreviewCardProps) {
  const extraActions = (
    <>
      {accessDenied && onRequestAccess ? (
        <PrimaryButton title="Allow Photos" onPress={onRequestAccess} variant="plain" size="sm" />
      ) : null}
      {accessLimited && onManageLimitedAccess ? (
        <PrimaryButton title="Select More Photos" onPress={onManageLimitedAccess} variant="plain" size="sm" />
      ) : null}
    </>
  );

  if (!video) {
    return (
      <View style={{ padding: spacing.xl, alignItems: 'center', gap: spacing.md }}>
        <AppIcon sf="film.stack" md="movie" size={32} color={colors.accent} />
        <PrimaryButton
          title={loading ? 'Loading…' : 'Choose Video'}
          onPress={onChooseVideo}
          style={{ alignSelf: 'stretch' }}
          testID="choose-video-button"
        />
        {extraActions}
      </View>
    );
  }

  return (
    <View style={{ padding: spacing.base, flexDirection: 'row', alignItems: 'center', gap: spacing.base }}>
      <LiveVideoThumbnail uri={video.previewUri} durationMs={video.durationMs} />
      <View style={{ flex: 1, gap: spacing.xs, alignItems: 'flex-start' }}>
        <PrimaryButton
          title="Change"
          onPress={onChooseVideo}
          variant="secondary"
          size="sm"
          testID="choose-video-button"
        />
        {extraActions}
      </View>
    </View>
  );
}
