import React, { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/contexts/ThemeContext';
import { Radius, Spacing } from '@/theme/tokens';

interface LoadingBlockProps {
  label?: string;
  style?: StyleProp<ViewStyle>;
}

/** Soft indeterminate bar for screen / section loading. */
export function LoadingBlock({ label = 'Loading…', style }: LoadingBlockProps) {
  const { colors } = useTheme();
  const progress = useSharedValue(0);
  const width = useSharedValue(240);

  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
      -1,
      false,
    );
  }, [progress]);

  const barStyle = useAnimatedStyle(() => {
    const w = width.value;
    const barW = w * 0.4;
    const travel = w + barW;
    return {
      width: barW,
      transform: [{ translateX: progress.value * travel - barW }],
    };
  });

  return (
    <View
      style={[styles.wrap, style]}
      onLayout={(e) => {
        width.value = e.nativeEvent.layout.width;
      }}
    >
      <AppText muted variant="caption" style={{ marginBottom: Spacing.sm }}>
        {label}
      </AppText>
      <View style={[styles.track, { backgroundColor: colors.surfaceMuted }]}>
        <Animated.View
          style={[styles.bar, { backgroundColor: colors.primary }, barStyle]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.md,
  },
  track: {
    width: '100%',
    maxWidth: 220,
    height: 6,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  bar: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: Radius.full,
    opacity: 0.55,
  },
});
