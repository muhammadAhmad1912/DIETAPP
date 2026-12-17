import {
  addDays,
  addMonths,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
} from 'date-fns';
import { localRepo } from '@/services/local/repository';
import type { Goals } from '@/types/models';
import { toDateKey } from '@/utils/dates';
import { computeCurrentStreak, type TopFood } from '@/services/analytics/insights';

export type TrendRange = 'week' | 'month' | 'quarter' | 'year';

export const TREND_RANGES: Array<{ value: TrendRange; label: string; days: number }> = [
  { value: 'week', label: 'Week', days: 7 },
  { value: 'month', label: 'Month', days: 30 },
  { value: 'quarter', label: '3 mo', days: 91 },
  { value: 'year', label: 'Year', days: 365 },
];

type Day = {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  meals: number;
};

export type TrendBucket = {
  key: string;
  /** Short axis label ("M", "12", "3 Nov", "Jan"). */
  label: string;
  /** Long label for the scrub readout. */
  title: string;
  /** Average kcal per *logged* day in this bucket (0 if none logged). */
  calories: number;
  loggedDays: number;
  isCurrent: boolean;
};

export type HeatCell = { date: string; level: 0 | 1 | 2 | 3 };

export type Trends = {
  range: TrendRange;
  startDate: string;
  endDate: string;
  buckets: TrendBucket[];
  /** Avg kcal per logged day across the range. */
  avgCalories: number;
  /** Same metric for the equal-length period before (null if nothing logged). */
  prevAvgCalories: number | null;
  macros: { protein_g: number; carbs_g: number; fat_g: number };
  daysLogged: number;
  daysInRange: number;
  daysOnTarget: number;
  /** Last 35 days, oldest → newest, for the consistency grid. */
  heatmap: HeatCell[];
  topFoods: TopFood[];
  streak: number;
  /** Longest run of consecutive logged days, all time. */
  longestStreak: number;
  /** Logged days in the last 35 (heatmap window). */
  heatLogged: number;
};

const EMPTY: Day = { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, meals: 0 };

function onTargetLevel(cal: number, goal: number | undefined): 0 | 1 | 2 | 3 {
  if (cal <= 0) return 0;
  if (!goal) return 1;
  const r = cal / goal;
  if (r >= 0.9 && r <= 1.1) return 3;
  if (r >= 0.8 && r <= 1.2) return 2;
  return 1;
}

/**
 * Everything the Trends screen needs, computed from one read of meals/items
 * (the old per-day loop re-read storage for every day, too slow for a year).
 */
