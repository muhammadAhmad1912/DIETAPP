/**
 * Offline-first sync between the phone (AsyncStorage) and Supabase.
 *
 * The phone is always written first, so the app works with no signal.
 * A sync run then:
 *   1. pulls rows changed on the server since the last run (other devices,
 *      or a fresh install restoring its data) and merges them in;
 *   2. pushes every local row whose content differs from what the server
 *      last saw (a per-row signature), and soft-deletes rows that vanished.
 * Nothing is lost offline: unsent changes are simply still "different"
 * next time, so they go up as soon as a run succeeds.
 *
 * Security: only the supabase-js query builder is used (values are always
 * sent as data, never spliced into SQL) and only the public key; row-level
 * security on the server limits every request to the signed-in account.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_NOTIFICATION_SETTINGS, DEFAULT_WATER_GOAL_ML } from '@/constants/config';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase as typedClient, isSupabaseConfigured } from '@/services/supabase/client';
import { cacheGet, cacheSet, setCacheWriteListener } from '@/services/storage/cache';
import { StorageKeys, type StorageKey } from '@/services/storage/keys';
import type { InventoryItem } from '@/types/database';
import type {
  DayMealPlan,
  Food,
  Goals,
  GroceryItem,
  GroceryList,
  Meal,
  MealItem,
  MealType,
  NotificationSettings,
  PlannedFoodItem,
  Profile,
  WaterLog,
  WeightLog,
  SavedMeal,
} from '@/types/models';
import { toDateKey } from '@/utils/dates';
import { cleanSavedItems } from '@/utils/savedMeals';
import { isUuid, toUuid } from '@/utils/uuid';

// Untyped view of the same client: the engine works over many tables generically.
const supabase = typedClient as unknown as SupabaseClient;

// ---------------------------------------------------------------- types

type Row = { id: string } & Record<string, unknown>;
type TableName =
  | 'foods'
  | 'inventory_items'
  | 'goals'
  | 'meals'
  | 'meal_items'
  | 'weight_logs'
  | 'water_logs'
  | 'meal_plan_items'
  | 'grocery_items'
  | 'saved_meals';

/** Push order: parents before children (foreign keys). */
const TABLES: TableName[] = [
  'foods',
  'inventory_items',
  'goals',
  'meals',
  'meal_items',
  'weight_logs',
  'water_logs',
  'meal_plan_items',
  'grocery_items',
  'saved_meals',
];

/** Storage keys whose writes should schedule a sync. */
const SYNCED_KEYS = new Set<StorageKey>([
  StorageKeys.PROFILE,
  StorageKeys.GOALS,
  StorageKeys.FOODS,
  StorageKeys.FAVORITES,
  StorageKeys.MEALS,
  StorageKeys.MEAL_ITEMS,
  StorageKeys.WEIGHT_LOGS,
  StorageKeys.WATER_LOGS,
  StorageKeys.MEAL_PLANS,
  StorageKeys.GROCERY_LIST,
  StorageKeys.SAVED_MEALS,
  StorageKeys.NOTIFICATIONS,
  StorageKeys.PANTRY,
]);

interface SyncState {
  /** `${table}:${uuid}` -> signature of the row as last stored on the server */
  sigs: Record<string, string>;
  /** per table: newest server updated_at already pulled */
  cursors: Partial<Record<TableName, string>>;
  profileSig?: string;
  settingsSig?: string;
}

export type SyncStatus = {
  state: 'idle' | 'syncing' | 'offline' | 'error' | 'blocked';
  /** Local changes not yet on the server (as of the last check). */
  pending: number;
  lastSyncedAt: string | null;
  message: string | null;
};

const OWNER_KEY = '@diet/sync_owner';
const stateKey = (uid: string) => `@diet/sync_state:${uid}`;

// ---------------------------------------------------------------- helpers

const r1 = (n: unknown) => Math.round((Number(n) || 0) * 10) / 10;
const r2 = (n: unknown) => Math.round((Number(n) || 0) * 100) / 100;
const pos = (n: unknown, fallback: number) => (Number(n) > 0 ? Number(n) : fallback);
const sig = (row: Row) => JSON.stringify(row);
const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const FOOD_SOURCES = ['local', 'open_food_facts', 'custom', 'ai'] as const;

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

class OfflineError extends Error {}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Column that identifies a row on the server (water: one row per day). */
const idColumn = (t: TableName) => (t === 'water_logs' ? 'log_date' : 'id');

/** Postgres data errors (bad value, constraint) vs. network/auth problems. */
function isDataError(err: { code?: string } | null | undefined) {
  const code = err?.code ?? '';
  return /^(22|23)/.test(code);
}

function raise(err: { message?: string; code?: string }): never {
  if (!err.code || /network|fetch|timed? ?out|abort/i.test(err.message ?? '')) {
    throw new OfflineError(err.message ?? 'Network unavailable');
  }
  throw new Error(err.message ?? 'Sync failed');
}

/**
 * Server id for a local row. Grocery keys like "name:rice" are the same on
 * every phone, so the account is mixed in: two people with "Rice" must
 * never share one server row.
 */
