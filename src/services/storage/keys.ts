export const StorageKeys = {
  PROFILE: '@diet/profile',
  GOALS: '@diet/goals',
  FOODS: '@diet/foods',
  MEALS: '@diet/meals',
  MEAL_ITEMS: '@diet/meal_items',
  WEIGHT_LOGS: '@diet/weight_logs',
  WATER_LOGS: '@diet/water_logs',
  FAVORITES: '@diet/favorites',
  RECENT_FOODS: '@diet/recent_foods',
  THEME: '@diet/theme',
  NOTIFICATIONS: '@diet/notifications',
  ONBOARDING_DRAFT: '@diet/onboarding_draft',
  LOCAL_USER_ID: '@diet/local_user_id',
  INVENTORY: '@inventory/items',
  PANTRY: '@diet/pantry',
  MEAL_PLANS: '@diet/meal_plans',
  SAVED_MEALS: '@diet/saved_meals',
  GROCERY_LIST: '@diet/grocery_list',
  /** Shared meal library copy; not user data, never synced. */
  PRESET_MEALS: '@diet/preset_meals',
  /** Which photo file belongs to which food, per account; never synced. */
  FOOD_PHOTOS: '@diet/food_photos',
  /** Last copy of the months kept after 2 years; read-only, never uploaded. */
  MONTHS: '@diet/months',
  KEEP_SIGNED_IN: '@auth/keep_signed_in',
} as const;

export type StorageKey = (typeof StorageKeys)[keyof typeof StorageKeys];
