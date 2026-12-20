/**
 * Pantry, phone-first. Every change is saved on the phone immediately and
 * uploaded by the sync engine (src/services/sync/engine.ts) when online,
 * so the pantry works with no signal.
 */
import type { InventoryItem } from '@/types/database';
import { cacheGet, cacheSet } from '@/services/storage/cache';
import { StorageKeys } from '@/services/storage/keys';
import { createId } from '@/utils/dates';

export type InventoryDraft = {
  name: string;
  brand?: string | null;
  barcode?: string | null;
  quantity?: number;
  unit?: string;
  category?: string | null;
  notes?: string | null;
  image_url?: string | null;
  calories?: number | null;
  protein_g?: number | null;
  carbs_g?: number | null;
  fat_g?: number | null;
  serving_size_g?: number | null;
  source?: string;
  expiry_date?: string | null;
  low_at?: number | null;
  unit_size_g?: number | null;
  usual_qty?: number | null;
  shop_skip?: boolean;
};

async function readAll(): Promise<InventoryItem[]> {
  return (await cacheGet<InventoryItem[]>(StorageKeys.PANTRY)) ?? [];
}

async function writeAll(items: InventoryItem[]) {
  await cacheSet(StorageKeys.PANTRY, items);
}

const byNewest = (a: InventoryItem, b: InventoryItem) => b.updated_at.localeCompare(a.updated_at);

/** The pantry as saved on this phone, newest first. */
export async function fetchInventory(_userId?: string): Promise<InventoryItem[]> {
  return (await readAll()).sort(byNewest);
}

export async function findByBarcode(barcode: string): Promise<InventoryItem | null> {
  const code = barcode.trim();
  if (!code) return null;
  return (await readAll()).find((i) => i.barcode === code) ?? null;
}

/** Add an item; if the barcode is already in the pantry, add to its quantity. */
export async function upsertInventoryFromBarcode(
  userId: string,
  draft: InventoryDraft,
): Promise<InventoryItem> {
  const items = await readAll();
  const now = new Date().toISOString();
  const barcode = draft.barcode?.trim() || null;

  if (barcode) {
    const idx = items.findIndex((i) => i.barcode === barcode);
    if (idx >= 0) {
      const ex = items[idx]!;
      const next: InventoryItem = {
        ...ex,
        quantity: Number(ex.quantity) + (draft.quantity ?? 1),
        name: draft.name || ex.name,
        brand: draft.brand ?? ex.brand,
        image_url: draft.image_url ?? ex.image_url,
        calories: draft.calories ?? ex.calories,
        protein_g: draft.protein_g ?? ex.protein_g,
        carbs_g: draft.carbs_g ?? ex.carbs_g,
        fat_g: draft.fat_g ?? ex.fat_g,
        serving_size_g: draft.serving_size_g ?? ex.serving_size_g,
        source: draft.source ?? ex.source,
        expiry_date: draft.expiry_date ?? ex.expiry_date,
        low_at: draft.low_at ?? ex.low_at,
        unit_size_g: draft.unit_size_g ?? ex.unit_size_g,
        shop_skip: false,
        updated_at: now,
      };
      items[idx] = next;
      await writeAll(items);
      return next;
    }
  }

  const item: InventoryItem = {
    id: createId(),
    user_id: userId,
    name: draft.name.trim() || 'Item',
    brand: draft.brand ?? null,
    barcode,
    quantity: Math.max(0, draft.quantity ?? 1),
    unit: draft.unit ?? 'pcs',
    category: draft.category ?? null,
    notes: draft.notes ?? null,
    image_url: draft.image_url ?? null,
    calories: draft.calories ?? null,
    protein_g: draft.protein_g ?? null,
    carbs_g: draft.carbs_g ?? null,
    fat_g: draft.fat_g ?? null,
    serving_size_g: draft.serving_size_g ?? null,
    source: draft.source ?? 'manual',
    expiry_date: draft.expiry_date ?? null,
    low_at: draft.low_at ?? null,
    unit_size_g: draft.unit_size_g ?? null,
    usual_qty: draft.usual_qty ?? ((draft.quantity ?? 1) > 0 ? draft.quantity ?? 1 : null),
    shop_skip: false,
    deleted_at: null,
    created_at: now,
    updated_at: now,
  };
  items.unshift(item);
  await writeAll(items);
  return item;
}

export async function createInventoryItem(
  userId: string,
  draft: InventoryDraft,
): Promise<InventoryItem> {
  return upsertInventoryFromBarcode(userId, draft);
}

