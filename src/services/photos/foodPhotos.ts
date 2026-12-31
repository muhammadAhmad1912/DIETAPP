/**
 * The user's own food photos. They live only on this phone: nothing here is
 * synced, and photo paths are never written into a food or pantry item.
 */
import { useSyncExternalStore } from 'react';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { cacheGet, cacheSet } from '@/services/storage/cache';
import { StorageKeys } from '@/services/storage/keys';
import {
  carryPhoto,
  matchPhotoKey,
  withoutPhoto,
  withPhotoFile,
  type PhotoFood,
  type PhotoMap,
} from '@/utils/foodPhotos';
import { createId } from '@/utils/dates';

/** Wide enough for the biggest card, about 60 KB each. */
const SIZE = 600;
const EMPTY: PhotoMap = {};

let owner: string | null = null;
let map: PhotoMap = EMPTY;
let loading: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

const folder = () => new Directory(Paths.document, 'food-photos');

function setMap(next: PhotoMap) {
  map = next;
  listeners.forEach((l) => l());
}

const readAll = async () =>
  (await cacheGet<Record<string, PhotoMap>>(StorageKeys.FOOD_PHOTOS)) ?? {};

/** Each account on this phone only sees its own photos. */
export function setPhotoOwner(uid: string | null) {
  if (uid === owner) return;
  owner = uid;
  setMap(EMPTY);
  loading = (async () => {
    if (!uid) return;
    const mine = (await readAll())[uid] ?? EMPTY;
    if (owner === uid) setMap(mine);
  })();
}

async function change(update: (m: PhotoMap) => PhotoMap) {
  await loading;
  const uid = owner;
  if (!uid) throw new Error('Sign in first.');
  const before = map;
  const next = update(before);
  if (next === before) return;
  const all = await readAll();
  await cacheSet(StorageKeys.FOOD_PHOTOS, { ...all, [uid]: next });
  setMap(next);
  // Delete files nothing points to any more.
  const used = new Set(Object.values(next));
  for (const f of new Set(Object.values(before))) if (!used.has(f)) discard(new File(folder(), f).uri);
}

function discard(uri: string) {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // A leftover file is harmless.
  }
}

const uriOf = (m: PhotoMap, food: PhotoFood) => {
  const key = matchPhotoKey(m, food);
  // Built fresh each time: iOS moves the app's folder when it updates.
  return key ? new File(folder(), m[key]!).uri : null;
};

/** The user's own photo for a food, or null. */
export function useFoodPhoto(food: PhotoFood): string | null {
  const m = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => map,
    () => EMPTY,
  );
  return uriOf(m, food);
}

export const hasFoodPhoto = (food: PhotoFood) => matchPhotoKey(map, food) != null;

/** Take or choose a photo; returns a small temporary copy, or null if cancelled. */
export async function pickPhoto(from: 'camera' | 'library'): Promise<string | null | 'denied'> {
  if (from === 'camera') {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) return 'denied';
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.8,
  };
  const res =
    from === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  const asset = res.canceled ? null : res.assets[0];
  if (!asset) return null;
  const context = ImageManipulator.manipulate(asset.uri);
  if (asset.width > SIZE) context.resize({ width: SIZE });
  const small = await (await context.renderAsync()).saveAsync({
    compress: 0.75,
    format: SaveFormat.JPEG,
  });
  // Only the picker's own copy, never the original.
  if (asset.uri.startsWith(Paths.cache.uri)) discard(asset.uri);
  return small.uri;
}

/** A photo of a plate for the AI: a small copy that is never kept. */
export interface PlatePhoto {
  uri: string;
  base64: string;
}

/** Detailed enough to judge portions, small enough to upload quickly. */
const PLATE_SIZE = 1024;
/** Receipts are long and the print is small. */
const RECEIPT_SIZE = 2048;
/** The server refuses anything bigger. */
const MAX_BASE64 = 1_300_000;

/** Small JPEG copy with its data; the picker's or camera's own copy is deleted. */
async function shrink(
  asset: { uri: string; width: number; height: number },
  size: number,
): Promise<PlatePhoto> {
  try {
    const context = ImageManipulator.manipulate(asset.uri);
    if (Math.max(asset.width, asset.height) > size) {
      context.resize(asset.width >= asset.height ? { width: size } : { height: size });
    }
    const image = await context.renderAsync();
    let small = await image.saveAsync({ base64: true, compress: 0.7, format: SaveFormat.JPEG });
    if ((small.base64?.length ?? 0) > MAX_BASE64) {
      discard(small.uri);
      small = await image.saveAsync({ base64: true, compress: 0.4, format: SaveFormat.JPEG });
    }
    if (!small.base64) throw new Error('No image data');
    return { uri: small.uri, base64: small.base64 };
  } finally {
    if (asset.uri.startsWith(Paths.cache.uri)) discard(asset.uri);
  }
}

/** A receipt the camera just took, ready for the AI. */
export const receiptFromCamera = (shot: { uri: string; width: number; height: number }) =>
  shrink(shot, RECEIPT_SIZE);

/** A receipt from the photo library (or a screenshot of an online order). */
export async function pickReceiptPhoto(): Promise<PlatePhoto | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
  const asset = res.canceled ? null : res.assets[0];
  return asset ? shrink(asset, RECEIPT_SIZE) : null;
}

export async function pickPlatePhoto(
  from: 'camera' | 'library',
): Promise<PlatePhoto | null | 'denied'> {
  if (from === 'camera') {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) return 'denied';
  }
  // No cropping: the plate's edge and cutlery show how big the portion is.
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
  const res =
    from === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  const asset = res.canceled ? null : res.assets[0];
  return asset ? shrink(asset, PLATE_SIZE) : null;
}

/** Deletes the small copy once the AI is done with it. */
export const discardPlatePhoto = (photo: PlatePhoto) => discard(photo.uri);

/** Keep a picked photo for this food. */
export async function saveFoodPhoto(food: PhotoFood, tempUri: string) {
  const dir = folder();
  dir.create({ intermediates: true, idempotent: true });
  const name = `${createId()}.jpg`;
  await new File(tempUri).move(new File(dir, name));
  await change((m) => withPhotoFile(m, food, name));
}

export const removeFoodPhoto = (food: PhotoFood) => change((m) => withoutPhoto(m, food));

/**
 * Save what a form's photo field holds. `draft`: undefined = untouched,
 * null = removed, otherwise a freshly picked photo.
 */
export async function commitPhoto(
  draft: string | null | undefined,
  to: PhotoFood,
  from?: PhotoFood,
) {
  if (draft) await saveFoodPhoto(to, draft);
  else if (!from) return;
  else if (draft === null) await removeFoodPhoto(from);
  else await change((m) => carryPhoto(m, from, to));
}
