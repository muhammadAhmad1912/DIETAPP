import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Hairline } from '@/components/ui/Hairline';
import { PressableScale } from '@/components/ui/PressableScale';
import { useTheme } from '@/contexts/ThemeContext';
import type { Coaching } from '@/services/analytics/coaching';
import { Spacing } from '@/theme/tokens';

/** Last finished week in four numbers, one good thing, and one tip at a time. */
export function WeeklyRecapCard({ recap, tips }: Pick<Coaching, 'recap' | 'tips'>) {
  const { colors } = useTheme();
  const [skipped, setSkipped] = useState(0);
  // Opens on the most useful tip.
  const tip = tips[skipped % tips.length];

  const change = recap.weightChange;
  const stats = [
    { label: 'Days logged', value: `${recap.daysLogged}/7` },
    { label: 'Kcal a day', value: Math.round(recap.avgCalories).toLocaleString() },
    { label: 'Protein a day', value: `${Math.round(recap.avgProtein)} g` },
    {
      label: 'Weight',
      value: change == null ? '—' : `${change > 0 ? '+' : change < 0 ? '−' : ''}${Math.abs(change).toFixed(1)} kg`,
    },
  ];

  return (
    <Card>
      {recap.enough ? (
        <View style={styles.stats}>
          {stats.map((s) => (
            <View key={s.label} style={styles.stat}>
              <AppText variant="titleM" tabular>
                {s.value}
              </AppText>
              <AppText variant="labelS" muted>
                {s.label}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}
      <AppText variant="body">{recap.highlight}</AppText>
      <View style={styles.rule}>
        <Hairline />
      </View>
      <View style={styles.tipHead}>
        <AppText variant="labelM" color={colors.primary} style={{ flex: 1 }}>
          {`Tip ${(skipped % tips.length) + 1} of ${tips.length}`}
        </AppText>
        {tips.length > 1 ? (
          <PressableScale
            onPress={() => setSkipped((n) => n + 1)}
            hitSlop={12}
            haptic={false}
            accessibilityRole="button"
          >
            <AppText variant="labelM" color={colors.primary}>
              Next tip
            </AppText>
          </PressableScale>
        ) : null}
      </View>
      <AppText variant="body">{tip}</AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.md, marginBottom: Spacing.md },
  stat: { width: '50%', gap: 2 },
  rule: { marginVertical: Spacing.md },
  tipHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
});
