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
import { DemoBadge, DestinationStatusChip, TagBadge } from '@/ui/components/StatusChip';
import { ThemedText } from '@/ui/components/ThemedText';
import { StaticVideoThumbnail } from '@/ui/components/VideoPreviewCard';
import { canCancelDestination, canRetryDestination, useHistory } from '@/ui/hooks/useHistory';
import { colors, palette, spacing } from '@/ui/theme';
import { formatDuration, formatHandle, formatTimestamp } from '@/ui/utils/format';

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
  onRepost,
}: {
  destination: PublishDestination;
  liveProgress?: number;
  busy: boolean;
  onRetry: () => void;
  onCancel: () => void;
  onVerify: () => void;
  onRepost: () => void;
}) {
  const handle = formatHandle(destination.snapshot.handle);
  const canRetry = canRetryDestination(destination.status);
  const canCancel = canCancelDestination(destination.status);
  const isNeedsVerification = destination.status === 'needs_verification';
  const isPublished = destination.status === 'published';

  const confirmRepost = () => {
    Alert.alert(
      `Post again to ${destination.snapshot.displayName}?`,
      'This will create a new repost upload for this video on this account.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Post again', onPress: onRepost },
      ],
    );
  };

  const confirmVerify = () => {
    Alert.alert(
      'Mark as published?',
      `Only confirm if you checked ${destination.platform === 'youtube' ? 'YouTube Studio' : 'Instagram'} and verified that this video is already published on ${destination.snapshot.displayName}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: "Yes, it's published", onPress: onVerify },
      ],
    );
  };

  return (
    <View style={{ padding: spacing.base, gap: spacing.sm }} testID={`history-dest-${destination.id}`}>
      <Pressable
        onPress={() => router.push({ pathname: '/destination/[id]', params: { id: destination.id } })}
        accessibilityRole="button"
        accessibilityLabel={`${destination.snapshot.displayName}, status ${destination.status}`}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <AccountAvatar
          avatarUrl={null}
          displayName={destination.snapshot.displayName}
          platform={destination.platform}
          size={32}
        />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
            <ThemedText variant="headline">{destination.snapshot.displayName}</ThemedText>
            {destination.snapshot.mode === 'demo' ? <DemoBadge /> : null}
            {destination.isRepost ? <TagBadge label="Repost" tone="neutral" /> : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
            <DestinationStatusChip status={destination.status} liveProgress={liveProgress} />
            {handle ? <ThemedText variant="caption1">{handle}</ThemedText> : null}
          </View>
          <ThemedText variant="caption1" tabularNums>
            {destination.completedAt
              ? `Completed ${formatTimestamp(destination.completedAt)}`
              : `Updated ${formatTimestamp(destination.updatedAt)}`}
            {destination.attemptCount > 0 ? ` · Attempts: ${destination.attemptCount}` : ''}
          </ThemedText>
        </View>
        <AppIcon sf="chevron.right" md="chevron_right" size={14} color={colors.tertiaryLabel} />
      </Pressable>

      {destination.status === 'processing' ? (
        <ThemedText variant="caption1" color={colors.secondaryLabel}>
          Video bytes are uploaded. Waiting for the platform to finish processing before it is published.
        </ThemedText>
      ) : null}

      {destination.progress.remoteNotice ? (
        <ThemedText variant="footnote" color={palette.orange} selectable style={{ fontWeight: '600' }}>
          {destination.progress.remoteNotice}
        </ThemedText>
      ) : null}

      {destination.lastError ? (
        <ThemedText variant="footnote" color={colors.destructive} selectable>
          {destination.lastError.message} ({destination.lastError.code})
        </ThemedText>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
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
          <PrimaryButton title="Cancel" variant="plain" size="sm" disabled={busy} onPress={onCancel} />
        ) : null}

        {isNeedsVerification ? (
          <>
            <PrimaryButton
              title="Open platform"
              variant="secondary"
              size="sm"
              onPress={() => openUrl(platformCheckUrl(destination))}
            />
            <PrimaryButton
              title="I checked, it's published"
              variant="primary"
              size="sm"
              loading={busy}
              disabled={busy}
              onPress={confirmVerify}
            />
          </>
        ) : null}

        {isPublished && destination.progress.permalink ? (
          <PrimaryButton
            title="Open link"
            variant="secondary"
            size="sm"
            onPress={() => {
              if (destination.progress.permalink) {
                openUrl(destination.progress.permalink);
              }
            }}
          />
        ) : null}

        {isPublished || destination.status === 'cancelled' ? (
          <PrimaryButton
            title="Post again"
            variant="plain"
            size="sm"
            disabled={busy}
            onPress={confirmRepost}
          />
        ) : null}
      </View>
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
    repost,
  } = useHistory();

  if (loading) {
    return <LoadingView label="Loading publish history..." />;
  }

  if (error) {
    return <ErrorView message={error} onRetry={reload} />;
  }

  const renderJob = ({ item }: { item: JobWithDestinations }) => {
    const { job, video, destinations } = item;
    return (
      <GroupedSection>
        <View
          style={{
            padding: spacing.base,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
          }}
        >
          <StaticVideoThumbnail uri={video?.localUri ?? null} width={54} height={96} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <ThemedText variant="headline" numberOfLines={2}>
              {job.caption.trim() || 'Untitled publish job'}
            </ThemedText>
            <ThemedText variant="footnote" tabularNums>
              {formatTimestamp(job.createdAt)}
              {video ? ` · ${formatDuration(video.durationMs)}` : ''}
            </ThemedText>
            <ThemedText variant="caption1" tabularNums>
              {destinations.length} {destinations.length === 1 ? 'destination' : 'destinations'}
            </ThemedText>
          </View>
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
            onRepost={() => void repost(dest.id)}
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
            message="When you publish a video, each destination's upload progress and result will appear here."
            actionTitle="Go to Publish"
            onAction={() => router.navigate('/')}
          />
        </GroupedSection>
      }
    />
  );
}
