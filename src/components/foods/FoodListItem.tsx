import React, { useRef, useState, type RefObject } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  View,
  type HostInstance,
} from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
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
  /** Destination for the fly-to-cart animation. */
  cartRef?: RefObject<HostInstance | null>;
  rightLabel?: string;
  /** Optional muted line under the name (overrides default brand/kcal/serving). */
  detail?: string;
  /** @deprecated Prefer onAdd + quantity */
  onPress?: () => void;
}

const FLY_MS = 280;

export function FoodListItem({
  food,
  quantity = 0,
  onAdd,
  onAdjust,
  onToggleFavorite,
  cartRef,
  rightLabel,
  detail,
  onPress,
}: FoodListItemProps) {
  const { colors } = useTheme();
  const rowRef = useRef<HostInstance>(null);
  const [flying, setFlying] = useState(false);
  const [flyLabel, setFlyLabel] = useState(food.name);
  const glow = useSharedValue(0);
  const flyX = useSharedValue(0);
  const flyY = useSharedValue(0);
  const flyScale = useSharedValue(1);
  const flyOpacity = useSharedValue(1);

  const glowStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + glow.value * 0.02 }],
  }));

  const flyStyle = useAnimatedStyle(() => ({
    position: 'absolute',
    left: flyX.value,
    top: flyY.value,
    opacity: flyOpacity.value,
    transform: [{ scale: flyScale.value }],
  }));

  const pulseGlow = () => {
    glow.value = withSequence(
      withTiming(1, { duration: 110, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: 200, easing: Easing.inOut(Easing.quad) }),
    );
  };

  const finishAdd = () => {
    setFlying(false);
    onAdd?.();
    if (!onAdd) onPress?.();
  };

  const startAdd = () => {
    if (quantity > 0) {
      onAdjust?.(1);
      pulseGlow();
      return;
    }

    pulseGlow();

    const source = rowRef.current;
    const cart = cartRef?.current;
    if (!source || !cart) {
      finishAdd();
      return;
    }

    source.measureInWindow((sx, sy) => {
      cart.measureInWindow((tx, ty, tw, th) => {
        setFlyLabel(food.name);
        setFlying(true);
        flyX.value = sx;
        flyY.value = sy;
        flyScale.value = 1;
        flyOpacity.value = 1;

        const endX = tx + Math.max(tw / 2 - 70, 8);
        const endY = ty + Math.max(th / 2 - 18, 4);

        flyX.value = withTiming(endX, {
          duration: FLY_MS,
          easing: Easing.inOut(Easing.cubic),
        });
        flyY.value = withTiming(endY, {
          duration: FLY_MS,
          easing: Easing.inOut(Easing.cubic),
        });
        flyScale.value = withTiming(0.55, {
          duration: FLY_MS,
          easing: Easing.in(Easing.cubic),
        });
        flyOpacity.value = withTiming(
          0,
          { duration: FLY_MS, easing: Easing.in(Easing.quad) },
          (finished) => {
            if (finished) runOnJS(finishAdd)();
          },
        );
      });
    });
  };

  const inMeal = quantity > 0;
  const kcalLine =
    detail ??
    `${food.brand ? `${food.brand} · ` : ''}${Math.round(food.calories)} kcal · ${food.serving_size_g} g`;

  return (
    <>
      <View ref={rowRef} collapsable={false}>
        <Animated.View style={[styles.row, glowStyle]}>
          <FoodTile food={food} />
          <Pressable
            style={styles.main}
            onPress={inMeal ? undefined : startAdd}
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
        </Animated.View>
        <Hairline />
      </View>

      <Modal visible={flying} transparent animationType="none">
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Animated.View style={[styles.flyCard, flyStyle, { backgroundColor: colors.ink }]}>
            <FoodTile food={food} size={22} />
            <AppText variant="labelM" color={colors.onInk} numberOfLines={1} style={{ flex: 1 }}>
              {flyLabel}
            </AppText>
          </Animated.View>
        </View>
      </Modal>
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
  flyCard: {
    width: 150,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 999,
  },
});
