import type { Food } from '@/types/models';

/** Minimal inventory / pantry shape needed to map into Food. */
export type InventoryLike = {
  id: string;
  name: string;
  brand: string | null;
  barcode: string | null;
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  serving_size_g: number | null;
  image_url?: string | null;
};

/** Map an inventory item into a Food usable for meal logging / search. */
export function inventoryToFood(item: InventoryLike): Food {
  const now = new Date().toISOString();
  return {
    id: `inv-${item.id}`,
    name: item.name,
    brand: item.brand,
    barcode: item.barcode,
    serving_size_g: item.serving_size_g ?? 100,
    calories: item.calories ?? 0,
    protein_g: item.protein_g ?? 0,
    carbs_g: item.carbs_g ?? 0,
    fat_g: item.fat_g ?? 0,
    fiber_g: null,
    source: 'custom',
    is_favorite: false,
    last_used_at: null,
    image_url: item.image_url ?? null,
    created_at: now,
    updated_at: now,
  };
}

/** Mark a food as favorite when it matches any saved favorite. */
export function withFavoriteFlag(food: Food, favorites: Food[]): Food {
  if (food.is_favorite) return food;
  const matched = favorites.some(
    (f) =>
      f.id === food.id ||
      (food.barcode != null &&
        food.barcode.length > 0 &&
        f.barcode === food.barcode) ||
      f.name.toLowerCase() === food.name.toLowerCase(),
  );
  return matched ? { ...food, is_favorite: true } : food;
}

/** True when an inventory food is already represented in the catalog results. */
export function isDuplicateFood(candidate: Food, existing: Food[]): boolean {
  return existing.some(
    (f) =>
      (f.barcode &&
        candidate.barcode &&
        f.barcode.length > 0 &&
        f.barcode === candidate.barcode) ||
      f.name.toLowerCase() === candidate.name.toLowerCase(),
  );
}

/** Safe serving step in grams (avoids divide-by-zero). */
export function servingStepG(servingSizeG: number): number {
  return servingSizeG > 0 ? servingSizeG : 100;
}
