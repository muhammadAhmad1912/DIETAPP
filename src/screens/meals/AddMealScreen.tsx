import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  ZoomIn,
  ZoomOut,
  useAnimatedKeyboard,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Camera, Check, ChevronDown, Minus, Plus, ScanBarcode, Search, X } from 'lucide-react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Hairline } from '@/components/ui/Hairline';
import { IconButton } from '@/components/ui/IconButton';
import { PressableScale } from '@/components/ui/PressableScale';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { PlannedMealPrompt, type PlannedMealChoice } from '@/components/ui/PlannedMealPrompt';
import { AiAddCard } from '@/components/foods/AiAddCard';
import { SavedMealRow } from '@/components/foods/SavedMealRow';
import { FoodListItem } from '@/components/foods/FoodListItem';
import { askForPlatePhoto, editFoodPhoto } from '@/components/foods/photoMenu';
import { FoodTile } from '@/components/foods/FoodTile';
import { PresetBrowser } from '@/components/foods/PresetBrowser';
import {
  FavoriteBubble,
  ForYouCard,
  KindPicker,
  PantryTile,
  type PickKind,
} from '@/components/foods/QuickPicks';
import { useAppData } from '@/contexts/AppDataContext';
import { useInventory } from '@/contexts/InventoryContext';
import { useMealDraft } from '@/contexts/MealDraftContext';
import { useTheme } from '@/contexts/ThemeContext';
import { MEAL_TYPES } from '@/constants/config';
import { AI_TEXT_MAX, AiError, aiService } from '@/services/ai';
import { discardPlatePhoto, type PlatePhoto } from '@/services/photos/foodPhotos';
import { localRepo } from '@/services/local/repository';
import { getDayPlan } from '@/services/mealPlan/mealPlan';
import { usePresets } from '@/services/presets/presets';
import { Fonts, Gutter, Spacing } from '@/theme/tokens';
import type {
  Food,
  FoodSuggestion,
  Meal,
  MealItem,
  MealType,
  PlannedFoodItem,
  SavedMeal,
} from '@/types/models';
import type { RootStackParamList } from '@/types/navigation';
import { isAiFood, isAiId, looksLikeMeal, matchAiItems } from '@/utils/aiMeal';
import { filterSuggestions, suggestionDetail } from '@/utils/foodSuggestions';
import {
  inventoryToFood,
  isDuplicateFood,
  servingStepG,
  withFavoriteFlag as flagFavorite,
} from '@/utils/foodHelpers';
import {
  isMyPreset,
  isPresetId,
  presetDetail,
  presetIdeas,
  presetToFood,
  sameDish,
  searchPresets,
  stepForFood,
  type PresetMeal,
} from '@/utils/presets';
import { cuisineTaste, goesWith, mealSets, needsProtein, smartPicks, type Budget } from '@/utils/smartPicks';
import { isSavedOnlyId, savedMealEntries, sortSavedMeals } from '@/utils/savedMeals';
import { plannedItemToDraftEntry } from '@/utils/plannedMeal';
import { scaleByGrams } from '@/utils/nutrition';
import { toDateKey } from '@/utils/dates';

type Tab = 'mine' | 'presets';
const TABS: ReadonlyArray<{ value: Tab; label: string }> = [
  { value: 'mine', label: 'My foods' },
  { value: 'presets', label: 'Presets' },
];
/** Suggestions are topped up with library ideas to this many cards. */
const RAIL_SIZE = 8;
/** Suggestions on screen before "Show more". */
const PICKS_SHOWN = 5;
const RECENT_SHOWN = 12;
const GRID_GAP = 12;
const NO_HISTORY = { meals: [], items: [], foods: [] };
const PLATE_H = 260;
const PLATE_H_WRITING = 140;

