import type { InventoryItem } from '@/types/database';
import type { Food, GroceryItem } from '@/types/models';
import { dishKey, matchAiItems } from '@/utils/aiMeal';
import type { PresetMeal } from '@/utils/presets';

/** One food line the AI read off a receipt; nutrition is for 100 g. */
export interface AiReceiptItem {
  printed: string;
  name: string;
  brand: string | null;
  quantity: number;
  unit: string;
  /** Grams or ml in one piece or pack, when known. */
  unit_g: number | null;
  /** Can be eaten without cooking. */
  ready: boolean;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

/** A row on the receipt screen. */
export interface ReceiptRow {
  name: string;
  /** The name before the person edited it. */
  original: string;
  printed: string;
  quantity: number;
  unit: string;
  on: boolean;
  group: 'bought' | 'cook' | 'list' | 'typed';
  unit_size_g: number | null;
  food: Food | null;
  grocery_id: string | null;
  pantry_item_id: string | null;
  /** Only ticks off the shopping list (an ingredient, not pantry food). */
  listOnly: boolean;
}

const words = (s: string) => dishKey(s).split(' ').filter(Boolean);
const round2 = (n: number) => Math.round(n * 100) / 100;

/** "Milk" on your list is "Full fat milk" on the receipt, but not "Milk chocolate". */
function isKindOf(listed: string, bought: string): boolean {
  const want = words(listed);
  const got = new Set(words(bought));
  const main = words(bought.trim().split(/\s+/).at(-1) ?? '')[0];
  return want.length > 0 && main != null && want.includes(main) && want.every((w) => got.has(w));
}

/** Same product printed on two lines becomes one. */
function merged(items: AiReceiptItem[]): AiReceiptItem[] {
  const out = new Map<string, AiReceiptItem>();
  for (const it of items) {
    const key = `${dishKey(it.name, it.brand) || it.name}|${it.unit}|${it.unit_g ?? ''}`;
    const same = out.get(key);
    out.set(key, same ? { ...same, quantity: round2(same.quantity + it.quantity) } : it);
  }
  return [...out.values()];
}

type UnitMath = {
  gramsPerUnit: (unit: string) => number | null;
  usualAmount: (item: InventoryItem) => number;
};

/** The bought amount in the unit the pantry already uses for it. */
function inPantryUnit(it: AiReceiptItem, p: InventoryItem, m: UnitMath): number {
  if (it.unit.toLowerCase() === p.unit.trim().toLowerCase()) return it.quantity;
  const from = m.gramsPerUnit(it.unit);
  const to = m.gramsPerUnit(p.unit);
  const grams = from ? it.quantity * from : it.unit_g ? it.quantity * it.unit_g : null;
  if (to) return grams ? round2(grams / to) : m.usualAmount(p);
  // Pieces stay pieces; a weight becomes pieces only if one piece's size is known.
  if (!from) return it.quantity;
  return p.unit_size_g && grams ? Math.max(1, Math.round(grams / p.unit_size_g)) : 1;
}

/**
 * Lines up what was bought with the shopping list, the pantry and foods you
 * already have numbers for. Ingredients start unticked, because the pantry is
 * for food you can grab and eat, unless you had them on a list or in stock.
 */
export function receiptRows(
  items: AiReceiptItem[],
  src: { list: GroceryItem[]; pantry: InventoryItem[]; mine: Food[]; presets: PresetMeal[] },
  math: UnitMath,
): ReceiptRow[] {
  const bought = merged(items);
  const taken = new Map<AiReceiptItem, GroceryItem>();
  const used = new Set<string>();
  const same = (a: { name: string; brand?: string | null }, it: AiReceiptItem) =>
    [dishKey(it.name), dishKey(it.name, it.brand)].some(
      (k) => k !== '' && (k === dishKey(a.name) || k === dishKey(a.name, a.brand)),
    );
  // Exact names first, so a near match can't take someone else's entry.
  for (const test of [same, (g: GroceryItem, it: AiReceiptItem) => isKindOf(g.name, it.name)]) {
    for (const it of bought) {
      if (taken.has(it)) continue;
      const g = src.list.find((x) => !used.has(x.id) && test(x, it));
      if (!g) continue;
      taken.set(it, g);
      used.add(g.id);
    }
  }

  const rows = bought.map((it): ReceiptRow => {
    const g = taken.get(it);
    const p =
      (g?.pantry_item_id ? src.pantry.find((x) => x.id === g.pantry_item_id) : undefined) ??
      src.pantry.find((x) => same(x, it)) ??
      (g ? src.pantry.find((x) => dishKey(x.name) === dishKey(g.name)) : undefined);
    const on = it.ready || g != null || p != null;
    const name = p?.name ?? g?.name ?? it.name;
    const [match] = matchAiItems(
      [{ ...it, count: 1, unit_g: 100, weighed: true }],
      { mine: src.mine, pantry: [], presets: src.presets },
    );
    return {
      name,
      original: name,
      printed: it.printed,
      quantity: p ? inPantryUnit(it, p, math) : it.quantity,
      unit: p?.unit ?? it.unit,
      on,
      group: on ? 'bought' : 'cook',
      unit_size_g: it.unit_g,
      food: match?.food ?? null,
      grocery_id: g?.id ?? null,
      pantry_item_id: p?.id ?? null,
      listOnly: !it.ready && g != null && !p,
    };
  });
  // Ticked ones first; the sort keeps the receipt's order inside each group.
  return rows.sort((a, b) => Number(b.on) - Number(a.on));
}

/** After a rename the row is a different thing, unless it's just a nicer name for it. */
export function settledRow(row: ReceiptRow): ReceiptRow {
  if (row.name.trim().toLowerCase() === row.original.trim().toLowerCase()) return row;
  const before = new Set([...words(row.original), ...words(row.food?.name ?? '')]);
  const related = words(row.name).some((w) => before.has(w));
  return {
    ...row,
    grocery_id: null,
    pantry_item_id: null,
    listOnly: false,
    food: related ? row.food : null,
    unit_size_g: related ? row.unit_size_g : null,
  };
}
