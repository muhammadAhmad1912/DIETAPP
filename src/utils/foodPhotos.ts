import type { Food } from '@/types/models';
import { isMyPreset } from '@/utils/presets';

/** "name|brand" → photo file name on this phone. */
export type PhotoMap = Readonly<Record<string, string>>;
export type PhotoFood = Pick<Food, 'name'> & { brand?: string | null };

const clean = (s: string | null | undefined) => (s ?? '').trim().toLowerCase().replace(/\|/g, ' ');
const brandOf = (f: PhotoFood) => (isMyPreset({ brand: f.brand ?? null }) ? '' : clean(f.brand));

export const photoKey = (f: PhotoFood) => `${clean(f.name)}|${brandOf(f)}`;

/**
 * Which saved photo a food uses. One photo of "Eggs" shows wherever eggs do,
 * but one restaurant never borrows another restaurant's photo.
 */
export function matchPhotoKey(map: PhotoMap, food: PhotoFood): string | null {
  const exact = photoKey(food);
  if (map[exact]) return exact;
  const plain = `${clean(food.name)}|`;
  if (map[plain]) return plain;
  if (brandOf(food)) return null;
  return Object.keys(map).find((k) => k.startsWith(plain)) ?? null;
}

export function withPhotoFile(map: PhotoMap, food: PhotoFood, file: string): PhotoMap {
  return { ...map, [photoKey(food)]: file };
}

export function withoutPhoto(map: PhotoMap, food: PhotoFood): PhotoMap {
  const key = matchPhotoKey(map, food);
  if (!key) return map;
  const next = { ...map };
  delete next[key];
  return next;
}

/** A renamed food keeps its photo; meals logged under the old name do too. */
export function carryPhoto(map: PhotoMap, from: PhotoFood, to: PhotoFood): PhotoMap {
  const key = matchPhotoKey(map, from);
  return key && !matchPhotoKey(map, to) ? withPhotoFile(map, to, map[key]!) : map;
}
