import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type {
  DailyTotals,
  Food,
  FoodSuggestion,
  Goals,
  MealType,
  MealWithItems,
  Profile,
  SavedMeal,
  WeightLog,
} from '@/types/models';
import { subscribeRemoteChanges } from '@/services/sync/engine';
import { useInventory } from '@/contexts/InventoryContext';
import { promptLowStock } from '@/services/pantry/lowStock';
import {
  fetchInventory,
  matchPantryItem,
  returnToPantry,
  takeFromPantry,
} from '@/services/supabase/inventory';
import { localRepo } from '@/services/local/repository';
import { isRestaurant } from '@/services/presets/presets';
import { isAiId } from '@/utils/aiMeal';
import { isMyPreset, isPresetId, MY_PRESET, type PresetInput } from '@/utils/presets';
import {
  deleteSavedMeal as removeSavedMeal,
  getSavedMeals,
  saveSavedMeal as storeSavedMeal,
} from '@/services/savedMeals/savedMeals';
import { toDateKey } from '@/utils/dates';
import { WATER_INCREMENT_ML } from '@/constants/config';

interface AppDataContextValue {
  ready: boolean;
  profile: Profile | null;
  goals: Goals | null;
  today: DailyTotals | null;
  favorites: Food[];
  recentFoods: Food[];
  /** Presets the user added, A–Z. */
  myPresets: Food[];
  savePreset: (input: PresetInput & { id?: string }) => Promise<Food>;
  deleteFood: (foodId: string) => Promise<void>;
  savedMeals: SavedMeal[];
  saveSavedMeal: typeof storeSavedMeal;
  deleteSavedMeal: typeof removeSavedMeal;
  weightLogs: WeightLog[];
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  refresh: () => Promise<void>;
  completeOnboarding: Parameters<typeof localRepo.completeOnboarding>[0] extends infer T
    ? (input: T) => Promise<void>
    : never;
  addMeal: (input: {
    name: string;
    meal_type: MealType;
    logged_at?: string;
    notes?: string | null;
    items: Array<{
      food_id: string | null;
      food_name: string;
      servings: number;
      serving_size_g: number;
      calories: number;
      protein_g: number;
      carbs_g: number;
      fat_g: number;
      /** Set when the food was picked from the pantry list. */
      pantry_item_id?: string | null;
    }>;
  }) => Promise<MealWithItems>;
  deleteMeal: (mealId: string) => Promise<void>;
  addWater: (amount?: number) => Promise<void>;
  /** Removes up to `amount` ml from today's water (newest first). Returns ml removed. */
  removeWater: (amount: number) => Promise<number>;
  addWeight: (kg: number, notes?: string) => Promise<void>;
  toggleFavorite: (foodId: string) => Promise<void>;
  /** Favorite/unfavorite any food (upserts inventory-sourced foods into the catalog first). */
  toggleFavoriteFood: (food: Food) => Promise<void>;
  searchFoods: (query: string) => Promise<Food[]>;
  getSuggestedFoods: (
    mealType: MealType,
    limit?: number,
  ) => Promise<FoodSuggestion[]>;
  upsertFood: typeof localRepo.upsertFood;
  updateGoals: (goals: Partial<Goals>) => Promise<void>;
  updateWaterGoal: (ml: number) => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [goals, setGoals] = useState<Goals | null>(null);
  const [today, setToday] = useState<DailyTotals | null>(null);
  const [favorites, setFavorites] = useState<Food[]>([]);
  const [recentFoods, setRecentFoods] = useState<Food[]>([]);
  const [myPresets, setMyPresets] = useState<Food[]>([]);
  const [savedMeals, setSavedMeals] = useState<SavedMeal[]>([]);
  const [weightLogs, setWeightLogs] = useState<WeightLog[]>([]);
  const [selectedDate, setSelectedDate] = useState(toDateKey());

