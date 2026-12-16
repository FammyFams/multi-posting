import React from 'react';
import { Stack } from 'expo-router/stack';
import { colors } from '@/ui/theme';

export const unstable_settings = {
  initialRouteName: 'history',
};

export default function HistoryStackLayout() {
  return (
    <Stack
      screenOptions={{
        headerLargeTitleEnabled: true,
        headerShadowVisible: false,
        headerLargeTitleShadowVisible: false,
        contentStyle: { backgroundColor: colors.systemGroupedBackground },
      }}
    >
      <Stack.Screen name="history" options={{ title: 'History' }} />
    </Stack>
  );
}
