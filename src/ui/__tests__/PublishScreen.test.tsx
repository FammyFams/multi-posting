import React from 'react';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import type { AccountGroup, ConnectedAccount } from '@/core/types';
import type { VideoCandidate } from '@/services/appServices.types';
import { AppServicesProvider } from '@/ui/AppServicesContext';
import { YOUTUBE_UPLOAD_NOTICE } from '@/ui/compliance';
import { PublishScreen } from '@/ui/screens/PublishScreen';
import { createDefaultGroupDefaults, createFakeAppServices } from '@/ui/__fixtures__/fakeServices';

const mockNavigate = jest.fn();
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  router: {
    navigate: (...args: unknown[]) => mockNavigate(...args),
    push: (...args: unknown[]) => mockPush(...args),
    back: jest.fn(),
  },
  Color: {
    ios: new Proxy({}, { get: () => '#000000' }),
    android: { dynamic: new Proxy({}, { get: () => '#000000' }) },
  },
}));

jest.mock('expo-router/stack', () => {
  function Toolbar() {
    return null;
  }
  Toolbar.Button = function ToolbarButton() {
    return null;
  };
  return { Stack: { Toolbar } };
});

jest.mock('expo-symbols', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    SymbolView: function MockSymbolView(props: Record<string, unknown>) {
      return <View {...props} />;
    },
  };
});

jest.mock('expo-video', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    useVideoPlayer: () => ({ muted: true, loop: false, pause: jest.fn() }),
    VideoView: function MockVideoView(props: Record<string, unknown>) {
      return <View {...props} />;
    },
  };
});

jest.mock('expo-image', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Image: function MockImage(props: Record<string, unknown>) {
      return <View {...props} />;
    },
  };
});

jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(),
}));

jest.mock('@expo/ui', () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  function MockPicker({ children }: { children?: React.ReactNode }) {
    return <View>{children}</View>;
  }
  function MockPickerItem({ label }: { label: string }) {
    return <Text>{label}</Text>;
  }
  MockPicker.Item = MockPickerItem;
  return {
    Host: function MockHost({ children }: { children?: React.ReactNode }) {
      return <View>{children}</View>;
    },
    Switch: function MockSwitch({
      value,
      onValueChange,
      testID,
    }: {
      value: boolean;
      onValueChange: (v: boolean) => void;
      testID?: string;
    }) {
      return (
        <Pressable testID={testID} onPress={() => onValueChange(!value)}>
          <Text>{value ? 'ON' : 'OFF'}</Text>
        </Pressable>
      );
    },
    Picker: MockPicker,
    BottomSheet: function MockBottomSheet({
      isPresented,
      children,
    }: {
      isPresented: boolean;
      children?: React.ReactNode;
    }) {
      return isPresented ? <View testID="confirm-bottom-sheet">{children}</View> : null;
    },
  };
});

jest.mock('@expo/ui/community/segmented-control', () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    SegmentedControl: function MockSegmentedControl({
      values = [],
      onChange,
      testID,
    }: {
      values?: string[];
      onChange?: (e: { nativeEvent: { selectedSegmentIndex: number; value: string } }) => void;
      testID?: string;
    }) {
      return (
        <View testID={testID}>
          {values.map((val, idx) => (
            <Pressable
              key={val}
              onPress={() => onChange?.({ nativeEvent: { selectedSegmentIndex: idx, value: val } })}
            >
              <Text>{val}</Text>
            </Pressable>
          ))}
        </View>
      );
    },
  };
});

const sampleVideo: VideoCandidate = {
  assetId: 'asset-1',
  previewUri: 'file:///videos/sample.mp4',
  durationMs: 30_000,
  width: 1080,
  height: 1920,
  sizeBytes: 12_000_000,
  mimeType: 'video/mp4',
  createdAt: 1_700_000_000_000,
  isInCloud: false,
};

const ytAccount: ConnectedAccount = {
  id: 'acc-yt-1',
  platform: 'youtube',
  mode: 'demo',
  remoteId: 'UC_DEMO_1',
  displayName: 'Demo YouTube',
  handle: '@demoyt',
  avatarUrl: null,
  authStatus: 'ok',
  connectedAt: 1_700_000_000_000,
  lastVerifiedAt: 1_700_000_000_000,
};

const igAccount: ConnectedAccount = {
  id: 'acc-ig-1',
  platform: 'instagram',
  mode: 'live',
  remoteId: 'IG_LIVE_1',
  displayName: 'Studio IG',
  handle: 'studioig',
  avatarUrl: null,
  authStatus: 'ok',
  connectedAt: 1_700_000_000_000,
  lastVerifiedAt: 1_700_000_000_000,
};

const bothGroup: AccountGroup = {
  id: 'grp-both',
  name: 'All Channels',
  defaults: createDefaultGroupDefaults(),
  memberAccountIds: [ytAccount.id, igAccount.id],
  sortOrder: 0,
  createdAt: 1,
  updatedAt: 1,
};

