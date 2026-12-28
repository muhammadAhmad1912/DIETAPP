import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Lightbulb } from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/contexts/ThemeContext';

/** One plain sentence under a chart saying what it means. */
export function InsightLine({ text }: { text: string | null | undefined }) {
  const { colors } = useTheme();
  if (!text) return null;
  return (
    <View style={styles.row}>
      <Lightbulb size={17} color={colors.primary} strokeWidth={2.2} style={styles.icon} />
      <AppText variant="body" style={{ flex: 1 }}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 12 },
  icon: { marginTop: 3 },
});
