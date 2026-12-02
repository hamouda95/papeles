// Destinataire, ville finale, date limite et mot au voyageur d'une demande
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/theme';
import { formatDate } from '@/lib/places';
import type { MyRequestRow } from '@/lib/types';

export function RequestDetails({ r }: { r: MyRequestRow }) {
  const bits = [
    r.recipient_name ? `Pour ${r.recipient_name}` : null,
    r.final_city && r.final_city !== r.to_city ? `jusqu'à ${r.final_city}` : null,
    r.deliver_by ? `avant le ${formatDate(r.deliver_by)}` : null,
  ].filter(Boolean);
  if (!bits.length && !r.message) return null;
  return (
    <View style={{ gap: 2 }}>
      {bits.length ? <Text style={styles.details}>{bits.join(' · ')}</Text> : null}
      {r.message ? (
        <Text style={styles.message} numberOfLines={3}>
          « {r.message} »
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  details: { fontSize: 13, fontWeight: '700', color: colors.text },
  message: { fontSize: 13, color: colors.textMuted, fontStyle: 'italic' },
});
