import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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

/** Full-screen player with sound and controls. Mounted only while open, so it has its own player. */
function PreviewPlayer({ uri, onClose }: { uri: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = true;
    instance.play();
  });
  return (
    <View style={{ flex: 1, backgroundColor: '#000000' }}>
      <VideoView player={player} nativeControls contentFit="contain" style={{ flex: 1 }} />
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close preview"
        testID="close-preview-button"
        style={({ pressed }) => ({
          position: 'absolute',
          top: insets.top + spacing.sm,
          left: spacing.base,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          borderRadius: radius.full,
          backgroundColor: 'rgba(0, 0, 0, 0.55)',
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <ThemedText variant="headline" color={colors.onTint}>
          Done
        </ThemedText>
      </Pressable>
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

/** The video on the left (tap to preview, "Change" to pick another); the caller's content on the right. */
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
  const [previewOpen, setPreviewOpen] = useState(false);

  return (
    <View style={{ padding: spacing.md, gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        {video ? (
          <View style={{ gap: spacing.xs, alignItems: 'center' }}>
            <Pressable
              onPress={() => setPreviewOpen(true)}
              testID="preview-video-button"
              accessibilityRole="button"
              accessibilityLabel="Preview video"
              style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
            >
              <LiveVideoThumbnail uri={video.previewUri} durationMs={video.durationMs} />
            </Pressable>
            <Pressable
              onPress={onChooseVideo}
              testID="choose-video-button"
              accessibilityRole="button"
              accessibilityLabel="Change video"
              hitSlop={8}
              style={({ pressed }) => ({ paddingVertical: spacing.xs, opacity: pressed ? 0.6 : 1 })}
            >
              <ThemedText variant="footnote" color={colors.accent} style={{ fontWeight: '600' }}>
                Change
              </ThemedText>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={onChooseVideo}
            testID="choose-video-button"
            accessibilityRole="button"
            accessibilityLabel="Choose video"
            style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
          >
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
          </Pressable>
        )}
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
      <Modal
        visible={previewOpen && !!video}
        animationType="fade"
        presentationStyle="fullScreen"
        supportedOrientations={['portrait', 'landscape']}
        onRequestClose={() => setPreviewOpen(false)}
      >
        {previewOpen && video ? (
          <PreviewPlayer uri={video.previewUri} onClose={() => setPreviewOpen(false)} />
        ) : null}
      </Modal>
    </View>
  );
}
