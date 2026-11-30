import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Badge, Card, Muted } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { formatDate, modeEmoji } from '@/lib/places';
import type { TravelMode } from '@/lib/types';

type TripLike = {
  from_city: string;
  to_city: string;
  to_country?: string;
  travel_date: string;
  mode: TravelMode;
  capacity_pages?: number;
  notes?: string | null;
  traveler_initials?: string;
  traveler_verified?: boolean;
};

export function TripCard({ trip, footer, badge }: { trip: TripLike; footer?: ReactNode; badge?: ReactNode }) {
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontSize: 18, fontWeight: '700', color: colors.text, flexShrink: 1 }}>
          {trip.from_city} → {trip.to_city}
        </Text>
        <Text style={{ fontSize: 20 }}>{modeEmoji(trip.mode)}</Text>
      </View>

      <Muted>
        {formatDate(trip.travel_date)}
        {trip.to_country ? ` · ${trip.to_country}` : ''}
        {trip.capacity_pages ? ` · jusqu'à ${trip.capacity_pages} pages` : ''}
      </Muted>

      {trip.traveler_initials ? (
        <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
          <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{trip.traveler_initials}</Text>
          {trip.traveler_verified ? <Badge label="Identité vérifiée" tone="success" /> : <Badge label="Non vérifié" tone="warning" />}
        </View>
      ) : null}

      {badge}
      {trip.notes ? <Muted>« {trip.notes} »</Muted> : null}
      {footer}
    </Card>
  );
}
