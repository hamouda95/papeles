// Trajet affiché en ligne compacte (liste de résultats) :
// [ date ] Paris → Oran           [Demander]
//          08h15 · ✈️ · A. B. ✓ · 10 p.
import { StyleSheet, Text, View } from 'react-native';

import { PressableScale } from '@/components/motion';
import { flagOf } from '@/components/trip-card';
import { TrustLine } from '@/components/trust';
import { colors, radius, space } from '@/constants/theme';
import { formatTime } from '@/lib/places';
import type { TripSearchRow } from '@/lib/types';
import { ModeIcon } from '@/components/icons';
import { useCompact } from '@/lib/layout';

function dateParts(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((date.getTime() - today.getTime()) / 86_400_000);
  return {
    day: String(d),
    month: date.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', ''),
    weekday: date.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''),
    soon: days === 0 ? "Auj." : days === 1 ? 'Demain' : days > 1 && days <= 7 ? `J-${days}` : null,
  };
}

export function TripRow({ trip, onPress, last }: { trip: TripSearchRow; onPress: () => void; last?: boolean }) {
  const d = dateParts(trip.travel_date);
  const meta = [
    trip.departure_time ? formatTime(trip.departure_time) : null,
    trip.capacity_pages ? `${trip.capacity_pages} pages max` : null,
  ].filter(Boolean);
  // Écran étroit ou grand texte : le bouton passe sous les infos du trajet
  const compact = useCompact();
  const cta = trip.my_request_status ? (
    <View style={[styles.cta, styles.ctaSent]}>
      <Text style={[styles.ctaText, { color: colors.primary }]}>Envoyée ✓</Text>
    </View>
  ) : (
    <View style={styles.cta}>
      <Text style={styles.ctaText}>Demander</Text>
    </View>
  );
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.985}
      accessibilityRole="button"
      accessibilityLabel={`${trip.from_city} vers ${trip.to_city}, ${d.weekday} ${d.day} ${d.month}, voyageur ${trip.traveler_initials}${trip.traveler_verified ? ', vérifié' : ''}. ${trip.my_request_status ? 'Demande déjà envoyée' : 'Demander'}`}
      style={[styles.row, !last && styles.separator]}>
      <View style={[styles.date, d.soon ? { backgroundColor: colors.accentSoft } : null]}>
        <Text style={[styles.weekday, d.soon ? { color: colors.accent } : null]}>{d.soon ?? d.weekday}</Text>
        <Text style={styles.day}>{d.day}</Text>
        <Text style={styles.month}>{d.month}</Text>
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={styles.route} numberOfLines={2}>
          {trip.from_city} → {trip.to_city} {flagOf(trip.to_country)}
        </Text>
        <View style={[styles.metaLine, { flexWrap: 'nowrap' }]}>
          <ModeIcon mode={trip.mode} size={15} />
          <Text style={[styles.meta, { flexShrink: 1 }]} numberOfLines={compact ? 2 : 1}>
            {meta.join(' · ')}
          </Text>
        </View>
        <View style={styles.metaLine}>
          <Text style={[styles.meta, { fontWeight: '800', color: colors.text }]}>{trip.traveler_initials}</Text>
          {trip.traveler_verified ? (
            <Text style={styles.verified}>✓ vérifié</Text>
          ) : null}
        </View>
        <TrustLine rating={trip.traveler_rating} reviews={trip.traveler_reviews} deliveries={trip.traveler_deliveries} />
        {compact ? <View style={{ alignSelf: 'flex-start', marginTop: space.xs }}>{cta}</View> : null}
      </View>
      {compact ? null : cta}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.md },
  separator: { borderBottomWidth: 1, borderBottomColor: colors.border },
  date: {
    width: 54,
    paddingVertical: 6,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
  },
  weekday: { fontSize: 11, fontWeight: '800', color: colors.primary, textTransform: 'uppercase' },
  day: { fontSize: 20, fontWeight: '900', color: colors.text, lineHeight: 24 },
  month: { fontSize: 11, fontWeight: '700', color: colors.textMuted },
  route: { fontSize: 16, fontWeight: '800', color: colors.text },
  metaLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  meta: { fontSize: 13, color: colors.textMuted },
  verified: { fontSize: 12, fontWeight: '800', color: colors.success },
  cta: { backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 8 },
  ctaText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  ctaSent: { backgroundColor: colors.primarySoft },
});
