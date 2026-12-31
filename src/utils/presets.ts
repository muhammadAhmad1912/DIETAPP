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

/**
 * Presets the user adds are ordinary foods of their own (private, synced)
 * carrying this label as the brand.
 */
export const MY_PRESET = 'My preset';

export const isMyPreset = (f: Pick<Food, 'brand'>) => f.brand === MY_PRESET;

/** Home-made plates vary, so they step by half; eating out is whole items. */
export const stepForFood = (f: Pick<Food, 'id' | 'brand'>) =>
  f.id.startsWith(`${PREFIX}home-`) || isMyPreset(f) ? 0.5 : 1;

type FormKey = 'name' | 'grams' | 'calories' | 'protein' | 'carbs' | 'fat';

export interface PresetInput {
  name: string;
  serving_size_g: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

/** Checks the "Add a preset" form; `values` is null until it can be saved. */
export function parsePresetForm(form: Record<FormKey, string>): {
  values: PresetInput | null;
  errors: Partial<Record<FormKey, string>>;
  /** Calories worked out from the macros, when none were typed. */
  fromMacros: number;
} {
  const errors: Partial<Record<FormKey, string>> = {};
  const read = (key: FormKey, max: number) => {
    const text = form[key].trim().replace(',', '.');
    if (!text) return null;
    const n = Number(text);
    if (!Number.isFinite(n) || n < 0) errors[key] = 'Use a number';
    else if (n > max) errors[key] = `Max ${max}`;
    else return Math.round(n * 10) / 10;
    return null;
  };
  const name = form.name.trim();
  if (!name) errors.name = 'Give it a name';
  const protein = read('protein', 1000) ?? 0;
  const carbs = read('carbs', 1000) ?? 0;
  const fat = read('fat', 1000) ?? 0;
  const typed = read('calories', 10000);
  const grams = read('grams', 5000);
  if (grams === 0) errors.grams = 'More than 0';
  const fromMacros = Math.round(4 * protein + 4 * carbs + 9 * fat);
  const calories = typed ?? fromMacros;
  if (typed == null && !errors.calories && !fromMacros) errors.calories = 'Needed';
  const values = Object.keys(errors).length
    ? null
    : {
        name,
        serving_size_g: grams ?? 100,
        calories,
        protein_g: protein,
        carbs_g: carbs,
        fat_g: fat,
      };
  return { values, errors, fromMacros };
}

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

/**
 * A few home-made ideas that fit what's left today; a new mix each day that
 * leans towards the food you like, and to protein when you still need it.
 */
export function presetIdeas(
  presets: PresetMeal[],
  opts: {
    meal: MealType;
    remainingKcal: number | null;
    dateKey: string;
    skip: Food[];
    limit: number;
    /** Cuisine → how much of it you eat (0–1). */
    taste?: Map<string, number>;
    wantProtein?: boolean;
  },
): PresetMeal[] {
  const { meal, remainingKcal, dateKey, skip, limit, taste, wantProtein } = opts;
  if (limit <= 0 || (remainingKcal != null && remainingKcal <= 0)) return [];
  return presets
    .filter(
      (p) =>
        p.kind === 'home' &&
        p.meals.includes(meal) &&
        (remainingKcal == null || p.calories <= remainingKcal) &&
        !skip.some((f) => lower(f.name) === lower(p.name)),
    )
    .map((p) => ({
      p,
      score:
        hash(`${dateKey}:${p.id}`) / 2 ** 32 +
        0.5 * (taste?.get(p.cuisine) ?? 0) +
        (wantProtein && p.calories > 0 ? Math.min(0.6, (p.protein_g * 4) / p.calories) : 0),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.p);
}
