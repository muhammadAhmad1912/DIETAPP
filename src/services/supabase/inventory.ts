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
  const next: InventoryItem = {
    ...items[idx]!,
    ...patch,
    quantity: Math.max(0, patch.quantity ?? items[idx]!.quantity),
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

export type PantryChange = {
  pantryId: string;
  name: string;
  unit: string;
  used: number;
  left: number;
  low_at: number | null;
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
    out.push({ pantryId: item.id, name: item.name, unit: item.unit, used, left, low_at: item.low_at });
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
