import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { PressableScale, Skeleton } from '@/components/motion';
import { HeroPage } from '@/components/page-hero';
import { TripCard } from '@/components/trip-card';
import { Badge, Button, Card, Empty, ErrorText } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { confirmAction } from '@/lib/confirm';
import { useNotifications } from '@/lib/notifications';
import { toIsoDate } from '@/lib/places';
import { supabase } from '@/lib/supabase';
import type { MyRequestRow, Trip } from '@/lib/types';
import { DemoNote } from '@/components/demo-note';

export default function MesTrajets() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [received, setReceived] = useState<MyRequestRow[]>([]);
  const { version, tripsVersion } = useNotifications();

  const load = useCallback(async () => {
    setError(null);
    // La RLS ne renvoie que les trajets de l'utilisateur connecté
    const { data, error } = await supabase
      .from('trips')
      .select('*')
      .gte('travel_date', toIsoDate(new Date()))
      .neq('status', 'annule')
      .order('travel_date');
    const { data: reqs } = await supabase.from('my_requests').select('*').eq('direction', 'recue');
    setLoading(false);
    setReceived((reqs ?? []) as MyRequestRow[]);
    if (error) setError(error.message);
    else setTrips((data ?? []) as Trip[]);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load, version, tripsVersion]),
  );

  function cancelTrip(trip: Trip) {
    confirmAction(
      'Annuler ce trajet ?',
      `${trip.from_city} → ${trip.to_city}. Les personnes qui vous ont fait une demande seront prévenues et leur demande sera annulée.`,
      async () => {
        const { error } = await supabase.from('trips').update({ status: 'annule' }).eq('id', trip.id);
        if (error) setError(error.message);
        else load();
      },
      'Oui, annuler',
    );
  }

  function summary(tripId: string) {
    const rs = received.filter((r) => r.trip_id === tripId);
    const pending = rs.filter((r) => r.status === 'en_attente').length;
    const active = rs.filter((r) => ['acceptee', 'remise'].includes(r.status)).length;
    return { pending, active, total: rs.length };
  }

  return (
    <HeroPage
      title="Mes trajets"
      subtitle="Vous partez bientôt ? Portez quelques feuilles."
      right={
        <PressableScale onPress={() => router.push('/nouveau-trajet')} accessibilityRole="button" accessibilityLabel="Ajouter un trajet" style={styles.add}>
          <Text style={styles.addText}>＋</Text>
        </PressableScale>
      }>
      <DemoNote what="les trajets" />
      <ErrorText message={error} />

      {loading ? (
        <Card style={{ gap: space.sm }}>
          <Skeleton height={18} width="50%" />
          <Skeleton height={44} />
        </Card>
      ) : trips.length === 0 ? (
        <Card>
          <Empty title="Aucun trajet à venir" hint="Ajoutez votre prochain voyage : les expéditeurs vous trouveront dans Rechercher." />
          <Button title="+ Ajouter un trajet" onPress={() => router.push('/nouveau-trajet')} />
        </Card>
      ) : (
        trips.map((t, i) => {
          const s = summary(t.id);
          return (
            <Animated.View key={t.id} entering={FadeInDown.delay(i * 60).springify().damping(18)}>
              <TripCard
                trip={t}
                badge={
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                    <Badge label={t.status === 'ouvert' ? 'Ouvert aux demandes' : 'Complet'} tone={t.status === 'ouvert' ? 'success' : 'warning'} />
                    {t.flight_number ? <Badge label={`Vol ${t.flight_number}`} /> : null}
                    {s.pending ? <Badge label={`📩 ${s.pending} à traiter`} tone="warning" /> : null}
                    {s.active ? <Badge label={`🤝 ${s.active} en cours`} /> : null}
                  </View>
                }
                footer={
                  <View style={{ gap: space.xs }}>
                    {s.total ? (
                      <Button title="Voir les demandes" onPress={() => router.push({ pathname: '/demandes', params: { tab: 'recue' } })} />
                    ) : null}
                    <Text accessibilityRole="button" onPress={() => cancelTrip(t)} style={{ color: colors.danger, fontWeight: '700', textAlign: 'center', paddingVertical: space.sm }}>
                      Annuler ce trajet
                    </Text>
                  </View>
                }
              />
            </Animated.View>
          );
        })
      )}
    </HeroPage>
  );
}

const styles = {
  add: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  addText: { color: '#fff', fontSize: 26, fontWeight: '700' as const, lineHeight: 30 },
};
