import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, Line, LinearGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { AppText } from '@/components/ui/AppText';
import { useHud, type HudPalette } from '@/components/charts/hud';
import { Fonts } from '@/theme/tokens';

const AnimatedRect = Animated.createAnimatedComponent(Rect);

export type NeonBar = {
  key: string;
  label: string;
  title: string;
  value: number;
  isCurrent?: boolean;
};

interface NeonBarChartProps {
  bars: NeonBar[];
  goal?: number;
  height?: number;
  unit?: string;
}

const AXIS_H = 22;
const TOP_PAD = 34; // room for the scrub readout

/** Neon bar chart: gradient bars with glowing caps, goal line, scrub-to-read. */
export function NeonBarChart({ bars, goal, height = 190, unit = 'kcal' }: NeonBarChartProps) {
  const hud = useHud();
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const rise = useSharedValue(0);

  const dataKey = bars.map((b) => `${b.key}:${Math.round(b.value)}`).join('|');
  useEffect(() => {
    rise.value = 0;
    rise.value = withTiming(1, { duration: 750, easing: Easing.out(Easing.cubic) });
    setSelected(null);
  }, [dataKey, rise]);

  const plotH = height - AXIS_H - TOP_PAD;
  const maxVal = useMemo(() => {
    const m = Math.max(0, ...bars.map((b) => b.value));
    return Math.max(goal ? goal * 1.2 : 0, m * 1.08, 1);
  }, [bars, goal]);

  const n = Math.max(1, bars.length);
  const slot = width / n;
  const barW = Math.max(3, Math.min(26, slot * (n > 20 ? 0.62 : 0.5)));
  const yOf = (v: number) => TOP_PAD + plotH - (v / maxVal) * plotH;

  const pick = (x: number) => {
    if (width <= 0) return;
    const i = Math.max(0, Math.min(n - 1, Math.floor(x / slot)));
    setSelected((prev) => {
      if (prev !== i) void Haptics.selectionAsync();
      return i;
    });
  };

  const pan = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-6, 6])
    .failOffsetY([-14, 14])
    .onBegin((e) => pick(e.x))
    .onUpdate((e) => pick(e.x));
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((e) => pick(e.x));
  const gesture = Gesture.Race(pan, tap);

  const sel = selected != null ? bars[selected] : null;
  const selX = selected != null ? selected * slot + slot / 2 : 0;
  const goalY = goal ? yOf(goal) : null;

  return (
    <View>
      <GestureDetector gesture={gesture}>
        <View
          style={{ height }}
          onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
          accessible
          accessibilityLabel={`Bar chart, ${bars.length} bars. Drag to read values.`}
        >
          {width > 0 ? (
            <Svg width={width} height={height}>
              <Defs>
                {(['lime', 'ember', 'ice'] as const).map((k) => (
                  <LinearGradient key={k} id={`bar-${k}`} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={hud[`${k}Hot`]} stopOpacity={1} />
                    <Stop offset="0.45" stopColor={hud[k]} stopOpacity={0.85} />
                    <Stop offset="1" stopColor={hud[k]} stopOpacity={0.06} />
                  </LinearGradient>
                ))}
              </Defs>

              {/* grid */}
              {[0.25, 0.5, 0.75, 1].map((t) => (
                <Line
                  key={t}
                  x1={0}
                  x2={width}
                  y1={TOP_PAD + plotH * (1 - t)}
                  y2={TOP_PAD + plotH * (1 - t)}
                  stroke={hud.grid}
                  strokeWidth={1}
                />
              ))}
              <Line
                x1={0}
                x2={width}
                y1={TOP_PAD + plotH}
                y2={TOP_PAD + plotH}
                stroke={hud.baseline}
                strokeWidth={1}
              />

              {bars.map((b, i) => {
                const tone = b.value > 0 && goal && b.value > goal * 1.1 ? 'ember' : b.isCurrent ? 'ice' : 'lime';
                return (
                  <BarGlyph
                    key={b.key}
                    x={i * slot + (slot - barW) / 2}
                    w={barW}
                    targetH={(b.value / maxVal) * plotH}
                    baseY={TOP_PAD + plotH}
                    rise={rise}
                    delay={(i / n) * 0.35}
                    tone={tone}
                    dim={selected != null && selected !== i}
                    empty={b.value <= 0}
                    hud={hud}
                  />
                );
              })}

              {goalY != null ? (
                <>
                  <Line
                    x1={0}
                    x2={width}
                    y1={goalY}
                    y2={goalY}
                    stroke={hud.lime}
                    strokeOpacity={0.75}
                    strokeWidth={1.2}
                    strokeDasharray="2 5"
                  />
                  <SvgText
                    x={width}
                    y={goalY - 6}
                    fill={hud.lime}
                    fontSize={9}
                    fontFamily={Fonts.bold}
                    letterSpacing={1}
                    textAnchor="end"
                  >
                    {`GOAL ${Math.round(goal!).toLocaleString()}`}
                  </SvgText>
                </>
              ) : null}

              {sel ? (
                <Line
                  x1={selX}
                  x2={selX}
                  y1={TOP_PAD - 4}
                  y2={TOP_PAD + plotH}
                  stroke={hud.dim}
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
              ) : null}

              {bars.map((b, i) =>
                b.label ? (
                  <SvgText
                    key={`l-${b.key}`}
                    x={i * slot + slot / 2}
                    y={height - 6}
                    fill={b.isCurrent || selected === i ? hud.text : hud.dim}
                    fontSize={10}
                    fontFamily={Fonts.semibold}
                    textAnchor="middle"
                  >
                    {b.label}
                  </SvgText>
                ) : null,
              )}
            </Svg>
          ) : null}

          {sel ? (
            <View
              pointerEvents="none"
              style={[
                styles.readout,
                { backgroundColor: hud.chip, borderColor: hud.chipEdge },
                { left: Math.max(0, Math.min(width - 132, selX - 66)) },
              ]}
            >
              <AppText variant="labelM" color={hud.text} tabular>
                {sel.value > 0 ? `${Math.round(sel.value).toLocaleString()} ${unit}` : 'Not logged'}
              </AppText>
              <AppText variant="labelS" color={hud.dim} numberOfLines={1}>
                {sel.title}
              </AppText>
            </View>
          ) : null}
        </View>
      </GestureDetector>
    </View>
  );
}

