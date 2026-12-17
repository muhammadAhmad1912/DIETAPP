import React from 'react';
import { StyleSheet, View } from 'react-native';
import { format, parseISO } from 'date-fns';
import { AppText } from '@/components/ui/AppText';
import { useHud } from '@/components/charts/hud';
import type { HeatCell } from '@/services/analytics/trends';
import { toDateKey } from '@/utils/dates';

const LEVEL_OPACITY = [0, 0.22, 0.55, 1];

/** 5×7 grid of the last 35 days — lit cells mean logged and near target. */
export function ConsistencyGrid({ cells }: { cells: HeatCell[] }) {
  const rows: HeatCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  const todayKey = toDateKey();
  const hud = useHud();

  return (
    <View style={{ gap: 6 }}>
      <View style={styles.row}>
        {(rows[0] ?? []).map((c) => (
          <AppText key={c.date} variant="labelS" color={hud.dim} style={styles.head}>
            {format(parseISO(c.date), 'EEEEE')}
          </AppText>
        ))}
      </View>
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((c) => (
            <View
              key={c.date}
              accessibilityLabel={`${format(parseISO(c.date), 'EEE d MMM')}: ${
                ['not logged', 'logged', 'near target', 'on target'][c.level]
              }`}
              style={[
                styles.cell,
                { backgroundColor: c.level === 0 ? hud.off : hud.lime },
                c.level > 0 && { opacity: LEVEL_OPACITY[c.level] },
                c.level === 3 && [styles.lit, { shadowColor: hud.lime }],
                c.date === todayKey && [styles.today, { borderColor: hud.text }],
              ]}
            />
          ))}
        </View>
      ))}
      <View style={styles.legend}>
        <AppText variant="labelS" color={hud.dim}>
          Off
        </AppText>
        {[0, 1, 2, 3].map((l) => (
          <View
            key={l}
            style={[
              styles.key,
              { backgroundColor: l === 0 ? hud.off : hud.lime },
              l > 0 && { opacity: LEVEL_OPACITY[l] },
            ]}
          />
        ))}
        <AppText variant="labelS" color={hud.dim}>
          On target
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  head: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, height: 26, borderRadius: 7 },
  lit: {
    shadowOpacity: 0.7,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
  },
  today: { borderWidth: 1.5 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  key: { width: 12, height: 12, borderRadius: 3 },
});
