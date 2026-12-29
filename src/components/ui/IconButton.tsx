import React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { PressableScale } from '@/components/ui/PressableScale';
import { useTheme } from '@/contexts/ThemeContext';

type Tone = 'surface' | 'ink' | 'sunken' | 'lime';

interface IconButtonProps {
  icon: LucideIcon;
  onPress: () => void;
  accessibilityLabel: string;
  tone?: Tone;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/** Round icon-only button (44pt minimum touch target). */
export function IconButton({
  icon: IconCmp,
  onPress,
  accessibilityLabel,
  tone = 'surface',
  size = 44,
  style,
}: IconButtonProps) {
  const { colors } = useTheme();
  const bg = {
    surface: colors.surface,
    ink: colors.action,
    sunken: colors.surfaceMuted,
    lime: colors.lime,
  }[tone];
  const fg = {
    surface: colors.text,
    ink: colors.onAction,
    sunken: colors.text,
    lime: colors.onLime,
  }[tone];

  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={size < 44 ? (44 - size) / 2 : 0}
      style={[
        styles.base,
        { width: size, height: size, backgroundColor: bg },
        style,
      ]}
    >
      <IconCmp size={Math.round(size * 0.45)} color={fg} strokeWidth={1.9} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
