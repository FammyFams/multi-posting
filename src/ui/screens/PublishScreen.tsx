import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View, type ColorValue } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import { SegmentedControl } from '@expo/ui/community/segmented-control';
import type { YouTubePrivacy } from '@/core/types';
import { AccountAvatar } from '@/ui/components/AccountAvatar';
import { AppIcon } from '@/ui/components/AppIcon';
import { DestinationList } from '@/ui/components/DestinationList';
import { GroupedSection, PickerRow, SwitchRow } from '@/ui/components/GroupedSection';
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
  groupColor,
  hairline,
  palette,
  radius,
  spacing,
  touchTarget,
  typography,
} from '@/ui/theme';

const PRIVACY_VALUES: readonly YouTubePrivacy[] = ['private', 'unlisted', 'public'];
const PRIVACY_LABELS = ['Private', 'Unlisted', 'Public'];

const CATEGORY_OPTIONS = YOUTUBE_CATEGORIES.map((c) => ({ label: c.label, value: c.id }));

// Asked on the confirm sheet, so it never blocks the Publish tap.
const ASKED_ON_CONFIRM = new Set(['yt_made_for_kids_required']);
// Errors that are fixed inside Options, so Options opens when one shows up.
const FIXED_IN_OPTIONS = /^(yt_title_length|yt_title_chars|yt_description|ig_)/;

const inputStyle = [
  typography.body,
  {
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.tertiarySystemFill,
    borderRadius: radius.sm,
    borderCurve: 'continuous' as const,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.label,
  },
];

function openExternalUrl(url: string) {
  void WebBrowser.openBrowserAsync(url);
}

function ChoiceButton({
  label,
  selected,
  onPress,
  testID,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: touchTarget.minHeight,
        borderRadius: radius.full,
        backgroundColor: selected ? colors.accent : colors.tertiarySystemFill,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <ThemedText
        variant="subhead"
        color={selected ? colors.onTint : colors.label}
        style={{ fontWeight: '600' }}
      >
        {label}
      </ThemedText>
    </Pressable>
  );
}

