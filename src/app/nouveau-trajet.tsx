import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Calendar } from '@/components/calendar';
import { CityPicker } from '@/components/city-picker';
import { TimePicker } from '@/components/time-picker';
import { Button, Chip, ChipRow, ErrorText, Input, Label, Muted, Screen } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { FRANCE, MAGHREB, MODES, formatDateLong, formatTime, toIsoDate, type City } from '@/lib/places';
import { supabase } from '@/lib/supabase';
import type { TravelMode } from '@/lib/types';

export default function NouveauTrajet() {
  const { session } = useAuth();
  const [from, setFrom] = useState<City | null>(null);
  const [to, setTo] = useState<City | null>(null);
  const today = toIsoDate(new Date());
  const inOneYear = toIsoDate(new Date(new Date().setFullYear(new Date().getFullYear() + 1)));
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null); // « HH:MM »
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
    if (!date) {
      setError('Choisissez la date du voyage dans le calendrier.');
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
      travel_date: date,
      departure_time: time,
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
        <Calendar value={date} onChange={setDate} minDate={today} maxDate={inOneYear} />
      </View>

      <View style={{ gap: space.sm }}>
        <Label>Heure de départ</Label>
        <TimePicker value={time} onChange={setTime} />
      </View>

      {date ? (
        <View style={{ padding: space.md, borderRadius: radius.md, backgroundColor: colors.primarySoft }}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: colors.primary }}>
            📅 {formatDateLong(date)}
            {time ? ` · ${formatTime(time)}` : ''}
          </Text>
        </View>
      ) : null}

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
