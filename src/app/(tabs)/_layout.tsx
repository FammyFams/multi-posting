import React from 'react';
import { NativeTabs } from 'expo-router/native-tabs';
import { MEADOW, colors } from '@/ui/theme';

// iOS keeps the system glass tab bar; Android's Material bar takes the meadow colours.
const isAndroid = process.env.EXPO_OS === 'android';

export default function TabsLayout() {
  return (
    <NativeTabs
      tintColor={colors.accent}
      backgroundColor={isAndroid ? MEADOW.light.card : undefined}
      indicatorColor={isAndroid ? MEADOW.light.softTint : undefined}
    >
      <NativeTabs.Trigger name="(publish)">
        <NativeTabs.Trigger.Icon
          sf={{ default: 'square.and.arrow.up', selected: 'square.and.arrow.up.fill' }}
          md="publish"
        />
        <NativeTabs.Trigger.Label>Publish</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="(groups)">
        <NativeTabs.Trigger.Icon
          sf={{ default: 'rectangle.stack', selected: 'rectangle.stack.fill' }}
          md="workspaces"
        />
        <NativeTabs.Trigger.Label>Groups</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="(accounts)">
        <NativeTabs.Trigger.Icon
          sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }}
          md="account_circle"
        />
        <NativeTabs.Trigger.Label>Accounts</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="(history)">
        <NativeTabs.Trigger.Icon sf={{ default: 'clock', selected: 'clock.fill' }} md="history" />
        <NativeTabs.Trigger.Label>History</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="(settings)">
        <NativeTabs.Trigger.Icon sf={{ default: 'gearshape', selected: 'gearshape.fill' }} md="settings" />
        <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
