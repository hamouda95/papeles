// Avis après livraison : 1 à 5 étoiles + un mot facultatif (filtré côté base).
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';

import { haptic, PressableScale } from '@/components/motion';
import { Button, ErrorText, Input } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import { toast } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import type { MyRequestRow } from '@/lib/types';

const WORDS = ['', 'Décevant', 'Moyen', 'Bien', 'Très bien', 'Parfait'];

export function ReviewCard({ req, onDone }: { req: MyRequestRow; onDone: () => void }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (req.status !== 'livree') return null;

  if (req.my_review_rating) {
    return (
      <View style={[styles.card, { alignItems: 'center' }]}>
        <Text style={styles.done}>
          Votre avis : {'★'.repeat(req.my_review_rating)}
          <Text style={{ color: colors.border }}>{'★'.repeat(5 - req.my_review_rating)}</Text>
        </Text>
      </View>
    );
  }

  async function send() {
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc('leave_review', { p_request_id: req.id, p_rating: rating, p_comment: comment.trim() || null });
    setBusy(false);
    if (error) return setError(error.message);
    toast('Merci pour votre avis ⭐');
    onDone();
  }

  const who = req.direction === 'envoyee' ? 'le voyageur' : "l'expéditeur";
  return (
    <Animated.View entering={FadeInDown.springify().damping(18)} style={styles.card}>
      <Text style={styles.title}>Comment s'est passé l'échange avec {req.counterpart_name} ?</Text>
      <Text style={styles.hint}>Votre note aide les autres membres à faire confiance à {who}.</Text>
      <View style={styles.stars} accessibilityRole="adjustable" accessibilityLabel={`Note : ${rating} sur 5`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <PressableScale
            key={n}
            onPress={() => {
              haptic('select');
              setRating(n);
            }}
            scaleTo={0.8}
            accessibilityRole="button"
            accessibilityLabel={`${n} étoile${n > 1 ? 's' : ''}`}
            style={{ padding: 4 }}>
            {n <= rating ? (
              <Animated.Text key={`on-${n}-${rating}`} entering={ZoomIn.springify().damping(10)} style={[styles.star, { color: '#F2A93B' }]}>
                ★
              </Animated.Text>
            ) : (
              <Text style={[styles.star, { color: colors.border }]}>★</Text>
            )}
          </PressableScale>
        ))}
      </View>
      <Text style={styles.word}>{WORDS[rating] || ' '}</Text>
      {rating > 0 ? (
        <Animated.View entering={FadeInDown} style={{ gap: space.sm, alignSelf: 'stretch' }}>
          <Input value={comment} onChangeText={setComment} placeholder="Un mot pour remercier (facultatif)" maxLength={280} />
          <ErrorText message={error} />
          <Button title="Publier mon avis" onPress={send} loading={busy} />
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
    gap: space.xs,
    alignItems: 'center',
  },
  title: { fontSize: 16, fontWeight: '800', color: colors.text, textAlign: 'center' },
  hint: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  stars: { flexDirection: 'row', gap: 2, marginTop: space.xs },
  star: { fontSize: 36 },
  word: { fontSize: 13, fontWeight: '800', color: colors.accent, minHeight: 18 },
  done: { fontSize: 18, color: '#F2A93B', fontWeight: '800' },
});