export async function updateInventoryItem(
  _userId: string,
  id: string,
  patch: Partial<InventoryDraft> & { quantity?: number },
): Promise<InventoryItem> {
  const items = await readAll();
  const idx = items.findIndex((i) => i.id === id);
  if (idx < 0) throw new Error('Item not found');
  const prev = items[idx]!;
  const quantity = Math.max(0, patch.quantity ?? prev.quantity);
  const restocked = quantity > Number(prev.quantity);
  const next: InventoryItem = {
    ...prev,
    ...patch,
    quantity,
    // Stocking up by hand teaches the app what "a full amount" is.
    usual_qty:
      patch.usual_qty !== undefined
        ? patch.usual_qty
        : restocked && quantity > (prev.usual_qty ?? 0)
          ? quantity
          : prev.usual_qty,
    shop_skip: patch.shop_skip ?? (restocked ? false : prev.shop_skip),
    updated_at: new Date().toISOString(),
  } as InventoryItem;
  items[idx] = next;
  await writeAll(items);
  return next;
}

export async function deleteInventoryItem(_userId: string, id: string): Promise<void> {
  await writeAll((await readAll()).filter((i) => i.id !== id));
}

/**
 * Something bought (e.g. ticked on the grocery list): top up the matching
 * pantry item by name, or add it as a new one.
 */
export async function addBoughtItem(
  userId: string,
  draft: InventoryDraft & { grams?: number },
): Promise<InventoryItem> {
  const items = await readAll();
  const key = draft.name.trim().toLowerCase();
  const grams = draft.grams && draft.grams > 0 ? Math.round(draft.grams) : 0;
  const idx = items.findIndex((i) => i.name.trim().toLowerCase() === key);
  if (idx >= 0) {
    const ex = items[idx]!;
    const add = (ex.unit === 'g' || ex.unit === 'ml') && grams ? grams : 1;
    const next = {
      ...ex,
      quantity: Number(ex.quantity) + add,
      updated_at: new Date().toISOString(),
    };
    items[idx] = next;
    await writeAll(items);
    return next;
  }
  const { grams: _g, ...rest } = draft;
  return upsertInventoryFromBarcode(userId, {
    ...rest,
    quantity: grams || 1,
    unit: grams ? 'g' : 'pcs',
  });
}

// ------------------------------------------------- pantry <-> logged food

/** Grams (or ml) in one of these units. Anything else counts as pieces. */
const UNIT_GRAMS: Record<string, number> = {
  g: 1, gr: 1, gram: 1, grams: 1, ml: 1,
  kg: 1000, l: 1000, ltr: 1000, litre: 1000, liter: 1000,
  oz: 28.35, lb: 453.6,
};

/** How much of a pantry item (in its own unit) `grams` of food uses up. */
export function pantryAmountForGrams(item: InventoryItem, grams: number): number {
  const perUnit =
    UNIT_GRAMS[item.unit.trim().toLowerCase()] ??
    (item.unit_size_g && item.unit_size_g > 0 ? item.unit_size_g : null) ??
    (item.serving_size_g && item.serving_size_g > 0 ? item.serving_size_g : 100);
  return Math.round((grams / perUnit) * 100) / 100;
}

/** Pantry item a logged food comes from: same barcode, else same name. */
export function matchPantryItem(
  pantry: InventoryItem[],
  food: { name: string; barcode?: string | null },
): InventoryItem | null {
  const name = food.name.trim().toLowerCase();
  return (
    (food.barcode ? pantry.find((p) => p.barcode === food.barcode) : undefined) ??
    pantry.find((p) => p.name.trim().toLowerCase() === name) ??
    null
  );
}

/**
 * When an item counts as "running low", if the user didn't set it:
 * 200 g/ml, 0.2 kg/L, a quarter of a package, or 1 piece.
 */
export function defaultLowAt(item: Pick<InventoryItem, 'unit' | 'unit_size_g'>): number {
  const u = item.unit.trim().toLowerCase();
  const grams = UNIT_GRAMS[u];
  if (grams === 1) return 200;
  if (grams) return Math.round((200 / grams) * 100) / 100;
  if (item.unit_size_g && item.unit_size_g >= 150) return 0.25; // a pack, bag, can…
  return 1;
}

export function lowAtFor(item: Pick<InventoryItem, 'unit' | 'unit_size_g' | 'low_at'>): number {
  return item.low_at != null && item.low_at >= 0 ? item.low_at : defaultLowAt(item);
}

export function stockLevel(
  item: Pick<InventoryItem, 'unit' | 'unit_size_g' | 'low_at' | 'quantity'>,
): 'ok' | 'low' | 'out' {
  const qty = Number(item.quantity) || 0;
  if (qty <= 0) return 'out';
  return qty <= lowAtFor(item) ? 'low' : 'ok';
}

