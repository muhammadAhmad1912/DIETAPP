import React, { createContext, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { setPhotoOwner } from '@/services/photos/foodPhotos';
import {
  getSyncStatus,
  refreshPendingCount,
  requestSync,
  setSyncUser,
  subscribeSyncStatus,
  syncNow,
  type SyncStatus,
} from '@/services/sync/engine';

const SyncContext = createContext<{ status: SyncStatus; syncNow: typeof syncNow } | null>(null);

const RETRY_MS = 60_000;

/**
 * Keeps the phone and the account in step: syncs on sign-in, when the app
 * comes back to the front, shortly after every local change (engine), and
 * every minute while the last attempt failed (no signal yet).
 */
export function SyncProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const [status, setStatus] = useState<SyncStatus>(getSyncStatus());

  useEffect(() => subscribeSyncStatus(setStatus), []);

  useEffect(() => {
    setSyncUser(uid);
    setPhotoOwner(uid);
    if (uid) requestSync(0);
  }, [uid]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') requestSync(0);
    });
    return () => sub.remove();
  }, []);

  const failing = status.state === 'offline' || status.state === 'error';
  useEffect(() => {
    if (!uid || !failing) return;
    void refreshPendingCount();
    const id = setInterval(() => requestSync(0), RETRY_MS);
    return () => clearInterval(id);
  }, [uid, failing]);

  return <SyncContext.Provider value={{ status, syncNow }}>{children}</SyncContext.Provider>;
}

export function useSync() {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error('useSync must be used inside SyncProvider');
  return ctx;
}
