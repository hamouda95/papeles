import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Calendar } from '@/components/calendar';
import { BottomSheet } from '@/components/filter-sheet';
import { PressableScale } from '@/components/motion';
import { PlaceSearch, type Place } from '@/components/place-search';
import { flagOf } from '@/components/trip-card';
import { Button, ErrorText, Input, Label, Muted } from '@/components/ui';
import { colors, radius, shadow, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { toast } from '@/lib/confirm';
import { CITIES as ALL_CITIES, MODES, otherSide, formatDate, formatDateLong, formatTime, toIsoDate } from '@/lib/places';
import { supabase } from '@/lib/supabase';
import type { TravelMode } from '@/lib/types';
import { ALIASES } from '@/lib/geo';
import { useGutter } from '@/lib/layout';
import { CalendarDays, Clock } from 'lucide-react-native';
import { ModeIcon } from '@/components/icons';

// Europe <-> Afrique, dans les deux sens (villes seulement)
const CITIES: Place[] = ALL_CITIES.map((c): Place => ({ kind: 'city', name: c.name, country: c.country, aliases: ALIASES[c.name] }));
// Heure en deux touches : l'heure, puis les minutes (par 5)
const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));
const PAGE_STEPS = [5, 10, 20, 30, 50];

function addDays(n: number) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return toIsoDate(d);
}

// Champ cliquable qui ouvre une feuille (date, heure)
function PickerField({ icon, label, value, onPress }: { icon: 'date' | 'heure'; label: string; value: string | null; onPress: () => void }) {
  const I = icon === 'date' ? CalendarDays : Clock;
  return (
    <PressableScale onPress={onPress} scaleTo={0.98} hapticKind="select" accessibilityRole="button" accessibilityLabel={`${label} : ${value ?? 'à choisir'}`} style={styles.field}>
      <I size={18} color={colors.primary} />
      <Text style={[styles.fieldText, !value && { color: colors.textMuted, fontWeight: '600' }]} numberOfLines={1}>
        {value ?? label}
      </Text>
      <Text style={{ color: colors.textMuted }}>▾</Text>
    </PressableScale>
  );
}