/** "150 g", "0.5 pcs", "2 L". */
export function formatAmount(qty: number, unit: string): string {
  const n = Math.round(qty * 100) / 100;
  return `${Number.isInteger(n) ? n : n.toFixed(n < 1 ? 2 : 1).replace(/0$/, '')} ${unit}`;
}

export type PantryChange = {
  pantryId: string;
  name: string;
  unit: string;
  used: number;
  left: number;
  low_at: number | null;
  /** This change took the item to (or below) its low level. */
  becameLow: boolean;
};

/** Take eaten food out of the pantry. Returns what was actually taken. */
export async function takeFromPantry(
  uses: Array<{ pantryId: string; grams: number }>,
): Promise<PantryChange[]> {
  if (!uses.length) return [];
  const items = await readAll();
  const now = new Date().toISOString();
  const out: PantryChange[] = [];
  for (const use of uses) {
    const idx = items.findIndex((i) => i.id === use.pantryId);
    if (idx < 0) continue;
    const item = items[idx]!;
    const have = Number(item.quantity) || 0;
    const used = Math.min(have, pantryAmountForGrams(item, use.grams));
    const left = Math.round((have - used) * 100) / 100;
    items[idx] = { ...item, quantity: left, updated_at: now };
    const level = lowAtFor(item);
    out.push({
      pantryId: item.id,
      name: item.name,
      unit: item.unit,
      used,
      left,
      low_at: item.low_at,
      becameLow: used > 0 && left <= level && have > level,
    });
  }
  await writeAll(items);
  return out;
}

/** Put food back (a logged meal was deleted). */
export async function returnToPantry(uses: Array<{ pantryId: string; amount: number }>) {
  const valid = uses.filter((u) => u.amount > 0);
  if (!valid.length) return;
  const items = await readAll();
  const now = new Date().toISOString();
  let touched = false;
  for (const use of valid) {
    const idx = items.findIndex((i) => i.id === use.pantryId);
    if (idx < 0) continue; // item was removed from the pantry since
    const item = items[idx]!;
    items[idx] = {
      ...item,
      quantity: Math.round((Number(item.quantity) + use.amount) * 100) / 100,
      updated_at: now,
    };
    touched = true;
  }
  if (touched) await writeAll(items);
}

/**
 * How full an item looks on its stock bar (0–1). The low level sits at a
 * quarter of the bar, so "running low" always reads as nearly empty.
 */
export function stockFill(
  item: Pick<InventoryItem, 'unit' | 'unit_size_g' | 'low_at' | 'quantity'>,
): number {
  const qty = Number(item.quantity) || 0;
  const level = lowAtFor(item) || defaultLowAt(item);
  if (qty <= 0) return 0;
  return Math.min(1, qty / (level * 4));
}

/** Quick amounts for "I bought it" (in the item's unit). */
export function restockChoices(item: Pick<InventoryItem, 'unit' | 'unit_size_g'>): number[] {
  const grams = UNIT_GRAMS[item.unit.trim().toLowerCase()];
  if (grams === 1) return [250, 500, 1000];
  if (grams) return [0.5, 1, 2];
  if (item.unit_size_g && item.unit_size_g >= 150) return [1, 2, 3];
  return [1, 6, 12];
}

/** Lowest-stocked first: out, then running low, then by how full. */
export function byStock(a: InventoryItem, b: InventoryItem): number {
  const rank = { out: 0, low: 1, ok: 2 } as const;
  const d = rank[stockLevel(a)] - rank[stockLevel(b)];
  if (d) return d;
  return stockFill(a) - stockFill(b) || a.name.localeCompare(b.name);
}

// ------------------------------------------------------------ raw access

export async function getPantryItems(): Promise<InventoryItem[]> {
  return readAll();
}

export async function savePantryItems(items: InventoryItem[]): Promise<void> {
  await writeAll(items);
}

/** Grams/ml in one of a unit, or null for pieces. */
export function gramsPerUnit(unit: string | null | undefined): number | null {
  return UNIT_GRAMS[(unit ?? '').trim().toLowerCase()] ?? null;
}

/** Step for − / + buttons: 50 g, 0.25 L, 1 piece… */
export function stepFor(item: { unit: string; unit_size_g?: number | null }, qty = 0): number {
  const g = gramsPerUnit(item.unit);
  if (g === 1) return qty >= 1000 ? 250 : qty >= 300 ? 100 : 50;
  if (g) return 0.25;
  return 1;
}

/** How much to buy when it goes on the shopping list. */
export function usualAmount(item: Pick<InventoryItem, 'unit' | 'unit_size_g' | 'usual_qty'>): number {
  if (item.usual_qty && item.usual_qty > 0) return item.usual_qty;
  const g = gramsPerUnit(item.unit);
  if (g === 1) return 500;
  if (g) return 1;
  return 1;
}
