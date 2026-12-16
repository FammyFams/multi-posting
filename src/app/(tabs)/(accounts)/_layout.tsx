import React from 'react';
import { Stack } from 'expo-router/stack';
import { colors } from '@/ui/theme';

export const unstable_settings = {
  initialRouteName: 'accounts',
};

export default function AccountsStackLayout() {
  return (
    <Stack
      screenOptions={{
        headerLargeTitleEnabled: true,
        headerShadowVisible: false,
        headerLargeTitleShadowVisible: false,
        contentStyle: { backgroundColor: colors.systemGroupedBackground },
      }}
    >
      <Stack.Screen name="accounts" options={{ title: 'Accounts' }} />
    </Stack>
  );
}