describe('PublishScreen enable/disable rules', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    mockPush.mockReset();
  });

  it('keeps Publish button disabled until video, destination, YouTube title, Made for Kids, and rights confirmation are all satisfied', async () => {
    const { services, publishCalls } = createFakeAppServices({
      latestVideo: sampleVideo,
      accounts: [ytAccount, igAccount],
      groups: [bothGroup],
    });

    const { getByTestId, getByText } = await render(
      <AppServicesProvider services={services}>
        <PublishScreen />
      </AppServicesProvider>,
    );

    const publishButton = await waitFor(() => getByTestId('publish-button'));
    expect(publishButton.props.accessibilityState?.disabled).toBe(true);
    expect(getByText('Upload to 0 destinations')).toBeTruthy();

    // Select group -> 2 active destinations, YouTube notice appears, still disabled (no title, no Made for Kids, no rights).
    await fireEvent.press(getByTestId('group-chip-grp-both'));
    await waitFor(() => {
      expect(getByText('Upload to 2 destinations')).toBeTruthy();
    });
    expect(getByText(YOUTUBE_UPLOAD_NOTICE)).toBeTruthy();
    expect(getByTestId('publish-button').props.accessibilityState?.disabled).toBe(true);

    // Enter caption (populates YouTube title) and confirm rights -> STILL disabled because Made for Kids is required.
    await fireEvent.changeText(getByTestId('shared-caption-input'), 'Morning studio update');
    await fireEvent.press(getByTestId('rights-confirmation-checkbox'));
    expect(getByTestId('publish-button').props.accessibilityState?.disabled).toBe(true);

    // Choose "No, Not Made for Kids" -> now enabled.
    await fireEvent.press(getByTestId('youtube-details-toggle'));
    await fireEvent.press(getByTestId('made-for-kids-no'));
    await waitFor(() => {
      expect(getByTestId('publish-button').props.accessibilityState?.disabled).toBe(false);
    });

    // Validation error: YouTube title > 100 chars disables button again.
    await fireEvent.changeText(getByTestId('youtube-title-input'), 'a'.repeat(101));
    expect(getByTestId('publish-button').props.accessibilityState?.disabled).toBe(true);

    // Fix title -> enabled again.
    await fireEvent.changeText(getByTestId('youtube-title-input'), 'Valid Title');
    await waitFor(() => {
      expect(getByTestId('publish-button').props.accessibilityState?.disabled).toBe(false);
    });

    // Validation error: Instagram > 30 hashtags disables button again.
    const tooManyTags = Array.from({ length: 31 }, (_, i) => `#tag${i + 1}`).join(' ');
    await fireEvent.press(getByTestId('instagram-details-toggle'));
    await fireEvent.changeText(getByTestId('instagram-caption-input'), tooManyTags);
    expect(getByTestId('publish-button').props.accessibilityState?.disabled).toBe(true);

    // Fix Instagram caption -> enabled again.
    await fireEvent.changeText(getByTestId('instagram-caption-input'), 'Clean IG caption #reels');
    await waitFor(() => {
      expect(getByTestId('publish-button').props.accessibilityState?.disabled).toBe(false);
    });

    // Tap Publish -> confirmation sheet opens -> Confirm creates job once and navigates to History.
    await fireEvent.press(getByTestId('publish-button'));
    const confirmBtn = await waitFor(() => getByTestId('confirm-publish-button'));
    await fireEvent.press(confirmBtn);

    await waitFor(() => {
      expect(publishCalls).toHaveLength(1);
      expect(mockNavigate).toHaveBeenCalledWith('/history');
    });
    expect(publishCalls[0]?.destinations).toHaveLength(2);
  });

  it('keeps Publish button disabled when no video is selected even with destination and rights confirmed', async () => {
    const igOnlyGroup: AccountGroup = {
      id: 'grp-ig',
      name: 'IG Only',
      defaults: createDefaultGroupDefaults(),
      memberAccountIds: [igAccount.id],
      sortOrder: 0,
      createdAt: 1,
      updatedAt: 1,
    };

    const { services } = createFakeAppServices({
      latestVideo: null,
      accounts: [igAccount],
      groups: [igOnlyGroup],
    });

    const { getByTestId, queryByTestId } = await render(
      <AppServicesProvider services={services}>
        <PublishScreen />
      </AppServicesProvider>,
    );

    const groupChip = await waitFor(() => getByTestId('group-chip-grp-ig'));
    await fireEvent.press(groupChip);
    await fireEvent.press(getByTestId('rights-confirmation-checkbox'));

    // No YouTube account selected -> YouTube notice is hidden.
    expect(queryByTestId('youtube-upload-notice')).toBeNull();
    // Still disabled because no video is chosen.
    expect(getByTestId('publish-button').props.accessibilityState?.disabled).toBe(true);
  });
});
