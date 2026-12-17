import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { format, parseISO } from 'date-fns';
import { AppText } from '@/components/ui/AppText';
import { useHud } from '@/components/charts/hud';
import { Fonts } from '@/theme/tokens';

const AnimatedPath = Animated.createAnimatedComponent(Path);

export type LinePoint = { date: string; value: number };

interface NeonLineChartProps {
  points: LinePoint[];
  /** Projected next point, drawn dashed. */
  forecast?: LinePoint | null;
  height?: number;
  unit?: string;
  color?: string;
  emptyLabel?: string;
}

const PAD_X = 6;
const PAD_TOP = 18;
const PAD_BOTTOM = 22;

/** Smooth path through points (Catmull-Rom → cubic Bézier). */
function smooth(pts: Array<{ x: number; y: number }>) {
  if (pts.length < 2) return '';
  let d = `M ${pts[0]!.x} ${pts[0]!.y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

/** Glowing trend line with a gradient wake, min/max ticks and a live endpoint. */
export function NeonLineChart({
  points,
  forecast,
  height = 150,
  unit = 'kg',
  color: colorProp,
  emptyLabel = 'Not enough data yet',
}: NeonLineChartProps) {
  const hud = useHud();
  const color = colorProp ?? hud.violet;
  const [width, setWidth] = useState(0);
  const reduceMotion = useReducedMotion();
  const draw = useSharedValue(0);
  const pulse = useSharedValue(0);

  const key = points.map((p) => `${p.date}:${p.value}`).join('|');
  useEffect(() => {
    draw.value = 0;
    draw.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [key, draw]);
  useEffect(() => {
    if (reduceMotion) return;
    pulse.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }), -1, false);
  }, [pulse, reduceMotion]);

  const geo = useMemo(() => {
    if (width <= 0 || points.length < 2) return null;
    const all = forecast ? [...points, forecast] : points;
    const vals = all.map((p) => p.value);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(0.6, max - min);
    const lo = min - span * 0.15;
    const hi = max + span * 0.15;
    const plotW = width - PAD_X * 2 - (forecast ? 28 : 0);
    const plotH = height - PAD_TOP - PAD_BOTTOM;
    const xOf = (i: number) => PAD_X + (i / (points.length - 1)) * plotW;
    const yOf = (v: number) => PAD_TOP + plotH - ((v - lo) / (hi - lo)) * plotH;
    const pts = points.map((p, i) => ({ x: xOf(i), y: yOf(p.value) }));
    const line = smooth(pts);
    const last = pts[pts.length - 1]!;
    const area = `${line} L ${last.x} ${PAD_TOP + plotH} L ${pts[0]!.x} ${PAD_TOP + plotH} Z`;
    // rough length for the draw-on effect
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
    const fc = forecast ? { x: width - PAD_X - 6, y: yOf(forecast.value) } : null;
    // Min/max ticks label real weigh-ins only (the forecast can be lower/higher).
    let minI = 0;
    let maxI = 0;
    points.forEach((p, i) => {
      if (p.value < points[minI]!.value) minI = i;
      if (p.value > points[maxI]!.value) maxI = i;
    });
    return {
      pts,
      line,
      area,
      last,
      len: len * 1.15,
      fc,
      plotH,
      min: points[minI]!.value,
      max: points[maxI]!.value,
      minI,
      maxI,
    };
  }, [width, points, forecast, height]);

  const lineProps = useAnimatedProps(() => ({
    strokeDashoffset: geo ? geo.len * (1 - draw.value) : 0,
  }));
  const pulseStyle = useAnimatedStyle(() => ({
    opacity: 0.6 * (1 - pulse.value),
    transform: [{ scale: 1 + pulse.value * 1.6 }],
  }));

  return (
    <View
      style={{ height }}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
    >
      {!geo ? (
        <View style={styles.empty}>
          <AppText variant="labelM" color={hud.dim}>
            {emptyLabel}
          </AppText>
        </View>
      ) : (
        <>
          <Svg width={width} height={height}>
            <Defs>
              <LinearGradient id="wake" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={color} stopOpacity={0.32} />
                <Stop offset="1" stopColor={color} stopOpacity={0} />
              </LinearGradient>
              <LinearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={colorProp ?? hud.ice} />
                <Stop offset="1" stopColor={color} />
              </LinearGradient>
            </Defs>
            {[0, 0.5, 1].map((t) => (
              <Line
                key={t}
                x1={0}
                x2={width}
                y1={PAD_TOP + geo.plotH * t}
                y2={PAD_TOP + geo.plotH * t}
                stroke={hud.grid}
              />
            ))}
            <Path d={geo.area} fill="url(#wake)" />
            {/* layered strokes fake a glow */}
            <Path d={geo.line} stroke="url(#lineGrad)" strokeOpacity={hud.glow} strokeWidth={10} fill="none" strokeLinecap="round" />
            <Path d={geo.line} stroke="url(#lineGrad)" strokeOpacity={hud.glow * 2} strokeWidth={5} fill="none" strokeLinecap="round" />
            <AnimatedPath
              d={geo.line}
              stroke="url(#lineGrad)"
              strokeWidth={2.2}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={[geo.len, geo.len]}
              animatedProps={lineProps}
            />
            {geo.fc ? (
              <>
                <Line
                  x1={geo.last.x}
                  y1={geo.last.y}
                  x2={geo.fc.x}
                  y2={geo.fc.y}
                  stroke={color}
                  strokeOpacity={0.6}
                  strokeWidth={1.5}
                  strokeDasharray="3 4"
                />
                <Circle cx={geo.fc.x} cy={geo.fc.y} r={3.5} fill="none" stroke={color} strokeOpacity={0.7} />
              </>
            ) : null}
            {/* min / max ticks */}
            {[
              { i: geo.maxI, v: geo.max, up: true },
              { i: geo.minI, v: geo.min, up: false },
            ].map(({ i, v, up }) =>
              geo.max !== geo.min ? (
                <SvgText
                  key={up ? 'max' : 'min'}
                  x={Math.min(width - 30, Math.max(18, geo.pts[i]!.x))}
                  y={up ? geo.pts[i]!.y - 9 : geo.pts[i]!.y + 16}
                  fill={hud.dim}
                  fontSize={9}
                  fontFamily={Fonts.semibold}
                  textAnchor="middle"
                >
                  {`${v.toFixed(1)}`}
                </SvgText>
              ) : null,
            )}
            <Circle cx={geo.last.x} cy={geo.last.y} r={4.5} fill={hud.panel} stroke={color} strokeWidth={2.2} />
            <SvgText x={PAD_X} y={height - 4} fill={hud.dim} fontSize={9} fontFamily={Fonts.semibold}>
              {format(parseISO(points[0]!.date), 'd MMM').toUpperCase()}
            </SvgText>
            <SvgText
              x={width - PAD_X}
              y={height - 4}
              fill={hud.dim}
              fontSize={9}
              fontFamily={Fonts.semibold}
              textAnchor="end"
            >
              {forecast ? 'NEXT WEEK' : 'TODAY'}
            </SvgText>
          </Svg>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.pulse,
              { left: geo.last.x - 9, top: geo.last.y - 9, borderColor: color },
              pulseStyle,
            ]}
          />
          <AppText variant="labelS" color={hud.dim} style={styles.unit}>
            {unit}
          </AppText>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pulse: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
  },
  unit: { position: 'absolute', right: 0, top: 0 },
});
