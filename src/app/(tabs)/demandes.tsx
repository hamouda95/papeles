import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Badge, Button, Card, Chip, ChipRow, Empty, ErrorText, Muted, Screen, Title } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { confirmAction } from '@/lib/confirm';
import { useNotifications } from '@/lib/notifications';
import { formatDate, modeEmoji } from '@/lib/places';
import { supabase } from '@/lib/supabase';
import type { MyRequestRow, RequestStatus } from '@/lib/types';

const STATUS: Record<RequestStatus, { label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' }> = {
  en_attente: { label: 'En attente', tone: 'warning' },
  acceptee: { label: 'Acceptée', tone: 'success' },
  refusee: { label: 'Refusée', tone: 'danger' },
  annulee: { label: 'Annulée', tone: 'danger' },
  remise: { label: 'Document remis', tone: 'neutral' },
  livree: { label: 'Livré', tone: 'success' },
};

export default function Demandes() {
  const [tab, setTab] = useState<'recue' | 'envoyee'>('recue');
  const [rows, setRows] = useState<MyRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { version, markAllRead } = useNotifications();

  const load = useCallback(async () => {
    setError(null);
    const { data, error } = await supabase.from('my_requests').select('*').order('created_at', { ascending: false });
    setLoading(false);
    if (error) setError(error.message);
    else setRows((data ?? []) as MyRequestRow[]);
  }, []);

  // À l'ouverture de l'onglet (et à chaque nouvelle notification) : on recharge et on marque comme lu
  useFocusEffect(
    useCallback(() => {
      load();
      markAllRead();
    }, [load, markAllRead, version]),
  );

  async function respond(id: string, accept: boolean) {
    setBusyId(id);
    const { error } = await supabase.rpc('respond_request', { p_request_id: id, p_accept: accept });
    setBusyId(null);
    if (error) setError(error.message);
    else load();
  }

  function cancel(id: string) {
    confirmAction(
      'Annuler cette demande ?',
      undefined,
      async () => {
        const { error } = await supabase.rpc('cancel_request', { p_request_id: id });
        if (error) setError(error.message);
        else load();
      },
      'Oui, annuler',
    );
  }

  const visible = rows.filter((r) => r.direction === tab);
  const pendingReceived = rows.filter((r) => r.direction === 'recue' && r.status === 'en_attente').length;

  return (
    <Screen>
      <Title>Demandes</Title>
      <ChipRow>
        <Chip
          label={pendingReceived ? `Reçues (${pendingReceived})` : 'Reçues'}
          selected={tab === 'recue'}
          onPress={() => setTab('recue')}
        />
        <Chip label="Envoyées" selected={tab === 'envoyee'} onPress={() => setTab('envoyee')} />
      </ChipRow>

      <ErrorText message={error} />

      {loading ? (
        <ActivityIndicator color={colors.primary} />
      ) : visible.length === 0 ? (
        <Empty
          title={tab === 'recue' ? 'Aucune demande reçue' : 'Aucune demande envoyée'}
          hint={tab === 'recue' ? 'Ajoutez un trajet pour recevoir des demandes.' : 'Cherchez un voyageur dans l’onglet Rechercher.'}
        />
      ) : (
        <View style={{ gap: space.md }}>
          {visible.map((r) => (
            <Card key={r.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>
                  {modeEmoji(r.mode)} {r.from_city} → {r.to_city}
                </Text>
                <Badge label={STATUS[r.status].label} tone={STATUS[r.status].tone} />
              </View>
              <Muted>
                {formatDate(r.travel_date)} · {r.direction === 'recue' ? 'De' : 'Voyageur'} :{' '}
                <Text style={{ fontWeight: '600', color: colors.text }}>{r.counterpart_name}</Text>
                {r.counterpart_verified ? ' ✓' : ''}
              </Muted>
              <Text style={{ color: colors.text }}>
                {r.description} · {r.pages} page{r.pages > 1 ? 's' : ''}
              </Text>

              {r.direction === 'recue' && r.status === 'en_attente' ? (
                <View style={{ flexDirection: 'row', gap: space.sm }}>
                  <Button title="Refuser" variant="secondary" style={{ flex: 1 }} onPress={() => respond(r.id, false)} disabled={busyId === r.id} />
                  <Button title="Accepter" style={{ flex: 1 }} onPress={() => respond(r.id, true)} loading={busyId === r.id} />
                </View>
              ) : null}

              {['acceptee', 'remise', 'livree'].includes(r.status) ? (
                <Button
                  title={r.status === 'livree' ? 'Voir la conversation' : '💬 Ouvrir la conversation'}
                  variant={r.status === 'livree' ? 'secondary' : 'primary'}
                  onPress={() => router.push({ pathname: '/conversation/[requestId]', params: { requestId: r.id } })}
                />
              ) : null}

              {r.direction === 'envoyee' && (r.status === 'en_attente' || r.status === 'acceptee') ? (
                <Button title="Annuler ma demande" variant="danger" onPress={() => cancel(r.id)} />
              ) : null}
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
