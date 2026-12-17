import React from 'react';
import { View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Image } from 'expo-image';
import type { AndroidSymbol, SFSymbol } from 'expo-symbols';
import type { VideoCandidate } from '@/services/appServices.types';
import { AppIcon } from '@/ui/components/AppIcon';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { ICloudBadge } from '@/ui/components/StatusChip';
import { ThemedText } from '@/ui/components/ThemedText';
import { colors, radius, shadows, spacing } from '@/ui/theme';
import { formatBytes, formatDuration, formatResolution, formatTimestamp } from '@/ui/utils/format';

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

function MetaPill({ icon, md, label }: { icon: SFSymbol; md: AndroidSymbol; label: string }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.xs,
        borderRadius: radius.full,
        backgroundColor: colors.tertiarySystemFill,
      }}
    >
      <AppIcon sf={icon} md={md} size={12} color={colors.secondaryLabel} />
      <ThemedText variant="caption1" color={colors.secondaryLabel} tabularNums>
        {label}
      </ThemedText>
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
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: radius.full,
            backgroundColor: colors.tertiarySystemFill,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppIcon sf="film.stack" md="movie" size={28} color={colors.accent} />
        </View>
        <View style={{ alignItems: 'center', gap: spacing.xs }}>
          <ThemedText variant="title3">{loading ? 'Finding your latest video…' : 'Pick a video'}</ThemedText>
          <ThemedText variant="subhead" style={{ textAlign: 'center' }}>
            {accessDenied
              ? 'Photo access is off. You can still choose a video with the system picker.'
              : 'Your newest saved video shows up here automatically.'}
          </ThemedText>
        </View>
        <PrimaryButton
          title="Choose Video"
          onPress={onChooseVideo}
          style={{ alignSelf: 'stretch' }}
          testID="choose-video-button"
        />
        {extraActions}
      </View>
    );
  }

  return (
    <View style={{ padding: spacing.base, flexDirection: 'row', gap: spacing.base }}>
      <LiveVideoThumbnail uri={video.previewUri} durationMs={video.durationMs} />
      <View style={{ flex: 1, gap: spacing.sm, justifyContent: 'space-between' }}>
        <View style={{ gap: spacing.sm }}>
          <View style={{ gap: spacing.xxs }}>
            <ThemedText variant="title3">{video.assetId ? 'Latest video' : 'Selected video'}</ThemedText>
            {video.createdAt ? (
              <ThemedText variant="subhead">{formatTimestamp(video.createdAt)}</ThemedText>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            <MetaPill
              icon="aspectratio"
              md="aspect_ratio"
              label={formatResolution(video.width, video.height)}
            />
            {video.sizeBytes !== null ? (
              <MetaPill icon="internaldrive" md="sd_storage" label={formatBytes(video.sizeBytes)} />
            ) : null}
            {video.isInCloud ? <ICloudBadge testID="video-icloud-badge" /> : null}
          </View>
          {video.isInCloud ? (
            <ThemedText variant="caption1">Downloads from iCloud before the upload starts.</ThemedText>
          ) : null}
        </View>
        <View style={{ gap: spacing.xs, alignItems: 'flex-start' }}>
          <PrimaryButton
            title="Change Video"
            onPress={onChooseVideo}
            variant="secondary"
            size="sm"
            testID="choose-video-button"
          />
          {extraActions}
        </View>
      </View>
    </View>
  );
}
