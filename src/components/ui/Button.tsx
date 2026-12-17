import React, { useEffect } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  type LayoutChangeEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/contexts/ThemeContext';
import { Fonts, Motion, Radius, Spacing } from '@/theme/tokens';

/**
 * primary = ink · accent = lime (one hero action per screen) ·
 * secondary = sunken · ghost = outline · danger = red.
 */
type Variant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';
type Size = 'md' | 'lg';

interface ButtonProps extends PressableProps {
  title: string;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Button({
  title,
  variant = 'primary',
  size = 'lg',
  loading,
  disabled,
  style,
  onPressIn,
  onPressOut,
  onPress,
  ...rest
}: ButtonProps) {
  const { colors } = useTheme();
  const scale = useSharedValue(1);
  const progress = useSharedValue(0);
  const labelOpacity = useSharedValue(1);
  const buttonWidth = useSharedValue(200);

  const backgrounds: Record<Variant, string> = {
    primary: colors.ink,
    accent: colors.lime,
    secondary: colors.surfaceMuted,
    ghost: 'transparent',
    danger: colors.danger,
  };

  const texts: Record<Variant, string> = {
    primary: colors.onInk,
    accent: colors.onLime,
    secondary: colors.text,
    ghost: colors.text,
    danger: '#FFFFFF',
  };

  const barColor =
    variant === 'primary' || variant === 'danger'
      ? 'rgba(255,255,255,0.3)'
      : 'rgba(20,22,27,0.12)';

  useEffect(() => {
    if (loading) {
      labelOpacity.value = withTiming(0.75, { duration: 160 });
      progress.value = 0;
      progress.value = withRepeat(
        withTiming(1, {
          duration: 1200,
          easing: Easing.inOut(Easing.quad),
        }),
        -1,
        false,
      );
    } else {
      cancelAnimation(progress);
      progress.value = 0;
      labelOpacity.value = withTiming(1, { duration: 160 });
    }
  }, [loading, progress, labelOpacity]);

  const rootStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const labelStyle = useAnimatedStyle(() => ({
    opacity: labelOpacity.value,
  }));

  const barStyle = useAnimatedStyle(() => {
    const w = buttonWidth.value;
    const barW = w * 0.38;
    const travel = w + barW;
    return {
      width: barW,
      transform: [{ translateX: progress.value * travel - barW }],
    };
  });

  const onLayout = (e: LayoutChangeEvent) => {
    buttonWidth.value = e.nativeEvent.layout.width;
  };

  const isDisabled = Boolean(disabled || loading);

  return (
    <AnimatedPressable
      accessibilityRole="button"
      disabled={isDisabled}
      onLayout={onLayout}
      onPress={(e) => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.(e);
      }}
      onPressIn={(e) => {
        scale.value = withSpring(0.97, Motion.press);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.value = withSpring(1, Motion.release);
        onPressOut?.(e);
      }}
      style={[
        rootStyle,
        styles.base,
        size === 'md' && styles.md,
        {
          backgroundColor: backgrounds[variant],
          borderColor: variant === 'ghost' ? colors.border : 'transparent',
          borderWidth: variant === 'ghost' ? 1.5 : 0,
          opacity: disabled && !loading ? 0.4 : 1,
        },
        style,
      ]}
      {...rest}
    >
      <Animated.View style={labelStyle}>
        <Text style={[styles.label, size === 'md' && styles.labelMd, { color: texts[variant] }]}>
          {title}
        </Text>
      </Animated.View>

      {loading ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.loadBar, { backgroundColor: barColor }, barStyle]}
        />
      ) : null}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 56,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    overflow: 'hidden',
    position: 'relative',
  },
  md: {
    minHeight: 44,
    paddingHorizontal: Spacing.md + 2,
  },
  label: {
    fontFamily: Fonts.semibold,
    fontSize: 16,
  },
  labelMd: {
    fontSize: 14,
  },
  loadBar: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: Radius.full,
  },
});
