import React from 'react';
import { ActivityIndicator, Pressable, type ColorValue, type StyleProp, type ViewStyle } from 'react-native';
import { ThemedText } from '@/ui/components/ThemedText';
import { colors, radius, spacing, touchTarget } from '@/ui/theme';

export type ButtonVariant = 'primary' | 'secondary' | 'destructive' | 'plain';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface VariantStyle {
  backgroundColor: ColorValue;
  textColor: ColorValue;
}

const VARIANT_STYLES: Record<ButtonVariant, VariantStyle> = {
  primary: {
    backgroundColor: colors.accent,
    textColor: colors.onTint,
  },
  secondary: {
    backgroundColor: colors.secondarySystemFill,
    textColor: colors.accent,
  },
  destructive: {
    backgroundColor: colors.destructive,
    textColor: colors.onTint,
  },
  plain: {
    backgroundColor: 'transparent',
    textColor: colors.accent,
  },
};

const SIZE_STYLES: Record<ButtonSize, ViewStyle> = {
  sm: {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  md: {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
  },
  lg: {
    minHeight: 50,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
};

export interface PrimaryButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function PrimaryButton({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
  style,
}: PrimaryButtonProps) {
  const isDisabled = disabled || loading;
  const palette = VARIANT_STYLES[variant];

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        {
          backgroundColor: palette.backgroundColor,
          // Capsule, like iOS 26 prominent buttons.
          borderRadius: radius.full,
          borderCurve: 'continuous',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: isDisabled ? 0.45 : pressed ? 0.72 : 1,
        },
        SIZE_STYLES[size],
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.textColor as string} />
      ) : (
        <ThemedText
          variant={size === 'sm' ? 'subhead' : 'headline'}
          color={palette.textColor}
          style={{ fontWeight: '600', textAlign: 'center' }}
        >
          {title}
        </ThemedText>
      )}
    </Pressable>
  );
}
