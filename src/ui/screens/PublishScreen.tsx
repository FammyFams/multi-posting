import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Stack } from 'expo-router/stack';
import * as WebBrowser from 'expo-web-browser';
import { SegmentedControl } from '@expo/ui/community/segmented-control';
import type { YouTubePrivacy } from '@/core/types';
import { AppIcon } from '@/ui/components/AppIcon';
import { DestinationList } from '@/ui/components/DestinationList';
import { GroupedSection, PickerRow, SwitchRow } from '@/ui/components/GroupedSection';
import { PlatformIcon } from '@/ui/components/PlatformIcon';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { ErrorView, LoadingView } from '@/ui/components/StateView';
import { DemoBadge, TagBadge } from '@/ui/components/StatusChip';
import { ThemedText } from '@/ui/components/ThemedText';
import { VideoPreviewCard } from '@/ui/components/VideoPreviewCard';
import {
  GOOGLE_PRIVACY_POLICY_URL,
  RIGHTS_CONFIRMATION_TEXT,
  YOUTUBE_TERMS_URL,
  YOUTUBE_UPLOAD_NOTICE,
} from '@/ui/compliance';
import { usePublishForm } from '@/ui/hooks/usePublishForm';
import {
  YOUTUBE_CATEGORIES,
  colors,
  getYouTubeCategoryLabel,
  groupColor,
  hairline,
  palette,
  radius,
  softFill,
  spacing,
  touchTarget,
  typography,
} from '@/ui/theme';
import { countCharacters, formatHandle } from '@/ui/utils/format';

const PRIVACY_VALUES: readonly YouTubePrivacy[] = ['private', 'unlisted', 'public'];
const PRIVACY_LABELS = ['Private', 'Unlisted', 'Public'];

const CATEGORY_OPTIONS = YOUTUBE_CATEGORIES.map((c) => ({ label: c.label, value: c.id }));

function openExternalUrl(url: string) {
  void WebBrowser.openBrowserAsync(url);
}

