import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import type { AndroidSymbol, SFSymbol } from 'expo-symbols';
import { AppIcon } from '@/ui/components/AppIcon';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { ThemedText } from '@/ui/components/ThemedText';
import { colors, spacing } from '@/ui/theme';

export function LoadingView({ label = 'Loading...' }: { label?: string }) {
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: spacing.xl,
        gap: spacing.md,
        backgroundColor: colors.systemGroupedBackground,
      }}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
    >
      <ActivityIndicator size="large" color={colors.accent as string} />
      <ThemedText variant="subhead" color={colors.secondaryLabel}>
        {label}
      </ThemedText>
    </View>
  );
}

export interface ErrorViewProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorView({
  title = 'Something went wrong',
  message,
  onRetry,
  retryLabel = 'Try Again',
}: ErrorViewProps) {
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: spacing.xl,
        gap: spacing.md,
        backgroundColor: colors.systemGroupedBackground,
      }}
    >
      <AppIcon sf="exclamationmark.triangle" md="warning" size={32} color={colors.warning} />
      <ThemedText variant="headline" style={{ textAlign: 'center' }}>
        {title}
      </ThemedText>
      <ThemedText variant="subhead" color={colors.secondaryLabel} selectable style={{ textAlign: 'center' }}>
        {message}
      </ThemedText>
      {onRetry ? <PrimaryButton title={retryLabel} onPress={onRetry} variant="secondary" /> : null}
    </View>
  );
}

export interface EmptyViewProps {
  sf: SFSymbol;
  md: AndroidSymbol;
  title: string;
  message: string;
  actionTitle?: string;
  onAction?: () => void;
}

export function EmptyView({ sf, md, title, message, actionTitle, onAction }: EmptyViewProps) {
  return (
    <View
      style={{
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: spacing.xl,
        paddingVertical: spacing.xxl,
        gap: spacing.md,
      }}
    >
      <AppIcon sf={sf} md={md} size={36} color={colors.tertiaryLabel} />
      <ThemedText variant="headline" style={{ textAlign: 'center' }}>
        {title}
      </ThemedText>
      <ThemedText variant="subhead" color={colors.secondaryLabel} style={{ textAlign: 'center' }}>
        {message}
      </ThemedText>
      {actionTitle && onAction ? (
        <PrimaryButton title={actionTitle} onPress={onAction} variant="primary" />
      ) : null}
    </View>
  );
}
