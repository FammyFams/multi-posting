import React from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import type { ConnectedAccount } from '@/core/types';
import { AccountAvatar } from '@/ui/components/AccountAvatar';
import { AppIcon } from '@/ui/components/AppIcon';
import { GroupedRow, GroupedSection } from '@/ui/components/GroupedSection';
import { PlatformIcon } from '@/ui/components/PlatformIcon';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { ErrorView, LoadingView } from '@/ui/components/StateView';
import { DemoBadge } from '@/ui/components/StatusChip';
import { ThemedText } from '@/ui/components/ThemedText';
import { YOUTUBE_DISCONNECT_WARNING } from '@/ui/compliance';
import { useAccounts } from '@/ui/hooks/useAccounts';
import { colors, spacing, touchTarget } from '@/ui/theme';

function AccountRow({
  account,
  busy,
  onReauthorize,
  onDisconnect,
}: {
  account: ConnectedAccount;
  busy: boolean;
  onReauthorize: () => void;
  onDisconnect: () => void;
}) {
  const needsSignIn = account.authStatus !== 'ok';

  return (
    <View
      style={{
        paddingHorizontal: spacing.base,
        paddingVertical: spacing.md,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
      }}
      testID={`account-row-${account.id}`}
    >
      <AccountAvatar
        avatarUrl={account.avatarUrl}
        displayName={account.displayName}
        platform={account.platform}
        size={36}
      />
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <ThemedText variant="body" numberOfLines={1} style={{ flexShrink: 1 }}>
          {account.displayName}
        </ThemedText>
        {account.mode === 'demo' ? <DemoBadge testID={`account-demo-${account.id}`} /> : null}
      </View>
      {needsSignIn ? (
        <PrimaryButton
          title="Sign In"
          variant="secondary"
          size="sm"
          loading={busy}
          disabled={busy}
          onPress={onReauthorize}
        />
      ) : (
        <Pressable
          onPress={onDisconnect}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${account.displayName}`}
          hitSlop={8}
          style={({ pressed }) => ({
            width: touchTarget.minWidth,
            height: touchTarget.minHeight,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.5 : 1,
          })}
        >
          <AppIcon sf="ellipsis" md="more_horiz" size={18} color={colors.tertiaryLabel} />
        </Pressable>
      )}
    </View>
  );
}

export function AccountsScreen() {
  const {
    loading,
    error,
    actionError,
    youtubeAccounts,
    instagramAccounts,
    isYouTubeConfigured,
    isInstagramConfigured,
    busyAccountId,
    connecting,
    reload,
    reauthorize,
    disconnect,
    addDemoAccounts,
  } = useAccounts();

  if (loading) {
    return <LoadingView />;
  }

  if (error) {
    return <ErrorView message={error} onRetry={reload} />;
  }

  const confirmDisconnect = (account: ConnectedAccount) => {
    const message = account.platform === 'youtube' ? YOUTUBE_DISCONNECT_WARNING : undefined;

    Alert.alert(`Remove ${account.displayName}?`, message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          void disconnect(account.id);
        },
      },
    ]);
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}
      contentContainerStyle={{
        padding: spacing.base,
        gap: spacing.lg,
        paddingBottom: spacing.xxl,
      }}
    >
      {actionError ? (
        <GroupedSection>
          <View style={{ padding: spacing.base }}>
            <ThemedText variant="footnote" color={colors.destructive} selectable>
              {actionError}
            </ThemedText>
          </View>
        </GroupedSection>
      ) : null}

      <GroupedSection>
        <GroupedRow
          title="Add YouTube"
          subtitle={isYouTubeConfigured ? undefined : 'Not set up'}
          leading={<PlatformIcon platform="youtube" />}
          chevron
          onPress={() => router.push({ pathname: '/connect-account', params: { platform: 'youtube' } })}
          testID="connect-youtube-row"
        />
        <GroupedRow
          title="Add Instagram"
          leading={<PlatformIcon platform="instagram" />}
          chevron
          onPress={() => router.push({ pathname: '/connect-account', params: { platform: 'instagram' } })}
          testID="connect-instagram-row"
        />
      </GroupedSection>

      {youtubeAccounts.length > 0 ? (
        <GroupedSection title="YouTube">
          {youtubeAccounts.map((account) => (
            <AccountRow
              key={account.id}
              account={account}
              busy={busyAccountId === account.id}
              onReauthorize={() => void reauthorize(account.id)}
              onDisconnect={() => confirmDisconnect(account)}
            />
          ))}
        </GroupedSection>
      ) : null}

      {instagramAccounts.length > 0 ? (
        <GroupedSection title="Instagram">
          {instagramAccounts.map((account) => (
            <AccountRow
              key={account.id}
              account={account}
              busy={busyAccountId === account.id}
              onReauthorize={() =>
                isInstagramConfigured
                  ? void reauthorize(account.id)
                  : // Personal setup: reconnecting means pasting a fresh token; the account is matched by its IG id.
                    router.push({ pathname: '/connect-account', params: { platform: 'instagram' } })
              }
              onDisconnect={() => confirmDisconnect(account)}
            />
          ))}
        </GroupedSection>
      ) : null}

      {__DEV__ ? (
        <GroupedSection>
          <View style={{ padding: spacing.base }}>
            <PrimaryButton
              title="Add demo accounts"
              variant="secondary"
              loading={connecting}
              onPress={() => void addDemoAccounts()}
              testID="add-demo-accounts-button"
            />
          </View>
        </GroupedSection>
      ) : null}
    </ScrollView>
  );
}
