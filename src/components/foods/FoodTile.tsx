import React from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useFoodPhoto } from '@/services/photos/foodPhotos';
import { useTheme } from '@/contexts/ThemeContext';
import type { ThemeColors } from '@/theme/tokens';
import type { Food } from '@/types/models';

type MacroKey = 'protein' | 'carbs' | 'fat';

/** Which macro supplies most of a food's calories. */
export function dominantMacro(food: Pick<Food, 'protein_g' | 'carbs_g' | 'fat_g'>): MacroKey {
  const p = food.protein_g * 4;
  const c = food.carbs_g * 4;
  const f = food.fat_g * 9;
  if (p >= c && p >= f) return 'protein';
  return c >= f ? 'carbs' : 'fat';
}

export function macroColor(colors: ThemeColors, food: Pick<Food, 'protein_g' | 'carbs_g' | 'fat_g'>) {
  return colors[dominantMacro(food)];
}

interface FoodTileProps {
  food: Pick<Food, 'name' | 'protein_g' | 'carbs_g' | 'fat_g'> & {
    brand?: string | null;
    image_url?: string | null;
  };
  size?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Typographic food mark: the food's initial on a soft tint of its dominant
 * macro colour. The user's own photo wins, then the product photo.
 */
export function FoodTile({ food, size = 44, radius, style }: FoodTileProps) {
  const { colors } = useTheme();
  const tint = macroColor(colors, food);
  const initial = food.name.trim().charAt(0).toUpperCase() || '·';
  const r = radius ?? Math.round(size * 0.32);
  const photo = useFoodPhoto(food) ?? food.image_url;
  if (photo) {
    return (
      <View
        style={[
          styles.tile,
          { width: size, height: size, borderRadius: r, backgroundColor: colors.surface, overflow: 'hidden' },
          style,
        ]}
      >
        <Image source={{ uri: photo }} style={{ width: size, height: size }} resizeMode="cover" />
      </View>
    );
  }
  return (
    <View
      style={[
        styles.tile,
        {
          width: size,
          height: size,
          borderRadius: r,
          backgroundColor: `${tint}24`,
        },
        style,
      ]}
    >
      <AppText
        variant="titleM"
        color={tint}
        style={{ fontSize: size * 0.42, lineHeight: size * 0.5 }}
      >
        {initial}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
});
