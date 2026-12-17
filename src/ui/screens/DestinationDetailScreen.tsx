import React from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { GroupedRow, GroupedSection } from '@/ui/components/GroupedSection';
import { PlatformIcon } from '@/ui/components/PlatformIcon';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { ErrorView, LoadingView } from '@/ui/components/StateView';
import { DemoBadge, DestinationStatusChip, TagBadge } from '@/ui/components/StatusChip';
import { ThemedText } from '@/ui/components/ThemedText';
import { canCancelDestination, canRetryDestination, useHistory } from '@/ui/hooks/useHistory';
import { colors, getYouTubeCategoryLabel, palette, spacing } from '@/ui/theme';
import { formatBytes, formatHandle, formatTimestamp, platformLabel } from '@/ui/utils/format';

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
    return <LoadingView label="Loading destination details..." />;
  }

  if (error) {
    return <ErrorView message={error} onRetry={reload} />;
  }

  const entry = jobs.find((item) => item.destinations.some((d) => d.id === id));
  const destination = entry?.destinations.find((d) => d.id === id) ?? null;

  if (!destination || !entry) {
    return (
      <ErrorView
        title="Destination not found"
        message="This upload record could not be located."
        retryLabel="Close"
        onRetry={() => router.back()}
      />
    );
  }

  const handle = formatHandle(destination.snapshot.handle);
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
    Alert.alert(
      `Post again to ${destination.snapshot.displayName}?`,
      'This will queue a separate repost upload for this video on this account.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Post again',
          onPress: () => {
            void repost(destination.id);
          },
        },
      ],
    );
  };

  const confirmVerify = () => {
    Alert.alert(
      'Mark as published?',
      `Confirm only if you verified that this video is published on ${destination.snapshot.displayName}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: "Yes, it's published",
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
      <GroupedSection title="Destination account">
        <View style={{ padding: spacing.base, gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <PlatformIcon platform={destination.platform} size={24} />
            <View style={{ flex: 1, gap: spacing.xs }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
                <ThemedText variant="title3">{destination.snapshot.displayName}</ThemedText>
                {destination.snapshot.mode === 'demo' ? <DemoBadge /> : null}
                {destination.isRepost ? <TagBadge label="Repost" tone="neutral" /> : null}
              </View>
              <ThemedText variant="subhead">
                {platformLabel(destination.platform)}
                {handle ? ` · ${handle}` : ''}
              </ThemedText>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <DestinationStatusChip status={destination.status} liveProgress={liveProgress[destination.id]} />
          </View>
        </View>
        <GroupedRow
          title="Verified remote ID"
          trailing={
            <ThemedText variant="footnote" selectable>
              {destination.snapshot.remoteId}
            </ThemedText>
          }
        />
      </GroupedSection>

      <GroupedSection title="Timeline & progress">
        <GroupedRow
          title="Created"
          trailing={
            <ThemedText variant="footnote" tabularNums>
              {formatTimestamp(destination.createdAt)}
            </ThemedText>
          }
        />
        <GroupedRow
          title="Last updated"
          trailing={
            <ThemedText variant="footnote" tabularNums>
              {formatTimestamp(destination.updatedAt)}
            </ThemedText>
          }
        />
        <GroupedRow
          title="Completed"
          trailing={
            <ThemedText variant="footnote" tabularNums>
              {formatTimestamp(destination.completedAt)}
            </ThemedText>
          }
        />
        <GroupedRow
          title="Attempts"
          trailing={
            <ThemedText variant="footnote" tabularNums>
              {destination.attemptCount}
            </ThemedText>
          }
        />
        {destination.progress.bytesUploaded !== undefined ? (
          <GroupedRow
            title="Bytes uploaded"
            trailing={
              <ThemedText variant="footnote" tabularNums>
                {formatBytes(destination.progress.bytesUploaded)}
              </ThemedText>
            }
          />
        ) : null}
        {destination.progress.remoteMediaId ? (
          <GroupedRow
            title="Remote media ID"
            trailing={
              <ThemedText variant="footnote" selectable>
                {destination.progress.remoteMediaId}
              </ThemedText>
            }
          />
        ) : null}
      </GroupedSection>

      <GroupedSection title="Approved metadata">
        {destination.metadata.platform === 'youtube' ? (
          <>
            <GroupedRow title="Title" subtitle={destination.metadata.title} />
            <GroupedRow title="Description" subtitle={destination.metadata.description || '(empty)'} />
            <GroupedRow title="Visibility" subtitle={destination.metadata.privacy} />
            <GroupedRow title="Made for Kids" subtitle={destination.metadata.madeForKids ? 'Yes' : 'No'} />
            <GroupedRow
              title="Category"
              subtitle={getYouTubeCategoryLabel(destination.metadata.categoryId)}
            />
            {destination.metadata.tags.length > 0 ? (
              <GroupedRow title="Tags" subtitle={destination.metadata.tags.join(', ')} />
            ) : null}
          </>
        ) : (
          <>
            <GroupedRow title="Caption" subtitle={destination.metadata.caption || '(empty)'} />
            <GroupedRow title="Share to Feed" subtitle={destination.metadata.shareToFeed ? 'Yes' : 'No'} />
          </>
        )}
      </GroupedSection>

      {destination.progress.remoteNotice ? (
        <GroupedSection title="Heads up">
          <View style={{ padding: spacing.base }}>
            <ThemedText variant="subhead" color={palette.orange} selectable style={{ fontWeight: '600' }}>
              {destination.progress.remoteNotice}
            </ThemedText>
          </View>
        </GroupedSection>
      ) : null}

      {destination.lastError ? (
        <GroupedSection title="Last error">
          <View style={{ padding: spacing.base, gap: spacing.xs }}>
            <ThemedText variant="headline" color={colors.destructive} selectable>
              {destination.lastError.message}
            </ThemedText>
            <ThemedText variant="footnote" selectable>
              Code: {destination.lastError.code} · Kind: {destination.lastError.kind}
            </ThemedText>
          </View>
        </GroupedSection>
      ) : null}

      {actionError ? (
        <ThemedText variant="footnote" color={colors.destructive} selectable>
          {actionError}
        </ThemedText>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        {isPublished && destination.progress.permalink ? (
          <PrimaryButton
            title="Open link"
            onPress={() => {
              if (destination.progress.permalink) {
                openUrl(destination.progress.permalink);
              }
            }}
          />
        ) : null}

        {isNeedsVerification ? (
          <>
            <PrimaryButton
              title="Open platform"
              variant="secondary"
              onPress={() => openUrl(platformCheckUrl)}
            />
            <PrimaryButton
              title="I checked, it's published"
              loading={busy}
              disabled={busy}
              onPress={confirmVerify}
            />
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
            title="Cancel upload"
            variant="destructive"
            disabled={busy}
            onPress={() => void cancel(destination.id)}
          />
        ) : null}

        <PrimaryButton title="Post again" variant="secondary" disabled={busy} onPress={confirmRepost} />

        <PrimaryButton title="Close" variant="plain" onPress={() => router.back()} />
      </View>
    </ScrollView>
  );
}