export function PublishScreen() {
  const form = usePublishForm();
  // Collapsed by default: the summary row shows the current choices and flags anything required.
  const [youtubeExpanded, setYoutubeExpanded] = useState(false);
  const [instagramExpanded, setInstagramExpanded] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (form.loading) {
    return <LoadingView label="Loading publish workspace..." />;
  }

  if (form.loadError) {
    return <ErrorView message={form.loadError} onRetry={form.reload} />;
  }

  const privacyIndex = Math.max(0, PRIVACY_VALUES.indexOf(form.youtubePrivacy));
  const captionCharCount = countCharacters(form.caption);
  const confirmPayload = confirmOpen ? form.buildDestinationPayload() : [];

  const handleConfirmUpload = async () => {
    const job = await form.submitPublish();
    if (job) {
      setConfirmOpen(false);
      router.navigate('/history');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}>
      {/* iOS only: Android header buttons need an image icon. The inline Publish button stays on both. */}
      {process.env.EXPO_OS === 'ios' ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            variant="prominent"
            tintColor={colors.accent}
            disabled={!form.readiness.canPublish || form.isSubmitting}
            accessibilityLabel={form.readiness.buttonLabel}
            onPress={() => setConfirmOpen(true)}
          >
            Publish
          </Stack.Toolbar.Button>
        </Stack.Toolbar>
      ) : null}
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: spacing.base,
          gap: spacing.xl,
          paddingBottom: spacing.xxl,
        }}
      >
        <GroupedSection contentStyle={{ backgroundColor: softFill.accent }}>
          <VideoPreviewCard
            video={form.video}
            loading={form.loading}
            onChooseVideo={form.chooseVideo}
            accessLimited={form.mediaAccess === 'limited'}
            onManageLimitedAccess={form.presentLimitedPicker}
            accessDenied={form.mediaAccess === 'none' || form.mediaAccess === 'undetermined'}
            onRequestAccess={form.requestMediaAccess}
          />
        </GroupedSection>

        <GroupedSection
          title="Post to"
          footer={
            form.groups.length > 1
              ? 'Tap groups to combine them. An account in two groups still gets the video once.'
              : undefined
          }
          headerRight={
            <Pressable
              onPress={() => router.push('/group-editor')}
              accessibilityRole="button"
              accessibilityLabel="Create group"
              style={{ minHeight: 32, justifyContent: 'center', paddingHorizontal: spacing.xs }}
            >
              <ThemedText variant="subhead" color={colors.accent}>
                New Group
              </ThemedText>
            </Pressable>
          }
        >
          {form.groups.length === 0 ? (
            <View style={{ padding: spacing.base, gap: spacing.sm }}>
              <ThemedText variant="subhead">No groups created yet</ThemedText>
              <ThemedText variant="footnote">
                Create a group of accounts to pick where this video publishes.
              </ThemedText>
              <PrimaryButton
                title="Create Group"
                variant="secondary"
                size="sm"
                onPress={() => router.push('/group-editor')}
              />
            </View>
          ) : (
            <View
              style={{
                padding: spacing.base,
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: spacing.sm,
              }}
            >
              {form.groups.map((group) => {
                const selected = form.selectedGroupIds.includes(group.id);
                const tint = groupColor(group.id);
                return (
                  <Pressable
                    key={group.id}
                    onPress={() => form.toggleGroup(group.id)}
                    testID={`group-chip-${group.id}`}
                    accessibilityRole="checkbox"
                    accessibilityLabel={`${group.name}, ${group.memberAccountIds.length} accounts`}
                    accessibilityState={{ checked: selected }}
                    style={({ pressed }) => ({
                      minHeight: touchTarget.minHeight,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.sm,
                      borderRadius: radius.full,
                      backgroundColor: selected ? tint : colors.tertiarySystemFill,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.xs,
                      opacity: pressed ? 0.75 : 1,
                    })}
                  >
                    {selected ? (
                      <AppIcon sf="checkmark" md="check" size={14} color={colors.onTint} weight="bold" />
                    ) : (
                      <View
                        style={{ width: 10, height: 10, borderRadius: radius.full, backgroundColor: tint }}
                      />
                    )}
                    <ThemedText
                      variant="subhead"
                      color={selected ? colors.onTint : colors.label}
                      style={{ fontWeight: selected ? '600' : '400' }}
                    >
                      {group.name}
                    </ThemedText>
                    <ThemedText
                      variant="caption1"
                      color={selected ? colors.onTint : colors.secondaryLabel}
                      tabularNums
                    >
                      ({group.memberAccountIds.length})
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          )}
        </GroupedSection>

        <DestinationList
          availableAccounts={form.availableAccounts}
          deselectedAccountIds={form.deselectedAccountIds}
          blockedAccounts={form.blockedAccounts}
          existingDestinations={form.existingDestinations}
          onToggleAccount={form.toggleAccount}
          onReauthorize={form.reauthorizeAccount}
          reauthorizingAccountId={form.reauthorizingAccountId}
        />

        <GroupedSection
          title="Caption"
          headerRight={
            <ThemedText variant="caption1" tabularNums>
              {captionCharCount} chars
            </ThemedText>
          }
          footer="Fills the YouTube title and Instagram caption unless you change them below."
        >
          <View style={{ padding: spacing.md }}>
            <TextInput
              value={form.caption}
              onChangeText={form.setCaption}
              placeholder="What's this one about?"
              placeholderTextColor={colors.placeholderText}
              multiline
              textAlignVertical="top"
              accessibilityLabel="Shared caption"
              testID="shared-caption-input"
              style={[
                typography.body,
                {
                  minHeight: 88,
                  color: colors.label,
                  padding: spacing.xs,
                },
              ]}
            />
          </View>
        </GroupedSection>

        {form.readiness.hasYouTube ? (
          <GroupedSection>
            <Pressable
              onPress={() => setYoutubeExpanded((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel="YouTube settings"
              testID="youtube-details-toggle"
              accessibilityState={{ expanded: youtubeExpanded }}
              style={{
                minHeight: touchTarget.minHeight,
                paddingHorizontal: spacing.base,
                paddingVertical: spacing.md,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: spacing.md,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1 }}>
                <PlatformIcon platform="youtube" />
                <View style={{ flex: 1 }}>
                  <ThemedText variant="headline">YouTube</ThemedText>
                  <ThemedText
                    variant="footnote"
                    color={form.youtubeMadeForKids === null ? colors.destructive : colors.secondaryLabel}
                  >
                    {PRIVACY_LABELS[privacyIndex]} ·{' '}
                    {form.youtubeMadeForKids === null
                      ? 'Made for Kids required'
                      : form.youtubeMadeForKids
                        ? 'Made for Kids'
                        : 'Not Made for Kids'}
                  </ThemedText>
                </View>
              </View>
              <AppIcon
                sf={youtubeExpanded ? 'chevron.up' : 'chevron.down'}
                md={youtubeExpanded ? 'expand_less' : 'expand_more'}
                size={16}
                color={colors.secondaryLabel}
              />
            </Pressable>

            {youtubeExpanded ? (
              <View style={{ padding: spacing.base, gap: spacing.base }}>
                <View style={{ gap: spacing.xs }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <ThemedText variant="subhead" color={colors.label}>
                      Title
                    </ThemedText>
                    <ThemedText
                      variant="caption1"
                      color={
                        form.readiness.youtubeTitleCount > 100 ? colors.destructive : colors.secondaryLabel
                      }
                      tabularNums
                    >
                      {form.readiness.youtubeTitleCount} / 100
                    </ThemedText>
                  </View>
                  <TextInput
                    value={form.youtubeTitle}
                    onChangeText={form.setYoutubeTitle}
                    placeholder="Video title (required)"
                    placeholderTextColor={colors.placeholderText}
                    accessibilityLabel="YouTube title"
                    testID="youtube-title-input"
                    style={[
                      typography.body,
                      {
                        minHeight: touchTarget.minHeight,
                        backgroundColor: colors.tertiarySystemFill,
                        borderRadius: radius.sm,
                        borderCurve: 'continuous',
                        paddingHorizontal: spacing.md,
                        paddingVertical: spacing.sm,
                        color: colors.label,
                      },
                    ]}
                  />
                </View>

                <View style={{ gap: spacing.xs }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <ThemedText variant="subhead" color={colors.label}>
                      Description
                    </ThemedText>
                    <ThemedText
                      variant="caption1"
                      color={
                        form.readiness.youtubeDescriptionBytes > 5000
                          ? colors.destructive
                          : colors.secondaryLabel
                      }
                      tabularNums
                    >
                      {form.readiness.youtubeDescriptionBytes} / 5000 bytes
                    </ThemedText>
                  </View>
                  <TextInput
                    value={form.youtubeDescription}
                    onChangeText={form.setYoutubeDescription}
                    placeholder="Video description"
                    placeholderTextColor={colors.placeholderText}
                    multiline
                    textAlignVertical="top"
                    accessibilityLabel="YouTube description"
                    testID="youtube-description-input"
                    style={[
                      typography.body,
                      {
                        minHeight: 84,
                        backgroundColor: colors.tertiarySystemFill,
                        borderRadius: radius.sm,
                        borderCurve: 'continuous',
                        paddingHorizontal: spacing.md,
                        paddingVertical: spacing.sm,
                        color: colors.label,
                      },
                    ]}
                  />
                </View>

                <View style={{ gap: spacing.xs }}>
                  <ThemedText variant="subhead" color={colors.label}>
                    Visibility
                  </ThemedText>
                  <SegmentedControl
                    values={PRIVACY_LABELS}
                    selectedIndex={privacyIndex}
                    onChange={(event) => {
                      const next = PRIVACY_VALUES[event.nativeEvent.selectedSegmentIndex];
                      if (next) form.setYoutubePrivacy(next);
                    }}
                    accessibilityLabel="YouTube visibility"
                    testID="youtube-visibility-control"
                  />
                </View>

                <View style={{ gap: spacing.xs }}>
                  <View
                    style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <ThemedText variant="subhead" color={colors.label}>
                      Audience: Made for Kids
                    </ThemedText>
                    <ThemedText
                      variant="caption1"
                      color={form.youtubeMadeForKids === null ? colors.destructive : colors.secondaryLabel}
                    >
                      {form.youtubeMadeForKids === null ? 'Required' : 'Selected'}
                    </ThemedText>
                  </View>
                  <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    <Pressable
                      onPress={() => form.setYoutubeMadeForKids(true)}
                      testID="made-for-kids-yes"
                      accessibilityRole="radio"
                      accessibilityLabel="Yes, Made for Kids"
                      accessibilityState={{ selected: form.youtubeMadeForKids === true }}
                      style={({ pressed }) => ({
                        flex: 1,
                        minHeight: touchTarget.minHeight,
                        paddingHorizontal: spacing.md,
                        borderRadius: radius.full,
                        backgroundColor:
                          form.youtubeMadeForKids === true ? colors.accent : colors.tertiarySystemFill,
                        alignItems: 'center',
                        justifyContent: 'center',
                        opacity: pressed ? 0.75 : 1,
                      })}
                    >
                      <ThemedText
                        variant="subhead"
                        color={form.youtubeMadeForKids === true ? colors.onTint : colors.label}
                        style={{ fontWeight: '600' }}
                      >
                        Yes, Made for Kids
                      </ThemedText>
                    </Pressable>

                    <Pressable
                      onPress={() => form.setYoutubeMadeForKids(false)}
                      testID="made-for-kids-no"
                      accessibilityRole="radio"
                      accessibilityLabel="No, Not Made for Kids"
                      accessibilityState={{ selected: form.youtubeMadeForKids === false }}
                      style={({ pressed }) => ({
                        flex: 1,
                        minHeight: touchTarget.minHeight,
                        paddingHorizontal: spacing.md,
                        borderRadius: radius.full,
                        backgroundColor:
                          form.youtubeMadeForKids === false ? colors.accent : colors.tertiarySystemFill,
                        alignItems: 'center',
                        justifyContent: 'center',
                        opacity: pressed ? 0.75 : 1,
                      })}
                    >
                      <ThemedText
                        variant="subhead"
                        color={form.youtubeMadeForKids === false ? colors.onTint : colors.label}
                        style={{ fontWeight: '600' }}
                      >
                        No, Not Made for Kids
                      </ThemedText>
                    </Pressable>
                  </View>
                </View>

                <View
                  style={{
                    marginHorizontal: -spacing.base,
                    borderTopWidth: hairline,
                    borderTopColor: colors.separator,
                  }}
                >
                  <PickerRow
                    title="Category"
                    selectedValue={form.youtubeCategoryId}
                    options={CATEGORY_OPTIONS}
                    onValueChange={form.setYoutubeCategoryId}
                    testID="youtube-category-picker"
                  />
                </View>
              </View>
            ) : null}
          </GroupedSection>
        ) : null}

        {form.readiness.hasInstagram ? (
          <GroupedSection>
            <Pressable
              onPress={() => setInstagramExpanded((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel="Instagram settings"
              testID="instagram-details-toggle"
              accessibilityState={{ expanded: instagramExpanded }}
              style={{
                minHeight: touchTarget.minHeight,
                paddingHorizontal: spacing.base,
                paddingVertical: spacing.md,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: spacing.md,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1 }}>
                <PlatformIcon platform="instagram" />
                <View style={{ flex: 1 }}>
                  <ThemedText variant="headline">Instagram Reels</ThemedText>
                  <ThemedText variant="footnote">
                    {form.instagramShareToFeed ? 'Also share to Feed' : 'Reels tab only'}
                  </ThemedText>
                </View>
              </View>
              <AppIcon
                sf={instagramExpanded ? 'chevron.up' : 'chevron.down'}
                md={instagramExpanded ? 'expand_less' : 'expand_more'}
                size={16}
                color={colors.secondaryLabel}
              />
            </Pressable>

            {instagramExpanded ? (
              <View style={{ padding: spacing.base, gap: spacing.base }}>
                <View style={{ gap: spacing.xs }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: spacing.xs,
                    }}
                  >
                    <ThemedText variant="subhead" color={colors.label}>
                      Caption preview
                    </ThemedText>
                    <View style={{ flexDirection: 'row', gap: spacing.md }}>
                      <ThemedText
                        variant="caption1"
                        color={
                          form.readiness.instagramCaptionCount > 2200
                            ? colors.destructive
                            : colors.secondaryLabel
                        }
                        tabularNums
                      >
                        {form.readiness.instagramCaptionCount} / 2200 chars
                      </ThemedText>
                      <ThemedText
                        variant="caption1"
                        color={
                          form.readiness.instagramHashtagCount > 30
                            ? colors.destructive
                            : colors.secondaryLabel
                        }
                        tabularNums
                      >
                        {form.readiness.instagramHashtagCount} / 30 hashtags
                      </ThemedText>
                    </View>
                  </View>
                  <TextInput
                    value={form.instagramCaption}
                    onChangeText={form.setInstagramCaption}
                    placeholder="Instagram Reels caption"
                    placeholderTextColor={colors.placeholderText}
                    multiline
                    textAlignVertical="top"
                    accessibilityLabel="Instagram caption preview"
                    testID="instagram-caption-input"
                    style={[
                      typography.body,
                      {
                        minHeight: 84,
                        backgroundColor: colors.tertiarySystemFill,
                        borderRadius: radius.sm,
                        borderCurve: 'continuous',
                        paddingHorizontal: spacing.md,
                        paddingVertical: spacing.sm,
                        color: colors.label,
                      },
                    ]}
                  />
                </View>

                <View
                  style={{
                    marginHorizontal: -spacing.base,
                    borderTopWidth: hairline,
                    borderTopColor: colors.separator,
                  }}
                >
                  <SwitchRow
                    title="Share to Feed"
                    subtitle="Show this Reel on your profile grid and main feed."
                    value={form.instagramShareToFeed}
                    onValueChange={form.setInstagramShareToFeed}
                    testID="instagram-share-to-feed-switch"
                  />
                </View>
              </View>
            ) : null}
          </GroupedSection>
        ) : null}

        {form.readiness.errors.length > 0 || form.readiness.warnings.length > 0 ? (
          <GroupedSection title="Before you publish">
            {form.readiness.errors.map((issue) => (
              <View
                key={`err-${issue.code}`}
                style={{
                  padding: spacing.md,
                  paddingHorizontal: spacing.base,
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: spacing.sm,
                }}
              >
                <AppIcon
                  sf="circle.dashed"
                  md="radio_button_unchecked"
                  size={18}
                  color={palette.orange}
                  style={{ marginTop: 1 }}
                />
                <ThemedText variant="subhead" color={colors.label} style={{ flex: 1 }}>
                  {issue.message}
                </ThemedText>
              </View>
            ))}
            {form.readiness.warnings.map((issue) => (
              <View
                key={`warn-${issue.code}`}
                style={{
                  padding: spacing.md,
                  paddingHorizontal: spacing.base,
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: spacing.sm,
                }}
              >
                <AppIcon
                  sf="info.circle.fill"
                  md="info"
                  size={18}
                  color={palette.blue}
                  style={{ marginTop: 1 }}
                />
                <ThemedText variant="footnote" color={colors.secondaryLabel} style={{ flex: 1 }}>
                  {issue.message}
                </ThemedText>
              </View>
            ))}
          </GroupedSection>
        ) : null}

        <GroupedSection title="Rights & compliance">
          <Pressable
            onPress={() => form.setRightsConfirmed((prev) => !prev)}
            testID="rights-confirmation-checkbox"
            accessibilityRole="checkbox"
            accessibilityLabel={RIGHTS_CONFIRMATION_TEXT}
            accessibilityState={{ checked: form.rightsConfirmed }}
            style={({ pressed }) => ({
              minHeight: touchTarget.minHeight,
              padding: spacing.base,
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: spacing.md,
              backgroundColor: pressed ? colors.tertiarySystemFill : undefined,
            })}
          >
            <AppIcon
              sf={form.rightsConfirmed ? 'checkmark.square.fill' : 'square'}
              md={form.rightsConfirmed ? 'check_box' : 'check_box_outline_blank'}
              size={22}
              color={form.rightsConfirmed ? colors.accent : colors.tertiaryLabel}
              style={{ marginTop: 2 }}
            />
            <ThemedText variant="footnote" color={colors.label} style={{ flex: 1 }}>
              {RIGHTS_CONFIRMATION_TEXT}
            </ThemedText>
          </Pressable>

          {form.readiness.hasYouTube ? (
            <View style={{ padding: spacing.base, gap: spacing.sm }} testID="youtube-upload-notice">
              <ThemedText variant="caption1" color={colors.secondaryLabel}>
                {YOUTUBE_UPLOAD_NOTICE}
              </ThemedText>
              <View style={{ flexDirection: 'row', gap: spacing.base, flexWrap: 'wrap' }}>
                <Pressable
                  onPress={() => openExternalUrl(YOUTUBE_TERMS_URL)}
                  accessibilityRole="link"
                  accessibilityLabel="YouTube Terms of Service"
                  style={{ minHeight: touchTarget.minHeight, justifyContent: 'center' }}
                >
                  <ThemedText variant="footnote" color={colors.link}>
                    YouTube Terms of Service
                  </ThemedText>
                </Pressable>
                <Pressable
                  onPress={() => openExternalUrl(GOOGLE_PRIVACY_POLICY_URL)}
                  accessibilityRole="link"
                  accessibilityLabel="Google Privacy Policy"
                  style={{ minHeight: touchTarget.minHeight, justifyContent: 'center' }}
                >
                  <ThemedText variant="footnote" color={colors.link}>
                    Google Privacy Policy
                  </ThemedText>
                </Pressable>
              </View>
            </View>
          ) : null}
        </GroupedSection>

        {form.submitError ? (
          <View style={{ paddingHorizontal: spacing.xs }}>
            <ThemedText variant="footnote" color={colors.destructive} selectable>
              {form.submitError}
            </ThemedText>
          </View>
        ) : null}

        <PrimaryButton
          title={form.readiness.buttonLabel}
          onPress={() => setConfirmOpen(true)}
          disabled={!form.readiness.canPublish}
          loading={form.isSubmitting}
          size="lg"
          testID="publish-button"
        />
      </ScrollView>

      {/* RN Modal, not @expo/ui BottomSheet: RN buttons inside the native sheet received no touches on Android. */}
      <Modal
        visible={confirmOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => {
          if (!form.isSubmitting) setConfirmOpen(false);
        }}
      >
        <View style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}>
          <ScrollView
            contentContainerStyle={{
              padding: spacing.base,
              gap: spacing.base,
              paddingBottom: spacing.xl,
            }}
          >
            <View style={{ gap: spacing.xs }}>
              <ThemedText variant="title3">Confirm upload</ThemedText>
              <ThemedText variant="footnote">
                Review every destination account and metadata before starting uploads.
              </ThemedText>
            </View>

            <GroupedSection title={`Destinations (${confirmPayload.length})`}>
              {confirmPayload.map(({ account, metadata }) => {
                const handle = formatHandle(account.handle);
                return (
                  <View key={account.id} style={{ padding: spacing.base, gap: spacing.xs }}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                        flexWrap: 'wrap',
                      }}
                    >
                      <PlatformIcon platform={account.platform} size={18} />
                      <ThemedText variant="headline">{account.displayName}</ThemedText>
                      {handle ? <ThemedText variant="footnote">{handle}</ThemedText> : null}
                      {account.mode === 'demo' ? <DemoBadge /> : null}
                    </View>
                    {metadata.platform === 'youtube' ? (
                      <View style={{ gap: spacing.xxs, paddingLeft: spacing.xs }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                          <TagBadge
                            label={
                              PRIVACY_LABELS[PRIVACY_VALUES.indexOf(metadata.privacy)] ?? metadata.privacy
                            }
                            tone={
                              metadata.privacy === 'public'
                                ? 'success'
                                : metadata.privacy === 'private'
                                  ? 'warning'
                                  : 'accent'
                            }
                          />
                          <ThemedText
                            variant="footnote"
                            color={colors.label}
                            style={{ flex: 1 }}
                            numberOfLines={1}
                          >
                            {metadata.title}
                          </ThemedText>
                        </View>
                        <ThemedText variant="caption1">
                          Made for Kids: {metadata.madeForKids ? 'Yes' : 'No'} · Category:{' '}
                          {getYouTubeCategoryLabel(metadata.categoryId)}
                        </ThemedText>
                      </View>
                    ) : (
                      <View style={{ gap: spacing.xxs, paddingLeft: spacing.xs }}>
                        <ThemedText variant="footnote" color={colors.label} numberOfLines={2}>
                          Caption: {metadata.caption || '(empty)'}
                        </ThemedText>
                        <ThemedText variant="caption1">
                          Share to Feed: {metadata.shareToFeed ? 'Yes' : 'No'}
                        </ThemedText>
                      </View>
                    )}
                  </View>
                );
              })}
            </GroupedSection>

            {form.submitError ? (
              <ThemedText variant="footnote" color={colors.destructive} selectable>
                {form.submitError}
              </ThemedText>
            ) : null}

            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <PrimaryButton
                title="Cancel"
                variant="secondary"
                disabled={form.isSubmitting}
                onPress={() => setConfirmOpen(false)}
                style={{ flex: 1 }}
                testID="confirm-cancel-button"
              />
              <PrimaryButton
                title={form.readiness.buttonLabel}
                variant="primary"
                disabled={!form.readiness.canPublish || form.isSubmitting}
                loading={form.isSubmitting}
                onPress={handleConfirmUpload}
                style={{ flex: 1 }}
                testID="confirm-publish-button"
              />
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
