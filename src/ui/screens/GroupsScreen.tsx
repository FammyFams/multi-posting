import React from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import type { AccountGroup, ConnectedAccount } from '@/core/types';
import { AccountAvatar } from '@/ui/components/AccountAvatar';
import { GroupedRow, GroupedSection } from '@/ui/components/GroupedSection';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { EmptyView, ErrorView, LoadingView } from '@/ui/components/StateView';
import { ThemedText } from '@/ui/components/ThemedText';
import { useGroups } from '@/ui/hooks/useGroups';
import { colors, radius, spacing } from '@/ui/theme';

function GroupAvatarStack({
  memberIds,
  accountsById,
}: {
  memberIds: readonly string[];
  accountsById: ReadonlyMap<string, ConnectedAccount>;
}) {
  const members = memberIds
    .map((id) => accountsById.get(id))
    .filter((a): a is ConnectedAccount => a !== undefined)
    .slice(0, 3);

  if (members.length === 0) {
    return null;
  }

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {members.map((member, idx) => (
        <View
          key={member.id}
          style={{
            marginLeft: idx === 0 ? 0 : -10,
            borderRadius: radius.full,
            borderWidth: 2,
            borderColor: colors.secondarySystemGroupedBackground,
          }}
        >
          <AccountAvatar avatarUrl={member.avatarUrl} displayName={member.displayName} size={28} />
        </View>
      ))}
    </View>
  );
}

export function GroupsScreen() {
  const { loading, error, groups, accounts, reload, removeGroup } = useGroups();

  if (loading) {
    return <LoadingView label="Loading groups..." />;
  }

  if (error) {
    return <ErrorView message={error} onRetry={reload} />;
  }

  const accountsById = new Map(accounts.map((a) => [a.id, a]));

  const confirmDelete = (group: AccountGroup) => {
    Alert.alert(
      `Delete "${group.name}"?`,
      'Connected accounts will stay connected, but this group and its default templates will be removed.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void removeGroup(group.id);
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
      {groups.length === 0 ? (
        <GroupedSection>
          <EmptyView
            sf="rectangle.stack"
            md="workspaces"
            title="No groups yet"
            message="Group your YouTube channels and Instagram accounts to publish to multiple destinations with shared defaults."
            actionTitle="Create Group"
            onAction={() => router.push('/group-editor')}
          />
        </GroupedSection>
      ) : (
        <>
          <GroupedSection
            title={`Account groups (${groups.length})`}
            footer="Tap a group to edit its name, members, and default templates. An account can belong to multiple groups."
          >
            {groups.map((group) => {
              const memberCount = group.memberAccountIds.length;
              const subtitle = `${memberCount} ${memberCount === 1 ? 'account' : 'accounts'} · YouTube ${group.defaults.youtube.privacy} · ${group.defaults.hashtags.length} hashtags`;
              return (
                <GroupedRow
                  key={group.id}
                  title={group.name}
                  subtitle={subtitle}
                  leading={
                    <GroupAvatarStack memberIds={group.memberAccountIds} accountsById={accountsById} />
                  }
                  trailing={
                    <PrimaryButton
                      title="Delete"
                      variant="plain"
                      size="sm"
                      onPress={() => confirmDelete(group)}
                      accessibilityLabel={`Delete group ${group.name}`}
                    />
                  }
                  chevron
                  onPress={() => router.push({ pathname: '/group-editor', params: { groupId: group.id } })}
                  testID={`group-row-${group.id}`}
                />
              );
            })}
          </GroupedSection>

          <PrimaryButton
            title="New Group"
            onPress={() => router.push('/group-editor')}
            testID="new-group-button"
          />
        </>
      )}

      {accounts.length === 0 ? (
        <ThemedText
          variant="footnote"
          color={colors.secondaryLabel}
          style={{ paddingHorizontal: spacing.base }}
        >
          Tip: Connect YouTube or Instagram accounts on the Accounts tab to add members to your groups.
        </ThemedText>
      ) : null}
    </ScrollView>
  );
}
