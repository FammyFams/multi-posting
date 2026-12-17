import React from 'react';
import { Alert, ScrollView, View } from 'react-native';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { GroupedRow, GroupedSection, PickerRow, SwitchRow } from '@/ui/components/GroupedSection';
import { IconTile } from '@/ui/components/IconTile';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { ErrorView, LoadingView } from '@/ui/components/StateView';
import { ThemedText } from '@/ui/components/ThemedText';
import {
  GOOGLE_PRIVACY_POLICY_URL,
  GOOGLE_SECURITY_PERMISSIONS_URL,
  META_BUSINESS_INTEGRATIONS_URL,
  PRIVACY_POLICY_URL,
  YOUTUBE_TERMS_URL,
} from '@/ui/compliance';
import { useSettings } from '@/ui/hooks/useSettings';
import { colors, palette, radius, shadows, spacing } from '@/ui/theme';

import appIcon from '../../../assets/images/icon.png';

const NONE_GROUP_VALUE = '__none__';

const MAX_ATTEMPTS_OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10].map((n) => ({
  label: `${n} ${n === 1 ? 'attempt' : 'attempts'}`,
  value: n,
}));

function openExternalLink(url: string) {
  void WebBrowser.openBrowserAsync(url);
}

export function SettingsScreen() {
  const {
    loading,
    error,
    actionError,
    settings,
    groups,
    diagnostics,
    deletingAll,
    reload,
    updateSetting,
    refreshDiagnostics,
    deleteAllData,
  } = useSettings();

  if (loading || !settings) {
    return <LoadingView label="Loading settings..." />;
  }

  if (error) {
    return <ErrorView message={error} onRetry={reload} />;
  }

  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const groupOptions = [
    { label: 'None', value: NONE_GROUP_VALUE },
    ...groups.map((g) => ({ label: g.name, value: g.id })),
  ];
  const selectedDefaultGroup =
    settings.defaultGroupId && groups.some((g) => g.id === settings.defaultGroupId)
      ? settings.defaultGroupId
      : NONE_GROUP_VALUE;

  const diagnosticEntries = Object.entries(diagnostics);

  const handleDeleteAllData = () => {
    Alert.alert(
      'Delete all app data?',
      'This will revoke and delete all saved credentials, disconnect all accounts, remove groups and history from the local database, and delete copied videos from this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Final confirmation',
              'This action cannot be undone. Delete all credentials, local database records, and copied videos now?',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete Everything',
                  style: 'destructive',
                  onPress: () => {
                    void deleteAllData();
                  },
                },
              ],
            );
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
      {actionError ? (
        <GroupedSection>
          <View style={{ padding: spacing.base }}>
            <ThemedText variant="footnote" color={colors.destructive} selectable>
              {actionError}
            </ThemedText>
          </View>
        </GroupedSection>
      ) : null}

      <GroupedSection title="Publishing defaults">
        <PickerRow
          title="Default group"
          icon={<IconTile sf="rectangle.stack.fill" md="workspaces" color={palette.purple} />}
          subtitle="Preselected when opening Publish."
          selectedValue={selectedDefaultGroup}
          options={groupOptions}
          onValueChange={(value) => {
            void updateSetting({
              defaultGroupId: value === NONE_GROUP_VALUE ? null : value,
            });
          }}
          testID="settings-default-group-picker"
        />
        <SwitchRow
          title="Remember last group"
          icon={<IconTile sf="clock.arrow.circlepath" md="history" color={palette.blue} />}
          subtitle="Reuse the groups from your most recent publish."
          value={settings.rememberLastGroup}
          onValueChange={(value) => void updateSetting({ rememberLastGroup: value })}
          testID="settings-remember-last-group"
        />
      </GroupedSection>

      <GroupedSection title="Uploads & reliability">
        <SwitchRow
          title="Wi-Fi only uploads"
          icon={<IconTile sf="wifi" md="wifi" color={palette.blue} />}
          subtitle="Pause uploads while on cellular data."
          value={settings.wifiOnly}
          onValueChange={(value) => void updateSetting({ wifiOnly: value })}
          testID="settings-wifi-only"
        />
        <SwitchRow
          title="Automatic retries"
          icon={<IconTile sf="arrow.clockwise" md="refresh" color={palette.green} />}
          subtitle="Try again automatically after network hiccups or rate limits."
          value={settings.autoRetry}
          onValueChange={(value) => void updateSetting({ autoRetry: value })}
          testID="settings-auto-retry"
        />
        <PickerRow
          title="Max attempts"
          icon={<IconTile sf="number" md="tag" color={palette.teal} />}
          subtitle="Maximum automatic attempts per destination."
          selectedValue={settings.maxAttempts}
          options={MAX_ATTEMPTS_OPTIONS}
          disabled={!settings.autoRetry}
          onValueChange={(value) => void updateSetting({ maxAttempts: value })}
          testID="settings-max-attempts"
        />
        <SwitchRow
          title="Notifications"
          icon={<IconTile sf="bell.badge.fill" md="notifications" color={palette.red} />}
          subtitle="Not available in this build yet."
          value={settings.notifications}
          onValueChange={(value) => void updateSetting({ notifications: value })}
          testID="settings-notifications"
        />
        <SwitchRow
          title="Delete local video copies after publishing"
          icon={<IconTile sf="trash.fill" md="delete" color={palette.gray} />}
          subtitle="Frees space once every account has the video. Your Photos stay untouched."
          value={settings.deleteLocalCopiesAfterPublish}
          onValueChange={(value) => void updateSetting({ deleteLocalCopiesAfterPublish: value })}
          testID="settings-delete-local-copies"
        />
      </GroupedSection>

      <GroupedSection title="Legal & permissions">
        <GroupedRow
          title="Privacy Policy"
          leading={<IconTile sf="hand.raised.fill" md="privacy_tip" color={palette.blue} />}
          chevron
          onPress={() => openExternalLink(PRIVACY_POLICY_URL)}
        />
        <GroupedRow
          title="YouTube Terms of Service"
          leading={<IconTile sf="play.rectangle.fill" md="smart_display" color={colors.youtube} />}
          chevron
          onPress={() => openExternalLink(YOUTUBE_TERMS_URL)}
        />
        <GroupedRow
          title="Google Privacy Policy"
          leading={<IconTile sf="lock.fill" md="lock" color={palette.green} />}
          chevron
          onPress={() => openExternalLink(GOOGLE_PRIVACY_POLICY_URL)}
        />
        <GroupedRow
          title="Google Security Permissions"
          leading={<IconTile sf="key.fill" md="key" color={palette.orange} />}
          subtitle="Review or revoke Google app access"
          chevron
          onPress={() => openExternalLink(GOOGLE_SECURITY_PERMISSIONS_URL)}
        />
        <GroupedRow
          title="Meta Business Integrations"
          leading={<IconTile sf="link" md="link" color={palette.purple} />}
          subtitle="Review or revoke Facebook and Instagram access"
          chevron
          onPress={() => openExternalLink(META_BUSINESS_INTEGRATIONS_URL)}
        />
      </GroupedSection>

      <GroupedSection
        title="App & diagnostics"
        headerRight={
          <PrimaryButton
            title="Refresh"
            variant="plain"
            size="sm"
            onPress={() => void refreshDiagnostics()}
          />
        }
        footer="Diagnostics include counts, error codes, and database schema version only. Credentials and tokens are never shown."
      >
        <GroupedRow
          title="App version"
          leading={<IconTile sf="info.circle.fill" md="info" color={palette.gray} />}
          trailing={
            <ThemedText variant="footnote" selectable tabularNums>
              {appVersion}
            </ThemedText>
          }
        />
        {diagnosticEntries.length === 0 ? (
          <GroupedRow title="Diagnostics" subtitle="No diagnostic metrics available." />
        ) : (
          diagnosticEntries.map(([key, value]) => (
            <GroupedRow
              key={key}
              title={key}
              trailing={
                <ThemedText variant="footnote" selectable tabularNums>
                  {String(value)}
                </ThemedText>
              }
            />
          ))
        )}
      </GroupedSection>

      <GroupedSection
        title="Danger zone"
        footer="Revokes and deletes all credentials, clears the local database, and deletes copied videos."
      >
        <View style={{ padding: spacing.base }}>
          <PrimaryButton
            title="Delete all data"
            variant="destructive"
            loading={deletingAll}
            disabled={deletingAll}
            onPress={handleDeleteAllData}
            testID="delete-all-data-button"
          />
        </View>
      </GroupedSection>

      <View style={{ alignItems: 'center', gap: spacing.sm, paddingTop: spacing.lg }} accessible>
        <Image
          source={appIcon}
          accessibilityLabel="Multi-Posting logo"
          style={{
            width: 64,
            height: 64,
            // iOS app-icon corner proportion.
            borderRadius: radius.lg + 2,
            borderCurve: 'continuous',
            boxShadow: shadows.card,
          }}
        />
        <View style={{ alignItems: 'center', gap: spacing.xxs }}>
          <ThemedText variant="headline">Multi-Posting</ThemedText>
          <ThemedText variant="footnote" tabularNums>
            Version {appVersion}
          </ThemedText>
        </View>
      </View>
    </ScrollView>
  );
}
