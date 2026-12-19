import AsyncStorage from '@react-native-async-storage/async-storage';
import type { StorageKey } from './keys';

export async function cacheGet<T>(key: StorageKey): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

type WriteListener = (key: StorageKey) => void;
let writeListener: WriteListener | null = null;

/** The sync engine listens here so every local save schedules an upload. */
export function setCacheWriteListener(listener: WriteListener | null) {
  writeListener = listener;
}

export async function cacheSet<T>(key: StorageKey, value: T): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
  writeListener?.(key);
}

export async function cacheRemove(key: StorageKey): Promise<void> {
  await AsyncStorage.removeItem(key);
}

export async function cacheClearAll(keys: StorageKey[]): Promise<void> {
  await AsyncStorage.multiRemove(keys);
}
