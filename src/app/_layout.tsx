import React, { useCallback, useEffect, useState } from 'react';
import { AppState, useColorScheme } from 'react-native';
import { Stack } from 'expo-router/stack';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router/react-navigation';
import { createAppServices } from '@/services/appServices';
import type { AppServices } from '@/services/appServices.types';
import { AppServicesProvider } from '@/ui/AppServicesContext';
import { ErrorView, LoadingView } from '@/ui/components/StateView';
import { MEADOW, colors } from '@/ui/theme';
import { extractErrorMessage } from '@/ui/utils/format';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [services, setServices] = useState<AppServices | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const retryBoot = useCallback(() => {
    setBootError(null);
    setServices(null);
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    createAppServices()
      .then((instance: AppServices) => {
        if (!cancelled) {
          setServices(instance);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setBootError(extractErrorMessage(error, 'Could not initialize app services.'));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  useEffect(() => {
    if (!services) return;
    void services.publishing.resume();

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void services.publishing.resume();
      }
    });

    return () => {
      subscription.remove();
    };
  }, [services]);

  const isDark = colorScheme === 'dark';
  const meadow = isDark ? MEADOW.dark : MEADOW.light;
  const baseTheme = isDark ? DarkTheme : DefaultTheme;
  // Headers and tab chrome sit on the same meadow field as the screens.
  const navTheme = {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      primary: meadow.accent,
      background: meadow.screen,
      card: meadow.screen,
      text: meadow.label,
    },
  };

  if (bootError) {
    return (
      <ThemeProvider value={navTheme}>
        <ErrorView title="Could not start Multi-Posting" message={bootError} onRetry={retryBoot} />
      </ThemeProvider>
    );
  }

  if (!services) {
    return (
      <ThemeProvider value={navTheme}>
        <LoadingView label="Starting Multi-Posting..." />
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider value={navTheme}>
      <AppServicesProvider services={services}>
        <Stack
          screenOptions={{
            headerShadowVisible: false,
            contentStyle: { backgroundColor: colors.systemGroupedBackground },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="group-editor"
            options={{
              presentation: 'modal',
              title: 'Group',
            }}
          />
          <Stack.Screen
            name="template-editor"
            options={{
              presentation: 'modal',
              title: 'Template',
            }}
          />
          <Stack.Screen
            name="connect-account"
            options={{
              presentation: 'formSheet',
              sheetGrabberVisible: true,
              sheetAllowedDetents: [0.75, 1.0],
              title: 'Connect Account',
            }}
          />
          <Stack.Screen
            name="destination/[id]"
            options={{
              presentation: 'formSheet',
              sheetGrabberVisible: true,
              sheetAllowedDetents: [0.75, 1.0],
              title: 'Upload Details',
            }}
          />
        </Stack>
      </AppServicesProvider>
    </ThemeProvider>
  );
}