function rowId(t: TableName, id: string, uid: string): string {
  if (t === 'grocery_items' && !isUuid(id)) return toUuid(`${uid}:${id}`);
  return toUuid(id);
}

// ------------------------------------------------------- local snapshot

interface LocalData {
  profile: Profile | null;
  goals: Goals | null;
  foods: Food[];
  favIds: string[];
  meals: Meal[];
  items: MealItem[];
  weights: WeightLog[];
  water: WaterLog[];
  plans: Record<string, DayMealPlan>;
  grocery: GroceryList | null;
  notifications: NotificationSettings | null;
  pantry: InventoryItem[];
  savedMeals: SavedMeal[];
  /** Account the data is being synced for (keeps generated ids per account). */
  uid: string;
}

async function readLocal(uid: string): Promise<LocalData> {
  const [profile, goals, foods, favIds, meals, items, weights, water, plans, grocery, notifications, pantry, savedMeals] =
    await Promise.all([
      cacheGet<Profile>(StorageKeys.PROFILE),
      cacheGet<Goals>(StorageKeys.GOALS),
      cacheGet<Food[]>(StorageKeys.FOODS),
      cacheGet<string[]>(StorageKeys.FAVORITES),
      cacheGet<Meal[]>(StorageKeys.MEALS),
      cacheGet<MealItem[]>(StorageKeys.MEAL_ITEMS),
      cacheGet<WeightLog[]>(StorageKeys.WEIGHT_LOGS),
      cacheGet<WaterLog[]>(StorageKeys.WATER_LOGS),
      cacheGet<Record<string, DayMealPlan>>(StorageKeys.MEAL_PLANS),
      cacheGet<GroceryList>(StorageKeys.GROCERY_LIST),
      cacheGet<NotificationSettings>(StorageKeys.NOTIFICATIONS),
      cacheGet<InventoryItem[]>(StorageKeys.PANTRY),
      cacheGet<SavedMeal[]>(StorageKeys.SAVED_MEALS),
    ]);
  return {
    profile,
    goals,
    foods: foods ?? [],
    favIds: favIds ?? [],
    meals: meals ?? [],
    items: items ?? [],
    weights: weights ?? [],
    water: water ?? [],
    plans: plans ?? {},
    grocery,
    notifications,
    pantry: pantry ?? [],
    savedMeals: savedMeals ?? [],
    uid,
  };
}

// -------------------------------------------- local -> server row shapes

