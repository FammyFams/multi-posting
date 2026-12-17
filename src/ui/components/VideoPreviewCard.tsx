import React from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import type { VideoCandidate } from '@/services/appServices.types';
import { AppIcon } from '@/ui/components/AppIcon';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { ThemedText } from '@/ui/components/ThemedText';
import { colors, radius, spacing } from '@/ui/theme';
import { formatDuration } from '@/ui/utils/format';

const HERO_WIDTH = 96;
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
        borderRadius: radius.lg,
        borderCurve: 'continuous',
        overflow: 'hidden',
        backgroundColor: colors.tertiarySystemFill,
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

export interface VideoPreviewCardProps {
  video: VideoCandidate | null;
  loading: boolean;
  onChooseVideo: () => void;
  accessLimited?: boolean;
  onManageLimitedAccess?: () => void;
  accessDenied?: boolean;
  onRequestAccess?: () => void;
  /** Shown beside the video, like Instagram's post screen (the caption box). */
  children?: React.ReactNode;
}

/** The video on the left (tap it to pick another), whatever the caller passes on the right. */
export function VideoPreviewCard({
  video,
  loading,
  onChooseVideo,
  accessLimited = false,
  onManageLimitedAccess,
  accessDenied = false,
  onRequestAccess,
  children,
}: VideoPreviewCardProps) {
  const showAccessActions = (accessDenied && onRequestAccess) || (accessLimited && onManageLimitedAccess);

  return (
    <View style={{ padding: spacing.md, gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <Pressable
          onPress={onChooseVideo}
          testID="choose-video-button"
          accessibilityRole="button"
          accessibilityLabel={video ? 'Change video' : 'Choose video'}
          style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
        >
          {video ? (
            <LiveVideoThumbnail uri={video.previewUri} durationMs={video.durationMs} />
          ) : (
            <View
              style={{
                width: HERO_WIDTH,
                height: HERO_HEIGHT,
                borderRadius: radius.lg,
                borderCurve: 'continuous',
                backgroundColor: colors.tertiarySystemFill,
                alignItems: 'center',
                justifyContent: 'center',
                gap: spacing.xs,
              }}
            >
              {loading ? (
                <ActivityIndicator color={colors.accent as string} />
              ) : (
                <>
                  <AppIcon sf="plus" md="add" size={22} color={colors.accent} weight="semibold" />
                  <ThemedText variant="footnote" color={colors.accent} style={{ fontWeight: '600' }}>
                    Video
                  </ThemedText>
                </>
              )}
            </View>
          )}
        </Pressable>
        <View style={{ flex: 1 }}>{children}</View>
      </View>
      {showAccessActions ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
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
      ) : null}
    </View>
  );
}
