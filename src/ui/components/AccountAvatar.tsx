import React from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import type { Platform } from '@/core/types';
import { AppIcon } from '@/ui/components/AppIcon';
import { ThemedText } from '@/ui/components/ThemedText';
import { INSTAGRAM_GRADIENT, colors, groupColor, radius } from '@/ui/theme';

export interface AccountAvatarProps {
  avatarUrl: string | null;
  displayName: string;
  size?: number;
  /** Shows a small brand badge in the corner so mixed account lists stay scannable. */
  platform?: Platform;
}

function initialsFromName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ''}${words[1]![0] ?? ''}`.toUpperCase();
}

function PlatformBadge({ platform, avatarSize }: { platform: Platform; avatarSize: number }) {
  const isYouTube = platform === 'youtube';
  const size = Math.max(14, Math.round(avatarSize * 0.42));
  return (
    <View
      style={{
        position: 'absolute',
        right: -2,
        bottom: -2,
        width: size,
        height: size,
        borderRadius: radius.full,
        // Ring in the row background colour separates the badge from the photo.
        borderWidth: 2,
        borderColor: colors.secondarySystemGroupedBackground,
        backgroundColor: isYouTube ? colors.youtube : colors.instagram,
        experimental_backgroundImage: isYouTube ? undefined : INSTAGRAM_GRADIENT,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AppIcon
        sf={isYouTube ? 'play.fill' : 'camera.fill'}
        md={isYouTube ? 'play_arrow' : 'photo_camera'}
        size={Math.round(size * 0.5)}
        color={colors.onTint}
      />
    </View>
  );
}

export function AccountAvatar({ avatarUrl, displayName, size = 36, platform }: AccountAvatarProps) {
  const circle = { width: size, height: size, borderRadius: radius.full } as const;

  return (
    <View accessibilityLabel={`${displayName} avatar`} style={{ width: size, height: size }}>
      {avatarUrl ? (
        <Image
          source={{ uri: avatarUrl }}
          contentFit="cover"
          style={{ ...circle, backgroundColor: colors.tertiarySystemFill }}
        />
      ) : (
        <View
          style={{
            ...circle,
            // Stable per-account colour (same hash as groups) so accounts are easy to tell apart.
            backgroundColor: groupColor(displayName),
            experimental_backgroundImage: 'linear-gradient(135deg, rgba(255,255,255,0.18), rgba(0,0,0,0.12))',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ThemedText
            variant={size >= 36 ? 'subhead' : 'caption1'}
            color={colors.onTint}
            style={{ fontWeight: '700' }}
          >
            {initialsFromName(displayName)}
          </ThemedText>
        </View>
      )}
      {platform ? <PlatformBadge platform={platform} avatarSize={size} /> : null}
    </View>
  );
}
