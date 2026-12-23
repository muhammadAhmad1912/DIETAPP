import type { Food, MealType } from '@/types/models';

/** One ready-made meal from the shared library (read-only for everyone). */
export interface PresetMeal {
  id: string;
  kind: 'home' | 'outside';
  cuisine: string;
  chain: string | null;
  name: string;
  meals: string[];
  /** "1 plate", "6 pieces"… */
  serving: string;
  serving_size_g: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number | null;
  ingredients: string[];
  /** 'official_uae' = the chain's own UAE numbers; everything else is approximate. */
  confidence: 'official_uae' | 'estimate';
}

const PREFIX = 'preset-';

export const isPresetId = (id: string) => id.startsWith(PREFIX);

/** Home-made plates vary, so they step by half; eating out is whole items. */
export const stepForFood = (id: string) => (id.startsWith(`${PREFIX}home-`) ? 0.5 : 1);

export function presetToFood(p: PresetMeal): Food {
  return {
    id: PREFIX + p.id,
    name: p.name,
    brand: p.chain,
    barcode: null,
    serving_size_g: p.serving_size_g,
    calories: p.calories,
    protein_g: p.protein_g,
    carbs_g: p.carbs_g,
    fat_g: p.fat_g,
    fiber_g: p.fiber_g,
    source: 'local',
    is_favorite: false,
    last_used_at: null,
    image_url: null,
    created_at: '',
    updated_at: '',
  };
}

/** "KFC · 1 sandwich · ~513 kcal" (~ marks an estimate). */
export function presetDetail(p: PresetMeal): string {
  const kcal = `${p.confidence === 'estimate' ? '~' : ''}${Math.round(p.calories)} kcal`;
  return [p.chain, p.serving, kcal].filter(Boolean).join(' · ');
}

const lower = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();

/** Same dish from the same place ("Butter chicken" at home is not Gazebo's). */
export function sameDish(a: Pick<Food, 'name' | 'brand'>, b: Pick<Food, 'name' | 'brand'>): boolean {
  return lower(a.name) === lower(b.name) && lower(a.brand) === lower(b.brand);
}

/** Lowercase, no punctuation, so "mcdonalds" finds "McDonald's". */
const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Every typed word must appear in the name, chain or cuisine; name matches first. */
export function searchPresets(presets: PresetMeal[], query: string): PresetMeal[] {
  const words = plain(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  const hits: Array<{ p: PresetMeal; score: number; i: number }> = [];
  presets.forEach((p, i) => {
    const name = plain(p.name);
    const all = `${name} ${plain(p.chain ?? '')} ${plain(p.cuisine)}`;
    if (!words.every((w) => all.includes(w))) return;
    const score = name.startsWith(words[0]!) ? 0 : words.some((w) => name.includes(w)) ? 1 : 2;
    hits.push({ p, score, i });
  });
  return hits.sort((a, b) => a.score - b.score || a.i - b.i).map((h) => h.p);
}

/** Meals that suit the meal being logged come first; order is otherwise kept. */
export function byMealFit(presets: PresetMeal[], meal: MealType): PresetMeal[] {
  return [
    ...presets.filter((p) => p.meals.includes(meal)),
    ...presets.filter((p) => !p.meals.includes(meal)),
  ];
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A few home-made ideas that fit what's left today; a new mix each day. */
export function presetIdeas(
  presets: PresetMeal[],
  opts: { meal: MealType; remainingKcal: number | null; dateKey: string; skip: Food[]; limit: number },
): PresetMeal[] {
  const { meal, remainingKcal, dateKey, skip, limit } = opts;
  if (limit <= 0 || (remainingKcal != null && remainingKcal <= 0)) return [];
  return presets
    .filter(
      (p) =>
        p.kind === 'home' &&
        p.meals.includes(meal) &&
        (remainingKcal == null || p.calories <= remainingKcal) &&
        !skip.some((f) => lower(f.name) === lower(p.name)),
    )
    .map((p) => ({ p, h: hash(`${dateKey}:${p.id}`) }))
    .sort((a, b) => a.h - b.h)
    .slice(0, limit)
    .map((x) => x.p);
}
