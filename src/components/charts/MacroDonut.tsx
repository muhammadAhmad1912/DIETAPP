import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/contexts/ThemeContext';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type Slice = { value: number; color: string };

interface MacroDonutProps {
  slices: Slice[];
  size?: number;
  stroke?: number;
  centerLabel: string;
  centerSub?: string;
}

const GAP = 0.02; // fraction of the ring left between slices

/** Pie-style donut of macro share (by kcal), drawn in clockwise from the top. */
export function MacroDonut({ slices, size = 128, stroke = 16, centerLabel, centerSub }: MacroDonutProps) {
  const { colors } = useTheme();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const total = slices.reduce((s, x) => s + x.value, 0);
  const reveal = useSharedValue(0);

  const key = slices.map((s) => Math.round(s.value)).join('|');
  useEffect(() => {
    reveal.value = 0;
    reveal.value = withTiming(1, { duration: 800, easing: Easing.out(Easing.cubic) });
  }, [key, reveal]);

  let start = 0;
  const arcs = total
    ? slices.map((s) => {
        const frac = s.value / total;
        const arc = { from: start, frac, color: s.color };
        start += frac;
        return arc;
      })
    : [];

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.surfaceMuted}
          strokeWidth={stroke}
          fill="none"
        />
        {arcs.map((a, i) => (
          <Arc
            key={i}
            size={size}
            r={r}
            c={c}
            stroke={stroke}
            from={a.from}
            frac={Math.max(0, a.frac - (arcs.length > 1 ? GAP : 0))}
            color={a.color}
            reveal={reveal}
          />
        ))}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
        <AppText variant="number" tabular>
          {centerLabel}
        </AppText>
        {centerSub ? (
          <AppText variant="labelS" faint>
            {centerSub}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

function Arc({
  size,
  r,
  c,
  stroke,
  from,
  frac,
  color,
  reveal,
}: {
  size: number;
  r: number;
  c: number;
  stroke: number;
  from: number;
  frac: number;
  color: string;
  reveal: ReturnType<typeof useSharedValue<number>>;
}) {
  const props = useAnimatedProps(() => {
    const len = c * frac * reveal.value;
    return { strokeDasharray: [len, c] };
  });
  return (
    <AnimatedCircle
      cx={size / 2}
      cy={size / 2}
      r={r}
      stroke={color}
      strokeWidth={stroke}
      strokeLinecap="butt"
      fill="none"
      rotation={-90 + from * 360}
      origin={`${size / 2}, ${size / 2}`}
      animatedProps={props}
    />
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
