import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  useFocusEffect,
  useNavigation,
  type CompositeNavigationProp,
} from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { format, parseISO } from 'date-fns';
import { ArrowDownRight, ArrowUpRight, Minus, Plus } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/AppText';
import { Hairline } from '@/components/ui/Hairline';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Segmented } from '@/components/ui/Segmented';
import { FoodTile } from '@/components/foods/FoodTile';
import { HudPanel, useHud } from '@/components/charts/hud';
import { MacroDonut } from '@/components/charts/MacroDonut';
import { NeonBarChart } from '@/components/charts/NeonBarChart';
import { NeonLineChart } from '@/components/charts/NeonLineChart';
import { ConsistencyGrid } from '@/components/charts/ConsistencyGrid';
import { InsightLine } from '@/components/trends/InsightLine';
import { WeeklyRecapCard } from '@/components/trends/WeeklyRecapCard';
import { useAppData } from '@/contexts/AppDataContext';
import { useTheme } from '@/contexts/ThemeContext';
import { getCoaching, type Coaching } from '@/services/analytics/coaching';
import { TREND_RANGES, getTrends, type TrendRange, type Trends } from '@/services/analytics/trends';
import { Spacing } from '@/theme/tokens';
import type { MainTabParamList, RootStackParamList } from '@/types/navigation';
import {
  calorieLine,
  finishedDays,
  macroLine,
  streakLine,
  topFoodsLine,
  weightLine,
} from '@/utils/coaching';
import { analyzeWeightTrend, buildWeightSeries } from '@/utils/weightTrend';

type TrendsNav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Progress'>,
  NativeStackNavigationProp<RootStackParamList>
>;

const PERIOD_WORD: Record<TrendRange, string> = {
  week: 'last week',
  month: 'last month',
  quarter: 'previous 3 months',
  year: 'previous year',
};

