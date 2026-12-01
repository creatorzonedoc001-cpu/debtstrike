import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { State } from './types';
import { supabase } from './supa';
import { emptyState } from './store';

/**
 * Offline-first sync: the phone keeps working from its own copy (localStorage).
 * When online and signed in, the copy is pushed to the user's private row in Supabase,
 * and a newer copy from another device is pulled in. Last change wins.
 */
type Meta = { userId: string | null; syncedAt: string | null; dirty: boolean };
const META_KEY = 'debtstrike.sync';
const readMeta = (): Meta => { try { return { userId: null, syncedAt: null, dirty: false, ...JSON.parse(localStorage.getItem(META_KEY) || '{}') }; } catch { return { userId: null, syncedAt: null, dirty: false }; } };
const writeMeta = (m: Meta) => { try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch { /* ignore */ } };

export type SyncStatus = 'offline' | 'syncing' | 'synced' | 'error' | 'signed-out';

export function useSync(session: Session | null, state: State, replace: (s: State) => void) {
  const [status, setStatus] = useState<SyncStatus>(session ? 'syncing' : 'signed-out');
  const [ready, setReady] = useState(false);       // first pull done (or offline)
  const meta = useRef<Meta>(readMeta());
  const skipNext = useRef(false);                    // don't push what we just pulled
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef(state); latest.current = state;
  const replaceRef = useRef(replace); replaceRef.current = replace;
  const uid = session?.user.id ?? null;

  const push = useCallback(async () => {
    if (!uid) return;
    if (!navigator.onLine) { setStatus('offline'); return; }
    setStatus('syncing');
    const updated_at = new Date().toISOString();
    const { error } = await supabase.from('user_data').upsert({ user_id: uid, data: latest.current, updated_at });
    if (error) { setStatus('error'); return; }
    meta.current = { userId: uid, syncedAt: updated_at, dirty: false }; writeMeta(meta.current);
    setStatus('synced');
  }, [uid]);

  const pull = useCallback(async () => {
    if (!uid) return;
    if (!navigator.onLine) { setStatus('offline'); setReady(true); return; }
    setStatus('syncing');
    const { data, error } = await supabase.from('user_data').select('data, updated_at').eq('user_id', uid).maybeSingle();
    if (error) { setStatus('error'); setReady(true); return; }
    const m = meta.current;
    const localHasData = latest.current.settings.setupDone;
    if (!data) {
      // nothing in the cloud yet: upload what is on this device
      if (localHasData) await push(); else setStatus('synced');
    } else if (m.userId && m.userId !== uid) {
      // this device held someone else's data: take this user's copy
      skipNext.current = true; replaceRef.current(data.data as State);
      meta.current = { userId: uid, syncedAt: data.updated_at, dirty: false }; writeMeta(meta.current); setStatus('synced');
    } else if (!localHasData || (!m.dirty && (!m.syncedAt || data.updated_at > m.syncedAt))) {
      skipNext.current = true; replaceRef.current(data.data as State);
      meta.current = { userId: uid, syncedAt: data.updated_at, dirty: false }; writeMeta(meta.current); setStatus('synced');
    } else if (m.dirty) {
      await push();               // local changes made offline: they win
    } else setStatus('synced');
    setReady(true);
  }, [uid, push]);

  // sign-in / sign-out
  useEffect(() => {
    if (!uid) { setStatus('signed-out'); setReady(false); return; }
    setReady(false); pull();
  }, [uid, pull]);

  // every local change: mark dirty and push after a short pause
  useEffect(() => {
    if (!uid || !ready) return;
    if (skipNext.current) { skipNext.current = false; return; }
    meta.current = { ...meta.current, userId: uid, dirty: true }; writeMeta(meta.current);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(push, 1500);
    return () => window.clearTimeout(timer.current);
  }, [state, uid, ready, push]);

  // back online, or app brought to the front: catch up
  useEffect(() => {
    if (!uid) return;
    const onOnline = () => (meta.current.dirty ? push() : pull());
    const onFocus = () => { if (document.visibilityState === 'visible') onOnline(); };
    const onOffline = () => setStatus('offline');
    window.addEventListener('online', onOnline); window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onFocus);
    return () => { window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline); document.removeEventListener('visibilitychange', onFocus); };
  }, [uid, push, pull]);

  return { status, ready: !uid || ready, syncNow: () => (meta.current.dirty ? push() : pull()) };
}

/** Sign out and, by default, remove this user's data from the device (for shared phones). */
export async function signOutAndClear(clear: boolean, replace: (s: State) => void) {
  await supabase.auth.signOut();
  writeMeta({ userId: null, syncedAt: null, dirty: false });
  if (clear) replace(emptyState());
}

export async function deleteAccount(replace: (s: State) => void) {
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  await signOutAndClear(true, replace);
}
