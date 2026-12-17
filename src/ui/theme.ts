import { DynamicColorIOS, Platform, StyleSheet, type ColorValue, type TextStyle } from 'react-native';
import { Color } from 'expo-router';

/**
 * Brand accent ("Multi-Posting indigo"). A light/dark pair wrapped in DynamicColorIOS so it stays
 * static-safe (usable at module scope) and still flips with the system appearance on iOS.
 * Light #4F46E5 gives 6.3:1 against white; dark #6E66F5 keeps white button labels legible.
 */
const BRAND_LIGHT = '#4F46E5';
const BRAND_DARK = '#6E66F5';

function brandColor(): ColorValue {
  if (process.env.EXPO_OS === 'ios') return DynamicColorIOS({ light: BRAND_LIGHT, dark: BRAND_DARK });
  return process.env.EXPO_OS === 'android' ? Color.android.dynamic.primary : BRAND_LIGHT;
}

function pickColor(ios: ColorValue, android: ColorValue, fallback: string): ColorValue {
  return Platform.select({ ios, android, default: fallback }) ?? fallback;
}

export const colors = {
  label: pickColor(Color.ios.label, Color.android.dynamic.onSurface, '#000000'),
  secondaryLabel: pickColor(Color.ios.secondaryLabel, Color.android.dynamic.onSurfaceVariant, '#3C3C43'),
  tertiaryLabel: pickColor(Color.ios.tertiaryLabel, Color.android.dynamic.outline, '#8E8E93'),
  placeholderText: pickColor(Color.ios.placeholderText, Color.android.dynamic.outline, '#8E8E93'),

  systemBackground: pickColor(Color.ios.systemBackground, Color.android.dynamic.surface, '#FFFFFF'),
  secondarySystemBackground: pickColor(
    Color.ios.secondarySystemBackground,
    Color.android.dynamic.surfaceContainerLow,
    '#F2F2F7',
  ),
  tertiarySystemBackground: pickColor(
    Color.ios.tertiarySystemBackground,
    Color.android.dynamic.surfaceContainer,
    '#FFFFFF',
  ),
  systemGroupedBackground: pickColor(
    Color.ios.systemGroupedBackground,
    Color.android.dynamic.surfaceContainerLowest,
    '#F2F2F7',
  ),
  secondarySystemGroupedBackground: pickColor(
    Color.ios.secondarySystemGroupedBackground,
    Color.android.dynamic.surfaceContainerLow,
    '#FFFFFF',
  ),
  tertiarySystemGroupedBackground: pickColor(
    Color.ios.tertiarySystemGroupedBackground,
    Color.android.dynamic.surfaceContainerHigh,
    '#F2F2F7',
  ),

  separator: pickColor(Color.ios.separator, Color.android.dynamic.outlineVariant, '#C6C6C8'),
  opaqueSeparator: pickColor(Color.ios.opaqueSeparator, Color.android.dynamic.outline, '#C6C6C8'),

  systemFill: pickColor(Color.ios.systemFill, Color.android.dynamic.surfaceVariant, '#E5E5EA'),
  secondarySystemFill: pickColor(
    Color.ios.secondarySystemFill,
    Color.android.dynamic.surfaceContainerHigh,
    '#E9E9EB',
  ),
  tertiarySystemFill: pickColor(
    Color.ios.tertiarySystemFill,
    Color.android.dynamic.surfaceContainer,
    '#F2F2F7',
  ),

  accent: brandColor(),
  link: brandColor(),
  success: pickColor(Color.ios.systemGreen, Color.android.dynamic.tertiary, '#34C759'),
  warning: pickColor(Color.ios.systemOrange, Color.android.dynamic.secondary, '#FF9500'),
  destructive: pickColor(Color.ios.systemRed, Color.android.dynamic.error, '#FF3B30'),
  indigo: pickColor(Color.ios.systemIndigo, Color.android.dynamic.secondary, '#5856D6'),
  gray: pickColor(Color.ios.systemGray, Color.android.dynamic.outline, '#8E8E93'),
  gray4: pickColor(Color.ios.systemGray4, Color.android.dynamic.outlineVariant, '#D1D1D6'),
  gray5: pickColor(Color.ios.systemGray5, Color.android.dynamic.surfaceVariant, '#E5E5EA'),

  // Deliberately fixed: platform brand colours are the same in light and dark mode.
  youtube: '#FF0033' as ColorValue,
  instagram: '#DD2A7B' as ColorValue,

  // Deliberately fixed: text on a solid accent/destructive fill stays light in both modes.
  onTint: '#FFFFFF' as ColorValue,
} as const;

