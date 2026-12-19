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
