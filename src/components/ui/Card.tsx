import React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';
import { Radius } from '@/theme/tokens';

interface CardProps extends ViewProps {
  tint?: string;
  /** Kept for API compatibility; the redesign uses flat, borderless surfaces. */
  elevated?: boolean;
}

/** Soft rounded surface — no outline, no shadow (redesign). */
export function Card({ style, tint, elevated: _elevated, ...rest }: CardProps) {
  const { colors } = useTheme();
  // Legacy pastel card tints read as boxes on the paper canvas; use the plain surface.
  const legacy = [colors.cardCalories, colors.cardProtein, colors.cardCarbs, colors.cardFat, colors.cardWater, colors.cardMeal];
  const bg = !tint || legacy.includes(tint) ? colors.surface : tint;
  return <View style={[styles.card, { backgroundColor: bg }, style]} {...rest} />;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.lg,
    padding: 18,
    overflow: 'hidden',
  },
});
