import type { Food, MealType, SavedMeal, SavedMealItem } from '@/types/models';
import { toUuid } from '@/utils/uuid';

const SAVED = 'saved-';
/** Foods from a saved meal whose original food no longer exists. */
export const isSavedOnlyId = (id: string) => id.startsWith(SAVED);

const n = (v: unknown) => Math.max(0, Math.round((Number(v) || 0) * 10) / 10);

/** Fixed key order and rounding, so the sync can compare phone and server copies. */
export function cleanSavedItems(items: unknown): SavedMealItem[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter((i) => i && Number(i.grams) > 0)
    .slice(0, 60)
    .map((i) => ({
      food_id: i.food_id ? toUuid(String(i.food_id)) : null,
      food_name: String(i.food_name || 'Food'),
      brand: i.brand ? String(i.brand) : null,
      grams: n(i.grams),
      serving_size_g: n(i.serving_size_g) || 100,
      calories: n(i.calories),
      protein_g: n(i.protein_g),
      carbs_g: n(i.carbs_g),
      fat_g: n(i.fat_g),
    }));
}

export const savedMealCalories = (m: SavedMeal) => m.items.reduce((s, i) => s + i.calories, 0);

/** Back to foods and grams, linked to the user's own food when it still exists. */
export function savedMealEntries(meal: SavedMeal, foods: Food[]): { food: Food; grams: number }[] {
  return meal.items.map((it, i) => {
    const own = it.food_id ? foods.find((f) => toUuid(f.id) === it.food_id) : undefined;
    const k = it.serving_size_g / it.grams;
    return {
      grams: it.grams,
      food: {
        id: own?.id ?? `${SAVED}${meal.id}-${i}`,
        name: it.food_name,
        brand: it.brand,
        barcode: own?.barcode ?? null,
        serving_size_g: it.serving_size_g,
        calories: it.calories * k,
        protein_g: it.protein_g * k,
        carbs_g: it.carbs_g * k,
        fat_g: it.fat_g * k,
        fiber_g: null,
        source: 'custom',
        is_favorite: own?.is_favorite ?? false,
        last_used_at: null,
        image_url: own?.image_url ?? null,
        created_at: '',
        updated_at: '',
      },
    };
  });
}

/** Saved from this kind of meal first, then A–Z. */
export function sortSavedMeals(meals: SavedMeal[], type: MealType): SavedMeal[] {
  return [...meals].sort(
    (a, b) =>
      Number(b.meal_type === type) - Number(a.meal_type === type) || a.name.localeCompare(b.name),
  );
}
