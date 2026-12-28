import type { NavigatorScreenParams } from '@react-navigation/native';
import type { MealType } from '@/types/models';

export type RootStackParamList = {
  Auth: undefined;
  Onboarding: undefined;
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  AddMeal: { mealType?: string; date?: string } | undefined;
  FoodSearch:
    | {
        mealId?: string;
        mealType?: string;
        selectForMeal?: boolean;
        /** Browse/search to star foods without adding to a meal. */
        mode?: 'meal' | 'favorites';
      }
    | undefined;
  BarcodeScanner:
    | { mealId?: string; mode?: 'inventory' | 'meal' | 'canIEat' }
    | undefined;
  MealDetail: { mealId: string };
  DayDetail: { date: string };
  QuickAdd: { foodId?: string; barcode?: string } | undefined;
  Settings: undefined;
  Water: undefined;
  Weight: undefined;
  Favorites: undefined;
  CanIEatThis: { foodId?: string; barcode?: string } | undefined;
  MealPlanner: undefined;
  GroceryList: { regenerate?: boolean } | undefined;
  AddInventoryItem: { barcode?: string } | undefined;
  InventoryItemDetail: { itemId: string };
  ReceiptScan: undefined;
  /** foodId: edit that preset; name: start a new one with it filled in. */
  /** From a logged meal, from the basket (mealType only), or edit a saved one. */
  SaveMeal: { mealId?: string; savedId?: string; mealType?: MealType };
  PresetForm: { foodId?: string; name?: string } | undefined;
};

export type MainTabParamList = {
  /** loggedMealId: a meal just saved from Log food — Today confirms it. */
  Dashboard: { loggedMealId?: string } | undefined;
  History: undefined;
  Progress: undefined;
  /** view: open straight on the shopping list. */
  Inventory: { view?: 'pantry' | 'shopping' } | undefined;
  More: undefined;
};
