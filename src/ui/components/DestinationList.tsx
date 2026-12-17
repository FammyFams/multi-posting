import React from 'react';
import { Pressable, View } from 'react-native';
import type { AuthStatus, ConnectedAccount, PublishDestination } from '@/core/types';
import { AccountAvatar } from '@/ui/components/AccountAvatar';
import { AppIcon } from '@/ui/components/AppIcon';
import { GroupedSection } from '@/ui/components/GroupedSection';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { AuthStatusChip, DemoBadge } from '@/ui/components/StatusChip';
import { ThemedText } from '@/ui/components/ThemedText';
import { colors, spacing, touchTarget } from '@/ui/theme';
import { formatHandle, formatTimestamp } from '@/ui/utils/format';

export interface BlockedDestinationItem {
  account: ConnectedAccount;
  reason: Exclude<AuthStatus, 'ok'>;
}

export interface DestinationListProps {
  /** Deduplicated OK accounts resolved from the selected groups (including currently deselected ones so users can toggle them back on). */
  availableAccounts: readonly ConnectedAccount[];
  deselectedAccountIds: ReadonlySet<string>;
  blockedAccounts: readonly BlockedDestinationItem[];
  existingDestinations: readonly PublishDestination[];
  onToggleAccount: (accountId: string) => void;
  onReauthorize: (accountId: string) => void;
  reauthorizingAccountId?: string | null;
}

export function DestinationList({
  availableAccounts,
  deselectedAccountIds,
  blockedAccounts,
  existingDestinations,
  onToggleAccount,
  onReauthorize,
  reauthorizingAccountId = null,
}: DestinationListProps) {
  const existingByAccountId = new Map<string, PublishDestination>();
  for (const dest of existingDestinations) {
    existingByAccountId.set(dest.accountId, dest);
  }

  const activeCount = availableAccounts.filter((a) => !deselectedAccountIds.has(a.id)).length;

  if (availableAccounts.length === 0 && blockedAccounts.length === 0) {
    return (
      <GroupedSection title="Destinations">
        <View style={{ padding: spacing.base, gap: spacing.xs }}>
          <ThemedText variant="subhead">No destinations selected</ThemedText>
          <ThemedText variant="footnote">
            Select one or more groups above to resolve destination accounts.
          </ThemedText>
        </View>
      </GroupedSection>
    );
  }

  const duplicateWarnings = availableAccounts
    .filter((account) => !deselectedAccountIds.has(account.id) && existingByAccountId.has(account.id))
    .map((account) => ({
      account,
      existing: existingByAccountId.get(account.id)!,
    }));

  return (
    <View style={{ gap: spacing.md }}>
      <GroupedSection
        title={`Destinations (${activeCount} active)`}
        footer="Accounts shared across multiple selected groups appear once."
      >
        {availableAccounts.map((account) => {
          const isSelected = !deselectedAccountIds.has(account.id);
          const handle = formatHandle(account.handle);
          const hasDuplicate = existingByAccountId.has(account.id);

          return (
            <Pressable
              key={account.id}
              onPress={() => onToggleAccount(account.id)}
              testID={`destination-row-${account.id}`}
              accessibilityRole="checkbox"
              accessibilityLabel={`${account.displayName}${handle ? ` ${handle}` : ''}, ${account.platform}${account.mode === 'demo' ? ', demo account' : ''}`}
              accessibilityState={{ checked: isSelected }}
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
                sf={isSelected ? 'checkmark.circle.fill' : 'circle'}
                md={isSelected ? 'check_box' : 'check_box_outline_blank'}
                size={22}
                color={isSelected ? colors.accent : colors.tertiaryLabel}
              />
              <AccountAvatar
                avatarUrl={account.avatarUrl}
                displayName={account.displayName}
                platform={account.platform}
              />
              <View style={{ flex: 1, gap: spacing.xxs }}>
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}
                >
                  <ThemedText variant="body" style={{ fontWeight: '500' }}>
                    {account.displayName}
                  </ThemedText>
                  {account.mode === 'demo' ? <DemoBadge testID={`demo-badge-${account.id}`} /> : null}
                </View>
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}
                >
                  {handle ? <ThemedText variant="footnote">{handle}</ThemedText> : null}
                  {hasDuplicate && isSelected ? (
                    <ThemedText variant="caption1" color={colors.warning}>
                      Already received this video
                    </ThemedText>
                  ) : null}
                </View>
              </View>
            </Pressable>
          );
        })}

        {blockedAccounts.map(({ account, reason }) => {
          const handle = formatHandle(account.handle);
          const isBusy = reauthorizingAccountId === account.id;

          return (
            <View
              key={account.id}
              testID={`blocked-destination-row-${account.id}`}
              style={{
                minHeight: touchTarget.minHeight,
                paddingHorizontal: spacing.base,
                paddingVertical: spacing.md,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
              }}
            >
              <View style={{ opacity: 0.45 }}>
                <AccountAvatar
                  avatarUrl={account.avatarUrl}
                  displayName={account.displayName}
                  platform={account.platform}
                />
              </View>
              <View style={{ flex: 1, gap: spacing.xs, opacity: 0.6 }}>
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}
                >
                  <ThemedText variant="body">{account.displayName}</ThemedText>
                  {account.mode === 'demo' ? <DemoBadge testID={`demo-badge-${account.id}`} /> : null}
                </View>
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}
                >
                  {handle ? <ThemedText variant="footnote">{handle}</ThemedText> : null}
                  <AuthStatusChip status={reason} />
                </View>
              </View>
              <PrimaryButton
                title="Reauthorize"
                variant="secondary"
                size="sm"
                loading={isBusy}
                onPress={() => onReauthorize(account.id)}
                testID={`reauthorize-button-${account.id}`}
              />
            </View>
          );
        })}
      </GroupedSection>

      {duplicateWarnings.length > 0 ? (
        <GroupedSection title="Already posted warning">
          {duplicateWarnings.map(({ account, existing }) => (
            <View
              key={account.id}
              testID={`duplicate-warning-${account.id}`}
              style={{
                padding: spacing.base,
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: spacing.md,
              }}
            >
              <AppIcon
                sf="exclamationmark.triangle.fill"
                md="warning"
                size={20}
                color={colors.warning}
                style={{ marginTop: 2 }}
              />
              <View style={{ flex: 1, gap: spacing.xxs }}>
                <ThemedText variant="subhead" color={colors.label} style={{ fontWeight: '600' }}>
                  {account.displayName} already received this video
                </ThemedText>
                <ThemedText variant="footnote">
                  Status: {existing.status} ({formatTimestamp(existing.createdAt)}). Deselect this account to
                  continue, or use History → Post again for an intentional repost.
                </ThemedText>
              </View>
            </View>
          ))}
        </GroupedSection>
      ) : null}
    </View>
  );
}
