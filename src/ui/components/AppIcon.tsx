import React from 'react';
import { type ColorValue, type StyleProp, type ViewStyle } from 'react-native';
import { SymbolView, type AndroidSymbol, type SFSymbol, type SymbolWeight } from 'expo-symbols';
import { colors } from '@/ui/theme';

export interface AppIconProps {
  sf: SFSymbol;
  md: AndroidSymbol;
  size?: number;
  color?: ColorValue;
  weight?: SymbolWeight;
  style?: StyleProp<ViewStyle>;
}

export function AppIcon({
  sf,
  md,
  size = 20,
  color = colors.label,
  weight = 'regular',
  style,
}: AppIconProps) {
  return (
    <SymbolView
      name={{ ios: sf, android: md, web: md }}
      size={size}
      tintColor={color}
      weight={weight}
      resizeMode="scaleAspectFit"
      style={[{ width: size, height: size }, style]}
    />
  );
}
