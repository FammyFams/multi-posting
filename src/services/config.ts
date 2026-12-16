// Public configuration only. EXPO_PUBLIC_* values are compiled into the app bundle and are NOT secret.
// Register them with `eas env:create` for cloud builds (see vault: Multi-Posting - Manual Steps).

export const appConfig = {
  googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '',
  metaAppId: process.env.EXPO_PUBLIC_META_APP_ID ?? '',
  /** Base URL of the Meta token broker Worker, e.g. https://multiposting-broker.<name>.workers.dev */
  metaBrokerUrl: process.env.EXPO_PUBLIC_META_BROKER_URL ?? '',
  metaGraphVersion: 'v27.0',
  appScheme: 'multiposting',
} as const;

export function isYouTubeConfigured(): boolean {
  return /^[\w-]+\.apps\.googleusercontent\.com$/.test(appConfig.googleIosClientId);
}

export function isInstagramConfigured(): boolean {
  return /^\d+$/.test(appConfig.metaAppId) && appConfig.metaBrokerUrl.startsWith('https://');
}

/** Google iOS clients redirect to the reversed client id scheme. */
export function googleRedirectUri(): string {
  const reversed = appConfig.googleIosClientId.split('.').reverse().join('.');
  return `${reversed}:/oauth2redirect`;
}
