import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ChevronRight } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/AppText';
import { Hairline } from '@/components/ui/Hairline';
import { Segmented } from '@/components/ui/Segmented';
import { MonthList } from '@/components/trends/MonthList';
import { LoadingBlock } from '@/components/ui/LoadingBlock';
import { useAppData } from '@/contexts/AppDataContext';
import { useTheme } from '@/contexts/ThemeContext';
import { localRepo } from '@/services/local/repository';
import { Spacing } from '@/theme/tokens';
import type { DailyTotals } from '@/types/models';
import type { RootStackParamList } from '@/types/navigation';
import { friendlyDateLabel } from '@/utils/dates';
import { formatLitres } from '@/utils/water';

/** Daily log — the last three weeks by day, or everything by month. */
export function DailyHistoryScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { goals } = useAppData();
  const [rows, setRows] = useState<DailyTotals[] | null>(null);
  const [view, setView] = useState<'days' | 'months'>('days');

  useEffect(() => {
    void (async () => {
      const dates = await localRepo.getHistoryDates(21);
      setRows(await Promise.all(dates.map((d) => localRepo.getDailyTotals(d))));
    })();
  }, []);

  const goal = goals?.calorie_goal ?? 0;

  return (
    <Screen scroll>
      <AppText variant="titleL" accessibilityRole="header">
        Daily log
      </AppText>
      <AppText variant="labelM" muted style={styles.sub}>
        {view === 'days'
          ? 'Last 3 weeks · tap a day to see its meals'
          : 'Averages for the days you logged · tap a month for more'}
      </AppText>
      <View style={styles.tabs}>
        <Segmented
          options={[
            { value: 'days', label: 'Days' },
            { value: 'months', label: 'Months' },
          ]}
          value={view}
          onChange={setView}
        />
      </View>

      {view === 'months' ? (
        <MonthList />
      ) : !rows ? (
        <LoadingBlock label="Loading your days…" />
      ) : rows.length === 0 ? (
        <AppText variant="body" muted>
          Nothing logged yet. Your days will show up here.
        </AppText>
      ) : (
        rows.map((day, i) => {
          const ratio = goal > 0 ? day.calories / goal : 0;
          const over = ratio > 1.1;
          return (
            <View key={day.date}>
              {i > 0 ? <Hairline /> : null}
              <Pressable
                onPress={() => navigation.navigate('DayDetail', { date: day.date })}
                accessibilityRole="button"
                accessibilityLabel={`${friendlyDateLabel(day.date)}: ${Math.round(day.calories)} kilocalories`}
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.65 : 1 }]}
              >
                <View style={{ flex: 1, gap: 6 }}>
                  <View style={styles.top}>
                    <AppText variant="bodyL" style={{ flex: 1 }}>
                      {friendlyDateLabel(day.date)}
                    </AppText>
                    <AppText variant="bodyStrong" tabular color={over ? colors.warning : colors.text}>
                      {Math.round(day.calories).toLocaleString()}
                      <AppText variant="labelS" faint>
                        {goal ? ` / ${goal.toLocaleString()}` : ' kcal'}
                      </AppText>
                    </AppText>
                  </View>
                  <View style={[styles.track, { backgroundColor: colors.surfaceMuted }]}>
                    <View
                      style={[
                        styles.fill,
                        {
                          width: `${Math.min(1, ratio) * 100}%`,
                          backgroundColor: over ? colors.warning : colors.primary,
                        },
                      ]}
                    />
                  </View>
                  <AppText variant="labelS" faint tabular>
                    {day.meals.length} meal{day.meals.length === 1 ? '' : 's'} · P {Math.round(day.protein_g)} · C{' '}
                    {Math.round(day.carbs_g)} · F {Math.round(day.fat_g)} g · {formatLitres(day.water_ml)} water
                  </AppText>
                </View>
                <ChevronRight size={17} color={colors.textTertiary} />
              </Pressable>
            </View>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  sub: { marginTop: 4, marginBottom: Spacing.md },
  tabs: { marginBottom: Spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  top: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
});
