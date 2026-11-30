import DateTimePicker from '@react-native-community/datetimepicker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { CityPicker } from '@/components/city-picker';
import { Button, Chip, ChipRow, ErrorText, Input, Label, Muted, Screen } from '@/components/ui';
import { space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { FRANCE, MAGHREB, MODES, formatDate, toIsoDate, type City } from '@/lib/places';
import { supabase } from '@/lib/supabase';
import type { TravelMode } from '@/lib/types';

export default function NouveauTrajet() {
  const { session } = useAuth();
  const [from, setFrom] = useState<City | null>(null);
  const [to, setTo] = useState<City | null>(null);
  const [date, setDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d;
  });
  const [showPicker, setShowPicker] = useState(Platform.OS === 'ios');
  const [mode, setMode] = useState<TravelMode>('avion');
  const [flightNumber, setFlightNumber] = useState('');
  const [pages, setPages] = useState('10');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (!from || !to) {
      setError('Choisissez une ville de départ et une ville d’arrivée.');
      return;
    }
    const capacity = Number.parseInt(pages, 10);
    if (!Number.isFinite(capacity) || capacity < 1 || capacity > 50) {
      setError('Nombre de pages : entre 1 et 50.');
      return;
    }
    setLoading(true);
    const { error } = await supabase.from('trips').insert({
      traveler_id: session!.user.id,
      from_city: from.name,
      from_country: from.country,
      to_city: to.name,
      to_country: to.country,
      travel_date: toIsoDate(date),
      mode,
      flight_number: mode === 'avion' && flightNumber.trim() ? flightNumber.trim().toUpperCase().replace(/\s/g, '') : null,
      capacity_pages: capacity,
      notes: notes.trim() || null,
    });
    setLoading(false);
    if (error) setError(error.message);
    else router.back();
  }

  return (
    <Screen>
      <CityPicker label="Je pars de" cities={FRANCE} value={from} onChange={setFrom} />
      <CityPicker label="J'arrive à" cities={MAGHREB} value={to} onChange={setTo} />

      <View style={{ gap: space.sm }}>
        <Label>Date du voyage</Label>
        {Platform.OS === 'web' ? (
          // Le sélecteur natif n'existe pas sur le web : on propose les 30 prochains jours.
          <ChipRow>
            {Array.from({ length: 30 }, (_, i) => {
              const d = new Date();
              d.setDate(d.getDate() + i + 1);
              const value = toIsoDate(d);
              return (
                <Chip key={value} label={formatDate(value)} selected={toIsoDate(date) === value} onPress={() => setDate(d)} />
              );
            })}
          </ChipRow>
        ) : null}
        {Platform.OS === 'android' ? (
          <Button title={formatDate(toIsoDate(date))} variant="secondary" onPress={() => setShowPicker(true)} />
        ) : null}
        {showPicker && Platform.OS !== 'web' ? (
          <DateTimePicker
            value={date}
            mode="date"
            minimumDate={new Date()}
            display={Platform.OS === 'ios' ? 'compact' : 'default'}
            locale="fr-FR"
            onChange={(_e, d) => {
              if (Platform.OS === 'android') setShowPicker(false);
              if (d) setDate(d);
            }}
            style={{ alignSelf: 'flex-start' }}
          />
        ) : null}
      </View>

      <View style={{ gap: space.sm }}>
        <Label>Moyen de transport</Label>
        <ChipRow>
          {MODES.map((m) => (
            <Chip key={m.value} label={`${m.emoji} ${m.label}`} selected={mode === m.value} onPress={() => setMode(m.value)} />
          ))}
        </ChipRow>
      </View>

      {mode === 'avion' ? (
        <View style={{ gap: space.sm }}>
          <Label>Numéro de vol (facultatif)</Label>
          <Input value={flightNumber} onChangeText={setFlightNumber} placeholder="ex. AH1005" autoCapitalize="characters" />
          <Muted>Il ne sera jamais montré aux autres. Il servira à prévenir l'expéditeur en cas de retard.</Muted>
        </View>
      ) : null}

      <View style={{ gap: space.sm }}>
        <Label>Nombre de pages maximum</Label>
        <Input value={pages} onChangeText={setPages} keyboardType="number-pad" maxLength={2} />
      </View>

      <View style={{ gap: space.sm }}>
        <Label>Un mot pour les expéditeurs (facultatif)</Label>
        <Input
          value={notes}
          onChangeText={setNotes}
          placeholder="ex. Remise possible à Paris 12e la veille du départ"
          multiline
          maxLength={280}
          style={{ minHeight: 80, textAlignVertical: 'top' }}
        />
      </View>

      <ErrorText message={error} />
      <Button title="Publier le trajet" onPress={save} loading={loading} />
    </Screen>
  );
}
