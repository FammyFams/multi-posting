import React from 'react';
import { Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import { MEADOW, colors } from '@/ui/theme';

// Android keeps the native Material bar in meadow colours. On iOS the native bar is
// Liquid Glass, and the iOS 27 SDK ignores UIDesignRequiresCompatibility, so the
// glass selection bubble can't be turned off there. iOS uses a plain JS tab bar
// instead (owner's choice: no glass bubble).
const isAndroid = process.env.EXPO_OS === 'android';

const TABS: { name: string; title: string; icon: SFSymbol; selectedIcon: SFSymbol; md: AndroidSymbol }[] = [
  { name: '(publish)', title: 'Publish', icon: 'square.and.arrow.up', selectedIcon: 'square.and.arrow.up.fill', md: 'publish' },
  { name: '(groups)', title: 'Groups', icon: 'rectangle.stack', selectedIcon: 'rectangle.stack.fill', md: 'workspaces' },
  { name: '(accounts)', title: 'Accounts', icon: 'person.crop.circle', selectedIcon: 'person.crop.circle.fill', md: 'account_circle' },
  { name: '(history)', title: 'History', icon: 'clock', selectedIcon: 'clock.fill', md: 'history' },
  { name: '(settings)', title: 'Settings', icon: 'gearshape', selectedIcon: 'gearshape.fill', md: 'settings' },
];

export default function TabsLayout() {
  if (isAndroid) {
    return (
      <NativeTabs
        tintColor={colors.accent}
        backgroundColor={MEADOW.light.card}
        indicatorColor={MEADOW.light.softTint}
      >
        {TABS.map((tab) => (
          <NativeTabs.Trigger key={tab.name} name={tab.name}>
            <NativeTabs.Trigger.Icon md={tab.md} />
            <NativeTabs.Trigger.Label>{tab.title}</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
    );
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.secondaryLabel,
        tabBarStyle: {
          backgroundColor: colors.secondarySystemGroupedBackground,
          borderTopColor: colors.separator,
        },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ color, focused, size }) => (
              <SymbolView
                name={focused ? tab.selectedIcon : tab.icon}
                tintColor={color}
                size={size}
                resizeMode="scaleAspectFit"
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
