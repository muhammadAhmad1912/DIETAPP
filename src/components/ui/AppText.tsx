import React from 'react';
import { Text, type TextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';
import { Typography } from '@/theme/tokens';

export type TextVariant = keyof typeof Typography;

interface AppTextProps extends TextProps {
  variant?: TextVariant;
  color?: string;
  /** Secondary text colour. */
  muted?: boolean;
  /** Tertiary (quietest) text colour. */
  faint?: boolean;
  /** Use tabular figures so changing numbers don't jitter. */
  tabular?: boolean;
}

export function AppText({
  variant = 'body',
  color,
  muted,
  faint,
  tabular,
  style,
  ...rest
}: AppTextProps) {
  const { colors } = useTheme();
  const typography = Typography[variant] as TextStyle;
  const tone = color ?? (faint ? colors.textTertiary : muted ? colors.textSecondary : colors.text);

  return (
    <Text
      style={[
        typography,
        { color: tone },
        tabular && { fontVariant: ['tabular-nums'] },
        style,
      ]}
      {...rest}
    />
  );
}