/** "Log food": meal pills, search + scan, one kind of food at a time, sticky tray. */
export function AddMealScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'AddMeal'>>();
  const {
    recentFoods,
    favorites,
    myPresets,
    savedMeals,
    addMeal,
    searchFoods,
    getSuggestedFoods,
    toggleFavoriteFood,
    savePreset,
    today,
    goals,
  } = useAppData();
  const { items: inventoryItems } = useInventory();
  const {
    items,
    addFood,
    loadEntries,
    adjustServings,
    adjustServingsByFoodId,
    setItemGrams,
    replaceFood,
    getServingsForFood,
    removeItem,
    clear,
    totals,
  } = useMealDraft();

  const planDate = route.params?.date ?? toDateKey();

  const [mealType, setMealType] = useState<MealType>(
    (route.params?.mealType as MealType) || 'lunch',
  );
  const [tab, setTab] = useState<Tab>('mine');
  /** Which kind of food My foods shows. */
  const [kind, setKind] = useState<PickKind>('forYou');
  const [allPicks, setAllPicks] = useState(false);
  const { rows: presets } = usePresets();
  const [query, setQuery] = useState('');
  const [searchActive, setSearchActive] = useState(false);
  /** Always the newest text: dictation adds its last words as the keyboard closes. */
  const latestQuery = useRef('');
  const [searchResults, setSearchResults] = useState<Food[]>([]);
  const [suggestions, setSuggestions] = useState<FoodSuggestion[]>([]);
  /** Everything logged on this phone, for the suggestions. */
  const [history, setHistory] = useState<{ meals: Meal[]; items: MealItem[]; foods: Food[] }>(NO_HISTORY);
  const [saving, setSaving] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [plannedItems, setPlannedItems] = useState<PlannedFoodItem[]>([]);
  const [planPromptOpen, setPlanPromptOpen] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<{ text: string; message: string } | null>(null);
  const [aiLeft, setAiLeft] = useState<number | null>(null);
  const [photoLeft, setPhotoLeft] = useState<number | null>(null);
  /** Photo of the plate waiting to be read, with an optional note written under it. */
  const [plate, setPlate] = useState<PlatePhoto | null>(null);
  const [note, setNote] = useState('');
  const latestNote = useRef('');
  const [noteFocused, setNoteFocused] = useState(false);
  /** Basket rows whose AI estimate was just kept as a preset. */
  const [presetRows, setPresetRows] = useState<string[]>([]);

  React.useEffect(() => {
    if (route.params?.mealType) {
      setMealType(route.params.mealType as MealType);
    }
  }, [route.params?.mealType]);

  // Ask about planned meal when opening / changing meal type
  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      const plan = await getDayPlan(planDate);
      const slot = plan.slots[mealType] ?? [];
      if (cancelled) return;
      if (slot.length > 0) {
        setPlannedItems(slot);
        setPlanPromptOpen(true);
      } else {
        setPlannedItems([]);
        setPlanPromptOpen(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mealType, planDate]);

  const applyPlannedChoice = (choice: PlannedMealChoice) => {
    setPlanPromptOpen(false);
    if (choice === 'different') {
      clear();
      setSearchActive(true);
      return;
    }
    const entries = plannedItems.map(plannedItemToDraftEntry);
    loadEntries(entries);
    setSearchActive(choice === 'addMore');
  };

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      const next = await getSuggestedFoods(mealType, 8);
      if (!cancelled) setSuggestions(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [mealType, getSuggestedFoods, recentFoods]);

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [meals, mealItems, foods] = await Promise.all([
        localRepo.getMeals(),
        localRepo.getMealItems(),
        localRepo.getFoods(),
      ]);
      if (!cancelled) setHistory({ meals, items: mealItems, foods });
    })();
    return () => {
      cancelled = true;
    };
  }, [recentFoods]);

  React.useEffect(() => {
    if (!searchActive) return;
    let cancelled = false;
    const handle = setTimeout(() => {
      void (async () => {
        const q = query.trim().toLowerCase();
        if (!q) {
          if (!cancelled) setSearchResults([]);
          return;
        }
        const foods = await searchFoods(query);
        if (cancelled) return;
        const fromInventory = inventoryItems
          .filter(
            (item) =>
              item.name.toLowerCase().includes(q) ||
              (item.brand?.toLowerCase().includes(q) ?? false) ||
              (item.barcode?.includes(q) ?? false),
          )
          .map(inventoryToFood);
        const others = foods.filter((f) => !isDuplicateFood(f, fromInventory));
        if (!cancelled) setSearchResults([...fromInventory, ...others]);
      })();
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [query, searchFoods, inventoryItems, searchActive, myPresets]);

  const matchedSuggestions = useMemo(
    () => filterSuggestions(suggestions, query),
    [suggestions, query],
  );

  /** "2 pcs left" for pantry foods, so you can see what you have. */
  const pantryDetail = useMemo(() => {
    const map = new Map<string, { left: string; per: string | null }>();
    for (const item of inventoryItems) {
      const qty = Number(item.quantity);
      const amount = Number.isInteger(qty) ? String(qty) : qty.toFixed(1);
      map.set(
        `inv-${item.id}`,
        qty > 0
          ? {
              left: `${amount} ${item.unit} left`,
              per: `${Math.round(item.calories ?? 0)} kcal per ${item.serving_size_g ?? 100} g`,
            }
          : { left: 'Out of stock', per: null },
      );
    }
    return map;
  }, [inventoryItems]);

  // Calories still available today (only meaningful when logging for today).
  const loggingToday = planDate === toDateKey() && today?.date === planDate;
  const remainingKcal =
    loggingToday && goals ? Math.round(goals.calorie_goal - today.calories) : null;
  const budget = useMemo<Budget | null>(
    () =>
      loggingToday && goals && today
        ? {
            calories: goals.calorie_goal - today.calories,
            protein_g: goals.protein_g - today.protein_g,
            proteinShare: goals.calorie_goal > 0 ? (goals.protein_g * 4) / goals.calorie_goal : 0.2,
          }
        : null,
    [loggingToday, goals, today],
  );

  const picks = useMemo(
    () =>
      smartPicks({
        ...history,
        mealType,
        pantry: inventoryItems,
        budget,
        day: planDate,
        limit: RAIL_SIZE,
      }),
    [history, mealType, inventoryItems, budget, planDate],
  );
  const pastMeals = useMemo(() => mealSets(history, planDate), [history, planDate]);
  // Names only, so typing grams doesn't work this out again.
  const basketNames = items.map((i) => i.food.name).join('\n');
  /** Offered in the tray: what you usually have with the food you picked. */
  const extras = useMemo(
    () =>
      goesWith({
        sets: pastMeals,
        foods: history.foods,
        basket: basketNames ? basketNames.split('\n') : [],
        pantry: inventoryItems,
        day: planDate,
      }),
    [pastMeals, history.foods, basketNames, inventoryItems, planDate],
  );

  const pantryFoods = useMemo(
    () =>
      [...inventoryItems]
        // What you have first, then what has run out.
        .sort(
          (a, b) =>
            Number(Number(b.quantity) > 0) - Number(Number(a.quantity) > 0) ||
            a.name.localeCompare(b.name),
        )
        .map(inventoryToFood),
    [inventoryItems],
  );

  // Product photos live on pantry items (from the barcode lookup). Any food
  // that matches a pantry item by barcode or name borrows its photo.
  const pantryPhotos = useMemo(() => {
    const byBarcode = new Map<string, string>();
    const byName = new Map<string, string>();
    for (const item of inventoryItems) {
      if (!item.image_url) continue;
      if (item.barcode) byBarcode.set(item.barcode, item.image_url);
      byName.set(item.name.trim().toLowerCase(), item.image_url);
    }
    return { byBarcode, byName };
  }, [inventoryItems]);

  const withPhoto = (food: Food): Food => {
    if (food.image_url) return food;
    const url =
      (food.barcode ? pantryPhotos.byBarcode.get(food.barcode) : undefined) ??
      pantryPhotos.byName.get(food.name.trim().toLowerCase());
    return url ? { ...food, image_url: url } : food;
  };

  const withFavoriteFlag = (food: Food) => withPhoto(flagFavorite(food, favorites));

  const mealLabel =
    MEAL_TYPES.find((m) => m.value === mealType)?.label ?? 'Meal';

  // Your usual foods first, then home-made ideas from the library that fit,
  // then usual foods that would take you over today's calories.
  const rail = useMemo(() => {
    const usual = picks.map((p) => ({ food: p.food, grams: p.grams, idea: false, reason: p.reason }));
    const over = (s: (typeof usual)[number]) =>
      remainingKcal != null &&
      remainingKcal > 0 &&
      scaleByGrams(s.food, s.grams).calories > remainingKcal;
    const ideas = presetIdeas(presets, {
      meal: mealType,
      remainingKcal,
      dateKey: planDate,
      skip: picks.map((p) => p.food),
      limit: RAIL_SIZE - usual.length,
      taste: cuisineTaste(history.items, presets),
      wantProtein: needsProtein(budget),
    }).map((p) => ({
      food: presetToFood(p),
      grams: p.serving_size_g,
      idea: true,
      reason: 'Something new' as string | null,
    }));
    return [...usual.filter((s) => !over(s)), ...ideas, ...usual.filter(over)];
  }, [picks, presets, mealType, remainingKcal, planDate, history, budget]);

  // Highest-protein suggestion that still fits what's left today.
  const bestFitId = useMemo(() => {
    if (remainingKcal == null || remainingKcal <= 0) return null;
    let best: { id: string; protein: number } | null = null;
    for (const s of rail) {
      const n = scaleByGrams(s.food, s.grams);
      if (n.calories <= remainingKcal && (!best || n.protein_g > best.protein)) {
        best = { id: s.food.id, protein: n.protein_g };
      }
    }
    return best?.id ?? null;
  }, [rail, remainingKcal]);

  const logFoods = async (entries: { food: Food; grams: number }[]) => {
    setSaving(true);
    try {
      // Library meals become your own foods once logged.
      const ids = new Map<string, string>();
      for (const { food } of entries) {
        if (isPresetId(food.id) || isAiId(food.id)) ids.set(food.id, (await localRepo.savePresetFood(food)).id);
      }
      const saved = await addMeal({
        name: mealLabel,
        meal_type: mealType,
        items: entries.map(({ food, grams }) => {
          const n = scaleByGrams(food, grams);
          const fromPantry = food.id.startsWith('inv-');
          return {
            food_id: fromPantry || isSavedOnlyId(food.id) ? null : ids.get(food.id) ?? food.id,
            pantry_item_id: fromPantry ? food.id.slice(4) : null,
            food_name: food.name,
            servings: n.servings,
            serving_size_g: n.serving_size_g,
            calories: n.calories,
            protein_g: n.protein_g,
            carbs_g: n.carbs_g,
            fat_g: n.fat_g,
          };
        }),
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      goHome(saved.id);
      // Clear the draft after the sheet has slid away, so it doesn't flash empty.
      setTimeout(clear, 450);
    } catch (e) {
      setSaving(false);
      throw e;
    }
  };

  const save = async () => {
    if (!items.length) {
      Alert.alert('Add at least one food');
      return;
    }
    await logFoods(items);
  };

  const changeQuery = (text: string) => {
    latestQuery.current = text;
    setQuery(text);
  };

  const changeNote = (text: string) => {
    latestNote.current = text;
    setNote(text);
  };

  const openCamera = () => {
    Keyboard.dismiss();
    askForPlatePhoto((photo) => {
      if (plate) discardPlatePhoto(plate);
      setAiError(null);
      setPlate(photo);
    });
  };

  const dropPlate = () => {
    if (plate) discardPlatePhoto(plate);
    setPlate(null);
    setAiError(null);
    setNoteFocused(false);
    changeNote('');
  };

  // Closing the screen with a photo still waiting must not leave the file behind.
  const waitingPlate = useRef<PlatePhoto | null>(null);
  useEffect(() => {
    waitingPlate.current = plate;
  }, [plate]);
  useEffect(
    () => () => {
      if (waitingPlate.current) discardPlatePhoto(waitingPlate.current);
    },
    [],
  );

  /** The sentence or the photo becomes foods in the basket, open so they can be checked. */
  const addWithAi = async () => {
    if ((!query.trim() && !plate) || aiBusy) return;
    setAiError(null);
    setAiBusy(true);
    Keyboard.dismiss();
    await new Promise((done) => setTimeout(done, 350));
    const text = (plate ? latestNote.current : latestQuery.current).trim();
    try {
      const { items: found, left } = plate
        ? await aiService.readMealPhoto(plate.base64, text)
        : await aiService.readMealText(text);
      if (plate) setPhotoLeft(left);
      else setAiLeft(left);
      const entries = matchAiItems(found, {
        mine: await localRepo.getFoods(),
        pantry: inventoryItems.map(inventoryToFood),
        presets,
      });
      entries.forEach(({ food, grams }) => addFood(food, grams));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (plate) discardPlatePhoto(plate);
      setPlate(null);
      changeNote('');
      changeQuery('');
      setTrayOpen(true);
    } catch (e) {
      if (e instanceof AiError && e.left != null) (plate ? setPhotoLeft : setAiLeft)(e.left);
      setAiError({
        text,
        message: e instanceof AiError ? e.message : 'Something went wrong. Try again.',
      });
    } finally {
      setAiBusy(false);
    }
  };

  /** Keeps an AI estimate as your own preset, so next time it needs no AI. */
  const keepAsPreset = async (key: string, food: Food) => {
    if (presetRows.includes(key)) return;
    setPresetRows((rows) => [...rows, key]);
    try {
      const saved = await savePreset({
        ...(isAiId(food.id) ? {} : { id: food.id }),
        name: food.brand ? `${food.brand} ${food.name}` : food.name,
        serving_size_g: food.serving_size_g,
        calories: food.calories,
        protein_g: food.protein_g,
        carbs_g: food.carbs_g,
        fat_g: food.fat_g,
      });
      replaceFood(key, saved);
      void Haptics.selectionAsync();
    } catch {
      setPresetRows((rows) => rows.filter((k) => k !== key));
      Alert.alert('Could not save', 'Please try again.');
    }
  };

  const addSaved = async (meal: SavedMeal) => {
    const entries = savedMealEntries(meal, await localRepo.getFoods());
    entries.forEach(({ food, grams }) => addFood(food, grams));
    changeQuery('');
  };
  const logSaved = async (meal: SavedMeal) =>
    logFoods(savedMealEntries(meal, await localRepo.getFoods()));

  const close = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('MainTabs');
  };

  /** After logging: slide back down to Today (or wherever a dated log came from). */
  const goHome = (loggedMealId: string) => {
    if (route.params?.date && navigation.canGoBack()) navigation.goBack();
    else
      navigation.navigate('MainTabs', {
        screen: 'Dashboard',
        params: { loggedMealId },
      });
  };

  // While typing grams, lift the basket so it sits right above the keyboard.
  const keyboard = useAnimatedKeyboard();
  const bottomInset = insets.bottom;
  // Only when the basket is open, so searching at the top isn't covered.
  const liftOn = trayOpen;
  const keyboardLift = useAnimatedStyle(() => ({
    transform: [
      { translateY: liftOn ? -Math.max(0, keyboard.height.value - bottomInset) : 0 },
    ],
  }));

  // The photo shrinks while you write, so the note stays above the keyboard.
  const plateHeight = useSharedValue(PLATE_H);
  useEffect(() => {
    plateHeight.value = withTiming(noteFocused ? PLATE_H_WRITING : PLATE_H, { duration: 220 });
  }, [noteFocused, plateHeight]);
  const plateSize = useAnimatedStyle(() => ({ height: plateHeight.value }));

  // Tray gives a small spring "bump" whenever the meal changes.
  const bump = useSharedValue(1);
  const trayCount = items.reduce((n, r) => n + r.grams, 0);
  useEffect(() => {
    if (trayCount === 0) return;
    bump.value = withSequence(
      withTiming(1.035, { duration: 90 }),
      withSpring(1, { damping: 10, stiffness: 280 }),
    );
  }, [trayCount, bump]);
  const bumpStyle = useAnimatedStyle(() => ({ transform: [{ scale: bump.value }] }));

  const pantryLine = (id: string) => {
    const d = pantryDetail.get(id);
    return d ? [d.left, d.per].filter(Boolean).join(' · ') : undefined;
  };

  const holdFood = (food: Food) =>
    isMyPreset(food) ? navigation.navigate('PresetForm', { foodId: food.id }) : editFoodPhoto(food);

  /** What every kind of card needs to add, adjust and edit a food. */
  const pickProps = (food: Food, grams?: number) => ({
    food,
    quantity: getServingsForFood(food.id),
    onAdd: () => addFood(food, grams),
    onAdjust: (delta: number) => adjustServingsByFoodId(food.id, delta * stepForFood(food)),
    onLongPress: () => holdFood(food),
  });

  const renderRow = (food: Food, opts: { detail?: string; grams?: number; key: string; clearQuery?: boolean }) => (
    <FoodListItem
      key={opts.key}
      food={withPhoto(food)}
      detail={opts.detail ?? pantryLine(food.id)}
      quantity={getServingsForFood(food.id)}
      onAdd={() => {
        addFood(food, opts.grams);
        if (opts.clearQuery) changeQuery('');
      }}
      onAdjust={(delta) => adjustServingsByFoodId(food.id, delta * stepForFood(food))}
      onToggleFavorite={() => void toggleFavoriteFood(food)}
      onLongPress={() => holdFood(food)}
    />
  );

  const renderPreset = (p: PresetMeal) => {
    const food = presetToFood(p);
    return renderRow(
      { ...food, is_favorite: favorites.some((f) => sameDish(f, food)) },
      { key: food.id, detail: presetDetail(p), clearQuery: true },
    );
  };

  /** Width of one tile when `n` sit side by side. */
  const gridWidth = (n: number) => Math.floor((screenW - Gutter * 2 - GRID_GAP * (n - 1)) / n);

  const q = query.trim();
  const otherResults = searchResults.filter(
    (f) => !matchedSuggestions.some((s) => s.food.id === f.id),
  );
  const savedSorted = sortSavedMeals(savedMeals, mealType);
  const savedResults = q
    ? savedSorted.filter((m) => m.name.toLowerCase().includes(q.toLowerCase())).slice(0, 6)
    : [];
  // With an empty basket the pill logs straight away; otherwise it joins the basket.
  const renderSaved = (m: SavedMeal, card = false) => (
    <SavedMealRow
      card={card}
      key={m.id}
      meal={m}
      action={items.length ? 'Add' : 'Log'}
      disabled={saving}
      onAction={() => void (items.length ? addSaved(m) : logSaved(m))}
      onOpen={() => void addSaved(m)}
      onEdit={() => navigation.navigate('SaveMeal', { savedId: m.id })}
    />
  );
  const pantryResults = otherResults.filter((f) => f.id.startsWith('inv-')).slice(0, 10);
  const foodResults = otherResults.filter((f) => !f.id.startsWith('inv-')).slice(0, 10);
  // A library meal you already logged shows once, as your own food.
  const presetResults = searchPresets(presets, q).filter((p) => {
    const food = presetToFood(p);
    return ![...matchedSuggestions.map((s) => s.food), ...foodResults].some((f) => sameDish(f, food));
  });

  const noResults =
    otherResults.length + matchedSuggestions.length + presetResults.length + savedResults.length === 0;
  // First for a whole meal or when nothing matches; below the results for one food.
  const aiOnTop = aiBusy || aiError?.text === q || noResults || looksLikeMeal(q);
  const aiCard = (
    <AiAddCard
      busy={aiBusy}
      photo={plate != null}
      error={aiError && (plate || aiError.text === q) ? aiError.message : null}
      left={plate ? photoLeft : aiLeft}
      onPress={() => void addWithAi()}
    />
  );

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        <View style={[styles.pad, styles.header]}>
          <AppText variant="titleL" accessibilityRole="header">
            Log food
          </AppText>
          <Pressable onPress={close} hitSlop={12} accessibilityRole="button">
            <AppText variant="bodyStrong" muted>
              Cancel
            </AppText>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.pad, styles.pills]}
          style={{ flexGrow: 0 }}
        >
          {MEAL_TYPES.map((m) => {
            const active = m.value === mealType;
            return (
              <PressableScale
                key={m.value}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                onPress={() => setMealType(m.value)}
                style={[
                  styles.pill,
                  { backgroundColor: active ? colors.ink : colors.surface },
                ]}
              >
                <AppText variant="labelM" color={active ? colors.onInk : colors.textSecondary}>
                  {m.label}
                </AppText>
              </PressableScale>
            );
          })}
        </ScrollView>

        {plate ? null : (
          <View style={[styles.pad, styles.searchRow]}>
            <View style={[styles.field, { backgroundColor: colors.surface }]}>
              <Search size={19} color={colors.textTertiary} strokeWidth={2} />
              <TextInput
                value={query}
                onChangeText={changeQuery}
                onFocus={() => setSearchActive(true)}
                onBlur={() => {
                  if (!query.trim()) setSearchActive(false);
                }}
                placeholder="Search or describe a meal"
                multiline
                submitBehavior="blurAndSubmit"
                maxLength={AI_TEXT_MAX}
                placeholderTextColor={colors.textTertiary}
                returnKeyType="search"
                accessibilityLabel="Search foods"
                style={[styles.input, { color: colors.text }]}
              />
              {query ? (
                <Pressable onPress={() => changeQuery('')} hitSlop={10} accessibilityLabel="Clear search">
                  <X size={17} color={colors.textTertiary} />
                </Pressable>
              ) : (
                <Pressable
                  onPress={openCamera}
                  hitSlop={14}
                  accessibilityRole="button"
                  accessibilityLabel="Photo of your food"
                >
                  <Camera size={21} color={colors.text} strokeWidth={2} />
                </Pressable>
              )}
            </View>
            <IconButton
              icon={ScanBarcode}
              tone="ink"
              size={52}
              accessibilityLabel="Scan barcode"
              onPress={() => navigation.navigate('BarcodeScanner', { mode: 'meal' })}
            />
          </View>
        )}

        {plate ? (
          <Animated.View entering={FadeIn.duration(200)} style={[styles.pad, styles.plate]}>
            <View>
              <Animated.Image source={{ uri: plate.uri }} style={[styles.plateImage, plateSize]} resizeMode="cover" />
              {aiBusy ? null : (
                <Pressable
                  onPress={dropPlate}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Remove photo"
                  style={[styles.plateClose, { backgroundColor: colors.surface }]}
                >
                  <X size={18} color={colors.text} strokeWidth={2.2} />
                </Pressable>
              )}
            </View>
            <TextInput
              value={note}
              onChangeText={changeNote}
              onFocus={() => setNoteFocused(true)}
              onBlur={() => setNoteFocused(false)}
              placeholder="Add a note: cooked in ghee, ate half…"
              placeholderTextColor={colors.textTertiary}
              multiline
              submitBehavior="blurAndSubmit"
              returnKeyType="done"
              maxLength={AI_TEXT_MAX}
              accessibilityLabel="Note about the photo, optional"
              style={[
                styles.note,
                {
                  backgroundColor: colors.surface,
                  color: colors.text,
                  borderColor: noteFocused ? colors.primary : colors.border,
                },
              ]}
            />
            {aiCard}
            <AppText variant="labelS" muted style={{ textAlign: 'center' }}>
              A note helps most with what a photo can’t show: oil, ghee, sugar, or how much you left.
            </AppText>
          </Animated.View>
        ) : null}

        {q || plate ? null : (
          <View style={[styles.pad, { marginTop: Spacing.md }]}>
            <SegmentedTabs options={TABS} value={tab} onChange={setTab} />
          </View>
        )}

        {plate ? null : q ? (
          <Animated.View entering={FadeIn.duration(180)} style={[styles.pad, styles.section]}>
            {aiOnTop ? <View style={{ marginBottom: Spacing.lg }}>{aiCard}</View> : null}
            {savedResults.length ? (
              <View style={{ marginBottom: Spacing.lg }}>
                <SectionHeader title="Saved meals" />
                {savedResults.map((m) => renderSaved(m))}
              </View>
            ) : null}
            {matchedSuggestions.length > 0 ? (
              <>
                <SectionHeader title={`Usual for ${mealLabel.toLowerCase()}`} />
                {matchedSuggestions.map((s) =>
                  renderRow(withFavoriteFlag(s.food), {
                    key: `sug-q-${s.food.id}`,
                    detail: suggestionDetail(s),
                    grams: s.typical_grams,
                    clearQuery: true,
                  }),
                )}
              </>
            ) : null}
            {noResults && !aiBusy ? (
              <AppText muted>
                No matches for “{q}”. Try scanning the barcode, or add it below.
              </AppText>
            ) : null}
            {[
              { title: 'In your pantry', list: pantryResults },
              { title: 'Other foods', list: foodResults },
            ].map((group, gi) =>
              group.list.length ? (
                <View key={group.title}>
                  <SectionHeader
                    title={group.title}
                    meta={`${group.list.length}`}
                    style={{ marginTop: gi > 0 || matchedSuggestions.length ? Spacing.lg : 0 }}
                  />
                  {group.list.map((raw) =>
                    renderRow(withFavoriteFlag(raw), {
                      key: raw.id + (raw.barcode ?? ''),
                      clearQuery: true,
                    }),
                  )}
                </View>
              ) : null,
            )}
            {(['home', 'outside'] as const).map((kind) => {
              const list = presetResults.filter((p) => p.kind === kind).slice(0, 12);
              return list.length ? (
                <View key={kind}>
                  <SectionHeader
                    title={kind === 'home' ? 'Home-made' : 'Eating out'}
                    meta={`${list.length}`}
                    style={{ marginTop: Spacing.lg }}
                  />
                  {list.map(renderPreset)}
                </View>
              ) : null;
            })}
            {aiOnTop ? null : <View style={{ marginTop: Spacing.lg }}>{aiCard}</View>}
            <Button
              title={`Add “${q.length > 24 ? `${q.slice(0, 24)}…` : q}” as a preset`}
              variant="ghost"
              size="md"
              onPress={() => navigation.navigate('PresetForm', { name: q })}
              style={{ marginTop: Spacing.lg }}
            />
          </Animated.View>
        ) : tab !== 'mine' ? (
          <Animated.View key={tab} entering={FadeIn.duration(180)}>
            <PresetBrowser
              mealType={mealType}
              mealLabel={mealLabel}
              renderPreset={renderPreset}
              mine={myPresets}
              renderMine={(food) =>
                renderRow(food, {
                  key: food.id,
                  detail: `${Math.round(food.calories)} kcal · ${Math.round(food.protein_g)} g protein`,
                })
              }
              onAdd={() => navigation.navigate('PresetForm')}
            />
          </Animated.View>
        ) : (
          <>
            <KindPicker value={kind} onChange={setKind} />
            <Animated.View
              key={kind}
              entering={FadeIn.duration(180)}
              style={[styles.pad, { marginTop: Spacing.lg }]}
            >
              {kind === 'forYou' ? (
                <View style={styles.cards}>
                  <AppText variant="labelM" muted>
                    {remainingKcal != null && remainingKcal > 0
                      ? `For ${mealLabel.toLowerCase()} · ${remainingKcal.toLocaleString()} kcal left today`
                      : `Ideas for ${mealLabel.toLowerCase()}`}
                  </AppText>
                  {(allPicks ? rail : rail.slice(0, PICKS_SHOWN)).map((s) => {
                    const food = withFavoriteFlag(s.food);
                    return (
                      <ForYouCard
                        key={`sug-${food.id}`}
                        {...pickProps(food, s.grams)}
                        grams={s.grams}
                        bestFit={food.id === bestFitId}
                        approx={s.idea}
                        reason={s.reason}
                      />
                    );
                  })}
                  {rail.length > PICKS_SHOWN ? (
                    <Pressable
                      onPress={() => setAllPicks((v) => !v)}
                      hitSlop={8}
                      accessibilityRole="button"
                      style={{ alignSelf: 'center', paddingVertical: 6 }}
                    >
                      <AppText variant="labelM" color={colors.primary}>
                        {allPicks ? 'Show fewer' : `Show ${rail.length - PICKS_SHOWN} more`}
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>
              ) : kind === 'pantry' ? (
                pantryFoods.length ? (
                  <View style={styles.grid}>
                    {pantryFoods.map((raw) => {
                      const food = withFavoriteFlag(raw);
                      const stock = pantryDetail.get(food.id);
                      return (
                        <PantryTile
                          key={food.id}
                          {...pickProps(food)}
                          width={gridWidth(2)}
                          left={stock?.left ?? ''}
                          per={stock?.per ?? null}
                          onToggleFavorite={() => void toggleFavoriteFood(food)}
                        />
                      );
                    })}
                  </View>
                ) : (
                  <EmptyKind text="Your pantry is empty. Food you add in Pantry shows here." />
                )
              ) : kind === 'meals' ? (
                savedSorted.length ? (
                  <View style={styles.cards}>
                    {savedSorted.map((m) => renderSaved(m, true))}
                    <AppText variant="labelS" faint style={{ textAlign: 'center' }}>
                      Tap a meal to change it first. Hold to edit it for good.
                    </AppText>
                  </View>
                ) : (
                  <EmptyKind text="No saved meals yet. Save a meal you eat often and log it here in one tap." />
                )
              ) : kind === 'favorites' ? (
                favorites.length ? (
                  <View style={[styles.grid, { rowGap: Spacing.lg }]}>
                    {favorites.map((raw) => {
                      const food = { ...withPhoto(raw), is_favorite: true };
                      return (
                        <FavoriteBubble
                          key={food.id}
                          {...pickProps(food)}
                          width={gridWidth(3)}
                          onToggleFavorite={() => void toggleFavoriteFood(food)}
                        />
                      );
                    })}
                  </View>
                ) : (
                  <EmptyKind text="Tap the star on any food to keep it here." />
                )
              ) : recentFoods.length ? (
                recentFoods
                  .slice(0, RECENT_SHOWN)
                  .map((food) => renderRow(withFavoriteFlag(food), { key: `rec-${food.id}` }))
              ) : (
                <EmptyKind text="Foods you log show here." />
              )}
            </Animated.View>
          </>
        )}
      </ScrollView>

      {/* Sticky meal tray — the fly-to-cart animation lands on the avatar stack. */}
      <Animated.View
        layout={LinearTransition.duration(220)}
        style={[
          keyboardLift,
          styles.tray,
          {
            backgroundColor: colors.surface,
            paddingBottom: Math.max(insets.bottom, 12) + 4,
          },
        ]}
      >
        {trayOpen && items.length > 0 ? (
          <Animated.View entering={FadeInDown.duration(200)} exiting={FadeOut.duration(120)}>
            {items.map((row, i) => {
              const n = scaleByGrams(row.food, row.grams);
              const servings =
                Math.round((row.grams / servingStepG(row.food.serving_size_g)) * 10) / 10;
              return (
                <View key={row.key}>
                  {i > 0 ? <Hairline /> : null}
                  <View style={styles.trayRow}>
                    <FoodTile food={row.food} size={36} />
                    <View style={{ flex: 1 }}>
                      <AppText variant="bodyStrong" numberOfLines={1}>
                        {row.food.name}
                      </AppText>
                      <View style={styles.gramsLine}>
                        <GramsInput
                          grams={row.grams}
                          label={row.food.name}
                          onChange={(g) => setItemGrams(row.key, g)}
                        />
                        <AppText variant="labelS" faint tabular numberOfLines={1} style={{ flexShrink: 1 }}>
                          · {Math.round(n.calories)} kcal
                        </AppText>
                      </View>
                      {presetRows.includes(row.key) ? (
                        <Animated.View entering={FadeIn.duration(180)} style={styles.aiLine}>
                          <Check size={13} color={colors.success} strokeWidth={2.8} />
                          <AppText variant="labelS" muted>
                            Saved to presets
                          </AppText>
                        </Animated.View>
                      ) : isAiFood(row.food) ? (
                        <View style={styles.aiLine}>
                          <AppText variant="labelS" muted>
                            AI estimate
                          </AppText>
                          <Pressable
                            onPress={() => void keepAsPreset(row.key, row.food)}
                            hitSlop={{ top: 8, bottom: 10, left: 8, right: 10 }}
                            accessibilityRole="button"
                            accessibilityLabel={`Save ${row.food.name} as a preset`}
                            style={({ pressed }) => [
                              styles.presetPill,
                              { borderColor: colors.border, opacity: pressed ? 0.5 : 1 },
                            ]}
                          >
                            <Plus size={11} color={colors.primary} strokeWidth={2.8} />
                            <AppText variant="labelS" color={colors.primary}>
                              Preset?
                            </AppText>
                          </Pressable>
                        </View>
                      ) : null}
                    </View>
                    <View style={[styles.trayStepper, { backgroundColor: colors.surfaceMuted }]}>
                      <Pressable
                        onPress={() => adjustServings(row.key, -stepForFood(row.food))}
                        style={styles.trayStep}
                        accessibilityLabel={`Less ${row.food.name}`}
                      >
                        <Minus size={15} color={colors.text} strokeWidth={2.4} />
                      </Pressable>
                      <AppText variant="labelM" tabular style={{ minWidth: 30, textAlign: 'center' }}>
                        {servings}×
                      </AppText>
                      <Pressable
                        onPress={() => adjustServings(row.key, stepForFood(row.food))}
                        style={styles.trayStep}
                        accessibilityLabel={`More ${row.food.name}`}
                      >
                        <Plus size={15} color={colors.text} strokeWidth={2.4} />
                      </Pressable>
                    </View>
                    <Pressable
                      onPress={() => removeItem(row.key)}
                      hitSlop={10}
                      accessibilityLabel={`Remove ${row.food.name}`}
                    >
                      <X size={18} color={colors.textTertiary} />
                    </Pressable>
                  </View>
                </View>
              );
            })}
            <View style={styles.macroLine}>
              {[
                { l: 'Protein', v: totals.protein_g, c: colors.protein },
                { l: 'Carbs', v: totals.carbs_g, c: colors.carbs },
                { l: 'Fat', v: totals.fat_g, c: colors.fat },
              ].map((m) => (
                <View key={m.l} style={styles.macroItem}>
                  <View style={[styles.dot, { backgroundColor: m.c }]} />
                  <AppText variant="labelS" muted tabular>
                    {m.l} {Math.round(m.v)} g
                  </AppText>
                </View>
              ))}
            </View>
            <Pressable
              onPress={() => navigation.navigate('SaveMeal', { mealType })}
              hitSlop={8}
              accessibilityRole="button"
              style={{ paddingBottom: 14 }}
            >
              <AppText variant="labelM" color={colors.primary}>
                Save these as a meal
              </AppText>
            </Pressable>
            <Hairline style={{ marginBottom: 12 }} />
          </Animated.View>
        ) : null}

        {extras.length > 0 && !saving ? (
          <Animated.View entering={FadeIn.duration(180)} style={styles.extras}>
            <AppText variant="labelS" muted>
              Often with this
            </AppText>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: 6 }}
            >
              {extras.map((e) => (
                <Pressable
                  key={e.food.id}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    addFood(withPhoto(e.food), e.grams);
                  }}
                  hitSlop={{ top: 8, bottom: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${e.food.name}, your usual ${e.grams} grams`}
                  style={({ pressed }) => [
                    styles.extra,
                    { borderColor: colors.border, opacity: pressed ? 0.5 : 1 },
                  ]}
                >
                  <Plus size={12} color={colors.primary} strokeWidth={2.8} />
                  <AppText variant="labelM" numberOfLines={1} style={{ maxWidth: 150 }}>
                    {e.food.name}
                  </AppText>
                </Pressable>
              ))}
            </ScrollView>
          </Animated.View>
        ) : null}

        <View style={styles.trayBar}>
          <Pressable
            style={styles.traySummary}
            disabled={items.length === 0}
            onPress={() => setTrayOpen((o) => !o)}
            accessibilityRole="button"
            accessibilityLabel={trayOpen ? 'Hide meal items' : 'Show meal items'}
          >
            <View style={styles.stack}>
              {items.length === 0 ? (
                <View style={[styles.stackEmpty, { borderColor: colors.border }]} />
              ) : (
                items.slice(-3).map((row, i) => (
                  <Animated.View
                    key={row.key}
                    entering={ZoomIn.springify().damping(13).stiffness(220)}
                    exiting={ZoomOut.duration(140)}
                    layout={LinearTransition.springify().damping(16)}
                    style={{ marginLeft: i === 0 ? 0 : -14 }}
                  >
                    <FoodTile
                      food={row.food}
                      size={38}
                      radius={19}
                      style={[styles.stackItem, { borderColor: colors.surface }]}
                    />
                  </Animated.View>
                ))
              )}
            </View>
            <Animated.View style={[{ flex: 1 }, bumpStyle]}>
              <AppText variant="labelS" faint>
                {mealLabel} · {items.length} item{items.length === 1 ? '' : 's'}
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <AppText variant="bodyL" tabular>
                  {items.length ? `${Math.round(totals.calories)} kcal` : 'Add foods'}
                </AppText>
                {items.length > 0 ? (
                  <ChevronDown
                    size={16}
                    color={colors.textTertiary}
                    style={{ transform: [{ rotate: trayOpen ? '0deg' : '180deg' }] }}
                  />
                ) : null}
              </View>
            </Animated.View>
          </Pressable>
          <Button
            title={`Log ${mealLabel.toLowerCase()}`}
            onPress={save}
            loading={saving}
            disabled={items.length === 0}
            style={{ paddingHorizontal: 22 }}
          />
        </View>
      </Animated.View>

      <PlannedMealPrompt
        visible={planPromptOpen && plannedItems.length > 0}
        mealLabel={mealLabel}
        items={plannedItems}
        onChoice={applyPlannedChoice}
      />
    </SafeAreaView>
  );
}


/** Tap to type an exact amount, e.g. 150 g. */
function GramsInput({
  grams,
  label,
  onChange,
}: {
  grams: number;
  label: string;
  onChange: (grams: number) => void;
}) {
  const { colors } = useTheme();
  const [text, setText] = useState(String(Math.round(grams)));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setText(String(Math.round(grams)));
  }, [grams, focused]);

  const commit = () => {
    setFocused(false);
    const value = Number(text.replace(',', '.'));
    if (Number.isFinite(value) && value > 0) onChange(Math.min(5000, Math.round(value)));
    else setText(String(Math.round(grams)));
  };

  return (
    <View
      style={[
        styles.gramsBox,
        { backgroundColor: colors.surfaceMuted, borderColor: focused ? colors.primary : 'transparent' },
      ]}
    >
      <TextInput
        value={text}
        onChangeText={(t) => {
          setText(t);
          // Apply as you type, so tapping Log right away uses the new amount.
          const value = Number(t.replace(',', '.'));
          if (Number.isFinite(value) && value > 0) onChange(Math.min(5000, Math.round(value)));
        }}
        onFocus={() => setFocused(true)}
        onBlur={commit}
        onSubmitEditing={commit}
        keyboardType="numbers-and-punctuation"
        returnKeyType="done"
        selectTextOnFocus
        maxLength={4}
        accessibilityLabel={`Grams of ${label}`}
        style={[styles.gramsText, { color: colors.text }]}
      />
      <AppText variant="labelS" muted>
        g
      </AppText>
    </View>
  );
}

function EmptyKind({ text }: { text: string }) {
  return (
    <AppText muted style={{ textAlign: 'center', paddingVertical: Spacing.lg }}>
      {text}
    </AppText>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { paddingBottom: Spacing.xl },
  pad: { paddingHorizontal: Gutter },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.sm,
  },
  pills: { gap: 8, paddingTop: Spacing.md },
  pill: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: Spacing.md,
  },
  field: {
    flex: 1,
    minHeight: 52,
    borderRadius: 26,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  // Grows to four lines, so a spoken sentence can be read before adding it.
  input: {
    flex: 1,
    fontFamily: Fonts.regular,
    fontSize: 15,
    maxHeight: 84,
    paddingTop: 0,
    paddingBottom: 0,
  },
  plate: { marginTop: Spacing.md, gap: 12 },
  plateImage: { width: '100%', borderRadius: 26 },
  plateClose: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: {
    fontFamily: Fonts.regular,
    fontSize: 15,
    minHeight: 50,
    maxHeight: 112,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  section: { marginTop: Spacing.xl },
  cards: { gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP },
  dot: { width: 6, height: 6, borderRadius: 3 },
  tray: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: Gutter,
    paddingTop: 16,
    shadowColor: '#14161B',
    shadowOpacity: 0.08,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: -6 },
    elevation: 16,
  },
  trayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  trayStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 34,
    borderRadius: 17,
  },
  gramsLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  aiLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  presetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 22,
    paddingLeft: 6,
    paddingRight: 8,
    borderRadius: 11,
    borderWidth: 1,
  },
  extras: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  extra: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 30,
    paddingLeft: 9,
    paddingRight: 12,
    borderRadius: 15,
    borderWidth: 1,
  },
  gramsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 8,
    height: 26,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  gramsText: { minWidth: 28, padding: 0, fontSize: 14, fontWeight: '600', textAlign: 'right' },
  trayStep: { width: 32, height: 34, alignItems: 'center', justifyContent: 'center' },
  macroLine: {
    flexDirection: 'row',
    gap: 16,
    paddingVertical: 12,
  },
  macroItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  trayBar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  traySummary: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  stack: { flexDirection: 'row', minWidth: 38 },
  stackEmpty: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  stackItem: { borderWidth: 2 },
});