function serverRows(d: LocalData): Record<TableName, Row[]> {
  const foodIds = new Set(d.foods.map((f) => f.id));
  const pantryIds = new Set(d.pantry.map((p) => p.id));
  const mealIds = new Set(d.meals.map((m) => m.id));
  const favs = new Set(d.favIds);
  const seenBarcodes = new Set<string>();

  const foods: Row[] = d.foods.map((f) => {
    let barcode = f.barcode?.trim() || null;
    if (barcode && seenBarcodes.has(barcode)) barcode = null; // server: one per account
    if (barcode) seenBarcodes.add(barcode);
    return {
      id: toUuid(f.id),
      name: f.name,
      brand: f.brand ?? null,
      barcode,
      serving_size_g: r1(pos(f.serving_size_g, 100)),
      calories: r1(Math.max(0, f.calories)),
      protein_g: r1(Math.max(0, f.protein_g)),
      carbs_g: r1(Math.max(0, f.carbs_g)),
      fat_g: r1(Math.max(0, f.fat_g)),
      fiber_g: f.fiber_g == null ? null : r1(Math.max(0, f.fiber_g)),
      source: (FOOD_SOURCES as readonly string[]).includes(f.source) ? f.source : 'custom',
      is_favorite: Boolean(f.is_favorite || favs.has(f.id)),
      last_used_at: f.last_used_at ?? null,
    };
  });

  const goals: Row[] = d.goals
    ? [
        {
          id: toUuid(d.goals.id),
          calorie_goal: Math.max(1, Math.round(d.goals.calorie_goal)),
          protein_g: r1(d.goals.protein_g),
          carbs_g: r1(d.goals.carbs_g),
          fat_g: r1(d.goals.fat_g),
          effective_from: d.goals.effective_from,
        },
      ]
    : [];

  const meals: Row[] = d.meals
    .filter((m) => MEAL_TYPES.includes(m.meal_type))
    .map((m) => ({
      id: toUuid(m.id),
      name: m.name || 'Meal',
      meal_type: m.meal_type,
      logged_at: m.logged_at,
      log_date: toDateKey(m.logged_at),
      notes: m.notes ?? null,
    }));

  const meal_items: Row[] = d.items
    .filter((i) => mealIds.has(i.meal_id))
    .map((i) => ({
      id: toUuid(i.id),
      meal_id: toUuid(i.meal_id),
      food_id: i.food_id && foodIds.has(i.food_id) ? toUuid(i.food_id) : null,
      pantry_item_id:
        i.pantry_item_id && pantryIds.has(i.pantry_item_id) ? toUuid(i.pantry_item_id) : null,
      food_name: i.food_name || 'Food',
      servings: r2(pos(i.servings, 1)),
      serving_size_g: r1(pos(i.serving_size_g, 1)),
      calories: r1(Math.max(0, i.calories)),
      protein_g: r1(Math.max(0, i.protein_g)),
      carbs_g: r1(Math.max(0, i.carbs_g)),
      fat_g: r1(Math.max(0, i.fat_g)),
    }));

  // One weigh-in per day on the server: keep the newest of any same-day pair.
  const weightByDay = new Map<string, WeightLog>();
  for (const w of d.weights) {
    const day = toDateKey(w.logged_at);
    const prev = weightByDay.get(day);
    if (!prev || Date.parse(w.logged_at) > Date.parse(prev.logged_at)) weightByDay.set(day, w);
  }
  const weight_logs: Row[] = [...weightByDay.values()]
    .filter((w) => w.weight_kg > 0 && w.weight_kg < 700)
    .map((w) => ({
      id: toUuid(w.id),
      weight_kg: r1(w.weight_kg),
      logged_at: w.logged_at,
      log_date: toDateKey(w.logged_at),
      notes: w.notes ?? null,
    }));

  // Water: the phone keeps every drink (for the day timeline); the server
  // keeps one row per day with the total. Its identity is the date.
  const waterDays = new Map<string, { total: number; last: string }>();
  for (const w of d.water) {
    if (!(w.amount_ml > 0)) continue;
    const day = toDateKey(w.logged_at);
    const cur = waterDays.get(day) ?? { total: 0, last: w.logged_at };
    cur.total += w.amount_ml;
    if (Date.parse(w.logged_at) > Date.parse(cur.last)) cur.last = w.logged_at;
    waterDays.set(day, cur);
  }
  const water_logs: Row[] = [...waterDays.entries()]
    .filter(([, v]) => Math.round(v.total) > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, v]) => ({
      id: day,
      amount_ml: Math.min(20000, Math.round(v.total)),
      logged_at: v.last,
      log_date: day,
    }));

  const meal_plan_items: Row[] = [];
  for (const plan of Object.values(d.plans)) {
    for (const type of MEAL_TYPES) {
      for (const it of plan.slots?.[type] ?? []) {
        if (!(it.grams > 0)) continue;
        meal_plan_items.push({
          id: toUuid(it.id),
          plan_date: plan.date,
          meal_type: type,
          food_id: it.food_id && foodIds.has(it.food_id) ? toUuid(it.food_id) : null,
          food_name: it.food_name || 'Food',
          grams: r1(it.grams),
          serving_size_g: r1(pos(it.serving_size_g, 100)),
          calories: r1(it.calories),
          protein_g: r1(it.protein_g),
          carbs_g: r1(it.carbs_g),
          fat_g: r1(it.fat_g),
        });
      }
    }
  }

  const grocery_items: Row[] = (d.grocery?.items ?? []).map((g) => ({
    // Grocery keys like "name:rice" are the same on every phone, so mix in
    // the account: two people with "Rice" must not share one server row.
    id: rowId('grocery_items', g.id, d.uid),
    food_id: g.food_id && foodIds.has(g.food_id) ? toUuid(g.food_id) : null,
    name: g.name || 'Item',
    total_grams: r1(g.total_grams),
    serving_size_g: r1(pos(g.serving_size_g, 100)),
    note: g.note ?? null,
    checked: Boolean(g.checked),
    manual: Boolean(g.manual),
    source_count: Math.max(1, Math.round(g.source_count || 1)),
    plan_dates: g.dates ?? [],
    quantity: g.quantity && g.quantity > 0 ? r2(g.quantity) : null,
    unit: g.unit ?? null,
    pantry_item_id:
      g.pantry_item_id && pantryIds.has(g.pantry_item_id) ? toUuid(g.pantry_item_id) : null,
  }));

  const saved_meals: Row[] = d.savedMeals.map((m) => ({
    id: toUuid(m.id),
    name: m.name,
    meal_type: m.meal_type,
    items: cleanSavedItems(m.items),
  }));

  const seenPantryBarcodes = new Set<string>();
  const nn = (v: unknown) => (v == null || v === '' ? null : r1(Math.max(0, Number(v))));
  const inventory_items: Row[] = d.pantry.map((p) => {
    let barcode = p.barcode?.trim() || null;
    if (barcode && seenPantryBarcodes.has(barcode)) barcode = null;
    if (barcode) seenPantryBarcodes.add(barcode);
    return {
      id: toUuid(p.id),
      name: p.name || 'Item',
      brand: p.brand ?? null,
      barcode,
      quantity: r2(Math.max(0, Number(p.quantity) || 0)),
      unit: p.unit || 'pcs',
      category: p.category ?? null,
      notes: p.notes ?? null,
      image_url: p.image_url ?? null,
      calories: nn(p.calories),
      protein_g: nn(p.protein_g),
      carbs_g: nn(p.carbs_g),
      fat_g: nn(p.fat_g),
      serving_size_g: p.serving_size_g ? r1(pos(p.serving_size_g, 100)) : null,
      source: p.source || 'manual',
      expiry_date: p.expiry_date ?? null,
      low_at: nn(p.low_at),
      unit_size_g: p.unit_size_g && p.unit_size_g > 0 ? r1(p.unit_size_g) : null,
      usual_qty: p.usual_qty && p.usual_qty > 0 ? r2(p.usual_qty) : null,
      shop_skip: Boolean(p.shop_skip),
    };
  });

  return {
    foods,
    inventory_items,
    goals,
    meals,
    meal_items,
    weight_logs,
    water_logs,
    meal_plan_items,
    grocery_items,
    saved_meals,
  };
}

