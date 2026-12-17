import React from 'react';
import { StyleSheet, View } from 'react-native';
import { format } from 'date-fns';
import {
  Apple,
  ChevronRight,
  Moon,
  Plus,
  Sun,
  Sunrise,
  type LucideIcon,
} from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { Hairline } from '@/components/ui/Hairline';
import { PressableScale } from '@/components/ui/PressableScale';
import { useTheme } from '@/contexts/ThemeContext';
import { MEAL_TYPES } from '@/constants/config';
import type { MealType, MealWithItems } from '@/types/models';

export const MEAL_ICONS: Record<MealType, LucideIcon> = {
  breakfast: Sunrise,
  lunch: Sun,
  dinner: Moon,
  snack: Apple,
};

export function mealTypeLabel(type: MealType) {
  return MEAL_TYPES.find((m) => m.value === type)?.label ?? type;
}

export function mealCalories(meal: MealWithItems) {
  return meal.items.reduce((s, i) => s + i.calories, 0);
}

/** Which meal to suggest next, from the clock and what's already logged. */
export function nextMealType(meals: MealWithItems[], now = new Date()): MealType {
  const logged = new Set(meals.map((m) => m.meal_type));
  const h = now.getHours();
  const byClock: MealType = h < 11 ? 'breakfast' : h < 16 ? 'lunch' : 'dinner';
  return logged.has(byClock) ? 'snack' : byClock;
}

interface MealListProps {
  meals: MealWithItems[];
  nextType: MealType;
  remainingKcal: number;
  remainingProtein: number;
  onOpenMeal: (mealId: string) => void;
  onAddMeal: (type: MealType) => void;
}

/** Today's meals as an open list (no cards), ending in a suggested next slot. */
export function MealList({
  meals,
  nextType,
  remainingKcal,
  remainingProtein,
  onOpenMeal,
  onAddMeal,
}: MealListProps) {
  const { colors } = useTheme();
  const tint: Record<MealType, string> = {
    breakfast: colors.carbs,
    lunch: colors.calories,
    dinner: colors.protein,
    snack: colors.fat,
  };

  const slotMeta =
    remainingKcal > 0
      ? `Fits ~${Math.round(remainingKcal).toLocaleString()} kcal${
          remainingProtein > 5 ? ` · ${Math.round(remainingProtein)} g protein` : ''
        }`
      : 'Goal reached — keep it light';

  return (
    <View>
      {meals.map((meal) => {
        const Icon = MEAL_ICONS[meal.meal_type];
        const label = mealTypeLabel(meal.meal_type);
        const kcal = Math.round(mealCalories(meal));
        return (
          <View key={meal.id}>
            <PressableScale
              haptic={false}
              accessibilityRole="button"
              accessibilityLabel={`${meal.name || label}, ${kcal} calories`}
              onPress={() => onOpenMeal(meal.id)}
              style={styles.row}
            >
              <View style={[styles.tile, { backgroundColor: `${tint[meal.meal_type]}24` }]}>
                <Icon size={22} color={tint[meal.meal_type]} strokeWidth={1.9} />
              </View>
              <View style={styles.text}>
                <AppText variant="bodyL" numberOfLines={1}>
                  {meal.name || label}
                </AppText>
                <AppText variant="labelS" faint numberOfLines={1}>
                  {label} · {format(new Date(meal.logged_at), 'HH:mm')} · {meal.items.length}{' '}
                  item{meal.items.length === 1 ? '' : 's'}
                </AppText>
              </View>
              <View style={styles.kcal}>
                <AppText variant="number" tabular>
                  {kcal}
                </AppText>
                <AppText variant="labelS" faint>
                  kcal
                </AppText>
              </View>
            </PressableScale>
            <Hairline />
          </View>
        );
      })}

      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`Add ${mealTypeLabel(nextType)}`}
        onPress={() => onAddMeal(nextType)}
        style={styles.row}
      >
        <View style={[styles.tile, styles.dashed, { borderColor: colors.textTertiary }]}>
          <Plus size={20} color={colors.textSecondary} strokeWidth={2} />
        </View>
        <View style={styles.text}>
          <AppText variant="bodyL">Add {mealTypeLabel(nextType).toLowerCase()}</AppText>
          <AppText variant="labelS" faint numberOfLines={1}>
            {slotMeta}
          </AppText>
        </View>
        <ChevronRight size={20} color={colors.textTertiary} />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
  },
  tile: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dashed: { borderWidth: 1.5, borderStyle: 'dashed' },
  text: { flex: 1, gap: 2 },
  kcal: { alignItems: 'flex-end' },
});
