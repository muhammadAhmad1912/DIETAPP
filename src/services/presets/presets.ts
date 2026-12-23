import { useEffect, useSyncExternalStore } from 'react';
import { cacheGet, cacheSet } from '@/services/storage/cache';
import { StorageKeys } from '@/services/storage/keys';
import { isSupabaseConfigured, supabase } from '@/services/supabase/client';
import type { PresetMeal } from '@/utils/presets';

/**
 * The shared meal library. A copy is kept on the phone so it works offline;
 * it is re-read at most once a day. It is never uploaded or changed here.
 */
interface Stored {
  fetchedAt: number;
  rows: PresetMeal[];
}

const DAY = 24 * 60 * 60 * 1000;
const EMPTY: PresetMeal[] = [];

let state: { rows: PresetMeal[]; status: 'loading' | 'ready' | 'unavailable' } = {
  rows: EMPTY,
  status: 'loading',
};
let fetchedAt = 0;
let restored = false;
let running: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: typeof state) {
  state = next;
  listeners.forEach((l) => l());
}

async function restore() {
  if (restored) return;
  const stored = await cacheGet<Stored>(StorageKeys.PRESET_MEALS);
  restored = true;
  if (stored?.rows?.length) {
    fetchedAt = stored.fetchedAt;
    set({ rows: stored.rows, status: 'ready' });
  }
}

async function load() {
  await restore();
  if (state.rows.length && Date.now() - fetchedAt < DAY) return;
  if (!state.rows.length) set({ rows: EMPTY, status: 'loading' });
  try {
    if (!isSupabaseConfigured) throw new Error('offline');
    const { data, error } = await supabase
      .from('preset_meals')
      .select(
        'id,kind,cuisine,chain,name,meals,serving,serving_size_g,calories,protein_g,carbs_g,fat_g,fiber_g,ingredients,confidence',
      )
      .order('position');
    if (error || !data?.length) throw error ?? new Error('empty');
    fetchedAt = Date.now();
    set({ rows: data, status: 'ready' });
    await cacheSet<Stored>(StorageKeys.PRESET_MEALS, { fetchedAt, rows: data });
  } catch {
    // Offline or signed out: keep whatever copy we already have.
    if (!state.rows.length) set({ rows: EMPTY, status: 'unavailable' });
  }
}

export function refreshPresets(): Promise<void> {
  running ??= load().finally(() => {
    running = null;
  });
  return running;
}

/** Restaurant names in the library; their food never comes out of the pantry. */
export async function isRestaurant(brand: string | null | undefined): Promise<boolean> {
  if (!brand) return false;
  await restore();
  return state.rows.some((p) => p.chain === brand);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export function usePresets() {
  useEffect(() => {
    void refreshPresets();
  }, []);
  return useSyncExternalStore(subscribe, () => state);
}
