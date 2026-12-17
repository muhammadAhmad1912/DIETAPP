import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { PressableScale } from '@/components/ui/PressableScale';
import { useTheme } from '@/contexts/ThemeContext';

interface SectionHeaderProps {
  title: string;
  /** Quiet meta text on the right, e.g. "3 of 4 logged". */
  meta?: string;
  /** Tappable link on the right; takes precedence over meta. */
  action?: { label: string; onPress: () => void; icon?: LucideIcon; pill?: boolean };
  /** 'l' for a larger, easier-to-scan title (Trends). */
  size?: 'm' | 'l';
  style?: StyleProp<ViewStyle>;
}

/** Section title for open (card-less) layouts: title left, meta or link right. */
export function SectionHeader({ title, meta, action, size = 'm', style }: SectionHeaderProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, action?.pill && styles.center, style]}>
      <AppText variant="titleM" accessibilityRole="header" style={size === 'l' && styles.large}>
        {title}
      </AppText>
      {action?.pill ? (
        <PressableScale
          onPress={action.onPress}
          hitSlop={8}
          accessibilityRole="button"
          style={[styles.pill, { backgroundColor: colors.lime }]}
        >
          {action.icon ? <action.icon size={15} color={colors.onLime} strokeWidth={2.4} /> : null}
          <AppText variant="labelM" color={colors.onLime}>
            {action.label}
          </AppText>
        </PressableScale>
      ) : action ? (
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
  center: { alignItems: 'center' },
  large: { fontSize: 26, lineHeight: 31, letterSpacing: -0.5 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
  },
});
