import React from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import type { ConnectedAccount } from '@/core/types';
import { AccountAvatar } from '@/ui/components/AccountAvatar';
import { GroupedRow, GroupedSection } from '@/ui/components/GroupedSection';
import { PlatformIcon } from '@/ui/components/PlatformIcon';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { ErrorView, LoadingView } from '@/ui/components/StateView';
import { AuthStatusChip, DemoBadge } from '@/ui/components/StatusChip';
import { ThemedText } from '@/ui/components/ThemedText';
import { YOUTUBE_DISCONNECT_WARNING } from '@/ui/compliance';
import { useAccounts } from '@/ui/hooks/useAccounts';
import { colors, spacing } from '@/ui/theme';
import { formatHandle } from '@/ui/utils/format';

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
  const handle = formatHandle(account.handle);

  return (
    <View style={{ padding: spacing.base, gap: spacing.md }} testID={`account-row-${account.id}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <AccountAvatar
          avatarUrl={account.avatarUrl}
          displayName={account.displayName}
          platform={account.platform}
          size={40}
        />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
            <ThemedText variant="headline">{account.displayName}</ThemedText>
            {account.mode === 'demo' ? <DemoBadge testID={`account-demo-${account.id}`} /> : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
            {handle ? <ThemedText variant="footnote">{handle}</ThemedText> : null}
            <AuthStatusChip status={account.authStatus} />
          </View>
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <PrimaryButton
          title="Reauthorize"
          variant="secondary"
          size="sm"
          loading={busy}
          disabled={busy}
          onPress={onReauthorize}
          style={{ flex: 1 }}
        />
        <PrimaryButton
          title="Disconnect"
          variant="plain"
          size="sm"
          disabled={busy}
          onPress={onDisconnect}
          style={{ flex: 1 }}
        />
      </View>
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
    return <LoadingView label="Loading accounts..." />;
  }

  if (error) {
    return <ErrorView message={error} onRetry={reload} />;
  }

  const confirmDisconnect = (account: ConnectedAccount) => {
    const baseMessage = `Remove "${account.displayName}" and delete its saved credentials from this device? Past publish history will be kept as a snapshot.`;
    const message =
      account.platform === 'youtube' ? `${baseMessage}\n\n${YOUTUBE_DISCONNECT_WARNING}` : baseMessage;

    Alert.alert(`Disconnect ${account.displayName}?`, message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Disconnect',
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

      <GroupedSection title="Connect">
        <GroupedRow
          title="Connect YouTube channel"
          subtitle={isYouTubeConfigured ? 'Sign in with Google and choose a channel.' : 'Not configured yet'}
          leading={<PlatformIcon platform="youtube" />}
          chevron
          onPress={() => router.push({ pathname: '/connect-account', params: { platform: 'youtube' } })}
          testID="connect-youtube-row"
        />
        <GroupedRow
          title="Connect Instagram account"
          subtitle={
            isInstagramConfigured
              ? 'Sign in with Facebook and pick linked professional accounts.'
              : 'Paste a Meta token (personal setup)'
          }
          leading={<PlatformIcon platform="instagram" />}
          chevron
          onPress={() => router.push({ pathname: '/connect-account', params: { platform: 'instagram' } })}
          testID="connect-instagram-row"
        />
      </GroupedSection>

      <GroupedSection
        title={`YouTube (${youtubeAccounts.length})`}
        footer="Each YouTube channel is verified by channel ID before every upload."
      >
        {youtubeAccounts.length === 0 ? (
          <View style={{ padding: spacing.base }}>
            <ThemedText variant="footnote">No YouTube channels connected.</ThemedText>
          </View>
        ) : (
          youtubeAccounts.map((account) => (
            <AccountRow
              key={account.id}
              account={account}
              busy={busyAccountId === account.id}
              onReauthorize={() => void reauthorize(account.id)}
              onDisconnect={() => confirmDisconnect(account)}
            />
          ))
        )}
      </GroupedSection>

      <GroupedSection
        title={`Instagram (${instagramAccounts.length})`}
        footer="Requires an Instagram Professional (Business or Creator) account linked to a Facebook Page."
      >
        {instagramAccounts.length === 0 ? (
          <View style={{ padding: spacing.base }}>
            <ThemedText variant="footnote">No Instagram accounts connected.</ThemedText>
          </View>
        ) : (
          instagramAccounts.map((account) => (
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
          ))
        )}
      </GroupedSection>

      {__DEV__ ? (
        <GroupedSection
          title="Developer tools"
          footer="Demo accounts are clearly labelled DEMO and only run against local mock adapters."
        >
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
