import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type RouteProp,
  type CompositeNavigationProp,
} from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { format } from 'date-fns';
import { ChevronRight, Droplet, Flame, Scale, Sparkles } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { AppText } from '@/components/ui/AppText';
import { LoadingBlock } from '@/components/ui/LoadingBlock';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { WeekStrip, type WeekDay } from '@/components/today/WeekStrip';
import { CalorieHero } from '@/components/today/CalorieHero';
import { MacroMeters } from '@/components/today/MacroMeters';
import { WaterVessel } from '@/components/today/WaterVessel';
import { LoggedToast } from '@/components/today/LoggedToast';
import {
  MealList,
  mealCalories,
  mealTypeLabel,
  nextMealType,
} from '@/components/today/MealList';
import { useAppData } from '@/contexts/AppDataContext';
import { useTheme } from '@/contexts/ThemeContext';
import { localRepo } from '@/services/local/repository';
import { computeCurrentStreak } from '@/services/analytics/insights';
import { Spacing } from '@/theme/tokens';
import type { MainTabParamList, RootStackParamList } from '@/types/navigation';
import type { DailyTotals, Goals, MealType } from '@/types/models';
import { toDateKey } from '@/utils/dates';

type DashboardNav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Dashboard'>,
  NativeStackNavigationProp<RootStackParamList>
>;