/** Trends — replaces Progress + History with charts over a chosen range. */
export function TrendsScreen() {
  const { colors } = useTheme();
  const hud = useHud();
  const navigation = useNavigation<TrendsNav>();
  const { goals, weightLogs, profile } = useAppData();
  const [range, setRange] = useState<TrendRange>('week');
  const [data, setData] = useState<Trends | null>(null);
  const [coach, setCoach] = useState<Coaching | null>(null);
  const waterGoal = profile?.water_goal_ml ?? 0;

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void getTrends(range, goals).then((t) => {
        if (active) setData(t);
      });
      return () => {
        active = false;
      };
    }, [range, goals]),
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void getCoaching(goals, waterGoal).then((c) => {
        if (active) setCoach(c);
      });
      return () => {
        active = false;
      };
    }, [goals, waterGoal]),
  );

  // Finished days in the chosen range; today would drag the averages down.
  const done = data && coach ? finishedDays(coach.days, data.startDate, coach.today) : null;

  const weight = useMemo(() => {
    const all = buildWeightSeries(weightLogs, 400);
    const inRange = data ? all.filter((p) => p.date >= data.startDate) : all;
    const series = inRange.length >= 2 ? inRange : all.slice(-10);
    const trend = analyzeWeightTrend(series);
    return { series, trend };
  }, [weightLogs, data]);

  const rangeLabel = data
    ? `${format(parseISO(data.startDate), 'd MMM')} – ${format(parseISO(data.endDate), 'd MMM')}`
    : '';

  const delta =
    data && data.prevAvgCalories && data.avgCalories
      ? Math.round(((data.avgCalories - data.prevAvgCalories) / data.prevAvgCalories) * 100)
      : null;

  const macroKcal = data
    ? {
        p: data.macros.protein_g * 4,
        c: data.macros.carbs_g * 4,
        f: data.macros.fat_g * 9,
      }
    : { p: 0, c: 0, f: 0 };
  const macroTotal = macroKcal.p + macroKcal.c + macroKcal.f;

  const trendColor =
    weight.trend?.direction === 'down'
      ? colors.success
      : weight.trend?.direction === 'up'
        ? colors.warning
        : colors.textSecondary;

  return (
    <Screen scroll>
      <View style={styles.titleRow}>
        <AppText variant="titleL" accessibilityRole="header">
          Trends
        </AppText>
        <Pressable
          accessibilityRole="button"
          hitSlop={12}
          onPress={() => navigation.navigate('History')}
        >
          <AppText variant="labelM" color={colors.primary}>
            Daily log
          </AppText>
        </Pressable>
      </View>

      {/* Streak */}
      <SectionHeader title="Streak" size="l" style={styles.firstSection} />
      <View style={styles.bigRow}>
        <AppText variant="displayL" tabular>
          {data ? data.streak : '—'}
        </AppText>
        <AppText variant="body" muted>
          {data?.streak === 1 ? 'day in a row' : 'days in a row'}
        </AppText>
      </View>
      <AppText variant="labelM" muted style={styles.subline}>
        {data
          ? `Best ever ${data.longestStreak} ${data.longestStreak === 1 ? 'day' : 'days'} · logged ${data.heatLogged} of the last 35 days`
          : ' '}
      </AppText>
      <HudPanel label="Last 5 weeks">
        <ConsistencyGrid cells={data?.heatmap ?? []} />
      </HudPanel>
      {data && coach ? (
        <InsightLine
          text={streakLine({
            streak: data.streak,
            longest: data.longestStreak,
            loggedToday: coach.days.some((d) => d.date === coach.today && d.meals > 0),
          })}
        />
      ) : null}

      {/* Last week */}
      {coach ? (
        <>
          <SectionHeader title="Last week" size="l" meta={coach.recap.label} style={styles.section} />
          <WeeklyRecapCard recap={coach.recap} tips={coach.tips} />
        </>
      ) : null}

      {/* Average intake */}
      <SectionHeader title="Average intake" size="l" meta={rangeLabel} style={styles.section} />
      <Segmented
        options={TREND_RANGES.map((r) => ({ value: r.value, label: r.label }))}
        value={range}
        onChange={setRange}
      />
      <View style={styles.headline}>
        <View style={styles.bigRow}>
          <AppText variant="displayXL" tabular>
            {data && data.daysLogged ? Math.round(data.avgCalories).toLocaleString() : '—'}
          </AppText>
          <AppText variant="bodyL" muted>
            kcal / day
          </AppText>
        </View>
        {data ? (
          <View style={[styles.chip, { backgroundColor: colors.surface }]}>
            {delta != null ? (
              <>
                {delta > 1 ? (
                  <ArrowUpRight size={14} color={colors.warning} strokeWidth={2.4} />
                ) : delta < -1 ? (
                  <ArrowDownRight size={14} color={colors.success} strokeWidth={2.4} />
                ) : (
                  <Minus size={14} color={colors.textSecondary} strokeWidth={2.4} />
                )}
                <AppText variant="labelS" muted tabular>
                  {Math.abs(delta)}% vs {PERIOD_WORD[range]} ·{' '}
                </AppText>
              </>
            ) : null}
            <AppText variant="labelS" muted tabular>
              on target {data.daysOnTarget} of {data.daysInRange} days
            </AppText>
          </View>
        ) : null}
      </View>

      <HudPanel
        label="Calories"
        readout={data && data.daysLogged ? `${data.daysLogged}/${data.daysInRange} DAYS LOGGED` : undefined}
      >
        <NeonBarChart
          bars={(data?.buckets ?? []).map((b) => ({
            key: b.key,
            label: b.label,
            title:
              range === 'week' || range === 'month'
                ? b.title
                : `${b.title} · avg of ${b.loggedDays} day${b.loggedDays === 1 ? '' : 's'}`,
            value: b.calories,
            isCurrent: b.isCurrent,
          }))}
          goal={goals?.calorie_goal}
          height={210}
        />
        <View style={styles.legend}>
          {[
            { c: hud.lime, l: 'Within goal' },
            { c: hud.ember, l: 'Over goal' },
            { c: hud.ice, l: range === 'week' || range === 'month' ? 'Today' : 'Current' },
          ].map((x) => (
            <View key={x.l} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: x.c, shadowColor: x.c }]} />
              <AppText variant="labelS" color={hud.dim}>
                {x.l}
              </AppText>
            </View>
          ))}
        </View>
      </HudPanel>
      {done ? <InsightLine text={calorieLine(done, goals?.calorie_goal)} /> : null}
      <AppText variant="labelS" faint style={styles.hint}>
        Drag across the chart to read each {range === 'quarter' ? 'week' : range === 'year' ? 'month' : 'day'}.
      </AppText>

      {/* Macro balance — list left, pie right */}
      <SectionHeader title="Macro balance" size="l" meta="avg per logged day" style={styles.section} />
      <View style={styles.macroRow}>
        <View style={styles.macroList}>
          {[
            { l: 'Protein', g: data?.macros.protein_g ?? 0, k: macroKcal.p, c: colors.protein },
            { l: 'Carbs', g: data?.macros.carbs_g ?? 0, k: macroKcal.c, c: colors.carbs },
            { l: 'Fat', g: data?.macros.fat_g ?? 0, k: macroKcal.f, c: colors.fat },
          ].map((m) => (
            <View key={m.l} style={styles.macroItem}>
              <View style={[styles.dot, { backgroundColor: m.c }]} />
              <AppText variant="labelM" muted style={{ flex: 1 }}>
                {m.l}
              </AppText>
              <AppText variant="bodyStrong" tabular>
                {Math.round(m.g)} g
              </AppText>
              <AppText variant="labelS" faint tabular style={styles.pct}>
                {macroTotal ? Math.round((m.k / macroTotal) * 100) : 0}%
              </AppText>
            </View>
          ))}
        </View>
        <MacroDonut
          slices={[
            { value: macroKcal.p, color: colors.protein },
            { value: macroKcal.c, color: colors.carbs },
            { value: macroKcal.f, color: colors.fat },
          ]}
          centerLabel={macroTotal ? Math.round(macroTotal).toLocaleString() : '—'}
          centerSub="kcal"
        />
      </View>
      {done ? <InsightLine text={macroLine(done, goals)} /> : null}

      {/* Weight */}
      <SectionHeader
        title="Weight"
        size="l"
        action={{ label: 'Log weight', icon: Plus, pill: true, onPress: () => navigation.navigate('Weight') }}
        style={styles.section}
      />
      <View style={styles.bigRow}>
        <AppText variant="displayL" tabular>
          {profile ? profile.weight_kg.toFixed(1) : '—'}
        </AppText>
        <AppText variant="body" muted>
          kg
        </AppText>
      </View>
      {weight.trend ? (
        <AppText variant="labelM" color={trendColor} style={{ marginBottom: Spacing.md }}>
          {weight.trend.label} · {weight.trend.detail}
        </AppText>
      ) : (
        <View style={{ height: Spacing.md }} />
      )}
      <HudPanel
        label="Weight trend"
        readout={weight.trend ? `NEXT WK ${weight.trend.predictedNextWeekKg.toFixed(1)} KG` : undefined}
      >
        <NeonLineChart
          points={weight.series}
          forecast={
            weight.trend
              ? { date: weight.trend.forecastDate, value: weight.trend.predictedNextWeekKg }
              : null
          }
          emptyLabel="Log two weigh-ins to see your trend"
        />
      </HudPanel>
      <InsightLine text={weightLine(weight.trend, profile?.goal)} />

      {/* Most eaten */}
      {data && data.topFoods.length > 0 ? (
        <>
          <SectionHeader title="Most eaten" size="l" meta={rangeLabel} style={styles.section} />
          {data.topFoods.map((f, i) => (
            <View key={f.name}>
              {i > 0 ? <Hairline /> : null}
              <View style={styles.foodRow}>
                <FoodTile
                  food={{
                    name: f.name,
                    protein_g: f.protein_g,
                    carbs_g: f.carbs_g,
                    fat_g: f.fat_g,
                  }}
                />
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyL" numberOfLines={1}>
                    {f.name}
                  </AppText>
                  <AppText variant="labelS" faint tabular>
                    avg {Math.round(f.calories / f.times)} kcal · {Math.round(f.protein_g / f.times)} g protein
                  </AppText>
                </View>
                <AppText variant="number" tabular>
                  ×{f.times}
                </AppText>
              </View>
            </View>
          ))}
          <InsightLine text={topFoodsLine(data.topFoods)} />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  firstSection: { marginTop: Spacing.md, marginBottom: Spacing.sm },
  subline: { marginTop: 2, marginBottom: Spacing.md },
  headline: { marginTop: Spacing.lg, marginBottom: Spacing.lg, gap: 4 },
  bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    marginTop: 6,
  },
  legend: { flexDirection: 'row', gap: 16, marginTop: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    shadowOpacity: 0.9,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
  },
  hint: { marginTop: 8 },
  section: { marginTop: Spacing.xxl, marginBottom: Spacing.md },
  macroRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.lg },
  macroList: { flex: 1, gap: 14 },
  macroItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pct: { width: 34, textAlign: 'right' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  foodRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
});
