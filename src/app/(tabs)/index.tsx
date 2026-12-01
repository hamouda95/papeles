import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { CityPicker } from '@/components/city-picker';
import { TripCard } from '@/components/trip-card';
import { Button, Empty, ErrorText, Screen, Title } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { useNotifications } from '@/lib/notifications';
import { FRANCE, MAGHREB, type City } from '@/lib/places';
import { supabase } from '@/lib/supabase';
import type { TripSearchRow } from '@/lib/types';

export default function Rechercher() {
  const [from, setFrom] = useState<City | null>(null);
  const [to, setTo] = useState<City | null>(null);
  const [trips, setTrips] = useState<TripSearchRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { tripsVersion } = useNotifications();

  const firstLoad = useRef(true);
  const search = useCallback(async () => {
    // Le chargement n'est affiché que la première fois : les mises à jour en direct sont silencieuses
    if (firstLoad.current) setLoading(true);
    setError(null);
    let query = supabase.from('trip_search').select('*').eq('is_mine', false).order('travel_date').limit(50);
    if (from) query = query.eq('from_city', from.name);
    if (to) query = query.eq('to_city', to.name);
    const { data, error } = await query;
    setLoading(false);
    firstLoad.current = false;
    if (error) setError(error.message);
    else setTrips((data ?? []) as TripSearchRow[]);
  }, [from, to]);

  // Relance la recherche à chaque retour sur l'onglet et à chaque changement de filtre
  // …et dès qu'un trajet change quelque part (signal en direct)
  useFocusEffect(
    useCallback(() => {
      search();
    }, [search, tripsVersion]),
  );

  return (
    <Screen>
      <Title subtitle="Trouvez un voyageur qui part vers la bonne ville.">Envoyer un document</Title>

      <CityPicker label="Départ" cities={FRANCE} value={from} onChange={setFrom} allowAny />
      <CityPicker label="Arrivée" cities={MAGHREB} value={to} onChange={setTo} allowAny />

      <ErrorText message={error} />

      {loading ? (
        <ActivityIndicator color={colors.primary} />
      ) : trips.length === 0 ? (
        <Empty title="Aucun voyageur pour ce trajet" hint="Essayez une autre ville ou revenez plus tard." />
      ) : (
        <View style={{ gap: space.md }}>
          {trips.map((t) => (
            <TripCard
              key={t.id}
              trip={t}
              footer={
                <Button
                  title={`Demander à ${t.traveler_initials}`}
                  onPress={() => router.push({ pathname: '/demander/[tripId]', params: { tripId: t.id } })}
                />
              }
            />
          ))}
        </View>
      )}
    </Screen>
  );
}
