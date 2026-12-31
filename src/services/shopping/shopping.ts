/**
 * Shopping list <-> pantry loop.
 *   running low -> suggested -> on the list -> ticked off -> back in the pantry
 * The list is stored as the existing grocery list (so meal-plan items and
 * sync keep working); amounts and the pantry link live on each item.
 */
import { getGroceryList, saveGroceryList } from '@/services/grocery/groceryList';
import { localRepo } from '@/services/local/repository';
import {
  getPantryItems,
  gramsPerUnit,
  matchPantryItem,
  pantryAmountForGrams,
  savePantryItems,
  stockLevel,
  usualAmount,
} from '@/services/supabase/inventory';
import { suggestExpiry } from '@/services/pantry/expiry';
import type { InventoryItem } from '@/types/database';
import type { Food, GroceryItem, GroceryList } from '@/types/models';
import { createId, toDateKey } from '@/utils/dates';

const norm = (s: string) => s.trim().toLowerCase();

function emptyList(): GroceryList {
  const today = toDateKey();
  return { generated_at: new Date().toISOString(), range_start: today, range_end: today, items: [] };
}

export async function getShoppingList(): Promise<GroceryList> {
  return (await getGroceryList()) ?? emptyList();
}

/** Items still to buy. */
export function toBuy(list: GroceryList): GroceryItem[] {
  return list.items.filter((i) => !i.checked);
}

/** Running-low pantry items that aren't on the list and weren't dismissed. */
export function suggestions(pantry: InventoryItem[], list: GroceryList): InventoryItem[] {
  const waiting = toBuy(list);
  return pantry
    .filter((p) => stockLevel(p) !== 'ok' && !p.shop_skip)
    .filter(
      (p) => !waiting.some((g) => g.pantry_item_id === p.id || norm(g.name) === norm(p.name)),
    );
}

export type ShoppingEntry = {
  name: string;
  quantity?: number | null;
  unit?: string | null;
  pantry_item_id?: string | null;
  food_id?: string | null;
  note?: string | null;
};

/** Put things on the list (merges with an item already waiting). */
export async function addToShopping(entries: ShoppingEntry[]): Promise<GroceryList> {
  const list = await getShoppingList();
  const pantry = await getPantryItems();
  let items = [...list.items];
  for (const e of entries) {
    const name = e.name.trim();
    if (!name) continue;
    const p =
      (e.pantry_item_id ? pantry.find((x) => x.id === e.pantry_item_id) : undefined) ??
      matchPantryItem(pantry, { name });
    const quantity = e.quantity ?? (p ? usualAmount(p) : null);
    const unit = e.unit ?? p?.unit ?? null;
    const idx = items.findIndex(
      (g) => (p && g.pantry_item_id === p.id) || norm(g.name) === norm(name),
    );
    if (idx >= 0) {
      const g = items[idx]!;
      items[idx] = {
        ...g,
        checked: false,
        bought_at: null,
        quantity: g.checked ? quantity : g.quantity ?? quantity,
        unit: g.unit ?? unit,
        pantry_item_id: g.pantry_item_id ?? p?.id ?? null,
        note: e.note ?? g.note ?? null,
      };
    } else {
      items = [
        ...items,
        {
          id: createId(),
          food_id: e.food_id ?? null,
          name,
          total_grams: 0,
          serving_size_g: 0,
          source_count: 1,
          dates: [],
          checked: false,
          manual: true,
          note: e.note ?? null,
          quantity,
          unit,
          pantry_item_id: p?.id ?? null,
          bought_at: null,
        },
      ];
    }
  }
  return saveGroceryList({ ...list, items });
}

export async function setShoppingQuantity(
  id: string,
  quantity: number,
  unit?: string,
): Promise<GroceryList> {
  const list = await getShoppingList();
  return saveGroceryList({
    ...list,
    items: list.items.map((g) =>
      g.id === id
        ? {
            ...g,
            quantity: Math.max(0.01, Math.round(quantity * 100) / 100),
            unit: unit ?? g.unit ?? null,
          }
        : g,
    ),
  });
}