export async function getTrends(range: TrendRange, goals: Goals | null): Promise<Trends> {
  const [meals, items] = await Promise.all([localRepo.getMeals(), localRepo.getMealItems()]);

  // Day totals keyed by yyyy-MM-dd.
  const mealDay = new Map(meals.map((m) => [m.id, toDateKey(m.logged_at)]));
  const days = new Map<string, Day>();
  for (const m of meals) {
    const k = toDateKey(m.logged_at);
    const d = days.get(k) ?? { ...EMPTY };
    d.meals += 1;
    days.set(k, d);
  }
  for (const it of items) {
    const k = mealDay.get(it.meal_id);
    if (!k) continue;
    const d = days.get(k)!;
    d.calories += it.calories;
    d.protein_g += it.protein_g;
    d.carbs_g += it.carbs_g;
    d.fat_g += it.fat_g;
  }
  const dayOf = (k: string) => days.get(k) ?? EMPTY;

  const spec = TREND_RANGES.find((r) => r.value === range)!;
  const today = new Date();
  const keys: string[] = [];
  for (let i = spec.days - 1; i >= 0; i--) keys.push(toDateKey(subDays(today, i)));
  const prevKeys: string[] = [];
  for (let i = spec.days * 2 - 1; i >= spec.days; i--) prevKeys.push(toDateKey(subDays(today, i)));

  const logged = keys.filter((k) => dayOf(k).meals > 0);
  const prevLogged = prevKeys.filter((k) => dayOf(k).meals > 0);
  const sum = (ks: string[], f: (d: Day) => number) => ks.reduce((s, k) => s + f(dayOf(k)), 0);
  const avg = (ks: string[], f: (d: Day) => number) => (ks.length ? sum(ks, f) / ks.length : 0);

  // Buckets: days for week/month, weeks for 3 months, months for a year.
  const buckets: TrendBucket[] = [];
  const todayKey = toDateKey(today);
  const bucketFrom = (groupKeys: string[], key: string, label: string, title: string): TrendBucket => {
    const lg = groupKeys.filter((k) => dayOf(k).meals > 0);
    return {
      key,
      label,
      title,
      calories: avg(lg, (d) => d.calories),
      loggedDays: lg.length,
      isCurrent: groupKeys.includes(todayKey),
    };
  };

  if (range === 'week' || range === 'month') {
    keys.forEach((k, i) => {
      const d = parseISO(k);
      const label =
        range === 'week' ? format(d, 'EEEEE') : i % 5 === 4 || i === keys.length - 1 ? format(d, 'd') : '';
      buckets.push(bucketFrom([k], k, label, format(d, 'EEE d MMM')));
    });
  } else if (range === 'quarter') {
    let cursor = startOfWeek(parseISO(keys[0]!), { weekStartsOn: 1 });
    while (toDateKey(cursor) <= todayKey) {
      const wk: string[] = [];
      for (let i = 0; i < 7; i++) {
        const k = toDateKey(addDays(cursor, i));
        if (k >= keys[0]! && k <= todayKey) wk.push(k);
      }
      const idx = buckets.length;
      buckets.push(
        bucketFrom(
          wk,
          toDateKey(cursor),
          idx % 3 === 0 ? format(cursor, 'd MMM') : '',
          `Week of ${format(cursor, 'd MMM')}`,
        ),
      );
      cursor = addDays(cursor, 7);
    }
  } else {
    let cursor = startOfMonth(subMonths(today, 11));
    for (let m = 0; m < 12; m++) {
      const next = addMonths(cursor, 1);
      const mk = keys.filter((k) => {
        const d = parseISO(k);
        return d >= cursor && d < next;
      });
      buckets.push(bucketFrom(mk, toDateKey(cursor), format(cursor, 'MMMMM'), format(cursor, 'MMMM yyyy')));
      cursor = next;
    }
  }

  const heatmap: HeatCell[] = [];
  for (let i = 34; i >= 0; i--) {
    const k = toDateKey(subDays(today, i));
    heatmap.push({ date: k, level: onTargetLevel(dayOf(k).calories, goals?.calorie_goal) });
  }

  let longestStreak = 0;
  let run = 0;
  let prevDay: string | null = null;
  for (const k of [...days.keys()].filter((k) => days.get(k)!.meals > 0).sort()) {
    run = prevDay && toDateKey(addDays(parseISO(prevDay), 1)) === k ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
    prevDay = k;
  }

  // Top foods in range.
  const start = keys[0]!;
  const foodMap = new Map<string, TopFood>();
  for (const it of items) {
    const k = mealDay.get(it.meal_id);
    if (!k || k < start || k > todayKey) continue;
    const key = it.food_name.trim().toLowerCase();
    const f = foodMap.get(key);
    if (f) {
      f.times += 1;
      f.calories += it.calories;
      f.protein_g += it.protein_g;
      f.carbs_g += it.carbs_g;
      f.fat_g += it.fat_g;
    } else {
      foodMap.set(key, {
        name: it.food_name,
        times: 1,
        calories: it.calories,
        protein_g: it.protein_g,
        carbs_g: it.carbs_g,
        fat_g: it.fat_g,
      });
    }
  }

  return {
    range,
    startDate: start,
    endDate: todayKey,
    buckets,
    avgCalories: avg(logged, (d) => d.calories),
    prevAvgCalories: prevLogged.length ? avg(prevLogged, (d) => d.calories) : null,
    macros: {
      protein_g: avg(logged, (d) => d.protein_g),
      carbs_g: avg(logged, (d) => d.carbs_g),
      fat_g: avg(logged, (d) => d.fat_g),
    },
    daysLogged: logged.length,
    daysInRange: keys.length,
    daysOnTarget: keys.filter((k) => onTargetLevel(dayOf(k).calories, goals?.calorie_goal) >= 2).length,
    heatmap,
    topFoods: [...foodMap.values()]
      .sort((a, b) => b.times - a.times || b.calories - a.calories)
      .slice(0, 6),
    streak: await computeCurrentStreak(),
    longestStreak,
    heatLogged: heatmap.filter((c) => c.level > 0).length,
  };
}
