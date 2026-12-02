import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Badge, Button, Card, Chip, ChipRow, Empty, ErrorText, Muted, Screen, Title } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { confirmAction, toast } from '@/lib/confirm';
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
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<'recue' | 'envoyee'>(params.tab === 'envoyee' ? 'envoyee' : 'recue');
  // Après l'envoi d'une demande, on arrive directement sur « Envoyées »
  useEffect(() => {
    if (params.tab === 'envoyee' || params.tab === 'recue') setTab(params.tab);
  }, [params.tab]);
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

  function respond(r: MyRequestRow, accept: boolean) {
    confirmAction(
      accept ? `Accepter la demande de ${r.counterpart_name} ?` : `Refuser la demande de ${r.counterpart_name} ?`,
      accept
        ? `${r.description} · ${r.pages} page${r.pages > 1 ? 's' : ''}. Vous pourrez ensuite discuter et fixer un lieu de rendez-vous public.`
        : 'La personne sera prévenue que vous ne pouvez pas prendre son document.',
      async () => {
        setBusyId(r.id);
        const { error } = await supabase.rpc('respond_request', { p_request_id: r.id, p_accept: accept });
        setBusyId(null);
        if (error) setError(error.message);
        else {
          if (accept) toast('Demande acceptée ✓ La conversation est ouverte.');
          load();
        }
      },
      accept ? 'Oui, accepter' : 'Oui, refuser',
      { tone: accept ? 'primary' : 'danger' },
    );
  }

  function cancel(r: MyRequestRow) {
    confirmAction(
      'Annuler cette demande ?',
      r.status === 'acceptee'
        ? `${r.counterpart_name} a déjà accepté : il ou elle sera prévenu(e). Vous pourrez refaire une demande plus tard si besoin.`
        : 'Le voyageur sera prévenu. Vous pourrez refaire une demande plus tard si besoin.',
      async () => {
        const { error } = await supabase.rpc('cancel_request', { p_request_id: r.id });
        if (error) setError(error.message);
        else load();
      },
      'Oui, annuler la demande',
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
                  <Button title="Refuser" variant="secondary" style={{ flex: 1 }} onPress={() => respond(r, false)} disabled={busyId === r.id} />
                  <Button title="Accepter" style={{ flex: 1 }} onPress={() => respond(r, true)} loading={busyId === r.id} />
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
                <Text
                  accessibilityRole="button"
                  onPress={() => cancel(r)}
                  style={{ color: colors.danger, fontWeight: '600', textAlign: 'center', paddingVertical: space.sm }}>
                  Annuler ma demande
                </Text>
              ) : null}
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
