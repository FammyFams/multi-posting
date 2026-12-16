import React from 'react';
import { View } from 'react-native';
import type { Platform } from '@/core/types';
import { AppIcon } from '@/ui/components/AppIcon';
import { colors, radius } from '@/ui/theme';

export interface PlatformIconProps {
  platform: Platform;
  size?: number;
}

export function PlatformIcon({ platform, size = 20 }: PlatformIconProps) {
  const isYouTube = platform === 'youtube';
  const containerSize = size + 10;

  return (
    <View
      accessibilityLabel={isYouTube ? 'YouTube' : 'Instagram'}
      style={{
        width: containerSize,
        height: containerSize,
        borderRadius: radius.sm,
        borderCurve: 'continuous',
        backgroundColor: colors.tertiarySystemFill,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AppIcon
        sf={isYouTube ? 'play.rectangle.fill' : 'camera.aperture'}
        md={isYouTube ? 'smart_display' : 'camera_alt'}
        size={size - 2}
        color={isYouTube ? colors.destructive : colors.indigo}
      />
    </View>
  );
}
