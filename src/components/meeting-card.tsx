import { useState } from 'react';
import { Text, View } from 'react-native';

import { Badge, Button, Chip, ChipRow, ErrorText, Input, Label, Muted } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import { formatDate, MEETING_SPOTS, toIsoDate } from '@/lib/places';
import { supabase } from '@/lib/supabase';
import type { MyRequestRow } from '@/lib/types';

// Créneaux toutes les 30 min, de 6 h à 23 h 30
const SLOTS = Array.from({ length: 36 }, (_, i) => {
  const h = 6 + Math.floor(i / 2);
  return { h, m: i % 2 ? 30 : 0, label: `${h}h${i % 2 ? '30' : ''}` };
});

export function formatMeeting(at: string) {
  const d = new Date(at);
  return `${d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })} à ${d
    .toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    .replace(':', 'h')}`;
}

// Jours possibles : d'aujourd'hui jusqu'au jour du départ
function candidateDays(travelDate: string) {
  const days: string[] = [];
  const d = new Date();
  for (let i = 0; i < 120; i++) {
    const iso = toIsoDate(d);
    if (iso > travelDate) break;
    days.push(iso);
    d.setDate(d.getDate() + 1);
  }
  return days;
}

export function MeetingCard({ req, onChange }: { req: MyRequestRow; onChange: () => void }) {
  const [editing, setEditing] = useState(false);
  const [spot, setSpot] = useState<string | null>(null);
  const [custom, setCustom] = useState('');
  const days = candidateDays(req.travel_date);
  const [day, setDay] = useState<string | null>(days.at(-1) === req.travel_date && days.length > 1 ? days.at(-2)! : days[0] ?? null);
  const [slot, setSlot] = useState<{ h: number; m: number } | null>({ h: 18, m: 0 });

  // Dernier créneau possible : départ moins 2 h (sans heure connue : jusqu'à 23 h 30 la veille ou le jour même)
  const limit = (() => {
    if (!req.departure_time) return null;
    const [h, m] = req.departure_time.split(':').map(Number);
    return h * 60 + m - 120;
  })();
  const slotsFor = (d: string | null) =>
    SLOTS.filter((s) => {
      if (d === req.travel_date && limit !== null && s.h * 60 + s.m > limit) return false;
      if (d === toIsoDate(new Date())) {
        const now = new Date();
        return s.h * 60 + s.m > now.getHours() * 60 + now.getMinutes();
      }
      return true;
    });
  const slots = slotsFor(day);
  const chosenAt = (() => {
    if (!day || !slot) return null;
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m - 1, d, slot.h, slot.m, 0);
  })();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const spots = MEETING_SPOTS[req.from_city] ?? [];
  const place = spot === 'autre' ? custom.trim() : spot;
  const hasMeeting = !!req.meeting_place && !!req.meeting_at;

  async function propose() {
    setError(null);
    if (!place || place.length < 3 || !chosenAt || !slot || !slots.some((s) => s.h === slot.h && s.m === slot.m)) {
      setError('Choisissez un lieu, un jour et une heure.');
      return;
    }
    const at = chosenAt;
    if (at.getTime() < Date.now()) {
      setError('Cette heure est déjà passée.');
      return;
    }
    setBusy(true);
    const { error } = await supabase.rpc('propose_meeting', {
      p_request_id: req.id,
      p_place: place,
      p_at: at.toISOString(),
    });
    setBusy(false);
    if (error) setError(error.message);
    else {
      setEditing(false);
      onChange();
    }
  }

  async function confirm() {
    setBusy(true);
    // On confirme exactement la proposition affichée (si elle vient de changer, le serveur refuse)
    const { error } = await supabase.rpc('confirm_meeting', {
      p_request_id: req.id,
      p_expected_at: req.meeting_at,
      p_expected_place: req.meeting_place,
    });
    setBusy(false);
    if (error) {
      setError(error.message);
      onChange();
    } else onChange();
  }

  // Rendez-vous déjà fixé ou proposé
  if (hasMeeting && !editing) {
    return (
      <View style={{ gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: colors.primarySoft }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm }}>
          <Text style={{ fontWeight: '700', color: colors.text, flexShrink: 1 }}>📍 {req.meeting_place}</Text>
          {req.meeting_confirmed ? (
            <Badge label="Confirmé" tone="success" />
          ) : (
            <Badge label={req.meeting_proposed_by_me ? 'En attente' : 'À confirmer'} tone="warning" />
          )}
        </View>
        <Muted>{formatMeeting(req.meeting_at!)}</Muted>
        {req.status === 'acceptee' ? (
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            {!req.meeting_confirmed && !req.meeting_proposed_by_me ? (
              <Button title="Accepter" onPress={confirm} loading={busy} style={{ flex: 1, minHeight: 42 }} />
            ) : null}
            <Button
              title={!req.meeting_confirmed && !req.meeting_proposed_by_me ? 'Autre proposition' : 'Modifier'}
              variant="secondary"
              onPress={() => setEditing(true)}
              style={{ flex: 1, minHeight: 42 }}
            />
          </View>
        ) : null}
        <ErrorText message={error} />
      </View>
    );
  }

  if (req.status !== 'acceptee') return null;

  if (!editing) {
    return <Button title="📍 Fixer le lieu de rendez-vous" variant="secondary" onPress={() => setEditing(true)} />;
  }

  // Formulaire de proposition
  return (
    <View style={{ gap: space.sm, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border }}>
      <Label>Où ? Un lieu public de {req.from_city}</Label>
      <Muted>Jamais votre domicile : gares et aéroports sont fréquentés et faciles à trouver.</Muted>
      <ChipRow>
        {spots.map((s) => (
          <Chip key={s} label={s} selected={spot === s} onPress={() => setSpot(s)} />
        ))}
        <Chip label="Autre lieu public" selected={spot === 'autre'} onPress={() => setSpot('autre')} />
      </ChipRow>
      {spot === 'autre' ? (
        <Input value={custom} onChangeText={setCustom} placeholder="ex. Café en face de la gare, 12 rue…" maxLength={120} />
      ) : null}

      <Label>Quel jour ?</Label>
      {days.length === 0 ? (
        <Muted>Le départ est passé.</Muted>
      ) : (
        <ChipRow>
          {days.map((d) => (
            <Chip
              key={d}
              label={d === req.travel_date ? `${formatDate(d)} (départ)` : formatDate(d)}
              selected={day === d}
              onPress={() => setDay(d)}
            />
          ))}
        </ChipRow>
      )}

      <Label>À quelle heure ?</Label>
      {day === req.travel_date && req.departure_time ? (
        <Muted>Au plus tard 2 h avant le départ ({req.departure_time.slice(0, 5).replace(':', 'h')}).</Muted>
      ) : null}
      {slots.length === 0 ? (
        <Muted>Plus de créneau possible ce jour-là : choisissez un autre jour.</Muted>
      ) : (
        <ChipRow>
          {slots.map((s) => (
            <Chip
              key={s.label}
              label={s.label}
              selected={slot?.h === s.h && slot?.m === s.m}
              onPress={() => setSlot({ h: s.h, m: s.m })}
            />
          ))}
        </ChipRow>
      )}

      {place && chosenAt && slot && slots.some((s) => s.h === slot.h && s.m === slot.m) ? (
        <View style={{ padding: space.sm, borderRadius: radius.sm, backgroundColor: colors.primarySoft }}>
          <Text style={{ color: colors.text, fontWeight: '700' }}>
            Votre proposition : {place}, {formatMeeting(chosenAt.toISOString())}
          </Text>
        </View>
      ) : null}

      <ErrorText message={error} />
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button title="Annuler" variant="secondary" onPress={() => setEditing(false)} style={{ flex: 1, minHeight: 44 }} />
        <Button title="Proposer" onPress={propose} loading={busy} style={{ flex: 1, minHeight: 44 }} />
      </View>
    </View>
  );
}
