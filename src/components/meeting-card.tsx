import { useState } from 'react';
import { MapPin, X } from 'lucide-react-native';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge, Button, Chip, ErrorText, Input, Label, Muted } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import { formatDate, meetingSpotsFor, toIsoDate } from '@/lib/places';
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

// Jours possibles : les 14 derniers jours avant le départ (au plus tôt aujourd'hui)
function candidateDays(travelDate: string) {
  const days: string[] = [];
  const d = new Date();
  for (let i = 0; i < 120; i++) {
    const iso = toIsoDate(d);
    if (iso > travelDate) break;
    days.push(iso);
    d.setDate(d.getDate() + 1);
  }
  return days.slice(-14);
}

// Créneaux regroupés par moment de la journée (grille, pas de ruban à faire défiler)
const PERIODS = [
  { key: 'matin', label: 'Matin', from: 6, to: 12 },
  { key: 'aprem', label: 'Après-midi', from: 12, to: 18 },
  { key: 'soir', label: 'Soir', from: 18, to: 24 },
] as const;
type Period = (typeof PERIODS)[number]['key'];

export function MeetingCard({ req, onChange }: { req: MyRequestRow; onChange: () => void }) {
  const [editing, setEditing] = useState(false);
  const [spot, setSpot] = useState<string | null>(null);
  const [custom, setCustom] = useState('');
  const days = candidateDays(req.travel_date);
  const [day, setDay] = useState<string | null>(days.at(-1) === req.travel_date && days.length > 1 ? days.at(-2)! : days[0] ?? null);
  const [slot, setSlot] = useState<{ h: number; m: number } | null>({ h: 18, m: 0 });
  const [period, setPeriod] = useState<Period>('soir');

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
  // Moment de la journée affiché : celui choisi s'il a des créneaux, sinon le premier qui en a
  const inPeriod = (k: Period) => {
    const p = PERIODS.find((x) => x.key === k)!;
    return slots.filter((s) => s.h >= p.from && s.h < p.to);
  };
  const shownPeriod: Period = inPeriod(period).length ? period : (PERIODS.find((p) => inPeriod(p.key).length)?.key ?? period);
  const chosenAt = (() => {
    if (!day || !slot) return null;
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m - 1, d, slot.h, slot.m, 0);
  })();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const spots = meetingSpotsFor(req.from_city);
  const place = spot === 'autre' ? custom.trim() : spot;
  const hasMeeting = !!req.meeting_place && !!req.meeting_at;

  // « Modifier » repart du rendez-vous en cours (lieu, jour, heure), pas d'un formulaire vierge
  function startEditing() {
    if (req.meeting_place && req.meeting_at) {
      const at = new Date(req.meeting_at);
      if (spots.includes(req.meeting_place)) setSpot(req.meeting_place);
      else {
        setSpot('autre');
        setCustom(req.meeting_place);
      }
      const iso = toIsoDate(at);
      if (days.includes(iso)) setDay(iso);
      setSlot({ h: at.getHours(), m: at.getMinutes() });
      setPeriod(at.getHours() < 12 ? 'matin' : at.getHours() < 18 ? 'aprem' : 'soir');
    }
    setEditing(true);
  }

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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
            <MapPin size={16} color={colors.primary} />
            <Text style={{ fontWeight: '700', color: colors.text, flexShrink: 1 }}>{req.meeting_place}</Text>
          </View>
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
              onPress={startEditing}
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
    return <Button title="Fixer le lieu de rendez-vous" variant="secondary" onPress={startEditing} />;
  }

  // Formulaire de proposition : plein écran (plus de cadre qui défile dans la conversation)
  return (
    <>
    <Button title="Fixer le lieu de rendez-vous" variant="secondary" onPress={startEditing} />
    <Modal visible animationType="slide" onRequestClose={() => setEditing(false)} presentationStyle="pageSheet">
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
    <View style={styles.sheetHeader}>
      <Text style={styles.sheetTitle} accessibilityRole="header">
        Rendez-vous de remise
      </Text>
      <Pressable onPress={() => setEditing(false)} accessibilityRole="button" accessibilityLabel="Fermer" hitSlop={12} style={styles.close}>
        <X size={22} color={colors.text} />
      </Pressable>
    </View>
    <ScrollView contentContainerStyle={{ gap: space.sm, padding: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
      <Label>Où ? Un lieu public de {req.from_city}</Label>
      <Muted>Jamais votre domicile : gares et aéroports sont fréquentés et faciles à trouver.</Muted>
      <View style={{ gap: space.xs }}>
        {[...spots, 'autre'].map((s) => (
          <Pressable
            key={s}
            onPress={() => setSpot(s)}
            accessibilityRole="radio"
            accessibilityState={{ checked: spot === s }}
            aria-checked={spot === s}
            style={[styles.spot, spot === s && styles.spotOn]}>
            <MapPin size={16} color={spot === s ? colors.primary : colors.textMuted} />
            <Text style={[styles.spotText, spot === s && { color: colors.primary }]}>{s === 'autre' ? 'Autre lieu public' : s}</Text>
          </Pressable>
        ))}
      </View>
      {spot === 'autre' ? (
        <Input value={custom} onChangeText={setCustom} placeholder="ex. Café en face de la gare, 12 rue…" maxLength={120} />
      ) : null}

      <Label>Quel jour ?</Label>
      {days.length === 0 ? (
        <Muted>Le départ est passé.</Muted>
      ) : (
        <View style={styles.wrap}>
          {days.map((d) => (
            <Chip
              key={d}
              label={d === req.travel_date ? `${formatDate(d)} (départ)` : formatDate(d)}
              selected={day === d}
              onPress={() => setDay(d)}
            />
          ))}
        </View>
      )}

      <Label>À quelle heure ?</Label>
      {day === req.travel_date && req.departure_time ? (
        <Muted>Au plus tard 2 h avant le départ ({req.departure_time.slice(0, 5).replace(':', 'h')}).</Muted>
      ) : null}
      {slots.length === 0 ? (
        <Muted>Plus de créneau possible ce jour-là : choisissez un autre jour.</Muted>
      ) : (
        <>
          <View style={styles.wrap}>
            {PERIODS.map((p) => {
              const n = slots.filter((s) => s.h >= p.from && s.h < p.to).length;
              return n ? <Chip
                  key={p.key}
                  label={p.label}
                  selected={shownPeriod === p.key}
                  onPress={() => {
                    setPeriod(p.key);
                    if (slot && (slot.h < p.from || slot.h >= p.to)) setSlot(null);
                  }}
                /> : null;
            })}
          </View>
          <View style={styles.wrap}>
            {inPeriod(shownPeriod).map((s) => (
                <Chip key={s.label} label={s.label} selected={slot?.h === s.h && slot?.m === s.m} onPress={() => setSlot({ h: s.h, m: s.m })} />
              ))}
          </View>
        </>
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
        <Button title="Annuler" variant="secondary" onPress={() => setEditing(false)} style={{ flex: 1, minHeight: 48 }} />
        <Button title="Proposer" onPress={propose} loading={busy} style={{ flex: 1, minHeight: 48 }} />
      </View>
    </ScrollView>
    </SafeAreaView>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  spot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  spotOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  spotText: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
});
