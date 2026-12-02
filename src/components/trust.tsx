// Indicateurs de confiance, sans photo ni sexe : note moyenne, nombre de
// remises réussies, ancienneté. « Nouveau membre » tant qu'il n'y a pas d'avis.
import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, space } from '@/constants/theme';

const fr = (n: number) => n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function memberSince(iso?: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  const days = (Date.now() - d.getTime()) / 86_400_000;
  if (days < 30) return 'membre récent';
  return `membre depuis ${d.toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' }).replace('.', '')}`;
}

export function trustText(rating?: number | null, reviews = 0, deliveries = 0) {
  const parts: string[] = [];
  if (rating != null && reviews > 0) parts.push(`⭐ ${fr(Number(rating))} (${reviews})`);
  if (deliveries > 0) parts.push(`${deliveries} remise${deliveries > 1 ? 's' : ''}`);
  return parts.length ? parts.join(' · ') : null;
}

// Ligne compacte : « ⭐ 4,9 (14) · 14 remises » ou pastille « Nouveau membre »
export function TrustLine({ rating, reviews, deliveries }: { rating?: number | null; reviews?: number; deliveries?: number }) {
  const t = trustText(rating, reviews, deliveries);
  if (!t) return <Text style={styles.newbie}>Nouveau membre</Text>;
  return <Text style={styles.line}>{t}</Text>;
}

// Carte membre (conversation, demande) — initiales seulement, jamais de photo
export function MemberCard({
  name,
  verified,
  rating,
  reviews = 0,
  deliveries = 0,
  since,
  role,
}: {
  name: string;
  verified?: boolean;
  rating?: number | null;
  reviews?: number;
  deliveries?: number;
  since?: string | null;
  role: string;
}) {
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <View style={styles.card}>
      <View style={styles.monogram}>
        <Text style={styles.monogramText}>{initials}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.role}>{role}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={styles.name}>{name}</Text>
          {verified ? <Text style={styles.verified}>✓ vérifié</Text> : null}
        </View>
        <Text style={styles.stats}>
          {[trustText(rating, reviews, deliveries) ?? 'Nouveau membre', memberSince(since)].filter(Boolean).join(' · ')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { fontSize: 12, fontWeight: '700', color: colors.accent },
  newbie: {
    alignSelf: 'flex-start',
    fontSize: 11,
    fontWeight: '800',
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  card: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  monogram: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monogramText: { fontSize: 16, fontWeight: '900', color: colors.primary, letterSpacing: 0.5 },
  role: { fontSize: 11, fontWeight: '800', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.4 },
  name: { fontSize: 16, fontWeight: '800', color: colors.text },
  verified: { fontSize: 12, fontWeight: '800', color: colors.success },
  stats: { fontSize: 13, color: colors.textMuted },
});
