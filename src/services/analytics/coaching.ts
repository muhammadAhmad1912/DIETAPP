import { subDays } from 'date-fns';
import { localRepo } from '@/services/local/repository';
import { expiryState } from '@/services/pantry/expiry';
import { fetchInventory } from '@/services/supabase/inventory';
import type { Goals } from '@/types/models';
import { coachTips, weeklyRecap, type CoachDay, type WeeklyRecap } from '@/utils/coaching';
import { toDateKey } from '@/utils/dates';
import { inventoryToFood } from '@/utils/foodHelpers';
import type { EatenFood } from '@/utils/months';
import { buildWeightSeries } from '@/utils/weightTrend';

export type Coaching = {
  today: string;
  /** Every day with a meal or water, oldest → newest. */
  days: CoachDay[];
  recap: WeeklyRecap;
  tips: string[];
};

/** Every day with a meal or water, oldest → newest, and each food eaten. */
export async function loadDays(): Promise<{ days: CoachDay[]; eaten: EatenFood[] }> {
  const [meals, items, water] = await Promise.all([
    localRepo.getMeals(),
    localRepo.getMealItems(),
    localRepo.getWaterLogs(),
  ]);
  const eaten: EatenFood[] = [];

  const byDate = new Map<string, CoachDay>();
  const dayFor = (date: string) => {
    let d = byDate.get(date);
    if (!d) {
      d = { date, calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, meals: 0, water_ml: 0, byMeal: {} };
      byDate.set(date, d);
    }
    return d;
  };

  const mealById = new Map(meals.map((m) => [m.id, { type: m.meal_type, date: toDateKey(m.logged_at) }]));
  for (const m of mealById.values()) dayFor(m.date).meals += 1;
  for (const it of items) {
    const m = mealById.get(it.meal_id);
    if (!m) continue;
    eaten.push({ date: m.date, name: it.food_name });
    const d = dayFor(m.date);
    d.calories += it.calories;
    d.protein_g += it.protein_g;
    d.carbs_g += it.carbs_g;
    d.fat_g += it.fat_g;
    const part = (d.byMeal[m.type] ??= { calories: 0, protein_g: 0 });
    part.calories += it.calories;
    part.protein_g += it.protein_g;
  }
  for (const w of water) dayFor(toDateKey(w.logged_at)).water_ml += w.amount_ml;

  return { days: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)), eaten };
}

/** Reads the logs on this phone, so it works with no internet. */
export async function getCoaching(goals: Goals | null, waterGoalMl: number): Promise<Coaching> {
  const [{ days }, weights, foods, pantry] = await Promise.all([
    loadDays(),
    localRepo.getWeightLogs(),
    localRepo.getFoods(),
    fetchInventory(),
  ]);
  const now = new Date();
  const today = toDateKey(now);
  const recently = subDays(now, 60).getTime();

  return {
    today,
    days,
    recap: weeklyRecap(days, buildWeightSeries(weights, 400), goals, waterGoalMl, today),
    tips: coachTips({
      days,
      goals,
      waterGoalMl,
      today,
      pantry: pantry
        .filter((i) => Number(i.quantity) > 0 && expiryState(i.expiry_date) !== 'expired')
        .map(inventoryToFood),
      usual: foods.filter((f) => f.last_used_at && Date.parse(f.last_used_at) >= recently),
    }),
  };
}