/** iOS system colour on iOS; the same vivid hue on Android (Material You would mute it). */
function vivid(ios: ColorValue, hex: string): ColorValue {
  return process.env.EXPO_OS === 'ios' ? ios : hex;
}

/**
 * Vivid accents (iOS system colours, so they adapt to dark mode). Used for group colours and
 * Settings-style icon tiles; never for body text.
 */
export const palette = {
  pink: vivid(Color.ios.systemPink, '#FF2D55'),
  orange: vivid(Color.ios.systemOrange, '#FF9500'),
  yellow: vivid(Color.ios.systemYellow, '#FFCC00'),
  green: vivid(Color.ios.systemGreen, '#34C759'),
  mint: vivid(Color.ios.systemMint, '#00C7BE'),
  teal: vivid(Color.ios.systemTeal, '#30B0C7'),
  blue: vivid(Color.ios.systemBlue, '#007AFF'),
  purple: vivid(Color.ios.systemPurple, '#AF52DE'),
  red: vivid(Color.ios.systemRed, '#FF3B30'),
  gray: vivid(Color.ios.systemGray, '#8E8E93'),
} as const;

/**
 * Soft tinted fills behind coloured text (badges, banners). Translucent, so one value reads on
 * light and dark backgrounds.
 */
export const softFill = {
  accent: 'rgba(99, 91, 255, 0.14)',
  success: 'rgba(52, 199, 89, 0.16)',
  warning: 'rgba(255, 149, 0, 0.16)',
  destructive: 'rgba(255, 59, 48, 0.14)',
  neutral: 'rgba(142, 142, 147, 0.16)',
} as const;

const GROUP_COLORS = [
  palette.pink,
  palette.orange,
  palette.green,
  palette.teal,
  palette.blue,
  palette.purple,
  palette.mint,
  palette.yellow,
] as const;

/** Stable colour for a group, derived from its id so it never changes between launches. */
export function groupColor(groupId: string): ColorValue {
  let hash = 0;
  for (let i = 0; i < groupId.length; i++) hash = (hash * 31 + groupId.charCodeAt(i)) | 0;
  return GROUP_COLORS[Math.abs(hash) % GROUP_COLORS.length] ?? palette.blue;
}

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 10,
  lg: 12,
  xl: 16,
  /** iOS 26 inset-grouped sections and hero media. */
  section: 24,
  full: 9999,
} as const;

export const shadows = {
  card: '0 1px 2px rgba(0, 0, 0, 0.06)',
  raised: '0 3px 10px rgba(0, 0, 0, 0.12)',
} as const;

export const touchTarget = {
  minHeight: 44,
  minWidth: 44,
} as const;

/** Instagram's brand gradient, for experimental_backgroundImage (New Architecture). */
export const INSTAGRAM_GRADIENT = 'linear-gradient(45deg, #F58529 0%, #DD2A7B 55%, #8134AF 100%)';

export const hairline = StyleSheet.hairlineWidth;

export const typography = {
  largeTitle: {
    fontSize: 34,
    lineHeight: 41,
    fontWeight: '700',
    color: colors.label,
  },
  title2: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    color: colors.label,
  },
  title3: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '600',
    color: colors.label,
  },
  headline: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    color: colors.label,
  },
  body: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '400',
    color: colors.label,
  },
  callout: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '400',
    color: colors.label,
  },
  subhead: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '400',
    color: colors.secondaryLabel,
  },
  footnote: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400',
    color: colors.secondaryLabel,
  },
  caption1: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
    color: colors.secondaryLabel,
  },
  caption2: {
    fontSize: 11,
    lineHeight: 13,
    fontWeight: '600',
    color: colors.secondaryLabel,
  },
} as const satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;

export interface YouTubeCategoryOption {
  id: string;
  label: string;
}

export const YOUTUBE_CATEGORIES: readonly YouTubeCategoryOption[] = [
  { id: '22', label: 'People & Blogs' },
  { id: '24', label: 'Entertainment' },
  { id: '20', label: 'Gaming' },
  { id: '10', label: 'Music' },
  { id: '26', label: 'Howto & Style' },
  { id: '27', label: 'Education' },
  { id: '28', label: 'Science & Technology' },
  { id: '17', label: 'Sports' },
  { id: '23', label: 'Comedy' },
  { id: '1', label: 'Film & Animation' },
  { id: '19', label: 'Travel & Events' },
  { id: '25', label: 'News & Politics' },
  { id: '2', label: 'Autos & Vehicles' },
  { id: '15', label: 'Pets & Animals' },
  { id: '29', label: 'Nonprofits & Activism' },
] as const;

export function getYouTubeCategoryLabel(categoryId: string): string {
  return YOUTUBE_CATEGORIES.find((c) => c.id === categoryId)?.label ?? `Category ${categoryId}`;
}