function Chip({
  label,
  selected,
  tint,
  onPress,
  onLongPress,
  testID,
  accessibilityLabel,
  accessibilityHint,
}: {
  label: string;
  selected: boolean;
  tint: ColorValue;
  onPress: () => void;
  onLongPress?: () => void;
  testID?: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => ({
        minHeight: touchTarget.minHeight,
        paddingHorizontal: spacing.md,
        borderRadius: radius.full,
        backgroundColor: selected ? tint : colors.tertiarySystemFill,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      {selected ? <AppIcon sf="checkmark" md="check" size={14} color={colors.onTint} weight="bold" /> : null}
      <ThemedText
        variant="subhead"
        color={selected ? colors.onTint : colors.label}
        style={{ fontWeight: '600' }}
      >
        {label}
      </ThemedText>
    </Pressable>
  );
}

function AddChip({
  label,
  accessibilityLabel,
  onPress,
  testID,
}: {
  label?: string;
  accessibilityLabel: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => ({
        minHeight: touchTarget.minHeight,
        minWidth: touchTarget.minHeight,
        paddingHorizontal: spacing.md,
        borderRadius: radius.full,
        backgroundColor: colors.tertiarySystemFill,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.xs,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <AppIcon sf="plus" md="add" size={14} color={colors.accent} weight="bold" />
      {label ? (
        <ThemedText variant="subhead" color={colors.accent} style={{ fontWeight: '600' }}>
          {label}
        </ThemedText>
      ) : null}
    </Pressable>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: spacing.xs }}>
      <ThemedText variant="subhead" color={colors.label}>
        {label}
      </ThemedText>
      {children}
      {error ? (
        <ThemedText variant="caption1" color={colors.destructive}>
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

export function PublishScreen() {
  const form = usePublishForm();
  const insets = useSafeAreaInsets();
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [showIssues, setShowIssues] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (form.loading) {
    return <LoadingView />;
  }

  if (form.loadError) {
    return <ErrorView message={form.loadError} onRetry={form.reload} />;
  }

  const { readiness } = form;
  const privacyIndex = Math.max(0, PRIVACY_VALUES.indexOf(form.youtubePrivacy));
  const activeCount = form.availableAccounts.filter((a) => !form.deselectedAccountIds.has(a.id)).length;
  const confirmPayload = confirmOpen ? form.buildDestinationPayload() : [];

  const blockingErrors = readiness.errors.filter((e) => !ASKED_ON_CONFIRM.has(e.code));
  const issues = [
    ...(form.video ? [] : ['Pick a video.']),
    ...(activeCount === 0 ? ['Pick a group.'] : []),
    ...blockingErrors.map((e) => (e.code === 'yt_title_required' ? 'Add a caption.' : e.message)),
  ];

  const handlePublish = () => {
    if (issues.length > 0) {
      setShowIssues(true);
      if (blockingErrors.some((e) => FIXED_IN_OPTIONS.test(e.code))) setOptionsOpen(true);
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmUpload = async () => {
    const job = await form.submitPublish();
    if (job) {
      setConfirmOpen(false);
      setShowIssues(false);
      router.navigate('/history');
    }
  };

  const overLimit = (count: number, max: number, label: string) =>
    count > max ? `${count} / ${max} ${label}` : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: spacing.base,
          // No header here. iOS insets the status bar itself (contentInsetAdjustmentBehavior); Android does not.
          paddingTop: process.env.EXPO_OS === 'android' ? insets.top + spacing.base : spacing.base,
          gap: spacing.lg,
          paddingBottom: spacing.xxl,
        }}
      >
        <View style={{ gap: spacing.sm }}>
          <GroupedSection>
            <VideoPreviewCard
              video={form.video}
              loading={form.loading}
              onChooseVideo={form.chooseVideo}
              accessLimited={form.mediaAccess === 'limited'}
              onManageLimitedAccess={form.presentLimitedPicker}
              accessDenied={form.mediaAccess === 'none' || form.mediaAccess === 'undetermined'}
              onRequestAccess={form.requestMediaAccess}
            >
              <TextInput
                value={form.caption}
                onChangeText={form.setCaption}
                placeholder="Write a caption…"
                placeholderTextColor={colors.placeholderText}
                multiline
                textAlignVertical="top"
                accessibilityLabel="Caption"
                testID="shared-caption-input"
                style={[typography.body, { flex: 1, minHeight: 120, color: colors.label, paddingTop: 0 }]}
              />
              {form.hashtags.length > 0 ? (
                <ThemedText variant="subhead" color={colors.accent} testID="caption-hashtags">
                  {form.hashtags.map((tag) => `#${tag}`).join(' ')}
                </ThemedText>
              ) : null}
            </VideoPreviewCard>
          </GroupedSection>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {form.templates.map((template) => (
              <Chip
                key={template.id}
                label={template.name}
                selected={form.selectedTemplateId === template.id}
                tint={colors.accent}
                onPress={() => form.applyTemplate(template)}
                onLongPress={() =>
                  router.push({ pathname: '/template-editor', params: { templateId: template.id } })
                }
                testID={`template-chip-${template.id}`}
                accessibilityLabel={`${template.name} template`}
                accessibilityHint="Long press to edit"
              />
            ))}
            <AddChip
              label={form.templates.length === 0 ? 'Template' : undefined}
              accessibilityLabel="New template"
              onPress={() => router.push('/template-editor')}
              testID="new-template-chip"
            />
          </View>
        </View>

        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {form.groups.map((group) => (
              <Chip
                key={group.id}
                label={group.name}
                selected={form.selectedGroupIds.includes(group.id)}
                tint={groupColor(group.id)}
                onPress={() => form.toggleGroup(group.id)}
                testID={`group-chip-${group.id}`}
                accessibilityLabel={`${group.name}, ${group.memberAccountIds.length} accounts`}
              />
            ))}
            <AddChip
              label={form.groups.length === 0 ? 'New Group' : undefined}
              accessibilityLabel="New group"
              onPress={() => router.push('/group-editor')}
            />
          </View>

          <DestinationList
            availableAccounts={form.availableAccounts}
            deselectedAccountIds={form.deselectedAccountIds}
            blockedAccounts={form.blockedAccounts}
            existingDestinations={form.existingDestinations}
            onToggleAccount={form.toggleAccount}
            onReauthorize={form.reauthorizeAccount}
            reauthorizingAccountId={form.reauthorizingAccountId}
          />
        </View>

        {readiness.hasYouTube || readiness.hasInstagram ? (
          <GroupedSection>
            <Pressable
              onPress={() => setOptionsOpen((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel="Options"
              testID="options-toggle"
              accessibilityState={{ expanded: optionsOpen }}
              style={{
                minHeight: touchTarget.minHeight,
                paddingHorizontal: spacing.base,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <ThemedText variant="body">Options</ThemedText>
              <AppIcon
                sf={optionsOpen ? 'chevron.up' : 'chevron.down'}
                md={optionsOpen ? 'expand_less' : 'expand_more'}
                size={16}
                color={colors.secondaryLabel}
              />
            </Pressable>

            {optionsOpen && readiness.hasYouTube ? (
              <View style={{ padding: spacing.base, gap: spacing.base }}>
                <ThemedText variant="headline">YouTube</ThemedText>
                <Field label="Title" error={overLimit(readiness.youtubeTitleCount, 100, 'characters')}>
                  <TextInput
                    value={form.youtubeTitle}
                    onChangeText={form.setYoutubeTitle}
                    placeholderTextColor={colors.placeholderText}
                    accessibilityLabel="YouTube title"
                    testID="youtube-title-input"
                    style={inputStyle}
                  />
                </Field>
                <Field
                  label="Description"
                  error={overLimit(readiness.youtubeDescriptionBytes, 5000, 'bytes')}
                >
                  <TextInput
                    value={form.youtubeDescription}
                    onChangeText={form.setYoutubeDescription}
                    multiline
                    textAlignVertical="top"
                    accessibilityLabel="YouTube description"
                    testID="youtube-description-input"
                    style={[inputStyle, { minHeight: 84 }]}
                  />
                </Field>
                <Field label="Visibility">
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
                </Field>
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

            {optionsOpen && readiness.hasInstagram ? (
              <View
                style={{
                  padding: spacing.base,
                  gap: spacing.base,
                  borderTopWidth: readiness.hasYouTube ? hairline : 0,
                  borderTopColor: colors.separator,
                }}
              >
                <ThemedText variant="headline">Instagram</ThemedText>
                <Field
                  label="Caption"
                  error={
                    overLimit(readiness.instagramCaptionCount, 2200, 'characters') ??
                    overLimit(readiness.instagramHashtagCount, 30, 'hashtags')
                  }
                >
                  <TextInput
                    value={form.instagramCaption}
                    onChangeText={form.setInstagramCaption}
                    multiline
                    textAlignVertical="top"
                    accessibilityLabel="Instagram caption"
                    testID="instagram-caption-input"
                    style={[inputStyle, { minHeight: 84 }]}
                  />
                </Field>
                <View
                  style={{
                    marginHorizontal: -spacing.base,
                    borderTopWidth: hairline,
                    borderTopColor: colors.separator,
                  }}
                >
                  <SwitchRow
                    title="Share to Feed"
                    value={form.instagramShareToFeed}
                    onValueChange={form.setInstagramShareToFeed}
                    testID="instagram-share-to-feed-switch"
                  />
                </View>
              </View>
            ) : null}
          </GroupedSection>
        ) : null}

        {showIssues && issues.length > 0 ? (
          <View style={{ gap: spacing.xs, paddingHorizontal: spacing.xs }} testID="publish-issues">
            {issues.map((message) => (
              <ThemedText key={message} variant="subhead" color={colors.destructive} selectable>
                {message}
              </ThemedText>
            ))}
          </View>
        ) : null}

        {form.submitError ? (
          <ThemedText
            variant="subhead"
            color={colors.destructive}
            selectable
            style={{ paddingHorizontal: spacing.xs }}
          >
            {form.submitError}
          </ThemedText>
        ) : null}

        <PrimaryButton
          title="Publish"
          onPress={handlePublish}
          disabled={form.isSubmitting}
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
            contentContainerStyle={{ padding: spacing.base, gap: spacing.lg, paddingBottom: spacing.xl }}
          >
            <ThemedText variant="title3">
              {confirmPayload.length === 1
                ? 'Post to 1 account'
                : `Post to ${confirmPayload.length} accounts`}
            </ThemedText>

            <GroupedSection>
              {confirmPayload.map(({ account, metadata }) => (
                <View
                  key={account.id}
                  style={{
                    paddingHorizontal: spacing.base,
                    paddingVertical: spacing.md,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                  }}
                >
                  <AccountAvatar
                    avatarUrl={account.avatarUrl}
                    displayName={account.displayName}
                    platform={account.platform}
                    size={32}
                  />
                  <ThemedText variant="body" style={{ flex: 1 }} numberOfLines={1}>
                    {account.displayName}
                  </ThemedText>
                  {account.mode === 'demo' ? <DemoBadge /> : null}
                  {metadata.platform === 'youtube' ? (
                    <TagBadge
                      label={PRIVACY_LABELS[PRIVACY_VALUES.indexOf(metadata.privacy)] ?? metadata.privacy}
                      tone={
                        metadata.privacy === 'public'
                          ? 'success'
                          : metadata.privacy === 'private'
                            ? 'warning'
                            : 'accent'
                      }
                    />
                  ) : null}
                </View>
              ))}
            </GroupedSection>

            {readiness.warnings.map((issue) => (
              <ThemedText key={issue.code} variant="footnote" color={palette.orange}>
                {issue.message}
              </ThemedText>
            ))}

            {readiness.hasYouTube ? (
              <View style={{ gap: spacing.sm }}>
                <ThemedText variant="subhead" color={colors.label}>
                  Made for kids?
                </ThemedText>
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <ChoiceButton
                    label="Yes"
                    selected={form.youtubeMadeForKids === true}
                    onPress={() => form.setYoutubeMadeForKids(true)}
                    testID="made-for-kids-yes"
                  />
                  <ChoiceButton
                    label="No"
                    selected={form.youtubeMadeForKids === false}
                    onPress={() => form.setYoutubeMadeForKids(false)}
                    testID="made-for-kids-no"
                  />
                </View>
              </View>
            ) : null}

            <Pressable
              onPress={() => form.setRightsConfirmed((prev) => !prev)}
              testID="rights-confirmation-checkbox"
              accessibilityRole="checkbox"
              accessibilityLabel={RIGHTS_CONFIRMATION_TEXT}
              accessibilityState={{ checked: form.rightsConfirmed }}
              style={{
                minHeight: touchTarget.minHeight,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
              }}
            >
              <AppIcon
                sf={form.rightsConfirmed ? 'checkmark.square.fill' : 'square'}
                md={form.rightsConfirmed ? 'check_box' : 'check_box_outline_blank'}
                size={22}
                color={form.rightsConfirmed ? colors.accent : colors.tertiaryLabel}
              />
              <ThemedText variant="subhead" color={colors.label} style={{ flex: 1 }}>
                {RIGHTS_CONFIRMATION_TEXT}
              </ThemedText>
            </Pressable>

            {form.submitError ? (
              <ThemedText variant="subhead" color={colors.destructive} selectable>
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
                title="Upload"
                variant="primary"
                disabled={!readiness.canPublish || form.isSubmitting}
                loading={form.isSubmitting}
                onPress={handleConfirmUpload}
                style={{ flex: 1 }}
                testID="confirm-publish-button"
              />
            </View>

            {readiness.hasYouTube ? (
              <View style={{ gap: spacing.xs }} testID="youtube-upload-notice">
                <ThemedText variant="caption1" color={colors.secondaryLabel}>
                  {YOUTUBE_UPLOAD_NOTICE}
                </ThemedText>
                <View style={{ flexDirection: 'row', gap: spacing.base, flexWrap: 'wrap' }}>
                  <Pressable
                    onPress={() => openExternalUrl(YOUTUBE_TERMS_URL)}
                    accessibilityRole="link"
                    style={{ minHeight: touchTarget.minHeight, justifyContent: 'center' }}
                  >
                    <ThemedText variant="caption1" color={colors.link}>
                      YouTube Terms
                    </ThemedText>
                  </Pressable>
                  <Pressable
                    onPress={() => openExternalUrl(GOOGLE_PRIVACY_POLICY_URL)}
                    accessibilityRole="link"
                    style={{ minHeight: touchTarget.minHeight, justifyContent: 'center' }}
                  >
                    <ThemedText variant="caption1" color={colors.link}>
                      Google Privacy Policy
                    </ThemedText>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
