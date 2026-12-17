import React from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { AccountAvatar } from '@/ui/components/AccountAvatar';
import { GroupedSection } from '@/ui/components/GroupedSection';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { ErrorView, LoadingView } from '@/ui/components/StateView';
import { DemoBadge, DestinationStatusChip } from '@/ui/components/StatusChip';
import { ThemedText } from '@/ui/components/ThemedText';
import { canCancelDestination, canRetryDestination, useHistory } from '@/ui/hooks/useHistory';
import { colors, palette, spacing } from '@/ui/theme';
import { formatTimestamp } from '@/ui/utils/format';

const PRIVACY_LABELS = { private: 'Private', unlisted: 'Unlisted', public: 'Public' } as const;

function openUrl(url: string) {
  void WebBrowser.openBrowserAsync(url);
}

export function DestinationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    loading,
    error,
    actionError,
    jobs,
    liveProgress,
    busyDestinationId,
    reload,
    retry,
    cancel,
    markVerified,
    repost,
  } = useHistory(100);

  if (loading) {
    return <LoadingView />;
  }

  if (error) {
    return <ErrorView message={error} onRetry={reload} />;
  }

  const entry = jobs.find((item) => item.destinations.some((d) => d.id === id));
  const destination = entry?.destinations.find((d) => d.id === id) ?? null;

  if (!destination || !entry) {
    return (
      <ErrorView
        title="Upload not found"
        message="It may have been deleted."
        retryLabel="Close"
        onRetry={() => router.back()}
      />
    );
  }

  const busy = busyDestinationId === destination.id;
  const canRetry = canRetryDestination(destination.status);
  const canCancel = canCancelDestination(destination.status);
  const isNeedsVerification = destination.status === 'needs_verification';
  const isPublished = destination.status === 'published';

  const platformCheckUrl =
    destination.progress.permalink ??
    (destination.platform === 'youtube'
      ? 'https://studio.youtube.com'
      : destination.snapshot.handle
        ? `https://www.instagram.com/${encodeURIComponent(destination.snapshot.handle.replace(/^@/, ''))}/`
        : 'https://www.instagram.com/');

  const confirmRepost = () => {
    Alert.alert(`Post again to ${destination.snapshot.displayName}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Post again',
        onPress: () => {
          void repost(destination.id);
        },
      },
    ]);
  };

  const confirmVerify = () => {
    Alert.alert(
      'Mark as published?',
      `Only if you can see it on ${destination.platform === 'youtube' ? 'YouTube' : 'Instagram'}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: "It's posted",
          onPress: () => {
            void markVerified(destination.id);
          },
        },
      ],
    );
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
      <GroupedSection>
        <View
          style={{
            padding: spacing.base,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
          }}
        >
          <AccountAvatar
            avatarUrl={null}
            displayName={destination.snapshot.displayName}
            platform={destination.platform}
            size={40}
          />
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <ThemedText variant="headline" numberOfLines={1} style={{ flexShrink: 1 }}>
              {destination.snapshot.displayName}
            </ThemedText>
            {destination.snapshot.mode === 'demo' ? <DemoBadge /> : null}
          </View>
          <DestinationStatusChip status={destination.status} liveProgress={liveProgress[destination.id]} />
        </View>
        <View style={{ paddingHorizontal: spacing.base, paddingBottom: spacing.base, gap: spacing.xs }}>
          {destination.metadata.platform === 'youtube' ? (
            <>
              <ThemedText variant="body" selectable>
                {destination.metadata.title}
              </ThemedText>
              <ThemedText variant="footnote">
                {PRIVACY_LABELS[destination.metadata.privacy]} · {formatTimestamp(destination.createdAt)}
              </ThemedText>
            </>
          ) : (
            <>
              <ThemedText variant="body" selectable numberOfLines={4}>
                {destination.metadata.caption}
              </ThemedText>
              <ThemedText variant="footnote">{formatTimestamp(destination.createdAt)}</ThemedText>
            </>
          )}
        </View>
      </GroupedSection>

      {destination.progress.remoteNotice ? (
        <ThemedText variant="subhead" color={palette.orange} selectable>
          {destination.progress.remoteNotice}
        </ThemedText>
      ) : null}

      {destination.lastError ? (
        <ThemedText variant="subhead" color={colors.destructive} selectable>
          {destination.lastError.message}
        </ThemedText>
      ) : null}

      {actionError ? (
        <ThemedText variant="footnote" color={colors.destructive} selectable>
          {actionError}
        </ThemedText>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        {isPublished && destination.progress.permalink ? (
          <PrimaryButton
            title="Open"
            onPress={() => {
              if (destination.progress.permalink) {
                openUrl(destination.progress.permalink);
              }
            }}
          />
        ) : null}

        {isNeedsVerification ? (
          <>
            <PrimaryButton title="Check" variant="secondary" onPress={() => openUrl(platformCheckUrl)} />
            <PrimaryButton title="It's Posted" loading={busy} disabled={busy} onPress={confirmVerify} />
          </>
        ) : null}

        {canRetry ? (
          <PrimaryButton
            title="Retry"
            loading={busy}
            disabled={busy}
            onPress={() => void retry(destination.id)}
          />
        ) : null}

        {canCancel ? (
          <PrimaryButton
            title="Stop Upload"
            variant="destructive"
            disabled={busy}
            onPress={() => void cancel(destination.id)}
          />
        ) : null}

        {isPublished || destination.status === 'cancelled' ? (
          <PrimaryButton title="Post Again" variant="secondary" disabled={busy} onPress={confirmRepost} />
        ) : null}
      </View>
    </ScrollView>
  );
}
