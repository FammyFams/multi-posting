import React from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { ThemedText } from '@/ui/components/ThemedText';
import { colors, radius } from '@/ui/theme';

export interface AccountAvatarProps {
  avatarUrl: string | null;
  displayName: string;
  size?: number;
}

function initialsFromName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ''}${words[1]![0] ?? ''}`.toUpperCase();
}

export function AccountAvatar({ avatarUrl, displayName, size = 36 }: AccountAvatarProps) {
  if (avatarUrl) {
    return (
      <Image
        source={{ uri: avatarUrl }}
        contentFit="cover"
        accessibilityLabel={`${displayName} avatar`}
        style={{
          width: size,
          height: size,
          borderRadius: radius.full,
          backgroundColor: colors.tertiarySystemFill,
        }}
      />
    );
  }

  return (
    <View
      accessibilityLabel={`${displayName} avatar`}
      style={{
        width: size,
        height: size,
        borderRadius: radius.full,
        backgroundColor: colors.secondarySystemFill,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <ThemedText variant="caption1" color={colors.secondaryLabel} style={{ fontWeight: '600' }}>
        {initialsFromName(displayName)}
      </ThemedText>
    </View>
  );
}
