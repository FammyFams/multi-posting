import React from 'react';
import { Stack } from 'expo-router/stack';
import { colors } from '@/ui/theme';

export const unstable_settings = {
  initialRouteName: 'index',
};

export default function PublishStackLayout() {
  return (
    <Stack
      screenOptions={{
        headerLargeTitleEnabled: true,
        headerShadowVisible: false,
        headerLargeTitleShadowVisible: false,
        contentStyle: { backgroundColor: colors.systemGroupedBackground },
      }}
    >
      {/* No header: the tab already says Publish, and a pinned title just takes space. */}
      <Stack.Screen name="index" options={{ title: 'Publish', headerShown: false }} />
    </Stack>
  );
}
