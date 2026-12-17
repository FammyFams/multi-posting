import type { ConfigContext, ExpoConfig } from 'expo/config';

// Dynamic config on top of app.json. Only PUBLIC values are read here (client ids are not secrets).
const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '';
const googleScheme = googleIosClientId ? googleIosClientId.split('.').reverse().join('.') : null;

const PHOTOS_USAGE =
  'Multi-Posting reads the video you choose so it can upload it to the Instagram and YouTube accounts you select.';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Multi-Posting',
  slug: 'multi-posting',
  // Google iOS OAuth redirects to the reversed client id scheme, so it must be registered too.
  scheme: googleScheme ? ['multiposting', googleScheme] : 'multiposting',
  ios: {
    ...config.ios,
    bundleIdentifier: 'com.fammyfams.multiposting',
    supportsTablet: false,
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      NSPhotoLibraryUsageDescription: PHOTOS_USAGE,
      // Owner prefers the classic (pre-Liquid Glass) look, e.g. no glass bubble on the tab bar.
      // Apple's temporary switch: ignored once the app is built with the iOS 27 SDK.
      UIDesignRequiresCompatibility: true,
    },
  },
  android: {
    ...config.android,
    package: 'com.fammyfams.multiposting',
  },
  plugins: [
    ...(config.plugins ?? []),
    [
      'expo-media-library',
      { photosPermission: PHOTOS_USAGE, savePhotosPermission: false, isAccessMediaLocationEnabled: false },
    ],
    [
      'expo-image-picker',
      { photosPermission: PHOTOS_USAGE, cameraPermission: false, microphonePermission: false },
    ],
  ],
});
