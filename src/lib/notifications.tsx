import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';

import { useAuth } from './auth';
import { registerForPush } from './push';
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
  unread: number; // notifications hors messages (onglet Demandes)
  unreadMessages: number; // messages non lus (onglet Messages)
  latest: AppNotification | null; // dernière arrivée, pour la bannière
  version: number; // augmente à chaque nouvelle notification : les écrans s'en servent pour se recharger
  tripsVersion: number; // augmente quand un trajet change n'importe où (signal diffusé par la base)
  dismissLatest: () => void;
  markAllRead: () => Promise<void>;
  markRequestRead: (requestId: string) => Promise<void>;
  setActiveRequest: (requestId: string | null) => void; // conversation affichée à l'écran
};

const NotificationsContext = createContext<NotificationsState | null>(null);

// Compte les notifications non lues et écoute les nouvelles en temps réel.
export function NotificationsProvider({ children }: PropsWithChildren) {
  const { session, refreshProfile } = useAuth();
  const userId = session?.user.id;
  const [unread, setUnread] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [latest, setLatest] = useState<AppNotification | null>(null);
  const [version, setVersion] = useState(0);
  const [tripsVersion, setTripsVersion] = useState(0);
  const tripsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRequest = useRef<string | null>(null);

  const refreshCount = useCallback(async () => {
    if (!userId) {
      setUnread(0);
      setUnreadMessages(0);
      return;
    }
    const { data } = await supabase.from('notifications').select('id, kind').is('read_at', null);
    const rows = (data ?? []) as { kind: string }[];
    setUnreadMessages(rows.filter((n) => n.kind === 'message').length);
    setUnread(rows.filter((n) => n.kind !== 'message').length);
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setUnread(0);
      setUnreadMessages(0);
      return;
    }
    refreshCount();
    registerForPush();
    const channel = supabase
      .channel(`notifications-${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        (payload) => {
          const n = payload.new as AppNotification;
          setVersion((v) => v + 1);
          if (n.kind.startsWith('identite')) refreshProfile();
          // Pas de bannière pour la conversation qu'on est déjà en train de lire
          if (n.request_id && n.request_id === activeRequest.current) return;
          if (n.kind === 'message') setUnreadMessages((u) => u + 1);
          else setUnread((u) => u + 1);
          setLatest(n);
          if (hideTimer.current) clearTimeout(hideTimer.current);
          hideTimer.current = setTimeout(() => setLatest(null), 6000);
        },
      )
      .subscribe();

    // Signal « trajets modifiés » (canal privé : seule la base peut y émettre) : on regroupe les rafales (300 ms) avant de recharger
    const trips = supabase
      .channel('trips', { config: { private: true } })
      .on('broadcast', { event: 'changed' }, () => {
        if (tripsTimer.current) clearTimeout(tripsTimer.current);
        tripsTimer.current = setTimeout(() => setTripsVersion((v) => v + 1), 300);
      })
      .subscribe();

    // Retour au premier plan : la connexion a pu être coupée, on resynchronise tout
    const appState = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      refreshCount();
      setVersion((v) => v + 1);
      setTripsVersion((v) => v + 1);
    });

    return () => {
      supabase.removeChannel(channel);
      supabase.removeChannel(trips);
      appState.remove();
      if (hideTimer.current) clearTimeout(hideTimer.current);
      if (tripsTimer.current) clearTimeout(tripsTimer.current);
    };
  }, [userId, refreshCount, refreshProfile]);

  const setActiveRequest = useCallback((id: string | null) => {
    activeRequest.current = id;
  }, []);

  const markAllRead = useCallback(async () => {
    if (!userId) return;
    setUnread(0);
    // Les messages restent non lus tant que la conversation n'est pas ouverte
    await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null).neq('kind', 'message');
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
      value={{ unread, unreadMessages, latest, version, tripsVersion, dismissLatest: () => setLatest(null), markAllRead, markRequestRead,
        setActiveRequest,
      }}>
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error('useNotifications doit être utilisé dans <NotificationsProvider>');
  return ctx;
}
