import React, { Children, isValidElement, type ReactNode } from 'react';
import { Pressable, View, type ColorValue, type StyleProp, type ViewStyle } from 'react-native';
import { Host, Picker, Switch } from '@expo/ui';
import { AppIcon } from '@/ui/components/AppIcon';
import { ThemedText } from '@/ui/components/ThemedText';
import { colors, hairline, radius, spacing, touchTarget } from '@/ui/theme';

export interface GroupedSectionProps {
  title?: string;
  footer?: string;
  headerRight?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  inset?: boolean;
}

export function GroupedSection({
  title,
  footer,
  headerRight,
  children,
  style,
  contentStyle,
  inset = true,
}: GroupedSectionProps) {
  const validChildren = Children.toArray(children).filter(
    (child) => isValidElement(child) || (typeof child === 'string' && child.trim().length > 0),
  );

  return (
    <View style={[{ gap: spacing.sm }, style]}>
      {(title || headerRight) && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: spacing.base,
          }}
        >
          {title ? (
            <ThemedText
              variant="subhead"
              color={colors.secondaryLabel}
              style={{ fontWeight: '600' }}
              accessibilityRole="header"
            >
              {title}
            </ThemedText>
          ) : (
            <View />
          )}
          {headerRight}
        </View>
      )}
      <View
        style={[
          {
            backgroundColor: colors.secondarySystemGroupedBackground,
            borderRadius: inset ? radius.section : 0,
            borderCurve: 'continuous',
            overflow: 'hidden',
          },
          contentStyle,
        ]}
      >
        {validChildren.map((child, index) => (
          <React.Fragment key={isValidElement(child) && child.key != null ? child.key : index}>
            {index > 0 && (
              <View
                style={{
                  height: hairline,
                  backgroundColor: colors.separator,
                  marginLeft: spacing.base,
                }}
              />
            )}
            {child}
          </React.Fragment>
        ))}
      </View>
      {footer ? (
        <ThemedText
          variant="footnote"
          color={colors.secondaryLabel}
          style={{ paddingHorizontal: spacing.base }}
        >
          {footer}
        </ThemedText>
      ) : null}
    </View>
  );
}

export interface GroupedRowProps {
  title: string;
  subtitle?: string;
  titleColor?: ColorValue;
  leading?: ReactNode;
  trailing?: ReactNode;
  chevron?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function GroupedRow({
  title,
  subtitle,
  titleColor,
  leading,
  trailing,
  chevron = false,
  onPress,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
  style,
}: GroupedRowProps) {
  const content = (
    <View
      style={[
        {
          minHeight: touchTarget.minHeight,
          paddingHorizontal: spacing.base,
          paddingVertical: spacing.md,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          opacity: disabled ? 0.45 : 1,
        },
        style,
      ]}
    >
      {leading}
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <ThemedText variant="body" color={titleColor ?? colors.label}>
          {title}
        </ThemedText>
        {subtitle ? (
          <ThemedText variant="footnote" color={colors.secondaryLabel}>
            {subtitle}
          </ThemedText>
        ) : null}
      </View>
      {trailing}
      {chevron ? (
        <AppIcon sf="chevron.right" md="chevron_right" size={14} color={colors.tertiaryLabel} />
      ) : null}
    </View>
  );

  if (!onPress) {
    return (
      <View testID={testID} accessibilityLabel={accessibilityLabel}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (subtitle ? `${title}, ${subtitle}` : title)}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.tertiarySystemFill : undefined,
      })}
    >
      {content}
    </Pressable>
  );
}

export interface SwitchRowProps {
  title: string;
  /** Optional leading icon, e.g. an IconTile. */
  icon?: ReactNode;
  subtitle?: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  testID?: string;
}

export function SwitchRow({
  title,
  icon,
  subtitle,
  value,
  onValueChange,
  disabled = false,
  testID,
}: SwitchRowProps) {
  return (
    <View
      accessible
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityState={{ checked: value, disabled }}
      style={{
        minHeight: touchTarget.minHeight,
        paddingHorizontal: spacing.base,
        paddingVertical: spacing.md,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: spacing.md,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {icon}
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <ThemedText variant="body">{title}</ThemedText>
        {subtitle ? (
          <ThemedText variant="footnote" color={colors.secondaryLabel}>
            {subtitle}
          </ThemedText>
        ) : null}
      </View>
      <Host matchContents>
        <Switch value={value} onValueChange={onValueChange} disabled={disabled} testID={testID} />
      </Host>
    </View>
  );
}

export interface PickerOption<T extends string | number> {
  label: string;
  value: T;
}

export interface PickerRowProps<T extends string | number> {
  title: string;
  icon?: ReactNode;
  subtitle?: string;
  selectedValue: T;
  options: readonly PickerOption<T>[];
  onValueChange: (value: T) => void;
  disabled?: boolean;
  testID?: string;
}

export function PickerRow<T extends string | number>({
  title,
  icon,
  subtitle,
  selectedValue,
  options,
  onValueChange,
  disabled = false,
  testID,
}: PickerRowProps<T>) {
  return (
    <View
      style={{
        minHeight: touchTarget.minHeight,
        paddingHorizontal: spacing.base,
        paddingVertical: spacing.md,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: spacing.md,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {icon}
      <View style={{ flex: 1, minWidth: 120, gap: spacing.xxs }}>
        <ThemedText variant="body">{title}</ThemedText>
        {subtitle ? (
          <ThemedText variant="footnote" color={colors.secondaryLabel}>
            {subtitle}
          </ThemedText>
        ) : null}
      </View>
      {/* Capped so Android's full-width dropdown cannot crush the title. */}
      <View style={{ flexShrink: 1, maxWidth: '50%' }}>
        <Host matchContents>
          <Picker
            selectedValue={selectedValue}
            onValueChange={onValueChange}
            enabled={!disabled}
            accessibilityLabel={title}
            testID={testID}
          >
            {options.map((option) => (
              <Picker.Item key={String(option.value)} label={option.label} value={option.value} />
            ))}
          </Picker>
        </Host>
      </View>
    </View>
  );
}
