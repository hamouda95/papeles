import type { ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { PressableScale } from '@/components/motion';
import { Card, Muted } from '@/components/ui';
import { memberSince, TrustLine } from '@/components/trust';
import { colors, radius, space } from '@/constants/theme';
import { formatDate, formatTime, modeEmoji } from '@/lib/places';
import type { TravelMode } from '@/lib/types';

type TripLike = {
  from_city: string;
  to_city: string;
  from_country?: string;
  to_country?: string;
  travel_date: string;
  departure_time?: string | null;
  mode: TravelMode;
  capacity_pages?: number;
  notes?: string | null;
  traveler_initials?: string;
  traveler_verified?: boolean;
  traveler_rating?: number | null;
  traveler_reviews?: number;
  traveler_deliveries?: number;
  traveler_since?: string;
};

const FLAGS: Record<string, string> = { France: '🇫🇷', Algérie: '🇩🇿', Maroc: '🇲🇦', Tunisie: '🇹🇳' };
// Windows n'affiche pas les drapeaux emoji (il écrit « DZ », « TN ») : on les omet
const NO_FLAGS = Platform.OS === 'web' && typeof navigator !== 'undefined' && /Windows/i.test(navigator.userAgent);
export const flagOf = (country?: string) => (country && !NO_FLAGS ? (FLAGS[country] ?? '') : '');

// « Aujourd'hui », « Demain », « Dans 3 j » ou rien au-delà d'une semaine
function relativeDay(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((new Date(y, m - 1, d).getTime() - today.getTime()) / 86_400_000);
  if (days === 0) return "Aujourd'hui";
  if (days === 1) return 'Demain';
  if (days > 1 && days <= 7) return `Dans ${days} j`;
  return null;
}

type Props = { trip: TripLike; footer?: ReactNode; badge?: ReactNode; onPress?: () => void };

export function TripCard({ trip, footer, badge, onPress }: Props) {
  const soon = relativeDay(trip.travel_date);
  const body = (
    <Card>
      {trip.traveler_initials ? (
        <View style={styles.header}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{trip.traveler_initials.replace(/[\s.]/g, '')}</Text>
            {trip.traveler_verified ? (
              <View style={styles.tick}>
                <Text style={styles.tickText}>✓</Text>
              </View>
            ) : null}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{trip.traveler_initials}</Text>
            <Text style={[styles.meta, trip.traveler_verified && { color: colors.success }]}>
              {trip.traveler_verified ? 'Identité vérifiée' : 'Identité non vérifiée'}
              {memberSince(trip.traveler_since) ? <Text style={{ color: colors.textMuted }}> · {memberSince(trip.traveler_since)}</Text> : null}
            </Text>
            <TrustLine rating={trip.traveler_rating} reviews={trip.traveler_reviews} deliveries={trip.traveler_deliveries} />
          </View>
          <View style={styles.modePill}>
            <Text style={{ fontSize: 18 }}>{modeEmoji(trip.mode)}</Text>
          </View>
        </View>
      ) : null}

      {/* Itinéraire façon « billet » */}
      <View style={styles.route}>
        <View style={{ flex: 1 }}>
          <Text style={styles.city} numberOfLines={1}>
            {trip.from_city}
          </Text>
          <Text style={styles.meta}>
            {flagOf(trip.from_country ?? 'France')} {trip.departure_time ? formatTime(trip.departure_time) : 'Départ'}
          </Text>
        </View>
        <View style={styles.line}>
          <View style={styles.dot} />
          <View style={styles.dash} />
          {!trip.traveler_initials ? <Text style={{ fontSize: 16 }}>{modeEmoji(trip.mode)}</Text> : null}
          <View style={styles.dash} />
          <View style={[styles.dot, { backgroundColor: colors.primary }]} />
        </View>
        <View style={{ flex: 1, alignItems: 'flex-end' }}>
          <Text style={styles.city} numberOfLines={1}>
            {trip.to_city}
          </Text>
          <Text style={styles.meta}>
            {flagOf(trip.to_country)} {trip.to_country ?? ''}
          </Text>
        </View>
      </View>

      <View style={styles.pills}>
        <View style={[styles.pill, soon ? { backgroundColor: colors.accentSoft } : null]}>
          <Text style={[styles.pillText, soon ? { color: colors.accent } : null]}>
            📅 {formatDate(trip.travel_date)}
            {soon ? ` · ${soon}` : ''}
          </Text>
        </View>
        {trip.capacity_pages ? (
          <View style={styles.pill}>
            <Text style={styles.pillText}>📄 {trip.capacity_pages} pages max</Text>
          </View>
        ) : null}
      </View>

      {badge}
      {trip.notes ? <Muted>« {trip.notes} »</Muted> : null}
      {footer}
    </Card>
  );
  if (!onPress) return body;
  return (
    <PressableScale onPress={onPress} scaleTo={0.98} accessibilityRole="button">
      {body}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 15, fontWeight: '800', color: colors.primary },
  tick: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.success,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickText: { color: '#fff', fontSize: 9, fontWeight: '900' },
  name: { fontSize: 16, fontWeight: '700', color: colors.text },
  meta: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  modePill: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  route: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xs },
  city: { fontSize: 20, fontWeight: '800', color: colors.text, letterSpacing: -0.3 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
  dot: { width: 8, height: 8, borderRadius: 4, borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.surface },
  dash: { width: 18, height: 2, borderRadius: 1, backgroundColor: colors.border },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  pill: { backgroundColor: colors.background, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  pillText: { fontSize: 13, fontWeight: '600', color: colors.text },
});
