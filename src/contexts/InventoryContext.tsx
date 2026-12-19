import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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
import {
  createInventoryItem,
  deleteInventoryItem,
  fetchInventory,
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
  const [syncState, setSyncState] = useState(getSyncStatus());
  const syncing = syncState.state === 'syncing';
  const error =
    syncState.state === 'blocked' || syncState.state === 'error' ? syncState.message : null;

  const refresh = useCallback(async () => {
    if (!user) {
      setItems([]);
      return;
    }
    setLoading(true);
    try {
      setItems(await fetchInventory(user.id));
    } finally {
      setLoading(false);
    }
  }, [user]);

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
      const item = await updateInventoryItem(user.id, id, patch);
      await refresh();
      return item;
    },
    [user, refresh],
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
