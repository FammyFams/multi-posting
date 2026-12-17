import React from 'react';
import { Alert, ScrollView, View } from 'react-native';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { router } from 'expo-router';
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

function openExternalLink(url: string) {
  void WebBrowser.openBrowserAsync(url);
}

export function SettingsScreen() {
  const { loading, error, actionError, settings, groups, deletingAll, reload, updateSetting, deleteAllData } =
    useSettings();

  if (loading || !settings) {
    return <LoadingView />;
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

  const handleDeleteAllData = () => {
    Alert.alert(
      'Delete everything?',
      'Signs out every account and erases groups, history and saved copies on this phone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          style: 'destructive',
          onPress: () => {
            Alert.alert('Are you sure?', 'This cannot be undone.', [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete Everything',
                style: 'destructive',
                onPress: () => {
                  void deleteAllData();
                },
              },
            ]);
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

      <GroupedSection>
        <PickerRow
          title="Default group"
          icon={<IconTile sf="rectangle.stack.fill" md="workspaces" color={palette.purple} />}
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
          value={settings.rememberLastGroup}
          onValueChange={(value) => void updateSetting({ rememberLastGroup: value })}
          testID="settings-remember-last-group"
        />
        <SwitchRow
          title="Wi-Fi only"
          icon={<IconTile sf="wifi" md="wifi" color={palette.blue} />}
          value={settings.wifiOnly}
          onValueChange={(value) => void updateSetting({ wifiOnly: value })}
          testID="settings-wifi-only"
        />
        <SwitchRow
          title="Retry if it fails"
          icon={<IconTile sf="arrow.clockwise" md="refresh" color={palette.green} />}
          value={settings.autoRetry}
          onValueChange={(value) => void updateSetting({ autoRetry: value })}
          testID="settings-auto-retry"
        />
        <SwitchRow
          title="Delete copies after posting"
          icon={<IconTile sf="trash.fill" md="delete" color={palette.gray} />}
          value={settings.deleteLocalCopiesAfterPublish}
          onValueChange={(value) => void updateSetting({ deleteLocalCopiesAfterPublish: value })}
          testID="settings-delete-local-copies"
        />
      </GroupedSection>

      <GroupedSection title="Templates">
        {settings.templates.map((template) => (
          <GroupedRow
            key={template.id}
            title={template.name}
            leading={<IconTile sf="text.quote" md="format_quote" color={palette.pink} />}
            chevron
            onPress={() =>
              router.push({ pathname: '/template-editor', params: { templateId: template.id } })
            }
            testID={`settings-template-${template.id}`}
          />
        ))}
        <GroupedRow
          title="New Template"
          titleColor={colors.accent}
          leading={<IconTile sf="plus" md="add" color={palette.pink} />}
          onPress={() => router.push('/template-editor')}
          testID="settings-new-template"
        />
      </GroupedSection>

      <GroupedSection>
        <GroupedRow
          title="Privacy Policy"
          leading={<IconTile sf="hand.raised.fill" md="privacy_tip" color={palette.blue} />}
          chevron
          onPress={() => openExternalLink(PRIVACY_POLICY_URL)}
        />
        <GroupedRow
          title="YouTube Terms"
          leading={<IconTile sf="play.rectangle.fill" md="smart_display" color={colors.youtube} />}
          chevron
          onPress={() => openExternalLink(YOUTUBE_TERMS_URL)}
        />
        <GroupedRow
          title="Google Privacy"
          leading={<IconTile sf="lock.fill" md="lock" color={palette.green} />}
          chevron
          onPress={() => openExternalLink(GOOGLE_PRIVACY_POLICY_URL)}
        />
        <GroupedRow
          title="Google Access"
          leading={<IconTile sf="key.fill" md="key" color={palette.orange} />}
          chevron
          onPress={() => openExternalLink(GOOGLE_SECURITY_PERMISSIONS_URL)}
        />
        <GroupedRow
          title="Meta Access"
          leading={<IconTile sf="link" md="link" color={palette.purple} />}
          chevron
          onPress={() => openExternalLink(META_BUSINESS_INTEGRATIONS_URL)}
        />
      </GroupedSection>

      <PrimaryButton
        title="Delete All Data"
        variant="destructive"
        loading={deletingAll}
        disabled={deletingAll}
        onPress={handleDeleteAllData}
        testID="delete-all-data-button"
      />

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
            {appVersion}
          </ThemedText>
        </View>
      </View>
    </ScrollView>
  );
}
