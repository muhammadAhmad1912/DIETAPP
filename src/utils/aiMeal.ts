import type { Food } from '@/types/models';
import { isMyPreset, presetToFood, type PresetMeal } from '@/utils/presets';

/** One food the AI found; every number is for ONE unit (one egg, one plate). */
export interface AiItem {
  name: string;
  brand: string | null;
  count: number;
  unit_g: number;
  /** A weight was typed ("150 g rice"), so it is used as is. */
  weighed: boolean;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

const PREFIX = 'ai-';
/** An AI estimate that isn't saved to your foods yet. */
export const isAiId = (id: string) => id.startsWith(PREFIX);
export const isAiFood = (f: Pick<Food, 'source'>) => f.source === 'ai';

const FILLER = new Set(['a', 'an', 'the', 'of', 'with', 'and', 'homemade', 'home', 'made', 'plain', 'cooked', 'fresh']);

function singular(w: string): string {
  let s = w;
  if (s.length > 3) {
    if (/(ch|sh|x|o|ss)es$/.test(s)) s = s.slice(0, -2);
    else if (s.endsWith('s') && !s.endsWith('ss')) s = s.slice(0, -1);
  }
  return s.endsWith('ie') ? `${s.slice(0, -2)}y` : s;
}

/** Same words in any order: "Boiled eggs" and "egg, boiled" are one dish. */
export function dishKey(...parts: Array<string | null | undefined>): string {
  const words = parts
    .filter(Boolean)
    .join(' ')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’.]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !FILLER.has(w))
    .map(singular);
  return [...new Set(words)].sort().join(' ');
}

const brandOf = (f: Pick<Food, 'brand'>) => (isMyPreset(f) ? null : f.brand);

/** Your own number for this dish, if you have one: exact dish only, never a near miss. */
function findFood(item: AiItem, foods: Food[]): Food | undefined {
  const name = dishKey(item.name);
  if (!name) return undefined;
  const full = dishKey(item.name, item.brand);
  const usable = foods.filter((f) => f.serving_size_g > 0 && (f.calories > 0 || item.calories <= 5));
  if (item.brand) {
    return usable.find((f) => dishKey(f.name, brandOf(f)) === full);
  }
  return (
    usable.find((f) => !brandOf(f) && dishKey(f.name) === name) ??
    usable.find((f) => dishKey(f.name) === name || dishKey(f.name, brandOf(f)) === name)
  );
}

function findPreset(item: AiItem, presets: PresetMeal[]): Food | undefined {
  const home = findFood(item, presets.filter((p) => p.kind === 'home').map(presetToFood));
  if (home) return home;
  const outside = presets.filter((p) => p.kind === 'outside').map(presetToFood);
  if (item.brand) return findFood(item, outside);
  // "Big Mac" can only be one thing; "chicken biryani" could be from anywhere.
  const same = outside.filter(
    (f) => dishKey(f.name) === dishKey(item.name) || dishKey(f.name, f.brand) === dishKey(item.name),
  );
  return same.length === 1 ? same[0] : undefined;
}

function toFood(item: AiItem): Food {
  return {
    id: `${PREFIX}${dishKey(item.name, item.brand) || item.name}-${item.unit_g}-${item.calories}`,
    name: item.name,
    brand: item.brand,
    barcode: null,
    serving_size_g: item.unit_g,
    calories: item.calories,
    protein_g: item.protein_g,
    carbs_g: item.carbs_g,
    fat_g: item.fat_g,
    fiber_g: null,
    source: 'ai',
    is_favorite: false,
    last_used_at: null,
    image_url: null,
    created_at: '',
    updated_at: '',
  };
}

/** "2 parathas": your paratha's own size when it is about the same thing, else the AI's. */
function gramsFor(item: AiItem, food: Food): number {
  const ratio = food.serving_size_g / item.unit_g;
  const unit = !item.weighed && ratio >= 0.5 && ratio <= 2 ? food.serving_size_g : item.unit_g;
  return Math.max(1, Math.round(item.count * unit));
}

/** Uses your foods first, then the pantry, then presets; the AI's guess only if none match. */
export function matchAiItems(
  items: AiItem[],
  sources: { mine: Food[]; pantry: Food[]; presets: PresetMeal[] },
): { food: Food; grams: number }[] {
  return items.map((item) => {
    const food =
      findFood(item, sources.mine) ??
      findFood(item, sources.pantry) ??
      findPreset(item, sources.presets) ??
      toFood(item);
    return { food, grams: gramsFor(item, food) };
  });
}

/** Reads like a meal ("2 eggs and chai"), not like looking up one food ("egg"). */
export function looksLikeMeal(text: string): boolean {
  const t = text.trim();
  if (t.length < 3) return false;
  // Spoken meals come out as words: "two eggs", "half a plate of rice".
  if (/\b(one|two|three|four|five|six|seven|eight|nine|ten|half|ek|teen|aadha)\b/i.test(t)) return true;
  return /[,+&]|\band\b|\bwith\b|\baur\b/i.test(t) || /\d/.test(t) || t.split(/\s+/).length >= 4;
}
