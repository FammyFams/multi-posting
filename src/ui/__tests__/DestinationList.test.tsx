import React from 'react';
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { resolveDestinations } from '@/core/destinations';
import type { AccountGroup, ConnectedAccount, PublishDestination } from '@/core/types';
import { DestinationList } from '@/ui/components/DestinationList';
import { createDefaultGroupDefaults } from '@/ui/__fixtures__/fakeServices';

jest.mock('expo-symbols', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    SymbolView: function MockSymbolView(props: Record<string, unknown>) {
      return <View {...props} />;
    },
  };
});

jest.mock('expo-router', () => ({
  Color: {
    ios: new Proxy({}, { get: () => '#000000' }),
    android: { dynamic: new Proxy({}, { get: () => '#000000' }) },
  },
}));

const sharedAccount: ConnectedAccount = {
  id: 'acc-shared',
  platform: 'youtube',
  mode: 'live',
  remoteId: 'UC_SHARED',
  displayName: 'Main Channel',
  handle: '@mainchannel',
  avatarUrl: null,
  authStatus: 'ok',
  connectedAt: 1_700_000_000_000,
  lastVerifiedAt: 1_700_000_000_000,
};

const demoAccount: ConnectedAccount = {
  id: 'acc-demo',
  platform: 'instagram',
  mode: 'demo',
  remoteId: 'IG_DEMO',
  displayName: 'Demo Reels',
  handle: 'demoreels',
  avatarUrl: null,
  authStatus: 'ok',
  connectedAt: 1_700_000_000_000,
  lastVerifiedAt: 1_700_000_000_000,
};

const blockedAccount: ConnectedAccount = {
  id: 'acc-blocked',
  platform: 'youtube',
  mode: 'live',
  remoteId: 'UC_EXPIRED',
  displayName: 'Expired Channel',
  handle: '@expired',
  avatarUrl: null,
  authStatus: 'needs_reauth',
  connectedAt: 1_700_000_000_000,
  lastVerifiedAt: null,
};

const groups: AccountGroup[] = [
  {
    id: 'grp-1',
    name: 'Group A',
    defaults: createDefaultGroupDefaults(),
    memberAccountIds: ['acc-shared', 'acc-demo'],
    sortOrder: 0,
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: 'grp-2',
    name: 'Group B',
    defaults: createDefaultGroupDefaults(),
    memberAccountIds: ['acc-shared', 'acc-blocked'],
    sortOrder: 1,
    createdAt: 2,
    updatedAt: 2,
  },
];

describe('DestinationList', () => {
  it('deduplicates accounts shared across overlapping groups and renders DEMO badge only on demo accounts', async () => {
    const resolved = resolveDestinations(
      groups,
      [sharedAccount, demoAccount, blockedAccount],
      ['grp-1', 'grp-2'],
      [],
    );

    const onToggle = jest.fn();
    const onReauth = jest.fn();

    const { getAllByText, getByTestId, queryByTestId } = await render(
      <DestinationList
        availableAccounts={resolved.destinations}
        deselectedAccountIds={new Set()}
        blockedAccounts={resolved.blocked}
        existingDestinations={[]}
        onToggleAccount={onToggle}
        onReauthorize={onReauth}
      />,
    );

    // Shared account appears once even though it is in both Group A and Group B.
    expect(getAllByText('Main Channel')).toHaveLength(1);
    expect(getAllByText('Demo Reels')).toHaveLength(1);

    // Demo badge is rendered for demo account and omitted for live account.
    expect(getByTestId('demo-badge-acc-demo')).toBeTruthy();
    expect(queryByTestId('demo-badge-acc-shared')).toBeNull();

    // Blocked account has a Reauthorize button that invokes callback.
    await fireEvent.press(getByTestId('reauthorize-button-acc-blocked'));
    expect(onReauth).toHaveBeenCalledWith('acc-blocked');

    // Tapping an active destination toggles selection.
    await fireEvent.press(getByTestId('destination-row-acc-shared'));
    expect(onToggle).toHaveBeenCalledWith('acc-shared');
  });

  it('shows a duplicate warning row when a destination already received this video', async () => {
    const existing: PublishDestination = {
      id: 'dest-prev',
      jobId: 'job-prev',
      accountId: sharedAccount.id,
      platform: 'youtube',
      snapshot: {
        accountId: sharedAccount.id,
        platform: 'youtube',
        mode: 'live',
        remoteId: sharedAccount.remoteId,
        displayName: sharedAccount.displayName,
        handle: sharedAccount.handle,
      },
      metadata: {
        platform: 'youtube',
        title: 'Previous Upload',
        description: '',
        privacy: 'private',
        madeForKids: false,
        categoryId: '22',
        tags: [],
      },
      status: 'published',
      isRepost: false,
      progress: {},
      attemptCount: 1,
      nextAttemptAt: null,
      lastError: null,
      createdAt: 1_700_000_000_000,
      updatedAt: 1_700_000_000_000,
      completedAt: 1_700_000_000_000,
    };

    const { getByTestId } = await render(
      <DestinationList
        availableAccounts={[sharedAccount]}
        deselectedAccountIds={new Set()}
        blockedAccounts={[]}
        existingDestinations={[existing]}
        onToggleAccount={jest.fn()}
        onReauthorize={jest.fn()}
      />,
    );

    expect(getByTestId('duplicate-warning-acc-shared')).toBeTruthy();
  });
});