function greeting(now = new Date()) {
  const h = now.getHours();
  if (h < 5) return 'Good evening';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

/** One short, encouraging line based on what's left today. */
function insightFor(today: DailyTotals, goals: Goals, next: MealType): string | null {
  if (today.meals.length === 0) return 'Log your first meal and your day fills in here.';
  const kcalLeft = goals.calorie_goal - today.calories;
  const proteinLeft = goals.protein_g - today.protein_g;
  if (kcalLeft < -150) {
    return 'A little over today — no stress. Tomorrow is a fresh ring.';
  }
  if (proteinLeft > 20 && kcalLeft > 200) {
    return `${Math.round(proteinLeft)} g protein to go. A protein-led ${mealTypeLabel(next).toLowerCase()} closes the gap.`;
  }
  if (kcalLeft <= 150 && proteinLeft <= 10) return 'Calories and protein both on target. Nice day.';
  return null;
}

export function DashboardScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation<DashboardNav>();
  const route = useRoute<RouteProp<MainTabParamList, 'Dashboard'>>();
  const {
    today,
    goals,
    profile,
    weightLogs,
    addWater,
    deleteMeal,
    selectedDate,
    setSelectedDate,
  } = useAppData();
  const [logged, setLogged] = useState<{ id: string; title: string; detail: string } | null>(
    null,
  );
  const [week, setWeek] = useState<WeekDay[]>([]);
  const [streak, setStreak] = useState(0);
  const todayKey = toDateKey();

  // Keep Today pinned to the real date (History can change selectedDate).
  useFocusEffect(
    useCallback(() => {
      if (selectedDate !== todayKey) setSelectedDate(todayKey);
    }, [selectedDate, setSelectedDate, todayKey]),
  );

  const mealCount = today?.meals.length ?? 0;
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        const [series, s] = await Promise.all([
          localRepo.getWeeklyCalorieSeries(),
          computeCurrentStreak(),
        ]);
        if (active) {
          setWeek(series);
          setStreak(s);
        }
      })();
      return () => {
        active = false;
      };
      // mealCount: re-read when a meal is added/removed while this tab is focused.
    }, [mealCount]),
  );

  // Today's ring always reflects live totals, even before the weekly read returns.
  const weekDays = useMemo(
    () =>
      week.map((d) =>
        d.date === todayKey && today ? { ...d, calories: today.calories } : d,
      ),
    [week, today, todayKey],
  );

  // A meal just saved from Log food: confirm it with a toast and a glowing row.
  const loggedMealId = route.params?.loggedMealId;
  const loggedMeal = loggedMealId ? today?.meals.find((m) => m.id === loggedMealId) : undefined;
  useEffect(() => {
    if (!loggedMeal) return;
    setLogged({
      id: loggedMeal.id,
      title: `${mealTypeLabel(loggedMeal.meal_type)} logged`,
      detail: `+${Math.round(mealCalories(loggedMeal)).toLocaleString()} kcal · ${
        loggedMeal.items.length
      } item${loggedMeal.items.length === 1 ? '' : 's'}`,
    });
    navigation.setParams({ loggedMealId: undefined });
  }, [loggedMeal, navigation]);
  const dismissToast = useCallback(() => setLogged(null), []);

  if (!today || !goals || !profile) {
    return (
      <Screen>
        <LoadingBlock label="Loading today…" />
      </Screen>
    );
  }

  const next = nextMealType(today.meals);
  const weighedToday = weightLogs.some((w) => toDateKey(w.logged_at) === todayKey);
  const insight = insightFor(today, goals, next);

  return (
    <View style={{ flex: 1 }}>
      <Screen scroll>
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 4 }}>
            <AppText variant="overline" muted>
              {format(new Date(), 'EEEE, d MMM')}
            </AppText>
            <AppText variant="titleL" accessibilityRole="header">
              {greeting()}
            </AppText>
          </View>
          <Pressable
            onPress={() => navigation.navigate('Weight')}
            accessibilityRole="button"
            accessibilityLabel={weighedToday ? `Weight ${profile.weight_kg.toFixed(1)} kilograms. Open weight` : 'Log weight'}
            style={({ pressed }) => [
              styles.weightPill,
              { backgroundColor: colors.surface, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Scale size={16} color={colors.protein} strokeWidth={2.2} />
            <View>
              <AppText variant="labelS" faint>
                {weighedToday ? 'Weight' : 'Log weight'}
              </AppText>
              <AppText variant="labelM" tabular>
                {profile.weight_kg.toFixed(1)} kg
              </AppText>
            </View>
          </Pressable>
        </View>

        <View style={styles.streakHead}>
          <AppText variant="titleM" accessibilityRole="header">
            Streak
          </AppText>
          <View style={styles.streakCount}>
            <Flame
              size={18}
              color={streak > 0 ? colors.calories : colors.textTertiary}
              fill={streak > 0 ? colors.calories : 'transparent'}
              strokeWidth={2}
            />
            <AppText variant="number" tabular color={streak > 0 ? colors.calories : colors.textTertiary}>
              {streak}
            </AppText>
            <AppText variant="labelM" muted>
              {streak === 1 ? 'day' : 'days'}
            </AppText>
          </View>
        </View>

        {weekDays.length > 0 ? (
          <View style={styles.week}>
            <WeekStrip
              days={weekDays}
              goal={goals.calorie_goal}
              todayKey={todayKey}
              onPressDay={(date) => navigation.navigate('DayDetail', { date })}
            />
          </View>
        ) : null}

        <View style={styles.hero}>
          <CalorieHero
            eaten={today.calories}
            goal={goals.calorie_goal}
            segments={today.meals.map(mealCalories)}
          />
        </View>

        <MacroMeters
          macros={[
            { label: 'Protein', current: today.protein_g, goal: goals.protein_g, color: colors.protein },
            { label: 'Carbs', current: today.carbs_g, goal: goals.carbs_g, color: colors.carbs },
            { label: 'Fat', current: today.fat_g, goal: goals.fat_g, color: colors.fat },
          ]}
        />

        <Pressable
          onPress={() => navigation.navigate('Water')}
          accessibilityRole="button"
          accessibilityLabel="Water. Open details"
          style={[styles.waterHead, styles.sectionGap]}
        >
          <View style={[styles.waterBadge, { backgroundColor: colors.water }]}>
            <Droplet size={15} color="#FFFFFF" fill="#FFFFFF" strokeWidth={2} />
          </View>
          <AppText variant="titleM" accessibilityRole="header" style={{ flex: 1 }}>
            Water
          </AppText>
          <AppText variant="labelM" color={colors.water}>
            Details
          </AppText>
          <ChevronRight size={16} color={colors.water} strokeWidth={2.2} />
        </Pressable>
        <WaterVessel
          currentMl={today.water_ml}
          goalMl={profile.water_goal_ml}
          onAdd={(ml) => void addWater(ml)}
          onOpen={() => navigation.navigate('Water')}
        />

        <SectionHeader
          title="Meals"
          meta={today.meals.length ? `${today.meals.length} logged` : 'Nothing yet'}
          style={styles.sectionGap}
        />
        <MealList
          meals={today.meals}
          nextType={next}
          remainingKcal={goals.calorie_goal - today.calories}
          remainingProtein={goals.protein_g - today.protein_g}
          onOpenMeal={(mealId) => navigation.navigate('MealDetail', { mealId })}
          onAddMeal={(mealType) => navigation.navigate('AddMeal', { mealType })}
          onDeleteMeal={(id) => void deleteMeal(id)}
          highlightId={logged?.id ?? null}
        />

        {insight ? (
          <View style={styles.insight}>
            <View style={[styles.insightIcon, { backgroundColor: colors.limeBackdrop }]}>
              <Sparkles size={15} color={colors.lime} strokeWidth={2} />
            </View>
            <AppText variant="body" muted style={{ flex: 1 }}>
              {insight}
            </AppText>
          </View>
        ) : null}
      </Screen>
      {logged ? (
        <LoggedToast key={logged.id} title={logged.title} detail={logged.detail} onDone={dismissToast} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  weightPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingLeft: 12,
    paddingRight: 16,
    borderRadius: 22,
  },
  streakHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.xl,
  },
  streakCount: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  week: { marginTop: Spacing.md },
  waterHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  waterBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: { marginTop: Spacing.xl, marginBottom: Spacing.xl },
  sectionGap: { marginTop: Spacing.xl + 4, marginBottom: Spacing.md },
  insight: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    marginTop: Spacing.xl,
  },
  insightIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
