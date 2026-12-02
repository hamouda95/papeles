import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { TripCard } from '@/components/trip-card';
import { Badge, Button, Empty, ErrorText, Screen, Title } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { confirmAction } from '@/lib/confirm';
import { useNotifications } from '@/lib/notifications';
import { toIsoDate } from '@/lib/places';
import { supabase } from '@/lib/supabase';
import type { Trip } from '@/lib/types';

export default function MesTrajets() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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
    setLoading(false);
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

  return (
    <Screen>
      <Title subtitle="Vous partez bientôt ? Proposez de porter quelques feuilles.">Mes trajets</Title>
      <Button title="+ Ajouter un trajet" onPress={() => router.push('/nouveau-trajet')} />
      <ErrorText message={error} />

      {loading ? (
        <ActivityIndicator color={colors.primary} />
      ) : trips.length === 0 ? (
        <Empty title="Aucun trajet à venir" hint="Ajoutez votre prochain voyage pour aider quelqu'un." />
      ) : (
        <View style={{ gap: space.md }}>
          {trips.map((t) => (
            <TripCard
              key={t.id}
              trip={t}
              badge={
                <View style={{ flexDirection: 'row', gap: space.sm }}>
                  <Badge label={t.status === 'ouvert' ? 'Ouvert aux demandes' : 'Complet'} />
                  {t.flight_number ? <Badge label={`Vol ${t.flight_number}`} /> : null}
                </View>
              }
              footer={<Button title="Annuler le trajet" variant="danger" onPress={() => cancelTrip(t)} />}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}