function profileRow(p: Profile): Row {
  return {
    id: 'profile',
    age: p.age ?? null,
    height_cm: p.height_cm ? r1(p.height_cm) : null,
    weight_kg: p.weight_kg ? r1(p.weight_kg) : null,
    sex: p.sex ?? null,
    activity_level: p.activity_level ?? null,
    goal: p.goal ?? null,
    water_goal_ml: Math.max(1, Math.round(p.water_goal_ml || DEFAULT_WATER_GOAL_ML)),
    theme_preference: p.theme_preference ?? 'system',
    onboarding_completed: Boolean(p.onboarding_completed),
  };
}

// -------------------------------------------- server -> local (restore)

type Remote = Record<string, any> & { id: string; updated_at: string; deleted_at?: string | null };

function num(v: unknown, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function mergeById<T extends { id: string }>(
  table: TableName,
  local: T[],
  remote: Remote[],
  toLocal: (r: Remote, existing?: T) => T,
  currentSig: (localRow: T) => string | null,
  state: SyncState,
  onAfter?: (merged: T[]) => void,
  idOf: (id: string) => string = toUuid,
): { rows: T[]; changed: boolean } {
  const rows = [...local];
  const index = new Map(rows.map((row, i) => [idOf(row.id), i]));
  let changed = false;
  const removed = new Set<number>();

  for (const r of remote) {
    const key = `${table}:${r.id}`;
    const i = index.get(r.id);
    if (i != null) {
      const localSig = currentSig(rows[i]!);
      const untouched = localSig === state.sigs[key];
      if (!untouched) continue; // local edit wins; it will be pushed
      if (r.deleted_at) {
        removed.add(i);
        delete state.sigs[key];
      } else {
        rows[i] = toLocal(r, rows[i]);
      }
      changed = true;
    } else if (!r.deleted_at) {
      rows.push(toLocal(r));
      index.set(r.id, rows.length - 1);
      changed = true;
    }
  }
  const out = removed.size ? rows.filter((_, i) => !removed.has(i)) : rows;
  onAfter?.(out);
  return { rows: out, changed };
}

// ------------------------------------------------------------ the engine

let currentUser: string | null = null;
let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let applyingRemote = false;
let status: SyncStatus = { state: 'idle', pending: 0, lastSyncedAt: null, message: null };
const statusListeners = new Set<(s: SyncStatus) => void>();
const remoteListeners = new Set<() => void>();

function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  statusListeners.forEach((l) => l(status));
}

export function getSyncStatus() {
  return status;
}
export function subscribeSyncStatus(l: (s: SyncStatus) => void) {
  statusListeners.add(l);
  return () => {
    statusListeners.delete(l);
  };
}
/** Fires after server data was merged into the phone (UI should re-read). */
export function subscribeRemoteChanges(l: () => void) {
  remoteListeners.add(l);
  return () => {
    remoteListeners.delete(l);
  };
}

setCacheWriteListener((key) => {
  if (!applyingRemote && SYNCED_KEYS.has(key)) requestSync(2500);
});

export function setSyncUser(uid: string | null) {
  currentUser = uid;
  if (!uid) {
    if (timer) clearTimeout(timer);
    setStatus({ state: 'idle', pending: 0, message: null });
  }
}

/** Debounced: many quick edits become one upload. */
export function requestSync(delayMs = 0) {
  if (!currentUser || !isSupabaseConfigured) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void syncNow();
  }, delayMs);
}

/** Run one sync (or join the one in progress). Never throws. */
export async function syncNow(): Promise<SyncStatus> {
  if (!currentUser || !isSupabaseConfigured) return status;
  if (running) {
    again = true;
    await running;
    return status;
  }
  running = (async () => {
    do {
      again = false;
      const uid = currentUser;
      if (!uid) break;
      setStatus({ state: 'syncing' });
      try {
        await runOnce(uid);
        setStatus({ state: 'idle', pending: 0, lastSyncedAt: new Date().toISOString(), message: null });
      } catch (e) {
        if (e instanceof BlockedError) {
          setStatus({ state: 'blocked', message: e.message });
        } else if (e instanceof OfflineError) {
          setStatus({ state: 'offline', message: 'Offline — changes are saved on this phone' });
        } else {
          setStatus({ state: 'error', message: e instanceof Error ? e.message : 'Sync failed' });
        }
      }
    } while (again);
  })();
  try {
    await running;
  } finally {
    running = null;
  }
  return status;
}

class BlockedError extends Error {}

