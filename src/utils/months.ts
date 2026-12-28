import { format, parseISO } from 'date-fns';
import type { CoachDay } from '@/utils/coaching';
import type { WeightPoint } from '@/utils/weightTrend';

export type MonthSummary = {
  /** First day of the month, yyyy-MM-01. */
  month: string;
  days_logged: number;
  avg_calories: number | null;
  avg_protein_g: number | null;
  avg_carbs_g: number | null;
  avg_fat_g: number | null;
  avg_water_ml: number | null;
  weight_start_kg: number | null;
  weight_end_kg: number | null;
  top_foods: { name: string; times: number }[];
};

export type EatenFood = { date: string; name: string };

const monthOf = (date: string) => `${date.slice(0, 7)}-01`;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Months worked out from the daily logs on this phone; today isn't finished, so it's left out. */
export function monthsFromLogs(
  days: CoachDay[],
  weights: WeightPoint[],
  eaten: EatenFood[],
  today: string,
): MonthSummary[] {
  const months = new Set([
    ...days.filter((d) => d.date < today).map((d) => monthOf(d.date)),
    ...weights.map((w) => monthOf(w.date)),
  ]);
  return [...months].map((month) => {
    const mine = days.filter((d) => d.date < today && monthOf(d.date) === month);
    const food = mine.filter((d) => d.meals > 0);
    const kg = weights.filter((w) => monthOf(w.date) === month);
    const times = new Map<string, { name: string; times: number }>();
    for (const e of eaten) {
      if (monthOf(e.date) !== month) continue;
      const k = e.name.trim().toLowerCase();
      const f = times.get(k);
      if (f) f.times += 1;
      else times.set(k, { name: e.name.trim(), times: 1 });
    }
    return {
      month,
      days_logged: food.length,
      avg_calories: avg(food.map((d) => d.calories)),
      avg_protein_g: avg(food.map((d) => d.protein_g)),
      avg_carbs_g: avg(food.map((d) => d.carbs_g)),
      avg_fat_g: avg(food.map((d) => d.fat_g)),
      avg_water_ml: avg(mine.filter((d) => d.water_ml > 0).map((d) => d.water_ml)),
      weight_start_kg: kg[0]?.value ?? null,
      weight_end_kg: kg.at(-1)?.value ?? null,
      top_foods: [...times.values()].sort((a, b) => b.times - a.times).slice(0, 5),
    };
  });
}

/** Newest first. Condensed months from the account win over leftovers on the phone. */
export function mergeMonths(local: MonthSummary[], condensed: MonthSummary[]): MonthSummary[] {
  const byMonth = new Map(local.map((m) => [m.month, m]));
  for (const m of condensed) byMonth.set(m.month, m);
  return [...byMonth.values()]
    .filter((m) => m.days_logged > 0 || m.weight_end_kg != null || m.avg_water_ml != null)
    .sort((a, b) => b.month.localeCompare(a.month));
}

export const monthLabel = (month: string) => format(parseISO(month), 'MMMM yyyy');

/** "80.2 → 79.4 kg", or one number when it didn't change. */
export function weightText(m: MonthSummary): string | null {
  if (m.weight_end_kg == null) return null;
  const end = m.weight_end_kg.toFixed(1);
  const start = m.weight_start_kg?.toFixed(1);
  return start && start !== end ? `${start} → ${end} kg` : `${end} kg`;
}
