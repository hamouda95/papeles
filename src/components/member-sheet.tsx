// Fiche membre (feuille du bas) : ce qu'on sait de l'autre personne avant
// d'accepter ou de confier un document. Jamais de photo ni de sexe.
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/filter-sheet';
import { memberSince } from '@/components/trust';
import { Muted } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import { supabase } from '@/lib/supabase';

type Card = {
  name: string;
  verified: boolean;
  member_since: string;
  rating: number | null;
  reviews: number;
  deliveries: number;
  sent: number;
  recent_reviews: { rating: number; comment: string | null; at: string }[];
};

export function MemberSheet({ requestId, visible, onClose }: { requestId: string; visible: boolean; onClose: () => void }) {
  const [card, setCard] = useState<Card | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    supabase.rpc('member_card', { p_request_id: requestId }).then(({ data, error }) => {
      if (error) setError(error.message);
      else setCard((Array.isArray(data) ? data[0] : data) as Card);
    });
  }, [visible, requestId]);

  return (
    <BottomSheet visible={visible} title={card?.name ?? 'Membre'} onClose={onClose}>
      {!card ? (
        error ? <Muted>{error}</Muted> : <ActivityIndicator color={colors.primary} style={{ margin: space.xl }} />
      ) : (
        <View style={{ gap: space.md, paddingBottom: space.md }}>
          <View style={styles.stats}>
            <Stat value={card.rating != null && card.reviews ? Number(card.rating).toLocaleString('fr-FR', { minimumFractionDigits: 1 }) : '—'} label={`${card.reviews} avis`} />
            <Stat value={String(card.deliveries)} label={`document${card.deliveries > 1 ? 's' : ''} porté${card.deliveries > 1 ? 's' : ''}`} />
            <Stat value={String(card.sent)} label={`document${card.sent > 1 ? 's' : ''} envoyé${card.sent > 1 ? 's' : ''}`} />
          </View>

          <View style={{ gap: 4 }}>
            <Text style={[styles.line, { color: card.verified ? colors.success : colors.accent }]}>
              {card.verified ? '✓ Identité vérifiée' : 'Identité non vérifiée'}
            </Text>
            <Muted>
              {card.verified
                ? 'Pièce d’identité et selfie comparés par l’équipe Papeles (images supprimées après la vérification).'
                : 'Cette personne n’a pas encore fait vérifier son identité. Soyez attentif au rendez-vous.'}
            </Muted>
            <Text style={styles.line}>{memberSince(card.member_since)?.replace(/^m/, 'M')}</Text>
          </View>

          <View style={{ gap: space.sm }}>
            <Text style={styles.title}>Derniers avis</Text>
            {card.recent_reviews.length === 0 ? (
              <Muted>Pas encore d’avis : c’est peut-être son premier échange.</Muted>
            ) : (
              card.recent_reviews.map((r, i) => (
                <View key={i} style={styles.review} accessible accessibilityLabel={`${r.rating} étoiles sur 5. ${r.comment ?? ''}`}>
                  <Text style={styles.stars}>
                    {'★'.repeat(r.rating)}
                    <Text style={{ color: colors.border }}>{'★'.repeat(5 - r.rating)}</Text>
                    <Text style={styles.date}>  {new Date(r.at).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' })}</Text>
                  </Text>
                  {r.comment ? <Text style={styles.comment}>« {r.comment} »</Text> : null}
                </View>
              ))
            )}
          </View>
        </View>
      )}
    </BottomSheet>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }} accessible accessibilityLabel={`${value} ${label}`}>
      <Text style={styles.value}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', backgroundColor: colors.background, borderRadius: radius.lg, paddingVertical: space.md },
  value: { fontSize: 22, fontWeight: '900', color: colors.text },
  label: { fontSize: 12, fontWeight: '700', color: colors.textMuted, textAlign: 'center' },
  line: { fontSize: 15, fontWeight: '800', color: colors.text },
  title: { fontSize: 13, fontWeight: '800', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.3 },
  review: { backgroundColor: colors.background, borderRadius: radius.md, padding: space.md, gap: 4 },
  stars: { fontSize: 16, color: '#B8740F' },
  date: { fontSize: 12, color: colors.textMuted },
  comment: { fontSize: 14, color: colors.text, fontStyle: 'italic' },
});
