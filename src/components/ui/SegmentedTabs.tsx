import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/contexts/ThemeContext';

/** Equal-width tabs with a pill that slides to the selected one. */
export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const x = useSharedValue(index);
  const step = w / options.length;

  useEffect(() => {
    x.value = withTiming(index, { duration: 240, easing: Easing.out(Easing.cubic) });
  }, [index, x]);

  const pill = useAnimatedStyle(() => ({
    width: Math.max(0, step - 4),
    transform: [{ translateX: x.value * step }],
  }));

  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: colors.surface }]}
      accessibilityRole="tablist"
    >
      {w > 0 ? <Animated.View style={[styles.pill, { backgroundColor: colors.ink }, pill]} /> : null}
      {options.map((o) => (
        <Pressable
          key={o.value}
          onPress={() => onChange(o.value)}
          style={styles.tab}
          accessibilityRole="tab"
          accessibilityState={{ selected: o.value === value }}
        >
          <AppText
            variant="labelM"
            numberOfLines={1}
            color={o.value === value ? colors.onInk : colors.textSecondary}
          >
            {o.label}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', height: 42, borderRadius: 21 },
  pill: { position: 'absolute', top: 2, left: 2, bottom: 2, borderRadius: 19 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
});