  const refresh = useCallback(async () => {
    const [p, g, totals, favs, recent, weights, foods, saved] = await Promise.all([
      localRepo.getProfile(),
      localRepo.getGoals(),
      localRepo.getDailyTotals(selectedDate),
      localRepo.getFavorites(),
      localRepo.getRecentFoods(),
      localRepo.getWeightLogs(),
      localRepo.getFoods(),
      getSavedMeals(),
    ]);
    setProfile(p);
    setGoals(g);
    setToday(totals);
    setFavorites(favs);
    setRecentFoods(recent);
    setMyPresets(foods.filter(isMyPreset).sort((a, b) => a.name.localeCompare(b.name)));
    setSavedMeals(saved);
    setWeightLogs(weights);
    setReady(true);
  }, [selectedDate]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Data restored or changed on another device: re-read from the phone.
  useEffect(() => subscribeRemoteChanges(() => void refresh()), [refresh]);

  const completeOnboarding = useCallback(
    async (input: Parameters<typeof localRepo.completeOnboarding>[0]) => {
      await localRepo.completeOnboarding(input);
      await refresh();
    },
    [refresh],
  );

  const { refresh: refreshPantry } = useInventory();

  /**
   * Logs a meal and takes what was eaten out of the pantry. A food counts as
   * from the pantry when picked there, or when it has the same barcode or
   * name as a pantry item.
   */
  const addMeal = useCallback(
    async (input: Parameters<AppDataContextValue['addMeal']>[0]) => {
      const [pantry, foods] = await Promise.all([fetchInventory(), localRepo.getFoods()]);
      const eatenOut = await Promise.all(
        input.items.map((it) => isRestaurant(foods.find((f) => f.id === it.food_id)?.brand)),
      );
      const linked = input.items.map((it, i) => {
        if (it.pantry_item_id && pantry.some((p) => p.id === it.pantry_item_id)) return it;
        // Restaurant fries are not the fries in the freezer.
        if (eatenOut[i]) return { ...it, pantry_item_id: null };
        const food = it.food_id ? foods.find((f) => f.id === it.food_id) : undefined;
        const match = matchPantryItem(pantry, { name: it.food_name, barcode: food?.barcode });
        return { ...it, pantry_item_id: match?.id ?? null };
      });
      const changes = await takeFromPantry(
        linked
          .filter((it) => it.pantry_item_id)
          .map((it) => ({ pantryId: it.pantry_item_id!, grams: it.serving_size_g })),
      );
      // Each item remembers how much it took, so deleting the meal can return it.
      const remaining = [...changes];
      const items = linked.map((it) => {
        const i = remaining.findIndex((c) => c.pantryId === it.pantry_item_id);
        const used = i >= 0 ? remaining.splice(i, 1)[0]!.used : null;
        return { ...it, pantry_used: used };
      });
      const meal = await localRepo.createMeal({ ...input, items });
      await Promise.all([refresh(), changes.length ? refreshPantry() : Promise.resolve()]);
      void promptLowStock(changes);
      return meal;
    },
    [refresh, refreshPantry],
  );

  const deleteMeal = useCallback(
    async (mealId: string) => {
      const meal = await localRepo.getMealWithItems(mealId);
      const back = (meal?.items ?? [])
        .filter((i) => i.pantry_item_id && (i.pantry_used ?? 0) > 0)
        .map((i) => ({ pantryId: i.pantry_item_id!, amount: i.pantry_used! }));
      await returnToPantry(back);
      await localRepo.deleteMeal(mealId);
      await Promise.all([refresh(), back.length ? refreshPantry() : Promise.resolve()]);
    },
    [refresh, refreshPantry],
  );

  const addWater = useCallback(
    async (amount = WATER_INCREMENT_ML) => {
      await localRepo.addWater(amount);
      await refresh();
    },
    [refresh],
  );

  const removeWater = useCallback(
    async (amount: number) => {
      const removed = await localRepo.removeWaterAmount(toDateKey(), amount);
      if (removed > 0) await refresh();
      return removed;
    },
    [refresh],
  );

  const addWeight = useCallback(
    async (kg: number, notes?: string) => {
      await localRepo.addWeightLog(kg, notes);
      await refresh();
    },
    [refresh],
  );

  const toggleFavorite = useCallback(
    async (foodId: string) => {
      await localRepo.toggleFavorite(foodId);
      await refresh();
    },
    [refresh],
  );

  const toggleFavoriteFood = useCallback(
    async (food: Food) => {
      let foodId = food.id;
      if (isPresetId(foodId) || isAiId(foodId)) {
        foodId = (await localRepo.savePresetFood(food)).id;
      } else if (foodId.startsWith('inv-')) {
        const catalog = await localRepo.getFoods();
        const existing =
          (food.barcode
            ? catalog.find((f) => f.barcode === food.barcode)
            : undefined) ??
          catalog.find(
            (f) =>
              f.name.toLowerCase() === food.name.toLowerCase() &&
              (f.brand ?? '') === (food.brand ?? ''),
          );
        if (existing) {
          foodId = existing.id;
        } else {
          const created = await localRepo.upsertFood({
            name: food.name,
            brand: food.brand,
            barcode: food.barcode,
            serving_size_g: food.serving_size_g,
            calories: food.calories,
            protein_g: food.protein_g,
            carbs_g: food.carbs_g,
            fat_g: food.fat_g,
            fiber_g: food.fiber_g,
            source: food.source,
            is_favorite: false,
          });
          foodId = created.id;
        }
      }
      await localRepo.toggleFavorite(foodId);
      await refresh();
    },
    [refresh],
  );

  const updateGoals = useCallback(
    async (partial: Partial<Goals>) => {
      const current = await localRepo.getGoals();
      if (!current) return;
      const next = {
        ...current,
        ...partial,
        updated_at: new Date().toISOString(),
      };
      await localRepo.saveGoals(next);
      await refresh();
    },
    [refresh],
  );

  const updateWaterGoal = useCallback(
    async (ml: number) => {
      const current = await localRepo.getProfile();
      if (!current) return;
      await localRepo.saveProfile({
        ...current,
        water_goal_ml: ml,
        updated_at: new Date().toISOString(),
      });
      await refresh();
    },
    [refresh],
  );

  const savePreset = useCallback(
    async (input: PresetInput & { id?: string }) => {
      const { id, ...values } = input;
      const saved = await localRepo.upsertFood({
        ...(id ? { id } : {}),
        ...values,
        brand: MY_PRESET,
        barcode: null,
        fiber_g: null,
        source: 'custom',
      });
      await refresh();
      return saved;
    },
    [refresh],
  );

  const deleteFood = useCallback(
    async (foodId: string) => {
      await localRepo.deleteFood(foodId);
      await refresh();
    },
    [refresh],
  );

  const saveSavedMeal = useCallback(
    async (input: Parameters<typeof storeSavedMeal>[0]) => {
      await storeSavedMeal(input);
      await refresh();
    },
    [refresh],
  );

  const deleteSavedMeal = useCallback(
    async (id: string) => {
      await removeSavedMeal(id);
      await refresh();
    },
    [refresh],
  );

  const searchFoods = useCallback(
    (query: string) => localRepo.searchFoods(query),
    [],
  );

  const getSuggestedFoods = useCallback(
    (mealType: MealType, limit?: number) =>
      localRepo.getSuggestedFoods(mealType, limit),
    [],
  );

  const value = useMemo(
    () => ({
      ready,
      profile,
      goals,
      today,
      favorites,
      recentFoods,
      myPresets,
      savePreset,
      deleteFood,
      savedMeals,
      saveSavedMeal,
      deleteSavedMeal,
      weightLogs,
      selectedDate,
      setSelectedDate,
      refresh,
      completeOnboarding,
      addMeal,
      deleteMeal,
      addWater,
      removeWater,
      addWeight,
      toggleFavorite,
      toggleFavoriteFood,
      searchFoods,
      getSuggestedFoods,
      upsertFood: localRepo.upsertFood.bind(localRepo),
      updateGoals,
      updateWaterGoal,
    }),
    [
      ready,
      profile,
      goals,
      today,
      favorites,
      recentFoods,
      myPresets,
      savePreset,
      deleteFood,
      savedMeals,
      saveSavedMeal,
      deleteSavedMeal,
      weightLogs,
      selectedDate,
      refresh,
      completeOnboarding,
      addMeal,
      deleteMeal,
      addWater,
      removeWater,
      addWeight,
      toggleFavorite,
      toggleFavoriteFood,
      searchFoods,
      getSuggestedFoods,
      updateGoals,
      updateWaterGoal,
    ],
  );

  return (
    <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
  );
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within AppDataProvider');
  return ctx;
}
