import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { TripCard } from '@/components/trip-card';
import { Button, Card, Chip, ErrorText, Input, Label, Muted, Screen } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { toast } from '@/lib/confirm';
import { formatDateLong, toIsoDate } from '@/lib/places';
import { supabase } from '@/lib/supabase';
import type { TripSearchRow } from '@/lib/types';

const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return toIsoDate(d);
};

export default function Demander() {
  const { tripId, finalCity: wantedCity } = useLocalSearchParams<{ tripId: string; finalCity?: string }>();
  const { session } = useAuth();
  const [trip, setTrip] = useState<TripSearchRow | null>(null);
  const [description, setDescription] = useState('');
  const [pages, setPages] = useState(1);
  const [recipient, setRecipient] = useState('');
  const [finalCity, setFinalCity] = useState(wantedCity ?? '');
  const [deliverBy, setDeliverBy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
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
    if (description.trim().length < 3) return setError('Décrivez brièvement le document.');
    if (recipient.trim().length < 2) return setError(`Indiquez qui récupère le document à ${trip?.to_city ?? 'l’arrivée'}.`);
    if (trip && pages > trip.capacity_pages) return setError(`Ce voyageur accepte jusqu'à ${trip.capacity_pages} pages.`);
    setLoading(true);
    const { error } = await supabase.from('requests').insert({
      trip_id: tripId,
      sender_id: session!.user.id,
      description: description.trim(),
      pages,
      recipient_name: recipient.trim(),
      final_city: finalCity.trim() || null,
      deliver_by: deliverBy,
      message: message.trim() || null,
    });
    setLoading(false);
    if (error) {
      setError(
        error.code === '23505'
          ? 'Vous avez déjà une demande en cours pour ce trajet : retrouvez-la dans Demandes › Envoyées.'
          : error.message,
      );
      return;
    }
    toast(`Demande envoyée à ${trip?.traveler_initials ?? 'au voyageur'}`);
    router.dismissTo({ pathname: '/demandes', params: { tab: 'envoyee' } });
  }

  if (!trip && !error) return <ActivityIndicator style={{ marginTop: space.xxl }} color={colors.primary} />;

  // Déjà une demande en cours : on le dit tout de suite, sans formulaire
  if (trip?.my_request_status) {
    return (
      <Screen>
        <TripCard trip={trip} />
        <Card>
          <Label>Demande déjà envoyée</Label>
          <Muted>Vous avez une demande en cours sur ce trajet. Suivez-la, ou annulez-la pour en refaire une.</Muted>
          <Button title="Voir ma demande" onPress={() => router.dismissTo({ pathname: '/demandes', params: { tab: 'envoyee' } })} />
        </Card>
      </Screen>
    );
  }

  const max = trip?.capacity_pages ?? 20;
  const deadlines = [
    { label: 'Pas de date', value: null },
    { label: 'Sous 1 semaine', value: inDays(7) },
    { label: 'Sous 2 semaines', value: inDays(14) },
    { label: 'Sous 1 mois', value: inDays(30) },
  ];

  return (
    <Screen>
      {trip ? <TripCard trip={trip} /> : null}

      {trip ? (
        <View style={styles.handover}>
          <Text style={styles.handoverText}>
            📍 Vous remettez l'enveloppe au voyageur à <Text style={{ fontWeight: '800' }}>{trip.from_city}</Text>, avant son départ.
          </Text>
        </View>
      ) : null}

      {trip && wantedCity && wantedCity !== trip.to_city ? (
        <View style={[styles.handover, { backgroundColor: colors.warningSoft }]}>
          <Text style={[styles.handoverText, { color: colors.accent }]}>
            Ce voyageur arrive à {trip.to_city}, pas à {wantedCity} : la personne qui récupère le document devra venir à {trip.to_city}, ou le faire suivre.
          </Text>
        </View>
      ) : null}

      <View style={{ gap: space.sm }}>
        <Label>Quel document ?</Label>
        <Input
          value={description}
          onChangeText={setDescription}
          placeholder="ex. Acte de naissance + procuration signée"
          maxLength={280}
          multiline
          accessibilityLabel="Quel document ?"
          style={{ minHeight: 70, textAlignVertical: 'top' }}
        />
        <Text style={styles.counter}>{description.length}/280</Text>
      </View>

      <View style={{ gap: space.sm }}>
        <Label>Nombre de pages (jusqu'à {max})</Label>
        <View style={styles.stepper}>
          <Button title="−" accessibilityLabel="Moins de pages" variant="secondary" style={styles.stepBtn} onPress={() => setPages((p) => Math.max(1, p - 1))} disabled={pages <= 1} />
          <Text style={styles.stepValue} accessibilityLiveRegion="polite" accessibilityLabel={`${pages} page${pages > 1 ? 's' : ''}`}>
            {pages}
          </Text>
          <Button title="+" accessibilityLabel="Plus de pages" variant="secondary" style={styles.stepBtn} onPress={() => setPages((p) => Math.min(max, p + 1))} disabled={pages >= max} />
        </View>
      </View>

      <View style={{ gap: space.sm }}>
        <Label>Qui récupère le document à {trip?.to_city ?? 'l’arrivée'} ?</Label>
        <Input value={recipient} onChangeText={setRecipient} placeholder="ex. Samia, ma sœur" maxLength={60} accessibilityLabel="Qui récupère le document à l'arrivée ?" />
        <Input
          value={finalCity}
          onChangeText={setFinalCity}
          placeholder={`Ville finale, si ce n'est pas ${trip?.to_city ?? 'la ville d’arrivée'} (facultatif)`}
          maxLength={60}
          accessibilityLabel="Ville finale du document (facultatif)"
        />
        <Muted>Pas de numéro ni d'adresse ici : vous les échangerez dans la conversation une fois la demande acceptée.</Muted>
      </View>

      <View style={{ gap: space.sm }}>
        <Label>À remettre avant…</Label>
        <View style={styles.chips}>
          {deadlines.map((d) => (
            <Chip key={d.label} label={d.label} selected={deliverBy === d.value} onPress={() => setDeliverBy(d.value)} />
          ))}
        </View>
        {deliverBy ? <Muted>Au plus tard le {formatDateLong(deliverBy).toLowerCase()}.</Muted> : null}
      </View>

      <View style={{ gap: space.sm }}>
        <Label>Un mot pour le voyageur (facultatif)</Label>
        <Input
          value={message}
          onChangeText={setMessage}
          placeholder="ex. Je peux venir à l'aéroport le jour du départ."
          maxLength={500}
          multiline
          accessibilityLabel="Un mot pour le voyageur"
          style={{ minHeight: 60, textAlignVertical: 'top' }}
        />
      </View>

      <Card>
        <Label>Comment ça se passe</Label>
        <Muted>1. Le voyageur voit vos initiales et votre demande, puis accepte ou non.</Muted>
        <Muted>2. S'il accepte, vous choisissez ensemble un lieu public à {trip?.from_city ?? 'la ville de départ'}.</Muted>
        <Muted>
          3. Vous lui donnez l'enveloppe ouverte : il photographie le contenu (photo visible par vous deux seulement,
          supprimée dès l'arrivée confirmée).
        </Muted>
        <Muted>
          4. À {trip?.to_city ?? 'l’arrivée'}, il remet l'enveloppe à {recipient.trim() || 'la personne que vous indiquez'}. Vous confirmez
          dans l'app quand elle l'a bien reçue.
        </Muted>
      </Card>

      <ErrorText message={error} />
      {trip ? <Button title="Envoyer la demande" onPress={send} loading={loading} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  handover: { backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: space.md },
  handoverText: { color: colors.primary, fontSize: 14, fontWeight: '600' },
  counter: { alignSelf: 'flex-end', fontSize: 12, color: colors.textMuted },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stepBtn: { width: 52, minHeight: 48, paddingHorizontal: 0 },
  stepValue: { minWidth: 40, textAlign: 'center', fontSize: 22, fontWeight: '800', color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
