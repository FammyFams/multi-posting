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

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: unknown }>('react-native-safe-area-context/jest/mock').default,
);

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

describe('PublishScreen publish flow', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    mockPush.mockReset();
  });

  it('shows problems only after Publish is tapped, and asks Made for Kids and rights on the confirm sheet', async () => {
    const { services, publishCalls } = createFakeAppServices({
      latestVideo: sampleVideo,
      accounts: [ytAccount, igAccount],
      groups: [bothGroup],
    });

    const { getByTestId, getByText, queryByTestId, queryByText } = await render(
      <AppServicesProvider services={services}>
        <PublishScreen />
      </AppServicesProvider>,
    );

    // Nothing to fix is shown until Publish is tapped.
    const publishButton = await waitFor(() => getByTestId('publish-button'));
    expect(publishButton.props.accessibilityState?.disabled).toBe(false);
    expect(queryByTestId('publish-issues')).toBeNull();

    await fireEvent.press(publishButton);
    expect(getByText('Pick a group.')).toBeTruthy();
    expect(queryByTestId('confirm-publish-button')).toBeNull();

    // Select the group; without a caption the YouTube title is empty.
    await fireEvent.press(getByTestId('group-chip-grp-both'));
    await fireEvent.press(getByTestId('publish-button'));
    expect(queryByText('Pick a group.')).toBeNull();
    expect(getByText('Add a caption.')).toBeTruthy();

    // Caption fills the title -> the confirm sheet opens.
    await fireEvent.changeText(getByTestId('shared-caption-input'), 'Morning studio update');
    expect(queryByTestId('publish-issues')).toBeNull();
    await fireEvent.press(getByTestId('publish-button'));
    const confirmBtn = await waitFor(() => getByTestId('confirm-publish-button'));
    expect(getByText(YOUTUBE_UPLOAD_NOTICE)).toBeTruthy();
    expect(confirmBtn.props.accessibilityState?.disabled).toBe(true);

    // Rights alone is not enough: Made for Kids is required for YouTube.
    await fireEvent.press(getByTestId('rights-confirmation-checkbox'));
    expect(getByTestId('confirm-publish-button').props.accessibilityState?.disabled).toBe(true);
    await fireEvent.press(getByTestId('made-for-kids-no'));
    await waitFor(() => {
      expect(getByTestId('confirm-publish-button').props.accessibilityState?.disabled).toBe(false);
    });
    await fireEvent.press(getByTestId('confirm-cancel-button'));

    // A too-long YouTube title blocks Publish and shows the reason.
    await fireEvent.press(getByTestId('options-toggle'));
    await fireEvent.changeText(getByTestId('youtube-title-input'), 'a'.repeat(101));
    await fireEvent.press(getByTestId('publish-button'));
    expect(getByText('YouTube title must be 100 characters or fewer.')).toBeTruthy();
    expect(queryByTestId('confirm-publish-button')).toBeNull();
    await fireEvent.changeText(getByTestId('youtube-title-input'), 'Valid Title');

    // Too many Instagram hashtags blocks Publish too.
    const tooManyTags = Array.from({ length: 31 }, (_, i) => `#tag${i + 1}`).join(' ');
    await fireEvent.changeText(getByTestId('instagram-caption-input'), tooManyTags);
    await fireEvent.press(getByTestId('publish-button'));
    expect(queryByTestId('confirm-publish-button')).toBeNull();
    expect(getByTestId('publish-issues')).toBeTruthy();
    await fireEvent.changeText(getByTestId('instagram-caption-input'), 'Clean IG caption #reels');
    expect(queryByTestId('publish-issues')).toBeNull();

    // Publish -> Upload creates the job once and opens History.
    await fireEvent.press(getByTestId('publish-button'));
    const upload = await waitFor(() => getByTestId('confirm-publish-button'));
    expect(upload.props.accessibilityState?.disabled).toBe(false);
    await fireEvent.press(upload);

    await waitFor(() => {
      expect(publishCalls).toHaveLength(1);
      expect(mockNavigate).toHaveBeenCalledWith('/history');
    });
    expect(publishCalls[0]?.destinations).toHaveLength(2);
  });

  it('asks for a video before opening the confirm sheet', async () => {
    const igOnlyGroup: AccountGroup = {
      id: 'grp-ig',
      name: 'IG Only',
      defaults: createDefaultGroupDefaults(),
      memberAccountIds: [igAccount.id],
      sortOrder: 0,
      createdAt: 1,
      updatedAt: 1,
    };

    const { services, publishCalls } = createFakeAppServices({
      latestVideo: null,
      accounts: [igAccount],
      groups: [igOnlyGroup],
    });

    const { getByTestId, getByText, queryByTestId } = await render(
      <AppServicesProvider services={services}>
        <PublishScreen />
      </AppServicesProvider>,
    );

    const groupChip = await waitFor(() => getByTestId('group-chip-grp-ig'));
    await fireEvent.press(groupChip);
    await fireEvent.press(getByTestId('publish-button'));

    expect(getByText('Pick a video.')).toBeTruthy();
    expect(queryByTestId('confirm-publish-button')).toBeNull();
    expect(queryByTestId('youtube-upload-notice')).toBeNull();
    expect(publishCalls).toHaveLength(0);
  });

  it('fills caption, YouTube title and hashtags from a template, and clears them on a second tap', async () => {
    const { services } = createFakeAppServices({
      latestVideo: sampleVideo,
      accounts: [ytAccount, igAccount],
      groups: [bothGroup],
      settings: {
        templates: [
          {
            id: 'tpl-1',
            name: 'Speedpaint',
            title: 'Speedpaint of the day',
            description: 'Painted live in 10 minutes.',
            hashtags: ['art', 'speedpaint'],
          },
        ],
      },
    });

    const { getByTestId, getByText, queryByTestId } = await render(
      <AppServicesProvider services={services}>
        <PublishScreen />
      </AppServicesProvider>,
    );

    await fireEvent.press(await waitFor(() => getByTestId('group-chip-grp-both')));
    await fireEvent.press(getByTestId('template-chip-tpl-1'));

    expect(getByTestId('shared-caption-input').props.value).toBe('Painted live in 10 minutes.');
    expect(getByText('#art #speedpaint')).toBeTruthy();

    await fireEvent.press(getByTestId('options-toggle'));
    expect(getByTestId('youtube-title-input').props.value).toBe('Speedpaint of the day');
    expect(getByTestId('youtube-description-input').props.value).toBe(
      'Painted live in 10 minutes.\n\n#art #speedpaint',
    );
    expect(getByTestId('instagram-caption-input').props.value).toBe(
      'Painted live in 10 minutes.\n\n#art #speedpaint',
    );

    // Second tap undoes the template.
    await fireEvent.press(getByTestId('template-chip-tpl-1'));
    expect(getByTestId('shared-caption-input').props.value).toBe('');
    expect(queryByTestId('caption-hashtags')).toBeNull();
    expect(getByTestId('youtube-title-input').props.value).toBe('');
  });

  it('posts YouTube as Public even when an old group was saved with Private', async () => {
    const defaults = createDefaultGroupDefaults();
    const oldGroup: AccountGroup = {
      ...bothGroup,
      id: 'grp-old',
      defaults: { ...defaults, youtube: { ...defaults.youtube, privacy: 'private' } },
    };
    const { services, publishCalls } = createFakeAppServices({
      latestVideo: sampleVideo,
      accounts: [ytAccount],
      groups: [oldGroup],
    });

    const { getByTestId, getByText, queryByTestId } = await render(
      <AppServicesProvider services={services}>
        <PublishScreen />
      </AppServicesProvider>,
    );

    await fireEvent.press(await waitFor(() => getByTestId('group-chip-grp-old')));
    await fireEvent.changeText(getByTestId('shared-caption-input'), 'Hello');
    await fireEvent.press(getByTestId('publish-button'));
    await waitFor(() => getByTestId('confirm-publish-button'));
    expect(getByText('Public')).toBeTruthy();

    await fireEvent.press(getByTestId('made-for-kids-no'));
    await fireEvent.press(getByTestId('rights-confirmation-checkbox'));
    await fireEvent.press(getByTestId('confirm-publish-button'));
    await waitFor(() => expect(publishCalls).toHaveLength(1));
    const metadata = publishCalls[0]?.destinations[0]?.metadata;
    expect(metadata?.platform === 'youtube' ? metadata.privacy : null).toBe('public');

    // After posting, the form is empty again: no video, no caption, but the group stays.
    await waitFor(() => expect(queryByTestId('preview-video-button')).toBeNull());
    expect(getByTestId('choose-video-button')).toBeTruthy();
    expect(getByTestId('shared-caption-input').props.value).toBe('');
    expect(getByTestId('group-chip-grp-old').props.accessibilityState?.checked).toBe(true);
  });

  it('previews the video full screen and closes it with Done', async () => {
    const { services } = createFakeAppServices({
      latestVideo: sampleVideo,
      accounts: [igAccount],
      groups: [bothGroup],
    });

    const { getByTestId, queryByTestId } = await render(
      <AppServicesProvider services={services}>
        <PublishScreen />
      </AppServicesProvider>,
    );

    await fireEvent.press(await waitFor(() => getByTestId('preview-video-button')));
    await fireEvent.press(getByTestId('close-preview-button'));
    expect(queryByTestId('close-preview-button')).toBeNull();
  });
});
