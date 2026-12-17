import React, { type ReactNode } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';
import { Fonts, Spacing } from '@/theme/tokens';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  suffix?: string;
  rightElement?: ReactNode;
  /** Soft tint behind the field (e.g. macro/goal colors). */
  tint?: string;
}

export function Input({
  label,
  error,
  suffix,
  rightElement,
  tint,
  style,
  ...rest
}: InputProps) {
  const { colors, isDark } = useTheme();

  return (
    <View style={styles.wrap}>
      {label ? (
        <Text style={[styles.label, { color: colors.textSecondary }]}>
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.field,
          {
            backgroundColor: tint ?? colors.surface,
            borderColor: error ? colors.danger : 'transparent',
          },
        ]}
      >
        <TextInput
          placeholderTextColor={colors.textTertiary}
          style={[styles.input, { color: colors.text }, style]}
          keyboardAppearance={isDark ? 'dark' : 'light'}
          {...rest}
        />
        {suffix ? (
          <Text style={[styles.suffix, { color: colors.textTertiary }]}>{suffix}</Text>
        ) : null}
        {rightElement}
      </View>
      {error ? (
        <Text style={[styles.error, { color: colors.danger }]}>{error}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.xs },
  label: { fontFamily: Fonts.medium, fontSize: 13, marginLeft: 4 },
  field: {
    minHeight: 52,
    borderWidth: 1.5,
    borderRadius: 18,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  input: {
    flex: 1,
    fontFamily: Fonts.regular,
    fontSize: 16,
    paddingVertical: Spacing.sm,
  },
  suffix: { fontFamily: Fonts.medium, fontSize: 15 },
  error: { fontFamily: Fonts.medium, fontSize: 12, marginLeft: 4 },
});
