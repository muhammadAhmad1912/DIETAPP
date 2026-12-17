import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Plus } from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { PressableScale } from '@/components/ui/PressableScale';
import { useTheme } from '@/contexts/ThemeContext';

interface WaterVesselProps {
  currentMl: number;
  goalMl: number;
  onAdd: (amountMl: number) => void;
  amounts?: number[];
}

const HEIGHT = 156;
const WAVE_H = 18;
const PERIOD = 140; // px per wave cycle; the wave path repeats every PERIOD
const MIN_LEVEL = 10; // a sliver of water is always visible

/** One seamless wave strip, `width + PERIOD` wide, translated by one period in a loop. */
function wavePath(width: number, amp: number, phase = 0) {
  const total = width + PERIOD * 2;
  let d = `M 0 ${WAVE_H / 2}`;
  for (let x = 0; x <= total; x += 6) {
    const y = WAVE_H / 2 + Math.sin(((x + phase) / PERIOD) * Math.PI * 2) * amp;
    d += ` L ${x} ${y.toFixed(2)}`;
  }
  d += ` L ${total} ${WAVE_H + 2} L 0 ${WAVE_H + 2} Z`;
  return d;
}

function formatLitres(ml: number) {
  const decimals = ml % 1000 === 0 ? 0 : ml % 100 === 0 ? 1 : 2;
  return `${(ml / 1000).toFixed(decimals)} L`;
}

/** Hydration vessel — a living water line that springs up when you drink. */
export function WaterVessel({
  currentMl,
  goalMl,
  onAdd,
  amounts = [250, 500],
}: WaterVesselProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const ratio = goalMl > 0 ? Math.min(1, currentMl / goalMl) : 0;
  const pct = goalMl > 0 ? Math.round((currentMl / goalMl) * 100) : 0;
  const reachedGoal = useRef(ratio >= 1);

  const level = useSharedValue(MIN_LEVEL);
  const drift = useSharedValue(0);
  const slosh = useSharedValue(0);

  // Level follows intake with a slightly underdamped spring (the "slosh").
  useEffect(() => {
    const target = MIN_LEVEL + ratio * (HEIGHT - MIN_LEVEL - WAVE_H / 2);
    level.value = reduceMotion
      ? withTiming(target, { duration: 200 })
      : withSpring(target, { damping: 11, stiffness: 80, mass: 1 });

    if (ratio >= 1 && !reachedGoal.current) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    reachedGoal.current = ratio >= 1;
  }, [ratio, level, reduceMotion]);

  // Continuous, slow surface drift.
  useEffect(() => {
    if (reduceMotion) return;
    drift.value = 0;
    drift.value = withRepeat(
      withTiming(1, { duration: 5200, easing: Easing.linear }),
      -1,
      false,
    );
    return () => cancelAnimation(drift);
  }, [drift, reduceMotion]);

  const add = (ml: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!reduceMotion) {
      slosh.value = withSequence(
        withTiming(1, { duration: 120 }),
        withSpring(0, { damping: 6, stiffness: 120 }),
      );
    }
    onAdd(ml);
  };

  const waterStyle = useAnimatedStyle(() => ({ height: level.value }));
  const frontStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: -drift.value * PERIOD },
      { scaleY: 1 + slosh.value * 0.6 },
    ],
  }));
  const backStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: -PERIOD + drift.value * PERIOD },
      { scaleY: 1 + slosh.value * 0.9 },
    ],
  }));

  const paths = useMemo(
    () =>
      width > 0
        ? { front: wavePath(width, 4.5), back: wavePath(width, 6, PERIOD / 3) }
        : null,
    [width],
  );

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const remaining = Math.max(0, goalMl - currentMl);

  return (
    <View
      onLayout={onLayout}
      style={[styles.vessel, { backgroundColor: colors.waterSoft }]}
      accessible
      accessibilityLabel={`Water: ${currentMl} of ${goalMl} millilitres, ${pct} percent`}
    >
      {paths ? (
        <Animated.View style={[styles.water, waterStyle]} pointerEvents="none">
          <Animated.View style={[styles.wave, backStyle]}>
            <Svg width={width + PERIOD * 2} height={WAVE_H + 2}>
              <Path d={paths.back} fill={colors.water} opacity={0.35} />
            </Svg>
          </Animated.View>
          <Animated.View style={[styles.wave, frontStyle]}>
            <Svg width={width + PERIOD * 2} height={WAVE_H + 2}>
              <Path d={paths.front} fill={colors.water} />
            </Svg>
          </Animated.View>
          <View style={[styles.body, { backgroundColor: colors.water }]} />
        </Animated.View>
      ) : null}

      <View style={styles.content} pointerEvents="box-none">
        <View style={styles.readout} pointerEvents="none">
          <AppText variant="displayL" tabular>
            {formatLitres(currentMl)}
          </AppText>
          <AppText variant="labelM" muted>
            {remaining > 0
              ? `${formatLitres(remaining)} to go · ${pct}%`
              : `Goal reached · ${pct}%`}
          </AppText>
        </View>
        <View style={styles.chips}>
          {amounts.map((ml) => (
            <PressableScale
              key={ml}
              haptic={false}
              accessibilityRole="button"
              accessibilityLabel={`Add ${ml} millilitres of water`}
              onPress={() => add(ml)}
              style={[styles.chip, { backgroundColor: colors.surface }]}
            >
              <Plus size={15} color={colors.water} strokeWidth={2.4} />
              <AppText variant="labelM" tabular>
                {ml} ml
              </AppText>
            </PressableScale>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  vessel: {
    height: HEIGHT,
    borderRadius: 28,
    overflow: 'hidden',
  },
  water: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  wave: {
    position: 'absolute',
    left: 0,
    top: -WAVE_H / 2,
    transformOrigin: 'bottom',
  },
  body: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: WAVE_H / 2,
    bottom: 0,
  },
  content: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 20,
  },
  readout: { gap: 0 },
  chips: { gap: 8, alignItems: 'flex-end' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
});
