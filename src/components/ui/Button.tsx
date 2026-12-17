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
import { Radius, Spacing } from '@/theme/tokens';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface ButtonProps extends PressableProps {
  title: string;
  variant?: Variant;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Button({
  title,
  variant = 'primary',
  loading,
  disabled,
  style,
  onPressIn,
  onPressOut,
  onPress,
  ...rest
}: ButtonProps) {
  const { colors, isDark } = useTheme();
  const scale = useSharedValue(1);
  const progress = useSharedValue(0);
  const labelOpacity = useSharedValue(1);
  const buttonWidth = useSharedValue(200);

  const backgrounds: Record<Variant, string> = {
    primary: colors.primary,
    secondary: colors.surfaceMuted,
    ghost: 'transparent',
    danger: colors.danger,
  };

  const texts: Record<Variant, string> = {
    primary: colors.textInverse,
    secondary: colors.text,
    ghost: colors.primary,
    danger: colors.textInverse,
  };

  const barColor =
    variant === 'primary' || variant === 'danger'
      ? 'rgba(255,255,255,0.42)'
      : `${colors.primary}66`;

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
        scale.value = withSpring(0.96, { damping: 16, stiffness: 420 });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.value = withSpring(1, { damping: 14, stiffness: 320 });
        onPressOut?.(e);
      }}
      style={[
        rootStyle,
        styles.base,
        variant === 'primary' && styles.primaryShadow,
        {
          backgroundColor: backgrounds[variant],
          borderColor: variant === 'ghost' ? colors.border : 'transparent',
          borderWidth: variant === 'ghost' ? 1.5 : 0,
          opacity: disabled && !loading ? 0.5 : 1,
          shadowColor: isDark ? '#000' : colors.primary,
        },
        style,
      ]}
      {...rest}
    >
      <Animated.View style={labelStyle}>
        <Text style={[styles.label, { color: texts[variant] }]}>{title}</Text>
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
    minHeight: 52,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    overflow: 'hidden',
    position: 'relative',
  },
  primaryShadow: {
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  label: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  loadBar: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: Radius.full,
  },
});
