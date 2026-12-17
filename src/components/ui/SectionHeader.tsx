import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { PressableScale } from '@/components/ui/PressableScale';
import { useTheme } from '@/contexts/ThemeContext';

interface SectionHeaderProps {
  title: string;
  /** Quiet meta text on the right, e.g. "3 of 4 logged". */
  meta?: string;
  /** Tappable link on the right; takes precedence over meta. */
  action?: { label: string; onPress: () => void };
  style?: StyleProp<ViewStyle>;
}

/** Section title for open (card-less) layouts: title left, meta or link right. */
export function SectionHeader({ title, meta, action, style }: SectionHeaderProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, style]}>
      <AppText variant="titleM" accessibilityRole="header">
        {title}
      </AppText>
      {action ? (
        <PressableScale
          onPress={action.onPress}
          hitSlop={12}
          accessibilityRole="button"
          haptic={false}
        >
          <AppText variant="labelM" color={colors.primary}>
            {action.label}
          </AppText>
        </PressableScale>
      ) : meta ? (
        <AppText variant="labelS" faint>
          {meta}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
});
