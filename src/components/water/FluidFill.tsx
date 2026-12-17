import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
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
import { useTheme } from '@/contexts/ThemeContext';

interface FluidFillProps {
  /** Container size — the fill is absolutely positioned inside it. */
  width: number;
  height: number;
  /** 0–1 */
  ratio: number;
  /** Change this value to make the surface slosh (e.g. on every add). */
  sloshKey?: number;
  /** Minimum visible water height in px. */
  minLevel?: number;
  /** Draw a vertical gradient and a few bubbles (for the big vessel). */
  rich?: boolean;
}

const WAVE_H = 18;
const PERIOD = 140; // the wave path repeats every PERIOD px

/** A seamless wave strip `width + 2·PERIOD` wide, translated one period per loop. */
function wavePath(width: number, amp: number, phase = 0) {
  const total = width + PERIOD * 2;
  let d = `M 0 ${WAVE_H / 2}`;
  for (let x = 0; x <= total; x += 6) {
    const y = WAVE_H / 2 + Math.sin(((x + phase) / PERIOD) * Math.PI * 2) * amp;
    d += ` L ${x} ${y.toFixed(2)}`;
  }
  return `${d} L ${total} ${WAVE_H + 2} L 0 ${WAVE_H + 2} Z`;
}

/**
 * Living water: a drifting two-layer surface whose level springs to `ratio`
 * with a slight overshoot, sloshes on demand, and buzzes once at 100%.
 */
export function FluidFill({
  width,
  height,
  ratio,
  sloshKey = 0,
  minLevel = 10,
  rich = false,
}: FluidFillProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const level = useSharedValue(minLevel);
  const drift = useSharedValue(0);
  const slosh = useSharedValue(0);
  const reachedGoal = useRef(ratio >= 1);
  const clamped = Math.max(0, Math.min(1, ratio));

  useEffect(() => {
    const target = minLevel + clamped * (height - minLevel - WAVE_H / 2);
    level.value = reduceMotion
      ? withTiming(target, { duration: 200 })
      : withSpring(target, { damping: 11, stiffness: 80 });

    if (clamped >= 1 && !reachedGoal.current) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    reachedGoal.current = clamped >= 1;
  }, [clamped, height, minLevel, level, reduceMotion]);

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

  useEffect(() => {
    if (!sloshKey || reduceMotion) return;
    slosh.value = withSequence(
      withTiming(1, { duration: 120 }),
      withSpring(0, { damping: 6, stiffness: 120 }),
    );
  }, [sloshKey, slosh, reduceMotion]);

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
    () => ({ front: wavePath(width, 4.5), back: wavePath(width, 6, PERIOD / 3) }),
    [width],
  );

  if (width <= 0) return null;
  const stripW = width + PERIOD * 2;

  return (
    <Animated.View style={[styles.water, waterStyle]} pointerEvents="none">
      <Animated.View style={[styles.wave, backStyle]}>
        <Svg width={stripW} height={WAVE_H + 2}>
          <Path d={paths.back} fill={colors.water} opacity={0.35} />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.wave, frontStyle]}>
        <Svg width={stripW} height={WAVE_H + 2}>
          <Path d={paths.front} fill={colors.water} />
        </Svg>
      </Animated.View>
      <View style={[styles.body, { backgroundColor: colors.water }]}>
        {rich ? (
          <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="depth" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.12} />
                <Stop offset="1" stopColor="#0A3A8C" stopOpacity={0.28} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#depth)" />
            <Circle cx="26%" cy="55%" r="5" fill="#FFFFFF" opacity={0.3} />
            <Circle cx="68%" cy="72%" r="3.5" fill="#FFFFFF" opacity={0.28} />
            <Circle cx="48%" cy="38%" r="2.5" fill="#FFFFFF" opacity={0.32} />
            <Circle cx="38%" cy="86%" r="2" fill="#FFFFFF" opacity={0.26} />
          </Svg>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  water: { position: 'absolute', left: 0, right: 0, bottom: 0 },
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
    overflow: 'hidden',
  },
});
