// Bouton « Me prévenir » de la recherche : crée une alerte pour la
// destination tapée (ville ou pays) et, si renseignée, la ville de départ.
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';

import { haptic, PressableScale } from '@/components/motion';
import type { Place } from '@/components/place-search';
import { colors, radius, space } from '@/constants/theme';
import { alertLabel, createAlert, listAlerts, type AlertCountry, type NewAlert } from '@/lib/alerts';
import type { TripAlert } from '@/lib/types';
import { isKnownCountry } from '@/lib/geo';
import { toast } from '@/lib/confirm';
import { Bell, BellRing } from '@/components/lucide';

type Props = { from: Place | null; dest: Place | null; compact?: boolean };

export function AlertCta({ from, dest, compact }: Props) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Nouvelle recherche → nouveau bouton ; « Alerte active » si elle existe déjà
  const key = `${from?.name ?? ''}|${dest?.name ?? ''}`;
  const [existing, setExisting] = useState<TripAlert[]>([]);
  useEffect(() => {
    setDone(false);
    setError(null);
    listAlerts().then(setExisting);
  }, [key]);

  const valid = (c?: string): AlertCountry | null => (c && isKnownCountry(c) ? c : null);
  const country = valid(dest?.country);
  const alert: NewAlert | null = country
    ? {
        from_country: valid(from?.country),
        from_city: from?.kind === 'city' ? from.name : null,
        to_city: dest?.kind === 'city' ? dest.name : null,
        to_country: country,
      }
    : null;

  async function create() {
    if (!alert || busy) return;
    setBusy(true);
    setError(null);
    const err = await createAlert(alert);
    setBusy(false);
    if (err) {
      haptic('warning');
      setError(err);
      return;
    }
    setDone(true);
    toast('Alerte créée');
  }

  // Une alerte existante couvre celle-ci (même route, ou plus large : tout le pays, tout départ)
  const cover = alert
    ? existing.find(
        (a) =>
          a.to_country === alert.to_country &&
          (!a.to_city || a.to_city === alert.to_city) &&
          (!a.from_city || a.from_city === alert.from_city) &&
          (!a.from_country || a.from_country === alert.from_country),
      )
    : undefined;
  const active = done || !!cover;

  if (!alert) {
    return (
      <View style={[styles.box, compact && styles.compact]}>
        <Bell size={22} color={colors.accent} />
        <Text style={[styles.hint, { flex: 1 }]}>Choisissez une destination pour être prévenu dès qu'un voyageur y part.</Text>
      </View>
    );
  }

  return (
    <Animated.View entering={FadeIn} style={[styles.box, compact && styles.compact]}>
      {active ? (
        <Animated.View entering={ZoomIn.springify()}>
          <BellRing size={22} color={colors.success} />
        </Animated.View>
      ) : (
        <Bell size={22} color={colors.accent} />
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.title} numberOfLines={2}>
          {active ? 'Alerte active : on vous prévient' : 'Alerte nouveau départ'}
        </Text>
        <Text style={styles.hint} numberOfLines={2}>
          {error ?? (cover && !done && (cover.to_city !== alert.to_city || cover.from_city !== alert.from_city) ? `Déjà couverte par « ${alertLabel(cover)} »` : alertLabel(alert))}
        </Text>
      </View>
      {active ? null : (
        <PressableScale onPress={create} disabled={busy} accessibilityRole="button" accessibilityLabel={`Me prévenir : ${alertLabel(alert)}`} style={styles.btn}>
          {busy ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.btnText}>Me prévenir</Text>}
        </PressableScale>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: '#F3D9BD',
  },
  compact: { paddingVertical: space.sm },
  icon: { fontSize: 22 },
  title: { fontSize: 15, fontWeight: '800', color: colors.text },
  hint: { fontSize: 13, color: colors.textMuted },
  btn: { backgroundColor: colors.accent, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 9, minWidth: 96, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 13 },
});
