import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SegmentedControl } from '@expo/ui/community/segmented-control';
import type { AccountGroup, ConnectedAccount, GroupDefaults, YouTubePrivacy } from '@/core/types';
import { AccountAvatar } from '@/ui/components/AccountAvatar';
import { AppIcon } from '@/ui/components/AppIcon';
import { GroupedSection, PickerRow, SwitchRow } from '@/ui/components/GroupedSection';
import { PlatformIcon } from '@/ui/components/PlatformIcon';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { ErrorView, LoadingView } from '@/ui/components/StateView';
import { DemoBadge } from '@/ui/components/StatusChip';
import { ThemedText } from '@/ui/components/ThemedText';
import { useGroups } from '@/ui/hooks/useGroups';
import { YOUTUBE_CATEGORIES, colors, radius, spacing, touchTarget, typography } from '@/ui/theme';
import { extractErrorMessage, formatHandle, parseHashtagsInput, parseTagsInput } from '@/ui/utils/format';

const PRIVACY_VALUES: readonly YouTubePrivacy[] = ['private', 'unlisted', 'public'];
const PRIVACY_LABELS = ['Private', 'Unlisted', 'Public'];
const CATEGORY_OPTIONS = YOUTUBE_CATEGORIES.map((c) => ({ label: c.label, value: c.id }));

interface GroupEditorFormProps {
  existing: AccountGroup | null;
  accounts: readonly ConnectedAccount[];
  initialDefaults: GroupDefaults;
  onCreate: (name: string, memberIds: string[], defaults: GroupDefaults) => Promise<AccountGroup>;
  onSave: (groupId: string, name: string, memberIds: string[], defaults: GroupDefaults) => Promise<void>;
  onRemove: (groupId: string) => Promise<void>;
}

