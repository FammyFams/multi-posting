import React from 'react';
import { Text, type ColorValue, type TextProps, type TextStyle } from 'react-native';
import { typography, type TypographyVariant } from '@/ui/theme';

export interface ThemedTextProps extends TextProps {
  variant?: TypographyVariant;
  color?: ColorValue;
  tabularNums?: boolean;
}

export function ThemedText({
  variant = 'body',
  color,
  tabularNums = false,
  style,
  ...rest
}: ThemedTextProps) {
  const extraStyle: TextStyle = {
    ...(color !== undefined ? { color } : {}),
    ...(tabularNums ? { fontVariant: ['tabular-nums'] } : {}),
  };
  return <Text style={[typography[variant], extraStyle, style]} {...rest} />;
}