export async function removeFromShopping(id: string): Promise<GroceryList> {
  const list = await getShoppingList();
  return saveGroceryList({ ...list, items: list.items.filter((g) => g.id !== id) });
}

export async function clearBought(): Promise<GroceryList> {
  const list = await getShoppingList();
  return saveGroceryList({ ...list, items: list.items.filter((g) => !g.checked) });
}

/** "Don't need it": hide from suggestions until it's restocked. */
export async function skipSuggestion(pantryId: string, skip = true): Promise<void> {
  const pantry = await getPantryItems();
  await savePantryItems(
    pantry.map((p) =>
      p.id === pantryId ? { ...p, shop_skip: skip, updated_at: new Date().toISOString() } : p,
    ),
  );
}

/** Amount of a list item, in the pantry item's unit. */
function amountForPantry(g: GroceryItem, p: InventoryItem): number {
  const qty = g.quantity && g.quantity > 0 ? g.quantity : null;
  if (qty != null) {
    if (!g.unit || norm(g.unit) === norm(p.unit)) return qty;
    const g1 = gramsPerUnit(g.unit);
    if (g1) return pantryAmountForGrams(p, qty * g1);
    return qty;
  }
  if (g.total_grams > 0) return pantryAmountForGrams(p, g.total_grams);
  return usualAmount(p);
}

export type BoughtUndo = {
  groceryId: string;
  pantryBefore: InventoryItem | null;
  createdPantryId: string | null;
};

/** What a receipt knows about something new, so logging it later has calories. */
export type BoughtDetails = {
  food?: Pick<
    Food,
    'brand' | 'barcode' | 'image_url' | 'calories' | 'protein_g' | 'carbs_g' | 'fat_g' | 'serving_size_g'
  > | null;
  /** Grams or ml in one piece or pack. */
  unit_size_g?: number | null;
};

export type BoughtResult = {
  undo: BoughtUndo;
  name: string;
  amount: number;
  unit: string;
  /** False when it was only ticked off (not something kept in the pantry). */
  inPantry: boolean;
};

/** The pantry item a list entry restocks, if there is one. */
export function pantryMatch(pantry: InventoryItem[], g: GroceryItem): InventoryItem | null {
  return (
    (g.pantry_item_id ? pantry.find((p) => p.id === g.pantry_item_id) : undefined) ??
    matchPantryItem(pantry, { name: g.name })
  );
}

/**
 * Tick off. Something already kept in the pantry is topped up; anything else
 * is only marked bought, because the pantry is for grab-and-eat food, not
 * every ingredient. `addNew` puts it in the pantry anyway (the "Add to
 * pantry" button, and receipts). Returns what's needed to undo it.
 */