async function loadState(uid: string): Promise<SyncState> {
  const raw = await AsyncStorage.getItem(stateKey(uid));
  const state: SyncState = raw ? JSON.parse(raw) : { sigs: {}, cursors: {} };
  // Water used to be one server row per drink (keyed by uuid); now per day.
  for (const key of Object.keys(state.sigs)) {
    if (key.startsWith('water_logs:') && !DATE_RE.test(key.slice(11))) delete state.sigs[key];
  }
  return state;
}
async function saveState(uid: string, state: SyncState) {
  await AsyncStorage.setItem(stateKey(uid), JSON.stringify(state));
}

async function countPending(d: LocalData, state: SyncState) {
  const rows = serverRows(d);
  let n = 0;
  const live = new Set<string>();
  for (const t of TABLES) {
    for (const row of rows[t]) {
      const key = `${t}:${row.id}`;
      live.add(key);
      if (state.sigs[key] !== sig(row)) n++;
    }
  }
  for (const key of Object.keys(state.sigs)) if (!live.has(key)) n++;
  return n;
}

async function runOnce(uid: string) {
  // Make sure the phone's data belongs to this account before uploading it.
  const owner = await AsyncStorage.getItem(OWNER_KEY);
  if (owner && owner !== uid) {
    const prev = await loadState(owner);
    const pendingForOther = await countPending(await readLocal(owner), prev);
    if (pendingForOther > 0) {
      throw new BlockedError(
        'This phone has unsynced data from another account. Sign in to that account to upload it first.',
      );
    }
    // Everything here is already safe in the other account: start clean.
    applyingRemote = true;
    try {
      await AsyncStorage.multiRemove([...SYNCED_KEYS]);
    } finally {
      applyingRemote = false;
    }
  }
  if (owner !== uid) await AsyncStorage.setItem(OWNER_KEY, uid);

  const state = await loadState(uid);
  const pulled = await pull(uid, state);
  await saveState(uid, state);
  if (pulled) remoteListeners.forEach((l) => l());
  await push(uid, state);
  await saveState(uid, state);
}

// ------------------------------------------------------------------ pull

async function fetchChanged(table: TableName, since: string | undefined): Promise<Remote[]> {
  const out: Remote[] = [];
  let cursor = since ?? '1970-01-01T00:00:00Z';
  for (;;) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .gt('updated_at', cursor)
      .order('updated_at', { ascending: true })
      .limit(1000);
    if (error) raise(error);
    const rows = (data ?? []) as Remote[];
    out.push(...rows);
    if (rows.length < 1000) break;
    cursor = rows[rows.length - 1]!.updated_at;
  }
  return out;
}

