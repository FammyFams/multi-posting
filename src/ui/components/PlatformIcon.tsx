import React from 'react';
import { View } from 'react-native';
import type { Platform } from '@/core/types';
import { AppIcon } from '@/ui/components/AppIcon';
import { INSTAGRAM_GRADIENT, colors } from '@/ui/theme';

export interface PlatformIconProps {
  platform: Platform;
  size?: number;
}

/** A filled, brand-coloured app-style tile so YouTube and Instagram read at a glance. */
export function PlatformIcon({ platform, size = 20 }: PlatformIconProps) {
  const isYouTube = platform === 'youtube';
  const containerSize = size + 10;

  return (
    <View
      accessibilityLabel={isYouTube ? 'YouTube' : 'Instagram'}
      style={{
        width: containerSize,
        height: containerSize,
        // App-icon proportions: corner radius is ~22% of the tile.
        borderRadius: Math.round(containerSize * 0.26),
        borderCurve: 'continuous',
        backgroundColor: isYouTube ? colors.youtube : colors.instagram,
        experimental_backgroundImage: isYouTube ? undefined : INSTAGRAM_GRADIENT,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AppIcon
        sf={isYouTube ? 'play.fill' : 'camera'}
        md={isYouTube ? 'play_arrow' : 'photo_camera'}
        size={Math.round(size * 0.8)}
        weight="semibold"
        color={colors.onTint}
      />
    </View>
  );
}
