import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/contexts/ThemeContext';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const SIZE = 148;
const STROKE = 14;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;
const GAP = 5; // px gap between meal segments

interface CalorieHeroProps {
  eaten: number;
  goal: number;
  /** Calories per logged meal, in time order — each gets its own ring segment. */
  segments: number[];
}

/** Big number + ring split per meal. Segments draw in, and new meals grow their own. */
export function CalorieHero({ eaten, goal, segments }: CalorieHeroProps) {
  const { colors } = useTheme();
  const reveal = useSharedValue(0);
  const fraction = goal > 0 ? Math.min(1, eaten / goal) : 0;
  const over = Math.round(eaten - goal);
  const pct = goal > 0 ? Math.round((eaten / goal) * 100) : 0;

  useEffect(() => {
    reveal.value = withTiming(fraction, {
      duration: 700,
      easing: Easing.out(Easing.cubic),
    });
  }, [fraction, reveal]);

  // Scale segments so the full set never exceeds one revolution.
  const total = segments.reduce((s, v) => s + v, 0);
  const scale = total > 0 ? fraction / total : 0;
  let cursor = 0;
  const arcs = segments
    .filter((v) => v > 0)
    .map((v) => {
      const start = cursor;
      const len = v * scale;
      cursor += len;
      return { start, len };
    });

  return (
    <View style={styles.row}>
      <View style={styles.numbers}>
        <AppText variant="overline" muted>
          Eaten today
        </AppText>
        <AppText
          variant="displayXL"
          tabular
          numberOfLines={1}
          adjustsFontSizeToFit
          accessibilityLabel={`${Math.round(eaten)} of ${goal} calories eaten`}
        >
          {Math.round(eaten).toLocaleString()}
        </AppText>
        <AppText variant="body" muted>
          of {goal.toLocaleString()} kcal
        </AppText>
        <View
          style={[
            styles.pill,
            { backgroundColor: over > 0 ? `${colors.warning}26` : colors.lime },
          ]}
        >
          <AppText variant="labelM" color={over > 0 ? colors.warning : colors.onLime}>
            {over > 0
              ? `${over.toLocaleString()} kcal over`
              : `${Math.abs(over).toLocaleString()} kcal left`}
          </AppText>
        </View>
      </View>

      <View style={styles.ring}>
        <Svg width={SIZE} height={SIZE}>
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            stroke={colors.surfaceMuted}
            strokeWidth={STROKE}
            fill="none"
          />
          {arcs.map((arc, i) => (
            <Segment
              key={i}
              start={arc.start}
              len={arc.len}
              gap={arcs.length > 1 ? GAP : 0}
              reveal={reveal}
              color={over > 0 && i === arcs.length - 1 ? colors.warning : colors.calories}
            />
          ))}
        </Svg>
        <View style={styles.center} pointerEvents="none">
          <AppText variant="titleL" tabular>
            {pct}%
          </AppText>
          <AppText variant="labelS" faint>
            of goal
          </AppText>
        </View>
      </View>
    </View>
  );
}

function Segment({
  start,
  len,
  gap,
  reveal,
  color,
}: {
  start: number;
  len: number;
  gap: number;
  reveal: SharedValue<number>;
  color: string;
}) {
  const segPx = Math.max(0, len * C - gap);
  const startPx = start * C;

  const animatedProps = useAnimatedProps(() => {
    const visible = Math.min(segPx, Math.max(0, reveal.value * C - startPx));
    return { strokeDashoffset: segPx - visible };
  });

  return (
    <AnimatedCircle
      cx={SIZE / 2}
      cy={SIZE / 2}
      r={R}
      stroke={color}
      strokeWidth={STROKE}
      strokeDasharray={[segPx, C]}
      animatedProps={animatedProps}
      rotation={-90 + start * 360}
      origin={`${SIZE / 2}, ${SIZE / 2}`}
      fill="none"
    />
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  numbers: { flex: 1, gap: 2, alignItems: 'flex-start' },
  pill: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  ring: { width: SIZE, height: SIZE },
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