async function pull(uid: string, state: SyncState): Promise<boolean> {
  const remote = {} as Record<TableName, Remote[]>;
  for (const t of TABLES) remote[t] = await fetchChanged(t, state.cursors[t]);
  const [{ data: prof, error: pErr }, { data: settings, error: sErr }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
    supabase.from('user_settings').select('*').eq('user_id', uid).maybeSingle(),
  ]);
  if (pErr) raise(pErr);
  if (sErr) raise(sErr);

  const d = await readLocal(uid);
  const now = new Date().toISOString();
  const localProfileId = d.profile?.id ?? uid;
  let changed = false;
  // Signatures of the phone's rows *before* merging: a row is "untouched"
  // when this still equals what the server last saw.
  const before = new Map<string, string>();
  const prevSigs = { ...state.sigs };
  {
    const pre = serverRows(d);
    for (const t of TABLES) for (const row of pre[t]) before.set(`${t}:${row.id}`, sig(row));
  }
  const sigOf = (t: TableName, _data: LocalData, id: string) =>
    before.get(`${t}:${rowId(t, id, uid)}`) ?? null;

  // profile
  if (prof) {
    const p = prof as Remote;
    const untouched = !d.profile || sig(profileRow(d.profile)) === state.profileSig;
    if (untouched && (d.profile || p.onboarding_completed)) {
      d.profile = {
        id: localProfileId,
        age: num(p.age, d.profile?.age ?? 0),
        height_cm: num(p.height_cm, d.profile?.height_cm ?? 0),
        weight_kg: num(p.weight_kg, d.profile?.weight_kg ?? 0),
        sex: p.sex ?? d.profile?.sex ?? 'other',
        activity_level: p.activity_level ?? d.profile?.activity_level ?? 'moderate',
        goal: p.goal ?? d.profile?.goal ?? 'maintain',
        onboarding_completed: Boolean(p.onboarding_completed),
        theme_preference: p.theme_preference ?? 'system',
        water_goal_ml: num(p.water_goal_ml, DEFAULT_WATER_GOAL_ML),
        created_at: d.profile?.created_at ?? p.created_at ?? now,
        updated_at: p.updated_at ?? now,
      };
      const nextSig = sig(profileRow(d.profile));
      if (nextSig !== state.profileSig) changed = true;
      state.profileSig = nextSig;
    }
  }

  // foods (drop never-synced seed duplicates of restored foods)
  {
    const unsyncedByName = new Map<string, number>();
    d.foods.forEach((f, i) => {
      if (!state.sigs[`foods:${toUuid(f.id)}`]) {
        unsyncedByName.set(`${f.name.toLowerCase()}|${(f.brand ?? '').toLowerCase()}`, i);
      }
    });
    const drop = new Set<number>();
    for (const r of remote.foods) {
      if (r.deleted_at) continue;
      const k = `${String(r.name).toLowerCase()}|${String(r.brand ?? '').toLowerCase()}`;
      const i = unsyncedByName.get(k);
      if (i != null && toUuid(d.foods[i]!.id) !== r.id && d.foods[i]!.source === 'local') drop.add(i);
    }
    if (drop.size) d.foods = d.foods.filter((_, i) => !drop.has(i));

    const res = mergeById<Food>(
      'foods',
      d.foods,
      remote.foods,
      (r, existing) => ({
        id: r.id,
        name: r.name,
        brand: r.brand ?? null,
        barcode: r.barcode ?? null,
        image_url: existing?.image_url ?? null,
        serving_size_g: num(r.serving_size_g, 100),
        calories: num(r.calories),
        protein_g: num(r.protein_g),
        carbs_g: num(r.carbs_g),
        fat_g: num(r.fat_g),
        fiber_g: r.fiber_g == null ? null : num(r.fiber_g),
        source: r.source,
        is_favorite: Boolean(r.is_favorite),
        last_used_at: r.last_used_at ?? null,
        created_at: r.created_at ?? now,
        updated_at: r.updated_at ?? now,
      }),
      (f) => sigOf('foods', d, f.id),
      state,
    );
    d.foods = res.rows;
    d.favIds = d.foods.filter((f) => f.is_favorite).map((f) => f.id);
    changed ||= res.changed || drop.size > 0;
  }

  // pantry
  {
    const res = mergeById<InventoryItem>(
      'inventory_items',
      d.pantry,
      remote.inventory_items,
      (r) => ({
        id: r.id,
        user_id: uid,
        name: r.name,
        brand: r.brand ?? null,
        barcode: r.barcode ?? null,
        quantity: num(r.quantity),
        unit: r.unit ?? 'pcs',
        category: r.category ?? null,
        notes: r.notes ?? null,
        image_url: r.image_url ?? null,
        calories: r.calories == null ? null : num(r.calories),
        protein_g: r.protein_g == null ? null : num(r.protein_g),
        carbs_g: r.carbs_g == null ? null : num(r.carbs_g),
        fat_g: r.fat_g == null ? null : num(r.fat_g),
        serving_size_g: r.serving_size_g == null ? null : num(r.serving_size_g),
        source: r.source ?? 'manual',
        expiry_date: r.expiry_date ?? null,
        low_at: r.low_at == null ? null : num(r.low_at),
        unit_size_g: r.unit_size_g == null ? null : num(r.unit_size_g),
        usual_qty: r.usual_qty == null ? null : num(r.usual_qty),
        shop_skip: Boolean(r.shop_skip),
        deleted_at: null,
        created_at: r.created_at ?? now,
        updated_at: r.updated_at ?? now,
      }),
      (p) => sigOf('inventory_items', d, p.id),
      state,
    );
    d.pantry = res.rows;
    changed ||= res.changed;
  }

  // goals: the phone keeps the newest live row
  {
    const live = remote.goals
      .filter((g) => !g.deleted_at)
      .sort((a, b) => String(b.effective_from).localeCompare(String(a.effective_from)));
    const g = live[0];
    if (g) {
      const untouched = !d.goals || sigOf('goals', d, d.goals.id) === state.sigs[`goals:${toUuid(d.goals.id)}`];
      if (untouched) {
        d.goals = {
          id: g.id,
          profile_id: localProfileId,
          calorie_goal: num(g.calorie_goal, 2000),
          protein_g: num(g.protein_g),
          carbs_g: num(g.carbs_g),
          fat_g: num(g.fat_g),
          effective_from: g.effective_from,
          created_at: g.created_at ?? now,
          updated_at: g.updated_at ?? now,
        };
        changed = true;
      }
    }
  }

  const simple = <T extends { id: string }>(
    t: TableName,
    local: T[],
    toLocal: (r: Remote, existing?: T) => T,
  ): T[] => {
    const res = mergeById<T>(
      t,
      local,
      remote[t],
      toLocal,
      (row) => sigOf(t, d, row.id),
      state,
      undefined,
      (id) => rowId(t, id, uid),
    );
    changed ||= res.changed;
    return res.rows;
  };

  d.meals = simple<Meal>('meals', d.meals, (r) => ({
    id: r.id,
    profile_id: localProfileId,
    name: r.name,
    meal_type: r.meal_type,
    logged_at: r.logged_at,
    notes: r.notes ?? null,
    created_at: r.created_at ?? now,
    updated_at: r.updated_at ?? now,
  }));
  d.items = simple<MealItem>('meal_items', d.items, (r, existing) => ({
    id: r.id,
    meal_id: r.meal_id,
    food_id: r.food_id ?? null,
    pantry_item_id: r.pantry_item_id ?? null,
    pantry_used: existing?.pantry_used ?? null,
    food_name: r.food_name,
    servings: num(r.servings, 1),
    serving_size_g: num(r.serving_size_g, 1),
    calories: num(r.calories),
    protein_g: num(r.protein_g),
    carbs_g: num(r.carbs_g),
    fat_g: num(r.fat_g),
    created_at: r.created_at ?? now,
  }));
  // Children of meals that were deleted remotely go too.
  {
    const mealIds = new Set(d.meals.map((m) => m.id));
    const before = d.items.length;
    d.items = d.items.filter((i) => mealIds.has(i.meal_id));
    changed ||= d.items.length !== before;
  }
  d.weights = simple<WeightLog>('weight_logs', d.weights, (r) => ({
    id: r.id,
    profile_id: localProfileId,
    weight_kg: num(r.weight_kg),
    logged_at: r.logged_at,
    notes: r.notes ?? null,
    created_at: r.created_at ?? now,
  }));
  // Water: server rows are day totals. Replace a day's drinks only when the
  // phone hasn't changed that day since the last sync and the totals differ.
  for (const r of remote.water_logs) {
    const day = String(r.log_date);
    const key = `water_logs:${day}`;
    if (before.get(key) !== prevSigs[key]) continue; // local edit wins
    const local = d.water.filter((w) => toDateKey(w.logged_at) === day);
    const localTotal = local.reduce((sum, w) => sum + w.amount_ml, 0);
    const target = r.deleted_at ? 0 : num(r.amount_ml);
    if (Math.round(localTotal) === Math.round(target)) continue;
    d.water = d.water.filter((w) => toDateKey(w.logged_at) !== day);
    if (target > 0) {
      d.water.push({
        id: r.id,
        profile_id: localProfileId,
        amount_ml: target,
        logged_at: r.logged_at,
        created_at: r.created_at ?? now,
      });
    }
    changed = true;
  }

  // meal plans: flatten, merge, rebuild the per-day map
  {
    type Flat = PlannedFoodItem & { plan_date: string; meal_type: MealType };
    const flat: Flat[] = [];
    for (const plan of Object.values(d.plans)) {
      for (const type of MEAL_TYPES) {
        for (const it of plan.slots?.[type] ?? []) flat.push({ ...it, plan_date: plan.date, meal_type: type });
      }
    }
    const merged = simple<Flat>('meal_plan_items', flat, (r) => ({
      id: r.id,
      food_id: r.food_id ?? null,
      food_name: r.food_name,
      grams: num(r.grams),
      calories: num(r.calories),
      protein_g: num(r.protein_g),
      carbs_g: num(r.carbs_g),
      fat_g: num(r.fat_g),
      serving_size_g: num(r.serving_size_g, 100),
      plan_date: r.plan_date,
      meal_type: r.meal_type,
    }));
    const plans: Record<string, DayMealPlan> = {};
    for (const it of merged) {
      const plan = (plans[it.plan_date] ??= {
        date: it.plan_date,
        slots: { breakfast: [], lunch: [], dinner: [], snack: [] },
        updated_at: d.plans[it.plan_date]?.updated_at ?? now,
      });
      const { plan_date: _d, meal_type, ...item } = it;
      plan.slots[meal_type].push(item);
    }
    d.plans = plans;
  }

  // grocery list
  {
    const items = simple<GroceryItem>('grocery_items', d.grocery?.items ?? [], (r, existing) => ({
      id: r.id,
      quantity: r.quantity == null ? null : num(r.quantity),
      unit: r.unit ?? null,
      pantry_item_id: r.pantry_item_id ?? null,
      bought_at: existing?.bought_at ?? null,
      food_id: r.food_id ?? null,
      name: r.name,
      total_grams: num(r.total_grams),
      serving_size_g: num(r.serving_size_g, 100),
      source_count: num(r.source_count, 1),
      dates: r.plan_dates ?? [],
      checked: Boolean(r.checked),
      manual: Boolean(r.manual),
      note: r.note ?? null,
    }));
    if (d.grocery || items.length) {
      d.grocery = {
        generated_at: d.grocery?.generated_at ?? now,
        range_start: d.grocery?.range_start ?? toDateKey(),
        range_end: d.grocery?.range_end ?? toDateKey(),
        items,
      };
    }
  }

  d.savedMeals = simple<SavedMeal>('saved_meals', d.savedMeals, (r) => ({
    id: r.id,
    name: r.name,
    meal_type: r.meal_type,
    items: cleanSavedItems(r.items),
    created_at: r.created_at ?? now,
    updated_at: r.updated_at ?? now,
  }));

  // reminder settings
  if (settings && settings.notifications && Object.keys(settings.notifications).length) {
    const untouched = !d.notifications || JSON.stringify(d.notifications) === state.settingsSig;
    if (untouched) {
      d.notifications = { ...DEFAULT_NOTIFICATION_SETTINGS, ...settings.notifications };
      state.settingsSig = JSON.stringify(d.notifications);
      changed = true;
    }
  }

  // Remember what the server now holds for every merged row.
  const rows = serverRows(d);
  for (const t of TABLES) {
    const ids = new Set(remote[t].map((r) => String(r[idColumn(t)])));
    for (const row of rows[t]) {
      const key = `${t}:${row.id}`;
      if (!ids.has(row.id)) continue;
      // A row edited on the phone keeps its pending upload.
      if (before.has(key) && before.get(key) !== prevSigs[key]) continue;
      state.sigs[key] = sig(row);
    }
    for (const r of remote[t]) {
      const key = `${t}:${r[idColumn(t)]}`;
      if (r.deleted_at && !rows[t].some((row) => row.id === String(r[idColumn(t)]))) delete state.sigs[key];
    }
    const newest = remote[t][remote[t].length - 1]?.updated_at;
    if (newest) state.cursors[t] = newest;
  }

  if (!changed) return false;
  applyingRemote = true;
  try {
    await Promise.all([
      d.profile ? cacheSet(StorageKeys.PROFILE, d.profile) : Promise.resolve(),
      d.goals ? cacheSet(StorageKeys.GOALS, d.goals) : Promise.resolve(),
      cacheSet(StorageKeys.FOODS, d.foods),
      cacheSet(StorageKeys.FAVORITES, d.favIds),
      cacheSet(StorageKeys.MEALS, d.meals),
      cacheSet(StorageKeys.MEAL_ITEMS, d.items),
      cacheSet(StorageKeys.WEIGHT_LOGS, d.weights),
      cacheSet(StorageKeys.WATER_LOGS, d.water),
      cacheSet(StorageKeys.MEAL_PLANS, d.plans),
      d.grocery ? cacheSet(StorageKeys.GROCERY_LIST, d.grocery) : Promise.resolve(),
      d.notifications ? cacheSet(StorageKeys.NOTIFICATIONS, d.notifications) : Promise.resolve(),
      cacheSet(StorageKeys.PANTRY, d.pantry),
      cacheSet(StorageKeys.SAVED_MEALS, d.savedMeals),
    ]);
  } finally {
    applyingRemote = false;
  }
  return true;
}

