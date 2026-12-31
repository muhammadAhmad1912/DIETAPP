/**
 * What to put first when logging a meal, learned from the user's own logs.
 * Fixed rules on the phone: no AI and nothing leaves the device.
 */
import { format, parseISO } from 'date-fns';
import type { InventoryItem } from '@/types/database';
import type { Food, Meal, MealItem, MealType } from '@/types/models';
import { inventoryToFood } from '@/utils/foodHelpers';
import { scaleByGrams } from '@/utils/nutrition';
import type { PresetMeal } from '@/utils/presets';

export interface SmartPick {
  food: Food;
  grams: number;
  /** Short, shown on the card: "Use it by tomorrow". */
  reason: string | null;
  /** Your own copy, when the pantry's one is offered instead. */
  ownId: string | null;
}

export interface Budget {
  calories: number;
  protein_g: number;
  /** Share of calories the goals want from protein. */
  proteinShare: number;
}

type History = { meals: Meal[]; items: MealItem[]; foods: Food[] };

/** Old habits fade: a month ago counts half as much as today. */
const HALF_LIFE_DAYS = 30;
const MEMORY_DAYS = 180;
const MAX_EXPIRING = 2;

const norm = (s: string) => s.trim().toLowerCase();
const two = (n: number) => String(n).padStart(2, '0');
/** Local day of a timestamp; by hand because it runs once per logged meal. */
const dayOf = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};
/** Whole days since 1970 for a yyyy-MM-dd day. */
const dayNumber = (day: string) =>
  Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))) / 86_400_000;
const age = (day: string, today: string) => dayNumber(today) - dayNumber(day);

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** One name per food, even if it was renamed after some meals were logged. */
function nameIndex(foods: Food[]) {
  const byId = new Map(foods.map((f) => [f.id, f]));
  const byName = new Map(foods.map((f) => [norm(f.name), f]));
  return {
    keyOf: (it: MealItem) => norm((it.food_id && byId.get(it.food_id)?.name) || it.food_name),
    find: (key: string) => byName.get(key),
  };
}

/** True when what's left today needs more protein than a normal meal gives. */
export function needsProtein(b: Budget | null): boolean {
  if (!b || b.calories < 150 || b.protein_g < 15) return false;
  return (b.protein_g * 4) / b.calories > b.proteinShare * 1.15;
}

const isProteinRich = (n: { calories: number; protein_g: number }) =>
  n.protein_g >= 10 && n.calories > 0 && (n.protein_g * 4) / n.calories >= 0.22;

/** In stock, not past its date, and with calories, so it can be logged. */
const usable = (p: InventoryItem, today: string) =>
  Number(p.quantity) > 0 &&
  p.calories != null &&
  (!p.expiry_date || p.expiry_date.slice(0, 10) >= today);

function pantryPortion(p: InventoryItem): number {
  const piece = p.unit_size_g ?? 0;
  return piece >= 10 && piece <= 350 ? piece : p.serving_size_g || 100;
}

function useBy(days: number): string {
  if (days <= 0) return 'Use it today';
  return days === 1 ? 'Use it by tomorrow' : `Use it within ${days} days`;
}