export async function markBought(
  groceryId: string,
  userId: string,
  { addNew = false, bought }: { addNew?: boolean; bought?: BoughtDetails } = {},
): Promise<BoughtResult | null> {
  const list = await getShoppingList();
  const g = list.items.find((i) => i.id === groceryId);
  if (!g) return null;
  const pantry = await getPantryItems();
  const now = new Date().toISOString();
  const match = pantryMatch(pantry, g);

  let result: BoughtResult;
  if (match) {
    const amount = amountForPantry(g, match);
    const updated: InventoryItem = {
      ...match,
      quantity: Math.round((Number(match.quantity) + amount) * 100) / 100,
      usual_qty: amount > 0 ? amount : match.usual_qty,
      shop_skip: false,
      expiry_date: suggestExpiry(match.name, match.category) ?? match.expiry_date,
      updated_at: now,
    };
    await savePantryItems(pantry.map((p) => (p.id === match.id ? updated : p)));
    result = {
      undo: { groceryId, pantryBefore: match, createdPantryId: null },
      name: match.name,
      amount,
      unit: match.unit,
      inPantry: true,
    };
  } else if (!addNew) {
    result = {
      undo: { groceryId, pantryBefore: null, createdPantryId: null },
      name: g.name,
      amount: 0,
      unit: g.unit ?? '',
      inPantry: false,
    };
  } else {
    const food =
      bought?.food ??
      (g.food_id ? (await localRepo.getFoods()).find((f) => f.id === g.food_id) : undefined);
    const unit = g.unit ?? (g.total_grams > 0 ? 'g' : 'pcs');
    const amount = g.quantity && g.quantity > 0 ? g.quantity : g.total_grams > 0 ? Math.round(g.total_grams) : 1;
    const item: InventoryItem = {
      id: createId(),
      user_id: userId,
      name: g.name,
      brand: food?.brand ?? null,
      barcode: food?.barcode ?? null,
      quantity: amount,
      unit,
      category: null,
      notes: null,
      image_url: food?.image_url ?? null,
      calories: food?.calories ?? null,
      protein_g: food?.protein_g ?? null,
      carbs_g: food?.carbs_g ?? null,
      fat_g: food?.fat_g ?? null,
      serving_size_g: food?.serving_size_g ?? null,
      source: bought ? 'receipt' : 'shopping',
      expiry_date: suggestExpiry(g.name, null),
      low_at: null,
      unit_size_g: gramsPerUnit(unit) ? null : bought?.unit_size_g ?? null,
      usual_qty: amount,
      shop_skip: false,
      deleted_at: null,
      created_at: now,
      updated_at: now,
    };
    await savePantryItems([item, ...pantry]);
    result = {
      undo: { groceryId, pantryBefore: null, createdPantryId: item.id },
      name: item.name,
      amount,
      unit,
      inPantry: true,
    };
  }

  await saveGroceryList({
    ...list,
    items: list.items.map((i) =>
      i.id === groceryId
        ? {
            ...i,
            checked: true,
            bought_at: now,
            pantry_item_id: match?.id ?? result.undo.createdPantryId,
          }
        : i,
    ),
  });
  return result;
}

export async function undoBought(undo: BoughtUndo): Promise<void> {
  const pantry = await getPantryItems();
  let next = pantry;
  if (undo.createdPantryId) next = pantry.filter((p) => p.id !== undo.createdPantryId);
  else if (undo.pantryBefore) {
    const before = { ...undo.pantryBefore, updated_at: new Date().toISOString() };
    next = pantry.map((p) => (p.id === before.id ? before : p));
  }
  await savePantryItems(next);
  const list = await getShoppingList();
  await saveGroceryList({
    ...list,
    items: list.items.map((i) =>
      i.id === undo.groceryId
        ? {
            ...i,
            checked: false,
            bought_at: null,
            pantry_item_id: undo.createdPantryId ? null : i.pantry_item_id,
          }
        : i,
    ),
  });
}

export type ReceiptLine = BoughtDetails & {
  name: string;
  quantity: number;
  unit: string;
  /** The shopping list entry this is, when known. */
  grocery_id?: string | null;
  pantry_item_id?: string | null;
  /** An ingredient that was on the list: tick it off, keep it out of the pantry. */
  listOnly?: boolean;
};

/**
 * Put a whole shop into the pantry: each line ticks off its match on the
 * shopping list (or is added and ticked straight away), topping up the
 * pantry item or creating it.
 */
export async function addReceiptToPantry(
  lines: ReceiptLine[],
  userId: string,
): Promise<{ stocked: number; ticked: number }> {
  let stocked = 0;
  let ticked = 0;
  for (const line of lines) {
    const name = line.name.trim();
    if (!name) continue;
    let g = line.grocery_id
      ? toBuy(await getShoppingList()).find((i) => i.id === line.grocery_id)
      : undefined;
    if (!g) {
      const pantryId =
        line.pantry_item_id ?? matchPantryItem(await getPantryItems(), { name })?.id ?? null;
      const list = await addToShopping([
        { name, quantity: line.quantity, unit: line.unit, pantry_item_id: pantryId },
      ]);
      g = toBuy(list).find(
        (i) => (pantryId && i.pantry_item_id === pantryId) || norm(i.name) === norm(name),
      );
    }
    if (!g) continue;
    // The receipt amount wins over the list amount.
    await setShoppingQuantity(g.id, line.quantity, line.unit);
    const done = await markBought(g.id, userId, {
      addNew: !line.listOnly,
      bought: { food: line.food, unit_size_g: line.unit_size_g },
    });
    if (done?.inPantry) stocked += 1;
    else if (done) ticked += 1;
  }
  return { stocked, ticked };
}