// ------------------------------------------------------------------ push

async function push(uid: string, state: SyncState) {
  const d = await readLocal(uid);
  const rows = serverRows(d);
  const now = new Date().toISOString();

  // Deletions first (newest children first) so unique "one per day" rules
  // never clash with a replacement row.
  for (const t of [...TABLES].reverse()) {
    const live = new Set(rows[t].map((r) => r.id));
    const gone = Object.keys(state.sigs)
      .filter((k) => k.startsWith(`${t}:`))
      .map((k) => k.slice(t.length + 1))
      .filter((id) => !live.has(id));
    for (const ids of chunk(gone, 100)) {
      const { error } = await supabase
        .from(t)
        .update({ deleted_at: now })
        .eq('user_id', uid)
        .in(idColumn(t), ids);
      if (error) raise(error);
      for (const id of ids) delete state.sigs[`${t}:${id}`];
    }
  }

  for (const t of TABLES) {
    const changed = rows[t].filter((r) => state.sigs[`${t}:${r.id}`] !== sig(r));
    for (const batch of chunk(changed, 200)) {
      const toServer = (r: Row) => {
        if (t !== 'water_logs') return { ...r, user_id: uid, deleted_at: null };
        const { id: _day, ...rest } = r; // the server keeps its own id for the day
        return { ...rest, user_id: uid, deleted_at: null };
      };
      const onConflict = t === 'water_logs' ? 'user_id,log_date' : 'id';
      const payload = batch.map(toServer);
      const { error } = await supabase.from(t).upsert(payload, { onConflict });
      if (error && !isDataError(error)) raise(error);
      if (error) {
        // One bad row must not block the rest: retry one by one.
        for (const r of batch) {
          const res = await supabase
            .from(t)
            .upsert(toServer(r), { onConflict });
          if (res.error && !isDataError(res.error)) raise(res.error);
          if (res.error) console.warn(`[sync] skipped a ${t} row: ${res.error.message}`);
          state.sigs[`${t}:${r.id}`] = sig(r);
        }
      } else {
        for (const r of batch) state.sigs[`${t}:${r.id}`] = sig(r);
      }
    }
    await saveState(uid, state); // progress survives a dropped connection
  }

  if (d.profile) {
    const p = profileRow(d.profile);
    const s = sig(p);
    if (s !== state.profileSig) {
      const { id: _id, ...fields } = p;
      const { error } = await supabase.from('profiles').upsert({ id: uid, ...fields }, { onConflict: 'id' });
      if (error) raise(error);
      state.profileSig = s;
    }
  }

  if (d.notifications) {
    const s = JSON.stringify(d.notifications);
    if (s !== state.settingsSig) {
      const { error } = await supabase
        .from('user_settings')
        .upsert({ user_id: uid, notifications: d.notifications }, { onConflict: 'user_id' });
      if (error) raise(error);
      state.settingsSig = s;
    }
  }
}

/** For the status line: how many local changes are waiting. */
export async function refreshPendingCount() {
  if (!currentUser) return;
  const n = await countPending(await readLocal(currentUser), await loadState(currentUser));
  setStatus({ pending: n });
}
