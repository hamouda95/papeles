import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';

import { useAuth } from './auth';
import { supabase } from './supabase';

export type AppNotification = {
  id: string;
  kind: string;
  request_id: string | null;
  title: string;
  body: string;
  created_at: string;
};

type NotificationsState = {
  unread: number;
  latest: AppNotification | null; // dernière arrivée, pour la bannière
  version: number; // augmente à chaque nouvelle notification : les écrans s'en servent pour se recharger
  dismissLatest: () => void;
  markAllRead: () => Promise<void>;
  markRequestRead: (requestId: string) => Promise<void>;
};

const NotificationsContext = createContext<NotificationsState | null>(null);

// Compte les notifications non lues et écoute les nouvelles en temps réel.
export function NotificationsProvider({ children }: PropsWithChildren) {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [unread, setUnread] = useState(0);
  const [latest, setLatest] = useState<AppNotification | null>(null);
  const [version, setVersion] = useState(0);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshCount = useCallback(async () => {
    if (!userId) return setUnread(0);
    const { data } = await supabase.from('notifications').select('id').is('read_at', null);
    setUnread(data?.length ?? 0);
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setUnread(0);
      return;
    }
    refreshCount();
    const channel = supabase
      .channel(`notifications-${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        (payload) => {
          const n = payload.new as AppNotification;
          setUnread((u) => u + 1);
          setVersion((v) => v + 1);
          setLatest(n);
          if (hideTimer.current) clearTimeout(hideTimer.current);
          hideTimer.current = setTimeout(() => setLatest(null), 6000);
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [userId, refreshCount]);

  const markAllRead = useCallback(async () => {
    if (!userId) return;
    setUnread(0);
    await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
  }, [userId]);

  const markRequestRead = useCallback(
    async (requestId: string) => {
      if (!userId) return;
      await supabase
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('request_id', requestId)
        .is('read_at', null);
      refreshCount();
    },
    [userId, refreshCount],
  );

  return (
    <NotificationsContext.Provider
      value={{ unread, latest, version, dismissLatest: () => setLatest(null), markAllRead, markRequestRead }}>
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error('useNotifications doit être utilisé dans <NotificationsProvider>');
  return ctx;
}
