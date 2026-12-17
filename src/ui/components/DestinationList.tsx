import React from 'react';
import { Pressable, View } from 'react-native';
import type { AuthStatus, ConnectedAccount, PublishDestination } from '@/core/types';
import { AccountAvatar } from '@/ui/components/AccountAvatar';
import { AppIcon } from '@/ui/components/AppIcon';
import { GroupedSection } from '@/ui/components/GroupedSection';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { DemoBadge } from '@/ui/components/StatusChip';
import { ThemedText } from '@/ui/components/ThemedText';
import { colors, spacing, touchTarget } from '@/ui/theme';
import { formatHandle } from '@/ui/utils/format';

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

  if (availableAccounts.length === 0 && blockedAccounts.length === 0) {
    return null;
  }

  return (
    <View>
      <GroupedSection>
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
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <ThemedText variant="body" numberOfLines={1} style={{ flexShrink: 1 }}>
                    {account.displayName}
                  </ThemedText>
                  {account.mode === 'demo' ? <DemoBadge testID={`demo-badge-${account.id}`} /> : null}
                </View>
                {hasDuplicate && isSelected ? (
                  <ThemedText
                    variant="caption1"
                    color={colors.destructive}
                    testID={`duplicate-warning-${account.id}`}
                  >
                    Already posted here. Uncheck it.
                  </ThemedText>
                ) : null}
              </View>
            </Pressable>
          );
        })}

        {blockedAccounts.map(({ account }) => {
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
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <ThemedText variant="body" numberOfLines={1} style={{ flexShrink: 1, opacity: 0.6 }}>
                  {account.displayName}
                </ThemedText>
                {account.mode === 'demo' ? <DemoBadge testID={`demo-badge-${account.id}`} /> : null}
              </View>
              <PrimaryButton
                title="Sign In"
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
    </View>
  );
}
