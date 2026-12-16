import React from 'react';
import { Stack } from 'expo-router/stack';
import { colors } from '@/ui/theme';

export const unstable_settings = {
  initialRouteName: 'settings',
};

export default function SettingsStackLayout() {
  return (
    <Stack
      screenOptions={{
        headerLargeTitleEnabled: true,
        headerShadowVisible: false,
        headerLargeTitleShadowVisible: false,
        contentStyle: { backgroundColor: colors.systemGroupedBackground },
      }}
    >
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
    </Stack>
  );
}
