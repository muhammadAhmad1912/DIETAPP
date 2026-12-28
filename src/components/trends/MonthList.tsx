import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { Hairline } from '@/components/ui/Hairline';
import { LoadingBlock } from '@/components/ui/LoadingBlock';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { loadMonths } from '@/services/analytics/months';
import { monthLabel, weightText, type MonthSummary } from '@/utils/months';
import { formatLitres } from '@/utils/water';

/** One row per month; tap for macros, water, weight and most eaten foods. */
export function MonthList() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const [rows, setRows] = useState<MonthSummary[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadMonths(uid, (r) => {
      if (active) setRows(r);
    });
    return () => {
      active = false;
    };
  }, [uid]);

  if (!rows) return <LoadingBlock label="Loading your months…" />;
  if (!rows.length) {
    return (
      <AppText variant="body" muted>
        Nothing here yet. Today counts from tomorrow.
      </AppText>
    );
  }

  return rows.map((m, i) => {
    const isOpen = open === m.month;
    const weight = weightText(m);
    const g = (n: number | null) => `${Math.round(n ?? 0)} g`;
    const details: [string, string][] = [
      ...(m.days_logged
        ? ([
            ['Protein a day', g(m.avg_protein_g)],
            ['Carbs a day', g(m.avg_carbs_g)],
            ['Fat a day', g(m.avg_fat_g)],
          ] as [string, string][])
        : []),
      ...(m.avg_water_ml != null
        ? [['Water a day', formatLitres(m.avg_water_ml)] as [string, string]]
        : []),
      ...(weight ? [['Weight', weight] as [string, string]] : []),
    ];
    const Chevron = isOpen ? ChevronUp : ChevronDown;
    return (
      <View key={m.month}>
        {i > 0 ? <Hairline /> : null}
        <Pressable
          onPress={() => setOpen(isOpen ? null : m.month)}
          accessibilityRole="button"
          accessibilityState={{ expanded: isOpen }}
          style={({ pressed }) => [styles.row, { opacity: pressed ? 0.65 : 1 }]}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="bodyL">{monthLabel(m.month)}</AppText>
            <AppText variant="labelS" faint tabular>
              {m.days_logged} day{m.days_logged === 1 ? '' : 's'} logged
            </AppText>
          </View>
          <AppText variant="bodyStrong" tabular>
            {m.avg_calories != null ? Math.round(m.avg_calories).toLocaleString() : '—'}
            <AppText variant="labelS" faint>
              {' '}
              kcal / day
            </AppText>
          </AppText>
          <Chevron size={17} color={colors.textTertiary} />
        </Pressable>
        {isOpen ? (
          <View style={styles.details}>
            {details.map(([label, value]) => (
              <View key={label} style={styles.detail}>
                <AppText variant="labelM" muted style={{ flex: 1 }}>
                  {label}
                </AppText>
                <AppText variant="labelM" tabular>
                  {value}
                </AppText>
              </View>
            ))}
            {m.top_foods.length ? (
              <AppText variant="labelM" muted>
                Most eaten: {m.top_foods.map((f) => `${f.name} ×${f.times}`).join(', ')}
              </AppText>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  });
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  details: { gap: 8, paddingBottom: 16 },
  detail: { flexDirection: 'row', alignItems: 'center' },
});
