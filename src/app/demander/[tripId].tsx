import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { TripCard } from '@/components/trip-card';
import { Button, Card, ErrorText, Input, Label, Muted, Screen } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import type { TripSearchRow } from '@/lib/types';

export default function Demander() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const { session } = useAuth();
  const [trip, setTrip] = useState<TripSearchRow | null>(null);
  const [description, setDescription] = useState('');
  const [pages, setPages] = useState('1');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('trip_search')
      .select('*')
      .eq('id', tripId)
      .single()
      .then(({ data, error }) => {
        if (error) setError('Ce trajet n’est plus disponible.');
        else setTrip(data as TripSearchRow);
      });
  }, [tripId]);

  async function send() {
    setError(null);
    const n = Number.parseInt(pages, 10);
    if (description.trim().length < 3) {
      setError('Décrivez brièvement le document.');
      return;
    }
    if (!Number.isFinite(n) || n < 1 || n > 20) {
      setError('Nombre de pages : entre 1 et 20.');
      return;
    }
    if (trip && n > trip.capacity_pages) {
      setError(`Ce voyageur accepte jusqu'à ${trip.capacity_pages} pages.`);
      return;
    }
    setLoading(true);
    const { error } = await supabase.from('requests').insert({
      trip_id: tripId,
      sender_id: session!.user.id,
      description: description.trim(),
      pages: n,
    });
    setLoading(false);
    if (error) {
      setError(error.code === '23505' ? 'Vous avez déjà fait une demande pour ce trajet.' : error.message);
      return;
    }
    router.dismissTo('/demandes');
  }

  if (!trip && !error) return <ActivityIndicator style={{ marginTop: space.xxl }} color={colors.primary} />;

  return (
    <Screen>
      {trip ? <TripCard trip={trip} /> : null}

      <View style={{ gap: space.sm }}>
        <Label>Quel document ?</Label>
        <Input
          value={description}
          onChangeText={setDescription}
          placeholder="ex. Acte de naissance + procuration signée"
          maxLength={280}
          multiline
          style={{ minHeight: 70, textAlignVertical: 'top' }}
        />
      </View>

      <View style={{ gap: space.sm }}>
        <Label>Nombre de pages</Label>
        <Input value={pages} onChangeText={setPages} keyboardType="number-pad" maxLength={2} />
      </View>

      <Card>
        <Muted>
          Le voyageur verra uniquement vos initiales. S'il accepte, vous pourrez convenir ensemble de la remise. Vous
          lui donnerez l'enveloppe ouverte pour qu'il puisse vérifier son contenu.
        </Muted>
      </Card>

      <ErrorText message={error} />
      {trip ? <Button title="Envoyer la demande" onPress={send} loading={loading} /> : null}
    </Screen>
  );
}
