import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { format } from 'date-fns';
import { ChevronRight } from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { MEAL_ICONS, mealCalories, mealTypeLabel } from '@/components/today/MealList';
import { useTheme } from '@/contexts/ThemeContext';
import type { MealWithItems } from '@/types/models';

/** Read-only open meal row (past days): icon, type + foods, kcal. */
export function MealRow({ meal, onPress }: { meal: MealWithItems; onPress?: () => void }) {
  const { colors } = useTheme();
  const MealIcon = MEAL_ICONS[meal.meal_type];
  const foods = meal.items.map((i) => i.food_name).join(', ');
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.65 : 1 }]}
    >
      <View style={[styles.icon, { backgroundColor: `${colors.calories}1F` }]}>
        <MealIcon size={19} color={colors.calories} strokeWidth={2} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="bodyL">
          {mealTypeLabel(meal.meal_type)}
          <AppText variant="labelS" faint>
            {'  '}
            {format(new Date(meal.logged_at), 'HH:mm')}
          </AppText>
        </AppText>
        <AppText variant="labelS" faint numberOfLines={1}>
          {foods || meal.name}
        </AppText>
      </View>
      <AppText variant="bodyStrong" tabular>
        {Math.round(mealCalories(meal)).toLocaleString()}
        <AppText variant="labelS" faint>
          {' '}
          kcal
        </AppText>
      </AppText>
      {onPress ? <ChevronRight size={17} color={colors.textTertiary} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  icon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
});
