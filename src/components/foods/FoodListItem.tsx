import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Minus, Plus, Star } from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { Hairline } from '@/components/ui/Hairline';
import { FoodTile } from '@/components/foods/FoodTile';
import { useTheme } from '@/contexts/ThemeContext';
import type { Food } from '@/types/models';

interface FoodListItemProps {
  food: Food;
  /** Current servings in the meal draft (0 = not added). */
  quantity?: number;
  onAdd?: () => void;
  onAdjust?: (delta: number) => void;
  onToggleFavorite?: () => void;
  /** Press and hold the name (only while it isn't in the meal). */
  onLongPress?: () => void;
  rightLabel?: string;
  /** Optional muted line under the name (overrides default brand/kcal/serving). */
  detail?: string;
  /** @deprecated Prefer onAdd + quantity */
  onPress?: () => void;
}

export function FoodListItem({
  food,
  quantity = 0,
  onAdd,
  onAdjust,
  onToggleFavorite,
  onLongPress,
  rightLabel,
  detail,
  onPress,
}: FoodListItemProps) {
  const { colors } = useTheme();
  const pop = useSharedValue(1);

  // Feedback stays on the row: the tile gives a quick springy pop.
  const tileStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));

  const pulseGlow = () => {
    pop.value = withSequence(
      withTiming(1.14, { duration: 90 }),
      withSpring(1, { damping: 9, stiffness: 260 }),
    );
  };

  const startAdd = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    pulseGlow();
    if (quantity > 0) {
      onAdjust?.(1);
      return;
    }
    if (onAdd) onAdd();
    else onPress?.();
  };

  const inMeal = quantity > 0;
  const kcalLine =
    detail ??
    `${food.brand ? `${food.brand} · ` : ''}${Math.round(food.calories)} kcal · ${food.serving_size_g} g`;

  return (
    <>
      <View>
        <View style={styles.row}>
          <Animated.View style={tileStyle}>
            <FoodTile food={food} />
          </Animated.View>
          <Pressable
            style={styles.main}
            onPress={inMeal ? undefined : startAdd}
            onLongPress={onLongPress}
            disabled={inMeal}
            accessibilityRole="button"
            accessibilityLabel={inMeal ? food.name : `Add ${food.name}`}
          >
            <AppText variant="bodyL" numberOfLines={1}>
              {food.name}
            </AppText>
            <AppText variant="labelS" faint numberOfLines={1}>
              {kcalLine}
            </AppText>
          </Pressable>
          {onToggleFavorite ? (
            <Pressable
              onPress={onToggleFavorite}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={food.is_favorite ? 'Remove from favorites' : 'Add to favorites'}
            >
              <Star
                size={19}
                strokeWidth={1.9}
                color={food.is_favorite ? colors.carbs : colors.textTertiary}
                fill={food.is_favorite ? colors.carbs : 'transparent'}
              />
            </Pressable>
          ) : null}
          {inMeal && onAdjust ? (
            <View style={[styles.stepper, { backgroundColor: colors.lime }]}>
              <Pressable
                onPress={() => {
                  onAdjust(-1);
                  pulseGlow();
                }}
                style={styles.stepBtn}
                hitSlop={6}
                accessibilityLabel={`Less ${food.name}`}
              >
                <Minus size={16} color={colors.onLime} strokeWidth={2.4} />
              </Pressable>
              <AppText variant="labelM" color={colors.onLime} tabular style={styles.stepValue}>
                {quantity % 1 === 0 ? quantity : quantity.toFixed(1)}×
              </AppText>
              <Pressable
                onPress={() => {
                  onAdjust(1);
                  pulseGlow();
                }}
                style={styles.stepBtn}
                hitSlop={6}
                accessibilityLabel={`More ${food.name}`}
              >
                <Plus size={16} color={colors.onLime} strokeWidth={2.4} />
              </Pressable>
            </View>
          ) : onAdd || onPress ? (
            <Pressable
              onPress={startAdd}
              style={[
                rightLabel ? styles.addPill : styles.addRound,
                { backgroundColor: colors.surface },
              ]}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Add ${food.name}`}
            >
              {rightLabel ? (
                <AppText variant="labelM">{rightLabel}</AppText>
              ) : (
                <Plus size={18} color={colors.text} strokeWidth={2.2} />
              )}
            </Pressable>
          ) : null}
        </View>
        <Hairline />
      </View>

    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
  },
  main: { flex: 1, gap: 2 },
  addRound: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPill: {
    paddingHorizontal: 14,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    height: 36,
    paddingHorizontal: 2,
  },
  stepBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: { minWidth: 28, textAlign: 'center' },
});
