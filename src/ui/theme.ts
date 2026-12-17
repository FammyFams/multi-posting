import { DynamicColorIOS, Platform, StyleSheet, type ColorValue, type TextStyle } from 'react-native';
import { Color } from 'expo-router';

/**
 * "Meadow" palette (owner choice, 2026-12-17): white cards on a pale green-grey field, deep green
 * accent, matching the sheep icon. Contrast (light / dark): label on screen 13.05 / 16.77, label on
 * card 15.53 / 11.81, white on accent 7.17 / 5.4+. All pass WCAG AA.
 */
export const MEADOW = {
  light: {
    screen: '#E4EBE1',
    card: '#FCFDF9',
    accent: '#286247',
    link: '#286247',
    label: '#19251D',
    softTint: '#D5E7D8',
  },
  dark: {
    screen: '#101813',
    card: '#27362C',
    accent: '#357658',
    link: '#99DAB2',
    label: '#F3F8EF',
    softTint: '#304C39',
  },
} as const;

/**
 * A light/dark pair. On iOS it is wrapped in DynamicColorIOS, so it stays static-safe (usable at
 * module scope) and still flips with the system appearance. Android (test-only here) stays light.
 */
function dual(light: string, dark: string): ColorValue {
  return process.env.EXPO_OS === 'ios' ? DynamicColorIOS({ light, dark }) : light;
}

function pickColor(ios: ColorValue, android: ColorValue, fallback: string): ColorValue {
  return Platform.select({ ios, android, default: fallback }) ?? fallback;
}

export const colors = {
  label: dual(MEADOW.light.label, MEADOW.dark.label),
  secondaryLabel: pickColor(Color.ios.secondaryLabel, '#55645A', '#55645A'),
  tertiaryLabel: pickColor(Color.ios.tertiaryLabel, '#7F8C83', '#7F8C83'),
  placeholderText: pickColor(Color.ios.placeholderText, '#7F8C83', '#7F8C83'),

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
  // Screen = the meadow field; cards = near-white "sheep".
  systemGroupedBackground: dual(MEADOW.light.screen, MEADOW.dark.screen),
  secondarySystemGroupedBackground: dual(MEADOW.light.card, MEADOW.dark.card),
  tertiarySystemGroupedBackground: dual(MEADOW.light.screen, MEADOW.dark.screen),

  separator: pickColor(Color.ios.separator, '#C9D3C6', '#C9D3C6'),
  opaqueSeparator: pickColor(Color.ios.opaqueSeparator, '#B7C2B3', '#B7C2B3'),

  // Fills tinted toward the accent green so chips and inputs sit in the palette.
  systemFill: dual('rgba(40, 98, 71, 0.18)', 'rgba(153, 218, 178, 0.22)'),
  secondarySystemFill: dual('rgba(40, 98, 71, 0.14)', 'rgba(153, 218, 178, 0.18)'),
  tertiarySystemFill: dual('rgba(40, 98, 71, 0.09)', 'rgba(153, 218, 178, 0.13)'),

  accent: dual(MEADOW.light.accent, MEADOW.dark.accent),
  link: dual(MEADOW.light.link, MEADOW.dark.link),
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
  accent: 'rgba(40, 98, 71, 0.14)',
  success: 'rgba(52, 199, 89, 0.16)',
  warning: 'rgba(255, 149, 0, 0.16)',
  destructive: 'rgba(255, 59, 48, 0.14)',
  neutral: 'rgba(142, 142, 147, 0.16)',
} as const;

// Earthy solids that keep white chip text at 5.4:1 or better (the iOS system orange was 2.2:1).
const GROUP_COLORS: readonly ColorValue[] = [
  '#B33062', // berry
  '#A45116', // earthy orange
  '#25734A', // moss
  '#116E83', // teal
  '#305CB2', // slate blue
  '#8243A6', // purple
  '#167368', // mint
  '#886409', // ochre
];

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
