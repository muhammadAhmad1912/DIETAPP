import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from '@/contexts/AuthContext';
import {
  getSyncStatus,
  subscribeRemoteChanges,
  subscribeSyncStatus,
  syncNow,
} from '@/services/sync/engine';
import type { InventoryItem } from '@/types/database';
import { syncExpiryReminders } from '@/services/pantry/expiryReminders';
import { promptLowStock } from '@/services/pantry/lowStock';
import {
  createInventoryItem,
  deleteInventoryItem,
  fetchInventory,
  lowAtFor,
  updateInventoryItem,
  upsertInventoryFromBarcode,
  type InventoryDraft,
} from '@/services/supabase/inventory';

interface InventoryContextValue {
  items: InventoryItem[];
  loading: boolean;
  syncing: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  sync: () => Promise<void>;
  addItem: (draft: InventoryDraft) => Promise<InventoryItem>;
  addFromBarcode: (draft: InventoryDraft) => Promise<InventoryItem>;
  updateItem: (
    id: string,
    patch: Partial<InventoryDraft> & { quantity?: number },
  ) => Promise<InventoryItem>;
  removeItem: (id: string) => Promise<void>;
}

const InventoryContext = createContext<InventoryContextValue | null>(null);

export function InventoryProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const loadedFor = useRef<string | null>(null);
  const [syncState, setSyncState] = useState(getSyncStatus());
  const syncing = syncState.state === 'syncing';
  const error =
    syncState.state === 'blocked' || syncState.state === 'error' ? syncState.message : null;

  const refresh = useCallback(async () => {
    if (!user) {
      setItems([]);
      return;
    }
    // Only the first load shows a spinner; later refreshes are silent so
    // lists don't jump while you edit.
    const first = !loadedFor.current || loadedFor.current !== user.id;
    if (first) setLoading(true);
    try {
      setItems(await fetchInventory(user.id));
      loadedFor.current = user.id;
    } finally {
      if (first) setLoading(false);
    }
  }, [user]);

  // Keep expiry reminders in step with the pantry (debounced).
  useEffect(() => {
    if (!user) return;
    const t = setTimeout(() => void syncExpiryReminders(items), 1500);
    return () => clearTimeout(t);
  }, [items, user]);

  /** Upload/download now, then re-read what is on the phone. */
  const sync = useCallback(async () => {
    if (!user) return;
    await syncNow();
    await refresh();
  }, [user, refresh]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => subscribeSyncStatus(setSyncState), []);
  useEffect(() => subscribeRemoteChanges(() => void refresh()), [refresh]);

  const addItem = useCallback(
    async (draft: InventoryDraft) => {
      if (!user) throw new Error('Sign in required');
      const item = await createInventoryItem(user.id, draft);
      await refresh();
      return item;
    },
    [user, refresh],
  );

  const addFromBarcode = useCallback(
    async (draft: InventoryDraft) => {
      if (!user) throw new Error('Sign in required');
      const item = await upsertInventoryFromBarcode(user.id, draft);
      await refresh();
      return item;
    },
    [user, refresh],
  );

  const updateItem = useCallback(
    async (id: string, patch: Partial<InventoryDraft> & { quantity?: number }) => {
      if (!user) throw new Error('Sign in required');
      const before = items.find((i) => i.id === id);
      const item = await updateInventoryItem(user.id, id, patch);
      await refresh();
      // Lowered by hand to (or below) its low level: same popup as logging.
      if (before) {
        const had = Number(before.quantity) || 0;
        const left = Number(item.quantity) || 0;
        const level = lowAtFor(item);
        if (left < had && left <= level && had > level) {
          void promptLowStock([
            {
              pantryId: item.id,
              name: item.name,
              unit: item.unit,
              used: had - left,
              left,
              low_at: item.low_at,
              becameLow: true,
            },
          ]);
        }
      }
      return item;
    },
    [user, refresh, items],
  );

  const removeItem = useCallback(
    async (id: string) => {
      if (!user) throw new Error('Sign in required');
      await deleteInventoryItem(user.id, id);
      await refresh();
    },
    [user, refresh],
  );

  const value = useMemo(
    () => ({
      items,
      loading,
      syncing,
      error,
      refresh,
      sync,
      addItem,
      addFromBarcode,
      updateItem,
      removeItem,
    }),
    [
      items,
      loading,
      syncing,
      error,
      refresh,
      sync,
      addItem,
      addFromBarcode,
      updateItem,
      removeItem,
    ],
  );

  return (
    <InventoryContext.Provider value={value}>
      {children}
    </InventoryContext.Provider>
  );
}

export function useInventory() {
  const ctx = useContext(InventoryContext);
  if (!ctx) throw new Error('useInventory must be used within InventoryProvider');
  return ctx;
}
