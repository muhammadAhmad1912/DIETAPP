/**
 * Expiry dates: typical shelf life for fresh food, labels, and reading the
 * expiry from GS1 codes (the square DataMatrix / QR codes some products
 * carry). Normal barcodes (EAN/UPC) don't contain a date.
 */
import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns';
import { toDateKey } from '@/utils/dates';

/** Days a fresh item usually keeps (fridge where relevant). First match wins. */
const SHELF_LIFE: Array<[RegExp, number]> = [
  [/\b(fish|salmon|tuna steak|shrimp|prawn|seafood)\b/i, 2],
  [/\b(mince|ground (beef|meat)|chicken|turkey|pork|beef|lamb|steak|sausage|meat)\b/i, 3],
  [/\b(berr(y|ies)|strawberr|raspberr|blueberr)\w*/i, 4],
  [/\b(spinach|lettuce|salad|herbs?|coriander|cilantro|parsley)\b/i, 5],
  [/\b(bread|bun|bagel|tortilla|wrap|pita|naan|croissant)s?\b/i, 5],
  [/\b(banana|avocado|tomato|mushroom|cucumber|peach|plum|grape)e?s?\b/i, 6],
  [/\b(milk|buttermilk|cream|kefir)\b/i, 7],
  [/\b(juice|hummus|houmous|dip|pesto|tofu)\b/i, 7],
  [/\b(yogh?urt|skyr|cottage|ricotta|mozzarella|feta|cream cheese)\b/i, 14],
  [/\b(ham|bacon|salami|deli)\b/i, 7],
  [/\b(apple|orange|pear|lemon|lime|carrot|pepper|broccoli|cabbage|onion|zucchini|courgette)e?s?\b/i, 14],
  [/\b(cheese|cheddar|parmesan|gouda)\b/i, 21],
  [/\b(eggs?)\b/i, 28],
  [/\b(butter|margarine)\b/i, 30],
  [/\b(potato(es)?)\b/i, 30],
];

const FRESH_CATEGORY: Array<[RegExp, number]> = [
  [/\b(meat|poultry|fish|seafood)\b/i, 3],
  [/\b(dairy|fridge|chilled)\b/i, 7],
  [/\b(bakery|bread)\b/i, 5],
  [/\b(produce|fruit|veg)\w*/i, 7],
];

/** Typical shelf life in days, or null for things that keep (rice, cans…). */
export function shelfLifeDays(name: string, category?: string | null): number | null {
  for (const [re, days] of SHELF_LIFE) if (re.test(name)) return days;
  if (category) for (const [re, days] of FRESH_CATEGORY) if (re.test(category)) return days;
  return null;
}

/** Suggested expiry date (yyyy-MM-dd) for something bought today, or null. */
export function suggestExpiry(name: string, category?: string | null, from = new Date()): string | null {
  const days = shelfLifeDays(name, category);
  return days == null ? null : toDateKey(addDays(from, days));
}

export function daysUntil(dateKey: string, today = new Date()): number {
  return differenceInCalendarDays(parseISO(dateKey), parseISO(toDateKey(today)));
}

export type ExpiryState = 'expired' | 'today' | 'soon' | 'later';

/** 'soon' = within 3 days. */
export function expiryState(dateKey: string | null | undefined): ExpiryState | null {
  if (!dateKey) return null;
  const d = daysUntil(dateKey);
  if (d < 0) return 'expired';
  if (d === 0) return 'today';
  if (d <= 3) return 'soon';
  return 'later';
}

/** "Expired", "Today", "Tomorrow", "3 days", "12 Jan". */
export function expiryLabel(dateKey: string): string {
  const d = daysUntil(dateKey);
  if (d < 0) return d === -1 ? 'Expired yesterday' : `Expired ${-d} days ago`;
  if (d === 0) return 'Expires today';
  if (d === 1) return 'Expires tomorrow';
  if (d <= 6) return `Expires in ${d} days`;
  return `Expires ${format(parseISO(dateKey), 'd MMM')}`;
}

// ------------------------------------------------------------------ GS1

export type Gs1Data = { gtin: string | null; expiry: string | null };

function yymmdd(v: string): string | null {
  if (!/^\d{6}$/.test(v)) return null;
  const yy = Number(v.slice(0, 2));
  const mm = Number(v.slice(2, 4));
  let dd = Number(v.slice(4, 6));
  if (mm < 1 || mm > 12) return null;
  const year = 2000 + yy;
  // GS1: day "00" means the last day of that month.
  if (dd === 0) dd = new Date(year, mm, 0).getDate();
  const date = new Date(year, mm - 1, dd);
  if (date.getMonth() !== mm - 1) return null;
  return toDateKey(date);
}

/** GTIN-14 -> the EAN-13/UPC used for product lookups. */
function shortGtin(gtin14: string): string {
  return gtin14.replace(/^0+(?=\d{8,})/, '').padStart(gtin14.startsWith('00') ? 12 : 13, '0');
}

/**
 * Reads GTIN (01) and use-by (17) / best-before (15) from a GS1 code:
 * element strings like "(01)…(17)261231", raw "01…17261231" with FNC1
 * separators, or GS1 Digital Link URLs ".../01/…/17/261231" or "?17=261231".
 */
export function parseGs1(raw: string): Gs1Data | null {
  const text = raw.trim().replace(/^\]([dCQe])\d/, '');
  let gtin: string | null = null;
  let expiry: string | null = null;

  if (/^https?:\/\//i.test(text)) {
    const m01 = /\/01\/(\d{14}|\d{13}|\d{12}|\d{8})/.exec(text);
    if (m01) gtin = m01[1]!.padStart(14, '0');
    const m17 = /[/?&]17[/=](\d{6})/.exec(text) ?? /[/?&]15[/=](\d{6})/.exec(text);
    if (m17) expiry = yymmdd(m17[1]!);
  } else if (text.includes('(')) {
    const ai = (code: string) => new RegExp(`\\(${code}\\)([^()]+)`).exec(text)?.[1] ?? null;
    gtin = ai('01');
    expiry = yymmdd(ai('17') ?? '') ?? yymmdd(ai('15') ?? '');
  } else if (/^01\d{14}/.test(text)) {
    // Fixed-length AIs; variable ones end at FNC1 (ASCII 29).
    let rest = text;
    while (rest.length >= 2) {
      const code = rest.slice(0, 2);
      if (code === '01' || code === '02') {
        if (code === '01') gtin = rest.slice(2, 16);
        rest = rest.slice(16);
      } else if (code === '11' || code === '13' || code === '15' || code === '17') {
        const v = rest.slice(2, 8);
        if (code === '17' || (code === '15' && !expiry)) expiry = yymmdd(v) ?? expiry;
        rest = rest.slice(8);
      } else {
        const end = rest.indexOf(String.fromCharCode(29));
        if (end < 0) break;
        rest = rest.slice(end + 1);
      }
    }
  } else {
    return null;
  }

  if (!gtin && !expiry) return null;
  return { gtin: gtin ? shortGtin(gtin) : null, expiry };
}