function GroupEditorForm({
  existing,
  accounts,
  initialDefaults,
  onCreate,
  onSave,
  onRemove,
}: GroupEditorFormProps) {
  const isEditing = existing !== null;

  const [name, setName] = useState(() => existing?.name ?? '');
  const [memberIds, setMemberIds] = useState<string[]>(() =>
    existing ? [...existing.memberAccountIds] : [],
  );
  const [hashtagsText, setHashtagsText] = useState(() =>
    initialDefaults.hashtags.map((h) => `#${h}`).join(' '),
  );
  const [ytTitleTemplate, setYtTitleTemplate] = useState(() => initialDefaults.youtube.titleTemplate);
  const [ytDescriptionTemplate, setYtDescriptionTemplate] = useState(
    () => initialDefaults.youtube.descriptionTemplate,
  );
  const [ytPrivacy, setYtPrivacy] = useState<YouTubePrivacy>(() => initialDefaults.youtube.privacy);
  const [ytMadeForKids, setYtMadeForKids] = useState(() => initialDefaults.youtube.madeForKids);
  const [ytCategoryId, setYtCategoryId] = useState(() => initialDefaults.youtube.categoryId);
  const [ytTagsText, setYtTagsText] = useState(() => initialDefaults.youtube.tags.join(', '));
  const [igCaptionTemplate, setIgCaptionTemplate] = useState(() => initialDefaults.instagram.captionTemplate);
  const [igShareToFeed, setIgShareToFeed] = useState(() => initialDefaults.instagram.shareToFeed);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const toggleMember = (accountId: string) => {
    setMemberIds((prev) =>
      prev.includes(accountId) ? prev.filter((id) => id !== accountId) : [...prev, accountId],
    );
  };

  const handleSave = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setSaveError('Enter a group name.');
      return;
    }

    setSaving(true);
    setSaveError(null);
    const defaults: GroupDefaults = {
      hashtags: parseHashtagsInput(hashtagsText),
      youtube: {
        titleTemplate: ytTitleTemplate,
        descriptionTemplate: ytDescriptionTemplate,
        privacy: ytPrivacy,
        madeForKids: ytMadeForKids,
        categoryId: ytCategoryId,
        tags: parseTagsInput(ytTagsText),
      },
      instagram: {
        captionTemplate: igCaptionTemplate,
        shareToFeed: igShareToFeed,
      },
    };

    try {
      if (isEditing && existing) {
        await onSave(existing.id, trimmedName, memberIds, defaults);
      } else {
        await onCreate(trimmedName, memberIds, defaults);
      }
      router.back();
    } catch (err) {
      setSaveError(extractErrorMessage(err, 'Could not save group.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!existing) return;
    Alert.alert(`Delete "${existing.name}"?`, 'Connected accounts will not be disconnected.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void onRemove(existing.id)
            .then(() => router.back())
            .catch((err: unknown) => setSaveError(extractErrorMessage(err, 'Could not delete group.')));
        },
      },
    ]);
  };

  const privacyIndex = Math.max(0, PRIVACY_VALUES.indexOf(ytPrivacy));

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}
      contentContainerStyle={{
        padding: spacing.base,
        gap: spacing.lg,
        paddingBottom: spacing.xxl,
      }}
    >
      <GroupedSection title="Group name">
        <View style={{ padding: spacing.md }}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. Main Channels"
            placeholderTextColor={colors.placeholderText}
            accessibilityLabel="Group name"
            testID="group-name-input"
            style={[typography.body, { minHeight: touchTarget.minHeight, color: colors.label }]}
          />
        </View>
      </GroupedSection>

      <GroupedSection
        title={`Members (${memberIds.length} selected)`}
        footer="An account can belong to multiple groups. Overlapping selections are automatically deduplicated when publishing."
      >
        {accounts.length === 0 ? (
          <View style={{ padding: spacing.base }}>
            <ThemedText variant="footnote">
              No connected accounts yet. Connect accounts from the Accounts tab.
            </ThemedText>
          </View>
        ) : (
          accounts.map((account) => {
            const checked = memberIds.includes(account.id);
            const handle = formatHandle(account.handle);
            return (
              <Pressable
                key={account.id}
                onPress={() => toggleMember(account.id)}
                accessibilityRole="checkbox"
                accessibilityLabel={`${account.displayName}${handle ? ` ${handle}` : ''}`}
                accessibilityState={{ checked }}
                style={({ pressed }) => ({
                  minHeight: touchTarget.minHeight,
                  paddingHorizontal: spacing.base,
                  paddingVertical: spacing.md,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  backgroundColor: pressed ? colors.tertiarySystemFill : undefined,
                })}
              >
                <AppIcon
                  sf={checked ? 'checkmark.circle.fill' : 'circle'}
                  md={checked ? 'check_box' : 'check_box_outline_blank'}
                  size={22}
                  color={checked ? colors.accent : colors.tertiaryLabel}
                />
                <AccountAvatar avatarUrl={account.avatarUrl} displayName={account.displayName} size={32} />
                <PlatformIcon platform={account.platform} size={18} />
                <View style={{ flex: 1, gap: spacing.xxs }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.sm,
                      flexWrap: 'wrap',
                    }}
                  >
                    <ThemedText variant="body">{account.displayName}</ThemedText>
                    {account.mode === 'demo' ? <DemoBadge /> : null}
                  </View>
                  {handle ? <ThemedText variant="footnote">{handle}</ThemedText> : null}
                </View>
              </Pressable>
            );
          })
        )}
      </GroupedSection>

      <GroupedSection
        title="Default hashtags"
        footer="Separated by spaces or commas. Available as {hashtags} in caption and description templates."
      >
        <View style={{ padding: spacing.md }}>
          <TextInput
            value={hashtagsText}
            onChangeText={setHashtagsText}
            placeholder="#shorts #reels"
            placeholderTextColor={colors.placeholderText}
            autoCapitalize="none"
            accessibilityLabel="Default hashtags"
            style={[typography.body, { minHeight: touchTarget.minHeight, color: colors.label }]}
          />
        </View>
      </GroupedSection>

      <GroupedSection
        title="YouTube defaults"
        footer="Template tokens: {caption}, {caption_first_line}, {hashtags}, {date}."
      >
        <View style={{ padding: spacing.base, gap: spacing.base }}>
          <View style={{ gap: spacing.xs }}>
            <ThemedText variant="subhead" color={colors.label}>
              Title template
            </ThemedText>
            <TextInput
              value={ytTitleTemplate}
              onChangeText={setYtTitleTemplate}
              placeholder="{caption_first_line}"
              placeholderTextColor={colors.placeholderText}
              accessibilityLabel="YouTube title template"
              style={[
                typography.body,
                {
                  minHeight: touchTarget.minHeight,
                  backgroundColor: colors.tertiarySystemFill,
                  borderRadius: radius.sm,
                  borderCurve: 'continuous',
                  paddingHorizontal: spacing.md,
                  color: colors.label,
                },
              ]}
            />
          </View>

          <View style={{ gap: spacing.xs }}>
            <ThemedText variant="subhead" color={colors.label}>
              Description template
            </ThemedText>
            <TextInput
              value={ytDescriptionTemplate}
              onChangeText={setYtDescriptionTemplate}
              placeholder="{caption}\n\n{hashtags}"
              placeholderTextColor={colors.placeholderText}
              multiline
              textAlignVertical="top"
              accessibilityLabel="YouTube description template"
              style={[
                typography.body,
                {
                  minHeight: 76,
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
              Default visibility
            </ThemedText>
            <SegmentedControl
              values={PRIVACY_LABELS}
              selectedIndex={privacyIndex}
              onChange={(event) => {
                const next = PRIVACY_VALUES[event.nativeEvent.selectedSegmentIndex];
                if (next) setYtPrivacy(next);
              }}
              accessibilityLabel="Default YouTube visibility"
            />
          </View>

          <View style={{ gap: spacing.xs }}>
            <ThemedText variant="subhead" color={colors.label}>
              Default tags (comma separated)
            </ThemedText>
            <TextInput
              value={ytTagsText}
              onChangeText={setYtTagsText}
              placeholder="gaming, highlights"
              placeholderTextColor={colors.placeholderText}
              accessibilityLabel="YouTube default tags"
              style={[
                typography.body,
                {
                  minHeight: touchTarget.minHeight,
                  backgroundColor: colors.tertiarySystemFill,
                  borderRadius: radius.sm,
                  borderCurve: 'continuous',
                  paddingHorizontal: spacing.md,
                  color: colors.label,
                },
              ]}
            />
          </View>
        </View>

        <SwitchRow
          title="Made for Kids default"
          subtitle="Saved with group defaults. You still confirm audience on Publish."
          value={ytMadeForKids}
          onValueChange={setYtMadeForKids}
        />

        <PickerRow
          title="Category"
          selectedValue={ytCategoryId}
          options={CATEGORY_OPTIONS}
          onValueChange={setYtCategoryId}
        />
      </GroupedSection>

      <GroupedSection title="Instagram defaults">
        <View style={{ padding: spacing.base, gap: spacing.xs }}>
          <ThemedText variant="subhead" color={colors.label}>
            Caption template
          </ThemedText>
          <TextInput
            value={igCaptionTemplate}
            onChangeText={setIgCaptionTemplate}
            placeholder="{caption}\n\n{hashtags}"
            placeholderTextColor={colors.placeholderText}
            multiline
            textAlignVertical="top"
            accessibilityLabel="Instagram caption template"
            style={[
              typography.body,
              {
                minHeight: 76,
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

        <SwitchRow title="Share to Feed" value={igShareToFeed} onValueChange={setIgShareToFeed} />
      </GroupedSection>

      {saveError ? (
        <ThemedText variant="footnote" color={colors.destructive} selectable>
          {saveError}
        </ThemedText>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <PrimaryButton
          title={isEditing ? 'Save Changes' : 'Create Group'}
          onPress={handleSave}
          loading={saving}
          disabled={name.trim().length === 0 || saving}
          size="lg"
          testID="save-group-button"
        />
        <PrimaryButton title="Cancel" variant="secondary" disabled={saving} onPress={() => router.back()} />
        {isEditing ? (
          <PrimaryButton
            title="Delete Group"
            variant="destructive"
            disabled={saving}
            onPress={handleDelete}
          />
        ) : null}
      </View>
    </ScrollView>
  );
}

export function GroupEditorScreen() {
  const { groupId } = useLocalSearchParams<{ groupId?: string }>();
  const {
    loading,
    error,
    groups,
    accounts,
    reload,
    createGroup,
    saveGroup,
    removeGroup,
    defaultGroupDefaults,
  } = useGroups();

  if (loading) {
    return <LoadingView label="Loading group..." />;
  }

  if (error) {
    return <ErrorView message={error} onRetry={reload} />;
  }

  const existing = groupId ? (groups.find((g) => g.id === groupId) ?? null) : null;

  if (groupId && !existing) {
    return (
      <ErrorView
        title="Group not found"
        message="This group may have been deleted."
        retryLabel="Close"
        onRetry={() => router.back()}
      />
    );
  }

  return (
    <GroupEditorForm
      key={existing?.id ?? 'new'}
      existing={existing}
      accounts={accounts}
      initialDefaults={existing?.defaults ?? defaultGroupDefaults()}
      onCreate={createGroup}
      onSave={saveGroup}
      onRemove={removeGroup}
    />
  );
}