export default function NouveauTrajet() {
  const { session } = useAuth();
  const insets = useSafeAreaInsets();
  const gutter = useGutter();
  const [from, setFrom] = useState<Place | null>(null);
  const [to, setTo] = useState<Place | null>(null);
  const today = toIsoDate(new Date());
  const inOneYear = addDays(365);
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null); // « HH:MM »
  const [mode, setMode] = useState<TravelMode | null>(null);
  const [hour, setHour] = useState<string | null>(null); // étape 1 du choix de l'heure
  const [flightNumber, setFlightNumber] = useState('');
  const [pages, setPages] = useState(10);
  const [notes, setNotes] = useState('');
  const [sheet, setSheet] = useState<'date' | 'time' | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (!from || !to) {
      setError('Indiquez la ville de départ et la ville d’arrivée.');
      return;
    }
    if (!date) {
      setError('Choisissez la date du voyage.');
      return;
    }
    if (!mode) {
      setError('Choisissez votre moyen de transport.');
      return;
    }
    if (date === today && time) {
      const [h, m] = time.split(':').map(Number);
      const now = new Date();
      if (h * 60 + m < now.getHours() * 60 + now.getMinutes()) {
        setError('Ce départ est déjà passé : vérifiez la date et l’heure.');
        return;
      }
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
      capacity_pages: pages,
      notes: notes.trim() || null,
    });
    setLoading(false);
    if (error) setError(error.code === '23505' ? 'Vous avez déjà publié ce trajet pour cette date : retrouvez-le dans Trajets.' : error.message);
    else {
      toast('Trajet publié. Les expéditeurs peuvent vous écrire.');
      router.back();
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.lg, paddingHorizontal: gutter, gap: space.lg, paddingBottom: insets.bottom + 120 }}>
        {/* Itinéraire */}
        <View style={[styles.card, { zIndex: 20 }]}>
          <Label>Votre trajet</Label>
          <PlaceSearch icon="depart" placeholder="D'où partez-vous ?" places={otherSide(CITIES, to)} value={from} onChange={setFrom} flagOf={flagOf} />
          <PlaceSearch icon="arrivee" placeholder="Où allez-vous ?" places={otherSide(CITIES, from)} value={to} onChange={setTo} flagOf={flagOf} />
        </View>

        {/* Quand */}
        <View style={styles.card}>
          <Label>Quand ?</Label>
          <View style={styles.quick}>
            {[
              { label: 'Demain', iso: addDays(1) },
              { label: 'Dans 3 j', iso: addDays(3) },
              { label: 'Dans 1 sem.', iso: addDays(7) },
              { label: 'Dans 2 sem.', iso: addDays(14) },
              { label: 'Dans 1 mois', iso: addDays(30) },
            ].map((q) => (
              <PressableScale
                key={q.label}
                onPress={() => setDate(q.iso)}
                hapticKind="select"
                scaleTo={0.95}
                accessibilityRole="button"
                accessibilityState={{ selected: date === q.iso }}
                style={[styles.quickChip, date === q.iso && styles.quickChipOn]}>
                <Text style={[styles.quickText, date === q.iso && { color: '#fff' }]}>{q.label}</Text>
              </PressableScale>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 3 }}>
              <PickerField icon="date" label="Date" value={date ? formatDate(date) : null} onPress={() => setSheet('date')} />
            </View>
            <View style={{ flex: 2 }}>
              <PickerField icon="heure" label="Heure" value={time ? formatTime(time) : null} onPress={() => setSheet('time')} />
            </View>
          </View>
          <Muted style={{ fontSize: 13 }}>L'heure est facultative, mais elle aide à fixer le rendez-vous avant le départ.</Muted>
        </View>

        {/* Transport */}
        <View style={styles.card}>
          <Label>Transport</Label>
          <View style={styles.modes}>
            {MODES.map((m) => {
              const on = mode === m.value;
              return (
                <PressableScale
                  key={m.value}
                  onPress={() => setMode(m.value)}
                  hapticKind="select"
                  scaleTo={0.93}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={[styles.mode, on && styles.modeOn]}>
                  <ModeIcon mode={m.value} size={24} color={on ? colors.primary : colors.text} />
                  <Text style={[styles.modeText, on && { color: colors.primary }]}>{m.label}</Text>
                </PressableScale>
              );
            })}
          </View>
          {mode === 'avion' ? (
            <>
              <Input value={flightNumber} onChangeText={setFlightNumber} placeholder="N° de vol (facultatif), ex. TU723" autoCapitalize="characters" />
              <Muted style={{ fontSize: 13 }}>Jamais montré aux autres : il sert à prévenir en cas de retard.</Muted>
            </>
          ) : null}
        </View>

        {/* Capacité */}
        <View style={[styles.card, styles.row]}>
          <View style={{ flex: 1 }}>
            <Label>Pages maximum</Label>
            <Muted style={{ fontSize: 13 }}>Documents A4, enveloppe ouverte</Muted>
          </View>
          <View style={styles.stepper}>
            <PressableScale onPress={() => setPages((p) => Math.max(1, p - 1))} style={styles.stepBtn} accessibilityRole="button" accessibilityLabel="Moins de pages">
              <Text style={styles.stepTxt}>−</Text>
            </PressableScale>
            <Text style={styles.stepVal} accessibilityLiveRegion="polite" accessibilityLabel={`${pages} page${pages > 1 ? 's' : ''}`}>
              {pages}
            </Text>
            <PressableScale onPress={() => setPages((p) => Math.min(50, p + 1))} style={styles.stepBtn} accessibilityRole="button" accessibilityLabel="Plus de pages">
              <Text style={styles.stepTxt}>+</Text>
            </PressableScale>
          </View>
        </View>
        <View style={[styles.quick, { marginTop: -space.sm }]}>
          {PAGE_STEPS.map((n) => (
            <PressableScale
              key={n}
              onPress={() => setPages(n)}
              hapticKind="select"
              scaleTo={0.95}
              accessibilityRole="button"
              accessibilityState={{ selected: pages === n }}
              style={[styles.quickChip, pages === n && styles.quickChipOn]}>
              <Text style={[styles.quickText, pages === n && { color: '#fff' }]}>{n} pages</Text>
            </PressableScale>
          ))}
        </View>

        {/* Note */}
        <View style={styles.card}>
          <Label>Un mot pour les expéditeurs (facultatif)</Label>
          <Input
            value={notes}
            onChangeText={setNotes}
            placeholder="ex. Remise possible à la gare la veille du départ"
            multiline
            maxLength={280}
            style={{ minHeight: 70, textAlignVertical: 'top' }}
          />
        </View>

        {from && to && date ? (
          <View style={styles.summary}>
            <Text style={styles.summaryText}>
              {from.name} → {to.name} {flagOf(to.country)} · {formatDateLong(date)}
              {time ? ` · ${formatTime(time)}` : ''}
            </Text>
          </View>
        ) : null}
        <ErrorText message={error} />
        <Button title="Publier le trajet" onPress={save} loading={loading} />
      </ScrollView>

      <BottomSheet visible={sheet === 'date'} title="Date du voyage" onClose={() => setSheet(null)}>
        <Calendar
          value={date}
          minDate={today}
          maxDate={inOneYear}
          onChange={(d) => {
            setDate(d);
            setSheet(null);
          }}
        />
      </BottomSheet>

      <BottomSheet
        visible={sheet === 'time'}
        title={hour ? `Départ à ${Number(hour)}h… et les minutes ?` : 'Heure de départ'}
        onClose={() => {
          setSheet(null);
          setHour(null);
        }}>
        <ScrollView style={{ maxHeight: 380 }}>
          <View style={styles.timeGrid}>
            {!hour ? (
              <>
                <PressableScale
                  onPress={() => {
                    setTime(null);
                    setSheet(null);
                  }}
                  style={[styles.timeCell, { width: '100%' }, time === null && styles.timeOn]}>
                  <Text style={[styles.timeText, time === null && { color: '#fff' }]}>Pas encore connue</Text>
                </PressableScale>
                {HOURS.map((h) => (
                  <PressableScale
                    key={h}
                    onPress={() => setHour(h)}
                    accessibilityRole="button"
                    accessibilityLabel={`${Number(h)} heures`}
                    style={[styles.timeCell, time?.startsWith(h) && styles.timeOn]}>
                    <Text style={[styles.timeText, time?.startsWith(h) && { color: '#fff' }]}>{Number(h)}h</Text>
                  </PressableScale>
                ))}
              </>
            ) : (
              <>
                {MINUTES.map((m) => (
                  <PressableScale
                    key={m}
                    onPress={() => {
                      setTime(`${hour}:${m}`);
                      setHour(null);
                      setSheet(null);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${Number(hour)} h ${m === '00' ? 'pile' : Number(m)}`}
                    style={styles.timeCell}>
                    <Text style={styles.timeText}>{`${Number(hour)}h${m}`}</Text>
                  </PressableScale>
                ))}
                <PressableScale onPress={() => setHour(null)} style={[styles.timeCell, { width: '100%' }]} accessibilityRole="button">
                  <Text style={styles.timeText}>‹ Changer l'heure</Text>
                </PressableScale>
              </>
            )}
          </View>
        </ScrollView>
      </BottomSheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: space.lg, gap: space.sm, ...shadow.card },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 50,
    paddingHorizontal: space.md,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  fieldText: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  quickChip: {
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    minHeight: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
  },
  quickChipOn: { backgroundColor: colors.primary },
  quickText: { fontSize: 13, fontWeight: '700', color: colors.text },
  modes: { flexDirection: 'row', gap: 6 },
  mode: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: space.sm,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  modeOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  modeText: { fontSize: 11, fontWeight: '700', color: colors.textMuted },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTxt: { fontSize: 22, fontWeight: '800', color: colors.primary },
  stepVal: { fontSize: 20, fontWeight: '900', color: colors.text, minWidth: 30, textAlign: 'center' },
  summary: { padding: space.md, borderRadius: radius.lg, backgroundColor: colors.primarySoft },
  summaryText: { fontSize: 15, fontWeight: '800', color: colors.primary, textAlign: 'center' },
  timeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingBottom: space.sm },
  timeCell: {
    width: '22.5%',
    alignItems: 'center',
    paddingVertical: 11,
    borderRadius: radius.md,
    backgroundColor: colors.background,
  },
  timeOn: { backgroundColor: colors.primary },
  timeText: { fontSize: 15, fontWeight: '700', color: colors.text },
});
