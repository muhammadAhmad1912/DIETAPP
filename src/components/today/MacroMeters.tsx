import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/contexts/ThemeContext';
import { Motion } from '@/theme/tokens';

type Macro = { label: string; current: number; goal: number; color: string };

/** Three slim meters — label, "eaten / goal g", and a bar in the nutrient's colour. */
export function MacroMeters({ macros }: { macros: Macro[] }) {
  return (
    <View style={styles.row}>
      {macros.map((m) => (
        <Meter key={m.label} {...m} />
      ))}
    </View>
  );
}

function Meter({ label, current, goal, color }: Macro) {
  const { colors } = useTheme();
  const ratio = goal > 0 ? Math.min(1, current / goal) : 0;
  const width = useSharedValue(0);

  useEffect(() => {
    width.value = withSpring(ratio, Motion.fill);
  }, [ratio, width]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${width.value * 100}%`,
  }));

  return (
    <View
      style={styles.meter}
      accessible
      accessibilityLabel={`${label}: ${Math.round(current)} of ${goal} grams`}
    >
      <AppText variant="labelS" muted>
        {label}
      </AppText>
      <AppText variant="bodyStrong" tabular>
        {Math.round(current)}
        <AppText variant="labelS" faint>
          {' '}/ {goal} g
        </AppText>
      </AppText>
      <View style={[styles.track, { backgroundColor: colors.surfaceMuted }]}>
        <Animated.View style={[styles.fill, { backgroundColor: color }, fillStyle]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 16 },
  meter: { flex: 1, gap: 4 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 4 },
  fill: { height: '100%', borderRadius: 3 },
});
