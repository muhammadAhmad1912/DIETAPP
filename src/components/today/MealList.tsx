import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { format } from 'date-fns';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import * as Haptics from 'expo-haptics';
import {
  Apple,
  ChevronRight,
  Moon,
  Plus,
  Sun,
  Sunrise,
  Trash2,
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
  /** A just-logged meal: it slides in and glows briefly. */
  highlightId?: string | null;
  onOpenMeal: (mealId: string) => void;
  onAddMeal: (type: MealType) => void;
  onDeleteMeal: (mealId: string) => void;
}

const ROW_H = 80;

/** Today's meals as an open list (no cards), ending in a suggested next slot. */
export function MealList({
  meals,
  nextType,
  remainingKcal,
  remainingProtein,
  highlightId,
  onOpenMeal,
  onAddMeal,
  onDeleteMeal,
}: MealListProps) {
  const { colors } = useTheme();
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const slotMeta =
    remainingKcal > 0
      ? `Fits ~${Math.round(remainingKcal).toLocaleString()} kcal${
          remainingProtein > 5 ? ` · ${Math.round(remainingProtein)} g protein` : ''
        }`
      : 'Goal reached — keep it light';

  return (
    <View>
      {meals.map((meal) => (
        <Animated.View
          key={meal.id}
          entering={meal.id === highlightId ? FadeInDown.springify().damping(16) : undefined}
          exiting={FadeOut.duration(180)}
          layout={LinearTransition.springify().damping(18)}
        >
          <MealRow
            meal={meal}
            highlighted={meal.id === highlightId}
            confirming={confirmId === meal.id}
            onOpen={() => onOpenMeal(meal.id)}
            onAskDelete={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              setConfirmId(meal.id);
            }}
            onCancelDelete={() => setConfirmId(null)}
            onConfirmDelete={() => {
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              setConfirmId(null);
              onDeleteMeal(meal.id);
            }}
          />
          <Hairline />
        </Animated.View>
      ))}

      <Animated.View layout={LinearTransition.springify().damping(18)}>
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
      </Animated.View>
    </View>
  );
}

function MealRow({
  meal,
  highlighted,
  confirming,
  onOpen,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  meal: MealWithItems;
  highlighted: boolean;
  confirming: boolean;
  onOpen: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  const { colors } = useTheme();
  const tint: Record<MealType, string> = {
    breakfast: colors.carbs,
    lunch: colors.calories,
    dinner: colors.protein,
    snack: colors.fat,
  };
  const Icon = MEAL_ICONS[meal.meal_type];
  const label = mealTypeLabel(meal.meal_type);
  const name = meal.name || label;
  const kcal = Math.round(mealCalories(meal));

  // Lime wash that fades out after a fresh log.
  const glow = useSharedValue(0);
  useEffect(() => {
    if (!highlighted) return;
    glow.value = 1;
    glow.value = withDelay(900, withTiming(0, { duration: 1100 }));
  }, [highlighted, glow]);
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));

  if (confirming) {
    return (
      <Animated.View
        entering={FadeIn.duration(160)}
        style={[styles.confirm, { backgroundColor: `${colors.danger}14` }]}
      >
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            Delete {name}?
          </AppText>
          <AppText variant="labelS" muted>
            {kcal} kcal will be removed
          </AppText>
        </View>
        <Pressable
          onPress={onCancelDelete}
          style={[styles.confirmBtn, { backgroundColor: colors.surface }]}
          accessibilityRole="button"
        >
          <AppText variant="labelM">Cancel</AppText>
        </Pressable>
        <Pressable
          onPress={onConfirmDelete}
          style={[styles.confirmBtn, { backgroundColor: colors.danger }]}
          accessibilityRole="button"
          accessibilityLabel={`Delete ${name}`}
        >
          <AppText variant="labelM" color="#FFFFFF">
            Delete
          </AppText>
        </Pressable>
      </Animated.View>
    );
  }

  return (
    <ReanimatedSwipeable
      friction={1.6}
      rightThreshold={44}
      overshootRight={false}
      renderRightActions={(_progress, _translation, methods) => (
        <Pressable
          onPress={() => {
            methods.close();
            onAskDelete();
          }}
          style={[styles.swipeAction, { backgroundColor: colors.danger }]}
          accessibilityRole="button"
          accessibilityLabel={`Delete ${name}`}
        >
          <Trash2 size={20} color="#FFFFFF" strokeWidth={2} />
          <AppText variant="labelS" color="#FFFFFF">
            Delete
          </AppText>
        </Pressable>
      )}
    >
      <View style={{ backgroundColor: colors.background }}>
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.glow, { backgroundColor: `${colors.lime}66` }, glowStyle]}
        />
        <PressableScale
          haptic={false}
          accessibilityRole="button"
          accessibilityLabel={`${name}, ${kcal} calories`}
          accessibilityHint="Swipe left to delete"
          onPress={onOpen}
          style={styles.row}
        >
          <View style={[styles.tile, { backgroundColor: `${tint[meal.meal_type]}24` }]}>
            <Icon size={22} color={tint[meal.meal_type]} strokeWidth={1.9} />
          </View>
          <View style={styles.text}>
            <AppText variant="bodyL" numberOfLines={1}>
              {name}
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
      </View>
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    minHeight: ROW_H,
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
  glow: { borderRadius: 18 },
  swipeAction: {
    width: 92,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: 18,
    marginVertical: 8,
    marginLeft: 8,
  },
  confirm: {
    minHeight: ROW_H,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: 18,
    marginVertical: 4,
  },
  confirmBtn: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
