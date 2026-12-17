import React from 'react';
import { Alert, FlatList, Pressable, RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import type { PublishDestination } from '@/core/types';
import type { JobWithDestinations } from '@/services/appServices.types';
import { AppIcon } from '@/ui/components/AppIcon';
import { GroupedSection } from '@/ui/components/GroupedSection';
import { AccountAvatar } from '@/ui/components/AccountAvatar';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { EmptyView, ErrorView, LoadingView } from '@/ui/components/StateView';
import { DemoBadge, DestinationStatusChip } from '@/ui/components/StatusChip';
import { ThemedText } from '@/ui/components/ThemedText';
import { canCancelDestination, canRetryDestination, useHistory } from '@/ui/hooks/useHistory';
import { colors, palette, spacing } from '@/ui/theme';
import { formatTimestamp } from '@/ui/utils/format';

function openUrl(url: string) {
  void WebBrowser.openBrowserAsync(url);
}

function platformCheckUrl(destination: PublishDestination): string {
  if (destination.platform === 'youtube') {
    if (destination.progress.permalink) return destination.progress.permalink;
    return 'https://studio.youtube.com';
  }
  if (destination.progress.permalink) return destination.progress.permalink;
  const handle = destination.snapshot.handle?.replace(/^@/, '');
  return handle ? `https://www.instagram.com/${encodeURIComponent(handle)}/` : 'https://www.instagram.com/';
}

function DestinationHistoryRow({
  destination,
  liveProgress,
  busy,
  onRetry,
  onCancel,
  onVerify,
}: {
  destination: PublishDestination;
  liveProgress?: number;
  busy: boolean;
  onRetry: () => void;
  onCancel: () => void;
  onVerify: () => void;
}) {
  const canRetry = canRetryDestination(destination.status);
  const canCancel = canCancelDestination(destination.status);
  const isNeedsVerification = destination.status === 'needs_verification';
  const isPublished = destination.status === 'published';

  const confirmVerify = () => {
    Alert.alert(
      'Mark as published?',
      `Only if you can see it on ${destination.platform === 'youtube' ? 'YouTube' : 'Instagram'}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: "It's posted", onPress: onVerify },
      ],
    );
  };

  const permalink = destination.progress.permalink;
  const hasAction = canRetry || canCancel || isNeedsVerification || (isPublished && !!permalink);

  return (
    <View
      style={{ paddingHorizontal: spacing.base, paddingVertical: spacing.sm, gap: spacing.xs }}
      testID={`history-dest-${destination.id}`}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 }}>
        <Pressable
          onPress={() => router.push({ pathname: '/destination/[id]', params: { id: destination.id } })}
          accessibilityRole="button"
          accessibilityLabel={`${destination.snapshot.displayName}, status ${destination.status}`}
          style={({ pressed }) => ({
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <AccountAvatar
            avatarUrl={null}
            displayName={destination.snapshot.displayName}
            platform={destination.platform}
            size={32}
          />
          <ThemedText variant="body" numberOfLines={1} style={{ flexShrink: 1 }}>
            {destination.snapshot.displayName}
          </ThemedText>
          {destination.snapshot.mode === 'demo' ? <DemoBadge /> : null}
        </Pressable>

        {/* "Open" already says it's posted, so the status pill only shows when there is no link. */}
        {isPublished && permalink ? null : (
          <DestinationStatusChip status={destination.status} liveProgress={liveProgress} />
        )}

        {canRetry ? (
          <PrimaryButton
            title="Retry"
            variant="secondary"
            size="sm"
            loading={busy}
            disabled={busy}
            onPress={onRetry}
          />
        ) : null}
        {canCancel ? (
          <PrimaryButton title="Stop" variant="plain" size="sm" disabled={busy} onPress={onCancel} />
        ) : null}
        {isNeedsVerification ? (
          <>
            <PrimaryButton
              title="Check"
              variant="plain"
              size="sm"
              onPress={() => openUrl(platformCheckUrl(destination))}
            />
            <PrimaryButton
              title="Posted"
              variant="secondary"
              size="sm"
              loading={busy}
              disabled={busy}
              onPress={confirmVerify}
            />
          </>
        ) : null}
        {isPublished && permalink ? (
          <PrimaryButton title="Open" variant="secondary" size="sm" onPress={() => openUrl(permalink)} />
        ) : null}
        {hasAction ? null : (
          <AppIcon sf="chevron.right" md="chevron_right" size={14} color={colors.tertiaryLabel} />
        )}
      </View>

      {destination.progress.remoteNotice ? (
        <ThemedText variant="footnote" color={palette.orange} selectable style={{ paddingLeft: 44 }}>
          {destination.progress.remoteNotice}
        </ThemedText>
      ) : null}

      {destination.lastError ? (
        <ThemedText variant="footnote" color={colors.destructive} selectable style={{ paddingLeft: 44 }}>
          {destination.lastError.message}
        </ThemedText>
      ) : null}
    </View>
  );
}

export function HistoryScreen() {
  const {
    loading,
    refreshing,
    error,
    actionError,
    jobs,
    liveProgress,
    busyDestinationId,
    reload,
    refresh,
    retry,
    cancel,
    markVerified,
  } = useHistory();

  if (loading) {
    return <LoadingView />;
  }

  if (error) {
    return <ErrorView message={error} onRetry={reload} />;
  }

  const renderJob = ({ item }: { item: JobWithDestinations }) => {
    const { job, destinations } = item;
    return (
      <GroupedSection>
        <View
          style={{
            paddingHorizontal: spacing.base,
            paddingTop: spacing.md,
            paddingBottom: spacing.sm,
            flexDirection: 'row',
            alignItems: 'baseline',
            gap: spacing.md,
          }}
        >
          <ThemedText variant="headline" numberOfLines={1} style={{ flex: 1 }}>
            {job.caption.trim() || 'Video'}
          </ThemedText>
          <ThemedText variant="footnote" tabularNums>
            {formatTimestamp(job.createdAt)}
          </ThemedText>
        </View>

        {destinations.map((dest) => (
          <DestinationHistoryRow
            key={dest.id}
            destination={dest}
            liveProgress={liveProgress[dest.id]}
            busy={busyDestinationId === dest.id}
            onRetry={() => void retry(dest.id)}
            onCancel={() => void cancel(dest.id)}
            onVerify={() => void markVerified(dest.id)}
          />
        ))}
      </GroupedSection>
    );
  };

  return (
    <FlatList
      data={jobs}
      keyExtractor={(item) => item.job.id}
      renderItem={renderJob}
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}
      contentContainerStyle={{
        padding: spacing.base,
        gap: spacing.lg,
        paddingBottom: spacing.xxl,
      }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      ListHeaderComponent={
        actionError ? (
          <GroupedSection>
            <View style={{ padding: spacing.base }}>
              <ThemedText variant="footnote" color={colors.destructive} selectable>
                {actionError}
              </ThemedText>
            </View>
          </GroupedSection>
        ) : undefined
      }
      ListEmptyComponent={
        <GroupedSection>
          <EmptyView
            sf="clock"
            md="history"
            title="No uploads yet"
            actionTitle="Go to Publish"
            onAction={() => router.navigate('/')}
          />
        </GroupedSection>
      }
    />
  );
}
