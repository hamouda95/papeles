// Frise d'avancement d'une demande : Envoyée → Acceptée → RDV → Remis → Livré
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { colors, space } from '@/constants/theme';
import type { MyRequestRow } from '@/lib/types';

const STEPS = ['Envoyée', 'Acceptée', 'RDV', 'Remis', 'Livré'];

export function stepOf(r: Pick<MyRequestRow, 'status' | 'meeting_confirmed'>) {
  switch (r.status) {
    case 'en_attente':
      return 0;
    case 'acceptee':
      return r.meeting_confirmed ? 2 : 1;
    case 'remise':
      return 3;
    case 'livree':
      return 4;
    default:
      return -1;
  }
}

export function StatusTimeline({ req }: { req: MyRequestRow }) {
  const step = stepOf(req);
  // Côté voyageur, la demande est « reçue », pas « envoyée »
  const steps = req.direction === 'recue' ? ['Reçue', ...STEPS.slice(1)] : STEPS;
  if (step < 0) {
    const label =
      req.status === 'refusee' ? 'Refusée par le voyageur' : req.trip_status === 'annule' ? 'Trajet annulé par le voyageur' : 'Demande annulée';
    return (
      <View style={styles.stopped}>
        <Text style={styles.stoppedText}>✕ {label}</Text>
      </View>
    );
  }
  return (
    <View style={styles.wrap} accessible accessibilityLabel={`Étape ${step + 1} sur 5 : ${steps[step]}`}>
      {steps.map((s, i) => {
        const done = i <= step;
        const current = i === step;
        return (
          <View key={s} style={styles.step}>
            <View style={styles.track}>
              <View style={[styles.line, { opacity: i === 0 ? 0 : 1 }, i <= step && styles.lineOn]} />
              <View style={[styles.dot, done && styles.dotOn, current && styles.dotCurrent]}>
                {done && !current ? <Text style={styles.check}>✓</Text> : null}
                {current ? <Animated.View entering={FadeIn.duration(500)} style={styles.pulse} /> : null}
              </View>
              <View style={[styles.line, { opacity: i === steps.length - 1 ? 0 : 1 }, i < step && styles.lineOn]} />
            </View>
            <Text style={[styles.label, done && { color: colors.text }, current && { color: colors.primary, fontWeight: '900' }]}>{s}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', marginVertical: space.xs },
  step: { flex: 1, alignItems: 'center', gap: 4 },
  track: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', height: 22 },
  line: { flex: 1, height: 3, backgroundColor: colors.border },
  lineOn: { backgroundColor: colors.primary },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  dotCurrent: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.surface, borderWidth: 3 },
  pulse: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  check: { color: '#fff', fontSize: 10, fontWeight: '900' },
  label: { fontSize: 11, fontWeight: '700', color: colors.textMuted },
  stopped: { backgroundColor: colors.dangerSoft, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, alignSelf: 'flex-start' },
  stoppedText: { color: colors.danger, fontWeight: '800', fontSize: 13 },
});
