import React from 'react';
import { View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Image } from 'expo-image';
import type { VideoCandidate } from '@/services/appServices.types';
import { AppIcon } from '@/ui/components/AppIcon';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { ICloudBadge } from '@/ui/components/StatusChip';
import { ThemedText } from '@/ui/components/ThemedText';
import { colors, radius, spacing } from '@/ui/theme';
import { formatBytes, formatDuration, formatResolution } from '@/ui/utils/format';

function LiveVideoThumbnail({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.muted = true;
    instance.loop = false;
    instance.pause();
  });

  return (
    <VideoView
      player={player}
      nativeControls={false}
      contentFit="cover"
      style={{
        width: 84,
        height: 112,
        borderRadius: radius.md,
        borderCurve: 'continuous',
        backgroundColor: colors.tertiarySystemFill,
      }}
    />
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
  return (
    <View style={{ padding: spacing.base, gap: spacing.md }}>
      {video ? (
        <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
          <LiveVideoThumbnail uri={video.previewUri} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
              <ThemedText variant="headline">Selected video</ThemedText>
              {video.isInCloud ? <ICloudBadge testID="video-icloud-badge" /> : null}
            </View>
            <ThemedText variant="subhead" tabularNums>
              Duration: {formatDuration(video.durationMs)}
            </ThemedText>
            <ThemedText variant="subhead" tabularNums>
              Resolution: {formatResolution(video.width, video.height)}
            </ThemedText>
            <ThemedText variant="footnote" tabularNums>
              Size: {formatBytes(video.sizeBytes)}
            </ThemedText>
            {video.isInCloud ? (
              <ThemedText variant="caption1" color={colors.secondaryLabel}>
                Stored in iCloud. It will download before upload starts.
              </ThemedText>
            ) : null}
          </View>
        </View>
      ) : (
        <View style={{ alignItems: 'center', paddingVertical: spacing.base, gap: spacing.sm }}>
          <AppIcon sf="film" md="movie" size={28} color={colors.tertiaryLabel} />
          <ThemedText variant="headline">
            {loading ? 'Loading latest video...' : 'No video selected'}
          </ThemedText>
          <ThemedText variant="footnote" style={{ textAlign: 'center' }}>
            {accessDenied
              ? 'Photo library access is off. You can still pick a video using the system picker.'
              : 'Pick a video from your library to prepare it for publishing.'}
          </ThemedText>
        </View>
      )}

      <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
        <PrimaryButton
          title={video ? 'Choose another video' : 'Choose video'}
          onPress={onChooseVideo}
          variant="secondary"
          size="sm"
          style={{ flex: 1 }}
          testID="choose-video-button"
        />
        {accessDenied && onRequestAccess ? (
          <PrimaryButton title="Allow Photos" onPress={onRequestAccess} variant="plain" size="sm" />
        ) : null}
        {accessLimited && onManageLimitedAccess ? (
          <PrimaryButton
            title="Select More Photos"
            onPress={onManageLimitedAccess}
            variant="plain"
            size="sm"
          />
        ) : null}
      </View>
    </View>
  );
}
