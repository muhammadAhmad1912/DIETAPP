import { cacheGet, cacheSet } from '@/services/storage/cache';
import { StorageKeys } from '@/services/storage/keys';
import type { MealType, SavedMeal, SavedMealItem } from '@/types/models';
import { createId } from '@/utils/dates';
import { cleanSavedItems } from '@/utils/savedMeals';

/** Meals saved to log again; kept on the phone and synced like everything else. */
export async function getSavedMeals(): Promise<SavedMeal[]> {
  return (await cacheGet<SavedMeal[]>(StorageKeys.SAVED_MEALS)) ?? [];
}

export async function saveSavedMeal(input: {
  id?: string;
  name: string;
  meal_type: MealType;
  items: SavedMealItem[];
}): Promise<void> {
  const all = await getSavedMeals();
  const now = new Date().toISOString();
  const old = all.find((m) => m.id === input.id);
  const next: SavedMeal = {
    id: old?.id ?? createId(),
    name: input.name.trim().slice(0, 80) || 'My meal',
    meal_type: input.meal_type,
    items: cleanSavedItems(input.items),
    created_at: old?.created_at ?? now,
    updated_at: now,
  };
  if (!next.items.length) throw new Error('Nothing to save');
  await cacheSet(
    StorageKeys.SAVED_MEALS,
    old ? all.map((m) => (m.id === old.id ? next : m)) : [next, ...all],
  );
}

export async function deleteSavedMeal(id: string): Promise<void> {
  await cacheSet(StorageKeys.SAVED_MEALS, (await getSavedMeals()).filter((m) => m.id !== id));
}