export function smartPicks(
  input: History & {
    mealType: MealType;
    pantry: InventoryItem[];
    budget: Budget | null;
    /** Day being logged, yyyy-MM-dd. */
    day: string;
    limit: number;
  },
): SmartPick[] {
  const { mealType, meals, items, foods, pantry, budget, day, limit } = input;
  const names = nameIndex(foods);
  const mealById = new Map(
    meals
      .map((m) => ({ id: m.id, type: m.meal_type, day: dayOf(m.logged_at) }))
      .filter((m) => m.day <= day && age(m.day, day) <= MEMORY_DAYS)
      .map((m) => [m.id, m]),
  );

  type Habit = { weight: number; grams: number[]; days: Set<string>; today: boolean };
  const habits = new Map<string, Habit>();
  for (const it of items) {
    const m = mealById.get(it.meal_id);
    if (!m || !(it.serving_size_g > 0)) continue;
    const key = names.keyOf(it);
    const h = habits.get(key) ?? { weight: 0, grams: [], days: new Set<string>(), today: false };
    habits.set(key, h);
    if (m.day === day) h.today = true;
    if (m.type !== mealType) continue;
    h.weight += 0.5 ** (age(m.day, day) / HALF_LIFE_DAYS);
    h.grams.push(it.serving_size_g);
    h.days.add(m.day);
  }
  const strongest = Math.max(0, ...[...habits.values()].map((h) => h.weight));

  const stock = new Map(pantry.filter((p) => usable(p, day)).map((p) => [norm(p.name), p]));
  const weekday = parseISO(day).getDay();
  const wantProtein = needsProtein(budget);

  const scored: Array<SmartPick & { score: number; expiring: boolean }> = [];
  for (const key of new Set([...habits.keys(), ...stock.keys()])) {
    const h = habits.get(key);
    const p = stock.get(key);
    const usual = h != null && h.days.size > 0;
    const left = p?.expiry_date ? -age(p.expiry_date.slice(0, 10), day) : null;
    const expiring = left != null && left <= 3;
    // Pantry food you never have at this meal shows only when it's about to go off.
    if (!usual && !expiring) continue;
    const own = names.find(key);
    const food = p ? inventoryToFood(p) : own;
    if (!food) continue;
    const grams = Math.max(1, Math.round(usual ? median(h.grams) : pantryPortion(p!)));
    const n = scaleByGrams(food, grams);

    const sameWeekday = usual ? [...h.days].filter((d) => parseISO(d).getDay() === weekday) : [];
    const weekly =
      usual &&
      sameWeekday.length >= 3 &&
      sameWeekday.length / h.days.size >= 0.5 &&
      sameWeekday.some((d) => d !== day && age(d, day) <= 21);
    const protein = wantProtein && isProteinRich(n);

    let score = usual && strongest > 0 ? h.weight / strongest : 0;
    if (expiring) score += left! <= 1 ? 0.6 : 0.4;
    if (weekly) score += 0.5;
    if (protein) score += 0.2 + 0.2 * Math.min(1, n.protein_g / 30);
    if (p) score += 0.1;
    if (budget && n.calories > Math.max(0, budget.calories)) score -= 0.6;
    if (h?.today) score -= 0.3;

    const reason = expiring
      ? useBy(left!)
      : weekly
        ? `Your ${format(parseISO(day), 'EEEE')} usual`
        : protein
          ? 'Helps your protein today'
          : p
            ? 'In your pantry'
            : usual && h.days.size >= 3
              ? 'One of your usuals'
              : null;
    scored.push({ food, grams, reason, ownId: p ? own?.id ?? null : null, score, expiring: expiring && !usual });
  }

  scored.sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name));
  let extra = 0;
  return scored
    .filter((s) => !s.expiring || ++extra <= MAX_EXPIRING)
    .slice(0, limit)
    .map(({ food, grams, reason, ownId }) => ({ food, grams, reason, ownId }));
}

/** Each recent meal as food → grams. Worked out once, then reused by `goesWith`. */
export function mealSets({ meals, items, foods }: History, day: string): Map<string, number>[] {
  const names = nameIndex(foods);
  const recent = new Set(
    meals.filter((m) => age(dayOf(m.logged_at), day) <= MEMORY_DAYS).map((m) => m.id),
  );
  const byMeal = new Map<string, Map<string, number>>();
  for (const it of items) {
    if (!recent.has(it.meal_id) || !(it.serving_size_g > 0)) continue;
    const m = byMeal.get(it.meal_id) ?? new Map<string, number>();
    m.set(names.keyOf(it), it.serving_size_g);
    byMeal.set(it.meal_id, m);
  }
  return [...byMeal.values()];
}

/** Foods you usually have together with what's already in the basket. */
export function goesWith(input: {
  sets: Map<string, number>[];
  foods: Food[];
  /** Names of the foods in the basket. */
  basket: string[];
  pantry: InventoryItem[];
  day: string;
  limit?: number;
}): SmartPick[] {
  const { sets, foods, basket, pantry, day, limit = 3 } = input;
  if (!basket.length || !sets.length) return [];
  const names = nameIndex(foods);
  const inBasket = new Set(basket.map(norm));
  const stock = new Map(pantry.filter((p) => usable(p, day)).map((p) => [norm(p.name), p]));
  const best = new Map<string, SmartPick & { share: number }>();
  for (const key of inBasket) {
    const having = sets.filter((m) => m.has(key));
    const together = new Map<string, number[]>();
    for (const m of having) {
      for (const [other, grams] of m) {
        if (!inBasket.has(other)) together.set(other, [...(together.get(other) ?? []), grams]);
      }
    }
    for (const [other, grams] of together) {
      const share = grams.length / having.length;
      if (grams.length < 2 || share < 0.3 || share <= (best.get(other)?.share ?? 0)) continue;
      const p = stock.get(other);
      const own = names.find(other);
      const food = p ? inventoryToFood(p) : own;
      if (!food) continue;
      best.set(other, {
        food,
        grams: Math.max(1, Math.round(median(grams))),
        reason: `Together ${grams.length} of ${having.length} times`,
        ownId: p ? own?.id ?? null : null,
        share,
      });
    }
  }
  return [...best.values()]
    .sort((a, b) => b.share - a.share || a.food.name.localeCompare(b.food.name))
    .slice(0, limit)
    .map(({ share: _share, ...pick }) => pick);
}

/** How much you eat of each cuisine (0–1), from library meals you logged. */
export function cuisineTaste(items: MealItem[], presets: PresetMeal[]): Map<string, number> {
  const cuisine = new Map(presets.map((p) => [norm(p.name), p.cuisine]));
  const counts = new Map<string, number>();
  for (const it of items) {
    const c = cuisine.get(norm(it.food_name));
    if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  const top = Math.max(1, ...counts.values());
  return new Map([...counts].map(([c, n]) => [c, n / top]));
}
