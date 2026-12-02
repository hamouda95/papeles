// « Mes alertes » (Profil) : liste, suppression, et ajout rapide par pays.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { PressableScale } from '@/components/motion';
import { flagOf } from '@/components/trip-card';
import { Card, ErrorText, Label, Muted } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import { ALERT_COUNTRIES, alertLabel, createAlert, deleteAlert, listAlerts } from '@/lib/alerts';
import { toast } from '@/lib/confirm';
import type { TripAlert } from '@/lib/types';

export function AlertsCard() {
  const [alerts, setAlerts] = useState<TripAlert[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => setAlerts(await listAlerts()), []);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const [removed, setRemoved] = useState<TripAlert | null>(null);
  async function remove(a: TripAlert) {
    setAlerts((list) => list?.filter((x) => x.id !== a.id) ?? null);
    const err = await deleteAlert(a.id);
    if (err) {
      setError(err);
      load();
      return;
    }
    setRemoved(a);
    setTimeout(() => setRemoved((r) => (r?.id === a.id ? null : r)), 6000);
  }
  async function undo() {
    if (!removed) return;
    const { from_country, from_city, to_city, to_country } = removed;
    setRemoved(null);
    const err = await createAlert({ from_country, from_city, to_city, to_country });
    if (err) setError(err);
    load();
  }

  async function addCountry(country: (typeof ALERT_COUNTRIES)[number]) {
    setError(null);
    const err = await createAlert({ from_country: null, from_city: null, to_city: null, to_country: country });
    if (err) return setError(err);
    toast(`Alerte créée : vers ${country} 🔔`);
    load();
  }

  const has = (c: string) => alerts?.some((a) => !a.from_country && !a.from_city && !a.to_city && a.to_country === c);

  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Label>Mes alertes</Label>
        {alerts ? <Text style={{ fontSize: 13, fontWeight: '700', color: colors.textMuted }}>{alerts.length}/10</Text> : null}
      </View>
      <Muted>Une notification dès qu'un voyageur publie un trajet qui correspond (1 e-mail par jour au plus).</Muted>
      {alerts && alerts.length > 0 ? (
        <View style={{ gap: space.xs }}>
          {alerts.map((a) => (
            <Animated.View key={a.id} entering={FadeIn} exiting={FadeOut} layout={LinearTransition} style={styles.row}>
              <Text style={styles.label} numberOfLines={1}>
                {flagOf(a.to_country)} {alertLabel(a)}
              </Text>
              <PressableScale onPress={() => remove(a)} accessibilityRole="button" accessibilityLabel={`Supprimer l'alerte ${alertLabel(a)}`} style={styles.del}>
                <Text style={{ color: colors.textMuted, fontWeight: '900' }}>✕</Text>
              </PressableScale>
            </Animated.View>
          ))}
        </View>
      ) : alerts ? (
        <Muted style={{ fontStyle: 'italic' }}>Aucune alerte. Créez-en une depuis Rechercher, ou en un geste :</Muted>
      ) : null}
      <View style={styles.quick}>
        {ALERT_COUNTRIES.filter((c) => !has(c)).map((c) => (
          <PressableScale key={c} onPress={() => addCountry(c)} hapticKind="select" scaleTo={0.95} accessibilityRole="button" style={styles.chip}>
            <Text style={styles.chipText}>+ {c}</Text>
          </PressableScale>
        ))}
      </View>
      {removed ? (
        <Animated.View entering={FadeIn} style={[styles.row, { paddingRight: space.md }]}>
          <Text style={[styles.label, { color: colors.textMuted, fontWeight: '600' }]} numberOfLines={1}>
            Alerte supprimée
          </Text>
          <Text onPress={undo} accessibilityRole="button" style={{ color: colors.primary, fontWeight: '800', paddingVertical: space.sm }}>
            Annuler
          </Text>
        </Animated.View>
      ) : null}
      <ErrorText message={error} />
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    paddingLeft: space.md,
  },
  label: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  del: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { borderRadius: radius.pill, borderWidth: 1, borderColor: colors.accent, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { color: colors.accent, fontWeight: '800', fontSize: 13 },
});