function BarGlyph({
  x,
  w,
  targetH,
  baseY,
  rise,
  delay,
  tone,
  dim,
  empty,
  hud,
}: {
  x: number;
  w: number;
  targetH: number;
  baseY: number;
  rise: SharedValue<number>;
  delay: number;
  tone: 'lime' | 'ember' | 'ice';
  dim: boolean;
  empty: boolean;
  hud: HudPalette;
}) {
  const r = Math.min(6, w / 2);
  const hOf = (p: number) => {
    'worklet';
    const t = Math.max(0, Math.min(1, (p - delay) / (1 - 0.35)));
    // ease-out per bar for a soft, staggered rise
    const e = 1 - (1 - t) * (1 - t);
    return targetH * e;
  };
  const bodyProps = useAnimatedProps(() => {
    const h = hOf(rise.value);
    return { y: baseY - h, height: h };
  });
  const glowProps = useAnimatedProps(() => {
    const h = hOf(rise.value);
    return { y: baseY - h - 3, height: h + 3 };
  });
  const capProps = useAnimatedProps(() => {
    const h = hOf(rise.value);
    return { y: baseY - h, opacity: h > 2 ? 1 : 0 };
  });

  if (empty) {
    return <Rect x={x + w / 2 - 1.5} y={baseY - 3} width={3} height={3} rx={1.5} fill={hud.dim} opacity={0.6} />;
  }

  const color = hud[tone];
  return (
    <>
      <AnimatedRect
        x={x - 3}
        width={w + 6}
        rx={r + 3}
        fill={color}
        opacity={dim ? hud.glow / 3 : hud.glow}
        animatedProps={glowProps}
      />
      <AnimatedRect
        x={x}
        width={w}
        rx={r}
        fill={`url(#bar-${tone})`}
        opacity={dim ? 0.35 : 1}
        animatedProps={bodyProps}
      />
      <AnimatedRect
        x={x}
        width={w}
        height={2}
        rx={1}
        fill={hud[`${tone}Hot`]}
        animatedProps={capProps}
      />
    </>
  );
}

const styles = StyleSheet.create({
  readout: {
    position: 'absolute',
    top: 0,
    width: 132,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
  },
});
