import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Hairline } from '@/components/ui/Hairline';
import { PressableScale } from '@/components/ui/PressableScale';
import { useTheme } from '@/contexts/ThemeContext';
import type { SavedMeal } from '@/types/models';
import { savedMealCalories } from '@/utils/savedMeals';

/** A saved meal: the pill logs it, the name puts its foods in the basket. */
export function SavedMealRow({
  meal,
  action,
  disabled,
  onAction,
  onOpen,
  onEdit,
}: {
  meal: SavedMeal;
  action: string;
  disabled?: boolean;
  onAction: () => void;
  onOpen: () => void;
  onEdit: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View>
      <View style={styles.row}>
        <Pressable
          style={styles.main}
          onPress={onOpen}
          onLongPress={onEdit}
          accessibilityRole="button"
          accessibilityLabel={`${meal.name}, add to basket`}
          accessibilityHint="Hold to edit"
        >
          <AppText variant="bodyL" numberOfLines={1}>
            {meal.name}
          </AppText>
          <AppText variant="labelS" faint numberOfLines={1}>
            {Math.round(savedMealCalories(meal)).toLocaleString()} kcal ·{' '}
            {meal.items.map((i) => i.food_name).join(', ')}
          </AppText>
        </Pressable>
        <PressableScale
          onPress={onAction}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={`${action} ${meal.name}`}
          style={[styles.pill, { backgroundColor: colors.lime, opacity: disabled ? 0.5 : 1 }]}
        >
          <AppText variant="labelM" color={colors.onLime}>
            {action}
          </AppText>
        </PressableScale>
      </View>
      <Hairline />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  main: { flex: 1, gap: 2 },
  pill: { height: 36, paddingHorizontal: 18, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
