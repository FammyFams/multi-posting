import React from 'react';
import { Alert, ScrollView, View } from 'react-native';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { GroupedRow, GroupedSection, PickerRow, SwitchRow } from '@/ui/components/GroupedSection';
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
import { colors, spacing } from '@/ui/theme';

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
          subtitle="Reuse the groups from your most recent publish."
          value={settings.rememberLastGroup}
          onValueChange={(value) => void updateSetting({ rememberLastGroup: value })}
          testID="settings-remember-last-group"
        />
      </GroupedSection>

      <GroupedSection title="Uploads & reliability">
        <SwitchRow
          title="Wi-Fi only uploads"
          subtitle="Pause uploads while on cellular data."
          value={settings.wifiOnly}
          onValueChange={(value) => void updateSetting({ wifiOnly: value })}
          testID="settings-wifi-only"
        />
        <SwitchRow
          title="Automatic retries"
          subtitle="Retry transient network and rate-limit failures automatically."
          value={settings.autoRetry}
          onValueChange={(value) => void updateSetting({ autoRetry: value })}
          testID="settings-auto-retry"
        />
        <PickerRow
          title="Max attempts"
          subtitle="Maximum automatic attempts per destination."
          selectedValue={settings.maxAttempts}
          options={MAX_ATTEMPTS_OPTIONS}
          disabled={!settings.autoRetry}
          onValueChange={(value) => void updateSetting({ maxAttempts: value })}
          testID="settings-max-attempts"
        />
        <SwitchRow
          title="Notifications"
          subtitle="Preference stored locally. Push notifications are not enabled in this build."
          value={settings.notifications}
          onValueChange={(value) => void updateSetting({ notifications: value })}
          testID="settings-notifications"
        />
        <SwitchRow
          title="Delete local video copies after publishing"
          subtitle="Remove sandboxed copies once all destinations finish."
          value={settings.deleteLocalCopiesAfterPublish}
          onValueChange={(value) => void updateSetting({ deleteLocalCopiesAfterPublish: value })}
          testID="settings-delete-local-copies"
        />
      </GroupedSection>

      <GroupedSection title="Legal & permissions">
        <GroupedRow title="Privacy Policy" chevron onPress={() => openExternalLink(PRIVACY_POLICY_URL)} />
        <GroupedRow
          title="YouTube Terms of Service"
          chevron
          onPress={() => openExternalLink(YOUTUBE_TERMS_URL)}
        />
        <GroupedRow
          title="Google Privacy Policy"
          chevron
          onPress={() => openExternalLink(GOOGLE_PRIVACY_POLICY_URL)}
        />
        <GroupedRow
          title="Google Security Permissions"
          subtitle="Review or revoke Google app access"
          chevron
          onPress={() => openExternalLink(GOOGLE_SECURITY_PERMISSIONS_URL)}
        />
        <GroupedRow
          title="Meta Business Integrations"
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
    </ScrollView>
  );
}
