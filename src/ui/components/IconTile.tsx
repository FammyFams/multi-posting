import React from 'react';
import { View, type ColorValue } from 'react-native';
import type { AndroidSymbol, SFSymbol } from 'expo-symbols';
import { AppIcon } from '@/ui/components/AppIcon';
import { colors } from '@/ui/theme';

export interface IconTileProps {
  sf: SFSymbol;
  md: AndroidSymbol;
  color: ColorValue;
  size?: number;
}

/** iOS Settings-style row icon: a small solid colour tile with a white glyph. */
export function IconTile({ sf, md, color, size = 30 }: IconTileProps) {
  return (
    <View
      style={{
        width: size,
        height: size,
        // Settings tiles use ~23% corner radius.
        borderRadius: Math.round(size * 0.23),
        borderCurve: 'continuous',
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AppIcon sf={sf} md={md} size={Math.round(size * 0.58)} color={colors.onTint} weight="medium" />
    </View>
  );
}
