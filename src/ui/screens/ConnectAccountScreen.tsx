import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { InstagramConnectSession } from '@/services/appServices.types';
import { AccountAvatar } from '@/ui/components/AccountAvatar';
import { AppIcon } from '@/ui/components/AppIcon';
import { GroupedSection } from '@/ui/components/GroupedSection';
import { PlatformIcon } from '@/ui/components/PlatformIcon';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { TagBadge } from '@/ui/components/StatusChip';
import { ThemedText } from '@/ui/components/ThemedText';
import { useAccounts } from '@/ui/hooks/useAccounts';
import { colors, spacing, touchTarget } from '@/ui/theme';
import { formatHandle } from '@/ui/utils/format';

export function ConnectAccountScreen() {
  const { platform } = useLocalSearchParams<{ platform?: string }>();
  const {
    isYouTubeConfigured,
    isInstagramConfigured,
    connecting,
    actionError,
    clearActionError,
    connectYouTube,
    beginInstagramConnect,
    beginInstagramConnectWithToken,
    completeInstagramConnect,
  } = useAccounts();
  const [pastedToken, setPastedToken] = useState('');

  const [igSession, setIgSession] = useState<InstagramConnectSession | null>(null);
  const [selectedIgIds, setSelectedIgIds] = useState<string[]>([]);
  const sessionRef = useRef<InstagramConnectSession | null>(null);
  const completedRef = useRef(false);

  useEffect(() => {
    sessionRef.current = igSession;
  }, [igSession]);

  useEffect(() => {
    return () => {
      if (sessionRef.current && !completedRef.current) {
        sessionRef.current.cancel();
      }
    };
  }, []);

  const showYouTube = !platform || platform === 'youtube';
  const showInstagram = !platform || platform === 'instagram';

  const handleYouTubeConnect = async () => {
    clearActionError();
    const connected = await connectYouTube();
    if (connected) {
      router.back();
    }
  };

  const handleInstagramSignIn = async () => {
    clearActionError();
    const session = await beginInstagramConnect();
    if (session) {
      completedRef.current = false;
      setIgSession(session);
      setSelectedIgIds(session.candidates.filter((c) => !c.alreadyConnected).map((c) => c.igUserId));
    }
  };

  const handleInstagramToken = async () => {
    clearActionError();
    const session = await beginInstagramConnectWithToken(pastedToken);
    // The pasted user token is not kept anywhere once the Page list is loaded.
    setPastedToken('');
    if (session) {
      completedRef.current = false;
      setIgSession(session);
      setSelectedIgIds(session.candidates.filter((c) => !c.alreadyConnected).map((c) => c.igUserId));
    }
  };

  const toggleCandidate = (igUserId: string) => {
    setSelectedIgIds((prev) =>
      prev.includes(igUserId) ? prev.filter((id) => id !== igUserId) : [...prev, igUserId],
    );
  };

  const handleConfirmInstagram = async () => {
    if (!igSession || selectedIgIds.length === 0) return;
    const connected = await completeInstagramConnect(igSession, selectedIgIds);
    if (connected.length > 0) {
      completedRef.current = true;
      setIgSession(null);
      router.back();
    }
  };

  const handleClose = () => {
    if (igSession && !completedRef.current) {
      igSession.cancel();
      setIgSession(null);
    }
    router.back();
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}
      contentContainerStyle={{
        padding: spacing.base,
        gap: spacing.lg,
        paddingBottom: spacing.xxl,
      }}
    >
      {actionError ? (
        <GroupedSection>
          <View style={{ padding: spacing.base }}>
            <ThemedText variant="footnote" color={colors.destructive} selectable>
              {actionError}
            </ThemedText>
          </View>
        </GroupedSection>
      ) : null}

      {igSession ? (
        <>
          <GroupedSection
            title="Select Instagram accounts"
            footer="Only professional (Business or Creator) accounts linked to a Facebook Page can publish Reels directly."
          >
            {igSession.candidates.length === 0 ? (
              <View style={{ padding: spacing.base, gap: spacing.xs }}>
                <ThemedText variant="headline">No linked Instagram accounts found</ThemedText>
                <ThemedText variant="footnote">
                  None of the Facebook Pages returned from sign-in have a linked Instagram Professional
                  account.
                </ThemedText>
              </View>
            ) : (
              igSession.candidates.map((candidate) => {
                const checked = selectedIgIds.includes(candidate.igUserId);
                const handle = formatHandle(candidate.username);
                const displayName = candidate.name ?? candidate.username ?? candidate.igUserId;
                return (
                  <Pressable
                    key={candidate.igUserId}
                    disabled={candidate.alreadyConnected}
                    onPress={() => toggleCandidate(candidate.igUserId)}
                    accessibilityRole="checkbox"
                    accessibilityLabel={`${displayName}${handle ? ` ${handle}` : ''}, Page ${candidate.pageName}`}
                    accessibilityState={{
                      checked: candidate.alreadyConnected || checked,
                      disabled: candidate.alreadyConnected,
                    }}
                    style={({ pressed }) => ({
                      minHeight: touchTarget.minHeight,
                      paddingHorizontal: spacing.base,
                      paddingVertical: spacing.md,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.md,
                      opacity: candidate.alreadyConnected ? 0.55 : pressed ? 0.75 : 1,
                    })}
                  >
                    <AppIcon
                      sf={candidate.alreadyConnected || checked ? 'checkmark.circle.fill' : 'circle'}
                      md={candidate.alreadyConnected || checked ? 'check_box' : 'check_box_outline_blank'}
                      size={22}
                      color={
                        candidate.alreadyConnected
                          ? colors.tertiaryLabel
                          : checked
                            ? colors.accent
                            : colors.tertiaryLabel
                      }
                    />
                    <AccountAvatar avatarUrl={candidate.avatarUrl} displayName={displayName} size={36} />
                    <View style={{ flex: 1, gap: spacing.xxs }}>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: spacing.sm,
                          flexWrap: 'wrap',
                        }}
                      >
                        <ThemedText variant="body">{displayName}</ThemedText>
                        {candidate.alreadyConnected ? <TagBadge label="Connected" tone="success" /> : null}
                      </View>
                      <ThemedText variant="footnote">
                        {handle ? `${handle} · ` : ''}Page: {candidate.pageName}
                      </ThemedText>
                    </View>
                  </Pressable>
                );
              })
            )}
          </GroupedSection>

          {igSession.pagesWithoutInstagram.length > 0 ? (
            <GroupedSection
              title="Pages without a linked Instagram account"
              footer="To publish to Instagram via one of these Pages: 1) In the Instagram app, switch your account to Professional (Business or Creator). 2) Link it to your Facebook Page under Settings -> Account Center or Meta Business Suite, then sign in again."
            >
              {igSession.pagesWithoutInstagram.map((page) => (
                <View key={page.pageId} style={{ padding: spacing.base, gap: spacing.xxs }}>
                  <ThemedText variant="body">{page.pageName}</ThemedText>
                  <ThemedText variant="footnote">
                    No linked Instagram Professional account detected.
                  </ThemedText>
                </View>
              ))}
            </GroupedSection>
          ) : null}

          <View style={{ gap: spacing.sm }}>
            {igSession.candidates.some((c) => !c.alreadyConnected) ? (
              <PrimaryButton
                title={
                  selectedIgIds.length === 1
                    ? 'Connect 1 Instagram account'
                    : `Connect ${selectedIgIds.length} Instagram accounts`
                }
                disabled={selectedIgIds.length === 0 || connecting}
                loading={connecting}
                onPress={handleConfirmInstagram}
                size="lg"
                testID="confirm-instagram-connect-button"
              />
            ) : null}
            <PrimaryButton title="Cancel" variant="secondary" onPress={handleClose} />
          </View>
        </>
      ) : (
        <>
          {showYouTube ? (
            <GroupedSection
              title="YouTube"
              footer="YouTube connects one channel per authorization using Google OAuth PKCE. Channel identity is verified before every upload."
            >
              <View style={{ padding: spacing.base, gap: spacing.md }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                  <PlatformIcon platform="youtube" size={24} />
                  <View style={{ flex: 1, gap: spacing.xxs }}>
                    <ThemedText variant="headline">Connect YouTube channel</ThemedText>
                    <ThemedText variant="footnote">
                      {isYouTubeConfigured
                        ? 'Sign in with Google and select the channel you want to connect.'
                        : 'Not configured yet. Add the Google OAuth client ID in the app environment to enable YouTube sign-in.'}
                    </ThemedText>
                  </View>
                </View>
                <PrimaryButton
                  title={isYouTubeConfigured ? 'Continue with Google' : 'Not configured yet'}
                  disabled={!isYouTubeConfigured || connecting}
                  loading={connecting}
                  onPress={handleYouTubeConnect}
                  testID="connect-youtube-button"
                />
              </View>
            </GroupedSection>
          ) : null}

          {showInstagram ? (
            <>
              <GroupedSection
                title="Instagram"
                footer="Uses Facebook Login for Business to discover Instagram Professional accounts linked to your Facebook Pages."
              >
                <View style={{ padding: spacing.base, gap: spacing.md }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                    <PlatformIcon platform="instagram" size={24} />
                    <View style={{ flex: 1, gap: spacing.xxs }}>
                      <ThemedText variant="headline">Connect Instagram account</ThemedText>
                      <ThemedText variant="footnote">
                        {isInstagramConfigured
                          ? 'Sign in with Facebook, then choose which linked Instagram Professional accounts to add.'
                          : 'Not configured yet. Configure the Meta app ID and token broker URL to enable Instagram sign-in.'}
                      </ThemedText>
                    </View>
                  </View>
                  {isInstagramConfigured ? (
                    <PrimaryButton
                      title="Continue with Facebook"
                      disabled={connecting}
                      loading={connecting}
                      onPress={handleInstagramSignIn}
                      testID="connect-instagram-button"
                    />
                  ) : null}
                </View>
              </GroupedSection>
              <GroupedSection
                title="Instagram — personal setup"
                footer="Paste a long-lived user token from Meta's Graph API Explorer (extend it in the Access Token Debugger first). The token is only used to find your Page-linked Instagram accounts and is not stored."
              >
                <View style={{ padding: spacing.base, gap: spacing.md }}>
                  <TextInput
                    value={pastedToken}
                    onChangeText={setPastedToken}
                    placeholder="Paste Meta access token"
                    placeholderTextColor={colors.placeholderText}
                    secureTextEntry
                    autoCapitalize="none"
                    autoCorrect={false}
                    textContentType="none"
                    accessibilityLabel="Meta access token"
                    style={{
                      minHeight: touchTarget.minHeight,
                      paddingHorizontal: spacing.md,
                      borderRadius: 10,
                      backgroundColor: colors.tertiarySystemGroupedBackground,
                      color: colors.label,
                    }}
                    testID="instagram-token-input"
                  />
                  <PrimaryButton
                    title="Find my Instagram accounts"
                    disabled={connecting || pastedToken.trim().length < 40}
                    loading={connecting}
                    onPress={handleInstagramToken}
                    testID="connect-instagram-token-button"
                  />
                </View>
              </GroupedSection>
            </>
          ) : null}

          <PrimaryButton title="Close" variant="secondary" onPress={handleClose} />
        </>
      )}
    </ScrollView>
  );
}
